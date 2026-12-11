import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  auditEvents,
  paperAssets,
  paperCases,
  platformServiceOrders,
  platformServiceRequests,
} from "../../../db/schema";
import {
  jsonResponse,
  publicError,
  RequestBodyError,
  verifySameOrigin,
} from "../../../lib/http";
import {
  deletePaperObjects,
  paperObjectKey,
  paperUploadLimits,
  PaperStorageError,
  putPaperObject,
  validatePaperFile,
} from "../../../lib/papers/storage";
import { readPaperMetadata } from "../../../lib/papers/validation";
import { getOrCreateDemoSession } from "../../../lib/session";

const maxPapersPerSession = 10;

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const papers = await db
      .select()
      .from(paperCases)
      .where(eq(paperCases.sessionId, sessionContext.session.id))
      .orderBy(desc(paperCases.createdAt));
    const assets = papers.length
      ? await db
          .select()
          .from(paperAssets)
          .where(
            inArray(
              paperAssets.paperId,
              papers.map((paper) => paper.id),
            ),
          )
          .orderBy(paperAssets.assetOrder)
      : [];
    const assetsByPaper = new Map<string, typeof assets>();
    for (const asset of assets) {
      const current = assetsByPaper.get(asset.paperId) ?? [];
      current.push(asset);
      assetsByPaper.set(asset.paperId, current);
    }

    return jsonResponse(
      {
        papers: papers.map((paper) => ({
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
            paper.totalPointsX100 === null
              ? null
              : paper.totalPointsX100 / 100,
          status: paper.status,
          currentParseVersion: paper.currentParseVersion,
          lastErrorCode: paper.lastErrorCode,
          createdAt: paper.createdAt.toISOString(),
          updatedAt: paper.updatedAt.toISOString(),
          assets: (assetsByPaper.get(paper.id) ?? []).map((asset) => ({
            id: asset.id,
            displayName: asset.displayName,
            contentType: asset.contentType,
            byteSize: asset.byteSize,
            order: asset.assetOrder,
            pageCount: asset.pageCount,
            status: asset.processingStatus,
            url: `/api/papers/${paper.id}/assets/${asset.id}`,
          })),
        })),
      },
      { cookie: sessionContext.setCookie },
    );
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
  const storedKeys: string[] = [];
  try {
    const mediaType = request.headers
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== "multipart/form-data") {
      throw new RequestBodyError("上传必须使用 multipart/form-data。", 415);
    }

    const limits = paperUploadLimits();
    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > limits.maxTotalBytes + 1024 * 1024
    ) {
      throw new RequestBodyError("整次上传内容过大。", 413);
    }

    const form = await request.formData();
    const metadata = readPaperMetadata(form);
    const platformServiceOrderId = readPlatformServiceOrderId(
      form.get("platformServiceOrderId"),
    );
    const files = form
      .getAll("files")
      .filter((value): value is File => value instanceof File);
    if (files.length === 0) {
      throw new RequestBodyError("请至少选择一个试卷文件。", 400);
    }
    if (files.length > limits.maxAssets) {
      throw new RequestBodyError(
        `一次最多上传 ${limits.maxAssets} 个文件。`,
        413,
      );
    }

    const validatedFiles = [];
    let totalBytes = 0;
    const hashes = new Set<string>();
    for (const file of files) {
      const validated = await validatePaperFile(file, limits.maxAssetBytes);
      totalBytes += validated.byteSize;
      if (totalBytes > limits.maxTotalBytes) {
        throw new RequestBodyError("整次上传内容过大。", 413);
      }
      if (hashes.has(validated.sha256)) {
        throw new RequestBodyError("同一批文件中包含重复页面。", 409);
      }
      hashes.add(validated.sha256);
      validatedFiles.push(validated);
    }

    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const [serviceBinding] = platformServiceOrderId
      ? await db
          .select({
            order: platformServiceOrders,
            serviceRequest: platformServiceRequests,
          })
          .from(platformServiceOrders)
          .innerJoin(
            platformServiceRequests,
            eq(platformServiceRequests.id, platformServiceOrders.requestId),
          )
          .where(
            and(
              eq(platformServiceOrders.id, platformServiceOrderId),
              eq(platformServiceOrders.sessionId, sessionContext.session.id),
            ),
          )
          .limit(1)
      : [null];
    if (platformServiceOrderId && !serviceBinding) {
      throw new RequestBodyError(
        "学习服务单不存在或不属于当前会话。请从平台服务单重新进入。",
        404,
      );
    }
    if (
      serviceBinding &&
      !["active", "correcting"].includes(serviceBinding.order.status)
    ) {
      throw new RequestBodyError("当前服务单状态不能绑定新的试卷证据。", 409);
    }
    if (
      serviceBinding &&
      (metadata.grade !== paperGrade(serviceBinding.serviceRequest.grade) ||
        serviceBinding.serviceRequest.track !== metadata.track ||
        serviceBinding.serviceRequest.subject !== metadata.subject ||
        serviceBinding.serviceRequest.region !== metadata.region)
    ) {
      throw new RequestBodyError("试卷上下文与学习服务单不一致。", 409);
    }
    const [quota] = await db
      .select({ count: sql<number>`count(*)` })
      .from(paperCases)
      .where(eq(paperCases.sessionId, sessionContext.session.id));
    if (Number(quota?.count ?? 0) >= maxPapersPerSession) {
      throw new RequestBodyError(
        "当前本地体验最多保留 10 份试卷，请先删除旧试卷。",
        429,
      );
    }

    const duplicateAssets = await db
      .select({ sha256: paperAssets.sha256 })
      .from(paperAssets)
      .where(
        and(
          eq(paperAssets.sessionId, sessionContext.session.id),
          inArray(paperAssets.sha256, validatedFiles.map((file) => file.sha256)),
        ),
      )
      .limit(1);
    if (duplicateAssets.length > 0) {
      throw new RequestBodyError(
        "这份试卷文件已经上传过，请直接打开已有试卷或先删除旧记录。",
        409,
      );
    }

    const paperId = crypto.randomUUID();
    const assets = validatedFiles.map((file, index) => {
      const assetId = crypto.randomUUID();
      return {
        id: assetId,
        paperId,
        objectKey: paperObjectKey({
          sessionId: sessionContext.session.id,
          paperId,
          assetId,
          extension: file.extension,
        }),
        displayName: `试卷文件 ${index + 1}.${file.extension}`,
        contentType: file.contentType,
        byteSize: file.byteSize,
        sha256: file.sha256,
        assetOrder: index + 1,
        processingStatus: "uploaded",
        file,
      };
    });

    for (const asset of assets) {
      await putPaperObject({
        key: asset.objectKey,
        file: asset.file,
        paperId,
        assetId: asset.id,
      });
      storedKeys.push(asset.objectKey);
    }

    await db.batch([
      db.insert(paperCases).values({
        id: paperId,
        sessionId: sessionContext.session.id,
        ...metadata,
        status: "uploaded",
      }),
      ...assets.map((asset) =>
        db.insert(paperAssets).values({
          id: asset.id,
          sessionId: sessionContext.session.id,
          paperId: asset.paperId,
          objectKey: asset.objectKey,
          displayName: asset.displayName,
          contentType: asset.contentType,
          byteSize: asset.byteSize,
          sha256: asset.sha256,
          dedupKey: `${sessionContext.session.id}:${asset.sha256}`,
          assetOrder: asset.assetOrder,
          processingStatus: asset.processingStatus,
        }),
      ),
      ...(serviceBinding
        ? [
            db
              .update(platformServiceRequests)
              .set({ paperId, updatedAt: new Date() })
              .where(
                and(
                  eq(platformServiceRequests.id, serviceBinding.serviceRequest.id),
                  eq(
                    platformServiceRequests.sessionId,
                    sessionContext.session.id,
                  ),
                ),
              ),
          ]
        : []),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "paper.upload",
        resourceType: "paper_case",
        resourceId: paperId,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          assetCount: assets.length,
          totalBytes,
          contentTypes: Array.from(new Set(assets.map((asset) => asset.contentType))),
          platformServiceOrderId,
        }),
      }),
    ]);

    return jsonResponse(
      {
        paper: {
          id: paperId,
          title: metadata.title,
          status: "uploaded",
          assetCount: assets.length,
          nextAction: "extract",
          platformServiceOrderId,
        },
      },
      { status: 201, cookie: setCookie },
    );
  } catch (error) {
    if (storedKeys.length) {
      try {
        await deletePaperObjects(storedKeys);
      } catch {
        // Preserve the original failure. Orphan cleanup is also covered by
        // the scheduled retention job once the paper lifecycle is complete.
      }
    }
    if (error instanceof PaperStorageError) {
      return jsonResponse(
        { error: error.message, code: error.code },
        { status: error.status, cookie: setCookie },
      );
    }
    if (isDuplicatePaperAssetError(error)) {
      return jsonResponse(
        { error: "这份试卷文件已经上传过，请直接打开已有试卷或先删除旧记录。" },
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

function readPlatformServiceOrderId(value: FormDataEntryValue | null) {
  if (value == null || value === "") return null;
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new RequestBodyError("学习服务单标识无效。", 400);
  }
  return value;
}

function paperGrade(grade: string) {
  return grade === "g1" ? "高一" : grade === "g2" ? "高二" : "高三";
}

function isDuplicatePaperAssetError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const message =
      current instanceof Error
        ? current.message
        : typeof current === "string"
          ? current
          : "";
    if (
      /UNIQUE constraint failed/i.test(message) &&
      /paper_assets(?:\.dedup_key|_dedup_key_uq)/i.test(message)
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
