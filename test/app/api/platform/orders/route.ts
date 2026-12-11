import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  platformLearningListItems,
  platformLearningLists,
  platformPublishers,
  platformResources,
  platformServiceFeedback,
  platformServiceOrders,
  platformServiceOutcomes,
  platformServiceRequests,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  platformResourceView,
  safeInternalProductPath,
} from "../../../../lib/platform";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const rows = await db
      .select({
        order: platformServiceOrders,
        serviceRequest: platformServiceRequests,
        resource: platformResources,
        publisher: platformPublishers,
      })
      .from(platformServiceOrders)
      .innerJoin(
        platformServiceRequests,
        eq(platformServiceRequests.id, platformServiceOrders.requestId),
      )
      .innerJoin(
        platformResources,
        eq(platformResources.id, platformServiceOrders.resourceId),
      )
      .innerJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(eq(platformServiceOrders.sessionId, sessionContext.session.id))
      .orderBy(desc(platformServiceOrders.createdAt))
      .limit(20);
    const orderIds = rows.map(({ order }) => order.id);
    const [outcomes, feedback] = orderIds.length
      ? await Promise.all([
          db
            .select()
            .from(platformServiceOutcomes)
            .where(
              and(
                eq(platformServiceOutcomes.sessionId, sessionContext.session.id),
                inArray(platformServiceOutcomes.orderId, orderIds),
              ),
            )
            .orderBy(
              desc(platformServiceOutcomes.cycleNo),
              desc(platformServiceOutcomes.createdAt),
            ),
          db
            .select()
            .from(platformServiceFeedback)
            .where(
              and(
                eq(platformServiceFeedback.sessionId, sessionContext.session.id),
                inArray(platformServiceFeedback.orderId, orderIds),
              ),
            )
            .orderBy(desc(platformServiceFeedback.createdAt))
            .limit(100),
        ])
      : [[], []];
    const outcomesByOrder = new Map<string, typeof outcomes>();
    for (const outcome of outcomes) {
      const current = outcomesByOrder.get(outcome.orderId) ?? [];
      current.push(outcome);
      outcomesByOrder.set(outcome.orderId, current);
    }
    const feedbackByOrder = new Map<string, typeof feedback>();
    for (const item of feedback) {
      const current = feedbackByOrder.get(item.orderId) ?? [];
      current.push(item);
      feedbackByOrder.set(item.orderId, current);
    }

    return jsonResponse(
      {
        orders: rows.map(({ order, serviceRequest, resource, publisher }) => {
          const history = outcomesByOrder.get(order.id) ?? [];
          const currentOutcome =
            history.find((outcome) => outcome.cycleNo === order.currentCycle) ??
            history[0] ??
            null;
          return {
            ...orderView(order),
            request: {
              id: serviceRequest.id,
              requestType: serviceRequest.requestType,
              targetOutcome: serviceRequest.targetOutcome,
            },
            resource: platformResourceView(resource, publisher),
            outcome: outcomeView(currentOutcome),
            outcomes: history.map((outcome) => outcomeView(outcome)),
            feedback: (feedbackByOrder.get(order.id) ?? []).map(feedbackView),
          };
        }),
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request, 4_000);
    const requestId = readRequestId(payload.requestId);
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [row] = await db
      .select({
        serviceRequest: platformServiceRequests,
        resource: platformResources,
        publisher: platformPublishers,
      })
      .from(platformServiceRequests)
      .innerJoin(
        platformResources,
        eq(platformResources.id, platformServiceRequests.matchedResourceId),
      )
      .innerJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(
        and(
          eq(platformServiceRequests.id, requestId),
          eq(platformServiceRequests.sessionId, sessionContext.session.id),
        ),
      )
      .limit(1);

    if (!row) {
      return jsonResponse(
        { error: "学习需求不存在或尚未匹配服务" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }
    const accessPath = safeInternalProductPath(row.resource.accessPath);
    if (
      row.publisher.publisherType !== "self_owned" ||
      row.resource.availability !== "available" ||
      !accessPath
    ) {
      return jsonResponse(
        { error: "该匹配目前只是产品预览，不能创建真实学习服务单" },
        { status: 409, cookie: sessionContext.setCookie },
      );
    }

    const existing = await db.query.platformServiceOrders.findFirst({
      where: eq(platformServiceOrders.requestId, requestId),
    });
    if (existing && existing.sessionId !== sessionContext.session.id) {
      return jsonResponse(
        { error: "学习服务单不属于当前会话" },
        { status: 403, cookie: sessionContext.setCookie },
      );
    }

    const now = new Date();
    const order = existing ?? {
      id: crypto.randomUUID(),
      sessionId: sessionContext.session.id,
      requestId,
      resourceId: row.resource.id,
      serviceMode: "self_guided",
      status: "active",
      version: 1,
      currentCycle: 1,
      startedAt: now,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    if (!existing) {
      await db.insert(platformServiceOrders).values(order);
      await db
        .update(platformServiceRequests)
        .set({ status: "ordered", updatedAt: now })
        .where(eq(platformServiceRequests.id, requestId));
    }
    const list = await ensureDefaultList(sessionContext.session.id);
    const [positionRow] = await db
      .select({
        value: sql<number>`coalesce(max(${platformLearningListItems.position}), 0)`,
      })
      .from(platformLearningListItems)
      .where(eq(platformLearningListItems.listId, list.id));
    await db
      .insert(platformLearningListItems)
      .values({
        listId: list.id,
        resourceId: row.resource.id,
        position: Number(positionRow?.value ?? 0) + 1,
      })
      .onConflictDoNothing();
    await db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId: sessionContext.session.id,
      action: "platform.order.activate",
      resourceType: "platform_service_order",
      resourceId: order.id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        requestId,
        resourceId: row.resource.id,
        reused: Boolean(existing),
      }),
    });

    return jsonResponse(
      {
        ok: true,
        order: orderView(order),
        resource: platformResourceView(row.resource, row.publisher),
        navigateTo: serviceWorkspacePath(accessPath, order.id),
      },
      { status: existing ? 200 : 201, cookie: sessionContext.setCookie },
    );
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return jsonResponse({ error: error.message }, { status: 400 });
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function ensureDefaultList(sessionId: string) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(platformLearningLists)
    .where(
      and(
        eq(platformLearningLists.sessionId, sessionId),
        eq(platformLearningLists.isDefault, true),
      ),
    )
    .orderBy(asc(platformLearningLists.createdAt))
    .limit(1);
  if (existing) return existing;
  await db
    .insert(platformLearningLists)
    .values({
      id: crypto.randomUUID(),
      sessionId,
      name: "我的学习单",
      isDefault: true,
    })
    .onConflictDoNothing();
  const [created] = await db
    .select()
    .from(platformLearningLists)
    .where(
      and(
        eq(platformLearningLists.sessionId, sessionId),
        eq(platformLearningLists.isDefault, true),
      ),
    )
    .limit(1);
  if (!created) throw new Error("Failed to create platform learning list");
  return created;
}

function orderView(order: typeof platformServiceOrders.$inferSelect) {
  return {
    id: order.id,
    requestId: order.requestId,
    resourceId: order.resourceId,
    serviceMode: order.serviceMode,
    status: order.status,
    version: order.version,
    currentCycle: order.currentCycle,
    startedAt: order.startedAt.toISOString(),
    completedAt: order.completedAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

function outcomeView(outcome: typeof platformServiceOutcomes.$inferSelect | null) {
  if (!outcome) return null;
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

function feedbackView(item: typeof platformServiceFeedback.$inferSelect) {
  return {
    id: item.id,
    orderId: item.orderId,
    outcomeId: item.outcomeId,
    feedbackType: item.feedbackType,
    rating: item.rating,
    comment: item.comment,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function serviceWorkspacePath(accessPath: string, orderId: string) {
  const separator = accessPath.includes("?") ? "&" : "?";
  return `${accessPath}${separator}serviceOrder=${encodeURIComponent(orderId)}`;
}

function readRequestId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new OrderValidationError("学习需求标识无效");
  }
  return value;
}

class OrderValidationError extends Error {}
