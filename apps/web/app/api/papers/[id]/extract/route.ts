import { and, eq, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import { getDb } from "../../../../../db";
import {
  aiRuns,
  auditEvents,
  paperAnalyses,
  paperAssets,
  paperCases,
  paperItems,
} from "../../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../../lib/http";
import {
  LlmServiceError,
  publicLlmRetryAfterSeconds,
} from "../../../../../lib/llm/client";
import { enforceAiRateLimit } from "../../../../../lib/llm/rate-limit";
import { AI_RATE_LIMIT_POLICIES } from "../../../../../lib/llm/rate-limit-policy";
import {
  paperExtractionContentVersion,
  requestPaperExtraction,
  type PaperAssetInput,
} from "../../../../../lib/papers/ai";
import { paperExtractionFailureDetails } from "../../../../../lib/papers/extraction-diagnostics";
import { paperExtractionPromptVersion } from "../../../../../lib/papers/contracts";
import {
  hasFreshPaperRunLease,
  paperRunLeaseExpiredBefore,
} from "../../../../../lib/papers/run-lease";
import {
  getPaperObject,
  PaperStorageError,
} from "../../../../../lib/papers/storage";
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
    const items = await currentItems(paper.id, paper.currentParseVersion);
    return jsonResponse(extractionView(paper, items), {
      cookie: sessionContext.setCookie,
    });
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
  let setCookie: string | null = null;
  let leaseAcquired = false;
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
    if (hasFreshPaperRunLease(paper, "extracting", new Date())) {
      return jsonResponse(
        { error: "这份试卷正在提取，请勿重复提交。", code: "already_processing" },
        { status: 409, cookie: setCookie },
      );
    }
    await enforceAiRateLimit({
      request,
      sessionHash: sessionContext.session.tokenHash,
      action: "paper.extract",
      limits: AI_RATE_LIMIT_POLICIES["paper.extract"],
    });
    const assets = await db
      .select()
      .from(paperAssets)
      .where(
        and(eq(paperAssets.paperId, paper.id), eq(paperAssets.sessionId, sessionId)),
      )
      .orderBy(paperAssets.assetOrder);
    if (assets.length === 0) {
      throw new PaperStorageError("asset_missing", "试卷没有可读取的原始文件。", 409);
    }

    runId = crypto.randomUUID();
    const claimedAt = new Date();
    await db.insert(aiRuns).values({
      id: runId,
      sessionId,
      purpose: "paper_extract",
      contextId: paper.id,
      promptVersion: paperExtractionPromptVersion,
      contentVersion: paperExtractionContentVersion,
      provider: "unknown",
      model: "unknown",
      status: "pending",
      requestText: JSON.stringify({
        paperId: paper.id,
        assetIds: assets.map((asset) => asset.id),
      }),
    });
    const expiredBefore = paperRunLeaseExpiredBefore(claimedAt);
    const claim = await db
      .update(paperCases)
      .set({
        status: "extracting",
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
            inArray(paperCases.status, [
              "uploaded",
              "extracted",
              "parse_review",
              "parse_confirmed",
              "analyzed",
              "extraction_failed",
              "analysis_failed",
            ]),
            and(
              eq(paperCases.status, "extracting"),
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
      await db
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
        );
      return jsonResponse(
        { error: "试卷状态已经变化，请刷新后重试。", code: "already_processing" },
        { status: 409, cookie: setCookie },
      );
    }
    leaseAcquired = true;
    const ownsClaimedRun = paperRunOwnership(
      paper.id,
      sessionId,
      "extracting",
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
        .update(paperAssets)
        .set({ processingStatus: "processing" })
        .where(
          and(
            eq(paperAssets.paperId, paper.id),
            eq(paperAssets.sessionId, sessionId),
            ownsClaimedRun,
          ),
        ),
      db
        .update(aiRuns)
        .set({ status: "failed", errorCode: "lease_expired" })
        .where(
          and(
            eq(aiRuns.sessionId, sessionId),
            eq(aiRuns.purpose, "paper_extract"),
            eq(aiRuns.contextId, paper.id),
            eq(aiRuns.status, "pending"),
            ne(aiRuns.id, runId),
            ownsClaimedRun,
          ),
        ),
    ]);
    if (!Array.isArray(activatedRun) || activatedRun.length !== 1) {
      return paperRunSupersededResponse(setCookie, runId);
    }

    const modelAssets: PaperAssetInput[] = [];
    for (const asset of assets) {
      const object = await getPaperObject(asset.objectKey);
      if (!object) {
        throw new PaperStorageError(
          "asset_missing",
          "试卷原始文件缺失，请删除后重新上传。",
          409,
        );
      }
      modelAssets.push({
        id: asset.id,
        contentType: asset.contentType,
        bytes: await object.arrayBuffer(),
      });
    }

    const result = await requestPaperExtraction({
      paper: {
        grade: paper.grade,
        track: paper.track,
        subject: paper.subject,
        region: paper.region,
        totalScore:
          paper.totalPointsX100 === null ? null : paper.totalPointsX100 / 100,
      },
      assets: modelAssets,
    });
    const latestPaper = await findOwnedPaper(paper.id, sessionId);
    if (!latestPaper) {
      throw new PaperStorageError("paper_deleted", "试卷已被删除。", 409);
    }
    const parseVersion = latestPaper.currentParseVersion + 1;
    const now = new Date();
    const rows = result.value.items.map((item, index) => ({
      id: crypto.randomUUID(),
      paperId: paper.id,
      sourceAssetId: item.sourceAssetId,
      parseVersion,
      itemOrder: index + 1,
      questionNumber: item.questionNumber,
      promptText: item.promptText,
      studentAnswer: item.studentAnswer,
      teacherMark: item.teacherMark,
      awardedPointsX100:
        item.awardedScore === null ? null : Math.round(item.awardedScore * 100),
      maxPointsX100: item.maxScore === null ? null : Math.round(item.maxScore * 100),
      pageNumber: item.pageNumber,
      confidenceBps: Math.round(item.confidence * 10_000),
      reviewStatus: "model_extracted",
    }));
    const stillOwnsRun = paperRunOwnership(
      paper.id,
      sessionId,
      "extracting",
      runId,
    );
    const successOperations: BatchItem<"sqlite">[] = [
      ...rows.map((row) => insertExtractedItemIfOwned(row, sessionId!, runId!)),
      db
        .update(paperAssets)
        .set({ processingStatus: "extracted" })
        .where(
          and(
            eq(paperAssets.paperId, paper.id),
            eq(paperAssets.sessionId, sessionId),
            stillOwnsRun,
          ),
        ),
      db
        .update(paperAnalyses)
        .set({ staleAt: now })
        .where(
          and(
            eq(paperAnalyses.paperId, paper.id),
            eq(paperAnalyses.sessionId, sessionId),
            stillOwnsRun,
          ),
        ),
      db
        .update(aiRuns)
        .set({
          provider: result.provider,
          model: result.model,
          status: "succeeded",
          responseJson: JSON.stringify(result.value),
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          latencyMs: Date.now() - startedAt,
        })
        .where(
          and(
            eq(aiRuns.id, runId),
            eq(aiRuns.sessionId, sessionId),
            eq(aiRuns.contextId, paper.id),
            eq(aiRuns.status, "pending"),
            stillOwnsRun,
          ),
        ),
      db
        .update(paperCases)
        .set({
          status: "extracted",
          activeRunId: null,
          leaseStartedAt: null,
          currentParseVersion: parseVersion,
          lastErrorCode: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(paperCases.id, paper.id),
            eq(paperCases.sessionId, sessionId),
            eq(paperCases.status, "extracting"),
            eq(paperCases.activeRunId, runId),
          ),
        )
        .returning({ id: paperCases.id }),
    ];
    const successResults = await db.batch(
      successOperations as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    );
    const commitResult = successResults.at(-1);
    if (!Array.isArray(commitResult) || commitResult.length !== 1) {
      return paperRunSupersededResponse(setCookie, runId);
    }
    leaseAcquired = false;
    try {
      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action: "paper.extract",
        resourceType: "paper_case",
        resourceId: paper.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          parseVersion,
          itemCount: rows.length,
          runId,
          providerRequestId: result.requestId,
        }),
      });
    } catch {
      // The authoritative result is already committed; audit repair can run later.
    }

    const savedItems = await currentItems(paper.id, parseVersion);
    return jsonResponse(
      {
        paperId: paper.id,
        status: "extracted",
        parseVersion,
        items: savedItems.map(publicItem),
        warnings: result.value.warnings,
        provenance: {
          aiGenerated: true,
          provider: result.provider,
          model: result.model,
          promptVersion: paperExtractionPromptVersion,
          runId,
        },
      },
      { cookie: setCookie },
    );
  } catch (error) {
    const code = errorCode(error);
    const extractionFailure = paperExtractionFailureDetails(error);
    const failureProvider = extractionFailure?.provider ?? "unknown";
    const failureModel = extractionFailure?.model ?? "unknown";
    const failureStage = extractionFailure?.stage ?? "unknown";
    if (code === "internal_error") {
      console.error(
        "paper_extract_internal_error",
        JSON.stringify({
          runId,
          errorName: safeErrorName(error),
          frames: safeStackFrames(error),
        }),
      );
    }
    let failureApplied = false;
    if (paperId && sessionId && runId && leaseAcquired) {
      try {
        const db = getDb();
        const now = new Date();
        const ownsFailedRun = paperRunOwnership(
          paperId,
          sessionId,
          "extracting",
          runId,
        );
        const failureResults = await db.batch([
          db
            .update(aiRuns)
            .set({
              provider: failureProvider,
              model: failureModel,
              status: "failed",
              errorCode: code,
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
            .update(paperAssets)
            .set({ processingStatus: "failed" })
            .where(
              and(
                eq(paperAssets.paperId, paperId),
                eq(paperAssets.sessionId, sessionId),
                ownsFailedRun,
              ),
            ),
          db
            .update(paperCases)
            .set({
              status: "extraction_failed",
              activeRunId: null,
              leaseStartedAt: null,
              lastErrorCode: code,
              updatedAt: now,
            })
            .where(
              and(
                eq(paperCases.id, paperId),
                eq(paperCases.sessionId, sessionId),
                eq(paperCases.status, "extracting"),
                eq(paperCases.activeRunId, runId),
              ),
            )
            .returning({ id: paperCases.id }),
        ]);
        const failureCommit = failureResults.at(-1);
        failureApplied = Array.isArray(failureCommit) && failureCommit.length === 1;
        if (failureApplied) {
          try {
            await db.insert(auditEvents).values({
              id: crypto.randomUUID(),
              sessionId,
              action: "paper.extract",
              resourceType: "paper_case",
              resourceId: paperId,
              outcome: "failed",
              metadataJson: JSON.stringify({
                schemaVersion: "paper-extraction-failure-v2",
                runId,
                errorCode: code,
                provider: failureProvider,
                model: failureModel,
                stage: failureStage,
              }),
            });
          } catch {
            // Preserve the provider/storage failure returned to the caller.
          }
        }
      } catch {
        // Preserve the provider/storage failure returned to the caller.
      }
    }
    if (leaseAcquired && !failureApplied) {
      return paperRunSupersededResponse(setCookie, runId);
    }
    return paperErrorResponse(error, setCookie, runId);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }
  let setCookie: string | null = null;
  try {
    const payload = await readJsonObject(request, 250_000);
    const correction = readCorrection(payload);
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const sessionId = sessionContext.session.id;
    const db = getDb();
    const paper = await findOwnedPaper(id, sessionId);
    if (!paper) {
      return jsonResponse(
        { error: "试卷不存在或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }
    if (paper.currentParseVersion < 1 || correction.parseVersion !== paper.currentParseVersion) {
      return jsonResponse(
        { error: "提取版本已经变化，请刷新后再修改。", code: "parse_version_conflict" },
        { status: 409, cookie: setCookie },
      );
    }
    const items = await currentItems(paper.id, paper.currentParseVersion);
    const itemMap = new Map(items.map((item) => [item.id, item]));
    const ids = new Set<string>();
    for (const item of correction.items) {
      if (ids.has(item.id)) throw new RequestBodyError("不能重复修改同一道题。", 400);
      ids.add(item.id);
      if (!itemMap.has(item.id)) {
        throw new RequestBodyError("修改内容引用了未知题目。", 400);
      }
    }
    const merged = items.map((item) => {
      const update = correction.items.find((candidate) => candidate.id === item.id);
      return update ? { ...item, ...databaseCorrection(update) } : item;
    });
    if (correction.action === "confirm") validateConfirmable(merged);
    const now = new Date();
    const operations: BatchItem<"sqlite">[] = correction.items.map((item) =>
      db
        .update(paperItems)
        .set({
          ...databaseCorrection(item),
          reviewStatus: correction.action === "confirm" ? "confirmed" : "human_corrected",
          updatedAt: now,
        })
        .where(
          and(
            eq(paperItems.id, item.id),
            eq(paperItems.paperId, paper.id),
            eq(paperItems.parseVersion, paper.currentParseVersion),
          ),
        ),
    );
    if (correction.action === "confirm") {
      operations.push(
        db
          .update(paperItems)
          .set({ reviewStatus: "confirmed", updatedAt: now })
          .where(
            and(
              eq(paperItems.paperId, paper.id),
              eq(paperItems.parseVersion, paper.currentParseVersion),
            ),
          ),
      );
    }
    operations.push(
      db
        .update(paperCases)
        .set({
          status: correction.action === "confirm" ? "parse_confirmed" : "parse_review",
          lastErrorCode: null,
          updatedAt: now,
        })
        .where(
          and(eq(paperCases.id, paper.id), eq(paperCases.sessionId, sessionId)),
        ),
    );
    if (correction.items.length > 0) {
      operations.push(
        db
          .update(paperAnalyses)
          .set({ staleAt: now })
          .where(
            and(
              eq(paperAnalyses.paperId, paper.id),
              eq(paperAnalyses.sessionId, sessionId),
              eq(paperAnalyses.parseVersion, paper.currentParseVersion),
            ),
          ),
      );
    }
    operations.push(
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action:
          correction.action === "confirm" ? "paper.parse.confirm" : "paper.parse.correct",
        resourceType: "paper_case",
        resourceId: paper.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          parseVersion: paper.currentParseVersion,
          changedItemCount: correction.items.length,
        }),
      }),
    );
    await db.batch(
      operations as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    );
    const updatedPaper = await findOwnedPaper(paper.id, sessionId);
    const updatedItems = await currentItems(paper.id, paper.currentParseVersion);
    if (!updatedPaper) throw new Error("Paper disappeared after correction");
    return jsonResponse(extractionView(updatedPaper, updatedItems), { cookie: setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

async function findOwnedPaper(id: string, sessionId: string) {
  return getDb().query.paperCases.findFirst({
    where: and(eq(paperCases.id, id), eq(paperCases.sessionId, sessionId)),
  });
}

async function currentItems(paperId: string, parseVersion: number) {
  if (parseVersion < 1) return [];
  return getDb()
    .select()
    .from(paperItems)
    .where(
      and(eq(paperItems.paperId, paperId), eq(paperItems.parseVersion, parseVersion)),
    )
    .orderBy(paperItems.itemOrder);
}

function extractionView(
  paper: typeof paperCases.$inferSelect,
  items: Array<typeof paperItems.$inferSelect>,
) {
  return {
    paperId: paper.id,
    status: paper.status,
    currentParseVersion: paper.currentParseVersion,
    lastErrorCode: paper.lastErrorCode,
    parse:
      paper.currentParseVersion < 1
        ? null
        : {
            version: paper.currentParseVersion,
            reviewStatus:
              items.length > 0 && items.every((item) => item.reviewStatus === "confirmed")
                ? "confirmed"
                : "needs_review",
            items: items.map(publicItem),
          },
  };
}

function publicItem(item: typeof paperItems.$inferSelect) {
  return {
    id: item.id,
    sourceAssetId: item.sourceAssetId,
    parseVersion: item.parseVersion,
    order: item.itemOrder,
    questionNumber: item.questionNumber,
    promptText: item.promptText,
    studentAnswer: item.studentAnswer,
    teacherMark: item.teacherMark,
    awardedScore:
      item.awardedPointsX100 === null ? null : item.awardedPointsX100 / 100,
    maxScore: item.maxPointsX100 === null ? null : item.maxPointsX100 / 100,
    pageNumber: item.pageNumber,
    confidence: item.confidenceBps === null ? null : item.confidenceBps / 10_000,
    reviewStatus: item.reviewStatus,
  };
}

interface CorrectionItem {
  id: string;
  questionNumber: string;
  promptText: string;
  studentAnswer: string | null;
  teacherMark: string | null;
  awardedScore: number | null;
  maxScore: number | null;
  pageNumber: number | null;
}

function readCorrection(payload: Record<string, unknown>) {
  const parseVersion = integer(payload.parseVersion, 1, Number.MAX_SAFE_INTEGER, "parseVersion");
  const action = payload.action;
  if (action !== "save" && action !== "confirm") {
    throw new RequestBodyError("action 必须是 save 或 confirm。", 400);
  }
  if (!Array.isArray(payload.items) || payload.items.length > 150) {
    throw new RequestBodyError("items 格式无效。", 400);
  }
  if (action === "save" && payload.items.length === 0) {
    throw new RequestBodyError("保存时至少需要修改一道题。", 400);
  }
  const items = payload.items.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new RequestBodyError("题目修改格式无效。", 400);
    }
    const item = value as Record<string, unknown>;
    const awardedScore = score(item.awardedScore, "awardedScore");
    const maxScore = score(item.maxScore, "maxScore");
    if (awardedScore !== null && maxScore !== null && awardedScore > maxScore) {
      throw new RequestBodyError("题目得分不能高于满分。", 400);
    }
    return {
      id: text(item.id, 1, 100, "id"),
      questionNumber: text(item.questionNumber, 1, 80, "questionNumber"),
      promptText: text(item.promptText, 1, 16_000, "promptText"),
      studentAnswer: nullableText(item.studentAnswer, 12_000, "studentAnswer"),
      teacherMark: nullableText(item.teacherMark, 4_000, "teacherMark"),
      awardedScore,
      maxScore,
      pageNumber:
        item.pageNumber === null
          ? null
          : integer(item.pageNumber, 1, 2_000, "pageNumber"),
    } satisfies CorrectionItem;
  });
  return { parseVersion, action, items };
}

function databaseCorrection(item: CorrectionItem) {
  return {
    questionNumber: item.questionNumber,
    promptText: item.promptText,
    studentAnswer: item.studentAnswer,
    teacherMark: item.teacherMark,
    awardedPointsX100:
      item.awardedScore === null ? null : Math.round(item.awardedScore * 100),
    maxPointsX100: item.maxScore === null ? null : Math.round(item.maxScore * 100),
    pageNumber: item.pageNumber,
  };
}

function validateConfirmable(items: Array<typeof paperItems.$inferSelect>) {
  if (items.length === 0) throw new RequestBodyError("没有可确认的题目。", 409);
  for (const item of items) {
    if (!item.questionNumber.trim() || !item.promptText.trim()) {
      throw new RequestBodyError("每道题都必须有题号和题干后才能确认。", 400);
    }
    if (
      item.awardedPointsX100 !== null &&
      item.maxPointsX100 !== null &&
      item.awardedPointsX100 > item.maxPointsX100
    ) {
      throw new RequestBodyError("题目得分不能高于满分。", 400);
    }
  }
}

function text(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
) {
  if (typeof value !== "string") throw new RequestBodyError(`${field} 必须是字符串。`, 400);
  const trimmed = value.trim();
  if (trimmed.length < minimum || trimmed.length > maximum) {
    throw new RequestBodyError(`${field} 长度无效。`, 400);
  }
  return trimmed;
}

function nullableText(value: unknown, maximum: number, field: string) {
  return value === null ? null : text(value, 1, maximum, field);
}

function integer(value: unknown, minimum: number, maximum: number, field: string) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new RequestBodyError(`${field} 必须是有效整数。`, 400);
  }
  return value;
}

function score(value: unknown, field: string) {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1_000 ||
    Math.round(value * 100) !== value * 100
  ) {
    throw new RequestBodyError(`${field} 必须是最多两位小数的有效分数。`, 400);
  }
  return value;
}

function errorCode(error: unknown) {
  if (error instanceof LlmServiceError || error instanceof PaperStorageError) {
    return error.code;
  }
  return "internal_error";
}

function safeErrorName(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    typeof error.name === "string"
  ) {
    return error.name.slice(0, 80);
  }
  return "UnknownError";
}

function safeStackFrames(error: unknown) {
  if (!(error instanceof Error) || typeof error.stack !== "string") return [];
  return error.stack
    .split(/\r?\n/)
    .slice(1, 8)
    .map((line) => /^\s*at\s+([^\s(]+)?\s*\(?([^()\s]+:\d+:\d+)\)?\s*$/.exec(line))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => `${match[1] || "anonymous"} ${match[2]}`);
}

function paperErrorResponse(
  error: unknown,
  cookie: string | null,
  runId: string | null,
) {
  if (error instanceof LlmServiceError || error instanceof PaperStorageError) {
    const retryAfterSeconds =
      error instanceof LlmServiceError ? publicLlmRetryAfterSeconds(error) : null;
    return jsonResponse(
      { error: error.message, code: error.code, retryAfterSeconds, runId },
      {
        status: error.status,
        cookie,
        ...(retryAfterSeconds === null
          ? {}
          : { headers: { "Retry-After": String(retryAfterSeconds) } }),
      },
    );
  }
  const failure = publicError(error);
  return jsonResponse(
    { error: failure.message, code: "internal_error", runId },
    { status: failure.status, cookie },
  );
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

function insertExtractedItemIfOwned(
  row: typeof paperItems.$inferInsert,
  sessionId: string,
  runId: string,
) {
  const db = getDb();
  return db.insert(paperItems).select(
    db
      .select({
        id: sql<string>`${row.id}`.as("id"),
        paperId: sql<string>`${row.paperId}`.as("paper_id"),
        sourceAssetId: sql<string | null>`${row.sourceAssetId ?? null}`.as(
          "source_asset_id",
        ),
        parseVersion: sql<number>`${row.parseVersion}`.as("parse_version"),
        itemOrder: sql<number>`${row.itemOrder}`.as("item_order"),
        questionNumber: sql<string>`${row.questionNumber}`.as("question_number"),
        promptText: sql<string>`${row.promptText}`.as("prompt_text"),
        studentAnswer: sql<string | null>`${row.studentAnswer ?? null}`.as(
          "student_answer",
        ),
        teacherMark: sql<string | null>`${row.teacherMark ?? null}`.as(
          "teacher_mark",
        ),
        awardedPointsX100: sql<number | null>`${row.awardedPointsX100 ?? null}`.as(
          "awarded_points_x100",
        ),
        maxPointsX100: sql<number | null>`${row.maxPointsX100 ?? null}`.as(
          "max_points_x100",
        ),
        pageNumber: sql<number | null>`${row.pageNumber ?? null}`.as("page_number"),
        confidenceBps: sql<number | null>`${row.confidenceBps ?? null}`.as(
          "confidence_bps",
        ),
        reviewStatus: sql<string>`${row.reviewStatus}`.as("review_status"),
        createdAt: sql<Date>`unixepoch()`.as("created_at"),
        updatedAt: sql<Date>`unixepoch()`.as("updated_at"),
      })
      .from(paperCases)
      .where(
        and(
          eq(paperCases.id, row.paperId),
          eq(paperCases.sessionId, sessionId),
          eq(paperCases.status, "extracting"),
          eq(paperCases.activeRunId, runId),
        ),
      ),
  );
}

function paperRunSupersededResponse(cookie: string | null, runId: string | null) {
  return jsonResponse(
    {
      error: "本次模型运行的租约已被新请求接管，迟到结果已丢弃。",
      code: "run_superseded",
      runId,
    },
    { status: 409, cookie },
  );
}
