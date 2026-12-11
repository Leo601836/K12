import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestDirectory = path.join(workspaceRoot, "data", "foundation", "manifests");
const paperAssignmentsPath = path.join(workspaceRoot, "data", "foundation", "mappings", "gaokao-paper-assignments.jsonl");
const competitionExpectationsPath = path.join(workspaceRoot, "data", "foundation", "expectations", "competition.jsonl");
const reportPath = path.join(workspaceRoot, "reports", "foundation", "acquisition-audit.json");
const archiveStartYear = 2012;
const archiveCurrentYear = new Date().getFullYear();

const requiredFields = [
  "id",
  "track",
  "program",
  "year",
  "region_code",
  "subject",
  "stage",
  "artifact_type",
  "title",
  "publisher",
  "official_url",
  "access_status",
  "rights_status",
  "collection_status",
];
const tracks = new Set(["gaokao", "qiangji", "competition"]);
const collectionStatuses = new Set([
  "downloaded",
  "verified_link",
  "unavailable",
  "download_failed",
  "not_applicable",
]);
const accessStatuses = new Set([
  "public_download",
  "public_page_only",
  "paid",
  "login_required",
  "explicitly_not_public",
  "not_yet_published",
  "not_found_on_official_site",
]);
const rightsStatuses = new Set([
  "link_only",
  "cc_by_nc",
  "public_domain",
  "permission_required",
  "unknown",
]);

const competitionProgramSpecifications = Object.freeze({
  cmo: Object.freeze({ program: "全国中学生数学奥林匹克竞赛", subject: "mathematics" }),
  cpho: Object.freeze({ program: "全国中学生物理竞赛", subject: "physics" }),
  ccho: Object.freeze({ program: "中国化学奥林匹克", subject: "chemistry" }),
  cbo: Object.freeze({ program: "全国中学生生物学竞赛", subject: "biology" }),
  noi: Object.freeze({ program: "全国青少年信息学奥林匹克竞赛", subject: "informatics" }),
});
const competitionProgramCodeBySubject = Object.freeze({
  math: "cmo",
  mathematics: "cmo",
  physics: "cpho",
  chemistry: "ccho",
  biology: "cbo",
  informatics: "noi",
});
const competitionExpectationYears = Object.freeze(
  Array.from({ length: 15 }, (_, index) => 2012 + index),
);
const competitionSemanticTypes = Object.freeze([
  "rules",
  "syllabus",
  "paper",
  "answer",
  "scoring_standard",
]);
const competitionArtifactAliases = Object.freeze({
  rules: Object.freeze([
    "rules",
    "competition_rules",
    "work_regulations",
    "competition_charter",
    "implementation_rules",
  ]),
  syllabus: Object.freeze(["syllabus", "syllabus_and_competition_structure"]),
  paper: Object.freeze([
    "question_paper",
    "question_answer_scoring_status",
    "question_and_test_data_status",
  ]),
  answer: Object.freeze(["answer_key", "question_answer_scoring_status"]),
  scoring_standard: Object.freeze(["scoring_guide", "question_answer_scoring_status"]),
});
const noi2026PaperStages = Object.freeze(["winter_camp", "NOI", "NOIP"]);
const competitionOfficialPageGroupCounts = Object.freeze({
  "comp-chem-2022-prelim1-paper": 4,
  "comp-chem-2022-prelim1-answer": 12,
  "comp-chem-2022-prelim2-paper": 4,
  "comp-chem-2022-prelim2-answer": 9,
  "comp-chem-2023-prelim-paper": 6,
  "comp-chem-2023-prelim-answer": 12,
  "comp-chem-2024-prelim-paper": 8,
  "comp-chem-2024-prelim-answer": 15,
  "comp-chem-2025-prelim-paper": 9,
  "comp-chem-2025-prelim-answer": 19,
});
const qiangjiPreProgramYears = Object.freeze(Array.from({ length: 8 }, (_, index) => 2012 + index));
const qiangjiBaselineArtifactTypes = Object.freeze([
  "admission_brochure",
  "exam_subjects_and_format",
  "exam_arrangement",
  "score_formula",
  "province_admission_standard",
  "supplementary_training_plan",
  "test_paper",
  "answer_key",
  "detailed_scoring_rubric",
]);

const errors = [];
const warnings = [];
const records = [];
const ids = new Map();
const referencedExtractedFiles = new Set();
const paperAssignments = [];

for (const file of existsSync(manifestDirectory)
  ? readdirSync(manifestDirectory).filter((name) => name.endsWith(".jsonl")).sort()
  : []) {
  const absolutePath = path.join(manifestDirectory, file);
  const lines = readFileSync(absolutePath, "utf8").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const source = lines[index].trim();
    if (!source) continue;
    const location = `${file}:${index + 1}`;
    let record;
    try {
      record = JSON.parse(source);
    } catch (error) {
      errors.push(`${location} JSON 无效：${error.message}`);
      continue;
    }
    record.__location = location;
    records.push(record);
    if (file.includes("secondary") && record.provenance_level !== "secondary_verified") {
      errors.push(`${location} 二级来源清单必须显式标记 provenance_level=secondary_verified`);
    }
    if (isLikelyMojibake(record)) {
      errors.push(`${location} 疑似 UTF-8/GBK 乱码，请恢复真实中文`);
    }
    for (const field of requiredFields) {
      if (record[field] === undefined || record[field] === null || record[field] === "") {
        errors.push(`${location} 缺少字段 ${field}`);
      }
    }
    if (ids.has(record.id)) {
      errors.push(`${location} ID 重复，首次出现于 ${ids.get(record.id)}：${record.id}`);
    } else if (record.id) {
      ids.set(record.id, location);
    }
    if (!tracks.has(record.track)) errors.push(`${location} track 无效：${record.track}`);
    if (!Number.isInteger(record.year) || record.year < archiveStartYear || record.year > archiveCurrentYear) {
      errors.push(`${location} year 无效：${record.year}`);
    }
    if (!/^CN(?:-\d{2})?$/.test(record.region_code ?? "")) {
      errors.push(`${location} region_code 无效：${record.region_code}`);
    }
    if (!collectionStatuses.has(record.collection_status)) {
      errors.push(`${location} collection_status 无效：${record.collection_status}`);
    }
    if (!accessStatuses.has(record.access_status)) {
      errors.push(`${location} access_status 无效：${record.access_status}`);
    }
    if (!rightsStatuses.has(record.rights_status)) {
      errors.push(`${location} rights_status 无效：${record.rights_status}`);
    }
    for (const field of ["official_url", "download_url"]) {
      if (!record[field]) continue;
      try {
        const url = new URL(record[field]);
        if (url.protocol !== "https:") warnings.push(`${location} ${field} 不是 HTTPS：${record[field]}`);
      } catch {
        errors.push(`${location} ${field} 无效：${record[field]}`);
      }
    }
    if (record.retrieved_at) validateAuditTimestamp(record.retrieved_at, location, "retrieved_at");
    if (["unavailable", "download_failed"].includes(record.collection_status) && !record.missing_reason) {
      errors.push(`${location} ${record.collection_status} 必须填写 missing_reason`);
    }
    if (record.collection_status === "downloaded") validateDownloadedRecord(record, location);
  }
}

const competitionExpectationAudit = auditCompetitionExpectations();
const competitionPageGroupAudit = auditCompetitionPageGroups();
const qiangjiPreProgramAudit = auditQiangjiPreProgramCoverage();

if (existsSync(paperAssignmentsPath)) {
  const mappingIds = new Map();
  const mappingKeys = new Map();
  const allowedVerificationStatuses = new Set(["verified", "unknown_source_conflict", "historical_source_gap"]);
  const lines = readFileSync(paperAssignmentsPath, "utf8").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const source = lines[index].trim();
    if (!source) continue;
    const location = `gaokao-paper-assignments.jsonl:${index + 1}`;
    let record;
    try {
      record = JSON.parse(source);
    } catch (error) {
      errors.push(`${location} JSON 无效：${error.message}`);
      continue;
    }
    paperAssignments.push(record);
    for (const field of ["id", "year", "region_code", "region_name", "subject_scope", "paper_family", "paper_family_label", "source_url", "source_title", "provenance_level", "verification_status", "snapshot_at"]) {
      if (record[field] === undefined || record[field] === null || record[field] === "") errors.push(`${location} 缺少字段 ${field}`);
    }
    if (isLikelyMojibake(record)) errors.push(`${location} 疑似 UTF-8/GBK 乱码`);
    if (mappingIds.has(record.id)) errors.push(`${location} ID 重复，首次出现于 ${mappingIds.get(record.id)}：${record.id}`);
    else mappingIds.set(record.id, location);
    const composite = `${record.year}|${record.region_code}|${record.subject_scope}`;
    if (mappingKeys.has(composite)) errors.push(`${location} 年份/地区/科目范围重复，首次出现于 ${mappingKeys.get(composite)}：${composite}`);
    else mappingKeys.set(composite, location);
    if (!Number.isInteger(record.year) || record.year < archiveStartYear || record.year > archiveCurrentYear) errors.push(`${location} year 无效：${record.year}`);
    if (!/^CN-\d{2}$/.test(record.region_code ?? "")) errors.push(`${location} region_code 无效：${record.region_code}`);
    if (!allowedVerificationStatuses.has(record.verification_status)) errors.push(`${location} verification_status 无效：${record.verification_status}`);
    if (record.verification_status !== "verified" && !record.missing_reason) errors.push(`${location} 非 verified 记录必须填写 missing_reason`);
    validateAuditTimestamp(record.snapshot_at, location, "snapshot_at");
    if (!Array.isArray(record.cross_check_urls) || record.cross_check_urls.length === 0) errors.push(`${location} cross_check_urls 必须是非空数组`);
    for (const urlValue of [record.source_url, ...(record.cross_check_urls ?? [])]) {
      try {
        const url = new URL(urlValue);
        if (url.protocol !== "https:") warnings.push(`${location} URL 不是 HTTPS：${urlValue}`);
      } catch {
        errors.push(`${location} URL 无效：${urlValue}`);
      }
    }
  }
  for (let year = archiveStartYear; year <= archiveCurrentYear; year += 1) {
    const regions = new Set(paperAssignments.filter((record) => record.year === year).map((record) => record.region_code));
    if (regions.size !== 31) errors.push(`gaokao-paper-assignments ${year} 仅覆盖 ${regions.size}/31 个省级地区`);
  }
  const historicalGapRows = paperAssignments.filter((record) => record.verification_status === "historical_source_gap");
  if (historicalGapRows.length !== 5 * 31) {
    errors.push(`gaokao-paper-assignments 2012—2016 historical_source_gap 应为155条，实际${historicalGapRows.length}条`);
  }
  for (const record of historicalGapRows) {
    if (record.year < 2012 || record.year > 2016 || record.paper_family !== "unknown" || !record.missing_reason) {
      errors.push(`gaokao-paper-assignments 历史缺口必须为2012—2016、paper_family=unknown并填写missing_reason：${record.id}`);
    }
  }
} else {
  errors.push("缺少高考分省用卷映射：data/foundation/mappings/gaokao-paper-assignments.jsonl");
}

function validateAuditTimestamp(value, location, field) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    errors.push(`${location} ${field} 不是有效时间：${value}`);
    return;
  }
  if (timestamp > Date.now() + 5 * 60 * 1000) {
    errors.push(`${location} ${field} 晚于当前审计时间：${value}`);
  }
}

function auditQiangjiPreProgramCoverage() {
  const rows = records.filter((record) => record.track === "qiangji" && qiangjiPreProgramYears.includes(record.year));
  const institutions = new Set(rows.map((record) => record.institution_code).filter(Boolean));
  const expectedRows = 39 * qiangjiPreProgramYears.length * qiangjiBaselineArtifactTypes.length;
  if (rows.length !== expectedRows) {
    errors.push(`强基2012—2019前制度期应有39校×8年×9类=${expectedRows}条not_applicable记录，实际${rows.length}条`);
  }
  if (institutions.size !== 39) {
    errors.push(`强基2012—2019前制度期仅覆盖${institutions.size}/39所高校`);
  }
  const keys = new Set();
  for (const record of rows) {
    const key = `${record.institution_code}|${record.year}|${record.artifact_type}`;
    keys.add(key);
    if (!qiangjiBaselineArtifactTypes.includes(record.artifact_type)) {
      errors.push(`${record.__location} 强基前制度期出现非基线材料类型：${record.artifact_type}`);
    }
    if (record.collection_status !== "not_applicable") {
      errors.push(`${record.__location} 强基前制度期必须标为not_applicable`);
    }
    if (record.reason_code !== "program_not_established_before_2020") {
      errors.push(`${record.__location} 强基前制度期reason_code必须为program_not_established_before_2020`);
    }
    if (!record.missing_reason || !record.missing_reason.includes("2020")) {
      errors.push(`${record.__location} 强基前制度期必须说明制度自2020年启动`);
    }
    if (record.local_path || record.download_url) {
      errors.push(`${record.__location} 强基前制度期不得关联下载实体`);
    }
  }
  if (keys.size !== expectedRows) {
    errors.push(`强基2012—2019前制度期高校/年份/材料类型唯一组合应为${expectedRows}，实际${keys.size}`);
  }
  return {
    years: [2012, 2019],
    institutions: institutions.size,
    artifact_types: qiangjiBaselineArtifactTypes.length,
    records: rows.length,
    expected_records: expectedRows,
  };
}

const referencedFiles = new Set(
  records
    .filter((record) => record.collection_status === "downloaded" && record.local_path)
    .map((record) => path.resolve(workspaceRoot, record.local_path).toLowerCase()),
);
const rawRoot = path.join(workspaceRoot, "data", "foundation", "raw");
for (const filePath of listFiles(rawRoot)) {
  if (path.basename(filePath) === ".gitkeep") continue;
  if (!referencedFiles.has(path.resolve(filePath).toLowerCase())) {
    errors.push(`未被 downloaded 清单引用的实体文件：${path.relative(workspaceRoot, filePath)}`);
  }
}
const extractedRoot = path.join(workspaceRoot, "data", "foundation", "extracted");
for (const filePath of listFiles(extractedRoot)) {
  if (path.basename(filePath) === ".gitkeep") continue;
  if (!referencedExtractedFiles.has(path.resolve(filePath).toLowerCase())) {
    errors.push(`未被提取字段引用的内容文件：${path.relative(workspaceRoot, filePath)}`);
  }
}

function auditCompetitionPageGroups() {
  const pageRecords = records.filter(
    (record) => record.track === "competition" && record.artifact_type === "source_page_image",
  );
  const parentById = new Map(records.map((record) => [record.id, record]));
  const groups = new Map();
  const pagePaths = new Map();
  const summary = {
    material_groups: 0,
    page_assets: pageRecords.length,
    complete_groups: 0,
    invalid_groups: 0,
  };

  for (const page of pageRecords) {
    const location = page.__location ?? page.id;
    if (typeof page.parent_record_id !== "string" || page.parent_record_id.length === 0) {
      errors.push(`${location} source_page_image must have a non-empty parent_record_id`);
      continue;
    }
    const pages = groups.get(page.parent_record_id) ?? [];
    pages.push(page);
    groups.set(page.parent_record_id, pages);

    if (typeof page.asset_group_id !== "string" || page.asset_group_id.length === 0) {
      errors.push(`${location} source_page_image must have a non-empty asset_group_id`);
    }
    if (!Number.isInteger(page.asset_index) || page.asset_index < 1) {
      errors.push(`${location} source_page_image asset_index must be a positive integer`);
    }
    if (!Number.isInteger(page.asset_count) || page.asset_count < 1) {
      errors.push(`${location} source_page_image asset_count must be a positive integer`);
    }
    if (page.collection_status !== "downloaded") {
      errors.push(`${location} source_page_image must be downloaded`);
    }
    if (!Array.isArray(page.semantic_roles) || page.semantic_roles.length !== 1) {
      errors.push(`${location} source_page_image must declare exactly one semantic_roles parent type`);
    }
    if (page.local_path) {
      const absolutePath = path.resolve(workspaceRoot, page.local_path).toLowerCase();
      if (pagePaths.has(absolutePath)) {
        errors.push(`${location} source_page_image local_path duplicates ${pagePaths.get(absolutePath)}: ${page.local_path}`);
      } else {
        pagePaths.set(absolutePath, location);
      }
    }
  }

  summary.material_groups = groups.size;
  for (const [parentId, expectedCount] of Object.entries(competitionOfficialPageGroupCounts)) {
    const pages = groups.get(parentId);
    if (!pages) {
      errors.push(`[competition page group] missing required official page group: ${parentId}`);
    } else if (pages.length !== expectedCount) {
      errors.push(`[competition page group] ${parentId} expected ${expectedCount} pages, found ${pages.length}`);
    }
  }
  for (const parentId of groups.keys()) {
    if (!Object.prototype.hasOwnProperty.call(competitionOfficialPageGroupCounts, parentId)) {
      errors.push(`[competition page group] unexpected page group requires an explicit audited count: ${parentId}`);
    }
  }
  for (const [parentId, pages] of groups) {
    const groupErrorsBefore = errors.length;
    const parent = parentById.get(parentId);
    if (!parent) {
      errors.push(`[competition page group] missing parent record: ${parentId}`);
      summary.invalid_groups += 1;
      continue;
    }
    const expectedGroupId = `${parentId}-official-page-images`;
    if (parent.track !== "competition" || parent.subject !== "chemistry") {
      errors.push(`[competition page group] ${parentId} parent must be a chemistry competition record`);
    }
    if (parent.collection_status !== "verified_link") {
      errors.push(`[competition page group] ${parentId} parent must remain verified_link; child assets carry downloaded status`);
    }
    if (parent.local_path || parent.download_url || parent.mime_type || parent.byte_size || parent.sha256) {
      errors.push(`[competition page group] ${parentId} parent must not claim a standalone downloaded file`);
    }
    if (parent.asset_group_id !== expectedGroupId) {
      errors.push(`[competition page group] ${parentId} parent asset_group_id must be ${expectedGroupId}`);
    }
    if (parent.group_collection_status !== "downloaded_as_page_assets") {
      errors.push(`[competition page group] ${parentId} parent group_collection_status must be downloaded_as_page_assets`);
    }
    if (parent.source_asset_kind !== "official_page_image_group") {
      errors.push(`[competition page group] ${parentId} parent source_asset_kind must be official_page_image_group`);
    }
    if (parent.asset_count !== pages.length) {
      errors.push(`[competition page group] ${parentId} parent asset_count=${parent.asset_count}, actual=${pages.length}`);
    }

    const indexes = new Set();
    for (const page of pages) {
      const location = page.__location ?? page.id;
      if (page.asset_group_id !== expectedGroupId) {
        errors.push(`${location} asset_group_id must be ${expectedGroupId}`);
      }
      if (page.asset_count !== pages.length) {
        errors.push(`${location} asset_count=${page.asset_count}, actual group size=${pages.length}`);
      }
      if (indexes.has(page.asset_index)) {
        errors.push(`${location} duplicate asset_index=${page.asset_index} in ${parentId}`);
      }
      indexes.add(page.asset_index);
      if (!page.semantic_roles?.includes(parent.artifact_type)) {
        errors.push(`${location} semantic_roles must contain parent artifact_type=${parent.artifact_type}`);
      }
    }
    for (let index = 1; index <= pages.length; index += 1) {
      if (!indexes.has(index)) errors.push(`[competition page group] ${parentId} missing asset_index=${index}`);
    }

    if (errors.length === groupErrorsBefore) summary.complete_groups += 1;
    else summary.invalid_groups += 1;
  }

  return summary;
}

function auditCompetitionExpectations() {
  const relativePath = path.relative(workspaceRoot, competitionExpectationsPath).replaceAll(path.sep, "/");
  const expectedIdentities = expectedCompetitionExpectationIdentities();
  const summary = {
    file: relativePath,
    required_slots: expectedIdentities.size,
    slots: 0,
    matched: 0,
    unresolved: 0,
    specification_errors: 0,
    matched_manifest_records: 0,
    by_semantic_type: Object.fromEntries(
      competitionSemanticTypes.map((semanticType) => [semanticType, { slots: 0, matched: 0, unresolved: 0 }]),
    ),
    by_program: Object.fromEntries(
      Object.keys(competitionProgramSpecifications).map((programCode) => [programCode, { slots: 0, matched: 0, unresolved: 0 }]),
    ),
    noi_2026_paper_stages: Object.fromEntries(noi2026PaperStages.map((stage) => [stage, "unresolved"])),
    unresolved_slot_ids: [],
  };
  const specificationErrors = [];

  if (!existsSync(competitionExpectationsPath)) {
    specificationErrors.push(`Missing independent competition expectation matrix: ${relativePath}`);
    errors.push(...specificationErrors);
    summary.specification_errors = specificationErrors.length;
    summary.unresolved = expectedIdentities.size;
    summary.unresolved_slot_ids = [...expectedIdentities];
    return summary;
  }

  const slots = [];
  const idLocations = new Map();
  const identityLocations = new Map();
  const lines = readFileSync(competitionExpectationsPath, "utf8").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const source = lines[index].trim();
    if (!source) continue;
    const location = `${path.basename(competitionExpectationsPath)}:${index + 1}`;
    let slot;
    try {
      slot = JSON.parse(source);
    } catch (error) {
      specificationErrors.push(`${location} invalid JSON: ${error.message}`);
      continue;
    }
    slot.__location = location;
    slots.push(slot);

    for (const field of [
      "id",
      "track",
      "program_code",
      "program",
      "subject",
      "year",
      "semantic_type",
      "stage_match",
      "stage",
      "allowed_collection_statuses",
      "specification_basis",
    ]) {
      if (!Object.prototype.hasOwnProperty.call(slot, field)) {
        specificationErrors.push(`${location} missing field ${field}`);
      }
    }

    if (!slot.id || typeof slot.id !== "string") {
      specificationErrors.push(`${location} id must be a non-empty string`);
    } else if (idLocations.has(slot.id)) {
      specificationErrors.push(`${location} duplicate id; first seen at ${idLocations.get(slot.id)}: ${slot.id}`);
    } else {
      idLocations.set(slot.id, location);
    }

    if (slot.track !== "competition") specificationErrors.push(`${location} track must be competition`);
    const programSpecification = competitionProgramSpecifications[slot.program_code];
    if (!programSpecification) {
      specificationErrors.push(`${location} unknown program_code: ${slot.program_code}`);
    } else {
      if (slot.program !== programSpecification.program) {
        specificationErrors.push(`${location} program does not match ${slot.program_code}`);
      }
      if (slot.subject !== programSpecification.subject) {
        specificationErrors.push(`${location} subject does not match ${slot.program_code}`);
      }
    }
    if (!competitionExpectationYears.includes(slot.year)) {
      specificationErrors.push(`${location} year must be one of ${competitionExpectationYears.join(", ")}`);
    }
    if (!competitionSemanticTypes.includes(slot.semantic_type)) {
      specificationErrors.push(`${location} unknown semantic_type: ${slot.semantic_type}`);
    }
    if (!new Set(["any", "exact"]).has(slot.stage_match)) {
      specificationErrors.push(`${location} stage_match must be any or exact`);
    } else if (slot.stage_match === "any" && slot.stage !== null) {
      specificationErrors.push(`${location} stage must be null when stage_match=any`);
    } else if (slot.stage_match === "exact" && (typeof slot.stage !== "string" || slot.stage.length === 0)) {
      specificationErrors.push(`${location} stage must be a non-empty string when stage_match=exact`);
    }

    if (!Array.isArray(slot.allowed_collection_statuses) || slot.allowed_collection_statuses.length === 0) {
      specificationErrors.push(`${location} allowed_collection_statuses must be a non-empty array`);
    } else {
      for (const status of slot.allowed_collection_statuses) {
        if (!collectionStatuses.has(status)) {
          specificationErrors.push(`${location} invalid allowed collection status: ${status}`);
        }
      }
      if (new Set(slot.allowed_collection_statuses).size !== slot.allowed_collection_statuses.length) {
        specificationErrors.push(`${location} allowed_collection_statuses contains duplicates`);
      }
    }
    if (slot.specification_basis !== "manual_foundation_scope_v1") {
      specificationErrors.push(`${location} specification_basis must be manual_foundation_scope_v1`);
    }

    const identity = competitionExpectationIdentity(slot);
    if (identityLocations.has(identity)) {
      specificationErrors.push(`${location} duplicate semantic slot; first seen at ${identityLocations.get(identity)}: ${identity}`);
    } else {
      identityLocations.set(identity, location);
    }

    if (programSpecification && competitionExpectationYears.includes(slot.year) && competitionSemanticTypes.includes(slot.semantic_type)) {
      const expectedId = competitionExpectationId(slot.program_code, slot.year, slot.semantic_type, slot.stage);
      if (slot.id !== expectedId) specificationErrors.push(`${location} id must be ${expectedId}`);

      const requiredStatuses = expectedCompetitionStatuses(slot.program_code, slot.year, slot.semantic_type, slot.stage);
      if (!sameStringSet(slot.allowed_collection_statuses, requiredStatuses)) {
        specificationErrors.push(
          `${location} allowed_collection_statuses must be ${JSON.stringify(requiredStatuses)}, got ${JSON.stringify(slot.allowed_collection_statuses)}`,
        );
      }

      const requiresStageScope = slot.program_code === "noi"
        && slot.year === 2026
        && slot.semantic_type === "paper"
        && noi2026PaperStages.includes(slot.stage);
      if (requiresStageScope && slot.required_coverage_scope !== "stage_specific_only") {
        specificationErrors.push(`${location} required_coverage_scope must be stage_specific_only`);
      } else if (!requiresStageScope && slot.required_coverage_scope !== undefined) {
        specificationErrors.push(`${location} unexpected required_coverage_scope`);
      }

      const requiresPublicationStatus = slot.program_code === "noi"
        && slot.year === 2026
        && slot.semantic_type === "paper"
        && ["NOI", "NOIP"].includes(slot.stage);
      if (requiresPublicationStatus) {
        if (!sameStringSet(slot.required_access_statuses_when_unavailable, ["not_yet_published"])) {
          specificationErrors.push(`${location} unavailable records must require access_status=not_yet_published`);
        }
      } else if (slot.required_access_statuses_when_unavailable !== undefined) {
        specificationErrors.push(`${location} unexpected required_access_statuses_when_unavailable`);
      }
    }
  }

  summary.slots = slots.length;
  const slotByIdentity = new Map(slots.map((slot) => [competitionExpectationIdentity(slot), slot]));
  for (const identity of expectedIdentities) {
    if (!slotByIdentity.has(identity)) specificationErrors.push(`Competition expectation matrix missing required slot: ${identity}`);
  }
  for (const identity of slotByIdentity.keys()) {
    if (!expectedIdentities.has(identity)) specificationErrors.push(`Competition expectation matrix has unexpected slot: ${identity}`);
  }
  if (slots.length !== expectedIdentities.size) {
    specificationErrors.push(`Competition expectation matrix must contain exactly ${expectedIdentities.size} slots, got ${slots.length}`);
  }

  errors.push(...specificationErrors);
  summary.specification_errors = specificationErrors.length;

  const competitionRecords = records.filter((record) => record.track === "competition");
  const matchedManifestIds = new Set();
  for (const identity of expectedIdentities) {
    const [programCode, yearText, semanticType, stageMatch, stageText] = identity.split("|");
    const year = Number(yearText);
    const stage = stageText || null;
    const semanticSummary = summary.by_semantic_type[semanticType];
    const programSummary = summary.by_program[programCode];
    semanticSummary.slots += 1;
    programSummary.slots += 1;

    const slot = slotByIdentity.get(identity);
    if (!slot) {
      summary.unresolved += 1;
      semanticSummary.unresolved += 1;
      programSummary.unresolved += 1;
      summary.unresolved_slot_ids.push(identity);
      continue;
    }

    const aliases = competitionArtifactAliases[semanticType] ?? [];
    const candidates = competitionRecords.filter((record) => {
      const recordProgramCode = competitionProgramCodeBySubject[String(record.subject ?? "").toLowerCase()];
      if (recordProgramCode !== programCode || record.year !== year) return false;
      if (!aliases.includes(record.artifact_type)) return false;
      return stageMatch !== "exact" || record.stage === stage;
    });
    const satisfyingCandidates = candidates.filter((record) => competitionRecordSatisfiesSlot(record, slot));

    if (satisfyingCandidates.length === 0) {
      summary.unresolved += 1;
      semanticSummary.unresolved += 1;
      programSummary.unresolved += 1;
      summary.unresolved_slot_ids.push(slot.id);
      if (candidates.length === 0) {
        errors.push(`[competition expectation] ${slot.id}: no manifest record matches the required semantic slot`);
      } else {
        const evidence = candidates
          .map((record) => `${record.id}@${record.__location}[${record.collection_status}/${record.access_status}/${record.coverage_scope ?? "no_scope"}]`)
          .join(", ");
        errors.push(`[competition expectation] ${slot.id}: manifest candidates do not satisfy the slot policy: ${evidence}`);
      }
      continue;
    }

    summary.matched += 1;
    semanticSummary.matched += 1;
    programSummary.matched += 1;
    for (const record of satisfyingCandidates) matchedManifestIds.add(record.id);
    if (programCode === "noi" && year === 2026 && semanticType === "paper" && stage) {
      summary.noi_2026_paper_stages[stage] = "matched";
    }
  }

  summary.matched_manifest_records = matchedManifestIds.size;
  return summary;
}

function expectedCompetitionExpectationIdentities() {
  const identities = new Set();
  for (const programCode of Object.keys(competitionProgramSpecifications)) {
    for (const year of competitionExpectationYears) {
      for (const semanticType of competitionSemanticTypes) {
        if (programCode === "noi" && year === 2026 && semanticType === "paper") {
          for (const stage of noi2026PaperStages) {
            identities.add(`${programCode}|${year}|${semanticType}|exact|${stage}`);
          }
        } else {
          identities.add(`${programCode}|${year}|${semanticType}|any|`);
        }
      }
    }
  }
  const expectedSize = Object.keys(competitionProgramSpecifications).length
    * competitionExpectationYears.length
    * competitionSemanticTypes.length
    + noi2026PaperStages.length - 1;
  if (identities.size !== expectedSize) {
    throw new Error(`Internal competition expectation specification must contain ${expectedSize} slots, got ${identities.size}`);
  }
  return identities;
}

function competitionExpectationIdentity(slot) {
  return `${slot.program_code}|${slot.year}|${slot.semantic_type}|${slot.stage_match}|${slot.stage ?? ""}`;
}

function competitionExpectationId(programCode, year, semanticType, stage) {
  return `competition-${programCode}-${year}-${semanticType}${stage === null ? "" : `-${String(stage).toLowerCase()}`}`;
}

function expectedCompetitionStatuses(programCode, year, semanticType, stage) {
  if (programCode === "noi" && ["answer", "scoring_standard"].includes(semanticType)) {
    return ["not_applicable"];
  }
  if (programCode === "noi" && year === 2026 && semanticType === "paper" && stage === "winter_camp") {
    return ["downloaded", "verified_link"];
  }
  return ["downloaded", "verified_link", "unavailable"];
}

function sameStringSet(actual, expected) {
  if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) return false;
  const actualSet = new Set(actual);
  return actualSet.size === actual.length && expected.every((value) => actualSet.has(value));
}

function competitionRecordSatisfiesSlot(record, slot) {
  if (!slot.allowed_collection_statuses.includes(record.collection_status)) return false;
  if (slot.required_coverage_scope && record.coverage_scope !== slot.required_coverage_scope) return false;
  if (
    record.collection_status === "unavailable"
    && slot.required_access_statuses_when_unavailable
    && !slot.required_access_statuses_when_unavailable.includes(record.access_status)
  ) {
    return false;
  }
  return true;
}

function validateDownloadedRecord(record, location) {
  for (const field of ["local_path", "mime_type", "byte_size", "sha256", "retrieved_at"]) {
    if (record[field] === undefined || record[field] === null || record[field] === "") {
      errors.push(`${location} downloaded 记录缺少 ${field}`);
    }
  }
  if (record.completeness === "partial" && !/(?:sample|excerpt)/i.test(record.artifact_type ?? "")) {
    errors.push(`${location} partial 实体必须使用 sample 或 excerpt 类型，不能冒充完整资料`);
  }
  if (/(?:sample|excerpt)/i.test(record.artifact_type ?? "") && record.completeness !== "partial") {
    errors.push(`${location} sample/excerpt 实体必须显式标记 completeness=partial`);
  }
  if (!record.local_path) return;
  const absolutePath = path.isAbsolute(record.local_path)
    ? record.local_path
    : path.resolve(workspaceRoot, record.local_path);
  if (!existsSync(absolutePath)) {
    errors.push(`${location} 文件不存在：${record.local_path}`);
    return;
  }
  const size = statSync(absolutePath).size;
  if (size <= 0) {
    errors.push(`${location} 文件为零字节：${record.local_path}`);
    return;
  }
  if (record.byte_size !== size) {
    errors.push(`${location} byte_size=${record.byte_size}，实际=${size}`);
  }
  const bytes = readFileSync(absolutePath);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (record.sha256 !== digest) errors.push(`${location} SHA-256 不一致：${record.local_path}`);
  const detected = detectMime(bytes);
  if (detected && record.mime_type !== detected) {
    errors.push(`${location} MIME 声明=${record.mime_type}，文件签名=${detected}`);
  }
  if (!detected) warnings.push(`${location} 无法通过文件签名识别类型：${record.local_path}`);
  validateExtraction(record, location);
}

function validateExtraction(record, location) {
  const status = record.extraction_status ?? "not_attempted";
  if (status === "not_attempted") {
    warnings.push(`${location} 实体文件尚未执行内容提取`);
    return;
  }
  if (status === "failed") {
    errors.push(`${location} 内容提取失败`);
    return;
  }
  if (status === "text_extracted") {
    for (const field of ["extracted_text_path", "extracted_text_sha256", "extracted_text_chars", "page_count"]) {
      if (record[field] === undefined || record[field] === null || record[field] === "") {
        errors.push(`${location} text_extracted 缺少 ${field}`);
      }
    }
    if (!record.extracted_text_path) return;
    const textPath = path.resolve(workspaceRoot, record.extracted_text_path);
    const expectedRoot = path.resolve(workspaceRoot, "data", "foundation", "extracted") + path.sep;
    if (!textPath.startsWith(expectedRoot)) {
      errors.push(`${location} 提取文本路径超出 extracted 目录`);
      return;
    }
    referencedExtractedFiles.add(textPath.toLowerCase());
    if (!existsSync(textPath)) {
      errors.push(`${location} 提取文本不存在：${record.extracted_text_path}`);
      return;
    }
    const textBytes = readFileSync(textPath);
    const digest = createHash("sha256").update(textBytes).digest("hex");
    if (record.extracted_text_sha256 !== digest) errors.push(`${location} 提取文本 SHA-256 不一致`);
    const characters = textBytes.toString("utf8").trimEnd().length;
    if (record.extracted_text_chars !== characters) {
      errors.push(`${location} extracted_text_chars=${record.extracted_text_chars}，实际=${characters}`);
    }
    return;
  }
  if (status === "archive_validated") {
    for (const field of ["archive_entry_count", "archive_index_path"]) {
      if (record[field] === undefined || record[field] === null || record[field] === "") {
        errors.push(`${location} archive_validated 缺少 ${field}`);
      }
    }
    if (!record.archive_index_path) return;
    const indexPath = path.resolve(workspaceRoot, record.archive_index_path);
    const expectedRoot = path.resolve(workspaceRoot, "data", "foundation", "extracted") + path.sep;
    if (!indexPath.startsWith(expectedRoot)) {
      errors.push(`${location} ZIP目录索引路径超出 extracted 目录`);
      return;
    }
    referencedExtractedFiles.add(indexPath.toLowerCase());
    if (!existsSync(indexPath)) {
      errors.push(`${location} ZIP目录索引不存在：${record.archive_index_path}`);
      return;
    }
    try {
      const entries = JSON.parse(readFileSync(indexPath, "utf8"));
      if (!Array.isArray(entries) || entries.length !== record.archive_entry_count) {
        errors.push(`${location} ZIP目录索引数量与 archive_entry_count 不一致`);
      }
    } catch (error) {
      errors.push(`${location} ZIP目录索引无效：${error.message}`);
    }
    return;
  }
  if (status === "ocr_required" || status === "unsupported") {
    warnings.push(`${location} 内容状态=${status}`);
  }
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

function isLikelyMojibake(record) {
  const text = JSON.stringify(record);
  if (text.includes("�")) return true;
  const suspicious = text.match(/[鍖寮璁垝鏍骞绠鐢鏂绔绉閫]/g) ?? [];
  return suspicious.length >= 4;
}

function listFiles(directory) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(child));
    else if (entry.isFile()) files.push(child);
  }
  return files;
}

const counts = {};
for (const record of records) {
  const track = record.track ?? "invalid";
  const status = record.collection_status ?? "invalid";
  counts[track] ??= { total: 0, downloaded: 0, verified_link: 0, unavailable: 0, download_failed: 0, not_applicable: 0 };
  counts[track].total += 1;
  if (status in counts[track]) counts[track][status] += 1;
}

const downloadedRecords = records.filter((record) => record.collection_status === "downloaded");
const uniqueDownloadedContent = new Map();
for (const record of downloadedRecords) {
  if (!record.sha256) continue;
  uniqueDownloadedContent.set(record.sha256, Number(record.byte_size ?? 0));
}

const report = {
  generated_at: new Date().toISOString(),
  archive_window: [archiveStartYear, archiveCurrentYear],
  manifest_files: existsSync(manifestDirectory)
    ? readdirSync(manifestDirectory).filter((name) => name.endsWith(".jsonl")).sort()
    : [],
  records: records.length,
  counts,
  downloaded_records: downloadedRecords.length,
  downloaded_files: referencedFiles.size,
  downloaded_bytes: [...referencedFiles].reduce((total, filePath) => total + (existsSync(filePath) ? statSync(filePath).size : 0), 0),
  unique_downloaded_content: uniqueDownloadedContent.size,
  unique_downloaded_bytes: [...uniqueDownloadedContent.values()].reduce((total, byteSize) => total + byteSize, 0),
  duplicate_content_record_links: Math.max(0, downloadedRecords.length - uniqueDownloadedContent.size),
  competition_expectations: competitionExpectationAudit,
  competition_page_groups: competitionPageGroupAudit,
  qiangji_pre_program: qiangjiPreProgramAudit,
  paper_assignments: {
    records: paperAssignments.length,
    verified: paperAssignments.filter((record) => record.verification_status === "verified").length,
    unresolved: paperAssignments.filter((record) => record.verification_status !== "verified").length,
    years: Object.fromEntries(Array.from(
      { length: archiveCurrentYear - archiveStartYear + 1 },
      (_, index) => archiveStartYear + index,
    ).map((year) => [year, new Set(paperAssignments.filter((record) => record.year === year).map((record) => record.region_code)).size])),
  },
  errors,
  warnings,
};
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) process.exitCode = 1;
