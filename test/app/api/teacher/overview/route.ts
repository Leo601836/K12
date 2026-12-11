import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  profiles,
  spaceMembers,
  spaces,
  taskAssignments,
  tasks,
} from "../../../../db/schema";
import { jsonResponse, publicError } from "../../../../lib/http";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const db = getDb();
    const classRows = await db
      .select({
        id: spaces.id,
        name: spaces.name,
        status: spaces.status,
        createdAt: spaces.createdAt,
      })
      .from(spaces)
      .where(
        and(
          eq(spaces.ownerSessionId, context.session.id),
          eq(spaces.kind, "class"),
          eq(spaces.status, "active"),
        ),
      )
      .orderBy(desc(spaces.createdAt));

    const requestedSpaceId = new URL(request.url).searchParams.get("spaceId");
    const activeClass =
      classRows.find((space) => space.id === requestedSpaceId) ?? classRows[0] ?? null;
    if (!activeClass) {
      return jsonResponse(
        {
          classes: [],
          activeClass: null,
          summary: {
            studentCount: 0,
            taskCount: 0,
            publishedTaskCount: 0,
            assignedCount: 0,
            submissionCount: 0,
          },
          tasks: [],
          students: [],
          scope: "session_owned",
          generatedAt: new Date().toISOString(),
        },
        { cookie: context.setCookie },
      );
    }

    const memberRows = await db
      .select({
        sessionId: spaceMembers.sessionId,
        role: spaceMembers.role,
        joinedAt: spaceMembers.joinedAt,
        displayName: profiles.displayName,
      })
      .from(spaceMembers)
      .leftJoin(profiles, eq(spaceMembers.sessionId, profiles.sessionId))
      .where(
        and(
          eq(spaceMembers.spaceId, activeClass.id),
          eq(spaceMembers.role, "student"),
          eq(spaceMembers.status, "active"),
        ),
      )
      .orderBy(desc(spaceMembers.joinedAt));
    const taskRows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.spaceId, activeClass.id))
      .orderBy(desc(tasks.createdAt));
    const taskIds = taskRows.map((task) => task.id);
    const [assignmentRows, attemptRows] = taskIds.length
      ? await Promise.all([
          db
            .select({
              taskId: taskAssignments.taskId,
              sessionId: taskAssignments.sessionId,
              status: taskAssignments.status,
            })
            .from(taskAssignments)
            .where(inArray(taskAssignments.taskId, taskIds)),
          db
            .select({
              id: attempts.id,
              taskId: attempts.taskId,
              sessionId: attempts.sessionId,
              createdAt: attempts.createdAt,
            })
            .from(attempts)
            .where(inArray(attempts.taskId, taskIds))
            .orderBy(desc(attempts.createdAt)),
        ])
      : [[], []];

    const taskSummaries = taskRows.map((task) => {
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

    const students = memberRows.map((member) => {
      const submissions = attemptRows.filter(
        (attempt) => attempt.sessionId === member.sessionId,
      );
      const name = member.displayName?.trim();
      return {
        id: member.sessionId,
        displayName:
          name && name !== "体验用户"
            ? name
            : `体验成员 ${member.sessionId.slice(0, 6)}`,
        joinedAt: member.joinedAt,
        assignedCount: assignmentRows.filter(
          (assignment) => assignment.sessionId === member.sessionId,
        ).length,
        submissionCount: new Set(
          submissions.map((submission) => submission.taskId).filter(Boolean),
        ).size,
        latestSubmissionAt: submissions[0]?.createdAt ?? null,
      };
    });

    return jsonResponse(
      {
        classes: classRows,
        activeClass,
        summary: {
          studentCount: students.length,
          taskCount: taskRows.length,
          publishedTaskCount: taskRows.filter((task) => task.status === "published")
            .length,
          assignedCount: assignmentRows.length,
          submissionCount: new Set(attemptRows.map((row) => row.id)).size,
        },
        tasks: taskSummaries,
        students,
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
