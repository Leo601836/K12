import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  spaceMembers,
  spaces,
  tasks,
} from "../../../../db/schema";
import { jsonResponse, publicError } from "../../../../lib/http";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const ownedSpaces = await db
      .select({
        id: spaces.id,
        kind: spaces.kind,
        name: spaces.name,
        status: spaces.status,
        createdAt: spaces.createdAt,
      })
      .from(spaces)
      .where(
        and(
          eq(spaces.ownerSessionId, context.session.id),
          inArray(spaces.kind, ["class", "school"]),
          eq(spaces.status, "active"),
        ),
      )
      .orderBy(desc(spaces.createdAt));
    const schoolSpaces = ownedSpaces.filter((space) => space.kind === "school");
    const classSpaces = ownedSpaces.filter((space) => space.kind === "class");
    const classIds = classSpaces.map((space) => space.id);

    const [memberRows, taskRows] = classIds.length
      ? await Promise.all([
          db
            .select({
              spaceId: spaceMembers.spaceId,
              sessionId: spaceMembers.sessionId,
              role: spaceMembers.role,
            })
            .from(spaceMembers)
            .where(
              and(
                inArray(spaceMembers.spaceId, classIds),
                eq(spaceMembers.status, "active"),
              ),
            ),
          db.select().from(tasks).where(inArray(tasks.spaceId, classIds)),
        ])
      : [[], []];
    const taskIds = taskRows.map((task) => task.id);
    const attemptRows = taskIds.length
      ? await db
          .select({
            id: attempts.id,
            taskId: attempts.taskId,
            sessionId: attempts.sessionId,
          })
          .from(attempts)
          .where(inArray(attempts.taskId, taskIds))
      : [];

    const classes = classSpaces.map((space) => {
      const classTasks = taskRows.filter((task) => task.spaceId === space.id);
      const classTaskIds = new Set(classTasks.map((task) => task.id));
      return {
        ...space,
        studentCount: new Set(
          memberRows
            .filter(
              (member) => member.spaceId === space.id && member.role === "student",
            )
            .map((member) => member.sessionId),
        ).size,
        teacherCount: new Set(
          memberRows
            .filter(
              (member) =>
                member.spaceId === space.id &&
                (member.role === "teacher" || member.role === "owner"),
            )
            .map((member) => member.sessionId),
        ).size,
        taskCount: classTasks.length,
        publishedTaskCount: classTasks.filter((task) => task.status === "published")
          .length,
        submissionCount: attemptRows.filter(
          (attempt) => attempt.taskId && classTaskIds.has(attempt.taskId),
        ).length,
      };
    });
    const uniqueStudents = new Set(
      memberRows
        .filter((member) => member.role === "student")
        .map((member) => member.sessionId),
    );
    const uniqueTeachers = new Set(
      memberRows
        .filter(
          (member) => member.role === "teacher" || member.role === "owner",
        )
        .map((member) => member.sessionId),
    );
    const stage = deriveStage(schoolSpaces.length, classSpaces.length, taskRows.length, attemptRows.length);

    return jsonResponse(
      {
        schoolSpaces,
        classes,
        stage,
        summary: {
          schoolSpaceCount: schoolSpaces.length,
          classCount: classSpaces.length,
          studentCount: uniqueStudents.size,
          teacherCount: uniqueTeachers.size,
          taskCount: taskRows.length,
          publishedTaskCount: taskRows.filter((task) => task.status === "published")
            .length,
          submissionCount: attemptRows.length,
        },
        scope: "session_owned",
        generatedAt: new Date().toISOString(),
      },
      { cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function deriveStage(
  schoolCount: number,
  classCount: number,
  taskCount: number,
  attemptCount: number,
) {
  if (schoolCount === 0) return "尚未建立学校空间";
  if (classCount === 0) return "准备期";
  if (taskCount === 0) return "班级接入期";
  if (attemptCount === 0) return "任务验证期";
  return "学习证据验证期";
}
