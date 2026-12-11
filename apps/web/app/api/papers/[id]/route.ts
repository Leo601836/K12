import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  aiRuns,
  paperAnalyses,
  paperAssets,
  paperCases,
  paperItems,
  studyPlanItems,
  studyPlans,
} from "../../../../db/schema";
import { jsonResponse, publicError, verifySameOrigin } from "../../../../lib/http";
import {
  deletePaperObjects,
  PaperStorageError,
} from "../../../../lib/papers/storage";
import { getOrCreateDemoSession } from "../../../../lib/session";
import { readExtractionWarnings } from "../../../../lib/papers/extraction-warnings";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const paper = await db.query.paperCases.findFirst({
      where: and(
        eq(paperCases.id, id),
        eq(paperCases.sessionId, sessionContext.session.id),
      ),
    });
    if (!paper) {
      return jsonResponse(
        { error: "试卷不存在或不属于当前会话。" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }

    const [assets, items, analyses, plans, extractionRuns] = await Promise.all([
      db
        .select()
        .from(paperAssets)
        .where(eq(paperAssets.paperId, paper.id))
        .orderBy(paperAssets.assetOrder),
      paper.currentParseVersion > 0
        ? db
            .select()
            .from(paperItems)
            .where(
              and(
                eq(paperItems.paperId, paper.id),
                eq(paperItems.parseVersion, paper.currentParseVersion),
              ),
            )
            .orderBy(paperItems.itemOrder)
        : Promise.resolve([]),
      db
        .select()
        .from(paperAnalyses)
        .where(
          and(
            eq(paperAnalyses.paperId, paper.id),
            eq(paperAnalyses.sessionId, sessionContext.session.id),
          ),
        )
        .orderBy(desc(paperAnalyses.createdAt)),
      db
        .select()
        .from(studyPlans)
        .where(
          and(
            eq(studyPlans.paperId, paper.id),
            eq(studyPlans.sessionId, sessionContext.session.id),
          ),
        )
        .orderBy(desc(studyPlans.createdAt)),
      paper.currentParseVersion > 0
        ? db
            .select({ responseJson: aiRuns.responseJson })
            .from(aiRuns)
            .where(and(
              eq(aiRuns.sessionId, sessionContext.session.id),
              eq(aiRuns.contextId, paper.id),
              eq(aiRuns.purpose, "paper_extract"),
              eq(aiRuns.status, "succeeded"),
            ))
            .orderBy(desc(aiRuns.createdAt))
            .limit(1)
        : Promise.resolve([]),
    ]);
    const planItems = plans.length
      ? await db
          .select()
          .from(studyPlanItems)
          .where(
            inArray(
              studyPlanItems.planId,
              plans.map((plan) => plan.id),
            ),
          )
          .orderBy(studyPlanItems.itemOrder)
      : [];

    return jsonResponse(
      {
        paper: {
          id: paper.id,
          title: paper.title,
          grade: paper.grade,
          track: paper.track,
          subject: paper.subject,
          region: paper.region,
          examYear: paper.examYear,
          paperType: paper.paperType,
          examDate: paper.examDate,
          totalScore:
            paper.totalPointsX100 === null ? null : paper.totalPointsX100 / 100,
          status: paper.status,
          currentParseVersion: paper.currentParseVersion,
          lastErrorCode: paper.lastErrorCode,
          extractionWarnings: readExtractionWarnings(extractionRuns[0]?.responseJson),
          createdAt: paper.createdAt.toISOString(),
          updatedAt: paper.updatedAt.toISOString(),
          assets: assets.map((asset) => ({
            id: asset.id,
            displayName: asset.displayName,
            contentType: asset.contentType,
            byteSize: asset.byteSize,
            order: asset.assetOrder,
            pageCount: asset.pageCount,
            status: asset.processingStatus,
            url: `/api/papers/${paper.id}/assets/${asset.id}`,
          })),
          items: items.map((item) => ({
            id: item.id,
            parseVersion: item.parseVersion,
            order: item.itemOrder,
            questionNumber: item.questionNumber,
            promptText: item.promptText,
            studentAnswer: item.studentAnswer,
            teacherMark: item.teacherMark,
            awardedScore:
              item.awardedPointsX100 === null
                ? null
                : item.awardedPointsX100 / 100,
            maxScore:
              item.maxPointsX100 === null ? null : item.maxPointsX100 / 100,
            pageNumber: item.pageNumber,
            confidence:
              item.confidenceBps === null ? null : item.confidenceBps / 10_000,
            reviewStatus: item.reviewStatus,
          })),
          analyses: analyses.map((analysis) => ({
            id: analysis.id,
            parseVersion: analysis.parseVersion,
            status: analysis.status,
            provider: analysis.provider,
            model: analysis.model,
            promptVersion: analysis.promptVersion,
            result: safeJson(analysis.resultJson),
            errorCode: analysis.errorCode,
            stale: analysis.staleAt !== null,
            createdAt: analysis.createdAt.toISOString(),
            completedAt: analysis.completedAt?.toISOString() ?? null,
          })),
          plans: plans.map((plan) => ({
            id: plan.id,
            analysisId: plan.analysisId,
            title: plan.title,
            status: plan.status,
            version: plan.version,
            createdAt: plan.createdAt.toISOString(),
            updatedAt: plan.updatedAt.toISOString(),
            items: planItems
              .filter((item) => item.planId === plan.id)
              .map((item) => ({
                id: item.id,
                order: item.itemOrder,
                sourceFindingKey: item.sourceFindingKey,
                title: item.title,
                actionType: item.actionType,
                instructions: item.instructions,
                evidenceRequirement: item.evidenceRequirement,
                status: item.status,
                completedAt: item.completedAt?.toISOString() ?? null,
              })),
          })),
        },
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const paper = await db.query.paperCases.findFirst({
      where: and(
        eq(paperCases.id, id),
        eq(paperCases.sessionId, sessionContext.session.id),
      ),
    });
    if (!paper) {
      return jsonResponse(
        { error: "试卷不存在或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }
    const assets = await db
      .select({ objectKey: paperAssets.objectKey })
      .from(paperAssets)
      .where(eq(paperAssets.paperId, paper.id));

    await db
      .update(paperCases)
      .set({ status: "deleting", updatedAt: new Date() })
      .where(
        and(
          eq(paperCases.id, paper.id),
          eq(paperCases.sessionId, sessionContext.session.id),
        ),
      );
    await deletePaperObjects(assets.map((asset) => asset.objectKey));
    await db.batch([
      db
        .delete(paperCases)
        .where(
          and(
            eq(paperCases.id, paper.id),
            eq(paperCases.sessionId, sessionContext.session.id),
          ),
        ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "paper.delete",
        resourceType: "paper_case",
        resourceId: paper.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({ assetCount: assets.length }),
      }),
    ]);

    return jsonResponse({ deleted: true, paperId: paper.id }, { cookie: setCookie });
  } catch (error) {
    if (error instanceof PaperStorageError) {
      return jsonResponse(
        { error: error.message, code: error.code },
        { status: error.status, cookie: setCookie },
      );
    }
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function safeJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
