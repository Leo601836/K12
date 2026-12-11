import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  auditEvents,
  paperAnalyses,
  paperCases,
  platformServiceAttemptLinks,
  platformServiceOrders,
  platformServiceOutcomes,
  platformServiceRequests,
  questions,
  studyPlanItems,
  studyPlans,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { getOrCreateDemoSession } from "../../../../lib/session";

const OUTCOME_POLICY_VERSION = "g3-paper-closed-loop-v1";
const RETEST_QUESTION_ID = "q-gaokao-monotonicity-retest-v1";
const SYNCABLE_ORDER_STATES = new Set([
  "active",
  "correcting",
  "correction_required",
  "pending_acceptance",
]);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const payload = await readJsonObject(request, 2_000);
    const orderId = readOrderId(payload.orderId);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const [owned] = await db
      .select({
        order: platformServiceOrders,
        serviceRequest: platformServiceRequests,
      })
      .from(platformServiceOrders)
      .innerJoin(
        platformServiceRequests,
        eq(platformServiceRequests.id, platformServiceOrders.requestId),
      )
      .where(
        and(
          eq(platformServiceOrders.id, orderId),
          eq(platformServiceOrders.sessionId, sessionContext.session.id),
        ),
      )
      .limit(1);
    if (!owned) {
      return jsonResponse(
        { error: "学习服务单不存在或不属于当前会话" },
        { status: 404, cookie: setCookie },
      );
    }
    if (!SYNCABLE_ORDER_STATES.has(owned.order.status)) {
      throw new RequestBodyError("当前服务单状态不能同步学习结果", 409);
    }
    if (!owned.serviceRequest.paperId) {
      throw new RequestBodyError(
        "当前服务单尚未关联从履约入口上传的试卷，平台不会认领其他学习记录",
        409,
      );
    }

    const existing = await db.query.platformServiceOutcomes.findFirst({
      where: and(
        eq(platformServiceOutcomes.orderId, orderId),
        eq(platformServiceOutcomes.sessionId, sessionContext.session.id),
        eq(platformServiceOutcomes.cycleNo, owned.order.currentCycle),
      ),
    });
    if (existing) {
      return jsonResponse(
        { ok: true, outcome: outcomeView(existing), reused: true },
        { cookie: setCookie },
      );
    }

    const previous =
      owned.order.currentCycle > 1
        ? await db.query.platformServiceOutcomes.findFirst({
            where: and(
              eq(platformServiceOutcomes.orderId, orderId),
              eq(platformServiceOutcomes.sessionId, sessionContext.session.id),
              eq(
                platformServiceOutcomes.cycleNo,
                owned.order.currentCycle - 1,
              ),
            ),
          })
        : null;
    const evidenceNotBefore = previous?.syncedAt ?? owned.order.startedAt;
    const candidates = await db
      .select({ plan: studyPlans, paper: paperCases, analysis: paperAnalyses })
      .from(studyPlans)
      .innerJoin(paperCases, eq(paperCases.id, studyPlans.paperId))
      .innerJoin(paperAnalyses, eq(paperAnalyses.id, studyPlans.analysisId))
      .where(
        and(
          eq(studyPlans.sessionId, sessionContext.session.id),
          eq(studyPlans.status, "completed"),
          gte(studyPlans.completedAt, evidenceNotBefore),
          eq(paperCases.id, owned.serviceRequest.paperId),
          eq(paperCases.sessionId, sessionContext.session.id),
          eq(paperCases.grade, paperGrade(owned.serviceRequest.grade)),
          eq(paperCases.track, owned.serviceRequest.track),
          eq(paperCases.subject, owned.serviceRequest.subject),
          eq(paperCases.region, owned.serviceRequest.region),
          eq(paperAnalyses.sessionId, sessionContext.session.id),
          eq(paperAnalyses.status, "succeeded"),
          isNull(paperAnalyses.staleAt),
          eq(paperAnalyses.parseVersion, paperCases.currentParseVersion),
        ),
      )
      .orderBy(desc(studyPlans.completedAt), desc(studyPlans.createdAt))
      .limit(10);
    const evidence = candidates[0];
    if (!evidence) {
      throw new RequestBodyError(
        owned.order.currentCycle > 1
          ? "尚未找到本轮纠偏后新完成且仍有效的试卷分析与补弱计划"
          : "尚未找到本服务激活后完成且仍有效的试卷分析与补弱计划",
        409,
      );
    }

    const items = await db
      .select({ status: studyPlanItems.status })
      .from(studyPlanItems)
      .where(eq(studyPlanItems.planId, evidence.plan.id));
    const completed = items.filter((item) => item.status === "completed").length;
    if (items.length === 0 || completed !== items.length) {
      throw new RequestBodyError("补弱计划尚未完整提交学习过程证据", 409);
    }
    if (!evidence.plan.completedAt) {
      throw new RequestBodyError("补弱计划没有可核验的完成时间", 409);
    }

    const [retestRow] = await db
      .select({ attempt: attempts })
      .from(attempts)
      .innerJoin(questions, eq(questions.id, attempts.questionId))
      .innerJoin(
        platformServiceAttemptLinks,
        eq(platformServiceAttemptLinks.attemptId, attempts.id),
      )
      .where(
        and(
          eq(attempts.sessionId, sessionContext.session.id),
          eq(
            platformServiceAttemptLinks.sessionId,
            sessionContext.session.id,
          ),
          eq(platformServiceAttemptLinks.orderId, orderId),
          eq(
            platformServiceAttemptLinks.cycleNo,
            owned.order.currentCycle,
          ),
          eq(attempts.questionId, RETEST_QUESTION_ID),
          eq(attempts.questionKey, questions.version),
          eq(
            attempts.pathKey,
            `${paperGrade(owned.serviceRequest.grade)}:${owned.serviceRequest.track}:${owned.serviceRequest.subject}`,
          ),
          eq(questions.evidenceType, "independent_retest"),
          eq(questions.reviewStatus, "published"),
          gte(attempts.createdAt, evidence.plan.completedAt),
        ),
      )
      .orderBy(desc(attempts.createdAt))
      .limit(1);
    if (!retestRow) {
      throw new RequestBodyError(
        "尚未找到补弱计划完成后的平台内独立再测，暂不能生成结果验收单",
        409,
      );
    }

    const retest = retestRow.attempt;
    const met = retest.isCorrect && retest.hintLevel === 0;
    const result = met ? "met" : "not_met";
    const outcomeStatus = met ? "pending_acceptance" : "correction_required";
    const summary = met
      ? `已完成 ${completed}/${items.length} 项补弱任务，并在计划完成后通过平台内 1 次无平台提示独立再测；等待学生确认本轮结果。`
      : `已完成 ${completed}/${items.length} 项补弱任务，但计划完成后的最近一次平台内独立再测未通过；本轮需要继续纠偏。`;
    const now = new Date();
    const outcomeId = crypto.randomUUID();

    await db.batch([
      db.insert(platformServiceOutcomes).values({
        id: outcomeId,
        sessionId: sessionContext.session.id,
        orderId,
        cycleNo: owned.order.currentCycle,
        policyVersion: OUTCOME_POLICY_VERSION,
        paperId: evidence.paper.id,
        analysisId: evidence.analysis.id,
        studyPlanId: evidence.plan.id,
        retestAttemptId: retest.id,
        planItemTotal: items.length,
        planItemCompleted: completed,
        result,
        summary,
        status: outcomeStatus,
        syncedAt: now,
        acceptedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
      db
        .update(platformServiceOrders)
        .set({
          status: outcomeStatus,
          version: sql`${platformServiceOrders.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(platformServiceOrders.id, orderId),
            eq(platformServiceOrders.sessionId, sessionContext.session.id),
            eq(platformServiceOrders.currentCycle, owned.order.currentCycle),
          ),
        ),
      db
        .update(platformServiceRequests)
        .set({ status: outcomeStatus, updatedAt: now })
        .where(
          and(
            eq(platformServiceRequests.id, owned.serviceRequest.id),
            eq(platformServiceRequests.sessionId, sessionContext.session.id),
          ),
        ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "platform.outcome.evaluate",
        resourceType: "platform_service_outcome",
        resourceId: outcomeId,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          orderId,
          cycleNo: owned.order.currentCycle,
          policyVersion: OUTCOME_POLICY_VERSION,
          result,
          paperId: evidence.paper.id,
          analysisId: evidence.analysis.id,
          studyPlanId: evidence.plan.id,
          retestAttemptId: retest.id,
          planItemTotal: items.length,
          planItemCompleted: completed,
        }),
      }),
    ]);

    return jsonResponse(
      {
        ok: true,
        outcome: outcomeView({
          id: outcomeId,
          sessionId: sessionContext.session.id,
          orderId,
          cycleNo: owned.order.currentCycle,
          policyVersion: OUTCOME_POLICY_VERSION,
          paperId: evidence.paper.id,
          analysisId: evidence.analysis.id,
          studyPlanId: evidence.plan.id,
          retestAttemptId: retest.id,
          planItemTotal: items.length,
          planItemCompleted: completed,
          result,
          summary,
          status: outcomeStatus,
          syncedAt: now,
          acceptedAt: null,
          createdAt: now,
          updatedAt: now,
        }),
        reused: false,
      },
      { status: 201, cookie: setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function outcomeView(outcome: typeof platformServiceOutcomes.$inferSelect) {
  return {
    id: outcome.id,
    orderId: outcome.orderId,
    cycleNo: outcome.cycleNo,
    policyVersion: outcome.policyVersion,
    paperId: outcome.paperId,
    analysisId: outcome.analysisId,
    studyPlanId: outcome.studyPlanId,
    retestAttemptId: outcome.retestAttemptId,
    planItemTotal: outcome.planItemTotal,
    planItemCompleted: outcome.planItemCompleted,
    result: outcome.result,
    summary: outcome.summary,
    status: outcome.status,
    syncedAt: outcome.syncedAt.toISOString(),
    acceptedAt: outcome.acceptedAt?.toISOString() ?? null,
  };
}

function paperGrade(grade: string) {
  return grade === "g1" ? "高一" : grade === "g2" ? "高二" : "高三";
}

function readOrderId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new RequestBodyError("学习服务单标识无效", 400);
  }
  return value;
}
