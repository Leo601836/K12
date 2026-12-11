import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  auditEvents,
  paperAnalyses,
  paperCases,
  paperItems,
  studyPlanItems,
  studyPlans,
} from "../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../lib/http";
import {
  PaperContractError,
  validatePaperAnalysis,
  type ConfirmedPaperItem,
} from "../../../lib/papers/contracts";
import { directIdentifierError } from "../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../lib/session";

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const rawPaperId = new URL(request.url).searchParams.get("paperId")?.trim();
    const paperId = rawPaperId ? readId(rawPaperId, "试卷") : undefined;
    const plans = await loadPlans(sessionContext.session.id, paperId);
    return jsonResponse({ plans }, { cookie: sessionContext.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const payload = await readJsonObject(request, 8_000);
    const paperId = readId(payload.paperId, "试卷");
    const analysisId = readId(payload.analysisId, "分析报告");
    const selectedFindingKeys = readSelectedKeys(payload.selectedFindingKeys);
    const selectedStepKeys = readSelectedKeys(payload.selectedStepKeys);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const [source] = await db
      .select({ paper: paperCases, analysis: paperAnalyses })
      .from(paperAnalyses)
      .innerJoin(paperCases, eq(paperAnalyses.paperId, paperCases.id))
      .where(
        and(
          eq(paperAnalyses.id, analysisId),
          eq(paperAnalyses.paperId, paperId),
          eq(paperAnalyses.sessionId, sessionContext.session.id),
          eq(paperCases.sessionId, sessionContext.session.id),
          eq(paperAnalyses.status, "succeeded"),
        ),
      )
      .limit(1);
    if (!source) {
      return jsonResponse(
        { error: "分析报告不存在、尚未成功或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }

    if (
      source.analysis.staleAt !== null ||
      source.analysis.parseVersion !== source.paper.currentParseVersion
    ) {
      return jsonResponse(
        { error: "分析报告已因试卷版本变化而失效，请重新分析。", code: "analysis_stale" },
        { status: 409, cookie: setCookie },
      );
    }

    const confirmedRows = await db
      .select()
      .from(paperItems)
      .where(
        and(
          eq(paperItems.paperId, paperId),
          eq(paperItems.parseVersion, source.analysis.parseVersion),
        ),
      )
      .orderBy(paperItems.itemOrder);
    if (
      confirmedRows.length === 0 ||
      confirmedRows.some((item) => item.reviewStatus !== "confirmed")
    ) {
      throw new RequestBodyError("分析报告缺少完整的人工确认题目证据。", 409);
    }
    const verifiedAnalysis = readVerifiedAnalysis(
      source.analysis.resultJson,
      confirmedRows.map(toConfirmedItem),
    );
    const findingKeysFromLegacySteps = selectedStepKeys
      ? new Set(
          verifiedAnalysis.nextSteps
            .filter((step) => selectedStepKeys.has(step.key))
            .flatMap((step) => step.sourceFindingKeys),
        )
      : null;
    if (
      selectedStepKeys &&
      verifiedAnalysis.nextSteps.filter((step) => selectedStepKeys.has(step.key))
        .length !== selectedStepKeys.size
    ) {
      throw new RequestBodyError("选择的旧版计划步骤已经失效，请刷新报告后重试。", 409);
    }
    const findings = verifiedAnalysis.findings.filter((finding) =>
      selectedFindingKeys
        ? selectedFindingKeys.has(finding.key)
        : findingKeysFromLegacySteps
          ? findingKeysFromLegacySteps.has(finding.key)
          : true,
    );
    if (findings.length === 0) {
      throw new RequestBodyError("分析报告没有可用于逐点补弱的诊断问题。", 422);
    }
    if (selectedFindingKeys && findings.length !== selectedFindingKeys.size) {
      throw new RequestBodyError("选择的补弱目标已经失效，请刷新报告后重试。", 409);
    }

    const existing = await db.query.studyPlans.findFirst({
      where: and(
        eq(studyPlans.analysisId, analysisId),
        eq(studyPlans.sessionId, sessionContext.session.id),
      ),
    });
    if (existing) {
      return jsonResponse(
        { error: "这份分析报告已经生成过计划草稿。", planId: existing.id },
        { status: 409, cookie: setCookie },
      );
    }

    const planId = crypto.randomUUID();
    const now = new Date();
    const identifierError = directIdentifierError(
      source.paper.title,
      ...findings.flatMap((finding) => [
        finding.title,
        finding.explanation,
        finding.recommendedAction,
      ]),
    );
    if (identifierError) throw new RequestBodyError(identifierError, 422);
    await db.batch([
      db.insert(studyPlans).values({
        id: planId,
        sessionId: sessionContext.session.id,
        paperId,
        analysisId,
        title: `${source.paper.title} · 补弱计划`,
        status: "draft",
        version: 1,
        createdAt: now,
        updatedAt: now,
      }),
      ...findings.map((finding, index) =>
        db.insert(studyPlanItems).values({
          id: crypto.randomUUID(),
          planId,
          itemOrder: index + 1,
          sourceFindingKey: JSON.stringify([finding.key]),
          title: finding.title,
          actionType: remediationActionType(finding.type),
          instructions: `${finding.explanation}\n建议行动：${finding.recommendedAction}`,
          evidenceRequirement:
            "依次完成知识与方法学习、易题、中题和高考难度题；掌握状态由服务端策略生成。",
          status: "pending",
          createdAt: now,
          updatedAt: now,
        }),
      ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "study_plan.create",
        resourceType: "study_plan",
        resourceId: planId,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          paperId,
          analysisId,
          itemCount: findings.length,
          source: "analysis_findings_v2",
        }),
      }),
    ]);

    const [plan] = await loadPlans(sessionContext.session.id, paperId, planId);
    return jsonResponse({ plan }, { status: 201, cookie: setCookie });
  } catch (error) {
    if (isPlanVersionConflict(error)) {
      return jsonResponse(
        { error: "这份分析报告已经生成过计划草稿。" },
        { status: 409, cookie: setCookie },
      );
    }
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

export async function loadPlans(
  sessionId: string,
  paperId?: string,
  planId?: string,
) {
  const db = getDb();
  const filters = [eq(studyPlans.sessionId, sessionId)];
  if (paperId) filters.push(eq(studyPlans.paperId, paperId));
  if (planId) filters.push(eq(studyPlans.id, planId));
  const plans = await db
    .select()
    .from(studyPlans)
    .where(and(...filters))
    .orderBy(desc(studyPlans.createdAt));
  const items = plans.length
    ? await db
        .select()
        .from(studyPlanItems)
        .where(inArray(studyPlanItems.planId, plans.map((plan) => plan.id)))
        .orderBy(studyPlanItems.itemOrder)
    : [];
  return plans.map((plan) => ({
    id: plan.id,
    paperId: plan.paperId,
    analysisId: plan.analysisId,
    title: plan.title,
    status: plan.status,
    version: plan.version,
    activatedAt: plan.activatedAt?.toISOString() ?? null,
    completedAt: plan.completedAt?.toISOString() ?? null,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    items: items
      .filter((item) => item.planId === plan.id)
      .map((item) => ({
        id: item.id,
        order: item.itemOrder,
        sourceFindingKey: item.sourceFindingKey,
        sourceFindingKeys: parseFindingKeys(item.sourceFindingKey),
        title: item.title,
        actionType: item.actionType,
        instructions: item.instructions,
        evidenceRequirement: item.evidenceRequirement,
        completionEvidence: item.completionEvidenceText,
        status: item.status,
        completedAt: item.completedAt?.toISOString() ?? null,
      })),
  }));
}

function readId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{8,80}$/.test(value)) {
    throw new RequestBodyError(`${label}编号无效。`, 400);
  }
  return value;
}

function remediationActionType(type: string) {
  return (
    {
      knowledge: "knowledge_review",
      method: "method_review",
      calculation: "calculation_review",
      reading: "reading_review",
      format: "format_review",
      time_management: "method_review",
      unclassified: "diagnostic_review",
    } as Record<string, string>
  )[type] ?? "diagnostic_review";
}

function readSelectedKeys(value: unknown) {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) {
    throw new RequestBodyError("计划步骤选择无效。", 400);
  }
  const keys = value.map((item) =>
    typeof item === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(item)
      ? item
      : "",
  );
  if (keys.some((key) => !key) || new Set(keys).size !== keys.length) {
    throw new RequestBodyError("计划步骤选择无效。", 400);
  }
  return new Set(keys);
}

function readVerifiedAnalysis(
  resultJson: string | null,
  confirmedItems: ConfirmedPaperItem[],
) {
  let parsed: unknown;
  try {
    parsed = resultJson ? JSON.parse(resultJson) : null;
  } catch {
    throw new RequestBodyError("分析报告已损坏，不能生成计划。", 409);
  }
  try {
    return validatePaperAnalysis(parsed, confirmedItems);
  } catch (error) {
    if (error instanceof PaperContractError) {
      throw new RequestBodyError("分析报告的结构或证据链已损坏，不能生成计划。", 409);
    }
    throw error;
  }
}

function isPlanVersionConflict(error: unknown) {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    const message =
      current instanceof Error ? current.message : String(current ?? "");
    if (
      /UNIQUE constraint failed/i.test(message) &&
      /study_plans(?:\.analysis_id|_analysis_(?:version_)?uq)/i.test(message)
    ) {
      return true;
    }
    current =
      typeof current === "object" && current && "cause" in current
        ? (current as { cause?: unknown }).cause
        : null;
  }
  return false;
}

function toConfirmedItem(item: typeof paperItems.$inferSelect): ConfirmedPaperItem {
  return {
    id: item.id,
    questionNumber: item.questionNumber,
    promptText: item.promptText,
    studentAnswer: item.studentAnswer,
    teacherMark: item.teacherMark,
    awardedScore:
      item.awardedPointsX100 === null ? null : item.awardedPointsX100 / 100,
    maxScore: item.maxPointsX100 === null ? null : item.maxPointsX100 / 100,
    pageNumber: item.pageNumber,
  };
}

function parseFindingKeys(value: string | null) {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      Array.isArray(parsed) &&
      parsed.every((item) => typeof item === "string")
    ) {
      return parsed;
    }
  } catch {
    // Accept the comma-separated format written by the first local build.
  }
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
