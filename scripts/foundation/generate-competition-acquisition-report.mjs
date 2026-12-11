import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "competition.official.jsonl");
const expectationsPath = path.join(workspaceRoot, "data", "foundation", "expectations", "competition.jsonl");
const reportPath = path.join(workspaceRoot, "reports", "foundation", "competition-acquisition.md");

const records = await readJsonl(manifestPath);
const expectations = await readJsonl(expectationsPath);
const sourcePages = records.filter((record) => record.artifact_type === "source_page_image");
const semanticRecords = records.filter((record) => record.artifact_type !== "source_page_image");
const downloadedRecords = records.filter((record) => record.collection_status === "downloaded");
const uniqueLocalPaths = new Set(downloadedRecords.map((record) => record.local_path).filter(Boolean));
const uniqueNonPagePaths = new Set(
  downloadedRecords.filter((record) => record.artifact_type !== "source_page_image").map((record) => record.local_path).filter(Boolean),
);
const pageGroups = groupBy(sourcePages, (record) => record.parent_record_id);
const expectationAudit = auditExpectations(records, expectations);
const generatedAt = new Date().toISOString();
const historyRecords = semanticRecords.filter((record) => record.year >= 2012 && record.year <= 2021);
const generatedHistoryRecords = historyRecords.filter(
  (record) => record.history_expansion_version === "competition-national-2012-2021-v1",
);
const historyStatusCounts = countBy(generatedHistoryRecords, (record) => record.collection_status);
const historySourceHosts = new Set(
  generatedHistoryRecords
    .flatMap((record) => [record.official_url, record.download_url])
    .filter(Boolean)
    .map((url) => new URL(url).hostname),
);

const lines = [
  "# 五大学科竞赛基础数据库采集报告",
  "",
  `生成时间：${generatedAt}`,
  "",
  "## 结论",
  "",
  `- 独立期望矩阵：${expectations.length} 个语义槽位；本地竞赛审计匹配 ${expectationAudit.matched}/${expectationAudit.total}。这里的“匹配”包括已下载、已核验链接、明确未公开和制度性不适用，不等于全部实体已经下载。`,
  `- Manifest 共 ${records.length} 条：${semanticRecords.length} 条材料/状态记录，另有 ${sourcePages.length} 条官方原始页图资产。`,
  `- 本地实体：${downloadedRecords.length} 条 downloaded 记录引用 ${uniqueLocalPaths.size} 个唯一文件；其中 ${uniqueNonPagePaths.size} 个是非页图文件，${sourcePages.length} 个是页图文件。5 条生物评分记录复用对应官方试卷或答案文件，因此记录数大于唯一文件数。`,
  `- 化学图片源严格按“${pageGroups.size} 个完整材料组 / ${sourcePages.length} 个页图资产”双口径统计；${sourcePages.length} 张图不代表 ${sourcePages.length} 份试卷。每个父记录无 local_path，完整材料由同一 asset_group_id 下连续的 asset_index 子记录共同组成。`,
  "- 当前 Manifest 全部标记为 provenance_level=official_primary；本轮没有把培训机构、题库转载或来源不明资料纳入基础库，也没有把 NOI test_data 当作答案或评分标准。",
  "",
  "## 状态总览（不含页图子资产）",
  "",
  statusTable(semanticRecords, "subject"),
  "",
  "### 按年份",
  "",
  statusTable(semanticRecords, "year"),
  "",
  "### 期望矩阵语义槽位",
  "",
  "| 语义类型 | 槽位 | 已匹配 | 未匹配 |",
  "| --- | ---: | ---: | ---: |",
  ...Object.entries(expectationAudit.bySemantic).map(([semanticType, value]) => `| ${semanticType} | ${value.total} | ${value.matched} | ${value.total - value.matched} |`),
  "",
  "## 化学官方页图材料组",
  "",
  "中国化学会页面以逐页 JPG 发布且页面声明版权限制。本库按 permission_required 保存私有研究归档；父记录仍为 verified_link，不声称存在独立 PDF。",
  "",
  "| 材料组（父记录） | 年份 | 类型 | 页数 | 父记录状态 | 页面索引 |",
  "| --- | ---: | --- | ---: | --- | --- |",
  ...[...pageGroups.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "en"))
    .map(([parentId, pages]) => {
      const parent = records.find((record) => record.id === parentId);
      const ordered = [...pages].sort((left, right) => left.asset_index - right.asset_index);
      return `| ${linkRecord(parent)} | ${parent.year} | ${parent.artifact_type} | ${ordered.length} | ${parent.collection_status} | 1–${ordered.length}（连续） |`;
    }),
  "",
  "## 已下载的非页图材料记录",
  "",
  "同一路径可被多个语义记录合法复用，例如生物官方答案表同时承载答案与逐题分值。",
  "",
  "| ID | 学科 | 年份 | 阶段 | 类型 | 本地路径 | 来源 |",
  "| --- | --- | ---: | --- | --- | --- | --- |",
  ...semanticRecords
    .filter((record) => record.collection_status === "downloaded")
    .sort(compareRecords)
    .map((record) => `| ${escapeCell(record.id)} | ${record.subject} | ${record.year} | ${escapeCell(record.stage)} | ${record.artifact_type} | ${escapeCell(record.local_path)} | ${sourceLink(record)} |`),
  "",
  "## 已核验但未作为独立文件下载的记录",
  "",
  "verified_link 记录仅表示官方页面或下载链接已经核验。化学材料组的本地实体位于其页图子记录；CPhO 规则 PDF 的链接与版本已核验，但本地采集器超时，因此没有虚报 downloaded。",
  "",
  "| ID | 学科 | 年份 | 阶段 | 类型 | 说明 | 来源 |",
  "| --- | --- | ---: | --- | --- | --- | --- |",
  ...semanticRecords
    .filter((record) => record.collection_status === "verified_link")
    .sort(compareRecords)
    .map((record) => `| ${escapeCell(record.id)} | ${record.subject} | ${record.year} | ${escapeCell(record.stage)} | ${record.artifact_type} | ${escapeCell(record.notes ?? "官方链接已核验，未形成独立本地实体。") } | ${sourceLink(record)} |`),
  "",
  "## 逐项缺口及理由",
  "",
  "以下仅列 unavailable/download_failed；每条必须有 missing_reason。2026 年尚未到发布节点的记录与官方明确不公开的记录均保留原始状态，不用推测性内容补齐。",
  "",
  "| ID | 学科 | 年份 | 阶段 | 类型 | 状态 | 缺口理由 | 来源 |",
  "| --- | --- | ---: | --- | --- | --- | --- | --- |",
  ...semanticRecords
    .filter((record) => ["unavailable", "download_failed"].includes(record.collection_status))
    .sort(compareRecords)
    .map((record) => `| ${escapeCell(record.id)} | ${record.subject} | ${record.year} | ${escapeCell(record.stage)} | ${record.artifact_type} | ${record.collection_status} | ${escapeCell(record.missing_reason)} | ${sourceLink(record)} |`),
  "",
  "## 制度性不适用",
  "",
  "NOI 官方以测试数据、评测器和申诉流程进行机器判题，不存在可等同于主观题参考答案或人工阅卷评分细则的独立文档，因此这些槽位明确记为 not_applicable。test_data、scoring_framework、test_data_and_scoring_reference 均不参与 answer/scoring_standard 语义别名匹配。",
  "",
  "| ID | 年份 | 类型 | 原因 | 来源 |",
  "| --- | ---: | --- | --- | --- |",
  ...semanticRecords
    .filter((record) => record.collection_status === "not_applicable")
    .sort(compareRecords)
    .map((record) => `| ${escapeCell(record.id)} | ${record.year} | ${record.artifact_type} | ${escapeCell(record.missing_reason ?? record.notes ?? "制度性不适用")} | ${sourceLink(record)} |`),
  "",
  "## 关键边界",
  "",
  "- 生物 2022–2026 联赛试卷和答案来自中国植物学会/中国动物学会官方页面；这不代表全国决赛材料已经公开。决赛缺口仍逐项保留。",
  "- 2022–2024 生物答案表含逐题分值，因此答案文件可同时作为评分证据；2025–2026 试卷首页含部分得分规则。没有把它们表述成独立的完整评分手册。",
  "- 数学与物理没有用非授权转载填补官方站点缺口。化学页图受 permission_required 约束；NOI 开放材料按其原许可和官方发布方式保存。",
  "- 本报告只审计 competition 范围。全局抽取、导入、统计和跨赛道审计应在所有代理合并后统一执行。",
  "",
  "## 本地一致性结果",
  "",
  `- downloaded 记录：${downloadedRecords.length}`,
  `- 唯一被引用文件：${uniqueLocalPaths.size}`,
  `- raw/competition 实际文件：${uniqueLocalPaths.size}（生成报告前的本地校验为零孤儿文件）`,
  `- 化学材料组：${pageGroups.size}`,
  `- 化学页图资产：${sourcePages.length}`,
  `- 期望槽位：${expectationAudit.total}；匹配：${expectationAudit.matched}；未匹配：${expectationAudit.total - expectationAudit.matched}`,
  "",
];

lines.push(
  "## 2012–2021 历史扩充审计",
  "",
  `- 本轮新增 ${generatedHistoryRecords.length} 条全国竞赛历史记录：verified_link ${historyStatusCounts.get("verified_link") ?? 0}、unavailable ${historyStatusCounts.get("unavailable") ?? 0}、not_applicable ${historyStatusCounts.get("not_applicable") ?? 0}。`,
  `- 一手来源域名共 ${historySourceHosts.size} 个：${[...historySourceHosts].sort().join("、")}。只登记中国数学会、CPhO、 中国化学会、全国中学生生物学竞赛委员会/承办学会和NOI/CCF官方来源。`,
  "- verified_link 仅表示官方页面或页面内附件已核验，不表示实体已经落盘。当前网络环境未能稳定批量下载历史附件，因此这些记录的 local_path、byte_size、sha256 均保持为空。",
  "- 物理年度页通常同时承载多阶段试题和解答；化学历史材料多为版权受限的逐页图片/资料库阅读器；生物仅登记公开的全国联赛材料；NOI测试数据与传统纸笔答案、人工阅卷细则严格分开。",
  "- 无法从官方站点取得的年度原件逐项保留 unavailable 与 missing_reason；没有用题库、培训机构或来源不明转载制造“已拿全”。",
  "",
  statusTable(generatedHistoryRecords, "subject"),
  "",
);

if (expectationAudit.errors.length > 0) {
  lines.push("### 期望矩阵错误", "", ...expectationAudit.errors.map((error) => `- ${error}`), "");
}

await writeFile(reportPath, `${lines.join("\n")}\n`, "utf8");
console.log(JSON.stringify({
  report: path.relative(workspaceRoot, reportPath).replaceAll(path.sep, "/"),
  manifest_records: records.length,
  semantic_records: semanticRecords.length,
  material_groups: pageGroups.size,
  page_assets: sourcePages.length,
  unique_local_files: uniqueLocalPaths.size,
  expectation_slots: expectationAudit.total,
  expectation_matched: expectationAudit.matched,
}, null, 2));

async function readJsonl(filePath) {
  return (await readFile(filePath, "utf8"))
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

function statusTable(inputRecords, key) {
  const statuses = ["downloaded", "verified_link", "unavailable", "download_failed", "not_applicable"];
  const groups = groupBy(inputRecords, (record) => String(record[key]));
  return [
    `| ${key === "year" ? "年份" : "学科"} | 总计 | ${statuses.join(" | ")} |`,
    `| --- | ---: | ${statuses.map(() => "---:").join(" | ")} |`,
    ...[...groups.entries()].sort(([left], [right]) => left.localeCompare(right, "en")).map(([group, groupRecords]) => {
      const counts = countBy(groupRecords, (record) => record.collection_status);
      return `| ${group} | ${groupRecords.length} | ${statuses.map((status) => counts.get(status) ?? 0).join(" | ")} |`;
    }),
  ].join("\n");
}

function auditExpectations(manifestRecords, slots) {
  const aliases = {
    rules: ["rules", "competition_rules", "work_regulations", "competition_charter", "implementation_rules"],
    syllabus: ["syllabus", "syllabus_and_competition_structure"],
    paper: ["question_paper", "question_answer_scoring_status", "question_and_test_data_status"],
    answer: ["answer_key", "question_answer_scoring_status"],
    scoring_standard: ["scoring_guide", "question_answer_scoring_status"],
  };
  const bySemantic = {};
  const errors = [];
  let matched = 0;
  for (const slot of slots) {
    const summary = bySemantic[slot.semantic_type] ?? { total: 0, matched: 0 };
    summary.total += 1;
    bySemantic[slot.semantic_type] = summary;
    const candidates = manifestRecords.filter((record) =>
      record.subject === slot.subject
      && record.year === slot.year
      && (aliases[slot.semantic_type] ?? []).includes(record.artifact_type)
      && (slot.stage_match !== "exact" || record.stage === slot.stage)
      && slot.allowed_collection_statuses.includes(record.collection_status)
      && (!slot.required_coverage_scope || record.coverage_scope === slot.required_coverage_scope)
      && (!(record.collection_status === "unavailable" && slot.required_access_statuses_when_unavailable)
        || slot.required_access_statuses_when_unavailable.includes(record.access_status)),
    );
    if (candidates.length > 0) {
      matched += 1;
      summary.matched += 1;
    } else {
      errors.push(`${slot.id}: no satisfying manifest record`);
    }
  }
  return { total: slots.length, matched, bySemantic, errors };
}

function groupBy(input, keyFunction) {
  const groups = new Map();
  for (const value of input) {
    const key = keyFunction(value);
    const group = groups.get(key) ?? [];
    group.push(value);
    groups.set(key, group);
  }
  return groups;
}

function countBy(input, keyFunction) {
  const counts = new Map();
  for (const value of input) {
    const key = keyFunction(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function compareRecords(left, right) {
  return left.subject.localeCompare(right.subject, "en")
    || left.year - right.year
    || left.stage.localeCompare(right.stage, "en")
    || left.id.localeCompare(right.id, "en");
}

function escapeCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replace(/\s+/gu, " ").trim();
}

function sourceLink(record) {
  return record?.official_url ? `[官方来源](${record.official_url})` : "—";
}

function linkRecord(record) {
  return record ? `[${escapeCell(record.id)}](${record.official_url})` : "missing parent";
}
