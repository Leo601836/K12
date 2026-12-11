import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  aiRuns,
  paperAnalyses,
  paperCases,
  paperItems,
  questions,
  studyPlanItems,
  studyPlans,
} from "../../../../db/schema";
import { containsObviousPersonalData } from "../../../../lib/privacy";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { requestTutorFeedback, LlmServiceError } from "../../../../lib/llm/client";
import { enforceAiRateLimit } from "../../../../lib/llm/rate-limit";
import {
  tutorContentVersion,
  tutorPromptVersion,
  type TutorContext,
} from "../../../../lib/llm/prompt";
import { getOrCreateDemoSession } from "../../../../lib/session";

const modes = new Set(["socratic", "explain", "check_reasoning"]);
const sections = new Set(["learn", "practice", "roadmap", "report", "ai"]);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  let runId: string | null = null;
  let sessionId: string | null = null;
  let setCookie: string | null = null;
  const startedAt = Date.now();
  try {
    const payload = await readJsonObject(request, 18_000);
    const sessionContext = await getOrCreateDemoSession(request);
    sessionId = sessionContext.session.id;
    setCookie = sessionContext.setCookie;
    const message = typeof payload.message === "string" ? payload.message.trim() : "";
    const mode = typeof payload.mode === "string" ? payload.mode : "socratic";
    const context = validateContext(payload.context);

    if (!message || message.length > 1_200) {
      return jsonResponse(
        { error: "请提交 1—1200 个字符的学习问题或思考。" },
        { status: 400, cookie: sessionContext.setCookie },
      );
    }
    if (!modes.has(mode)) {
      return jsonResponse(
        { error: "反馈模式无效" },
        { status: 400, cookie: sessionContext.setCookie },
      );
    }
    if (context.subject !== "math") {
      return jsonResponse(
        { error: "当前学科尚无审核完成的 AI 上下文，模型入口暂未开放。" },
        { status: 422, cookie: sessionContext.setCookie },
      );
    }
    if (containsObviousPersonalData(message)) {
      return jsonResponse(
        { error: "请删除姓名、电话、账号、学校或住址等个人信息后再提交。" },
        { status: 422, cookie: sessionContext.setCookie },
      );
    }

    await enforceAiRateLimit({
      request,
      sessionHash: sessionContext.session.tokenHash,
      action: "ai.tutor",
      limits: {
        sessionPerMinute: 5,
        sessionPerDay: 30,
        ipPerMinute: 15,
        ipPerDay: 100,
      },
    });
    const db = getDb();
    const sourceContext = await loadTutorSourceContext(sessionId, context);
    runId = crypto.randomUUID();
    await db.insert(aiRuns).values({
      id: runId,
      sessionId,
      purpose: mode,
      contextId: [
        context.grade,
        context.track,
        context.subject,
        context.section,
        ...sourceContext.sourceRefs.map((source) => `${source.type}:${source.id}`),
      ]
        .join(":")
        .slice(0, 800),
      promptVersion: tutorPromptVersion,
      contentVersion: sourceContext.contentVersion,
      provider: "pending",
      model: "pending",
      status: "pending",
      requestText: message,
    });

    const result = await requestTutorFeedback({
      message,
      mode: mode as "socratic" | "explain" | "check_reasoning",
      context,
      approvedSourceContext: sourceContext.serialized,
    });
    const latencyMs = Date.now() - startedAt;
    await db
      .update(aiRuns)
      .set({
        provider: result.provider,
        model: result.model,
        status: "succeeded",
        responseJson: JSON.stringify(result.feedback),
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        latencyMs,
      })
      .where(eq(aiRuns.id, runId));

    return jsonResponse(
      {
        runId,
        feedback: result.feedback,
        provenance: {
          aiGenerated: true,
          provider: result.provider,
          model: result.model,
          promptVersion: tutorPromptVersion,
          contentVersion: sourceContext.contentVersion,
          sourceRefs: sourceContext.sourceRefs,
        },
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    if (runId && sessionId) {
      try {
        await getDb()
          .update(aiRuns)
          .set({
            status: "failed",
            errorCode:
              error instanceof LlmServiceError ? error.code : "internal_error",
            latencyMs: Date.now() - startedAt,
          })
          .where(and(eq(aiRuns.id, runId), eq(aiRuns.sessionId, sessionId)));
      } catch {
        // Preserve the original provider or database failure.
      }
    }
    if (error instanceof LlmServiceError) {
      return jsonResponse(
        { error: error.message, code: error.code, runId },
        {
          status: error.status,
          cookie: setCookie,
          headers: error.status === 429 ? { "Retry-After": "60" } : undefined,
        },
      );
    }
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message, runId },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function validateContext(value: unknown): TutorContext {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RequestBodyError("学习上下文无效", 400);
  }
  const context = value as Record<string, unknown>;
  if (
    (context.grade !== "高一" && context.grade !== "高三") ||
    (context.track !== "gaokao" &&
      context.track !== "qiangji" &&
      context.track !== "competition") ||
    (context.subject !== "math" &&
      context.subject !== "physics" &&
      context.subject !== "chemistry") ||
    typeof context.region !== "string" ||
    context.region.length > 40 ||
    typeof context.section !== "string" ||
    !sections.has(context.section)
  ) {
    throw new RequestBodyError("学习上下文无效", 400);
  }
  return {
    grade: context.grade,
    track: context.track,
    subject: context.subject,
    region: context.region,
    section: context.section as TutorContext["section"],
    stageId:
      typeof context.stageId === "string" ? context.stageId.slice(0, 80) : undefined,
    questionId:
      typeof context.questionId === "string"
        ? context.questionId.slice(0, 120)
        : undefined,
    paperId: optionalId(context.paperId, 100),
    analysisId: optionalId(context.analysisId, 100),
    planId: optionalId(context.planId, 100),
  };
}

function optionalId(value: unknown, maximum: number) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || value.length > maximum || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new RequestBodyError("学习来源标识无效", 400);
  }
  return value;
}

async function loadTutorSourceContext(sessionId: string, context: TutorContext) {
  const db = getDb();
  const sourceRefs: Array<{
    type: "paper" | "analysis" | "plan" | "question";
    id: string;
    version: string;
  }> = [];
  const approved: Record<string, unknown> = {};

  let paperId = context.paperId;
  if (paperId) {
    const [paper] = await db
      .select({
        id: paperCases.id,
        status: paperCases.status,
        currentParseVersion: paperCases.currentParseVersion,
      })
      .from(paperCases)
      .where(and(eq(paperCases.id, paperId), eq(paperCases.sessionId, sessionId)))
      .limit(1);
    if (!paper) throw new RequestBodyError("引用的试卷不存在或不属于当前会话", 404);
    const items = paper.currentParseVersion
      ? await db
          .select({
            id: paperItems.id,
            questionNumber: paperItems.questionNumber,
            promptText: paperItems.promptText,
            studentAnswer: paperItems.studentAnswer,
            teacherMark: paperItems.teacherMark,
            awardedPointsX100: paperItems.awardedPointsX100,
            maxPointsX100: paperItems.maxPointsX100,
          })
          .from(paperItems)
          .where(
            and(
              eq(paperItems.paperId, paper.id),
              eq(paperItems.parseVersion, paper.currentParseVersion),
              eq(paperItems.reviewStatus, "confirmed"),
            ),
          )
          .orderBy(paperItems.itemOrder)
          .limit(12)
      : [];
    approved.paper = {
      id: paper.id,
      status: paper.status,
      confirmedParseVersion: paper.currentParseVersion,
      confirmedItems: items.map((item) => ({
        id: item.id,
        questionNumber: item.questionNumber,
        promptText: limited(item.promptText, 700),
        studentAnswer: limited(item.studentAnswer, 700),
        teacherMark: limited(item.teacherMark, 400),
        awardedScore:
          item.awardedPointsX100 === null ? null : item.awardedPointsX100 / 100,
        maxScore: item.maxPointsX100 === null ? null : item.maxPointsX100 / 100,
      })),
    };
    sourceRefs.push({
      type: "paper",
      id: paper.id,
      version: String(paper.currentParseVersion),
    });
  }

  const analysisRows = context.analysisId
    ? await db
        .select()
        .from(paperAnalyses)
        .where(
          and(
            eq(paperAnalyses.id, context.analysisId),
            eq(paperAnalyses.sessionId, sessionId),
            eq(paperAnalyses.status, "succeeded"),
          ),
        )
        .limit(1)
    : paperId
      ? await db
          .select()
          .from(paperAnalyses)
          .where(
            and(
              eq(paperAnalyses.paperId, paperId),
              eq(paperAnalyses.sessionId, sessionId),
              eq(paperAnalyses.status, "succeeded"),
            ),
          )
          .orderBy(desc(paperAnalyses.createdAt))
          .limit(1)
      : [];
  const analysis = analysisRows[0];
  if (context.analysisId && (!analysis || (paperId && analysis.paperId !== paperId))) {
    throw new RequestBodyError("引用的分析报告不存在或不属于当前试卷", 404);
  }
  if (analysis) {
    paperId ??= analysis.paperId;
    approved.analysis = compactAnalysis(analysis.resultJson);
    sourceRefs.push({
      type: "analysis",
      id: analysis.id,
      version: `${analysis.parseVersion}:${analysis.promptVersion}`,
    });
  }

  const planRows = context.planId
    ? await db
        .select({
          id: studyPlans.id,
          paperId: studyPlans.paperId,
          status: studyPlans.status,
          version: studyPlans.version,
        })
        .from(studyPlans)
        .where(and(eq(studyPlans.id, context.planId), eq(studyPlans.sessionId, sessionId)))
        .limit(1)
    : paperId
      ? await db
          .select({
            id: studyPlans.id,
            paperId: studyPlans.paperId,
            status: studyPlans.status,
            version: studyPlans.version,
          })
          .from(studyPlans)
          .where(and(eq(studyPlans.paperId, paperId), eq(studyPlans.sessionId, sessionId)))
          .orderBy(desc(studyPlans.createdAt))
          .limit(1)
      : [];
  const plan = planRows[0];
  if (context.planId && (!plan || (paperId && plan.paperId !== paperId))) {
    throw new RequestBodyError("引用的学习计划不存在或不属于当前试卷", 404);
  }
  if (plan) {
    const items = await db
      .select({
        title: studyPlanItems.title,
        instructions: studyPlanItems.instructions,
        evidenceRequirement: studyPlanItems.evidenceRequirement,
        status: studyPlanItems.status,
      })
      .from(studyPlanItems)
      .where(eq(studyPlanItems.planId, plan.id))
      .orderBy(studyPlanItems.itemOrder)
      .limit(12);
    approved.plan = {
      id: plan.id,
      status: plan.status,
      version: plan.version,
      items: items.map((item) => ({
        title: limited(item.title, 200),
        instructions: limited(item.instructions, 500),
        evidenceRequirement: limited(item.evidenceRequirement, 400),
        status: item.status,
      })),
    };
    sourceRefs.push({ type: "plan", id: plan.id, version: String(plan.version) });
  }

  if (context.questionId) {
    const [question] = await db
      .select({
        id: questions.id,
        prompt: questions.prompt,
        optionsJson: questions.optionsJson,
        hintsJson: questions.hintsJson,
        version: questions.version,
      })
      .from(questions)
      .where(and(eq(questions.id, context.questionId), eq(questions.reviewStatus, "published")))
      .limit(1);
    if (!question) throw new RequestBodyError("引用的审核题目不存在或已下线", 404);
    approved.question = {
      id: question.id,
      prompt: limited(question.prompt, 1_200),
      options: safeJson(question.optionsJson),
      hints: safeJson(question.hintsJson),
    };
    sourceRefs.push({ type: "question", id: question.id, version: question.version });
  }

  return {
    serialized: Object.keys(approved).length ? JSON.stringify(approved) : "",
    sourceRefs,
    contentVersion:
      sourceRefs.length > 0
        ? `${tutorContentVersion}:${sourceRefs.map((source) => source.version).join("+")}`.slice(0, 500)
        : tutorContentVersion,
  };
}

function compactAnalysis(raw: string | null) {
  const parsed = safeJson(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const data = parsed as Record<string, unknown>;
  const summary = asRecord(data.summary);
  return {
    summary: summary
      ? {
          headline: limited(summary.headline, 200),
          overallAssessment: limited(summary.overallAssessment, 1_000),
          limitations: limitedArray(summary.limitations, 6, 300),
        }
      : null,
    findings: Array.isArray(data.findings)
      ? data.findings.slice(0, 10).map((value) => {
          const finding = asRecord(value);
          return finding
            ? {
                key: limited(finding.key, 80),
                priority: limited(finding.priority, 30),
                title: limited(finding.title, 240),
                explanation: limited(finding.explanation, 700),
                recommendedAction: limited(finding.recommendedAction, 500),
                evidenceRefs: Array.isArray(finding.evidenceRefs)
                  ? finding.evidenceRefs.slice(0, 3).map((reference) => {
                      const item = asRecord(reference);
                      return item
                        ? {
                            questionNumber: limited(item.questionNumber, 80),
                            field: limited(item.field, 40),
                            quote: limited(item.quote, 320),
                          }
                        : null;
                    }).filter(Boolean)
                  : [],
              }
            : null;
        }).filter(Boolean)
      : [],
  };
}

function safeJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function limited(value: unknown, maximum: number) {
  return typeof value === "string" ? value.slice(0, maximum) : null;
}

function limitedArray(value: unknown, maximumItems: number, maximumLength: number) {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .slice(0, maximumItems)
        .map((item) => item.slice(0, maximumLength))
    : [];
}
