import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  attempts,
  auditEvents,
  spaceMembers,
  spaces,
  taskAssignments,
  tasks,
} from "../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../lib/http";
import { directIdentifierError } from "../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../lib/session";

const validStatuses = new Set(["draft", "published", "closed"]);
const validAudiences = new Set(["all", "student"]);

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
      return jsonResponse({ error: "班级不存在或无权访问" }, { status: 404 });
    }

    const rows = await loadTaskSummaries(spaceId);
    return jsonResponse(
      { space: ownedClass, tasks: rows },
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
    const payload = await readJsonObject(request, 16_000);
    const context = await getOrCreateDemoSession(request);
    const values = parseTaskPayload(payload);
    if ("error" in values) {
      return jsonResponse({ error: values.error }, { status: 400 });
    }

    const db = getDb();
    const ownedClass = await db.query.spaces.findFirst({
      where: and(
        eq(spaces.id, values.spaceId),
        eq(spaces.ownerSessionId, context.session.id),
        eq(spaces.kind, "class"),
        eq(spaces.status, "active"),
      ),
    });
    if (!ownedClass) {
      return jsonResponse({ error: "班级不存在或无权创建任务" }, { status: 404 });
    }

    const existingTasks = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(eq(tasks.spaceId, values.spaceId))
      .limit(100);
    if (existingTasks.length >= 100) {
      return jsonResponse(
        { error: "当前班级已达到 100 个任务的体验上限" },
        { status: 409, cookie: context.setCookie },
      );
    }

    const studentMembers = await db
      .select({ sessionId: spaceMembers.sessionId })
      .from(spaceMembers)
      .where(
        and(
          eq(spaceMembers.spaceId, values.spaceId),
          eq(spaceMembers.role, "student"),
          eq(spaceMembers.status, "active"),
        ),
      );
    const taskId = crypto.randomUUID();
    const now = new Date();
    const insertTask = db.insert(tasks).values({
        id: taskId,
        spaceId: values.spaceId,
        creatorSessionId: context.session.id,
        title: values.title,
        instructions: values.instructions,
        evidenceTarget: values.evidenceTarget,
        audience: values.audience,
        status: values.status,
        dueAt: values.dueAt,
        createdAt: now,
        updatedAt: now,
      });
    const insertAudit = db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "task.create",
        resourceType: "task",
        resourceId: taskId,
        outcome: "success",
        metadataJson: JSON.stringify({
          spaceId: values.spaceId,
          status: values.status,
          assignmentCount: studentMembers.length,
        }),
      });
    if (values.status === "published" && studentMembers.length) {
      await db.batch([
        insertTask,
        db.insert(taskAssignments).values(
          studentMembers.map((member) => ({
            taskId,
            sessionId: member.sessionId,
            status: "assigned",
            updatedAt: now,
          })),
        ),
        insertAudit,
      ]);
    } else {
      await db.batch([insertTask, insertAudit]);
    }

    const [created] = await loadTaskSummaries(values.spaceId, taskId);
    return jsonResponse(
      { task: created },
      { status: 201, cookie: context.setCookie },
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
    const payload = await readJsonObject(request, 8_000);
    const taskId = typeof payload.taskId === "string" ? payload.taskId : "";
    const status = typeof payload.status === "string" ? payload.status : "";
    if (!taskId || !validStatuses.has(status)) {
      return jsonResponse({ error: "任务或状态无效" }, { status: 400 });
    }

    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const [ownedTask] = await db
      .select({ task: tasks, ownerSessionId: spaces.ownerSessionId })
      .from(tasks)
      .innerJoin(spaces, eq(tasks.spaceId, spaces.id))
      .where(
        and(
          eq(tasks.id, taskId),
          eq(spaces.ownerSessionId, context.session.id),
          eq(spaces.kind, "class"),
          eq(spaces.status, "active"),
        ),
      )
      .limit(1);
    if (!ownedTask) {
      return jsonResponse({ error: "任务不存在或无权修改" }, { status: 404 });
    }

    const updateTask = db
        .update(tasks)
        .set({ status, updatedAt: new Date() })
        .where(eq(tasks.id, taskId));
    const insertAudit = db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "task.status.update",
        resourceType: "task",
        resourceId: taskId,
        outcome: "success",
        metadataJson: JSON.stringify({ status }),
      });
    let assignmentsInserted = false;
    if (status === "published") {
      const studentMembers = await db
        .select({ sessionId: spaceMembers.sessionId })
        .from(spaceMembers)
        .where(
          and(
            eq(spaceMembers.spaceId, ownedTask.task.spaceId),
            eq(spaceMembers.role, "student"),
            eq(spaceMembers.status, "active"),
          ),
        );
      if (studentMembers.length) {
        await db.batch([
          updateTask,
          db
            .insert(taskAssignments)
            .values(
              studentMembers.map((member) => ({
                taskId,
                sessionId: member.sessionId,
                status: "assigned",
                updatedAt: new Date(),
              })),
            )
            .onConflictDoNothing(),
          insertAudit,
        ]);
        assignmentsInserted = true;
      }
    }
    if (!assignmentsInserted) {
      await db.batch([updateTask, insertAudit]);
    }

    const [updated] = await loadTaskSummaries(ownedTask.task.spaceId, taskId);
    return jsonResponse({ task: updated }, { cookie: context.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function loadTaskSummaries(spaceId: string, taskId?: string) {
  const db = getDb();
  const taskRows = await db
    .select()
    .from(tasks)
    .where(
      taskId
        ? and(eq(tasks.spaceId, spaceId), eq(tasks.id, taskId))
        : eq(tasks.spaceId, spaceId),
    )
    .orderBy(desc(tasks.createdAt));
  if (!taskRows.length) return [];

  const taskIds = taskRows.map((task) => task.id);
  const [assignmentRows, attemptRows] = await Promise.all([
    db
      .select({
        taskId: taskAssignments.taskId,
        sessionId: taskAssignments.sessionId,
        status: taskAssignments.status,
      })
      .from(taskAssignments)
      .where(inArray(taskAssignments.taskId, taskIds)),
    db
      .select({ taskId: attempts.taskId, sessionId: attempts.sessionId })
      .from(attempts)
      .where(inArray(attempts.taskId, taskIds)),
  ]);

  return taskRows.map((task) => {
    const assignments = assignmentRows.filter((row) => row.taskId === task.id);
    const submittingSessions = new Set(
      attemptRows
        .filter((row) => row.taskId === task.id)
        .map((row) => row.sessionId),
    );
    return {
      ...task,
      assignedCount: assignments.length,
      completedCount: assignments.filter((row) => row.status === "completed")
        .length,
      submissionCount: submittingSessions.size,
    };
  });
}

function parseTaskPayload(payload: Record<string, unknown>) {
  const spaceId = typeof payload.spaceId === "string" ? payload.spaceId : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const instructions =
    typeof payload.instructions === "string" ? payload.instructions.trim() : "";
  const evidenceTarget =
    typeof payload.evidenceTarget === "string"
      ? payload.evidenceTarget.trim()
      : "";
  const audience =
    typeof payload.audience === "string" ? payload.audience : "all";
  const status = typeof payload.status === "string" ? payload.status : "draft";
  const dueAt = parseDueAt(payload.dueAt);

  if (!spaceId) return { error: "请选择班级" } as const;
  if (title.length < 2 || title.length > 100) {
    return { error: "任务标题长度需为 2 到 100 个字符" } as const;
  }
  if (instructions.length < 2 || instructions.length > 2_000) {
    return { error: "任务说明长度需为 2 到 2000 个字符" } as const;
  }
  if (evidenceTarget.length < 2 || evidenceTarget.length > 500) {
    return { error: "证据目标长度需为 2 到 500 个字符" } as const;
  }
  const privacyError = directIdentifierError(
    title,
    instructions,
    evidenceTarget,
  );
  if (privacyError) return { error: privacyError } as const;
  if (!validAudiences.has(audience) || !validStatuses.has(status)) {
    return { error: "任务受众或状态无效" } as const;
  }
  if (payload.dueAt !== null && payload.dueAt !== undefined && !dueAt) {
    return { error: "截止时间无效" } as const;
  }
  return {
    spaceId,
    title,
    instructions,
    evidenceTarget,
    audience,
    status,
    dueAt,
  };
}

function parseDueAt(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const latest = Date.now() + 366 * 24 * 60 * 60 * 1000;
  if (date.getTime() < Date.now() - 60_000 || date.getTime() > latest) return null;
  return date;
}
