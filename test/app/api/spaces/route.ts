import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../db";
import { auditEvents, spaceMembers, spaces } from "../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../lib/http";
import { directIdentifierError } from "../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../lib/session";

const supportedKinds = ["class", "school"] as const;
type SupportedKind = (typeof supportedKinds)[number];

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const rows = await db
      .select({
        id: spaces.id,
        kind: spaces.kind,
        name: spaces.name,
        status: spaces.status,
        createdAt: spaces.createdAt,
        updatedAt: spaces.updatedAt,
      })
      .from(spaces)
      .where(
        and(
          eq(spaces.ownerSessionId, context.session.id),
          inArray(spaces.kind, [...supportedKinds]),
        ),
      )
      .orderBy(desc(spaces.createdAt));

    return jsonResponse({ spaces: rows }, { cookie: context.setCookie });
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
    const kind = normalizeKind(payload.kind);
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    if (!kind || name.length < 2 || name.length > 60) {
      return jsonResponse(
        { error: "空间类型无效，或名称长度不在 2 到 60 个字符之间" },
        { status: 400 },
      );
    }
    const privacyError = directIdentifierError(name);
    if (privacyError) {
      return jsonResponse({ error: privacyError }, { status: 400 });
    }

    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const ownedSpaces = await db
      .select({ id: spaces.id })
      .from(spaces)
      .where(
        and(
          eq(spaces.ownerSessionId, context.session.id),
          inArray(spaces.kind, [...supportedKinds]),
          eq(spaces.status, "active"),
        ),
      );
    if (ownedSpaces.length >= 12) {
      return jsonResponse(
        { error: "当前体验会话最多可创建 12 个班级或学校空间" },
        { status: 409 },
      );
    }

    const spaceId = crypto.randomUUID();
    const now = new Date();
    await db.batch([
      db.insert(spaces).values({
        id: spaceId,
        ownerSessionId: context.session.id,
        kind,
        name,
        status: "active",
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(spaceMembers).values({
        spaceId,
        sessionId: context.session.id,
        role: kind === "class" ? "teacher" : "school_admin",
        status: "active",
        joinedAt: now,
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "space.create",
        resourceType: kind,
        resourceId: spaceId,
        outcome: "success",
        metadataJson: JSON.stringify({ kind }),
      }),
    ]);

    return jsonResponse(
      {
        space: {
          id: spaceId,
          kind,
          name,
          status: "active",
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201, cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function normalizeKind(value: unknown): SupportedKind | null {
  return typeof value === "string" && supportedKinds.includes(value as SupportedKind)
    ? (value as SupportedKind)
    : null;
}
