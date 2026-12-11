import { and, eq, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  platformServiceFeedback,
  platformServiceOrders,
  platformServiceOutcomes,
  platformServiceRequests,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { directIdentifierError } from "../../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../../lib/session";

const FEEDBACK_TYPES = new Set([
  "accepted",
  "correction_request",
  "complaint",
]);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const payload = await readJsonObject(request, 6_000);
    const orderId = readOrderId(payload.orderId);
    const feedbackType = readFeedbackType(
      payload.feedbackType ?? payload.type,
    );
    const rating = readRating(payload.rating, feedbackType);
    const comment = readComment(payload.comment, feedbackType);
    const identifierError = directIdentifierError(comment ?? "");
    if (identifierError) throw new RequestBodyError(identifierError, 422);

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
    const outcome = await db.query.platformServiceOutcomes.findFirst({
      where: and(
        eq(platformServiceOutcomes.orderId, orderId),
        eq(platformServiceOutcomes.sessionId, sessionContext.session.id),
        eq(platformServiceOutcomes.cycleNo, owned.order.currentCycle),
      ),
    });

    const now = new Date();
    const feedbackId = crypto.randomUUID();
    const feedbackStatus = feedbackType === "accepted" ? "recorded" : "open";
    const feedbackInsert = db.insert(platformServiceFeedback).values({
      id: feedbackId,
      sessionId: sessionContext.session.id,
      orderId,
      outcomeId: outcome?.id ?? null,
      feedbackType,
      rating,
      comment,
      status: feedbackStatus,
      createdAt: now,
      updatedAt: now,
    });
    const auditInsert = db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId: sessionContext.session.id,
      action: `platform.feedback.${feedbackType}`,
      resourceType: "platform_service_feedback",
      resourceId: feedbackId,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        orderId,
        outcomeId: outcome?.id ?? null,
        cycleNo: outcome?.cycleNo ?? null,
        feedbackType,
        rating,
      }),
    });

    if (feedbackType === "accepted") {
      requireAcceptableOutcome(outcome, owned.order.status);
      await db.batch([
        feedbackInsert,
        db
          .update(platformServiceOutcomes)
          .set({ status: "accepted", acceptedAt: now, updatedAt: now })
          .where(
            and(
              eq(platformServiceOutcomes.id, outcome.id),
              eq(platformServiceOutcomes.status, "pending_acceptance"),
            ),
          ),
        db
          .update(platformServiceOrders)
          .set({
            status: "completed",
            completedAt: now,
            version: sql`${platformServiceOrders.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(platformServiceOrders.id, orderId),
              eq(platformServiceOrders.sessionId, sessionContext.session.id),
              eq(platformServiceOrders.status, "pending_acceptance"),
            ),
          ),
        db
          .update(platformServiceRequests)
          .set({ status: "completed", updatedAt: now })
          .where(
            and(
              eq(platformServiceRequests.id, owned.serviceRequest.id),
              eq(platformServiceRequests.sessionId, sessionContext.session.id),
            ),
          ),
        auditInsert,
      ]);
      return feedbackResponse({
        feedbackId,
        orderId,
        outcomeId: outcome.id,
        feedbackType,
        rating,
        comment,
        status: feedbackStatus,
        orderStatus: "completed",
        currentCycle: owned.order.currentCycle,
        now,
        setCookie,
      });
    }

    if (feedbackType === "correction_request") {
      requireCorrectableOutcome(outcome, owned.order.status);
      const nextCycle = owned.order.currentCycle + 1;
      await db.batch([
        feedbackInsert,
        db
          .update(platformServiceOutcomes)
          .set({ status: "correction_requested", updatedAt: now })
          .where(eq(platformServiceOutcomes.id, outcome.id)),
        db
          .update(platformServiceOrders)
          .set({
            status: "correcting",
            currentCycle: nextCycle,
            completedAt: null,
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
          .set({ status: "correcting", paperId: null, updatedAt: now })
          .where(
            and(
              eq(platformServiceRequests.id, owned.serviceRequest.id),
              eq(platformServiceRequests.sessionId, sessionContext.session.id),
            ),
          ),
        auditInsert,
      ]);
      return feedbackResponse({
        feedbackId,
        orderId,
        outcomeId: outcome.id,
        feedbackType,
        rating,
        comment,
        status: feedbackStatus,
        orderStatus: "correcting",
        currentCycle: nextCycle,
        now,
        setCookie,
      });
    }

    if (owned.order.status === "disputed") {
      throw new RequestBodyError("该服务单已有待处理申诉，请勿重复提交", 409);
    }
    if (owned.order.status === "cancelled") {
      throw new RequestBodyError("已取消的服务单不能提交申诉", 409);
    }
    const outcomeUpdate = outcome
      ? db
          .update(platformServiceOutcomes)
          .set({ status: "disputed", updatedAt: now })
          .where(eq(platformServiceOutcomes.id, outcome.id))
      : null;
    const orderUpdate = db
      .update(platformServiceOrders)
      .set({
        status: "disputed",
        version: sql`${platformServiceOrders.version} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(platformServiceOrders.id, orderId),
          eq(platformServiceOrders.sessionId, sessionContext.session.id),
        ),
      );
    const requestUpdate = db
      .update(platformServiceRequests)
      .set({ status: "disputed", updatedAt: now })
      .where(
        and(
          eq(platformServiceRequests.id, owned.serviceRequest.id),
          eq(platformServiceRequests.sessionId, sessionContext.session.id),
        ),
      );
    if (outcomeUpdate) {
      await db.batch([
        feedbackInsert,
        outcomeUpdate,
        orderUpdate,
        requestUpdate,
        auditInsert,
      ]);
    } else {
      await db.batch([
        feedbackInsert,
        orderUpdate,
        requestUpdate,
        auditInsert,
      ]);
    }
    return feedbackResponse({
      feedbackId,
      orderId,
      outcomeId: outcome?.id ?? null,
      feedbackType,
      rating,
      comment,
      status: feedbackStatus,
      orderStatus: "disputed",
      currentCycle: owned.order.currentCycle,
      now,
      setCookie,
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function requireAcceptableOutcome(
  outcome: typeof platformServiceOutcomes.$inferSelect | undefined,
  orderStatus: string,
): asserts outcome is typeof platformServiceOutcomes.$inferSelect {
  if (
    !outcome ||
    outcome.status !== "pending_acceptance" ||
    outcome.result !== "met" ||
    orderStatus !== "pending_acceptance"
  ) {
    throw new RequestBodyError(
      "只有通过服务端结果判定且正在等待验收的本轮结果才能确认达标",
      409,
    );
  }
}

function requireCorrectableOutcome(
  outcome: typeof platformServiceOutcomes.$inferSelect | undefined,
  orderStatus: string,
): asserts outcome is typeof platformServiceOutcomes.$inferSelect {
  if (
    !outcome ||
    !["pending_acceptance", "correction_required"].includes(outcome.status) ||
    !["pending_acceptance", "correction_required"].includes(orderStatus)
  ) {
    throw new RequestBodyError(
      "请先完成本轮学习证据判定，再申请进入下一轮纠偏",
      409,
    );
  }
}

function feedbackResponse(input: {
  feedbackId: string;
  orderId: string;
  outcomeId: string | null;
  feedbackType: string;
  rating: number | null;
  comment: string | null;
  status: string;
  orderStatus: string;
  currentCycle: number;
  now: Date;
  setCookie: string | null;
}) {
  return jsonResponse(
    {
      ok: true,
      feedback: {
        id: input.feedbackId,
        orderId: input.orderId,
        outcomeId: input.outcomeId,
        feedbackType: input.feedbackType,
        rating: input.rating,
        comment: input.comment,
        status: input.status,
        createdAt: input.now.toISOString(),
      },
      orderStatus: input.orderStatus,
      currentCycle: input.currentCycle,
    },
    { status: 201, cookie: input.setCookie },
  );
}

function readFeedbackType(value: unknown) {
  if (typeof value !== "string" || !FEEDBACK_TYPES.has(value)) {
    throw new RequestBodyError("反馈类型无效", 400);
  }
  return value;
}

function readRating(value: unknown, feedbackType: string) {
  if (feedbackType !== "accepted") return null;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 5
  ) {
    throw new RequestBodyError("确认达标时请选择 1 至 5 星评价", 400);
  }
  return value;
}

function readComment(value: unknown, feedbackType: string) {
  if (value == null || value === "") {
    if (feedbackType === "accepted") return null;
    throw new RequestBodyError("请说明需要纠偏或申诉的原因", 400);
  }
  if (typeof value !== "string") {
    throw new RequestBodyError("反馈说明格式无效", 400);
  }
  const comment = value.trim().normalize("NFKC");
  const minimum = feedbackType === "accepted" ? 0 : 3;
  if (comment.length < minimum || comment.length > 500) {
    throw new RequestBodyError("反馈说明需为 3 至 500 个字符", 400);
  }
  return comment || null;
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
