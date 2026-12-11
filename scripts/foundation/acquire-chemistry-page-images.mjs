import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "competition.official.jsonl");
const targetIds = Object.freeze([
  "comp-chem-2022-prelim1-paper",
  "comp-chem-2022-prelim1-answer",
  "comp-chem-2022-prelim2-paper",
  "comp-chem-2022-prelim2-answer",
  "comp-chem-2023-prelim-paper",
  "comp-chem-2023-prelim-answer",
  "comp-chem-2024-prelim-paper",
  "comp-chem-2024-prelim-answer",
  "comp-chem-2025-prelim-paper",
  "comp-chem-2025-prelim-answer",
]);
const targetIdSet = new Set(targetIds);
const userAgent = "ZhijingEducationFoundationCorpus/1.0 (+private academic archive)";
const retrievedAt = new Date().toISOString();

const manifestRecords = (await readFile(manifestPath, "utf8"))
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));
const recordsById = new Map(manifestRecords.map((record) => [record.id, record]));
const baseRecords = targetIds.map((id) => {
  const record = recordsById.get(id);
  if (!record) throw new Error(`Missing expected chemistry source record: ${id}`);
  return record;
});

const groups = [];
for (const baseRecord of baseRecords) {
  const html = await fetchBytes(baseRecord.official_url, "text/html,application/xhtml+xml");
  const source = html.bytes.toString("utf8");
  const imageUrls = extractOfficialImageUrls(source);
  if (imageUrls.length === 0) throw new Error(`${baseRecord.id} official page contains no downloadable page images`);
  groups.push({ baseRecord, imageUrls });
}

const jobs = groups.flatMap(({ baseRecord, imageUrls }) => imageUrls.map((imageUrl, index) => ({
  baseRecord,
  imageUrl,
  index: index + 1,
  total: imageUrls.length,
})));
const generatedRecords = [];
let cursor = 0;
const concurrency = 4;
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor];
    cursor += 1;
    generatedRecords.push(await acquirePageImage(job));
  }
}));

generatedRecords.sort((left, right) => left.id.localeCompare(right.id, "en"));
const pageCountByParentId = new Map(groups.map(({ baseRecord, imageUrls }) => [baseRecord.id, imageUrls.length]));
const preservedRecords = manifestRecords
  .filter((record) => !targetIdSet.has(record.parent_record_id))
  .map((record) => {
    const assetCount = pageCountByParentId.get(record.id);
    if (!assetCount) return record;
    return {
      ...record,
      collection_status: "verified_link",
      local_path: null,
      mime_type: null,
      byte_size: null,
      sha256: null,
      download_url: null,
      missing_reason: null,
      completeness: "complete",
      asset_group_id: `${record.id}-official-page-images`,
      asset_count: assetCount,
      group_collection_status: "downloaded_as_page_assets",
      source_asset_kind: "official_page_image_group",
      notes: `${record.notes ? `${record.notes} ` : ""}The complete official source is archived as ${assetCount} ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file.`,
    };
  });
const outputRecords = [...preservedRecords, ...generatedRecords];
const ids = new Set();
for (const record of outputRecords) {
  if (ids.has(record.id)) throw new Error(`Duplicate manifest ID after chemistry page acquisition: ${record.id}`);
  ids.add(record.id);
}
await writeFile(manifestPath, `${outputRecords.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");

console.log(JSON.stringify({
  groups: Object.fromEntries(groups.map(({ baseRecord, imageUrls }) => [baseRecord.id, imageUrls.length])),
  page_assets: generatedRecords.length,
  manifest_records: outputRecords.length,
}, null, 2));

async function acquirePageImage({ baseRecord, imageUrl, index, total }) {
  const response = await fetchBytes(imageUrl, "image/jpeg,image/png,image/*;q=0.9,*/*;q=0.1");
  const mimeType = detectImageMime(response.bytes);
  if (!mimeType) throw new Error(`${baseRecord.id} page ${index} did not return a supported image: ${imageUrl}`);
  const extension = mimeType === "image/png" ? "png" : "jpg";
  const pageLabel = String(index).padStart(3, "0");
  const id = `${baseRecord.id}-source-page-${pageLabel}`;
  const relativePath = path.posix.join(
    "data",
    "foundation",
    "raw",
    "competition",
    String(baseRecord.year),
    "chemistry",
    baseRecord.id,
    `page-${pageLabel}.${extension}`,
  );
  const absolutePath = path.resolve(workspaceRoot, relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, response.bytes);

  return {
    id,
    track: "competition",
    program: baseRecord.program,
    year: baseRecord.year,
    region_code: baseRecord.region_code,
    institution_code: baseRecord.institution_code ?? null,
    subject: baseRecord.subject,
    stage: baseRecord.stage,
    artifact_type: "source_page_image",
    title: `${baseRecord.title}（官方原始页图 ${index}/${total}）`,
    publisher: baseRecord.publisher,
    official_url: baseRecord.official_url,
    download_url: imageUrl,
    published_at: baseRecord.published_at ?? null,
    access_status: "public_download",
    rights_status: "permission_required",
    collection_status: "downloaded",
    local_path: relativePath,
    mime_type: mimeType,
    byte_size: response.bytes.length,
    sha256: createHash("sha256").update(response.bytes).digest("hex"),
    retrieved_at: retrievedAt,
    resolved_url: response.resolvedUrl,
    missing_reason: null,
    notes: "中国化学会官方通知以逐页图像形式发布。该记录仅表示一个原始页资产；完整资料由相同 parent_record_id 的全部 asset_index 共同组成，不把单页误报为完整试卷、答案或评分细则。",
    parent_record_id: baseRecord.id,
    asset_group_id: `${baseRecord.id}-official-page-images`,
    asset_index: index,
    asset_count: total,
    semantic_roles: [baseRecord.artifact_type],
    source_asset_kind: "official_page_image",
    source_tier: "official",
    provenance_level: "official_primary",
    extraction_status: "ocr_required",
  };
}

async function fetchBytes(url, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let response;
  try {
    response = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": userAgent, Accept: accept },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) throw new Error(`Zero-byte response for ${url}`);
  if (bytes.length > 20 * 1024 * 1024) throw new Error(`Response exceeds 20 MiB for ${url}`);
  return { bytes, resolvedUrl: response.url };
}

function extractOfficialImageUrls(html) {
  const values = [];
  const seen = new Set();
  const pattern = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;
  for (const match of html.matchAll(pattern)) {
    const rawValue = match[1].replaceAll("&amp;", "&").trim();
    let url;
    try {
      url = new URL(rawValue, "https://www.chemsoc.org.cn/");
    } catch {
      continue;
    }
    if (url.hostname !== "img.chemsoc.org.cn") continue;
    if (!/\.(?:jpe?g|png)$/i.test(url.pathname)) continue;
    const normalized = url.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    values.push(normalized);
  }
  return values;
}

function detectImageMime(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
