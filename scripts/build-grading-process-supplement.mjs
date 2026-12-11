import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const inputPath =
  "data/foundation/sources/gaokao-2026-grading-process-supplement.pending.json";
const baseInventoryPath =
  "data/foundation/sources/gaokao-2026-grading-research-inventory.json";
const reportPath =
  "reports/official-source-research/grading-process-supplement-2026-08-28.md";
const reviewJsonPath =
  "reports/official-source-research/live-d1-grading-review-minimum-package-2026-08-28.json";
const reviewMarkdownPath =
  "reports/official-source-research/live-d1-grading-review-minimum-package-2026-08-28.md";

const zeroDigest = "0".repeat(64);
const observedAtEpoch = Math.floor(
  Date.parse("2026-08-28T00:00:00+08:00") / 1000,
);
const allowedD1EvidenceScopes = new Set([
  "public_marking_process",
  "historical_public_marking_faq",
]);
const allowedHosts = new Set([
  "gaokao.chsi.com.cn",
  "www.hbea.edu.cn",
  "jyt.hubei.gov.cn",
  "www.news.cn",
  "www.qhnews.com",
]);
const immutableSourceFields = [
  "authority_code",
  "partition_id",
  "exam_year",
  "title",
  "source_url",
  "source_kind",
  "evidence_scope",
  "published_at",
  "observed_at",
  "rights_status",
  "content_capture_status",
  "formal_scoring_authority",
  "notes",
];

const supplement = readJson(inputPath);
const baseInventory = readJson(baseInventoryPath);
const partitions = readPartitions();
validateSupplement(supplement, baseInventory, partitions);

const records = supplement.records;
const baseRecords = baseInventory.records;
const baseCandidateMarkingRegions = unique(
  baseRecords
    .filter(
      (record) =>
        record.artifactType === "marking_process" &&
        record.collectionStatus === "candidate_pending_review",
    )
    .map((record) => record.regionCode),
);
const baseMissingOrRejectedMarkingRegions = unique(
  baseRecords
    .filter(
      (record) =>
        record.artifactType === "marking_process" &&
        ["missing", "rejected_lead"].includes(record.collectionStatus),
    )
    .map((record) => record.regionCode),
);
const newCurrentProcessRegions = unique(
  records
    .filter(
      (record) => record.currentCycle && record.artifactType === "marking_process",
    )
    .map((record) => record.regionCode)
    .filter((code) => code !== "CN"),
);
const newReviewBoundaryRegions = unique(
  records
    .filter(
      (record) =>
        record.currentCycle && record.artifactType === "score_review_access_boundary",
    )
    .map((record) => record.regionCode),
);
const newHistoricalMathRegions = unique(
  records
    .filter(
      (record) =>
        !record.currentCycle &&
        record.artifactType === "historical_marking_process" &&
        record.subjectScope === "math",
    )
    .map((record) => record.regionCode),
);
const remainingNoCurrentProcess = baseMissingOrRejectedMarkingRegions.filter(
  (regionCode) => !newCurrentProcessRegions.includes(regionCode),
);
const candidateCurrentProcessRegionsAfterSupplement = unique([
  ...baseCandidateMarkingRegions,
  ...newCurrentProcessRegions,
]);

const summary = {
  baseInventoryRegionSlots: baseInventory.summary.expectedProvinceLevelRegions,
  baseInventoryRecordCount: baseInventory.summary.recordCount,
  newSourceCount: records.length,
  newUniqueSourceUrlCount: unique(records.map((record) => record.sourceUrl)).length,
  newCurrentProcessRegions,
  newReviewBoundaryRegions,
  newHistoricalMathRegions,
  candidateCurrentProcessRegionCountAfterSupplement:
    candidateCurrentProcessRegionsAfterSupplement.length,
  remainingNoCurrentProcess,
  publiclyAccessibleItemLevelRubricOrSampleCount: records.filter(
    (record) => record.publiclyAccessibleItemRubricOrSample,
  ).length,
  pendingReviewCount: records.filter((record) => record.reviewStatus === "pending_review")
    .length,
  productEligibleCount: records.filter((record) => record.productEligible).length,
  formalScoringAuthorityCount: records.filter(
    (record) => record.formalScoringAuthority,
  ).length,
};

const reviewPackage = buildReviewPackage(records, partitions, summary);
write(reportPath, renderResearchReport(summary, records, supplement.targetedSearchGaps));
write(reviewJsonPath, `${JSON.stringify(reviewPackage, null, 2)}\n`);
write(reviewMarkdownPath, renderReviewPackage(reviewPackage));

process.stdout.write(
  `${JSON.stringify({ status: "ok", ...summary, outputs: [reportPath, reviewJsonPath, reviewMarkdownPath] })}\n`,
);

function validateSupplement(data, inventory, partitionMap) {
  assert(
    data.schemaVersion === "gaokao-grading-process-supplement-v1",
    "unexpected supplement schemaVersion",
  );
  assert(data.observedAt === "2026-08-28", "unexpected observedAt");
  assert(Array.isArray(data.records) && data.records.length > 0, "records must be non-empty");
  assert(
    data.governance?.reviewStatus === "pending_review" &&
      data.governance?.productEligible === false &&
      data.governance?.formalScoringAuthority === false,
    "supplement governance must remain pending and non-product",
  );
  const existingUrls = new Set(
    inventory.records.flatMap((record) => (record.sourceUrl ? [record.sourceUrl] : [])),
  );
  const ids = new Set();
  const proposedSourceIds = new Set();
  const sourceUrls = new Set();
  for (const record of data.records) {
    assert(!ids.has(record.id), `duplicate record id: ${record.id}`);
    ids.add(record.id);
    assert(
      !proposedSourceIds.has(record.proposedSourceId),
      `duplicate proposed source id: ${record.proposedSourceId}`,
    );
    proposedSourceIds.add(record.proposedSourceId);
    assert(!sourceUrls.has(record.sourceUrl), `duplicate supplement url: ${record.sourceUrl}`);
    sourceUrls.add(record.sourceUrl);
    assert(!existingUrls.has(record.sourceUrl), `source duplicates base inventory: ${record.sourceUrl}`);
    const url = new URL(record.sourceUrl);
    assert(url.protocol === "https:", `source must use https: ${record.id}`);
    assert(allowedHosts.has(url.hostname), `unapproved source host: ${url.hostname}`);
    assert(
      record.regionCode === "CN" || partitionMap.has(record.regionCode),
      `unknown region code: ${record.regionCode}`,
    );
    assert(
      allowedD1EvidenceScopes.has(record.proposedD1EvidenceScope),
      `invalid proposed D1 evidence scope: ${record.id}`,
    );
    assert(record.reviewStatus === "pending_review", `record is not pending: ${record.id}`);
    assert(record.productEligible === false, `record is product eligible: ${record.id}`);
    assert(
      record.formalScoringAuthority === false,
      `record claims formal scoring authority: ${record.id}`,
    );
    assert(
      record.publiclyAccessibleItemRubricOrSample === false,
      `record incorrectly claims public item rubric/sample: ${record.id}`,
    );
    assert(
      record.verification?.status === "content_verified" &&
        record.verification?.method === "agent_reach_jina_reader",
      `record lacks page-content verification: ${record.id}`,
    );
    assert(
      Array.isArray(record.supportedClaims) && record.supportedClaims.length > 0,
      `record lacks supported claims: ${record.id}`,
    );
    assert(
      Array.isArray(record.unsupportedClaims) && record.unsupportedClaims.length > 0,
      `record lacks unsupported claims: ${record.id}`,
    );
    assert(
      typeof record.rightsReviewBoundary === "string" &&
        record.rightsReviewBoundary.trim().length > 0,
      `record lacks rights boundary: ${record.id}`,
    );
    if (record.currentCycle) {
      assert(record.publishedAt.startsWith("2026-"), `current source is not 2026: ${record.id}`);
    } else {
      assert(
        record.proposedD1EvidenceScope === "historical_public_marking_faq",
        `historical source lacks historical scope: ${record.id}`,
      );
    }
  }
  assert(
    Array.isArray(data.targetedSearchGaps) &&
      data.targetedSearchGaps.some(
        (gap) => gap.regionCode === "CN-22" && gap.status === "no_new_qualifying_source",
      ),
    "Jilin targeted-search gap must remain explicit",
  );
}

function buildReviewPackage(sourceRecords, partitionMap, summary) {
  const tasks = sourceRecords.map((record) => {
    const sourceRow = buildSourceRow(record, partitionMap);
    const canonicalPayload = Object.fromEntries(
      immutableSourceFields.map((field) => [field, sourceRow[field]]),
    );
    const contentDigest = sha256(JSON.stringify(canonicalPayload));
    return {
      taskId: `review-${record.id}`,
      status: "pending_human_review",
      sourceRecordId: record.id,
      evidenceDepth: record.evidenceDepth,
      subjectScope: record.subjectScope,
      currentCycle: record.currentCycle,
      proposedSourceRow: {
        ...sourceRow,
        review_status: "pending_review",
        content_digest: zeroDigest,
      },
      digestBinding: {
        contractVersion: "grading-source-immutable-fields-v1",
        canonicalPayload,
        sha256: contentDigest,
      },
      entityVersion: `${sourceRow.exam_year}:${sourceRow.observed_at}`,
      requiredHumanAssertions: [
        "source_identity_and_publisher_confirmed",
        "page_is_publicly_accessible_or_archived_by_authority",
        "metadata_link_only_rights_boundary_accepted",
        "supported_and_unsupported_claims_confirmed",
        "no_confidential_rubric_answer_sheet_or_candidate_data_collected",
        record.currentCycle
          ? "2026_applicability_confirmed"
          : "historical_only_not_current_policy_confirmed",
        record.subjectScope.includes("math")
          ? "math_academic_scope_confirmed"
          : "general_process_not_math_item_rubric_confirmed",
      ],
      allowedDecisions: ["approved", "rejected", "returned_to_review"],
      reviewEventTemplate: {
        entity_type: "source",
        entity_key: sourceRow.id,
        entity_version: `${sourceRow.exam_year}:${sourceRow.observed_at}`,
        decision: "<approved|rejected|returned_to_review>",
        content_digest: contentDigest,
        reviewer_ref: "<traceable-human-reviewer-ref>",
        reason: "<scope-and-rights-specific-reason>",
      },
      promotionBoundary:
        "Source approval alone does not create or approve a regional profile. Profile-source and profile rows require their own digests and latest human review events; product eligibility additionally requires exact approved paper mapping and all linked evidence approved.",
    };
  });
  return {
    schemaVersion: "grading-live-d1-human-review-package-v1",
    generatedFrom: inputPath,
    observedAt: supplement.observedAt,
    status: "pending_human_review",
    productEligible: false,
    formalScoringAuthority: false,
    sourceTaskCount: tasks.length,
    summary,
    digestContract: {
      version: "grading-source-immutable-fields-v1",
      algorithm: "sha256",
      serialization: "UTF-8 JSON.stringify of the ordered canonicalPayload object",
      fields: immutableSourceFields,
      zeroDigestMeansUnbound: zeroDigest,
    },
    minimumExecutionOrder: [
      "Human opens the source page and records every required assertion with a traceable reviewer reference.",
      "Insert the source row as pending_review with the all-zero unbound digest.",
      "Bind content_digest exactly once to the package SHA-256.",
      "Append the matching grading_standard_review_events row; never update or delete an event.",
      "Only then change source review_status to the human decision.",
      "Do not create a regional product profile until exact paper mapping, source links, profile content, and separate human decisions are all ready.",
    ],
    tasks,
    blockingFacts: [
      "本包没有任何公开可用的数学逐题评分细则或评卷样卷。",
      "吉林仍没有通过本轮定向官方检索的2026普通高考评卷流程新来源。",
      "湖北2024数学详细流程只属于历史背景，不能提升为2026规则。",
      "教育部中央平台转载页在批准前仍须由人工确认原发布主体和持续可访问性。",
    ],
  };
}

function buildSourceRow(record, partitionMap) {
  const partitionId =
    record.regionCode === "CN" ? "partition-national" : partitionMap.get(record.regionCode).id;
  const notes = `${record.evidenceSummary} 边界：${record.rightsReviewBoundary}`;
  return {
    id: record.proposedSourceId,
    authority_code: record.authorityCode,
    partition_id: partitionId,
    exam_year: record.currentCycle ? 2026 : Number(record.publishedAt.slice(0, 4)),
    title: record.sourceTitle,
    source_url: record.sourceUrl,
    source_kind: "official_public_process",
    evidence_scope: record.proposedD1EvidenceScope,
    published_at: record.publishedAt,
    observed_at: observedAtEpoch,
    rights_status: "metadata_link_only",
    content_capture_status: "link_only_no_content_copy",
    formal_scoring_authority: 0,
    notes,
  };
}

function renderResearchReport(summaryValue, sourceRecords, searchGaps) {
  const rows = sourceRecords
    .map(
      (record) =>
        `| ${record.regionCode} ${record.regionName} | ${record.artifactType} | ${record.evidenceDepth} | ${record.currentCycle ? "2026" : "历史"} | [来源](${record.sourceUrl}) |`,
    )
    .join("\n");
  const gaps = searchGaps
    .map((gap) => `- ${gap.regionCode} ${gap.regionName}：${gap.reason}`)
    .join("\n");
  return `# 2026 高考评卷流程补充研究（待人工审核）

观察日期：2026-08-28

结论：在原有 31/31 个地区研究槽位、${summaryValue.baseInventoryRecordCount} 条记录基础上，本轮新增 ${summaryValue.newSourceCount} 个不重复公开来源。新增当前流程候选地区为 ${summaryValue.newCurrentProcessRegions.join("、")}；新增当前复核/访问边界地区为 ${summaryValue.newReviewBoundaryRegions.join("、")}。合并后有当前流程候选的地区为 ${summaryValue.candidateCurrentProcessRegionCountAfterSupplement}/31，但全部仍是 pending_review，不是已批准产品资料。

公开可用的数学逐题评分细则或评卷样卷仍为 ${summaryValue.publiclyAccessibleItemLevelRubricOrSampleCount}。公开页面能说明“内部存在试评、样卷或评分细则”，不等于这些材料本身已经公开；不得采集、索取或还原保密内容。

| 地区 | 类型 | 证据深度 | 年度属性 | 链接 |
|---|---|---|---|---|
${rows}

## 仍未解决

- 当前流程仍无合格新增来源：${summaryValue.remainingNoCurrentProcess.join("、")}。湖北、广东只有2026复核边界；湖北数学详细流程来自2024，不能当作2026规则。
${gaps}
- 没有任何来源可以支持“某地区评分更宽/更严”的量化结论，也没有公开逐题采分点。

## 数据边界

所有新增记录均为 pending_review、productEligible=false、formalScoringAuthority=false。仅保存官方链接元数据和短释义；live D1 必须按单独人工审核包完成来源、权利、证据范围与学术审核，且来源批准本身不能自动批准地方 Profile。
`;
}

function renderReviewPackage(reviewPackageValue) {
  const rows = reviewPackageValue.tasks
    .map(
      (task) =>
        `| ${task.proposedSourceRow.partition_id} | ${task.evidenceDepth} | ${task.currentCycle ? "2026" : "历史"} | ${task.digestBinding.sha256.slice(0, 12)}… | pending |`,
    )
    .join("\n");
  return `# live D1 评分资料最小人工审核包

状态：pending_human_review

本包有 ${reviewPackageValue.sourceTaskCount} 个来源审核任务。它只把候选资料整理成可执行的来源审核输入，不包含任何预设批准决定，不会写入 live D1，也不会使资料进入产品。

| 分区 | 证据深度 | 年度属性 | 内容摘要指纹 | 状态 |
|---|---|---|---|---|
${rows}

## 最小执行顺序

1. 人工打开原始页面，核对发布主体、公开可访问性、年份、支持/不支持的主张和权利边界。
2. 以 pending_review 和全零 digest 插入 grading_standard_sources。
3. 按 JSON 包给出的 canonicalPayload 复算 SHA-256，并且只绑定一次。
4. 追加 grading_standard_review_events；reviewer_ref 必须能追溯到真人，reason 必须写明证据范围和权利判断。
5. 只有在事件写入后，才可把来源状态改为人工决定；事件和来源内容均不可修改或删除。
6. 来源批准不等于 Profile 批准。地区 Profile、Profile-source 链接、精确卷型映射和 product_eligible 必须分别审核。

## 仍然阻断产品化的事实

${reviewPackageValue.blockingFacts.map((fact) => `- ${fact}`).join("\n")}

机器可读任务、规范化字段、摘要和事件模板见同目录 JSON 文件。
`;
}

function readPartitions() {
  const sql = readFileSync(resolve(root, "apps/web/drizzle/0017_nifty_bucky.sql"), "utf8");
  const map = new Map();
  for (const match of sql.matchAll(
    /\('([^']+)'\s*,\s*'province'\s*,\s*'(CN-\d{2})'\s*,\s*'([^']+)'/gu,
  )) {
    map.set(match[2], { id: match[1], name: match[3] });
  }
  assert(map.size === 31, `expected 31 partitions, found ${map.size}`);
  return map;
}

function unique(values) {
  return [...new Set(values)].sort();
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readJson(path) {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

function write(path, content) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}
