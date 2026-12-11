import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizeArtifactType,
  normalizeVerificationStatus,
} from "./build-grading-auxiliary-migration.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const INPUT_PATHS = {
  base: "data/foundation/sources/gaokao-grading-auxiliary-research.pending.json",
  official:
    "data/foundation/sources/gaokao-grading-official-expansion-2026-08-28.pending.json",
  platform:
    "data/foundation/sources/gaokao-grading-platform-expansion-2026-08-28.pending.json",
  nationwide:
    "data/foundation/sources/gaokao-2026-grading-research-inventory.json",
  officialProcess:
    "data/foundation/sources/gaokao-2026-public-grading-process.official.json",
};

export const OUTPUT_PATH =
  "data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-08-28.pending.json";
export const REPORT_PATH =
  "reports/official-source-research/grading-auxiliary-expansion-merged-2026-08-28.md";
export const OBSERVED_AT = "2026-08-28T21:00:00+08:00";
export const INTERNAL_PREVIEW_POLICY_VERSION =
  "owner-internal-preview-continuous-v1";

const sourceTiers = new Set([
  "official_primary",
  "official_secondary",
  "school_or_teaching_research",
  "commercial_question_bank",
  "community",
]);
const regionCoverageBases = new Set([
  "direct_region_source",
  "multi_region_summary",
  "multi_region_context",
  "source_claimed_aggregate_mapping",
  "platform_multi_region_candidate",
  "community_multi_region_candidate",
  "national_generic",
  "national_paper_family_claim",
]);
const regionPattern = /^(?:CN|CN-\d{2})$/u;
const trackingParameters = new Set([
  "from",
  "spm_id_from",
  "vd_source",
  "share_source",
  "share_medium",
  "share_plat",
  "share_session_id",
  "timestamp",
  "unique_k",
]);
const blockedCandidateStatuses = new Set([
  "rejected",
  "rejected_lead",
  "quarantined",
  "blocked",
  "rights_denied",
  "privacy_blocked",
  "removed",
  "missing",
  "not_publicly_available",
  "unavailable",
]);
const blockedRightsStatuses = new Set([
  "rights_denied",
  "privacy_blocked",
  "access_denied",
  "reuse_prohibited",
  "do_not_use",
]);

export function buildMergedExpansion(inputs) {
  const observedAt = inputs.observedAt ?? OBSERVED_AT;
  const existingUrls = collectExistingUrls(inputs);
  const existingIds = collectExistingIds(inputs);
  const accepted = [];
  const rejectedLeads = [];
  const duplicateReferences = [];
  const seenIds = new Map();
  const seenNormalizedUrls = new Map();
  const sourceLedgers = inputs.sourceLedgers ?? [
    [INPUT_PATHS.official, inputs.official],
    [INPUT_PATHS.platform, inputs.platform],
  ];

  for (const [inputPath, ledger] of sourceLedgers) {
    const rows = recordsFrom(ledger);
    for (const raw of rows) {
      const validationErrors = validateCandidate(raw);
      if (validationErrors.length) {
        rejectedLeads.push({
          ...raw,
          inputPath,
          rejectionStatus: "rejected_contract_invalid",
          rejectionReason: validationErrors.join("; "),
          internalPreviewApproved: false,
          academicReviewSatisfied: false,
          rightsApproved: false,
          formalCourse: false,
          formalMastery: false,
          formalScoring: false,
          productEligible: false,
          formalScoringAuthority: false,
          publicCatalogEligible: false,
          publicLaunchApproved: false,
          mayAffectFormalScoring: false,
        });
        continue;
      }

      const normalizedUrl = normalizeSourceUrl(raw.sourceUrl);
      const existing = existingUrls.get(normalizedUrl);
      const inBatch = seenNormalizedUrls.get(normalizedUrl);
      if (existing || inBatch) {
        duplicateReferences.push({
          id: raw.id,
          sourceUrl: raw.sourceUrl,
          normalizedSourceUrl: normalizedUrl,
          inputPath,
          duplicateOf: existing ?? inBatch,
          reviewStatus: "duplicate_reference",
          internalPreviewApproved: false,
          academicReviewSatisfied: false,
          rightsApproved: false,
          formalCourse: false,
          formalMastery: false,
          formalScoring: false,
          productEligible: false,
          formalScoringAuthority: false,
          publicCatalogEligible: false,
          publicLaunchApproved: false,
          mayAffectFormalScoring: false,
        });
        continue;
      }
      const existingId = existingIds.get(raw.id);
      const inBatchId = seenIds.get(raw.id);
      if (existingId || inBatchId) {
        rejectedLeads.push({
          ...raw,
          inputPath,
          rejectionStatus: "rejected_id_collision",
          rejectionReason: `id conflicts with ${existingId ?? inBatchId}`,
          internalPreviewApproved: false,
          academicReviewSatisfied: false,
          rightsApproved: false,
          formalCourse: false,
          formalMastery: false,
          formalScoring: false,
          productEligible: false,
          formalScoringAuthority: false,
          publicCatalogEligible: false,
          publicLaunchApproved: false,
          mayAffectFormalScoring: false,
        });
        continue;
      }

      seenIds.set(raw.id, raw.sourceUrl);
      seenNormalizedUrls.set(normalizedUrl, raw.id);
      accepted.push({
        ...raw,
        rawSourceTier: raw.sourceTier,
        sourceTier: normalizeSourceTier(raw.sourceTier),
        rawRegionCoverageBasis: raw.regionCoverageBasis,
        regionCoverageBasis: normalizeRegionCoverageBasis(
          raw.regionCoverageBasis,
        ),
        sourceUrl: raw.sourceUrl.trim(),
        normalizedSourceUrl: normalizedUrl,
        inputPath,
        reviewStatus: "pending_review",
        internalPreviewApprovalStatus:
          "owner_approved_for_internal_preview",
        internalPreviewApproved: true,
        internalPreviewPolicyVersion: INTERNAL_PREVIEW_POLICY_VERSION,
        ownerApprovalOnly: true,
        academicReviewSatisfied: false,
        rightsApproved: false,
        humanReviewRequired: true,
        productEligible: false,
        formalCourse: false,
        formalMastery: false,
        formalScoring: false,
        formalScoringAuthority: false,
        publicCatalogEligible: false,
        publicLaunchApproved: false,
        mayAffectFormalScoring: false,
      });
    }
    for (const raw of rejectedFrom(ledger)) {
      rejectedLeads.push({
        ...raw,
        inputPath,
        internalPreviewApproved: false,
        academicReviewSatisfied: false,
        rightsApproved: false,
        formalCourse: false,
        formalMastery: false,
        formalScoring: false,
        productEligible: false,
        formalScoringAuthority: false,
        publicCatalogEligible: false,
        publicLaunchApproved: false,
        mayAffectFormalScoring: false,
      });
    }
  }

  const directRegionCodes = unique(
    accepted
      .filter((row) =>
        ["direct_region_source", "multi_region_summary"].includes(
          row.regionCoverageBasis,
        ),
      )
      .flatMap((row) => row.regionCodes)
      .filter((code) => /^CN-\d{2}$/u.test(code)),
  );
  const sourceUrls = accepted.map((row) => row.sourceUrl);
  const normalizedUrls = accepted.map((row) => row.normalizedSourceUrl);

  return {
    schemaVersion: "gaokao-grading-auxiliary-expansion-v1",
    generatedAt: observedAt,
    observedAt,
    scope: {
      track: "gaokao",
      gradeStage: "g3",
      subject: "math",
      acquisitionLimit: null,
      historicalDeltaLedgerCount: (inputs.history ?? []).length,
      batchBoundary:
        "This file is one append-only delta from an uncapped continuous acquisition queue, not a terminal corpus.",
    },
    governance: {
      internalPreviewPolicyVersion: INTERNAL_PREVIEW_POLICY_VERSION,
      internalPreviewScopeKey: "grading_auxiliary_research_candidates",
      internalPreviewApproval:
        "owner_approved_for_internal_preview",
      internalPreviewApprovalIsContinuousForFutureContractValidCandidates: true,
      reviewStatus: "pending_review",
      productEligible: false,
      formalScoringAuthority: false,
      publicLaunchApproved: false,
      contentCaptureStatus: "link_metadata_and_short_paraphrase_only",
      copyrightedFullContentCaptured: false,
      rejectedQuarantinedAndDuplicateRowsNeverAutoApproved: true,
    },
    summary: {
      inputCandidateCount: sourceLedgers.reduce(
        (sum, [, ledger]) => sum + recordsFrom(ledger).length,
        0,
      ),
      recordCount: accepted.length,
      uniqueSourceUrlCount: new Set(sourceUrls).size,
      uniqueNormalizedSourceUrlCount: new Set(normalizedUrls).size,
      recordsBySourceTier: countBy(accepted, (row) => row.sourceTier),
      recordsByRawSourceTier: countBy(accepted, (row) => row.rawSourceTier),
      recordsByInputPath: countBy(accepted, (row) => row.inputPath),
      directOrMultiRegionCoverageCount: directRegionCodes.length,
      directOrMultiRegionCoverageCodes: directRegionCodes,
      currentCycle2026RecordCount: accepted.filter((row) => row.year === 2026)
        .length,
      duplicateReferenceCount: duplicateReferences.length,
      rejectedLeadCount: rejectedLeads.length,
      internalPreviewApprovedRecordCount: accepted.filter(
        (row) => row.internalPreviewApproved === true,
      ).length,
      productEligibleRecordCount: 0,
      formalScoringAuthorityRecordCount: 0,
      publiclyApprovedItemLevelRubricCount: 0,
      acquisitionLimit: null,
    },
    records: accepted,
    duplicateReferences,
    rejectedLeads,
  };
}

export function validateMergedExpansion(inventory) {
  const errors = [];
  const rows = inventory.records ?? [];
  const recalculatedNormalizedUrls = [];
  if (inventory.schemaVersion !== "gaokao-grading-auxiliary-expansion-v1") {
    errors.push("unexpected schemaVersion");
  }
  if (inventory.scope?.acquisitionLimit !== null) {
    errors.push("acquisitionLimit must be null");
  }
  if (rows.length !== inventory.summary?.recordCount) {
    errors.push("summary recordCount mismatch");
  }
  if (new Set(rows.map((row) => row.id)).size !== rows.length) {
    errors.push("record ids are not unique");
  }
  for (const row of rows) {
    errors.push(...validateCandidate(row).map((error) => `${row.id}: ${error}`));
    try {
      const recalculated = normalizeSourceUrl(row.sourceUrl);
      recalculatedNormalizedUrls.push(recalculated);
      if (row.normalizedSourceUrl !== recalculated) {
        errors.push(`${row.id}: normalizedSourceUrl does not match sourceUrl`);
      }
    } catch {
      errors.push(`${row.id}: sourceUrl cannot be normalized`);
    }
    if (
      row.internalPreviewApprovalStatus !==
        "owner_approved_for_internal_preview" ||
      row.internalPreviewApproved !== true ||
      row.ownerApprovalOnly !== true ||
      row.humanReviewRequired !== true ||
      row.academicReviewSatisfied !== false ||
      row.rightsApproved !== false
    ) {
      errors.push(`${row.id}: internal preview owner approval is missing`);
    }
  }
  if (new Set(recalculatedNormalizedUrls).size !== rows.length) {
    errors.push("recalculated normalized source URLs are not unique");
  }
  if (
    rows.some(
      (row) =>
        row.productEligible !== false ||
        row.formalCourse !== false ||
        row.formalMastery !== false ||
        row.formalScoring !== false ||
        row.formalScoringAuthority !== false ||
        row.publicCatalogEligible !== false ||
        row.publicLaunchApproved !== false ||
        row.mayAffectFormalScoring !== false,
    )
  ) {
    errors.push("formal/product safety boundary violated");
  }
  if (
    [
      ...(inventory.rejectedLeads ?? []),
      ...(inventory.duplicateReferences ?? []),
    ].some(
      (row) =>
        row.internalPreviewApproved === true ||
        [
          "academicReviewSatisfied",
          "rightsApproved",
          "productEligible",
          "formalCourse",
          "formalMastery",
          "formalScoring",
          "formalScoringAuthority",
          "publicCatalogEligible",
          "publicLaunchApproved",
          "mayAffectFormalScoring",
        ].some((field) => row[field] === true),
    )
  ) {
    errors.push("rejected or duplicate row was internally approved");
  }
  return { passed: errors.length === 0, errors };
}

export function normalizeSourceUrl(value) {
  const url = new URL(String(value).trim());
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_") || trackingParameters.has(key)) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/+$/u, "");
  return url.toString();
}

function validateCandidate(row) {
  const errors = [];
  if (!String(row?.id ?? "").trim()) errors.push("missing id");
  try {
    const url = new URL(String(row?.sourceUrl ?? ""));
    if (!['http:', 'https:'].includes(url.protocol)) errors.push("sourceUrl must use http(s)");
  } catch {
    errors.push("invalid sourceUrl");
  }
  if (!Array.isArray(row?.regionCodes) || row.regionCodes.length === 0) {
    errors.push("regionCodes must be a non-empty array");
  } else if (row.regionCodes.some((code) => !regionPattern.test(code))) {
    errors.push("invalid region code");
  } else if (new Set(row.regionCodes).size !== row.regionCodes.length) {
    errors.push("regionCodes must not contain duplicates");
  }
  if (!Number.isInteger(row?.year) || row.year < 2000 || row.year > 2100) {
    errors.push("invalid year");
  }
  if (!["math", "all_subjects_with_math"].includes(row?.subject)) {
    errors.push("subject must include mathematics");
  }
  if (!sourceTiers.has(row?.sourceTier)) errors.push("invalid sourceTier");
  if (!regionCoverageBases.has(row?.regionCoverageBasis)) {
    errors.push("invalid regionCoverageBasis");
  }
  for (const field of [
    "title",
    "publisher",
    "artifactType",
    "evidenceSummary",
    "usableScope",
    "rightsStatus",
    "rightsReviewBoundary",
    "verificationStatus",
    "verificationMethod",
    "observedAt",
  ]) {
    if (!String(row?.[field] ?? "").trim()) errors.push(`missing ${field}`);
  }
  try {
    normalizeArtifactType(String(row?.artifactType ?? ""));
  } catch {
    errors.push("artifactType cannot be mapped to the research database");
  }
  try {
    normalizeVerificationStatus(String(row?.verificationStatus ?? ""));
  } catch {
    errors.push("verificationStatus cannot be mapped to the research database");
  }
  if (!Array.isArray(row?.supportedClaims)) errors.push("supportedClaims must be an array");
  if (!Array.isArray(row?.unsupportedClaims)) errors.push("unsupportedClaims must be an array");
  if (row?.reviewStatus !== "pending_review") errors.push("reviewStatus must remain pending_review");
  if (
    blockedCandidateStatuses.has(String(row?.candidateStatus ?? "")) ||
    row?.rejected === true ||
    row?.quarantined === true ||
    row?.blocked === true ||
    row?.rightsDenied === true ||
    row?.privacyBlocked === true
  ) {
    errors.push("candidate is rejected, quarantined or blocked");
  }
  if (blockedRightsStatuses.has(String(row?.rightsStatus ?? ""))) {
    errors.push("rights status forbids internal preview");
  }
  if (row?.productEligible !== false) errors.push("productEligible must be false");
  if (row?.formalScoringAuthority !== false) errors.push("formalScoringAuthority must be false");
  for (const field of [
    "academicReviewSatisfied",
    "rightsApproved",
    "formalCourse",
    "formalMastery",
    "formalScoring",
    "publicCatalogEligible",
    "publicLaunchApproved",
  ]) {
    if (row?.[field] === true) errors.push(`${field} must not be true on a pending candidate`);
  }
  return errors;
}

function collectExistingUrls(inputs) {
  const result = new Map();
  const add = (url, id) => {
    if (!url) return;
    try {
      result.set(normalizeSourceUrl(url), id);
    } catch {
      // Existing historical ledgers may contain an explicitly unavailable URL;
      // malformed legacy values are ignored here and remain visible upstream.
    }
  };
  for (const row of recordsFrom(inputs.base)) add(row.sourceUrl, row.id);
  for (const row of recordsFrom(inputs.nationwide)) add(row.sourceUrl, row.id);
  for (const row of inputs.officialProcess?.sources ?? []) add(row.url, row.id);
  for (const ledger of inputs.history ?? []) {
    for (const row of recordsFrom(ledger)) add(row.sourceUrl, row.id);
  }
  return result;
}

function collectExistingIds(inputs) {
  const result = new Map();
  const add = (id, source) => {
    if (String(id ?? "").trim()) result.set(String(id), String(source));
  };
  for (const row of recordsFrom(inputs.base)) add(row.id, INPUT_PATHS.base);
  for (const row of recordsFrom(inputs.nationwide)) {
    add(row.id, INPUT_PATHS.nationwide);
  }
  for (const row of inputs.officialProcess?.sources ?? []) {
    add(row.id, INPUT_PATHS.officialProcess);
  }
  for (const [index, ledger] of (inputs.history ?? []).entries()) {
    for (const row of recordsFrom(ledger)) add(row.id, `history[${index}]`);
  }
  return result;
}

function normalizeSourceTier(value) {
  // Secondary official republishers and state-owned media are useful discovery
  // evidence, but they must not inherit the authority of the originating exam
  // body. The existing D1 tier therefore stores them in the school/research
  // auxiliary class while retaining the raw tier for audit.
  return value === "official_secondary"
    ? "school_or_teaching_research"
    : value;
}

function normalizeRegionCoverageBasis(value) {
  if (value === "multi_region_context") return "multi_region_summary";
  if (
    value === "platform_multi_region_candidate" ||
    value === "community_multi_region_candidate"
  ) {
    return "source_claimed_aggregate_mapping";
  }
  return value;
}

function recordsFrom(value) {
  if (Array.isArray(value?.records)) return value.records;
  if (Array.isArray(value?.acceptedRecords)) return value.acceptedRecords;
  if (Array.isArray(value?.candidates)) return value.candidates;
  return [];
}

function rejectedFrom(value) {
  if (Array.isArray(value?.rejectedLeads)) return value.rejectedLeads;
  if (Array.isArray(value?.rejectedRecords)) return value.rejectedRecords;
  return [];
}

function unique(values) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function countBy(items, select) {
  const counts = new Map();
  for (const item of items) {
    const key = String(select(item));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(
    [...counts].sort(([left], [right]) => left.localeCompare(right)),
  );
}

function renderReport(inventory) {
  const rows = inventory.records
    .map(
      (row) =>
        `| ${row.regionNames?.join("、") ?? row.regionCodes.join("、")} | ${row.year} | ${row.sourceTier} | [${escapeCell(row.title)}](${row.sourceUrl}) | ${row.verificationStatus} |`,
    )
    .join("\n");
  return `# 高考数学评卷资料增量合并（${inventory.observedAt.slice(0, 10)}）

本轮从官方/学校与题库/社区两路采集结果中，经跨项目 URL 去重后新增 **${inventory.summary.recordCount}** 条链接；另记录重复 ${inventory.summary.duplicateReferenceCount} 条、拒绝 ${inventory.summary.rejectedLeadCount} 条。采集总量不设上限，本文件只是一次只追加增量。

## 内部状态

- ${inventory.summary.internalPreviewApprovedRecordCount}/${inventory.summary.recordCount} 条合同有效记录已获产品所有者批准，可在受保护内部版本研究和预览。
- 它们仍是 \`pending_review\`：内部批准不等于教研审核、版权授权、正式评卷权威、正式课程或公网上线。
- 拒绝、隔离、重复和权利受限记录没有内部批准。
- 全文、整套试卷、完整答案、完整评分细则和视频正文均未入库，只保存链接、公开元数据和短释义。

## 数量

| 指标 | 数量 |
|---|---:|
| 新增唯一链接 | ${inventory.summary.recordCount} |
| 2026 当前周期 | ${inventory.summary.currentCycle2026RecordCount} |
| 直接/跨地区点名 | ${inventory.summary.directOrMultiRegionCoverageCount} 个地区 |
| 重复引用 | ${inventory.summary.duplicateReferenceCount} |
| 拒绝 | ${inventory.summary.rejectedLeadCount} |
| 正式评分权威 | 0 |
| 产品正式可用 | 0 |

## 新增链接

| 地区 | 年份 | 来源层级 | 标题 | 核验状态 |
|---|---:|---|---|---|
${rows || "| - | - | - | 本轮无合同有效增量 | - |"}

完整重复与拒绝原因见同名 JSON 数据文件。
`;
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("[", "\\[").replaceAll("]", "\\]");
}

function readJson(path) {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

function write(path, content) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const inputs = Object.fromEntries(
    Object.entries(INPUT_PATHS).map(([key, path]) => [key, readJson(path)]),
  );
  inputs.history = readRepeatedArgs("--history").map((path) => readJson(path));
  inputs.observedAt = readArg("--observed-at") ?? OBSERVED_AT;
  const sourcePaths = readRepeatedArgs("--source");
  if (sourcePaths.length) {
    inputs.sourceLedgers = sourcePaths.map((path) => [path, readJson(path)]);
  }
  const inventory = buildMergedExpansion(inputs);
  const validation = validateMergedExpansion(inventory);
  if (!validation.passed) {
    throw new Error(`merged expansion failed validation: ${validation.errors.join(" | ")}`);
  }
  if (process.argv.includes("--write")) {
    write(readArg("--output") ?? OUTPUT_PATH, `${JSON.stringify(inventory, null, 2)}\n`);
    write(readArg("--report") ?? REPORT_PATH, renderReport(inventory));
  }
  process.stdout.write(
    `${JSON.stringify({
      status: "ok",
      recordCount: inventory.summary.recordCount,
      duplicateReferenceCount: inventory.summary.duplicateReferenceCount,
      rejectedLeadCount: inventory.summary.rejectedLeadCount,
      acquisitionLimit: inventory.summary.acquisitionLimit,
      output: process.argv.includes("--write") ? readArg("--output") ?? OUTPUT_PATH : null,
      report: process.argv.includes("--write") ? readArg("--report") ?? REPORT_PATH : null,
    })}\n`,
  );
}

function readRepeatedArgs(name) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== name) continue;
    const value = process.argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`${name} requires a path`);
    }
    values.push(value);
    index += 1;
  }
  return values;
}

function readArg(name) {
  return readRepeatedArgs(name).at(-1) ?? null;
}
