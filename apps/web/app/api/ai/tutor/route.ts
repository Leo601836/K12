import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  aiRuns,
  paperAnalyses,
  paperCases,
  paperItems,
  questions,
  remediationContentCards,
  remediationCycles,
  remediationTargets,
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
import {
  requestTutorFeedback,
  LlmServiceError,
  publicLlmRetryAfterSeconds,
} from "../../../../lib/llm/client";
import { enforceAiRateLimit } from "../../../../lib/llm/rate-limit";
import { AI_RATE_LIMIT_POLICIES } from "../../../../lib/llm/rate-limit-policy";
import {
  tutorContentVersion,
  tutorPromptVersion,
  type TutorContext,
} from "../../../../lib/llm/prompt";
import {
  reconcileTutorSourceLinks,
  TutorSourceLinkConflictError,
  type TutorSourceLink,
} from "../../../../lib/llm/tutor-source-links";
import {
  gradingContextContentVersion,
  gradingContextForAi,
  loadProductGradingContext,
} from "../../../../lib/grading-context";
import {
  GAOKAO_REGION_NAMES,
  type GaokaoRegionName,
} from "../../../../lib/exam-context";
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
      limits: AI_RATE_LIMIT_POLICIES["ai.tutor"],
    });
    const db = getDb();
    const sourceContext = await loadTutorSourceContext(sessionId, context);
    const effectiveContext = sourceContext.effectiveContext;
    runId = crypto.randomUUID();
    await db.insert(aiRuns).values({
      id: runId,
      sessionId,
      purpose: mode,
      contextId: [
        effectiveContext.grade,
        effectiveContext.track,
        effectiveContext.subject,
        effectiveContext.region,
        effectiveContext.section,
        sourceContext.contentVersion,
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
      context: effectiveContext,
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
      const retryAfterSeconds = publicLlmRetryAfterSeconds(error);
      return jsonResponse(
        { error: error.message, code: error.code, retryAfterSeconds, runId },
        {
          status: error.status,
          cookie: setCookie,
          ...(retryAfterSeconds === null
            ? {}
            : { headers: { "Retry-After": String(retryAfterSeconds) } }),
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
    !GAOKAO_REGION_NAMES.has(context.region) ||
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
    cycleId: optionalId(context.cycleId, 100),
    targetId: optionalId(context.targetId, 100),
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
    type:
      | "paper"
      | "analysis"
      | "plan"
      | "question"
      | "remediation_target"
      | "grading_context";
    id: string;
    version: string;
  }> = [];
  const approved: Record<string, unknown> = {};
  let effectiveContext: TutorContext = { ...context };
  let gradingRegion = context.region as GaokaoRegionName;
  let gradingExamYear = 2026;
  let gradingContextVersion: string | null = null;

  const resolvedSources = await resolveOwnedTutorSourceLinks(
    db,
    sessionId,
    context,
  );
  let paperId = resolvedSources.paperId;
  const analysisId = resolvedSources.analysisId;
  const planId = resolvedSources.planId;
  const cycleId = resolvedSources.cycleId;
  if (paperId) {
    const [paper] = await db
      .select({
        id: paperCases.id,
        status: paperCases.status,
        currentParseVersion: paperCases.currentParseVersion,
        grade: paperCases.grade,
        track: paperCases.track,
        region: paperCases.region,
        subject: paperCases.subject,
        examYear: paperCases.examYear,
      })
      .from(paperCases)
      .where(and(eq(paperCases.id, paperId), eq(paperCases.sessionId, sessionId)))
      .limit(1);
    if (!paper) throw new RequestBodyError("引用的试卷不存在或不属于当前会话", 404);
    if (
      paper.grade !== context.grade ||
      paper.track !== context.track ||
      paper.subject !== context.subject
    ) {
      throw new RequestBodyError("试卷与当前年级、赛道或学科设置不一致", 409);
    }
    gradingRegion = GAOKAO_REGION_NAMES.has(paper.region)
      ? (paper.region as GaokaoRegionName)
      : "全国通用";
    effectiveContext = { ...context, region: gradingRegion };
    const parsedExamYear = Number(paper.examYear ?? "2026");
    if (
      Number.isSafeInteger(parsedExamYear) &&
      parsedExamYear >= 2012 &&
      parsedExamYear <= 2100
    ) {
      gradingExamYear = parsedExamYear;
    }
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

  const analysisRows = analysisId
    ? await db
        .select()
        .from(paperAnalyses)
        .where(
          and(
            eq(paperAnalyses.id, analysisId),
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
  if (analysisId && (!analysis || (paperId && analysis.paperId !== paperId))) {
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

  const planRows = planId
    ? await db
        .select({
          id: studyPlans.id,
          paperId: studyPlans.paperId,
          analysisId: studyPlans.analysisId,
          status: studyPlans.status,
          version: studyPlans.version,
        })
        .from(studyPlans)
        .where(and(eq(studyPlans.id, planId), eq(studyPlans.sessionId, sessionId)))
        .limit(1)
    : analysis
      ? await db
          .select({
            id: studyPlans.id,
            paperId: studyPlans.paperId,
            analysisId: studyPlans.analysisId,
            status: studyPlans.status,
            version: studyPlans.version,
          })
          .from(studyPlans)
          .where(
            and(
              eq(studyPlans.analysisId, analysis.id),
              eq(studyPlans.sessionId, sessionId),
            ),
          )
          .orderBy(desc(studyPlans.createdAt))
          .limit(1)
      : [];
  const plan = planRows[0];
  if (
    planId &&
    (!plan ||
      (paperId && plan.paperId !== paperId) ||
      (analysis && plan.analysisId !== analysis.id))
  ) {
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

  if (context.targetId) {
    const [remediation] = await db
      .select({
        target: remediationTargets,
        cycle: remediationCycles,
        card: remediationContentCards,
      })
      .from(remediationTargets)
      .innerJoin(
        remediationCycles,
        eq(remediationTargets.cycleId, remediationCycles.id),
      )
      .innerJoin(
        remediationContentCards,
        eq(remediationTargets.contentCardId, remediationContentCards.id),
      )
      .where(
        and(
          eq(remediationTargets.id, context.targetId),
          eq(remediationCycles.sessionId, sessionId),
          eq(remediationCycles.mode, "demo"),
          eq(remediationContentCards.releaseStatus, "demo_only"),
          eq(remediationContentCards.sourceKind, "platform_synthesis_draft"),
          eq(remediationContentCards.usageScope, "remediation_demo"),
        ),
      )
      .limit(1);
    if (!remediation) {
      throw new RequestBodyError(
        "引用的逐点补弱目标不存在、不属于当前会话或未通过演示内容门禁",
        404,
      );
    }
    if (
      (cycleId && remediation.cycle.id !== cycleId) ||
      (paperId && remediation.cycle.paperId !== paperId) ||
      (analysisId && remediation.cycle.analysisId !== analysisId) ||
      (planId && remediation.cycle.studyPlanId !== planId)
    ) {
      throw new RequestBodyError("逐点补弱目标与当前试卷、报告或计划不一致", 409);
    }
    if (remediation.target.status === "locked") {
      throw new RequestBodyError("该补弱目标尚未按顺序解锁", 409);
    }
    if (remediation.target.contentCardVersion !== remediation.card.version) {
      throw new RequestBodyError("补弱内容版本不一致，不能交给 AI 助教", 409);
    }
    approved.remediationTarget = {
      id: remediation.target.id,
      sourceFindingKey: remediation.target.sourceFindingKey,
      targetKind: remediation.target.targetKind,
      title: limited(remediation.target.title, 240),
      findingExplanation: limited(remediation.target.findingExplanation, 1_000),
      recommendedAction: limited(remediation.target.recommendedAction, 800),
      evidenceRefs: safeJson(remediation.target.evidenceJson),
      status: remediation.target.status,
      masteryStatus: remediation.target.masteryStatus,
      formalMastery: false,
      cycle: {
        id: remediation.cycle.id,
        number: remediation.cycle.cycleNumber,
        status: remediation.cycle.status,
        mode: remediation.cycle.mode,
        masteryPolicy: remediation.cycle.masteryPolicy,
      },
      content: {
        id: remediation.card.id,
        version: remediation.card.version,
        title: remediation.card.title,
        knowledgeExplanation: limited(
          remediation.card.knowledgeExplanation,
          2_000,
        ),
        methodSteps: safeJson(remediation.card.methodStepsJson),
        commonMistakes: safeJson(remediation.card.commonMistakesJson),
        sourceKind: remediation.card.sourceKind,
        releaseStatus: remediation.card.releaseStatus,
        usageScope: remediation.card.usageScope,
        disclaimer: limited(remediation.card.disclaimer, 800),
      },
    };
    sourceRefs.push({
      type: "remediation_target",
      id: remediation.target.id,
      version: `${remediation.cycle.version}:${remediation.target.version}:${remediation.card.version}`,
    });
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

  if (
    effectiveContext.grade === "高三" &&
    effectiveContext.track === "gaokao" &&
    effectiveContext.subject === "math"
  ) {
    const gradingContext = await loadProductGradingContext({
      region: gradingRegion,
      subject: effectiveContext.subject,
      examYear: gradingExamYear,
      gradeStage: "g3",
    });
    approved.gradingContext = gradingContextForAi(gradingContext);
    gradingContextVersion = await gradingContextContentVersion(gradingContext);
    const profileIds = [
      gradingContext.profiles?.national.id,
      gradingContext.profiles?.regional?.id,
    ].filter((value): value is string => Boolean(value));
    if (profileIds.length > 0) {
      sourceRefs.push({
        type: "grading_context",
        id: profileIds.join("+"),
        version: gradingContextVersion,
      });
    }
  }

  const contentVersion = await stableTutorContentVersion({
    effectiveContext,
    sourceRefs,
    gradingContextVersion,
  });
  return {
    serialized: Object.keys(approved).length ? JSON.stringify(approved) : "",
    sourceRefs,
    contentVersion,
    effectiveContext,
  };
}

async function resolveOwnedTutorSourceLinks(
  db: ReturnType<typeof getDb>,
  sessionId: string,
  context: TutorContext,
) {
  const [analysis, plan, cycle, target] = await Promise.all([
    context.analysisId
      ? db
          .select({
            id: paperAnalyses.id,
            paperId: paperAnalyses.paperId,
          })
          .from(paperAnalyses)
          .where(
            and(
              eq(paperAnalyses.id, context.analysisId),
              eq(paperAnalyses.sessionId, sessionId),
              eq(paperAnalyses.status, "succeeded"),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    context.planId
      ? db
          .select({
            id: studyPlans.id,
            paperId: studyPlans.paperId,
            analysisId: studyPlans.analysisId,
          })
          .from(studyPlans)
          .where(
            and(
              eq(studyPlans.id, context.planId),
              eq(studyPlans.sessionId, sessionId),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    context.cycleId
      ? db
          .select({
            id: remediationCycles.id,
            paperId: remediationCycles.paperId,
            analysisId: remediationCycles.analysisId,
            planId: remediationCycles.studyPlanId,
          })
          .from(remediationCycles)
          .where(
            and(
              eq(remediationCycles.id, context.cycleId),
              eq(remediationCycles.sessionId, sessionId),
              eq(remediationCycles.mode, "demo"),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    context.targetId
      ? db
          .select({
            id: remediationTargets.id,
            cycleId: remediationCycles.id,
            paperId: remediationCycles.paperId,
            analysisId: remediationCycles.analysisId,
            planId: remediationCycles.studyPlanId,
          })
          .from(remediationTargets)
          .innerJoin(
            remediationCycles,
            eq(remediationTargets.cycleId, remediationCycles.id),
          )
          .where(
            and(
              eq(remediationTargets.id, context.targetId),
              eq(remediationCycles.sessionId, sessionId),
              eq(remediationCycles.mode, "demo"),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
  ]);

  if (context.analysisId && !analysis) {
    throw new RequestBodyError(
      "引用的分析报告不存在或不属于当前会话",
      404,
    );
  }
  if (context.planId && !plan) {
    throw new RequestBodyError(
      "引用的学习计划不存在或不属于当前会话",
      404,
    );
  }
  if (context.cycleId && !cycle) {
    throw new RequestBodyError(
      "引用的补弱循环不存在或不属于当前会话",
      404,
    );
  }
  if (context.targetId && !target) {
    throw new RequestBodyError(
      "引用的逐点补弱目标不存在或不属于当前会话",
      404,
    );
  }

  const links: TutorSourceLink[] = [];
  if (analysis) {
    links.push({
      kind: "analysis",
      sourceId: analysis.id,
      paperId: analysis.paperId,
    });
  }
  if (plan) {
    links.push({
      kind: "plan",
      sourceId: plan.id,
      paperId: plan.paperId,
      analysisId: plan.analysisId,
    });
  }
  if (cycle) {
    links.push({
      kind: "cycle",
      sourceId: cycle.id,
      paperId: cycle.paperId,
      analysisId: cycle.analysisId,
      planId: cycle.planId,
    });
  }
  if (target) {
    links.push({
      kind: "target",
      sourceId: target.id,
      paperId: target.paperId,
      analysisId: target.analysisId,
      planId: target.planId,
      cycleId: target.cycleId,
    });
  }

  try {
    return reconcileTutorSourceLinks(
      {
        paperId: context.paperId,
        analysisId: context.analysisId,
        planId: context.planId,
        cycleId: context.cycleId,
      },
      links,
    );
  } catch (error) {
    if (error instanceof TutorSourceLinkConflictError) {
      throw new RequestBodyError(
        "引用的学习来源不属于同一试卷、报告、计划或补弱循环",
        409,
      );
    }
    throw error;
  }
}

async function stableTutorContentVersion(input: {
  effectiveContext: TutorContext;
  sourceRefs: Array<{ type: string; id: string; version: string }>;
  gradingContextVersion: string | null;
}) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify({
        schemaVersion: "tutor-content-context-v2",
        baseVersion: tutorContentVersion,
        effectiveScope: {
          grade: input.effectiveContext.grade,
          track: input.effectiveContext.track,
          subject: input.effectiveContext.subject,
          region: input.effectiveContext.region,
          section: input.effectiveContext.section,
        },
        gradingContextVersion: input.gradingContextVersion,
        sourceRefs: input.sourceRefs,
      }),
    ),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${tutorContentVersion}:context-v2:${hex}`;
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
