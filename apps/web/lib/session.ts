import { asc, eq, inArray, lt } from "drizzle-orm";

import { getDb } from "../db";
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
  productionSubjects,
  productionSubjectSessions,
  profiles,
  rateLimitBuckets,
  spaceMembers,
  spaces,
} from "../db/schema";
import { deletePaperObjects } from "./papers/storage";

const cookieName = "zhijing_demo_session";
const sessionLifetimeSeconds = 24 * 60 * 60;

export interface DemoSessionContext {
  session: typeof appSessions.$inferSelect;
  setCookie: string | null;
}

export async function getOrCreateDemoSession(
  request: Request,
): Promise<DemoSessionContext> {
  const token = readCookie(request.headers.get("cookie"), cookieName);
  if (token) {
    const tokenHash = await sha256(token);
    const db = getDb();
    const existing = await db.query.appSessions.findFirst({
      where: eq(appSessions.tokenHash, tokenHash),
    });
    if (
      existing &&
      existing.status === "active" &&
      existing.expiresAt.getTime() > Date.now()
    ) {
      await db
        .update(appSessions)
        .set({ lastSeenAt: new Date() })
        .where(eq(appSessions.id, existing.id));
      return { session: existing, setCookie: null };
    }
    if (existing) {
      await db.batch([
        db
          .delete(rateLimitBuckets)
          .where(
            eq(rateLimitBuckets.subjectHash, `session:${existing.tokenHash}`),
          ),
        db.delete(appSessions).where(eq(appSessions.id, existing.id)),
      ]);
    }
  }

  return createDemoSession(request);
}

async function createDemoSession(request: Request): Promise<DemoSessionContext> {
  const db = getDb();
  const rawToken = randomToken(32);
  const tokenHash = await sha256(rawToken);
  const sessionId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const personalSpaceId = crypto.randomUUID();
  const subjectId = `subject:anonymous:${sessionId}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionLifetimeSeconds * 1000);

  // Every new public session performs an indexed lazy cleanup. This keeps
  // abandoned anonymous learning/AI rows from surviving indefinitely even
  // when their original browser never returns with the expired cookie.
  const expiredSessions = await db
    .select({ id: appSessions.id, tokenHash: appSessions.tokenHash })
    .from(appSessions)
    .where(lt(appSessions.expiresAt, now))
    .orderBy(asc(appSessions.expiresAt))
    .limit(250);
  const expiredSessionIds = expiredSessions.map((session) => session.id);
  const expiredPaperAssets = expiredSessionIds.length
    ? await db
        .select({ objectKey: paperAssets.objectKey })
        .from(paperAssets)
        .innerJoin(paperCases, eq(paperCases.id, paperAssets.paperId))
        .where(inArray(paperCases.sessionId, expiredSessionIds))
    : [];
  await deletePaperObjects(expiredPaperAssets.map((asset) => asset.objectKey));
  for (let index = 0; index < expiredSessions.length; index += 250) {
    const sessionChunk = expiredSessions.slice(index, index + 250);
    const sessionIds = sessionChunk.map((session) => session.id);
    const subjectHashes = [
      ...sessionChunk.map((session) => `session:${session.tokenHash}`),
      ...(await Promise.all(
        sessionChunk.map(async (session) => `session-id:${await sha256(session.id)}`),
      )),
    ];
    await db.batch([
      db
        .delete(platformServiceAttemptLinks)
        .where(inArray(platformServiceAttemptLinks.sessionId, sessionIds)),
      db
        .delete(platformServiceFeedback)
        .where(inArray(platformServiceFeedback.sessionId, sessionIds)),
      db
        .delete(platformServiceOutcomes)
        .where(inArray(platformServiceOutcomes.sessionId, sessionIds)),
      db
        .delete(platformServiceOrders)
        .where(inArray(platformServiceOrders.sessionId, sessionIds)),
      db
        .delete(platformServiceRequests)
        .where(inArray(platformServiceRequests.sessionId, sessionIds)),
      db.delete(auditEvents).where(inArray(auditEvents.sessionId, sessionIds)),
      db
        .delete(rateLimitBuckets)
        .where(inArray(rateLimitBuckets.subjectHash, subjectHashes)),
      db.delete(appSessions).where(inArray(appSessions.id, sessionIds)),
    ]);
  }
  await db
    .delete(rateLimitBuckets)
    .where(
      lt(
        rateLimitBuckets.updatedAt,
        new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      ),
    );

  await db.batch([
    db.insert(productionSubjects).values({
      id: subjectId,
      identityKind: "anonymous",
      providerKey: "anonymous-demo-v1",
      providerSubjectHash: tokenHash,
      retentionClass: "anonymous_24h",
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(appSessions).values({
      id: sessionId,
      tokenHash,
      lastSeenAt: now,
      expiresAt,
    }),
    db.insert(productionSubjectSessions).values({
      subjectId,
      sessionId,
      linkedAt: now,
    }),
    db.insert(profiles).values({
      id: profileId,
      sessionId,
      region: "全国通用",
    }),
    db.insert(spaces).values({
      id: personalSpaceId,
      ownerSessionId: sessionId,
      kind: "personal",
      name: "个人学习空间",
    }),
    db.insert(spaceMembers).values({
      spaceId: personalSpaceId,
      sessionId,
      role: "owner",
    }),
  ]);

  const session = await db.query.appSessions.findFirst({
    where: eq(appSessions.id, sessionId),
  });
  if (!session) throw new Error("Failed to create demo session");

  return {
    session,
    setCookie: sessionCookie(rawToken, request),
  };
}

export function clearSessionCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function sessionCookie(token: string, request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionLifetimeSeconds}${secure}`;
}

function readCookie(cookieHeader: string | null, name: string) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) return valueParts.join("=") || null;
  }
  return null;
}

function randomToken(bytes: number) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const value of values) binary += String.fromCharCode(value);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
