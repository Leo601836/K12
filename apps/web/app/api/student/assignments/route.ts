import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  auditEvents,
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
import { directIdentifierError } from "../../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const memberships = await db
      .select({
        id: spaces.id,
        name: spaces.name,
        joinedAt: spaceMembers.joinedAt,
      })
      .from(spaceMembers)
      .innerJoin(spaces, eq(spaceMembers.spaceId, spaces.id))
      .where(
        and(
          eq(spaceMembers.sessionId, context.session.id),
          eq(spaceMembers.role, "student"),
          eq(spaceMembers.status, "active"),
          eq(spaces.kind, "class"),
          eq(spaces.status, "active"),
        ),
      )
      .orderBy(desc(spaceMembers.joinedAt));
    const classIds = memberships.map((membership) => membership.id);
    if (!classIds.length) {
      return jsonResponse(
        { classes: [], assignments: [] },
        { cookie: context.setCookie },
      );
    }

    const assignmentRows = await db
      .select({
        taskId: tasks.id,
        classId: spaces.id,
        className: spaces.name,
        title: tasks.title,
        instructions: tasks.instructions,
        evidenceTarget: tasks.evidenceTarget,
        dueAt: tasks.dueAt,
        taskStatus: tasks.status,
        assignmentStatus: taskAssignments.status,
        completedAt: taskAssignments.completedAt,
        assignedAt: taskAssignments.updatedAt,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(spaces, eq(tasks.spaceId, spaces.id))
      .where(
        and(
          eq(taskAssignments.sessionId, context.session.id),
          inArray(tasks.spaceId, classIds),
          inArray(tasks.status, ["published", "closed"]),
        ),
      )
      .orderBy(desc(taskAssignments.updatedAt));
    const taskIds = assignmentRows.map((assignment) => assignment.taskId);
    const attemptRows = taskIds.length
      ? await db
          .select({
            id: attempts.id,
            taskId: attempts.taskId,
            answer: attempts.answer,
            createdAt: attempts.createdAt,
          })
          .from(attempts)
          .where(
            and(
              eq(attempts.sessionId, context.session.id),
              inArray(attempts.taskId, taskIds),
            ),
          )
          .orderBy(desc(attempts.createdAt))
      : [];

    return jsonResponse(
      {
        classes: memberships,
        assignments: assignmentRows.map((assignment) => {
          const submissions = attemptRows.filter(
            (attempt) => attempt.taskId === assignment.taskId,
          );
          return {
            ...assignment,
            submissionCount: submissions.length,
            latestSubmission: submissions[0] ?? null,
          };
        }),
      },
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
    const payload = await readJsonObject(request, 12_000);
    const taskId = typeof payload.taskId === "string" ? payload.taskId : "";
    const answer = typeof payload.answer === "string" ? payload.answer.trim() : "";
    if (!taskId || answer.length < 2 || answer.length > 4_000) {
      return jsonResponse(
        { error: "任务无效，或文本成果长度不在 2 到 4000 个字符之间" },
        { status: 400 },
      );
    }
    const privacyError = directIdentifierError(answer);
    if (privacyError) {
      return jsonResponse({ error: privacyError }, { status: 400 });
    }

    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const [authorized] = await db
      .select({
        classId: spaces.id,
        className: spaces.name,
        taskTitle: tasks.title,
        evidenceTarget: tasks.evidenceTarget,
      })
      .from(taskAssignments)
      .innerJoin(tasks, eq(taskAssignments.taskId, tasks.id))
      .innerJoin(spaces, eq(tasks.spaceId, spaces.id))
      .innerJoin(
        spaceMembers,
        and(
          eq(spaceMembers.spaceId, spaces.id),
          eq(spaceMembers.sessionId, context.session.id),
        ),
      )
      .where(
        and(
          eq(taskAssignments.taskId, taskId),
          eq(taskAssignments.sessionId, context.session.id),
          eq(tasks.status, "published"),
          eq(spaces.kind, "class"),
          eq(spaces.status, "active"),
          eq(spaceMembers.role, "student"),
          eq(spaceMembers.status, "active"),
        ),
      )
      .limit(1);
    if (!authorized) {
      return jsonResponse(
        { error: "任务不存在、已关闭或不属于当前学生" },
        { status: 404, cookie: context.setCookie },
      );
    }

    const priorSubmissions = await db
      .select({ id: attempts.id })
      .from(attempts)
      .where(
        and(
          eq(attempts.sessionId, context.session.id),
          eq(attempts.taskId, taskId),
        ),
      )
      .limit(20);
    if (priorSubmissions.length >= 20) {
      return jsonResponse(
        { error: "当前任务已达到 20 次文本提交上限" },
        { status: 409, cookie: context.setCookie },
      );
    }

    const attemptId = crypto.randomUUID();
    const now = new Date();
    await db.batch([
      db.insert(attempts).values({
        id: attemptId,
        sessionId: context.session.id,
        taskId,
        questionKey: "classroom-text-v1",
        pathKey: `classroom:${authorized.classId}`,
        answer,
        isCorrect: null,
        hintLevel: 0,
        resultJson: JSON.stringify({
          submissionType: "text_evidence",
          reviewStatus: "submitted",
          evidenceTarget: authorized.evidenceTarget,
        }),
        createdAt: now,
      }),
      db
        .update(taskAssignments)
        .set({ status: "completed", completedAt: now, updatedAt: now })
        .where(
          and(
            eq(taskAssignments.taskId, taskId),
            eq(taskAssignments.sessionId, context.session.id),
          ),
        ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "classroom.task.submit",
        resourceType: "attempt",
        resourceId: attemptId,
        outcome: "success",
        metadataJson: JSON.stringify({
          taskId,
          classId: authorized.classId,
          answerLength: answer.length,
        }),
      }),
    ]);

    return jsonResponse(
      {
        submission: {
          id: attemptId,
          taskId,
          classId: authorized.classId,
          className: authorized.className,
          taskTitle: authorized.taskTitle,
          answer,
          createdAt: now,
          status: "completed",
        },
      },
      { status: 201, cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}
