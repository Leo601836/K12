import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  invites,
  rateLimitBuckets,
  spaceMembers,
  spaces,
  taskAssignments,
  tasks,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import { getOrCreateDemoSession, sha256 } from "../../../../lib/session";
import { normalizeInviteCode } from "../../../../lib/invite-code";

const maxRedeemAttemptsPerMinute = 10;
const maxClassesPerStudentSession = 20;

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request, 4_000);
    const rawCode = typeof payload.code === "string" ? payload.code : "";
    const normalizedCode = normalizeInviteCode(rawCode);
    if (!/^ZJ[A-Z2-9]{8}$/.test(normalizedCode)) {
      return jsonResponse({ error: "邀请码无效、已过期或已用尽" }, { status: 400 });
    }

    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const allowed = await consumeRedeemAttempt(context.session.id);
    if (!allowed) {
      return jsonResponse(
        { error: "尝试次数过多，请一分钟后再试" },
        { status: 429, cookie: context.setCookie },
      );
    }

    const codeHash = await sha256(normalizedCode);
    const now = new Date();
    const invite = await db.query.invites.findFirst({
      where: and(
        eq(invites.codeHash, codeHash),
        eq(invites.role, "student"),
        isNull(invites.revokedAt),
        gt(invites.expiresAt, now),
        lt(invites.useCount, invites.maxUses),
      ),
    });
    if (!invite) {
      return jsonResponse(
        { error: "邀请码无效、已过期或已用尽" },
        { status: 400, cookie: context.setCookie },
      );
    }
    const classSpace = await db.query.spaces.findFirst({
      where: and(
        eq(spaces.id, invite.spaceId),
        eq(spaces.kind, "class"),
        eq(spaces.status, "active"),
      ),
    });
    if (!classSpace) {
      return jsonResponse(
        { error: "邀请码无效、已过期或已用尽" },
        { status: 400, cookie: context.setCookie },
      );
    }
    if (classSpace.ownerSessionId === context.session.id) {
      return jsonResponse(
        { error: "班级创建者不能使用学生邀请码加入自己的班级" },
        { status: 409, cookie: context.setCookie },
      );
    }

    const existingMember = await db.query.spaceMembers.findFirst({
      where: and(
        eq(spaceMembers.spaceId, classSpace.id),
        eq(spaceMembers.sessionId, context.session.id),
        eq(spaceMembers.role, "student"),
        eq(spaceMembers.status, "active"),
      ),
    });
    if (!existingMember) {
      const activeStudentMemberships = await db
        .select({ spaceId: spaceMembers.spaceId })
        .from(spaceMembers)
        .where(
          and(
            eq(spaceMembers.sessionId, context.session.id),
            eq(spaceMembers.role, "student"),
            eq(spaceMembers.status, "active"),
          ),
        )
        .limit(maxClassesPerStudentSession);
      if (activeStudentMemberships.length >= maxClassesPerStudentSession) {
        return jsonResponse(
          { error: "当前体验会话已达到 20 个班级的加入上限" },
          { status: 409, cookie: context.setCookie },
        );
      }
    }
    const publishedTasks = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.spaceId, classSpace.id),
          eq(tasks.status, "published"),
        ),
      );
    if (!existingMember) {
      const [claimed] = await db
        .update(invites)
        .set({ useCount: sql`${invites.useCount} + 1` })
        .where(
          and(
            eq(invites.id, invite.id),
            isNull(invites.revokedAt),
            gt(invites.expiresAt, now),
            lt(invites.useCount, invites.maxUses),
          ),
        )
        .returning({ useCount: invites.useCount });
      if (!claimed) {
        return jsonResponse(
          { error: "邀请码无效、已过期或已用尽" },
          { status: 409, cookie: context.setCookie },
        );
      }
    }

    const insertMember = db
      .insert(spaceMembers)
      .values({
        spaceId: classSpace.id,
        sessionId: context.session.id,
        role: "student",
        status: "active",
        joinedAt: now,
      })
      .onConflictDoUpdate({
        target: [spaceMembers.spaceId, spaceMembers.sessionId],
        set: { role: "student", status: "active", joinedAt: now },
      });
    const insertAudit = db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId: context.session.id,
      action: existingMember ? "invite.redeem.repeat" : "invite.redeem",
      resourceType: "class",
      resourceId: classSpace.id,
      outcome: "success",
      metadataJson: JSON.stringify({
        inviteId: invite.id,
        assignedPublishedTasks: publishedTasks.length,
      }),
    });
    if (publishedTasks.length) {
      await db.batch([
        insertMember,
        db
          .insert(taskAssignments)
          .values(
            publishedTasks.map((task) => ({
              taskId: task.id,
              sessionId: context.session.id,
              status: "assigned",
              updatedAt: now,
            })),
          )
          .onConflictDoNothing(),
        insertAudit,
      ]);
    } else {
      await db.batch([insertMember, insertAudit]);
    }

    return jsonResponse(
      {
        class: { id: classSpace.id, name: classSpace.name },
        alreadyJoined: Boolean(existingMember),
        assignedPublishedTasks: publishedTasks.length,
      },
      { status: existingMember ? 200 : 201, cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function consumeRedeemAttempt(sessionId: string) {
  const db = getDb();
  const bucket = new Date().toISOString().slice(0, 16);
  const subjectHash = `session-id:${await sha256(sessionId)}`;
  const existing = await db.query.rateLimitBuckets.findFirst({
    where: and(
      eq(rateLimitBuckets.subjectHash, subjectHash),
      eq(rateLimitBuckets.action, "invite.redeem"),
      eq(rateLimitBuckets.bucket, bucket),
    ),
  });
  if (existing && existing.requestCount >= maxRedeemAttemptsPerMinute) return false;
  await db
    .insert(rateLimitBuckets)
    .values({
      subjectHash,
      action: "invite.redeem",
      bucket,
      requestCount: 1,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        rateLimitBuckets.subjectHash,
        rateLimitBuckets.action,
        rateLimitBuckets.bucket,
      ],
      set: {
        requestCount: sql`${rateLimitBuckets.requestCount} + 1`,
        updatedAt: new Date(),
      },
    });
  return true;
}
