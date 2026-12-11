import { and, desc, eq, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";

import { getDb } from "../../../../../db";
import {
  aiRuns,
  auditEvents,
  paperAnalyses,
  paperCases,
  paperItems,
} from "../../../../../db/schema";
import { jsonResponse, publicError, verifySameOrigin } from "../../../../../lib/http";
import {
  LlmServiceError,
  publicLlmRetryAfterSeconds,
} from "../../../../../lib/llm/client";
import { enforceAiRateLimit } from "../../../../../lib/llm/rate-limit";
import { AI_RATE_LIMIT_POLICIES } from "../../../../../lib/llm/rate-limit-policy";
import {
  paperAnalysisFailureDetails,
  paperAnalysisContentVersion,
  requestPaperAnalysis,
} from "../../../../../lib/papers/ai";
import {
  buildPaperAnalysisEvidenceCatalog,
  PaperContractError,
  paperAnalysisPromptVersion,
  paperAnalysisProviderItems,
  type ConfirmedPaperItem,
  type PaperAnalysisResult,
} from "../../../../../lib/papers/contracts";
import {
  paperAnalysisPublicErrorCode,
  paperAnalysisRetryAfterSeconds,
  safeAnalysisIdentity,
} from "../../../../../lib/papers/analysis-diagnostics";
import {
  gradingContextContentVersion,
  gradingContextForAi,
  loadProductGradingContext,
} from "../../../../../lib/grading-context";
import {
  GAOKAO_REGION_NAMES,
  type GaokaoRegionName,
} from "../../../../../lib/exam-context";
import {
  hasFreshPaperRunLease,
  paperRunLeaseExpiredBefore,
} from "../../../../../lib/papers/run-lease";
import { getOrCreateDemoSession } from "../../../../../lib/session";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    const paper = await findOwnedPaper(id, sessionContext.session.id);
    if (!paper) {
      return jsonResponse(
        { error: "试卷不存在或不属于当前会话。" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }
    const rows = await getDb()
      .select()
      .from(paperAnalyses)
      .where(
        and(
          eq(paperAnalyses.paperId, paper.id),
          eq(paperAnalyses.sessionId, sessionContext.session.id),
        ),
      )
      .orderBy(desc(paperAnalyses.createdAt));
    return jsonResponse(
      { paperId: paper.id, analyses: rows.map(publicAnalysis) },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let paperId: string | null = null;
  let sessionId: string | null = null;
  let runId: string | null = null;
  let analysisId: string | null = null;
  let setCookie: string | null = null;
  let leaseAcquired = false;
  let completedProviderCall: {
    provider: string;
    model: string;
    logicalAttemptCount: number;
    providerRequestCount: number;
    providerRequestId: string | null;
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
    finishReason: string | null;
    outputLength: number | null;
  } | null = null;
  const startedAt = Date.now();
  try {
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    sessionId = sessionContext.session.id;
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const paper = await findOwnedPaper(id, sessionId);
    if (!paper) {
      return jsonResponse(
        { error: "试卷不存在或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }
    paperId = paper.id;
    if (paper.currentParseVersion < 1) {
      return jsonResponse(
        { error: "请先提取并人工确认试卷。", code: "parse_not_confirmed" },
        { status: 409, cookie: setCookie },
      );
    }
    if (hasFreshPaperRunLease(paper, "analyzing", new Date())) {
      return jsonResponse(
        { error: "这份试卷正在分析，请勿重复提交。", code: "already_processing" },
        { status: 409, cookie: setCookie },
      );
    }

    const rows = await db
      .select()
      .from(paperItems)
      .where(
        and(
          eq(paperItems.paperId, paper.id),
          eq(paperItems.parseVersion, paper.currentParseVersion),
        ),
      )
      .orderBy(paperItems.itemOrder);
    if (rows.length === 0 || rows.some((item) => item.reviewStatus !== "confirmed")) {
      return jsonResponse(
        {
          error: "只有全部题目都人工确认后才能开始分析。",
          code: "parse_not_confirmed",
        },
        { status: 409, cookie: setCookie },
      );
    }

    const confirmedItems = rows.map(toConfirmedItem);
    try {
      buildPaperAnalysisEvidenceCatalog(paperAnalysisProviderItems(confirmedItems));
    } catch (error) {
      if (error instanceof PaperContractError && error.code === "analysis_input_too_large") {
        return jsonResponse(
          {
            error: "这份试卷的已确认文字量超过单次安全分析上限，请拆分后再生成诊断报告。",
            code: error.code,
          },
          { status: 422, cookie: setCookie },
        );
      }
      throw error;
    }

    const productGradingContext = await loadProductGradingContext({
      region: gradingRegion(paper.region),
      subject: paper.subject,
      examYear: gradingExamYear(paper.examYear),
      gradeStage: gradingGradeStage(paper.grade),
    });
    const approvedGradingContext = gradingContextForAi(productGradingContext);
    const gradingContextVersion = await gradingContextContentVersion(
      productGradingContext,
    );
    const effectiveAnalysisContentVersion =
      `${paperAnalysisContentVersion}:${gradingContextVersion}`;

    await enforceAiRateLimit({
      request,
      sessionHash: sessionContext.session.tokenHash,
      action: "paper.analysis",
      limits: AI_RATE_LIMIT_POLICIES["paper.analysis"],
    });

    analysisId = crypto.randomUUID();
    runId = crypto.randomUUID();
    const claimedAt = new Date();
    await db.batch([
      db.insert(aiRuns).values({
        id: runId,
        sessionId,
        purpose: "paper_analysis",
        contextId: paper.id,
        promptVersion: paperAnalysisPromptVersion,
        contentVersion: effectiveAnalysisContentVersion,
        provider: "pending",
        model: "pending",
        status: "pending",
        requestText: JSON.stringify({
          paperId: paper.id,
          parseVersion: paper.currentParseVersion,
          itemIds: rows.map((item) => item.id),
          gradingContextStatus: productGradingContext.status,
          gradingContextVersion,
          approvedGradingProfiles: productGradingContext.approvedProfiles,
          formalScoring: false,
        }),
      }),
      db.insert(paperAnalyses).values({
        id: analysisId,
        paperId: paper.id,
        sessionId,
        aiRunId: runId,
        parseVersion: paper.currentParseVersion,
        status: "pending",
        promptVersion: paperAnalysisPromptVersion,
        provider: "pending",
        model: "pending",
        startedAt: claimedAt,
      }),
    ]);

    const expiredBefore = paperRunLeaseExpiredBefore(claimedAt);
    const claim = await db
      .update(paperCases)
      .set({
        status: "analyzing",
        activeRunId: runId,
        leaseStartedAt: claimedAt,
        lastErrorCode: null,
        updatedAt: claimedAt,
      })
      .where(
        and(
          eq(paperCases.id, paper.id),
          eq(paperCases.sessionId, sessionId),
          or(
            inArray(paperCases.status, ["parse_confirmed", "analysis_failed", "analyzed"]),
            and(
              eq(paperCases.status, "analyzing"),
              or(
                isNull(paperCases.activeRunId),
                isNull(paperCases.leaseStartedAt),
                lte(paperCases.leaseStartedAt, expiredBefore),
              ),
            ),
          ),
        ),
      )
      .run();
    if (claim.meta.changes !== 1) {
      const failedAt = new Date();
      await db.batch([
        db
          .update(aiRuns)
          .set({
            status: "failed",
            errorCode: "lease_not_acquired",
            latencyMs: Date.now() - startedAt,
          })
          .where(
            and(
              eq(aiRuns.id, runId),
              eq(aiRuns.sessionId, sessionId),
              eq(aiRuns.status, "pending"),
            ),
          ),
        db
          .update(paperAnalyses)
          .set({
            status: "failed",
            errorCode: "lease_not_acquired",
            completedAt: failedAt,
          })
          .where(
            and(
              eq(paperAnalyses.id, analysisId),
              eq(paperAnalyses.sessionId, sessionId),
              eq(paperAnalyses.status, "pending"),
            ),
          ),
      ]);
      return jsonResponse(
        { error: "试卷状态已经变化，请刷新后重试。", code: "already_processing" },
        { status: 409, cookie: setCookie },
      );
    }
    leaseAcquired = true;

    const ownsClaimedRun = paperRunOwnership(
      paper.id,
      sessionId,
      "analyzing",
      runId,
    );
    const [activatedRun] = await db.batch([
      db
        .update(aiRuns)
        .set({ status: "pending", errorCode: null })
        .where(
          and(
            eq(aiRuns.id, runId),
            eq(aiRuns.sessionId, sessionId),
            eq(aiRuns.status, "pending"),
            ownsClaimedRun,
          ),
        )
        .returning({ id: aiRuns.id }),
      db
        .update(paperAnalyses)
        .set({ status: "pending", errorCode: null })
        .where(
          and(
            eq(paperAnalyses.id, analysisId),
            eq(paperAnalyses.paperId, paper.id),
            eq(paperAnalyses.sessionId, sessionId),
            eq(paperAnalyses.aiRunId, runId),
            eq(paperAnalyses.status, "pending"),
            ownsClaimedRun,
          ),
        ),
      db
        .update(paperAnalyses)
        .set({
          status: "failed",
          errorCode: "lease_expired",
          completedAt: claimedAt,
        })
        .where(
          and(
            eq(paperAnalyses.paperId, paper.id),
            eq(paperAnalyses.sessionId, sessionId),
            eq(paperAnalyses.parseVersion, paper.currentParseVersion),
            eq(paperAnalyses.status, "pending"),
            ne(paperAnalyses.id, analysisId),
            ownsClaimedRun,
          ),
        ),
      db
        .update(aiRuns)
        .set({ status: "failed", errorCode: "lease_expired" })
        .where(
          and(
            eq(aiRuns.sessionId, sessionId),
            eq(aiRuns.purpose, "paper_analysis"),
            eq(aiRuns.contextId, paper.id),
            eq(aiRuns.status, "pending"),
            ne(aiRuns.id, runId),
            ownsClaimedRun,
          ),
        ),
    ]);
    if (!Array.isArray(activatedRun) || activatedRun.length !== 1) {
      return paperRunSupersededResponse(setCookie, runId, analysisId);
    }

    const result = await requestPaperAnalysis({
      paper: {
        grade: paper.grade,
        track: paper.track,
        subject: paper.subject,
        region: paper.region,
        totalScore:
          paper.totalPointsX100 === null ? null : paper.totalPointsX100 / 100,
      },
      items: confirmedItems,
      approvedGradingContext,
    });
    completedProviderCall = {
      provider: safeAnalysisIdentity(result.provider, "configured-provider", 64),
      model: safeAnalysisIdentity(result.model, "configured-model", 120),
      logicalAttemptCount: result.logicalAttemptCount ?? 1,
      providerRequestCount: result.providerRequestCount ?? 1,
      providerRequestId: result.requestId,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.totalTokens,
      finishReason: result.finishReason,
      outputLength: result.outputLength,
    };
    const finalResult = withServerTotals(result.value, confirmedItems);
    const completedAt = new Date();
    const stillOwnsRun = paperRunOwnership(
      paper.id,
      sessionId,
      "analyzing",
      runId,
    );
    const successResults = await db.batch([
      db
        .update(paperAnalyses)
        .set({
          status: "succeeded",
          provider: result.provider,
          model: result.model,
          resultJson: JSON.stringify(finalResult),
          errorCode: null,
          completedAt,
        })
        .where(
          and(
            eq(paperAnalyses.id, analysisId),
            eq(paperAnalyses.paperId, paper.id),
            eq(paperAnalyses.sessionId, sessionId),
            eq(paperAnalyses.aiRunId, runId),
            eq(paperAnalyses.status, "pending"),
            stillOwnsRun,
          ),
        ),
      db
        .update(aiRuns)
        .set({
          provider: result.provider,
          model: result.model,
          status: "succeeded",
          responseJson: JSON.stringify(finalResult),
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          latencyMs: Date.now() - startedAt,
        })
        .where(
          and(
            eq(aiRuns.id, runId),
            eq(aiRuns.sessionId, sessionId),
            eq(aiRuns.purpose, "paper_analysis"),
            eq(aiRuns.contextId, paper.id),
            eq(aiRuns.status, "pending"),
            stillOwnsRun,
          ),
        ),
      db
        .update(paperCases)
        .set({
          status: "analyzed",
          activeRunId: null,
          leaseStartedAt: null,
          lastErrorCode: null,
          updatedAt: completedAt,
        })
        .where(
          and(
            eq(paperCases.id, paper.id),
            eq(paperCases.sessionId, sessionId),
            eq(paperCases.status, "analyzing"),
            eq(paperCases.activeRunId, runId),
          ),
        )
        .returning({ id: paperCases.id }),
    ]);
    const commitResult = successResults.at(-1);
    if (!Array.isArray(commitResult) || commitResult.length !== 1) {
      return paperRunSupersededResponse(setCookie, runId, analysisId);
    }
    leaseAcquired = false;

    try {
      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action: "paper.analyze",
        resourceType: "paper_analysis",
        resourceId: analysisId,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          schemaVersion: "paper-analysis-success-v3",
          paperId: paper.id,
          parseVersion: paper.currentParseVersion,
          runId,
          findingCount: finalResult.findings.length,
          providerRequestId: result.requestId,
          logicalAttemptCount: result.logicalAttemptCount ?? 1,
          providerRequestCount: result.providerRequestCount ?? 1,
          finishReason: result.finishReason,
          outputLength: result.outputLength,
          totalTokens: result.totalTokens,
        }),
      });
    } catch {
      // The authoritative result is committed; audit repair can run later.
    }

    return jsonResponse(
      {
        analysis: {
          id: analysisId,
          paperId: paper.id,
          status: "succeeded",
          parseVersion: paper.currentParseVersion,
          result: finalResult,
          provenance: {
            aiGenerated: true,
            provider: result.provider,
            model: result.model,
            promptVersion: paperAnalysisPromptVersion,
            contentVersion: effectiveAnalysisContentVersion,
            runId,
            logicalAttemptCount: result.logicalAttemptCount ?? 1,
            providerRequestCount: result.providerRequestCount ?? 1,
          },
        },
      },
      { status: 201, cookie: setCookie },
    );
  } catch (error) {
    const code =
      error instanceof LlmServiceError
        ? paperAnalysisPublicErrorCode(error.code)
        : "internal_error";
    const analysisFailure = paperAnalysisFailureDetails(error);
    const retryAfterSeconds =
      analysisFailure?.retryAfterSeconds ??
      (error instanceof LlmServiceError
        ? publicLlmRetryAfterSeconds(error) ??
          paperAnalysisRetryAfterSeconds(code, error.retryAfterMs)
        : null);
    const failureProvider = analysisFailure?.provider ?? completedProviderCall?.provider ?? null;
    const failureModel = analysisFailure?.model ?? completedProviderCall?.model ?? null;
    const failureLogicalAttemptCount =
      analysisFailure?.logicalAttemptCount ??
      completedProviderCall?.logicalAttemptCount ??
      0;
    const failureProviderRequestCount =
      analysisFailure?.providerRequestCount ??
      completedProviderCall?.providerRequestCount ??
      0;
    const failureProviderRequestId =
      analysisFailure?.providerRequestId ?? completedProviderCall?.providerRequestId ?? null;
    const failureInputTokens =
      analysisFailure?.inputTokens ?? completedProviderCall?.inputTokens ?? null;
    const failureOutputTokens =
      analysisFailure?.outputTokens ?? completedProviderCall?.outputTokens ?? null;
    const failureTotalTokens =
      analysisFailure?.totalTokens ?? completedProviderCall?.totalTokens ?? null;
    const failureFinishReason =
      analysisFailure?.finishReason ?? completedProviderCall?.finishReason ?? null;
    const failureOutputLength =
      analysisFailure?.outputLength ?? completedProviderCall?.outputLength ?? null;
    const failureAuditMetadata = JSON.stringify({
      schemaVersion: "paper-analysis-failure-v3",
      paperId,
      runId,
      errorCode: code,
      reasonCode:
        analysisFailure?.reasonCode ??
        (completedProviderCall ? "persistence_error" : "internal_error"),
      logicalAttemptCount: failureLogicalAttemptCount,
      providerRequestCount: failureProviderRequestCount,
      provider: failureProvider,
      model: failureModel,
      retryAfterSeconds,
      providerRequestId: failureProviderRequestId,
      inputTokens: failureInputTokens,
      outputTokens: failureOutputTokens,
      totalTokens: failureTotalTokens,
      finishReason: failureFinishReason,
      outputLength: failureOutputLength,
    });
    let failureApplied = false;
    if (paperId && sessionId && runId && analysisId && leaseAcquired) {
      try {
        const db = getDb();
        const now = new Date();
        const ownsFailedRun = paperRunOwnership(
          paperId,
          sessionId,
          "analyzing",
          runId,
        );
        const failureResults = await db.batch([
          db
            .update(aiRuns)
            .set({
              ...(failureProvider && failureModel
                ? { provider: failureProvider, model: failureModel }
                : {}),
              status: "failed",
              errorCode: code,
              inputTokens: failureInputTokens,
              outputTokens: failureOutputTokens,
              latencyMs: Date.now() - startedAt,
            })
            .where(
              and(
                eq(aiRuns.id, runId),
                eq(aiRuns.sessionId, sessionId),
                eq(aiRuns.contextId, paperId),
                eq(aiRuns.status, "pending"),
                ownsFailedRun,
              ),
            ),
          db
            .update(paperAnalyses)
            .set({
              ...(failureProvider && failureModel
                ? { provider: failureProvider, model: failureModel }
                : {}),
              status: "failed",
              errorCode: code,
              completedAt: now,
            })
            .where(
              and(
                eq(paperAnalyses.id, analysisId),
                eq(paperAnalyses.paperId, paperId),
                eq(paperAnalyses.sessionId, sessionId),
                eq(paperAnalyses.aiRunId, runId),
                eq(paperAnalyses.status, "pending"),
                ownsFailedRun,
              ),
            ),
          insertAnalysisAuditIfOwned(
            {
              id: crypto.randomUUID(),
              sessionId,
              action: "paper.analyze",
              resourceType: "paper_analysis",
              resourceId: analysisId,
              outcome: "failed",
              metadataJson: failureAuditMetadata,
            },
            paperId,
            sessionId,
            runId,
          ),
          db
            .update(paperCases)
            .set({
              status: "analysis_failed",
              activeRunId: null,
              leaseStartedAt: null,
              lastErrorCode: code,
              updatedAt: now,
            })
            .where(
              and(
                eq(paperCases.id, paperId),
                eq(paperCases.sessionId, sessionId),
                eq(paperCases.status, "analyzing"),
                eq(paperCases.activeRunId, runId),
              ),
            )
            .returning({ id: paperCases.id }),
        ]);
        const failureCommit = failureResults.at(-1);
        failureApplied = Array.isArray(failureCommit) && failureCommit.length === 1;
      } catch {
        // Preserve the original model/database failure.
      }
    }
    if (leaseAcquired && !failureApplied) {
      return paperRunSupersededResponse(setCookie, runId, analysisId);
    }
    if (error instanceof LlmServiceError) {
      return jsonResponse(
        {
          error: error.message,
          code,
          retryAfterSeconds,
          runId,
          analysisId,
        },
        {
          status: error.status,
          cookie: setCookie,
          ...(retryAfterSeconds === null
            ? {}
            : { headers: { "Retry-After": String(retryAfterSeconds) } }),
        },
      );
    }
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message, code: "internal_error", runId, analysisId },
      { status: failure.status, cookie: setCookie },
    );
  }
}

async function findOwnedPaper(id: string, sessionId: string) {
  return getDb().query.paperCases.findFirst({
    where: and(eq(paperCases.id, id), eq(paperCases.sessionId, sessionId)),
  });
}

function paperRunOwnership(
  paperId: string,
  sessionId: string,
  status: "extracting" | "analyzing",
  runId: string,
) {
  return sql`exists (
    select 1
    from ${paperCases} as lease_owner
    where lease_owner.id = ${paperId}
      and lease_owner.session_id = ${sessionId}
      and lease_owner.status = ${status}
      and lease_owner.active_run_id = ${runId}
  )`;
}

function insertAnalysisAuditIfOwned(
  row: typeof auditEvents.$inferInsert,
  paperId: string,
  sessionId: string,
  runId: string,
) {
  const db = getDb();
  return db.insert(auditEvents).select(
    db
      .select({
        id: sql<string>`${row.id}`.as("id"),
        sessionId: sql<string | null>`${row.sessionId ?? null}`.as("session_id"),
        action: sql<string>`${row.action}`.as("action"),
        resourceType: sql<string>`${row.resourceType}`.as("resource_type"),
        resourceId: sql<string | null>`${row.resourceId ?? null}`.as("resource_id"),
        outcome: sql<string>`${row.outcome}`.as("outcome"),
        metadataJson: sql<string>`${row.metadataJson ?? "{}"}`.as("metadata_json"),
        createdAt: sql<Date>`unixepoch()`.as("created_at"),
      })
      .from(paperCases)
      .where(
        and(
          eq(paperCases.id, paperId),
          eq(paperCases.sessionId, sessionId),
          eq(paperCases.status, "analyzing"),
          eq(paperCases.activeRunId, runId),
        ),
      ),
  );
}

function paperRunSupersededResponse(
  cookie: string | null,
  runId: string | null,
  analysisId: string | null,
) {
  return jsonResponse(
    {
      error: "本次模型运行的租约已被新请求接管，迟到结果已丢弃。",
      code: "run_superseded",
      runId,
      analysisId,
    },
    { status: 409, cookie },
  );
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

function gradingRegion(value: string): GaokaoRegionName {
  return GAOKAO_REGION_NAMES.has(value)
    ? (value as GaokaoRegionName)
    : "全国通用";
}

function gradingExamYear(value: string | null) {
  const parsed = Number(value ?? "2026");
  return Number.isSafeInteger(parsed) && parsed >= 2012 && parsed <= 2100
    ? parsed
    : 2026;
}

function gradingGradeStage(value: string): "g1" | "g2" | "g3" {
  if (value === "高一" || value === "g1") return "g1";
  if (value === "高二" || value === "g2") return "g2";
  return "g3";
}

function withServerTotals(
  value: PaperAnalysisResult,
  items: ConfirmedPaperItem[],
): PaperAnalysisResult {
  const awarded = items
    .map((item) => item.awardedScore)
    .filter((score): score is number => score !== null);
  const maximum = items
    .map((item) => item.maxScore)
    .filter((score): score is number => score !== null);
  return {
    ...value,
    summary: {
      ...value.summary,
      totalAwardedScore:
        awarded.length === 0
          ? null
          : roundScore(awarded.reduce((sum, score) => sum + score, 0)),
      totalMaxScore:
        maximum.length === 0
          ? null
          : roundScore(maximum.reduce((sum, score) => sum + score, 0)),
    },
  };
}

function roundScore(value: number) {
  return Math.round(value * 100) / 100;
}

function publicAnalysis(row: typeof paperAnalyses.$inferSelect) {
  return {
    id: row.id,
    paperId: row.paperId,
    parseVersion: row.parseVersion,
    status: row.status,
    result: safeJson(row.resultJson),
    errorCode: row.errorCode,
    stale: row.staleAt !== null,
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    provenance: {
      aiGenerated: true,
      provider: row.provider,
      model: row.model,
      promptVersion: row.promptVersion,
      runId: row.aiRunId,
    },
  };
}

function safeJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
