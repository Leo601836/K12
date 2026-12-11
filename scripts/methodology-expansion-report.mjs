import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const manifestPaths = argumentValues("--manifest").map((value) => path.resolve(value));
const auditPaths = argumentValues("--audit").map((value) => path.resolve(value));
const outputPath = path.resolve(requiredArgument("--output"));
if (manifestPaths.length === 0) throw new Error("至少需要一个 --manifest");

const rows = manifestPaths.flatMap((filePath) => {
  if (!existsSync(filePath)) throw new Error(`manifest 不存在：${filePath}`);
  return readJsonLines(filePath).map((record) => ({ ...record, __manifest: path.basename(filePath) }));
});
const auditDecisions = auditPaths.flatMap((filePath) => {
  if (!existsSync(filePath)) throw new Error(`二审文件不存在：${filePath}`);
  const audit = JSON.parse(readFileSync(filePath, "utf8"));
  if (!Array.isArray(audit.decisions)) throw new Error(`二审文件缺少 decisions：${filePath}`);
  return audit.decisions.map((decision) => ({ ...decision, __audit: path.basename(filePath) }));
});
const auditIds = new Set();
for (const decision of auditDecisions) {
  if (!decision.native_content_id || auditIds.has(decision.native_content_id)) {
    throw new Error(`二审文件中原生内容 ID 缺失或重复：${decision.native_content_id}`);
  }
  if (!new Set(["retain", "quarantine"]).has(decision.decision)) {
    throw new Error(`二审结论无效：${decision.native_content_id}`);
  }
  auditIds.add(decision.native_content_id);
}
const auditRetained = auditDecisions.filter((decision) => decision.decision === "retain").length;
const auditQuarantined = auditDecisions.filter((decision) => decision.decision === "quarantine").length;
const ids = new Set();
const urls = new Set();
for (const row of rows) {
  if (!row.screening) throw new Error(`${row.id} 不是 screened 候选`);
  if (ids.has(row.id) || urls.has(row.canonical_url)) throw new Error(`${row.id} 批内重复`);
  if (row.content_review_status !== "not_reviewed" || row.recommendation_status !== "pending_review") {
    throw new Error(`${row.id} 不是待审候选`);
  }
  const url = new URL(row.canonical_url);
  if (!new Set(["http:", "https:"]).has(url.protocol)) throw new Error(`${row.id} URL 协议无效`);
  if (!Array.isArray(row.screening.quality_evidence) || row.screening.quality_evidence.length < 2) {
    throw new Error(`${row.id} 缺少质量证据`);
  }
  if (!Array.isArray(row.methods) || row.methods.length === 0) throw new Error(`${row.id} 缺少方法标签`);
  ids.add(row.id);
  urls.add(row.canonical_url);
}

const subjectOrder = [
  "chinese", "math", "english", "physics", "chemistry", "biology",
  "history", "geography", "politics", "informatics",
];
const subjectNames = {
  chinese: "语文",
  math: "数学",
  english: "英语",
  physics: "物理",
  chemistry: "化学",
  biology: "生物",
  history: "历史",
  geography: "地理",
  politics: "思想政治",
  informatics: "信息技术/信息学",
};
for (const row of rows) {
  if (!subjectNames[primaryTopic(row).subject]) throw new Error(`${row.id} 学科不在固定十学科内`);
}
const byPlatform = countBy(rows, (row) => row.platform);
const byBand = countBy(rows, (row) => row.screening.candidate_band);
const byAuthority = countBy(rows, (row) => row.screening.source_authority);
const bySubject = countBy(rows, (row) => primaryTopic(row).subject);
const creators = [...new Set(rows.map((row) => row.creator?.display_name).filter(Boolean))]
  .sort((left, right) => left.localeCompare(right, "zh-CN"));
const distinctLeaves = new Set(rows.map((row) => {
  const topic = primaryTopic(row);
  return `${topic.subject}|${topic.grade}|${topic.major_title}|${topic.leaf_title}`;
})).size;

const lines = [
  "# 教学方法资料库中高质扩充审计清单（2026-07-22）",
  "",
  "> 本报告只列出通过前置 screening 的人工待审候选。`high` / `medium` 不是教研批准、正式推荐或学习效果证明；全部记录仍为 `pending_review`，公开 catalog 不会展示。",
  "",
  "## 批次统计",
  "",
  `- 新增候选：${rows.length} 条；公开显示讲师/作者：${creators.length} 个；主要叶子专题：${distinctLeaves} 个。`,
  ...(auditDecisions.length > 0
    ? [`- B站发现池二审漏斗：审查 ${auditDecisions.length} 条，保留 ${auditRetained} 条，隔离 ${auditQuarantined} 条；隔离项未写入正式 manifest 或 D1。`]
    : []),
  `- 平台：${formatCounts(byPlatform)}。`,
  `- 质量带：${formatCounts(byBand)}。`,
  `- 来源权威：${formatCounts(byAuthority)}。`,
  `- 学科：${subjectOrder.filter((key) => bySubject[key]).map((key) => `${subjectNames[key]} ${bySubject[key]}`).join("、")}。`,
  "- 版权与隐私边界：只保存公开链接、最小元数据、聚合互动数和人工短摘要；视频、字幕、转写、原评论、帖子全文及学生 PII 均未保存。",
  "",
  "## 公开显示讲师与作者",
  "",
  creators.join("、") || "无",
  "",
  "公开显示名仅代表页面或平台当时展示的名称，不据此认定实名、教师资质或机构背书。",
  "",
  "## 逐条标签与方法",
  "",
];
let renderedRows = 0;

for (const subject of subjectOrder) {
  const subjectRows = rows.filter((row) => primaryTopic(row).subject === subject);
  if (subjectRows.length === 0) continue;
  lines.push(`### ${subjectNames[subject]}（${subjectRows.length}）`, "");
  lines.push("| # | 来源 | 讲师/作者 | 路线大点 → 知识小点 | 方法标签 | 质量证据 | 质量带 | 链接 |", "|---:|---|---|---|---|---|---|---|");
  subjectRows
    .sort((left, right) => left.published_at.localeCompare(right.published_at) || left.id.localeCompare(right.id))
    .forEach((row, index) => {
      const topic = primaryTopic(row);
      const method = row.methods[0];
      lines.push(`| ${index + 1} | ${platformName(row.platform)} | ${escapeCell(row.creator?.display_name ?? "未署名")} | ${escapeCell(`${topic.major_title} → ${topic.leaf_title}`)} | ${escapeCell(`${method.name}：${method.steps.join(" → ")}`)} | ${escapeCell(qualityEvidence(row))} | ${row.screening.candidate_band} | [查看](<${row.canonical_url}>) |`);
      renderedRows += 1;
    });
  lines.push("");
}

lines.push(
  "## 复核边界",
  "",
  "- B站记录的 `screening.quality_evidence` 声明使用 `bili video` 与公开 view API 核验；本报告不把平台热度解释为教学效果。",
  "- 网页记录的 `screening.quality_evidence` 声明核对原始期刊或官方页面；目录页、镜像页和通知页仍需在人工终审再次排除。",
  "- 新增记录只形成知识点与方法的 `candidate` 事件；后续仍需教研、版权和隐私人工审核。",
  "",
);

if (renderedRows !== rows.length) {
  throw new Error(`报告明细行数 ${renderedRows} 与候选总数 ${rows.length} 不一致`);
}

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
console.log(JSON.stringify({
  output: outputPath,
  records: rows.length,
  creators: creators.length,
  distinct_primary_leaves: distinctLeaves,
  by_platform: byPlatform,
  by_subject: bySubject,
  by_band: byBand,
  by_authority: byAuthority,
  secondary_audit: {
    reviewed: auditDecisions.length,
    retained: auditRetained,
    quarantined: auditQuarantined,
  },
}, null, 2));

function primaryTopic(row) {
  return row.topic_refs.find((topic) => topic.is_primary) ?? row.topic_refs[0];
}

function qualityEvidence(row) {
  if (row.platform === "bilibili") {
    const metrics = row.metrics;
    return `播放 ${number(metrics.view_count)}；收藏 ${number(metrics.favorite_count)}；投币 ${number(metrics.coin_count)}；${row.screening.quality_evidence.at(-1)}`;
  }
  return row.screening.quality_evidence.slice(0, 3).join("；");
}

function platformName(platform) {
  return { bilibili: "B站", web: "网页" }[platform] ?? platform;
}

function number(value) {
  return value === null || value === undefined ? "未知" : new Intl.NumberFormat("zh-CN").format(value);
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll(/\r?\n/g, " ");
}

function countBy(values, keyFor) {
  const counts = {};
  for (const value of values) {
    const key = keyFor(value);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
}

function formatCounts(counts) {
  return Object.entries(counts).map(([key, value]) => `${key} ${value}`).join("、");
}

function readJsonLines(filePath) {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${filePath}:${index + 1} JSON 无效：${error.message}`);
      }
    });
}

function argumentValues(name) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] === name && process.argv[index + 1]) values.push(process.argv[index + 1]);
  }
  return values;
}

function requiredArgument(name) {
  const values = argumentValues(name);
  if (values.length !== 1) throw new Error(`${name} 必须提供一次`);
  return values[0];
}
