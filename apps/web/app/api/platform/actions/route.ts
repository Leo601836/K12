import { and, asc, eq, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  platformBookmarks,
  platformLearningListItems,
  platformLearningLists,
  platformPublishers,
  platformResourceProgress,
  platformResources,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import { safeInternalProductPath } from "../../../../lib/platform";
import { getOrCreateDemoSession } from "../../../../lib/session";

const validActions = new Set([
  "bookmark.set",
  "learning_list.add",
  "learning_list.remove",
  "learning_list.move",
  "progress.open",
]);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request, 8_000);
    const action = typeof payload.action === "string" ? payload.action : "";
    if (!validActions.has(action)) {
      return jsonResponse({ error: "平台操作无效" }, { status: 400 });
    }
    const resourceId = readResourceId(payload.resourceId);
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [resourceRow] = await db
      .select({ resource: platformResources, publisher: platformPublishers })
      .from(platformResources)
      .innerJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(
        and(
          eq(platformResources.id, resourceId),
          eq(platformResources.reviewStatus, "published"),
          eq(platformPublishers.status, "active"),
        ),
      )
      .limit(1);
    if (!resourceRow) {
      return jsonResponse(
        { error: "资源不存在或尚未发布" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }

    if (action === "bookmark.set") {
      if (typeof payload.saved !== "boolean") {
        return jsonResponse({ error: "收藏状态无效" }, { status: 400 });
      }
      if (payload.saved) {
        await db
          .insert(platformBookmarks)
          .values({ sessionId: sessionContext.session.id, resourceId })
          .onConflictDoNothing();
      } else {
        await db
          .delete(platformBookmarks)
          .where(
            and(
              eq(platformBookmarks.sessionId, sessionContext.session.id),
              eq(platformBookmarks.resourceId, resourceId),
            ),
          );
      }
      await auditPlatformAction(
        sessionContext.session.id,
        action,
        resourceId,
        { saved: payload.saved },
      );
      return jsonResponse(
        { ok: true, saved: payload.saved },
        { cookie: sessionContext.setCookie },
      );
    }

    if (action === "learning_list.add") {
      if (resourceRow.resource.availability !== "available") {
        return jsonResponse(
          { error: "当前产品尚未开放，不能加入可执行学习方案" },
          { status: 409, cookie: sessionContext.setCookie },
        );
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
          resourceId,
          position: Number(positionRow?.value ?? 0) + 1,
        })
        .onConflictDoNothing();
      await db
        .update(platformLearningLists)
        .set({ updatedAt: new Date() })
        .where(eq(platformLearningLists.id, list.id));
      await auditPlatformAction(sessionContext.session.id, action, resourceId);
      return jsonResponse(
        { ok: true, listId: list.id },
        { cookie: sessionContext.setCookie },
      );
    }

    if (action === "learning_list.remove") {
      const list = await findDefaultList(sessionContext.session.id);
      if (list) {
        await db
          .delete(platformLearningListItems)
          .where(
            and(
              eq(platformLearningListItems.listId, list.id),
              eq(platformLearningListItems.resourceId, resourceId),
            ),
          );
        await normalizeListPositions(list.id);
      }
      await auditPlatformAction(sessionContext.session.id, action, resourceId);
      return jsonResponse(
        { ok: true, listId: list?.id ?? null },
        { cookie: sessionContext.setCookie },
      );
    }

    if (action === "learning_list.move") {
      const direction = payload.direction;
      if (direction !== "up" && direction !== "down") {
        return jsonResponse({ error: "学习单移动方向无效" }, { status: 400 });
      }
      const list = await findDefaultList(sessionContext.session.id);
      if (!list) {
        return jsonResponse(
          { error: "学习单不存在" },
          { status: 404, cookie: sessionContext.setCookie },
        );
      }
      const items = await db
        .select()
        .from(platformLearningListItems)
        .where(eq(platformLearningListItems.listId, list.id))
        .orderBy(
          asc(platformLearningListItems.position),
          asc(platformLearningListItems.createdAt),
        );
      const index = items.findIndex((item) => item.resourceId === resourceId);
      if (index < 0) {
        return jsonResponse(
          { error: "资源不在当前学习单中" },
          { status: 404, cookie: sessionContext.setCookie },
        );
      }
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex >= 0 && targetIndex < items.length) {
        const current = items[index];
        const target = items[targetIndex];
        await db.batch([
          db
            .update(platformLearningListItems)
            .set({ position: target.position, updatedAt: new Date() })
            .where(
              and(
                eq(platformLearningListItems.listId, list.id),
                eq(platformLearningListItems.resourceId, current.resourceId),
              ),
            ),
          db
            .update(platformLearningListItems)
            .set({ position: current.position, updatedAt: new Date() })
            .where(
              and(
                eq(platformLearningListItems.listId, list.id),
                eq(platformLearningListItems.resourceId, target.resourceId),
              ),
            ),
        ]);
      }
      await auditPlatformAction(sessionContext.session.id, action, resourceId, {
        direction,
      });
      return jsonResponse(
        { ok: true, listId: list.id },
        { cookie: sessionContext.setCookie },
      );
    }

    const accessPath = safeInternalProductPath(resourceRow.resource.accessPath);
    if (
      resourceRow.publisher.publisherType !== "self_owned" ||
      resourceRow.resource.availability !== "available" ||
      !accessPath
    ) {
      return jsonResponse(
        { error: "该资源当前仅可预览，尚不能记录为已开始学习" },
        { status: 409, cookie: sessionContext.setCookie },
      );
    }
    const now = new Date();
    await db
      .insert(platformResourceProgress)
      .values({
        sessionId: sessionContext.session.id,
        resourceId,
        status: "in_progress",
        lastOpenedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          platformResourceProgress.sessionId,
          platformResourceProgress.resourceId,
        ],
        set: { status: "in_progress", lastOpenedAt: now, updatedAt: now },
      });
    await auditPlatformAction(sessionContext.session.id, action, resourceId);
    return jsonResponse(
      { ok: true, navigateTo: accessPath },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    if (error instanceof PlatformActionError) {
      return jsonResponse({ error: error.message }, { status: 400 });
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function findDefaultList(sessionId: string) {
  const db = getDb();
  const [list] = await db
    .select()
    .from(platformLearningLists)
    .where(
      and(
        eq(platformLearningLists.sessionId, sessionId),
        eq(platformLearningLists.isDefault, true),
      ),
    )
    .limit(1);
  return list ?? null;
}

async function ensureDefaultList(sessionId: string) {
  const existing = await findDefaultList(sessionId);
  if (existing) return existing;
  const db = getDb();
  await db
    .insert(platformLearningLists)
    .values({
      id: crypto.randomUUID(),
      sessionId,
      name: "我的学习单",
      isDefault: true,
    })
    .onConflictDoNothing();
  const created = await findDefaultList(sessionId);
  if (!created) throw new Error("Failed to create platform learning list");
  return created;
}

async function normalizeListPositions(listId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(platformLearningListItems)
    .where(eq(platformLearningListItems.listId, listId))
    .orderBy(
      asc(platformLearningListItems.position),
      asc(platformLearningListItems.createdAt),
    );
  for (const [index, row] of rows.entries()) {
    if (row.position === index + 1) continue;
    await db
      .update(platformLearningListItems)
      .set({ position: index + 1, updatedAt: new Date() })
      .where(
        and(
          eq(platformLearningListItems.listId, listId),
          eq(platformLearningListItems.resourceId, row.resourceId),
        ),
      );
  }
}

async function auditPlatformAction(
  sessionId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
) {
  await getDb().insert(auditEvents).values({
    id: crypto.randomUUID(),
    sessionId,
    action: `platform.${action}`,
    resourceType: "platform_resource",
    resourceId,
    outcome: "succeeded",
    metadataJson: JSON.stringify(metadata),
  });
}

function readResourceId(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 120 ||
    !/^resource-[a-z0-9-]+$/.test(value)
  ) {
    throw new PlatformActionError("资源标识无效");
  }
  return value;
}

class PlatformActionError extends Error {}
