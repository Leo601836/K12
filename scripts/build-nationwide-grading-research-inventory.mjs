import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const observedAt = "2026-08-28";
const inputs = [
  "reports/official-source-research/east-2026-official-candidates.json",
  "reports/official-source-research/west-2026-official-candidates.json",
];
const contextInputs = [
  "reports/official-source-research/central-2026-math-paper-official-evidence.json",
];
const outputJson = "data/foundation/sources/gaokao-2026-grading-research-inventory.json";
const outputAssignmentAuditJson =
  "data/foundation/sources/gaokao-2026-math-paper-official-primary-audit.json";
const outputMigration =
  "apps/web/drizzle/0056_nationwide_grading_research_inventory.sql";
const outputSummary =
  "reports/official-source-research/nationwide-2026-official-candidate-summary.md";
const outputAssignmentAuditSummary =
  "reports/official-source-research/2026-math-paper-official-primary-audit.md";

const partitions = readPartitions();
const regionByName = new Map(
  [...partitions.values()].map((partition) => [normalizeRegionName(partition.name), partition]),
);
const inputRecords = inputs.flatMap((path) => {
  const data = readJson(path);
  if (!Array.isArray(data.records)) {
    throw new Error(`${path} has no records array`);
  }
  return data.records.map((record) => ({ ...record, inputPath: path }));
});

const records = inputRecords.map((record, index) => normalizeRecord(record, index));
const regionCodes = [...new Set(records.map((record) => record.regionCode))].sort();
if (regionCodes.length !== 31) {
  throw new Error(`expected 31 province-level regions, found ${regionCodes.length}`);
}
for (const regionCode of regionCodes) {
  for (const artifactType of [
    "math_paper_assignment",
    "marking_process",
    "scoring_reference",
  ]) {
    if (!records.some(
      (record) => record.regionCode === regionCode && record.artifactType === artifactType,
    )) {
      throw new Error(`${regionCode} missing ${artifactType}`);
    }
  }
}

const officialContext = readJson(contextInputs[0]);
validateOfficialContext(officialContext);
const mathAssignmentRecords = records
  .filter((record) => record.artifactType === "math_paper_assignment")
  .sort((left, right) => left.regionCode.localeCompare(right.regionCode));
if (mathAssignmentRecords.length !== 31) {
  throw new Error(`expected 31 math assignment rows, found ${mathAssignmentRecords.length}`);
}
const exactMathAssignmentRegionCodes = [...new Set(
  mathAssignmentRecords
    .filter((record) => record.researchStatus === "candidate_exact")
    .map((record) => record.regionCode),
)].sort();
const exactMathAssignmentRegionCodeSet = new Set(exactMathAssignmentRegionCodes);
const unresolvedMathAssignmentRegionCodes = mathAssignmentRecords
  .filter((record) => !exactMathAssignmentRegionCodeSet.has(record.regionCode))
  .map((record) => record.regionCode);
const newExactMathAssignmentRegionCodes = officialContext.researchPass.newExactRegionCodes;
for (const regionCode of newExactMathAssignmentRegionCodes) {
  if (!exactMathAssignmentRegionCodeSet.has(regionCode)) {
    throw new Error(`new exact region is not exact in the regional inventory: ${regionCode}`);
  }
}
const generatedAt = new Date().toISOString();

const summary = {
  expectedProvinceLevelRegions: 31,
  coveredProvinceLevelRegions: regionCodes.length,
  recordCount: records.length,
  uniqueOfficialOrGovernmentUrls: new Set(
    records.flatMap((record) => record.sourceUrl ? [record.sourceUrl] : []),
  ).size,
  recordsByArtifact: countBy(records, (record) => record.artifactType),
  recordsByCollectionStatus: countBy(records, (record) => record.collectionStatus),
  exact2026MathAssignmentRegions: exactMathAssignmentRegionCodes,
  exact2026MathAssignmentRegionCount: exactMathAssignmentRegionCodes.length,
  newExact2026MathAssignmentRegionsThisPass: newExactMathAssignmentRegionCodes,
  unresolvedExact2026MathAssignmentRegions: unresolvedMathAssignmentRegionCodes,
  officialNationalMathContextSourceCount: officialContext.nationalOfficialSources.length,
  officialCrossSubjectClueCount: officialContext.officialCrossSubjectClues.length,
  publiclyUsableItemLevelScoringRubricRegions: [],
  approvedProductProfileCount: 0,
};

const assignmentAudit = {
  schemaVersion: "gaokao-2026-math-paper-official-primary-audit-v1",
  generatedAt,
  observedAt,
  scope: {
    gradeStage: "g3",
    track: "gaokao",
    subject: "math",
    examYear: 2026,
    coverage: "31_province_level_regions",
    evidenceThreshold:
      "The official source body must directly name the 2026 mathematics assignment or directly place mathematics inside a stated autonomous-command scope.",
  },
  governance: officialContext.governance,
  summary: {
    expectedProvinceLevelRegions: 31,
    exactRegionCount: exactMathAssignmentRegionCodes.length,
    exactRegionCodes: exactMathAssignmentRegionCodes,
    newExactRegionCodesThisPass: newExactMathAssignmentRegionCodes,
    unresolvedRegionCount: unresolvedMathAssignmentRegionCodes.length,
    unresolvedRegionCodes: unresolvedMathAssignmentRegionCodes,
    nationalContextSourceCount: officialContext.nationalOfficialSources.length,
    crossSubjectClueCount: officialContext.officialCrossSubjectClues.length,
    reviewStatus: "pending_review",
    productEligible: false,
  },
  contextInput: contextInputs[0],
  nationalOfficialSources: officialContext.nationalOfficialSources,
  officialCrossSubjectClues: officialContext.officialCrossSubjectClues,
  perRegion: mathAssignmentRecords.map((record) => ({
    regionCode: record.regionCode,
    regionName: record.regionName,
    exact2026MathAssignment: exactMathAssignmentRegionCodeSet.has(record.regionCode),
    auditStatus: exactMathAssignmentRegionCodeSet.has(record.regionCode)
      ? "candidate_exact_pending_review"
      : "official_primary_exact_not_found",
    sourceUrl: record.sourceUrl,
    sourceTitle: record.sourceTitle,
    publisher: record.publisher,
    publishedAt: record.publishedAt,
    evidenceExcerpt: record.evidenceSummary,
    supportedClaims: record.supportedClaims,
    unsupportedClaims: record.unsupportedClaims,
    researchStatus: record.researchStatus,
    proposedProvenance: record.proposedProvenance,
    reviewStatus: "pending_review",
    productEligible: false,
  })),
};

const inventory = {
  schemaVersion: "gaokao-2026-grading-research-inventory-v1",
  generatedAt,
  observedAt,
  scope: {
    gradeStage: "g3",
    track: "gaokao",
    subject: "math",
    examYear: 2026,
    coverage: "31_province_level_regions_official_domain_research",
  },
  governance: {
    reviewStatus: "pending_review",
    productEligible: false,
    formalScoringAuthority: false,
    contentCaptureStatus: "metadata_and_short_research_paraphrase_only",
    promotionRule:
      "A row may enter grading_standard_sources only after source identity, rights, evidence scope and academic review are separately approved. Missing, confidential and rejected-lead rows can never be promoted as scoring rubrics.",
  },
  summary,
  inputs,
  contextInputs,
  officialPrimaryMathAssignmentAudit: {
    path: outputAssignmentAuditJson,
    exactRegionCount: assignmentAudit.summary.exactRegionCount,
    newExactRegionCountThisPass: assignmentAudit.summary.newExactRegionCodesThisPass.length,
    unresolvedRegionCount: assignmentAudit.summary.unresolvedRegionCount,
    reviewStatus: assignmentAudit.summary.reviewStatus,
    productEligible: false,
  },
  records,
};

write(outputJson, `${JSON.stringify(inventory, null, 2)}\n`);
write(outputAssignmentAuditJson, `${JSON.stringify(assignmentAudit, null, 2)}\n`);
write(outputMigration, renderMigration(records));
write(outputSummary, renderMarkdown(inventory));
write(outputAssignmentAuditSummary, renderAssignmentAuditMarkdown(assignmentAudit));
process.stdout.write(`${JSON.stringify({ status: "ok", ...summary })}\n`);

function normalizeRecord(record, index) {
  const regionName = normalizeRegionName(String(record.region_name ?? ""));
  const partition = regionByName.get(regionName);
  if (!partition) throw new Error(`unknown region name: ${record.region_name}`);
  const rawArtifactType = String(record.artifact_type ?? "");
  const artifactType = normalizeArtifactType(rawArtifactType);
  const sourceUrl = cleanNullable(record.source_url);
  const researchStatus = String(record.status ?? "missing");
  const collectionStatus = normalizeCollectionStatus({ sourceUrl, researchStatus });
  const proposedProvenance = String(record.proposed_provenance ?? "unavailable");
  const supportedClaims = stringArray(
    record.supports_claims ?? record.supported_claims ?? [],
  );
  const unsupportedClaims = stringArray(record.does_not_support_claims ?? []);
  const identity = [
    partition.regionCode,
    artifactType,
    rawArtifactType,
    sourceUrl ?? "missing",
    researchStatus,
    String(index),
  ].join("|");
  return {
    id: `grading-research-${createHash("sha256").update(identity).digest("hex").slice(0, 24)}`,
    partitionId: partition.id,
    regionCode: partition.regionCode,
    regionName,
    examYear: 2026,
    subject: "math",
    artifactType,
    rawArtifactType,
    sourceUrl,
    sourceTitle: String(
      record.source_title ?? (sourceUrl ? "官方页面候选" : "未找到公开资料"),
    ),
    publisher: String(record.publisher ?? "未找到公开发布主体"),
    publishedAt: cleanNullable(record.published_at),
    observedAt: String(record.observed_at ?? record.observedAt ?? observedAt),
    evidenceSummary: String(record.evidence_excerpt ?? "未找到可核验的公开证据。"),
    evidenceScope: String(record.evidenceScope ?? rawArtifactType),
    supportedClaims,
    unsupportedClaims,
    proposedProvenance,
    researchStatus,
    collectionStatus,
    rightsReviewBoundary: String(
      record.rights_review_boundary ?? "只保留链接元数据；进入产品前必须人工复核。",
    ),
    selectionReason: String(record.selection_reason ?? "官方域名检索记录。"),
    reviewStatus: "pending_review",
    promotionStatus:
      collectionStatus === "candidate_pending_review" ||
      collectionStatus === "not_publicly_available"
        ? "pending_review"
        : "not_eligible",
    productEligible: false,
    formalScoringAuthority: false,
    inputPath: record.inputPath,
  };
}

function normalizeArtifactType(value) {
  if (value === "math_paper_assignment") return value;
  if (value === "marking_process") return value;
  if (
    value === "item_level_scoring_reference" ||
    value === "item_scoring_reference_or_sample"
  ) return "scoring_reference";
  if (value === "answering_guidance_and_review_process") return "marking_process";
  if (value === "answering_guidance") return "answering_guidance";
  throw new Error(`unsupported artifact type: ${value}`);
}

function normalizeCollectionStatus({ sourceUrl, researchStatus }) {
  if (!sourceUrl || researchStatus === "missing" || researchStatus.includes("missing_official")) {
    return "missing";
  }
  if (researchStatus.includes("lead_only_not_accepted")) return "rejected_lead";
  if (
    researchStatus.includes("confidential") ||
    researchStatus.includes("unavailable/not_publicly_available") ||
    researchStatus.includes("official_access_boundary")
  ) return "not_publicly_available";
  return "candidate_pending_review";
}

function renderMigration(rows) {
  const values = rows.map((row) => `(${[
    row.id,
    row.partitionId,
    row.examYear,
    row.subject,
    row.artifactType,
    row.rawArtifactType,
    row.sourceUrl,
    row.sourceTitle,
    row.publisher,
    row.publishedAt,
    row.observedAt,
    row.evidenceSummary,
    row.evidenceScope,
    JSON.stringify(row.supportedClaims),
    JSON.stringify(row.unsupportedClaims),
    row.proposedProvenance,
    row.researchStatus,
    row.collectionStatus,
    row.rightsReviewBoundary,
    row.selectionReason,
    row.reviewStatus,
    row.promotionStatus,
    0,
    0,
    row.inputPath,
  ].map(sqlValue).join(",")})`).join(",\n");
  return `-- Generated by scripts/build-nationwide-grading-research-inventory.mjs.
-- This is a pending-review research inventory, not an approved scoring source.
CREATE TABLE \`grading_standard_research_candidates\` (
\t\`id\` text PRIMARY KEY NOT NULL,
\t\`partition_id\` text NOT NULL,
\t\`exam_year\` integer NOT NULL,
\t\`subject\` text NOT NULL,
\t\`artifact_type\` text NOT NULL,
\t\`raw_artifact_type\` text NOT NULL,
\t\`source_url\` text,
\t\`source_title\` text NOT NULL,
\t\`publisher\` text NOT NULL,
\t\`published_at\` text,
\t\`observed_at\` text NOT NULL,
\t\`evidence_summary\` text NOT NULL,
\t\`evidence_scope\` text NOT NULL,
\t\`supported_claims_json\` text NOT NULL DEFAULT '[]',
\t\`unsupported_claims_json\` text NOT NULL DEFAULT '[]',
\t\`proposed_provenance\` text NOT NULL,
\t\`research_status\` text NOT NULL,
\t\`collection_status\` text NOT NULL,
\t\`rights_review_boundary\` text NOT NULL,
\t\`selection_reason\` text NOT NULL,
\t\`review_status\` text NOT NULL DEFAULT 'pending_review',
\t\`promotion_status\` text NOT NULL DEFAULT 'pending_review',
\t\`product_eligible\` integer NOT NULL DEFAULT false,
\t\`formal_scoring_authority\` integer NOT NULL DEFAULT false,
\t\`input_path\` text NOT NULL,
\t\`created_at\` integer NOT NULL DEFAULT (unixepoch()),
\t\`updated_at\` integer NOT NULL DEFAULT (unixepoch()),
\tFOREIGN KEY (\`partition_id\`) REFERENCES \`exam_data_partitions\`(\`id\`) ON UPDATE no action ON DELETE restrict,
\tCONSTRAINT \`grading_research_artifact_ck\` CHECK (\`artifact_type\` IN ('math_paper_assignment','marking_process','scoring_reference','answering_guidance')),
\tCONSTRAINT \`grading_research_collection_ck\` CHECK (\`collection_status\` IN ('candidate_pending_review','missing','not_publicly_available','rejected_lead')),
\tCONSTRAINT \`grading_research_review_ck\` CHECK (\`review_status\` IN ('pending_review','approved','rejected')),
\tCONSTRAINT \`grading_research_promotion_ck\` CHECK (\`promotion_status\` IN ('pending_review','promoted','not_eligible')),
\tCONSTRAINT \`grading_research_claims_json_ck\` CHECK (json_valid(\`supported_claims_json\`) AND json_type(\`supported_claims_json\`)='array' AND json_valid(\`unsupported_claims_json\`) AND json_type(\`unsupported_claims_json\`)='array'),
\tCONSTRAINT \`grading_research_no_product_ck\` CHECK (\`product_eligible\`=0),
\tCONSTRAINT \`grading_research_no_formal_scoring_ck\` CHECK (\`formal_scoring_authority\`=0)
);
--> statement-breakpoint
CREATE INDEX \`grading_research_scope_idx\` ON \`grading_standard_research_candidates\` (\`partition_id\`,\`exam_year\`,\`artifact_type\`,\`collection_status\`);
--> statement-breakpoint
CREATE INDEX \`grading_research_review_idx\` ON \`grading_standard_research_candidates\` (\`review_status\`,\`promotion_status\`,\`created_at\`);
--> statement-breakpoint
CREATE UNIQUE INDEX \`grading_research_identity_uq\` ON \`grading_standard_research_candidates\` (\`partition_id\`,\`artifact_type\`,\`id\`);
--> statement-breakpoint
INSERT INTO \`grading_standard_research_candidates\` (
\t\`id\`,\`partition_id\`,\`exam_year\`,\`subject\`,\`artifact_type\`,\`raw_artifact_type\`,
\t\`source_url\`,\`source_title\`,\`publisher\`,\`published_at\`,\`observed_at\`,
\t\`evidence_summary\`,\`evidence_scope\`,\`supported_claims_json\`,\`unsupported_claims_json\`,
\t\`proposed_provenance\`,\`research_status\`,\`collection_status\`,\`rights_review_boundary\`,
\t\`selection_reason\`,\`review_status\`,\`promotion_status\`,\`product_eligible\`,
\t\`formal_scoring_authority\`,\`input_path\`
) VALUES
${values};
`;
}

function renderMarkdown(inventory) {
  const rows = inventory.records.map((record) =>
    `| ${record.regionCode} ${record.regionName} | ${record.artifactType} | ${record.collectionStatus} | ${record.researchStatus} | ${record.sourceUrl ? `[来源](${record.sourceUrl})` : "未找到"} |`,
  ).join("\n");
  const exactNames = inventory.records
    .filter((record) =>
      record.artifactType === "math_paper_assignment" &&
      inventory.summary.exact2026MathAssignmentRegions.includes(record.regionCode),
    )
    .map((record) => `${record.regionCode} ${record.regionName}`);
  return `# 2026 全国高考数学官方评卷资料研究库存

观察日期：${inventory.observedAt}

结论：31/31 个省级地区已完成本轮官方域名检索，共 ${inventory.summary.recordCount} 条槽位记录、${inventory.summary.uniqueOfficialOrGovernmentUrls} 个不重复链接。公开可用的数学逐题评分细则仍为 0/31；所有记录均为 pending_review，productEligible=false，formalScoringAuthority=false。

精确命题/卷型证据仍为 ${inventory.summary.exact2026MathAssignmentRegionCount}/31：${exactNames.join("、")}。本轮新增精确地区为 ${inventory.summary.newExact2026MathAssignmentRegionsThisPass.length}；其余 ${inventory.summary.unresolvedExact2026MathAssignmentRegions.length} 个地区仍缺少“2026 + 数学 + 地区 + 精确卷型/命题归属”同时成立的一手公开文本。这不代表精确地区的评分细则已公开。

教育部2026公开材料可直接证明数学全国一卷、全国二卷均存在，也可证明29省新高考以及西藏、新疆旧模式边界；但这些中央材料没有公布数学I/II卷的逐省分配表。湖南省政府页面只明确了语文全国I卷，不能跨科目推断数学。详细审计见 [2026数学卷型官方一手证据审计](./2026-math-paper-official-primary-audit.md)。

| 地区 | 资料类型 | 收集状态 | 原研究状态 | 链接 |
|---|---|---|---|---|
${rows}

本表只保存官方链接元数据和短释义。缺失、保密、跨地区转载线索和待审核候选均不会自动进入正式评分档案；只有单独完成人工来源、权利、证据范围和学术审核后，才可从研究库存提升到 grading_standard_sources。
`;
}

function renderAssignmentAuditMarkdown(audit) {
  const exactNames = audit.perRegion
    .filter((record) => record.exact2026MathAssignment)
    .map((record) => `${record.regionCode} ${record.regionName}`);
  const unresolvedNames = audit.perRegion
    .filter((record) => !record.exact2026MathAssignment)
    .map((record) => `${record.regionCode} ${record.regionName}`);
  const nationalRows = audit.nationalOfficialSources.map((source) =>
    `| ${source.publishedAt} | [${markdownCell(source.sourceTitle)}](${source.sourceUrl}) | ${markdownCell(source.evidenceExcerpt)} | ${markdownCell(source.doesNotSupportClaims.join("；"))} | ${source.status} |`,
  ).join("\n");
  const crossSubjectRows = audit.officialCrossSubjectClues.map((source) =>
    `| ${source.regionCode} ${source.regionName} | ${source.subjectScope} | [${markdownCell(source.sourceTitle)}](${source.sourceUrl}) | ${markdownCell(source.evidenceExcerpt)} | 否 | ${source.status} |`,
  ).join("\n");
  const regionRows = audit.perRegion.map((record) =>
    `| ${record.regionCode} ${record.regionName} | ${record.exact2026MathAssignment ? "是" : "否"} | ${record.auditStatus} | ${record.sourceUrl ? `[${markdownCell(record.sourceTitle)}](${record.sourceUrl})` : "未找到一手公开页"} | ${record.publishedAt ?? "未标明"} | ${markdownCell(record.evidenceExcerpt)} |`,
  ).join("\n");
  return `# 2026 高考数学卷型官方一手证据审计

观察日期：${audit.observedAt}

结论：按“官方网页正文必须直接说明2026数学卷型或直接把数学纳入当年自主命题范围”的门槛，当前精确地区为 ${audit.summary.exactRegionCount}/31：${exactNames.join("、")}。本轮新增 0 个，仍缺 ${audit.summary.unresolvedRegionCount} 个。全部证据保持 pending_review，不能直接成为产品配置或正式评分依据。

## 中央权威证据能证明什么

| 发布日期 | 官方来源 | 原文短证据 | 不能证明 | 状态 |
|---|---|---|---|---|
${nationalRows}

这些材料能证明2026数学全国一卷和全国二卷确实存在，但没有给出逐省数学卷型分配表。题目采用某地地标作背景，也不能反向证明该地区使用该卷。

## 已排除的跨科目推断

| 地区 | 页面实际科目 | 官方来源 | 原文短证据 | 可精确到数学 | 状态 |
|---|---|---|---|---|---|
${crossSubjectRows}

同一地区的语文、数学经常同属统一高考科目，但本审计不把语文卷型自动迁移为数学卷型。

## 31 个地区逐项结果

| 地区 | 2026数学精确归属 | 审计状态 | 当前一手来源 | 发布日期 | 证据边界 |
|---|---|---|---|---|---|
${regionRows}

## 仍缺失地区

${unresolvedNames.join("、")}。

要解除门禁，以上每个地区仍需补到一手公开文本：页面正文、正式附件或官方公开试卷必须同时能够核验年份为2026、科目为数学、地区适用关系以及精确卷型/自主命题归属。商业网站的省份对照表、搜索摘要、历史沿用和跨科目线索均不计入。
`;
}

function markdownCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function validateOfficialContext(context) {
  if (!context || context.schemaVersion !== "gaokao-2026-math-paper-official-evidence-v1") {
    throw new Error("invalid official mathematics paper context schema");
  }
  if (!Array.isArray(context.nationalOfficialSources) || context.nationalOfficialSources.length === 0) {
    throw new Error("official context has no national official sources");
  }
  if (!Array.isArray(context.officialCrossSubjectClues)) {
    throw new Error("official context has no cross-subject clue array");
  }
  if (!Array.isArray(context.researchPass?.newExactRegionCodes)) {
    throw new Error("official context has no new exact region list");
  }
  for (const source of [
    ...context.nationalOfficialSources,
    ...context.officialCrossSubjectClues,
  ]) {
    for (const key of [
      "sourceUrl",
      "sourceTitle",
      "publisher",
      "publishedAt",
      "evidenceExcerpt",
      "status",
    ]) {
      if (typeof source[key] !== "string" || !source[key].trim()) {
        throw new Error(`official context source ${source.id ?? "unknown"} missing ${key}`);
      }
    }
    if (source.mathAssignmentExactForRegion !== false) {
      throw new Error(`context-only source must not be marked exact: ${source.id ?? "unknown"}`);
    }
    if (!source.status.endsWith("pending_review")) {
      throw new Error(`context-only source must remain pending_review: ${source.id ?? "unknown"}`);
    }
  }
}

function readPartitions() {
  const sql = readFileSync(resolve(root, "apps/web/drizzle/0017_nifty_bucky.sql"), "utf8");
  const map = new Map();
  for (const match of sql.matchAll(/\('([^']+)'\s*,\s*'province'\s*,\s*'(CN-\d{2})'\s*,\s*'([^']+)'/gu)) {
    map.set(match[2], { id: match[1], regionCode: match[2], name: match[3] });
  }
  if (map.size !== 31) throw new Error(`expected 31 partitions, found ${map.size}`);
  return map;
}

function normalizeRegionName(value) {
  return value.replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)基础资料库$/u, "")
    .replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)$/u, "")
    .trim();
}

function cleanNullable(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return !text || text === "—" ? null : text;
}

function stringArray(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string");
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function countBy(values, key) {
  const counts = {};
  for (const value of values) {
    const item = key(value);
    counts[item] = (counts[item] ?? 0) + 1;
  }
  return counts;
}

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function readJson(path) {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

function write(path, content) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}
