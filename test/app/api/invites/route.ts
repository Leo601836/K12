import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";

import { getDb } from "../../../db";
import { auditEvents, invites, spaces } from "../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../lib/http";
import { getOrCreateDemoSession, sha256 } from "../../../lib/session";
import { normalizeInviteCode } from "../../../lib/invite-code";

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const spaceId = new URL(request.url).searchParams.get("spaceId") ?? "";
    const db = getDb();
    const ownedClass = await db.query.spaces.findFirst({
      where: and(
        eq(spaces.id, spaceId),
        eq(spaces.ownerSessionId, context.session.id),
        eq(spaces.kind, "class"),
        eq(spaces.status, "active"),
      ),
    });
    if (!ownedClass) {
      return jsonResponse({ error: "班级不存在或无权访问邀请码" }, { status: 404 });
    }

    const rows = await db
      .select({
        id: invites.id,
        role: invites.role,
        maxUses: invites.maxUses,
        useCount: invites.useCount,
        expiresAt: invites.expiresAt,
        createdAt: invites.createdAt,
      })
      .from(invites)
      .where(
        and(
          eq(invites.spaceId, spaceId),
          eq(invites.createdBySessionId, context.session.id),
          eq(invites.role, "student"),
          isNull(invites.revokedAt),
          gt(invites.expiresAt, new Date()),
          lt(invites.useCount, invites.maxUses),
        ),
      )
      .orderBy(desc(invites.createdAt))
      .limit(20);

    return jsonResponse(
      { invites: rows, codeRecovery: "unavailable" },
      { cookie: context.setCookie },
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
    const payload = await readJsonObject(request, 8_000);
    const spaceId = typeof payload.spaceId === "string" ? payload.spaceId : "";
    const maxUses = validInteger(payload.maxUses, 1, 100, 30);
    const expiresInHours = validInteger(payload.expiresInHours, 1, 168, 24);
    if (!spaceId || maxUses === null || expiresInHours === null) {
      return jsonResponse({ error: "邀请码参数无效" }, { status: 400 });
    }

    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const ownedClass = await db.query.spaces.findFirst({
      where: and(
        eq(spaces.id, spaceId),
        eq(spaces.ownerSessionId, context.session.id),
        eq(spaces.kind, "class"),
        eq(spaces.status, "active"),
      ),
    });
    if (!ownedClass) {
      return jsonResponse({ error: "班级不存在或无权创建邀请码" }, { status: 404 });
    }

    const activeInvites = await db
      .select({ id: invites.id })
      .from(invites)
      .where(
        and(
          eq(invites.spaceId, spaceId),
          isNull(invites.revokedAt),
          gt(invites.expiresAt, new Date()),
          lt(invites.useCount, invites.maxUses),
        ),
      )
      .limit(20);
    if (activeInvites.length >= 20) {
      return jsonResponse(
        { error: "当前班级已有 20 个有效邀请码，请等待过期后再创建" },
        { status: 409 },
      );
    }

    const code = createInviteCode();
    const codeHash = await sha256(normalizeInviteCode(code));
    const inviteId = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresInHours * 60 * 60 * 1000);
    await db.batch([
      db.insert(invites).values({
        id: inviteId,
        spaceId,
        createdBySessionId: context.session.id,
        codeHash,
        role: "student",
        maxUses,
        useCount: 0,
        expiresAt,
        createdAt: now,
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "invite.create",
        resourceType: "class_invite",
        resourceId: inviteId,
        outcome: "success",
        metadataJson: JSON.stringify({ spaceId, maxUses, expiresInHours }),
      }),
    ]);

    return jsonResponse(
      {
        invite: {
          id: inviteId,
          code,
          className: ownedClass.name,
          maxUses,
          useCount: 0,
          expiresAt,
          createdAt: now,
        },
        codeRecovery: "unavailable",
      },
      { status: 201, cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function createInviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = crypto.getRandomValues(new Uint8Array(8));
  const body = Array.from(random, (byte) => alphabet[byte % alphabet.length]).join("");
  return `ZJ-${body.slice(0, 4)}-${body.slice(4)}`;
}

function validInteger(
  value: unknown,
  minimum: number,
  maximum: number,
  fallback: number,
) {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value >= minimum && value <= maximum ? value : null;
}
