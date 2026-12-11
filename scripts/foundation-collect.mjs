import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestDirectory = path.join(workspaceRoot, "data", "foundation", "manifests");
const rawDirectory = path.join(workspaceRoot, "data", "foundation", "raw");
const argumentsMap = parseArguments(process.argv.slice(2));
const requestedTrack = argumentsMap.track ?? null;
const concurrency = Math.max(1, Math.min(4, Number(argumentsMap.concurrency ?? 2)));
const privateArchive = Boolean(argumentsMap["private-archive"]);
const retryDownloaded = Boolean(argumentsMap.retry);
const maxBytes = Math.max(1024, Number(argumentsMap["max-bytes"] ?? 100 * 1024 * 1024));

const manifestFiles = (await readdir(manifestDirectory))
  .filter((name) => name.endsWith(".jsonl"))
  .sort();
const manifests = [];
const jobs = [];

for (const name of manifestFiles) {
  const filePath = path.join(manifestDirectory, name);
  const source = await readFile(filePath, "utf8");
  const records = source
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${name}:${index + 1} JSON 无效：${error.message}`);
      }
    });
  manifests.push({ name, filePath, records });
  for (const record of records) {
    if (requestedTrack && record.track !== requestedTrack) continue;
    if (record.access_status !== "public_download" || !record.download_url) continue;
    if (!retryDownloaded && record.collection_status === "downloaded") continue;
    if (!privateArchive && !["cc_by_nc", "public_domain"].includes(record.rights_status)) continue;
    jobs.push({ manifest: name, record });
  }
}

console.log(`发现 ${jobs.length} 个可下载任务，并发=${concurrency}，privateArchive=${privateArchive}`);

let cursor = 0;
let downloaded = 0;
let failed = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor];
      cursor += 1;
      try {
        await collect(job.record);
        downloaded += 1;
        console.log(`[downloaded] ${job.record.id}`);
      } catch (error) {
        failed += 1;
        job.record.collection_status = "download_failed";
        job.record.missing_reason = String(error?.message ?? error).slice(0, 1000);
        console.error(`[failed] ${job.record.id}: ${job.record.missing_reason}`);
      }
    }
  }),
);

for (const manifest of manifests) {
  await writeFile(
    manifest.filePath,
    `${manifest.records.map((record) => JSON.stringify(record)).join("\n")}\n`,
    "utf8",
  );
}

console.log(JSON.stringify({ tasks: jobs.length, downloaded, failed }, null, 2));
if (failed > 0) process.exitCode = 1;

async function collect(record) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  let response;
  try {
    response = await fetch(record.download_url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "ZhijingEducationFoundationCorpus/1.0 (+private academic archive)",
        Accept: "application/pdf,application/zip,image/png,image/jpeg,application/octet-stream;q=0.9,*/*;q=0.5",
      },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) throw new Error(`文件超过限制：${declaredLength} > ${maxBytes}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length <= 0) throw new Error("服务器返回零字节文件");
  if (bytes.length > maxBytes) throw new Error(`文件超过限制：${bytes.length} > ${maxBytes}`);
  const mimeType = detectMime(bytes);
  if (!mimeType || mimeType === "text/html") {
    throw new Error(`下载地址未返回受支持实体文件，检测类型=${mimeType ?? "unknown"}`);
  }
  const extension = extensionForMime(mimeType);
  const safeId = String(record.id).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!safeId) throw new Error("记录 ID 无法转换为安全文件名");
  const relativePath = path.join("data", "foundation", "raw", record.track, String(record.year), `${safeId}.${extension}`);
  const absolutePath = path.resolve(workspaceRoot, relativePath);
  const expectedRoot = path.resolve(rawDirectory) + path.sep;
  if (!absolutePath.startsWith(expectedRoot)) throw new Error("目标路径超出 raw 目录");
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, bytes);
  record.collection_status = "downloaded";
  record.local_path = relativePath.replaceAll("\\", "/");
  record.mime_type = mimeType;
  record.byte_size = bytes.length;
  record.sha256 = createHash("sha256").update(bytes).digest("hex");
  record.retrieved_at = new Date().toISOString();
  record.resolved_url = response.url;
  record.missing_reason = null;
}

function detectMime(bytes) {
  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && [0x03, 0x05, 0x07].includes(bytes[2])) {
    return "application/zip";
  }
  const prefix = bytes.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (prefix.startsWith("<!doctype html") || prefix.startsWith("<html")) return "text/html";
  return null;
}

function extensionForMime(mimeType) {
  return {
    "application/pdf": "pdf",
    "application/zip": "zip",
    "image/png": "png",
    "image/jpeg": "jpg",
  }[mimeType];
}

function parseArguments(values) {
  const result = {};
  for (const value of values) {
    if (!value.startsWith("--")) continue;
    const [name, ...rest] = value.slice(2).split("=");
    result[name] = rest.length > 0 ? rest.join("=") : true;
  }
  return result;
}
