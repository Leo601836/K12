import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "competition.official.jsonl");
const records = (await readFile(manifestPath, "utf8"))
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));

const pagesByParentId = new Map();
for (const record of records) {
  if (record.artifact_type !== "source_page_image" || !record.parent_record_id) continue;
  const pages = pagesByParentId.get(record.parent_record_id) ?? [];
  pages.push(record);
  pagesByParentId.set(record.parent_record_id, pages);
}

const updated = records.map((record) => {
  const pages = pagesByParentId.get(record.id);
  if (!pages) return { ...record, provenance_level: record.provenance_level ?? "official_primary" };
  pages.sort((left, right) => left.asset_index - right.asset_index);
  const expectedIndexes = Array.from({ length: pages.length }, (_, index) => index + 1);
  if (pages.some((page, index) => page.asset_index !== expectedIndexes[index] || page.asset_count !== pages.length)) {
    throw new Error(`Incomplete or inconsistent page group: ${record.id}`);
  }
  if (!pages.every((page) => page.collection_status === "downloaded" && page.local_path)) {
    throw new Error(`Page group contains a non-downloaded child: ${record.id}`);
  }
  const priorNote = String(record.notes ?? "").replace(/\s*The complete official source is archived as \d+ ordered child page assets\..*$/u, "").trim();
  return {
    ...record,
    provenance_level: record.provenance_level ?? "official_primary",
    collection_status: "verified_link",
    local_path: null,
    mime_type: null,
    byte_size: null,
    sha256: null,
    download_url: null,
    missing_reason: null,
    completeness: "complete",
    asset_group_id: `${record.id}-official-page-images`,
    asset_count: pages.length,
    group_collection_status: "downloaded_as_page_assets",
    source_asset_kind: "official_page_image_group",
    notes: `${priorNote ? `${priorNote} ` : ""}The complete official source is archived as ${pages.length} ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file.`,
  };
});

await writeFile(manifestPath, `${updated.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
console.log(JSON.stringify({ material_groups: pagesByParentId.size, page_assets: [...pagesByParentId.values()].reduce((sum, pages) => sum + pages.length, 0) }, null, 2));
