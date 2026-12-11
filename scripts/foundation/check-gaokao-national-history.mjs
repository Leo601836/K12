import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "gaokao.official.jsonl");
const validationPath = path.join(workspaceRoot, "reports", "foundation", "gaokao-national-2012-2016-validation.json");
const reportPath = path.join(workspaceRoot, "reports", "foundation", "gaokao-acquisition.md");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const records = readFileSync(manifestPath, "utf8").trim().split(/\r?\n/).map((line) => JSON.parse(line));
const ids = records.map((record) => record.id);
assert(new Set(ids).size === ids.length, "manifest contains duplicate ids");

const coreTypes = new Set(["paper", "reference_answer", "scoring_reference", "local_scoring_rules", "marking_process"]);
const historyCore = records.filter((record) => record.region_code === "CN" && record.year >= 2012 && record.year <= 2016 && coreTypes.has(record.artifact_type));
assert(historyCore.length === 25, `expected 25 history core rows, found ${historyCore.length}`);
for (let year = 2012; year <= 2016; year += 1) {
  const yearRecords = historyCore.filter((record) => record.year === year);
  assert(yearRecords.length === 5, `${year}: expected 5 core rows`);
  assert(yearRecords.filter((record) => record.artifact_type === "marking_process" && record.collection_status === "verified_link").length === 1, `${year}: marking process must be verified_link`);
  assert(yearRecords.filter((record) => record.artifact_type !== "marking_process" && record.collection_status === "unavailable").length === 4, `${year}: four non-public core rows must be unavailable`);
}
for (const type of ["scoring_reference", "local_scoring_rules"]) {
  const record = historyCore.find((item) => item.year === 2012 && item.artifact_type === type);
  assert(record?.access_status === "explicitly_not_public" && record.rights_status === "permission_required", `2012 ${type}: confidentiality boundary missing`);
}

const validation = JSON.parse(readFileSync(validationPath, "utf8"));
assert(validation.validated_files === 30 && validation.pdf_files === 14 && validation.jpeg_files === 16, "validation report entity counts changed");
assert(Array.isArray(validation.errors) && validation.errors.length === 0, "validation report contains errors");
const validationByPath = new Map(validation.records.map((record) => [record.local_path, record]));

const excerptPages = records.filter((record) => record.year >= 2015 && record.year <= 2016 && record.artifact_type === "annual_syllabus_excerpt_page");
assert(excerptPages.length === 16, `expected 16 syllabus excerpt pages, found ${excerptPages.length}`);
assert(excerptPages.every((record) => record.collection_status === "downloaded" && record.completeness === "partial" && record.parent_record_id && record.mime_type === "image/jpeg"), "syllabus excerpt metadata invalid");

const historyAnalyses = records.filter((record) => record.region_code === "CN" && record.year >= 2014 && record.year <= 2016 && record.artifact_type === "official_analysis" && record.collection_status === "downloaded");
assert(historyAnalyses.length === 14, `expected 14 historical analysis PDFs, found ${historyAnalyses.length}`);
assert(historyAnalyses.every((record) => record.mime_type === "application/pdf" && record.extraction_status === "text_extracted" && record.page_count > 0 && record.extracted_text_chars > 0), "analysis extraction metadata invalid");

const newEntities = [...excerptPages, ...historyAnalyses];
assert(newEntities.length === validation.records.length, "manifest and validation entity sets differ in size");
for (const record of newEntities) {
  const expected = validationByPath.get(record.local_path);
  assert(expected, `missing validation row for ${record.local_path}`);
  const absolutePath = path.resolve(workspaceRoot, record.local_path);
  assert(existsSync(absolutePath), `missing local entity ${record.local_path}`);
  const bytes = readFileSync(absolutePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  assert(statSync(absolutePath).size === expected.byte_size && record.byte_size === expected.byte_size, `byte size mismatch: ${record.local_path}`);
  assert(sha256 === expected.sha256 && record.sha256 === expected.sha256, `sha256 mismatch: ${record.local_path}`);
}

const previewParents = records.filter((record) => record.year >= 2015 && record.year <= 2016 && record.artifact_type === "annual_syllabus" && ["humanities", "science"].includes(record.subject));
assert(previewParents.length === 4 && previewParents.every((record) => record.collection_status === "verified_link" && record.completeness === "partial" && record.asset_count === 4), "syllabus preview parent metadata invalid");
const unavailableSyllabi = records.filter((record) => record.year >= 2012 && record.year <= 2014 && record.artifact_type === "annual_syllabus");
assert(unavailableSyllabi.length === 3 && unavailableSyllabi.every((record) => record.collection_status === "unavailable"), "2012-2014 syllabus availability rows invalid");

const officialHost = (url) => {
  const host = new URL(url).hostname.toLowerCase();
  return host === "moe.gov.cn" || host.endsWith(".moe.gov.cn") || host === "neea.edu.cn" || host.endsWith(".neea.edu.cn");
};
assert([...historyCore, ...newEntities, ...previewParents, ...unavailableSyllabi].every((record) => officialHost(record.official_url) && (!record.download_url || officialHost(record.download_url))), "history expansion contains a non-MOE/NEEA source");

const report = readFileSync(reportPath, "utf8");
assert(report.includes("全国2012—2026") && report.includes("2012—2016全国部分的25个核心槽位"), "acquisition report does not describe the expanded window");

console.log(JSON.stringify({
  manifest_records: records.length,
  history_core_slots: historyCore.length,
  verified_marking_processes: historyCore.filter((record) => record.artifact_type === "marking_process" && record.collection_status === "verified_link").length,
  unavailable_core_entities: historyCore.filter((record) => record.collection_status === "unavailable").length,
  downloaded_history_entities: newEntities.length,
  syllabus_excerpt_jpegs: excerptPages.length,
  official_analysis_pdfs: historyAnalyses.length,
  validated_bytes: validation.total_bytes,
  errors: [],
}, null, 2));
