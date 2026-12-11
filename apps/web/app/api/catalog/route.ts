import { and, eq } from "drizzle-orm";

import { getDb } from "../../../db";
import { contentUnits, knowledgeNodes, questions } from "../../../db/schema";
import { jsonResponse, publicError } from "../../../lib/http";
import { getOrCreateDemoSession } from "../../../lib/session";

const validGrades = new Set(["高一", "高二", "高三"]);
const validTracks = new Set(["gaokao", "qiangji", "competition"]);
const validSubjects = new Set([
  "math", "chinese", "english", "physics", "chemistry", "biology",
  "history", "geography", "politics", "informatics",
]);

export async function GET(request: Request) {
  try {
    const context = await getOrCreateDemoSession(request);
    const url = new URL(request.url);
    const grade = url.searchParams.get("grade") ?? "高三";
    const track = url.searchParams.get("track") ?? "gaokao";
    const subject = url.searchParams.get("subject") ?? "math";
    if (
      !validGrades.has(grade) ||
      !validTracks.has(track) ||
      !validSubjects.has(subject)
    ) {
      return jsonResponse({ error: "学习路径无效" }, { status: 400 });
    }

    const db = getDb();
    const nodes = await db
      .select()
      .from(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.grade, grade),
          eq(knowledgeNodes.track, track),
          eq(knowledgeNodes.subject, subject),
          eq(knowledgeNodes.status, "published"),
        ),
      );
    const nodeIds = new Set(nodes.map((node) => node.id));
    const [allUnits, allQuestions] = await Promise.all([
      db
        .select()
        .from(contentUnits)
        .where(eq(contentUnits.reviewStatus, "published")),
      db.select().from(questions).where(eq(questions.reviewStatus, "published")),
    ]);

    return jsonResponse(
      {
        catalogVersion: "grade-specific-catalog-v1",
        requestedPath: { grade, track, subject },
        coverage: nodes.length === 0 ? "unavailable" : "grade_specific",
        nodes,
        units: allUnits
          .filter((unit) => nodeIds.has(unit.nodeId))
          .map((unit) => ({
            id: unit.id,
            nodeId: unit.nodeId,
            title: unit.title,
            unitType: unit.unitType,
            contentJson: unit.contentJson,
            reviewStatus: unit.reviewStatus,
            version: unit.version,
            createdAt: unit.createdAt,
            updatedAt: unit.updatedAt,
          })),
        questions: allQuestions
          .filter((question) => nodeIds.has(question.nodeId))
          .map((question) => ({
            id: question.id,
            nodeId: question.nodeId,
            contentUnitId: question.contentUnitId,
            kind: question.kind,
            prompt: question.prompt,
            optionsJson: question.optionsJson,
            hintsJson: question.hintsJson,
            evidenceType: question.evidenceType,
            reviewStatus: question.reviewStatus,
            version: question.version,
            createdAt: question.createdAt,
            updatedAt: question.updatedAt,
          })),
      },
      { cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}
