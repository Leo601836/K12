import { and, eq } from "drizzle-orm";

import { getDb } from "../../../../../db";
import {
  platformBookmarks,
  platformLearningListItems,
  platformLearningLists,
  platformPublishers,
  platformResourceProgress,
  platformResources,
} from "../../../../../db/schema";
import { jsonResponse, publicError } from "../../../../../lib/http";
import { platformResourceView } from "../../../../../lib/platform";
import { getOrCreateDemoSession } from "../../../../../lib/session";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (id.length > 120 || !/^resource-[a-z0-9-]+$/.test(id)) {
      return jsonResponse({ error: "资源不存在" }, { status: 404 });
    }
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [row] = await db
      .select({ resource: platformResources, publisher: platformPublishers })
      .from(platformResources)
      .innerJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(
        and(
          eq(platformResources.id, id),
          eq(platformResources.reviewStatus, "published"),
          eq(platformPublishers.status, "active"),
        ),
      )
      .limit(1);
    if (!row) {
      return jsonResponse(
        { error: "资源不存在或尚未发布" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }

    const [bookmarkRows, listRows, progressRows] = await Promise.all([
      db
        .select({ resourceId: platformBookmarks.resourceId })
        .from(platformBookmarks)
        .where(
          and(
            eq(platformBookmarks.sessionId, sessionContext.session.id),
            eq(platformBookmarks.resourceId, id),
          ),
        )
        .limit(1),
      db
        .select({ id: platformLearningLists.id })
        .from(platformLearningLists)
        .where(
          and(
            eq(platformLearningLists.sessionId, sessionContext.session.id),
            eq(platformLearningLists.isDefault, true),
          ),
        )
        .limit(1),
      db
        .select({
          status: platformResourceProgress.status,
          lastOpenedAt: platformResourceProgress.lastOpenedAt,
        })
        .from(platformResourceProgress)
        .where(
          and(
            eq(platformResourceProgress.sessionId, sessionContext.session.id),
            eq(platformResourceProgress.resourceId, id),
          ),
        )
        .limit(1),
    ]);
    const activeList = listRows[0] ?? null;
    const listItemRows = activeList
      ? await db
          .select({ resourceId: platformLearningListItems.resourceId })
          .from(platformLearningListItems)
          .where(
            and(
              eq(platformLearningListItems.listId, activeList.id),
              eq(platformLearningListItems.resourceId, id),
            ),
          )
          .limit(1)
      : [];
    const progress = progressRows[0] ?? null;

    return jsonResponse(
      {
        resource: platformResourceView(row.resource, row.publisher),
        viewer: {
          bookmarked: bookmarkRows.length > 0,
          inLearningList: listItemRows.length > 0,
          progress: progress
            ? {
                status: progress.status,
                lastOpenedAt: progress.lastOpenedAt.toISOString(),
              }
            : null,
        },
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}
