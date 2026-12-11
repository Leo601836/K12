import { eq, lt } from "drizzle-orm";

import { getDb } from "../db";
import {
  appSessions,
  paperAssets,
  paperCases,
  profiles,
  rateLimitBuckets,
  spaceMembers,
  spaces,
} from "../db/schema";
import { deletePaperObjects } from "./papers/storage";

// Browsers scope cookies by host, not by port. The platform test copy therefore
// needs its own cookie name so it can run beside the validated product on 8788.
const cookieName = "zhijing_platform_test_session";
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
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionLifetimeSeconds * 1000);

  // Every new public session performs an indexed lazy cleanup. This keeps
  // abandoned anonymous learning/AI rows from surviving indefinitely even
  // when their original browser never returns with the expired cookie.
  const expiredPaperAssets = await db
    .select({ objectKey: paperAssets.objectKey })
    .from(paperAssets)
    .innerJoin(paperCases, eq(paperCases.id, paperAssets.paperId))
    .innerJoin(appSessions, eq(appSessions.id, paperCases.sessionId))
    .where(lt(appSessions.expiresAt, now));
  await deletePaperObjects(expiredPaperAssets.map((asset) => asset.objectKey));
  await db.batch([
    db.delete(appSessions).where(lt(appSessions.expiresAt, now)),
    db
      .delete(rateLimitBuckets)
      .where(
        lt(
          rateLimitBuckets.updatedAt,
          new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        ),
      ),
  ]);

  await db.batch([
    db.insert(appSessions).values({
      id: sessionId,
      tokenHash,
      lastSeenAt: now,
      expiresAt,
    }),
    db.insert(profiles).values({
      id: profileId,
      sessionId,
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
