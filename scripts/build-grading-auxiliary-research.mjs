import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const inputPath =
  "data/foundation/sources/gaokao-grading-auxiliary-research.pending.json";
const reportPath =
  "reports/official-source-research/grading-auxiliary-platform-leads-2026-08-28.md";

const allowedSourceTiers = [
  "official_primary",
  "school_or_teaching_research",
  "commercial_question_bank",
  "community",
];
const allowedCoverageBases = new Set([
  "direct_region_source",
  "multi_region_summary",
  "source_claimed_aggregate_mapping",
  "national_generic",
  "national_paper_family_claim",
]);
const regionNames = new Map([
  ["CN-11", "北京"],
  ["CN-12", "天津"],
  ["CN-13", "河北"],
  ["CN-14", "山西"],
  ["CN-15", "内蒙古"],
  ["CN-21", "辽宁"],
  ["CN-22", "吉林"],
  ["CN-23", "黑龙江"],
  ["CN-31", "上海"],
  ["CN-32", "江苏"],
  ["CN-33", "浙江"],
  ["CN-34", "安徽"],
  ["CN-35", "福建"],
  ["CN-36", "江西"],
  ["CN-37", "山东"],
  ["CN-41", "河南"],
  ["CN-42", "湖北"],
  ["CN-43", "湖南"],
  ["CN-44", "广东"],
  ["CN-45", "广西"],
  ["CN-46", "海南"],
  ["CN-50", "重庆"],
  ["CN-51", "四川"],
  ["CN-52", "贵州"],
  ["CN-53", "云南"],
  ["CN-54", "西藏"],
  ["CN-61", "陕西"],
  ["CN-62", "甘肃"],
  ["CN-63", "青海"],
  ["CN-64", "宁夏"],
  ["CN-65", "新疆"],
]);
const forbiddenCaptureKeys = new Set([
  "content",
  "fullText",
  "rawHtml",
  "ocrText",
  "paperText",
  "questionBody",
  "answerText",
  "answerBody",
  "rubricText",
  "transcript",
  "downloadedFile",
]);

const inventory = readJson(inputPath);
const computed = validateInventory(inventory);

if (process.argv.includes("--write")) {
  write(reportPath, renderReport(inventory, computed));
}

process.stdout.write(
  `${JSON.stringify({
    status: "ok",
    input: inputPath,
    report: process.argv.includes("--write") ? reportPath : null,
    ...computed,
  })}\n`,
);

function validateInventory(data) {
  assert(
    data.schemaVersion === "gaokao-grading-auxiliary-research-v1",
    "unexpected schemaVersion",
  );
  assert(
    typeof data.generatedAt === "string" && !Number.isNaN(Date.parse(data.generatedAt)),
    "generatedAt must be an ISO-compatible timestamp",
  );
  assert(
    typeof data.observedAt === "string" && !Number.isNaN(Date.parse(data.observedAt)),
    "observedAt must be an ISO-compatible timestamp",
  );
  assert(data.scope?.track === "gaokao", "scope.track must be gaokao");
  assert(data.scope?.gradeStage === "g3", "scope.gradeStage must be g3");
  assert(data.scope?.subject === "math", "scope.subject must be math");
  assert(
    JSON.stringify(data.governance?.allowedSourceTiers) ===
      JSON.stringify(allowedSourceTiers),
    "governance.allowedSourceTiers must use the four fixed tiers in order",
  );
  assert(
    data.governance?.reviewStatus === "pending_review" &&
      data.governance?.productEligible === false &&
      data.governance?.formalScoringAuthority === false,
    "inventory governance must remain pending, non-product and non-formal",
  );
  assert(
    data.governance?.copyrightedFullPaperCaptured === false &&
      data.governance?.copyrightedAnswerOrRubricCaptured === false,
    "copyrighted full papers, answers or rubrics must not be captured",
  );
  assert(Array.isArray(data.records) && data.records.length > 0, "records must be non-empty");
  assert(
    Array.isArray(data.existingInventoryReferences),
    "existingInventoryReferences must be an array",
  );
  assert(Array.isArray(data.rejectedLeads), "rejectedLeads must be an array");
  assertNoForbiddenCaptureKeys(data);

  const ids = new Set();
  const urls = new Set();
  for (const record of data.records) {
    validateSharedRecord(record, ids, urls);
    assert(record.observedAt === data.observedAt, `observedAt drift: ${record.id}`);
    assert(
      allowedCoverageBases.has(record.regionCoverageBasis),
      `invalid regionCoverageBasis: ${record.id}`,
    );
    assert(
      ["math", "all_subjects_with_math"].includes(record.subject),
      `invalid subject: ${record.id}`,
    );
    assert(
      record.reviewStatus === "pending_review",
      `accepted lead must remain pending_review: ${record.id}`,
    );
    assert(record.productEligible === false, `record became product eligible: ${record.id}`);
    assert(
      record.formalScoringAuthority === false,
      `record became formal scoring authority: ${record.id}`,
    );
    assert(
      typeof record.artifactType === "string" && record.artifactType.length > 0,
      `record lacks artifactType: ${record.id}`,
    );
    assert(
      typeof record.evidenceSummary === "string" &&
        record.evidenceSummary.length > 0 &&
        record.evidenceSummary.length <= 240,
      `evidenceSummary must be a short paraphrase: ${record.id}`,
    );
    assert(
      typeof record.usableScope === "string" && record.usableScope.length > 0,
      `record lacks usableScope: ${record.id}`,
    );
    assert(
      Array.isArray(record.supportedClaims) && record.supportedClaims.length > 0,
      `record lacks supportedClaims: ${record.id}`,
    );
    assert(
      Array.isArray(record.unsupportedClaims) && record.unsupportedClaims.length > 0,
      `record lacks unsupportedClaims: ${record.id}`,
    );
    for (const field of [
      "rightsStatus",
      "rightsReviewBoundary",
      "verificationStatus",
      "verificationMethod",
    ]) {
      assert(
        typeof record[field] === "string" && record[field].trim().length > 0,
        `record lacks ${field}: ${record.id}`,
      );
    }
    if (record.sourceTier !== "official_primary") {
      assert(
        record.formalScoringAuthority === false,
        `non-official source cannot be formal scoring authority: ${record.id}`,
      );
    }
  }

  for (const record of data.existingInventoryReferences) {
    validateSharedRecord(record, ids, urls);
    assert(record.observedAt === data.observedAt, `observedAt drift: ${record.id}`);
    assert(
      Array.isArray(record.existingInventoryPaths) &&
        record.existingInventoryPaths.length > 0,
      `existing reference lacks inventory paths: ${record.id}`,
    );
    assert(
      Array.isArray(record.existingRecordIds) && record.existingRecordIds.length > 0,
      `existing reference lacks record ids: ${record.id}`,
    );
    assert(
      typeof record.deduplicationReason === "string" &&
        record.deduplicationReason.length > 0,
      `existing reference lacks deduplicationReason: ${record.id}`,
    );
    const existingInventoryTexts = record.existingInventoryPaths.map((path) =>
      readFileSync(resolve(root, path), "utf8"),
    );
    assert(
      existingInventoryTexts.every((content) => content.includes(record.sourceUrl)),
      `existing reference URL is not present in every declared inventory: ${record.id}`,
    );
    assert(
      record.existingRecordIds.every((id) =>
        existingInventoryTexts.some((content) => content.includes(id)),
      ),
      `existing reference id is not present in declared inventories: ${record.id}`,
    );
    assert(
      record.reviewStatus === "pending_review" &&
        record.productEligible === false &&
        record.formalScoringAuthority === false,
      `existing reference crossed review boundary: ${record.id}`,
    );
  }

  for (const record of data.rejectedLeads) {
    validateSharedRecord(record, ids, urls);
    assert(record.observedAt === data.observedAt, `observedAt drift: ${record.id}`);
    assert(record.reviewStatus === "rejected", `rejected lead has wrong status: ${record.id}`);
    assert(
      typeof record.rejectionStatus === "string" && record.rejectionStatus.startsWith("rejected_"),
      `rejected lead lacks rejectionStatus: ${record.id}`,
    );
    assert(
      typeof record.rejectionReason === "string" && record.rejectionReason.length > 0,
      `rejected lead lacks rejectionReason: ${record.id}`,
    );
    assert(record.productEligible === false, `rejected lead became product eligible: ${record.id}`);
    assert(
      record.formalScoringAuthority === false,
      `rejected lead became formal scoring authority: ${record.id}`,
    );
  }

  const tierCounts = Object.fromEntries(
    allowedSourceTiers.map((tier) => [
      tier,
      data.records.filter((record) => record.sourceTier === tier).length,
    ]),
  );
  const directCoverageCodes = unique(
    data.records
      .filter((record) =>
        ["direct_region_source", "multi_region_summary"].includes(
          record.regionCoverageBasis,
        ),
      )
      .flatMap((record) => record.regionCodes)
      .filter((code) => code !== "CN"),
  );
  const aggregateCoverageCodes = unique(
    data.records
      .filter(
        (record) => record.regionCoverageBasis === "source_claimed_aggregate_mapping",
      )
      .flatMap((record) => record.regionCodes)
      .filter((code) => code !== "CN"),
  );
  const currentCycle2026RecordCount = data.records.filter(
    (record) => record.year === 2026,
  ).length;
  const productEligibleRecordCount = data.records.filter(
    (record) => record.productEligible,
  ).length;
  const formalScoringAuthorityRecordCount = data.records.filter(
    (record) => record.formalScoringAuthority,
  ).length;
  const publiclyApprovedItemLevelRubricCount = data.records.filter(
    (record) => record.publiclyApprovedItemLevelRubric === true,
  ).length;
  const result = {
    recordCount: data.records.length,
    uniqueSourceUrlCount: new Set(data.records.map((record) => record.sourceUrl)).size,
    recordsBySourceTier: tierCounts,
    directOrMultiRegionCoverageCount: directCoverageCodes.length,
    directOrMultiRegionCoverageCodes: directCoverageCodes,
    sourceClaimedAggregateCoverageCount: aggregateCoverageCodes.length,
    sourceClaimedAggregateCoverageCodes: aggregateCoverageCodes,
    currentCycle2026RecordCount,
    existingInventoryReferenceCount: data.existingInventoryReferences.length,
    rejectedLeadCount: data.rejectedLeads.length,
    productEligibleRecordCount,
    formalScoringAuthorityRecordCount,
    publiclyApprovedItemLevelRubricCount,
  };

  for (const [key, value] of Object.entries(result)) {
    assert(
      JSON.stringify(data.summary?.[key]) === JSON.stringify(value),
      `summary.${key} does not match computed value`,
    );
  }
  assert(productEligibleRecordCount === 0, "productEligible count must remain zero");
  assert(formalScoringAuthorityRecordCount === 0, "formal authority count must remain zero");
  assert(
    publiclyApprovedItemLevelRubricCount === 0,
    "publicly approved item-level rubric count must remain zero",
  );
  return result;
}

function validateSharedRecord(record, ids, urls) {
  assert(typeof record.id === "string" && record.id.length > 0, "record lacks id");
  assert(!ids.has(record.id), `duplicate record id: ${record.id}`);
  ids.add(record.id);
  assert(
    allowedSourceTiers.includes(record.sourceTier),
    `invalid sourceTier: ${record.id}`,
  );
  assert(
    Array.isArray(record.regionCodes) &&
      record.regionCodes.length > 0 &&
      record.regionCodes.length === record.regionNames.length,
    `invalid region arrays: ${record.id}`,
  );
  for (let index = 0; index < record.regionCodes.length; index += 1) {
    const code = record.regionCodes[index];
    const name = record.regionNames[index];
    assert(code === "CN" || regionNames.has(code), `unknown region code: ${record.id}/${code}`);
    if (code === "CN") {
      assert(name.startsWith("全国"), `national region label must start with 全国: ${record.id}`);
    } else {
      assert(regionNames.get(code) === name, `region name mismatch: ${record.id}/${code}`);
    }
  }
  assert(
    record.year === null ||
      (Number.isInteger(record.year) && record.year >= 2016 && record.year <= 2026),
    `year must be null or in the latest ten-year window: ${record.id}`,
  );
  assert(Object.hasOwn(record, "publishedAt"), `record lacks publishedAt: ${record.id}`);
  assert(
    record.publishedAt === null ||
      (typeof record.publishedAt === "string" &&
        /^\d{4}-\d{2}(?:-\d{2})?$/u.test(record.publishedAt) &&
        !Number.isNaN(
          Date.parse(
            `${record.publishedAt}${record.publishedAt.length === 7 ? "-01" : ""}T00:00:00+08:00`,
          ),
        )),
    `publishedAt must be null, YYYY-MM or YYYY-MM-DD: ${record.id}`,
  );
  if (record.publishedAt !== null) {
    assert(
      record.year === Number(record.publishedAt.slice(0, 4)),
      `publishedAt/year mismatch: ${record.id}`,
    );
  }
  assert(typeof record.sourceUrl === "string", `record lacks sourceUrl: ${record.id}`);
  const url = new URL(record.sourceUrl);
  assert(["http:", "https:"].includes(url.protocol), `unsupported URL protocol: ${record.id}`);
  assert(!urls.has(record.sourceUrl), `duplicate sourceUrl: ${record.sourceUrl}`);
  urls.add(record.sourceUrl);
  for (const field of ["title", "publisher", "observedAt"]) {
    assert(
      typeof record[field] === "string" && record[field].trim().length > 0,
      `record lacks ${field}: ${record.id}`,
    );
  }
  assert(!Number.isNaN(Date.parse(record.observedAt)), `invalid observedAt: ${record.id}`);
}

function assertNoForbiddenCaptureKeys(value, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenCaptureKeys(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value)) {
    assert(!forbiddenCaptureKeys.has(key), `forbidden captured-content key at ${path}.${key}`);
    assertNoForbiddenCaptureKeys(item, `${path}.${key}`);
  }
}

function renderReport(data, summary) {
  const tierLabels = {
    official_primary: "官方一手",
    school_or_teaching_research: "学校/教研公开资料",
    commercial_question_bank: "商业题库/刷题平台",
    community: "社区公开视频/媒体线索",
  };
  const tierRows = allowedSourceTiers
    .map(
      (tier) =>
        `| ${tier} | ${tierLabels[tier]} | ${summary.recordsBySourceTier[tier]} | ${tierUseBoundary(tier)} |`,
    )
    .join("\n");
  const sections = allowedSourceTiers
    .map((tier) => {
      const rows = data.records
        .filter((record) => record.sourceTier === tier)
        .map(
          (record) =>
            `| ${escapeCell(record.regionNames.join("、"))} | ${record.year ?? "未标"} | ${escapeCell(record.artifactType)} | [${escapeCell(record.title)}](${record.sourceUrl}) | ${escapeCell(record.verificationStatus)} | ${escapeCell(record.usableScope)} |`,
        )
        .join("\n");
      return `## ${tierLabels[tier]}\n\n| 地区 | 年份 | 资料类型 | 来源 | 核验状态 | 可用范围 |\n|---|---:|---|---|---|---|\n${rows}`;
    })
    .join("\n\n");
  const rejectedRows = data.rejectedLeads
    .map(
      (record) =>
        `| ${escapeCell(record.regionNames.join("、"))} | ${record.sourceTier} | [${escapeCell(record.title)}](${record.sourceUrl}) | ${escapeCell(record.rejectionReason)} |`,
    )
    .join("\n");
  const existingRows = data.existingInventoryReferences
    .map(
      (record) =>
        `| ${escapeCell(record.regionNames.join("、"))} | ${record.year ?? "未标"} | [${escapeCell(record.title)}](${record.sourceUrl}) | ${escapeCell(record.existingRecordIds.join("、"))} | ${escapeCell(record.deduplicationReason)} |`,
    )
    .join("\n");
  const directRegions = summary.directOrMultiRegionCoverageCodes
    .map((code) => `${code} ${regionNames.get(code)}`)
    .join("、");

  return `# 高考数学地方评卷辅助资料线索（待人工审核）

观察时间：${data.observedAt}

结论：本清单新增 ${summary.recordCount} 条不重复公开线索，直接或跨地区点名覆盖 ${summary.directOrMultiRegionCoverageCount} 个省级地区；另将 ${summary.existingInventoryReferenceCount} 条已在项目库存中的官方来源单列去重。还有商业聚合页自称覆盖 31 个地区，但它只是一条发现入口，不能当作 31 个地方评分标准，更不能把参考答案、平台解析或视频讲解升级为正式评分权威。

当前 ${summary.recordCount} 条新增记录全部为 \`pending_review\`、\`productEligible=false\`、\`formalScoringAuthority=false\`。公开且已批准的数学逐题评分细则/评卷样卷仍为 ${summary.publiclyApprovedItemLevelRubricCount}。

## 覆盖与分层

- 直接或跨地区点名覆盖：${directRegions}。
- 2026 当前周期线索：${summary.currentCycle2026RecordCount} 条；年份不是 2026 的材料只能作为历史背景或发现线索。
- 湖北2026官方答题规范已在现有库存中，本清单只保留交叉引用，不重复作为新增行。
- 商业页自称的 31 地区覆盖单列为 \`source_claimed_aggregate_mapping\`，不并入直接覆盖。
- 仅保存链接、元数据和短释义；没有下载或保存整套题目正文、完整参考答案或评分细则。

| sourceTier | 中文含义 | 条数 | 允许用途 |
|---|---|---:|---|
${tierRows}

## 能解决什么，不能解决什么

题库和刷题平台可以扩大真题、参考答案、讲评与规范答题材料的发现面，也能帮助老师定位值得复核的题型和常见失分说法。它们不能证明某省实际阅卷时采用了某一套逐题采分点。学校/教研公开材料可补充评卷流程、质量控制和教师经验，但在考试主管部门或正式审核没有确认前，同样不是地方正式评分权威。

因此，本轮真正补到的是“可核验的辅助研究线索”，而不是 31 地区正式评分资料。产品若选择地区，仍只能在地区证据未批准时使用全国通用规范，并明确显示地方资料待审核。

${sections}

## 已有库存交叉引用（不重复新增）

| 地区 | 年份 | 来源 | 现有记录 | 去重原因 |
|---|---:|---|---|---|
${existingRows}

## 排除记录

| 地区 | 来源层级 | 链接 | 排除原因 |
|---|---|---|---|
${rejectedRows}

## 仍未解决

- 没有任何一条公开材料经过本项目人工学术、身份、权利与适用年份审核。
- 没有获得可公开复用的地方数学逐题评分细则、评卷样卷、评分尺度或典型扣分案例全集。
- 商业平台和社区内容的作者身份、原始来源、转载许可与解析正确性仍需逐条复核；即使事实核验通过，也只能保持辅助层级。
- 官方流程页通常能证明双评、试评、质量控制或规范答题要求，但不能据此反推未公开的逐题给分点。
`;
}

function tierUseBoundary(tier) {
  if (tier === "official_primary") return "流程或规范候选；仍须人工审核";
  if (tier === "school_or_teaching_research") return "流程补充与教研线索；非正式权威";
  if (tier === "commercial_question_bank") return "题目/参考答案发现；非正式权威";
  return "说法与教学表达线索；非正式权威";
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

function unique(values) {
  return [...new Set(values)].sort();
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
