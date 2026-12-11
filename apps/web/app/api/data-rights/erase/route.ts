import { and, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  appSessions,
  auditEvents,
  paperAssets,
  paperCases,
  platformServiceAttemptLinks,
  platformServiceFeedback,
  platformServiceOrders,
  platformServiceOutcomes,
  platformServiceRequests,
  productionSubjectLifecycleEvents,
  productionSubjects,
  productionSubjectSessions,
  rateLimitBuckets,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  clearSessionCookie,
  getOrCreateDemoSession,
  sha256,
} from "../../../../lib/session";
import { deletePaperObjects } from "../../../../lib/papers/storage";

const deletionChunkSize = 100;

export async function DELETE(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站删除请求已被拒绝" }, { status: 403 });
  }

  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const ownership = await db.query.productionSubjectSessions.findFirst({
      where: eq(productionSubjectSessions.sessionId, context.session.id),
    });
    if (!ownership) {
      return jsonResponse({ error: "当前会话没有可验证的数据主体" }, { status: 409 });
    }

    const subject = await db.query.productionSubjects.findFirst({
      where: eq(productionSubjects.id, ownership.subjectId),
    });
    if (!subject || subject.status === "deleted") {
      return jsonResponse({ error: "数据主体已经删除" }, { status: 409 });
    }

    const links = await db
      .select({
        sessionId: productionSubjectSessions.sessionId,
        tokenHash: appSessions.tokenHash,
      })
      .from(productionSubjectSessions)
      .innerJoin(appSessions, eq(appSessions.id, productionSubjectSessions.sessionId))
      .where(eq(productionSubjectSessions.subjectId, subject.id));
    if (!links.some((link) => link.sessionId === context.session.id)) {
      return jsonResponse({ error: "当前主体不拥有此会话" }, { status: 403 });
    }

    // Keep the authenticated session until the final chunk so an interrupted
    // multi-session erasure can be retried by the same subject.
    const orderedLinks = [
      ...links.filter((link) => link.sessionId !== context.session.id),
      ...links.filter((link) => link.sessionId === context.session.id),
    ];
    const sessionIds = orderedLinks.map((link) => link.sessionId);
    const assets = await db
      .select({ objectKey: paperAssets.objectKey })
      .from(paperAssets)
      .innerJoin(paperCases, eq(paperCases.id, paperAssets.paperId))
      .where(inArray(paperCases.sessionId, sessionIds));
    await deletePaperObjects(assets.map((asset) => asset.objectKey));

    if (subject.status === "active") {
      const requestedAt = new Date();
      await db.batch([
        db.insert(productionSubjectLifecycleEvents).values({
          id: crypto.randomUUID(),
          subjectId: subject.id,
          eventType: "deletion_requested",
          actorType: "subject",
          sessionCount: sessionIds.length,
          evidenceJson: JSON.stringify({
            requestSource: "data-rights-api",
            externalIdentifierStored: false,
          }),
          occurredAt: requestedAt,
        }),
        db
          .update(productionSubjects)
          .set({
            status: "deletion_requested",
            deletionRequestedAt: requestedAt,
            updatedAt: requestedAt,
          })
          .where(
            and(
              eq(productionSubjects.id, subject.id),
              eq(productionSubjects.status, "active"),
            ),
          ),
      ]);
    }

    for (const sessionChunk of chunks(sessionIds, deletionChunkSize)) {
      const chunkLinks = orderedLinks.filter((link) =>
        sessionChunk.includes(link.sessionId),
      );
      const subjectHashes = [
        ...chunkLinks.map((link) => `session:${link.tokenHash}`),
        ...(await Promise.all(
          chunkLinks.map(
            async (link) => `session-id:${await sha256(link.sessionId)}`,
          ),
        )),
      ];
      await db.batch([
        db
          .delete(platformServiceAttemptLinks)
          .where(inArray(platformServiceAttemptLinks.sessionId, sessionChunk)),
        db
          .delete(platformServiceFeedback)
          .where(inArray(platformServiceFeedback.sessionId, sessionChunk)),
        db
          .delete(platformServiceOutcomes)
          .where(inArray(platformServiceOutcomes.sessionId, sessionChunk)),
        db
          .delete(platformServiceOrders)
          .where(inArray(platformServiceOrders.sessionId, sessionChunk)),
        db
          .delete(platformServiceRequests)
          .where(inArray(platformServiceRequests.sessionId, sessionChunk)),
        db.delete(auditEvents).where(inArray(auditEvents.sessionId, sessionChunk)),
        db
          .delete(rateLimitBuckets)
          .where(inArray(rateLimitBuckets.subjectHash, subjectHashes)),
        db.delete(appSessions).where(inArray(appSessions.id, sessionChunk)),
      ]);
    }

    const deleted = await db.query.productionSubjects.findFirst({
      where: eq(productionSubjects.id, subject.id),
    });
    if (deleted?.status !== "deleted") {
      throw new Error("数据删除未完成，请稍后重试");
    }

    return jsonResponse(
      {
        ok: true,
        subjectStatus: "deleted",
        deletedSessionCount: sessionIds.length,
        retainedAudit: "minimized_append_only_lifecycle_only",
      },
      { cookie: clearSessionCookie(request) },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function chunks<T>(values: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}
