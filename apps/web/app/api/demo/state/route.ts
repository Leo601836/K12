import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  appSessions,
  attempts,
  auditEvents,
  profiles,
  rateLimitBuckets,
  stageProgress,
  taskProgress,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  clearSessionCookie,
  getOrCreateDemoSession,
} from "../../../../lib/session";

const validRoles = new Set(["student", "teacher", "school"]);
const validGrades = new Set(["高一", "高三"]);
const validTracks = new Set(["gaokao", "qiangji", "competition"]);
const validSubjects = new Set(["math", "physics", "chemistry"]);
const validRegions = new Set([
  "全国卷",
  "新高考全国卷 I",
  "新高考全国卷 II",
  "北京卷",
  "上海卷",
  "天津卷",
  "浙江卷",
]);
const validStageIds = new Set([
  "intuition",
  "definition",
  "example",
  "homework",
  "method",
  "transfer",
]);

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const profile = await db.query.profiles.findFirst({
      where: eq(profiles.sessionId, context.session.id),
    });
    if (!profile) throw new Error("Profile missing for demo session");

    const [taskRows, stageRows, recentAttempts] = await Promise.all([
      db
        .select()
        .from(taskProgress)
        .where(
          and(
            eq(taskProgress.sessionId, context.session.id),
            eq(taskProgress.completed, true),
          ),
        ),
      db
        .select()
        .from(stageProgress)
        .where(
          and(
            eq(stageProgress.sessionId, context.session.id),
            eq(stageProgress.completed, true),
          ),
        ),
      db
        .select()
        .from(attempts)
        .where(
          and(
            eq(attempts.sessionId, context.session.id),
            eq(attempts.isCorrect, true),
          ),
        )
        .orderBy(desc(attempts.createdAt))
        .limit(100),
    ]);

    const finishedStageIdsByPath: Record<string, string[]> = {};
    for (const row of stageRows) {
      (finishedStageIdsByPath[row.pathKey] ??= []).push(row.stageId);
    }

    const practiceEvidenceByPath: Record<string, "independent" | "hinted"> = {};
    for (const attempt of recentAttempts) {
      if (practiceEvidenceByPath[attempt.pathKey]) continue;
      practiceEvidenceByPath[attempt.pathKey] =
        attempt.hintLevel === 0 ? "independent" : "hinted";
    }

    return jsonResponse(
      {
        state: {
          role: validRoles.has(profile.experienceRole ?? "")
            ? profile.experienceRole
            : null,
          onboardingCompleted: profile.onboardingCompleted,
          grade: profile.grade,
          track: profile.track,
          subject: profile.subject,
          region: profile.region,
          compactMode: profile.compactMode,
          completedTaskIds: taskRows.map((row) => row.taskKey),
          finishedStageIdsByPath,
          practiceEvidenceByPath,
        },
        persistence: "d1",
        expiresAt: context.session.expiresAt.toISOString(),
      },
      { cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request);
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const action = payload.action;

    if (action === "profile") {
      const update: Partial<typeof profiles.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (payload.role !== undefined) {
        if (typeof payload.role !== "string" || !validRoles.has(payload.role)) {
          return jsonResponse({ error: "身份值无效" }, { status: 400 });
        }
        update.experienceRole = payload.role;
      }
      if (payload.onboardingCompleted !== undefined) {
        if (typeof payload.onboardingCompleted !== "boolean") {
          return jsonResponse({ error: "引导状态无效" }, { status: 400 });
        }
        update.onboardingCompleted = payload.onboardingCompleted;
      }
      if (payload.grade !== undefined) {
        if (typeof payload.grade !== "string" || !validGrades.has(payload.grade)) {
          return jsonResponse({ error: "年级值无效" }, { status: 400 });
        }
        update.grade = payload.grade;
      }
      if (payload.track !== undefined) {
        if (typeof payload.track !== "string" || !validTracks.has(payload.track)) {
          return jsonResponse({ error: "赛道值无效" }, { status: 400 });
        }
        update.track = payload.track;
      }
      if (payload.subject !== undefined) {
        if (
          typeof payload.subject !== "string" ||
          !validSubjects.has(payload.subject)
        ) {
          return jsonResponse({ error: "学科值无效" }, { status: 400 });
        }
        update.subject = payload.subject;
      }
      if (payload.region !== undefined) {
        if (typeof payload.region !== "string" || !validRegions.has(payload.region)) {
          return jsonResponse({ error: "区域值无效" }, { status: 400 });
        }
        update.region = payload.region;
      }
      if (payload.compactMode !== undefined) {
        if (typeof payload.compactMode !== "boolean") {
          return jsonResponse({ error: "界面偏好值无效" }, { status: 400 });
        }
        update.compactMode = payload.compactMode;
      }
      await db
        .update(profiles)
        .set(update)
        .where(eq(profiles.sessionId, context.session.id));
      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "profile.update",
        resourceType: "profile",
        resourceId: context.session.id,
        outcome: "success",
        metadataJson: JSON.stringify({ fields: Object.keys(update) }),
      });
      return jsonResponse({ ok: true }, { cookie: context.setCookie });
    }

    if (action === "task") {
      if (typeof payload.taskKey !== "string" || payload.taskKey.length > 160) {
        return jsonResponse({ error: "任务标识无效" }, { status: 400 });
      }
      if (typeof payload.completed !== "boolean") {
        return jsonResponse({ error: "任务状态无效" }, { status: 400 });
      }
      await db
        .insert(taskProgress)
        .values({
          sessionId: context.session.id,
          taskKey: payload.taskKey,
          completed: payload.completed,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [taskProgress.sessionId, taskProgress.taskKey],
          set: { completed: payload.completed, updatedAt: new Date() },
        });
      return jsonResponse({ ok: true }, { cookie: context.setCookie });
    }

    if (action === "stages") {
      if (typeof payload.pathKey !== "string" || !validPathKey(payload.pathKey)) {
        return jsonResponse({ error: "学习路径无效" }, { status: 400 });
      }
      if (!Array.isArray(payload.stageIds)) {
        return jsonResponse({ error: "阶段列表无效" }, { status: 400 });
      }
      const stageIds = Array.from(
        new Set(
          payload.stageIds.filter(
            (id): id is string => typeof id === "string" && validStageIds.has(id),
          ),
        ),
      );
      await db
        .delete(stageProgress)
        .where(
          and(
            eq(stageProgress.sessionId, context.session.id),
            eq(stageProgress.pathKey, payload.pathKey),
          ),
        );
      if (stageIds.length) {
        await db.insert(stageProgress).values(
          stageIds.map((stageId) => ({
            sessionId: context.session.id,
            pathKey: payload.pathKey as string,
            stageId,
            completed: true,
          })),
        );
      }
      return jsonResponse({ ok: true }, { cookie: context.setCookie });
    }

    return jsonResponse({ error: "未知操作" }, { status: 400 });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function DELETE(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    await db.batch([
      db
        .delete(rateLimitBuckets)
        .where(
          eq(
            rateLimitBuckets.subjectHash,
            `session:${context.session.tokenHash}`,
          ),
        ),
      db.delete(appSessions).where(eq(appSessions.id, context.session.id)),
    ]);
    return jsonResponse(
      { ok: true },
      { cookie: clearSessionCookie(request) },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function validPathKey(value: string) {
  const [grade, track, subject, ...rest] = value.split(":");
  return (
    rest.length === 0 &&
    validGrades.has(grade) &&
    validTracks.has(track) &&
    validSubjects.has(subject)
  );
}
