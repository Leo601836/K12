import { and, asc, desc, eq, gte, isNotNull } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  auditEvents,
  paperAnalyses,
  paperCases,
  productAttemptContexts,
  questions,
  stageProgress,
  studyPlans,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  completedStagePrefix,
  parseProductLearningContext,
  PRODUCT_WORKFLOW_STAGE_IDS,
  productLearningPathKey,
  type ProductLearningContext,
} from "../../../../lib/product-learning";
import { directIdentifierError } from "../../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../../lib/session";

const paperIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const genericRequirements = [
  "完成本页学习并提交一段可核对的学习小结",
  "先完成并记录上一阶段，再进入本阶段",
  "先完成并记录上一阶段，再进入本阶段",
  "先完成并记录上一阶段，再进入本阶段",
  "先完成并记录上一阶段，再进入本阶段",
];

const gaokaoPaperRequirements = [
  "上传并保存一份去标识化试卷",
  "完成人工确认并取得一份真实模型分析报告",
  "完成已启动补弱计划中的全部任务",
  "正确完成专项练习并留下数据库作答记录",
  "独立正确完成同目标新题再测",
];

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const context = parseContext(Object.fromEntries(url.searchParams));
    const paperId = readPaperId(url.searchParams.get("paperId"));
    const sessionContext = await getOrCreateDemoSession(request);
    const progress = await loadProgress(
      sessionContext.session.id,
      context,
      paperId,
    );
    return jsonResponse(
      { progress, persistence: "d1" },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request);
    if (payload.action !== "complete_stage") {
      throw new RequestBodyError("未知学习进度操作", 400);
    }
    const context = parseContext(payload);
    const stageId =
      typeof payload.stageId === "string" ? payload.stageId : "";
    if (!PRODUCT_WORKFLOW_STAGE_IDS.includes(stageId as never)) {
      throw new RequestBodyError("学习阶段标识无效", 400);
    }
    const sessionContext = await getOrCreateDemoSession(request);
    const before = await loadProgress(sessionContext.session.id, context, null);
    const requested = before.stages.find((stage) => stage.id === stageId);
    if (!requested) throw new RequestBodyError("学习阶段不存在", 400);
    if (requested.status === "completed") {
      return jsonResponse(
        { ok: true, progress: before, idempotent: true },
        { cookie: sessionContext.setCookie },
      );
    }
    if (requested.status !== "available") {
      throw new RequestBodyError("请先完成前一阶段，再进入当前阶段", 409);
    }
    if (before.completionPolicy === "derived_evidence") {
      throw new RequestBodyError(requested.requirement, 409);
    }
    if (before.completionPolicy === "unavailable") {
      throw new RequestBodyError("该学科内容尚未开放，不能记录虚假完成状态", 409);
    }

    const evidence =
      typeof payload.evidence === "string" ? payload.evidence.trim() : "";
    if (evidence.length < 8 || evidence.length > 1000) {
      throw new RequestBodyError("请用 8–1000 个字符说明本阶段完成了什么", 400);
    }
    const privacyError = directIdentifierError(evidence);
    if (privacyError) throw new RequestBodyError(privacyError, 400);

    const db = getDb();
    const pathKey = productLearningPathKey(context);
    const now = new Date();
    await db.batch([
      db
        .insert(stageProgress)
        .values({
          sessionId: sessionContext.session.id,
          pathKey,
          stageId,
          completed: true,
          responseText: evidence,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            stageProgress.sessionId,
            stageProgress.pathKey,
            stageProgress.stageId,
          ],
          set: { completed: true, responseText: evidence, updatedAt: now },
        }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "product.stage.complete",
        resourceType: "learning_stage",
        resourceId: `${pathKey}:${stageId}`,
        outcome: "success",
        metadataJson: JSON.stringify({
          pathKey,
          stageId,
          completionMode: "self_reported_navigation",
        }),
      }),
    ]);
    const progress = await loadProgress(
      sessionContext.session.id,
      context,
      null,
    );
    return jsonResponse(
      { ok: true, progress, idempotent: false },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function parseContext(input: Record<string, unknown>) {
  const context = parseProductLearningContext(input);
  if (!context) throw new RequestBodyError("学习路径无效", 400);
  return context;
}

function readPaperId(value: string | null) {
  if (!value) return null;
  if (!paperIdPattern.test(value)) {
    throw new RequestBodyError("试卷标识无效", 400);
  }
  return value;
}

async function loadProgress(
  sessionId: string,
  context: ProductLearningContext,
  paperId: string | null,
) {
  const derived =
    context.grade === "g3" &&
    context.track === "gaokao" &&
    context.subject === "math" &&
    context.region === "河南";
  const completionPolicy = derived
    ? "derived_evidence"
    : context.subject === "math"
      ? "self_reported_navigation"
      : "unavailable";
  const pathKey = productLearningPathKey(context);
  const completion = derived
    ? await loadGaokaoPaperCompletion(sessionId, paperId)
    : await loadRecordedCompletion(sessionId, pathKey);
  const completedIds = completedStagePrefix(completion.stageIds);
  const requirements = derived ? gaokaoPaperRequirements : genericRequirements;
  const stages = PRODUCT_WORKFLOW_STAGE_IDS.map((id, index) => ({
    id,
    index,
    status:
      index < completedIds.length
        ? "completed"
        : index === completedIds.length
          ? "available"
          : "locked",
    requirement: requirements[index],
    evidence: completion.evidence[id] ?? null,
  }));
  return {
    pathKey,
    context,
    completionPolicy,
    completedStageIds: completedIds,
    currentStageId:
      PRODUCT_WORKFLOW_STAGE_IDS[completedIds.length] ??
      PRODUCT_WORKFLOW_STAGE_IDS.at(-1),
    nextStageId: PRODUCT_WORKFLOW_STAGE_IDS[completedIds.length] ?? null,
    allCompleted: completedIds.length === PRODUCT_WORKFLOW_STAGE_IDS.length,
    stages,
  };
}

async function loadRecordedCompletion(sessionId: string, pathKey: string) {
  const rows = await getDb()
    .select({
      stageId: stageProgress.stageId,
      responseText: stageProgress.responseText,
      updatedAt: stageProgress.updatedAt,
    })
    .from(stageProgress)
    .where(
      and(
        eq(stageProgress.sessionId, sessionId),
        eq(stageProgress.pathKey, pathKey),
        eq(stageProgress.completed, true),
      ),
    );
  return {
    stageIds: rows.map((row) => row.stageId),
    evidence: Object.fromEntries(
      rows.map((row) => [
        row.stageId,
        {
          mode: "self_reported_navigation",
          summary: row.responseText,
          completedAt: row.updatedAt.toISOString(),
        },
      ]),
    ),
  };
}

async function loadGaokaoPaperCompletion(
  sessionId: string,
  requestedPaperId: string | null,
) {
  const db = getDb();
  const filters = [
    eq(paperCases.sessionId, sessionId),
    eq(paperCases.grade, "高三"),
    eq(paperCases.track, "gaokao"),
    eq(paperCases.subject, "math"),
    eq(paperCases.region, "河南"),
  ];
  if (requestedPaperId) filters.push(eq(paperCases.id, requestedPaperId));
  const [paper] = await db
    .select({
      id: paperCases.id,
      currentParseVersion: paperCases.currentParseVersion,
      updatedAt: paperCases.updatedAt,
    })
    .from(paperCases)
    .where(and(...filters))
    .orderBy(desc(paperCases.createdAt))
    .limit(1);
  if (!paper) return { stageIds: [], evidence: {} };

  const stageIds: string[] = [PRODUCT_WORKFLOW_STAGE_IDS[0]];
  const evidence: Record<string, unknown> = {
    "step-1": {
      mode: "paper",
      resourceId: paper.id,
      completedAt: paper.updatedAt.toISOString(),
    },
  };

  const [analysis] = await db
    .select({ id: paperAnalyses.id, completedAt: paperAnalyses.completedAt })
    .from(paperAnalyses)
    .where(
      and(
        eq(paperAnalyses.sessionId, sessionId),
        eq(paperAnalyses.paperId, paper.id),
        eq(paperAnalyses.parseVersion, paper.currentParseVersion),
        eq(paperAnalyses.status, "succeeded"),
        isNotNull(paperAnalyses.completedAt),
      ),
    )
    .orderBy(desc(paperAnalyses.createdAt))
    .limit(1);
  if (!analysis) return { stageIds, evidence };
  stageIds.push(PRODUCT_WORKFLOW_STAGE_IDS[1]);
  evidence["step-2"] = {
    mode: "current_analysis",
    resourceId: analysis.id,
    parseVersion: paper.currentParseVersion,
    completedAt: analysis.completedAt!.toISOString(),
  };

  const [plan] = await db
    .select({ id: studyPlans.id, completedAt: studyPlans.completedAt })
    .from(studyPlans)
    .where(
      and(
        eq(studyPlans.sessionId, sessionId),
        eq(studyPlans.paperId, paper.id),
        eq(studyPlans.analysisId, analysis.id),
        eq(studyPlans.status, "completed"),
        isNotNull(studyPlans.completedAt),
      ),
    )
    .orderBy(desc(studyPlans.createdAt))
    .limit(1);
  if (!plan) return { stageIds, evidence };
  stageIds.push(PRODUCT_WORKFLOW_STAGE_IDS[2]);
  evidence["step-3"] = {
    mode: "completed_plan",
    resourceId: plan.id,
    analysisId: analysis.id,
    completedAt: plan.completedAt!.toISOString(),
  };

  const attemptRows = await db
    .select({
      id: attempts.id,
      evidenceType: questions.evidenceType,
      hintLevel: attempts.hintLevel,
      createdAt: attempts.createdAt,
    })
    .from(productAttemptContexts)
    .innerJoin(attempts, eq(attempts.id, productAttemptContexts.attemptId))
    .innerJoin(questions, eq(attempts.questionId, questions.id))
    .where(
      and(
        eq(productAttemptContexts.sessionId, sessionId),
        eq(productAttemptContexts.paperId, paper.id),
        eq(productAttemptContexts.analysisId, analysis.id),
        eq(productAttemptContexts.studyPlanId, plan.id),
        eq(productAttemptContexts.pathKey, "高三:gaokao:math"),
        eq(attempts.sessionId, sessionId),
        eq(attempts.pathKey, "高三:gaokao:math"),
        eq(attempts.isCorrect, true),
        gte(attempts.createdAt, plan.completedAt!),
      ),
    )
    .orderBy(asc(attempts.createdAt));
  const practice = attemptRows.find(
    (attempt) => attempt.evidenceType !== "independent_retest",
  );
  if (!practice) return { stageIds, evidence };
  stageIds.push(PRODUCT_WORKFLOW_STAGE_IDS[3]);
  evidence["step-4"] = {
    mode: "correct_practice",
    resourceId: practice.id,
    studyPlanId: plan.id,
    completedAt: practice.createdAt.toISOString(),
  };

  const retest = attemptRows.find(
    (attempt) =>
      attempt.evidenceType === "independent_retest" &&
      attempt.hintLevel === 0 &&
      attempt.createdAt.getTime() >= practice.createdAt.getTime(),
  );
  if (!retest) return { stageIds, evidence };
  stageIds.push(PRODUCT_WORKFLOW_STAGE_IDS[4]);
  evidence["step-5"] = {
    mode: "independent_correct_retest",
    resourceId: retest.id,
    studyPlanId: plan.id,
    completedAt: retest.createdAt.toISOString(),
  };
  return { stageIds, evidence };
}
