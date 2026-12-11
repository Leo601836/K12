import { env } from "cloudflare:workers";

import { getRuntimeValue } from "../runtime-env";

const defaultMaxAssets = 8;
const defaultMaxAssetBytes = 10 * 1024 * 1024;
const defaultMaxTotalBytes = 40 * 1024 * 1024;

const fileKinds = {
  jpeg: { contentType: "image/jpeg", extension: "jpg" },
  png: { contentType: "image/png", extension: "png" },
  pdf: { contentType: "application/pdf", extension: "pdf" },
} as const;

export type PaperFileKind = keyof typeof fileKinds;

export interface ValidatedPaperFile {
  bytes: ArrayBuffer;
  byteSize: number;
  contentType: string;
  extension: string;
  sha256: string;
}

export function paperUploadLimits() {
  return {
    maxAssets: boundedInteger("PAPER_MAX_ASSETS", defaultMaxAssets, 1, 20),
    maxAssetBytes: boundedInteger(
      "PAPER_MAX_ASSET_BYTES",
      defaultMaxAssetBytes,
      1024,
      25 * 1024 * 1024,
    ),
    maxTotalBytes: boundedInteger(
      "PAPER_MAX_TOTAL_BYTES",
      defaultMaxTotalBytes,
      1024,
      100 * 1024 * 1024,
    ),
  };
}

export function getPaperFilesBucket() {
  const bucket = env.PAPER_FILES;
  if (!bucket) {
    throw new PaperStorageError(
      "storage_not_configured",
      "试卷文件存储尚未配置。",
      503,
    );
  }
  return bucket;
}

export async function validatePaperFile(
  file: File,
  maxAssetBytes: number,
): Promise<ValidatedPaperFile> {
  if (file.size <= 0) {
    throw new PaperStorageError("empty_file", "不能上传空文件。", 400);
  }
  if (file.size > maxAssetBytes) {
    throw new PaperStorageError(
      "asset_too_large",
      `单个文件不能超过 ${formatMegabytes(maxAssetBytes)} MB。`,
      413,
    );
  }

  const bytes = await file.arrayBuffer();
  const kind = detectFileKind(new Uint8Array(bytes));
  if (!kind) {
    throw new PaperStorageError(
      "unsupported_file",
      "仅支持真实的 JPG、PNG 或 PDF 文件。",
      415,
    );
  }
  const expected = fileKinds[kind];
  const declaredType = file.type.trim().toLowerCase();
  if (declaredType && declaredType !== expected.contentType) {
    throw new PaperStorageError(
      "content_type_mismatch",
      "文件内容与浏览器报告的类型不一致。",
      415,
    );
  }

  return {
    bytes,
    byteSize: bytes.byteLength,
    contentType: expected.contentType,
    extension: expected.extension,
    sha256: await sha256Bytes(bytes),
  };
}

export function paperObjectKey(args: {
  sessionId: string;
  paperId: string;
  assetId: string;
  extension: string;
}) {
  return `papers/${args.sessionId}/${args.paperId}/${args.assetId}.${args.extension}`;
}

export async function putPaperObject(args: {
  key: string;
  file: ValidatedPaperFile;
  paperId: string;
  assetId: string;
}) {
  const result = await getPaperFilesBucket().put(args.key, args.file.bytes, {
    httpMetadata: { contentType: args.file.contentType },
    customMetadata: {
      paperId: args.paperId,
      assetId: args.assetId,
      sha256: args.file.sha256,
    },
  });
  if (!result) {
    throw new PaperStorageError(
      "storage_write_failed",
      "试卷文件保存失败，请重试。",
      503,
    );
  }
}

export async function getPaperObject(key: string) {
  return getPaperFilesBucket().get(key);
}

export async function deletePaperObjects(keys: string[]) {
  if (keys.length === 0) return;
  await getPaperFilesBucket().delete(keys);
}

function detectFileKind(bytes: Uint8Array): PaperFileKind | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "pdf";
  }
  return null;
}

async function sha256Bytes(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function boundedInteger(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number.parseInt(getRuntimeValue(name) ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}

function formatMegabytes(bytes: number) {
  return Math.max(1, Math.floor(bytes / (1024 * 1024)));
}

export class PaperStorageError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}
