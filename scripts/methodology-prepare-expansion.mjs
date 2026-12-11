import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inputPath = path.resolve(requiredArgument("--input"));
const outputPath = path.resolve(requiredArgument("--output"));
const manifestDirectory = path.join(workspaceRoot, "data", "methodology", "manifests");
const matrixPath = path.join(workspaceRoot, "data", "methodology", "matrix", "knowledge-points.jsonl");
const observedAt = parseAsOf(
  argumentValue("--as-of")
    ?? process.env.METHODOLOGY_AS_OF
    ?? "2026-07-22T15:59:00Z",
);
const windowStart = new Date("2023-07-21T16:00:00Z").getTime();
const windowEnd = new Date(observedAt).getTime();
const metricKeys = [
  "view_count",
  "like_count",
  "favorite_count",
  "comment_count",
  "share_count",
  "coin_count",
  "danmaku_count",
];

if (!existsSync(inputPath)) throw new Error(`候选文件不存在：${inputPath}`);
const topicKeys = loadTopicKeys();
const existing = loadExistingRecords();
const rows = readJsonLines(inputPath).map(normalizeRecord);
const seenIds = new Set(existing.map((record) => record.id));
const seenUrls = new Set(existing.map((record) => canonicalizeUrl(record.canonical_url)));
const seenNativeIds = new Set(existing
  .filter((record) => record.native_content_id)
  .map((record) => `${record.platform}\0${record.native_content_id}`));

for (const record of rows) {
  if (seenIds.has(record.id)) throw new Error(`内容 ID 已存在或批内重复：${record.id}`);
  const normalizedUrl = canonicalizeUrl(record.canonical_url);
  if (seenUrls.has(normalizedUrl)) throw new Error(`链接已存在或批内重复：${record.canonical_url}`);
  const nativeKey = record.native_content_id ? `${record.platform}\0${record.native_content_id}` : null;
  if (nativeKey && seenNativeIds.has(nativeKey)) throw new Error(`平台原生 ID 已存在或批内重复：${nativeKey}`);
  seenIds.add(record.id);
  seenUrls.add(normalizedUrl);
  if (nativeKey) seenNativeIds.add(nativeKey);
  validateRecord(record);
}

let shouldWrite = true;
if (existsSync(outputPath)) {
  const currentRows = readJsonLines(outputPath);
  if (JSON.stringify(currentRows) !== JSON.stringify(rows)) {
    throw new Error(`输出 manifest 已存在且内容不同；只追加模式禁止覆盖：${outputPath}`);
  }
  shouldWrite = false;
}
mkdirSync(path.dirname(outputPath), { recursive: true });
if (shouldWrite) {
  writeFileSync(
    outputPath,
    `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`,
    { encoding: "utf8", flag: "wx" },
  );
}

const bySubject = countBy(rows, (row) => row.topic_refs[0].subject);
const byBand = countBy(rows, (row) => row.screening.candidate_band);
const byPlatform = countBy(rows, (row) => row.platform);
console.log(JSON.stringify({
  input: inputPath,
  output: outputPath,
  records: rows.length,
  by_platform: byPlatform,
  by_subject: bySubject,
  by_candidate_band: byBand,
  pending_review: rows.filter((row) => row.recommendation_status === "pending_review").length,
  write_status: shouldWrite ? "created" : "already_identical",
}, null, 2));

function normalizeRecord(row) {
  if (row.source_registry_id && Array.isArray(row.topic_refs) && Array.isArray(row.methods)) {
    return {
      ...row,
      canonical_url: canonicalizeUrl(row.canonical_url),
      screening: {
        ...row.screening,
        screened_at: observedAt,
      },
      observed_at: observedAt,
    };
  }

  const topic = row.topic;
  const method = row.method;
  const screening = row.screening ?? {};
  if (!topic || !method) throw new Error(`${row.id ?? row.canonical_url} 缺少 topic 或 method`);
  const platform = row.platform;
  if (screening.verified_at !== observedAt) {
    throw new Error(`${row.id ?? row.canonical_url} 缺少与固定 as-of 一致的显式核验时间`);
  }
  if (platform === "web" && !row.publisher) {
    throw new Error(`${row.id ?? row.canonical_url} 网页候选缺少发布机构`);
  }
  const canonicalUrl = canonicalizeUrl(row.canonical_url);
  const nativeContentId = nativeIdFor(row);
  const displayName = row.creator?.display_name ?? row.author ?? row.publisher;
  const evidence = [...(screening.quality_evidence ?? [])];
  if (row.publisher && !evidence.some((item) => item.includes(row.publisher))) {
    evidence.push(`发布来源：${row.publisher}`);
  }
  const confidence = (screening.quality_band ?? screening.candidate_band) === "high" ? 9000 : 8000;
  return {
    id: contentIdFor(row, nativeContentId),
    source_registry_id: `methodology-source-${platform}`,
    platform,
    native_content_id: nativeContentId,
    content_type: platform === "web" ? "post" : "video",
    canonical_url: canonicalUrl,
    title: row.title,
    summary: row.summary ?? method.summary,
    published_at: row.published_at,
    date_precision: row.date_precision ?? inferDatePrecision(row),
    duration_seconds: row.duration_seconds ?? null,
    creator: displayName ? {
      external_id: row.creator?.external_id
        ?? creatorExternalId({ platform, displayName, canonicalUrl, publisher: row.publisher }),
      display_name: displayName,
      ...(row.creator?.profile_url ? { profile_url: row.creator.profile_url } : {}),
    } : null,
    topic_refs: [{
      subject: topic.subject,
      grade: topic.grade,
      major_title: topic.major_title,
      leaf_title: topic.leaf_title,
      relation_type: topic.relation_type ?? "teaches",
      is_primary: true,
      confidence_bps: topic.confidence_bps ?? confidence,
      evidence_summary: topic.evidence_summary ?? evidence.join("；"),
    }],
    methods: [{
      method_key: method.method_key ?? `${platform}-${shortHash(`${row.id}|${method.name}`)}`,
      category: method.category,
      name: method.name,
      summary: method.summary,
      steps: method.steps,
      pitfalls: method.pitfalls ?? [],
      confidence_bps: method.confidence_bps ?? confidence,
      evidence_summary: method.evidence_summary ?? evidence.join("；"),
    }],
    rights_class: "link_only",
    rights_permissions: ["link"],
    privacy_class: platform === "web" ? "public_author_metadata_only" : "public_creator_metadata_only",
    access_status: platform === "web" ? "public_page" : "public_metadata_only",
    metadata_review_status: "metadata_verified",
    content_review_status: "not_reviewed",
    recommendation_status: "pending_review",
    source_surface: platform === "web" ? "public_page" : "public_metadata_snapshot_research",
    metrics: Object.fromEntries(metricKeys.map((key) => [key, row.metrics?.[key] ?? null])),
    screening: {
      version: "methodology-screening-v1",
      candidate_band: screening.quality_band ?? screening.candidate_band,
      source_authority: normalizeSourceAuthority(screening.source_authority),
      metric_gate: platform === "web" ? "not_applicable_authority_source" : "passed",
      method_specificity: normalizeMethodSpecificity(screening.method_specificity, method.steps),
      quality_evidence: evidence.slice(0, 5),
      exclusion_checks: {
        marketing: false,
        reupload: false,
        title_only: false,
        raw_comments_used: false,
      },
      screened_at: observedAt,
    },
    observed_at: observedAt,
  };
}

function validateRecord(record) {
  if (!new Set(["bilibili", "web"]).has(record.platform)) {
    throw new Error(`${record.id} 本批只接受 bilibili 或 web`);
  }
  if (record.source_registry_id !== `methodology-source-${record.platform}`) {
    throw new Error(`${record.id} 来源注册表与平台不匹配`);
  }
  const parsedUrl = new URL(record.canonical_url);
  if (record.platform === "bilibili" && !/(^|\.)bilibili\.com$/i.test(parsedUrl.hostname)) {
    throw new Error(`${record.id} 不是 B 站规范链接`);
  }
  if (!new Set(["day", "month", "second"]).has(record.date_precision)) {
    throw new Error(`${record.id} 日期精度无效`);
  }
  const publishedAt = new Date(record.published_at).getTime();
  if (!Number.isFinite(publishedAt) || publishedAt < windowStart || publishedAt > windowEnd) {
    throw new Error(`${record.id} 发布时间不在固定三年窗口内`);
  }
  if (record.observed_at !== observedAt || record.screening?.screened_at !== observedAt) {
    throw new Error(`${record.id} 观察与筛选时间必须等于固定 as-of`);
  }
  if (record.rights_class !== "link_only"
    || JSON.stringify(record.rights_permissions) !== '["link"]') {
    throw new Error(`${record.id} 只能按 link_only 保存`);
  }
  if (record.metadata_review_status !== "metadata_verified") {
    throw new Error(`${record.id} 必须有显式元数据核验状态`);
  }
  if (record.content_review_status !== "not_reviewed" || record.recommendation_status !== "pending_review") {
    throw new Error(`${record.id} 必须保持待审`);
  }
  if (record.screening?.version !== "methodology-screening-v1") {
    throw new Error(`${record.id} screening 版本无效`);
  }
  if (!new Set(["medium", "high"]).has(record.screening?.candidate_band)) {
    throw new Error(`${record.id} 缺少中高质候选带`);
  }
  if (!new Set(["explicit_steps", "explicit_framework", "topic_specific"])
    .has(record.screening?.method_specificity)) {
    throw new Error(`${record.id} 方法特异性无效`);
  }
  if (!Array.isArray(record.screening?.quality_evidence) || record.screening.quality_evidence.length < 2) {
    throw new Error(`${record.id} 至少需要两项质量证据`);
  }
  const exclusions = record.screening?.exclusion_checks;
  if (!exclusions || ["marketing", "reupload", "title_only", "raw_comments_used"]
    .some((key) => exclusions[key] !== false)) {
    throw new Error(`${record.id} 必须显式通过全部排除项`);
  }
  if (record.creator && (!record.creator.external_id || !record.creator.display_name)) {
    throw new Error(`${record.id} 创作者必须有稳定外部 ID 和公开显示名`);
  }
  for (const reference of record.topic_refs) {
    const key = `${reference.subject}\0${reference.grade}\0${reference.major_title}\0${reference.leaf_title}`;
    if (!topicKeys.has(key)) throw new Error(`${record.id} 知识点不在矩阵：${key.replaceAll("\0", " / ")}`);
  }
  if (!Array.isArray(record.methods) || record.methods.length === 0) {
    throw new Error(`${record.id} 缺少方法`);
  }
  for (const method of record.methods) {
    if (!Array.isArray(method.steps) || method.steps.length < 3 || method.steps.length > 6) {
      throw new Error(`${record.id} 方法步骤必须为 3-6 项`);
    }
  }
  if (record.platform === "web") {
    const authority = record.screening.source_authority;
    const acceptedAuthorities = new Set([
      "official_institution",
      "peer_reviewed_journal",
      "education_research_site",
    ]);
    if (!acceptedAuthorities.has(authority)) throw new Error(`${record.id} 网页来源权威类型无效`);
    if (record.screening.candidate_band === "high"
      && !new Set(["official_institution", "peer_reviewed_journal"]).has(authority)) {
      throw new Error(`${record.id} 教育研究站点不能直接标为 high`);
    }
    if (record.screening.metric_gate !== "not_applicable_authority_source") {
      throw new Error(`${record.id} 权威网页的指标门禁状态无效`);
    }
  }
  if (record.platform === "bilibili") {
    if (!new Set(["explicit_steps", "explicit_framework"])
      .has(record.screening.method_specificity)) {
      throw new Error(`${record.id} B站候选必须有公开可核验的显式步骤或框架`);
    }
    if (record.screening.source_authority !== "platform_creator"
      || record.screening.metric_gate !== "passed") {
      throw new Error(`${record.id} B 站来源或指标门禁状态无效`);
    }
    const evidenceText = record.screening.quality_evidence.join(" ").toLowerCase();
    if (!evidenceText.includes("bili video") || !evidenceText.includes("view api")) {
      throw new Error(`${record.id} 缺少 bili video 与公开 view API 双核验证据`);
    }
    const metrics = record.metrics;
    const views = metrics.view_count ?? 0;
    const favorites = metrics.favorite_count ?? 0;
    const coins = metrics.coin_count ?? 0;
    const engagementGate = views > 0
      && (favorites / views >= 0.005 || coins / views >= 0.003);
    const reachGate = (views >= 30_000 && favorites >= 500)
      || (record.duration_seconds >= 1_800 && views >= 15_000 && favorites >= 500);
    const nicheHighEngagementGate = views >= 15_000
      && favorites >= 500
      && favorites / views >= 0.02
      && coins / views >= 0.005;
    const mediumGate = (reachGate && engagementGate) || nicheHighEngagementGate;
    if (!mediumGate) throw new Error(`${record.id} 未达到 B 站中质公开指标门槛`);
    if (record.screening.candidate_band === "high") {
      const highGate = views >= 100_000 && favorites >= 1_500;
      if (!highGate) throw new Error(`${record.id} 标为 high 但未达到高质公开指标门槛`);
    }
  }
}

function loadTopicKeys() {
  const points = readJsonLines(matrixPath);
  const byId = new Map(points.map((point) => [point.id, point]));
  return new Set(points.filter((point) => point.topic_level === "leaf").map((leaf) => {
    const parent = byId.get(leaf.parent_id);
    return `${leaf.subject}\0${leaf.grade}\0${parent.title}\0${leaf.title}`;
  }));
}

function loadExistingRecords() {
  const rows = [];
  for (const filePath of listFiles(manifestDirectory).filter((file) => file.endsWith(".jsonl"))) {
    if (path.resolve(filePath) === outputPath) continue;
    rows.push(...readJsonLines(filePath));
  }
  return rows;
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

function listFiles(directory) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const resolved = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(resolved) : [resolved];
  });
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function parseAsOf(value) {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T23:59:59.999+08:00`
    : value;
  const parsed = new Date(normalized);
  if (!Number.isFinite(parsed.getTime())) throw new Error(`--as-of 无效：${value}`);
  return parsed.toISOString();
}

function nativeIdFor(row) {
  if (row.native_content_id) return row.native_content_id;
  if (row.platform === "bilibili") {
    const match = row.canonical_url?.match(/BV[0-9A-Za-z]+/);
    if (match) return match[0];
  }
  return String(row.id ?? shortHash(row.canonical_url))
    .replace(/^methodology-(?:research|content)-web-/, "")
    .slice(0, 200);
}

function contentIdFor(row, nativeContentId) {
  if (row.id?.startsWith("methodology-content-")) return row.id;
  return `methodology-content-${row.platform}-${nativeContentId}`;
}

function normalizeMethodSpecificity(value) {
  const stepAliases = new Set([
    "explicit_steps",
    "explicit_six_step_model",
    "explicit_inquiry_sequence",
    "explicit_classroom_sequence",
    "full_article_explicit_steps",
    "explicit_four_stage_design",
    "explicit_three_phase_skill_model",
    "explicit_assessment_sequence",
    "explicit_four_phase_model",
    "explicit_four_strategy_list",
    "full_case_with_diagnostic_data",
    "explicit_four_stage_cycle",
    "explicit_four_part_path",
    "explicit_hierarchy_and_four_steps",
    "explicit_steps_and_feedback",
    "explicit_classroom_workflow",
  ]);
  const frameworkAliases = new Set([
    "explicit_framework",
    "explicit_scaffold_types",
    "explicit_unit_framework",
    "explicit_three_dimension_framework",
    "explicit_design_principles_and_cases",
  ]);
  if (stepAliases.has(value)) return "explicit_steps";
  if (frameworkAliases.has(value)) return "explicit_framework";
  if (value === "topic_specific") return value;
  throw new Error(`未知方法特异性：${value}`);
}

function normalizeSourceAuthority(value) {
  const aliases = new Map([
    ["peer_reviewed_journal", "peer_reviewed_journal"],
    ["education_research_site", "education_research_site"],
    ["platform_creator", "platform_creator"],
    ["official_institution", "official_institution"],
    ["official_education_research", "official_institution"],
    ["official_university_teaching_research", "official_institution"],
    ["official_education_administration", "official_institution"],
    ["official_school_research", "official_institution"],
    ["official_university_research_collection", "official_institution"],
  ]);
  const normalized = aliases.get(value);
  if (!normalized) throw new Error(`未知来源权威类型：${value}`);
  return normalized;
}

function inferDatePrecision(row) {
  const hostname = new URL(row.canonical_url).hostname.toLowerCase();
  if (hostname === "flts.bnu.edu.cn") return "month";
  if (/^\d{4}-\d{2}-\d{2}T00:00:00[+Z-]/.test(row.published_at)) return "day";
  return "second";
}

function creatorExternalId({ platform, displayName, canonicalUrl, publisher }) {
  if (platform !== "web") {
    throw new Error(`平台创作者必须提供公开平台 UID：${displayName}`);
  }
  const hostname = new URL(canonicalUrl).hostname.toLowerCase();
  return `web-${shortHash(`${hostname}|${publisher ?? "unknown-publisher"}|${displayName}`)}`;
}

function canonicalizeUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`无效 URL：${value}`);
  }
  if (!new Set(["http:", "https:"]).has(url.protocol) || url.username || url.password) {
    throw new Error(`URL 只允许无凭据的 HTTP(S)：${value}`);
  }
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_.+|spm_id_from|from|share_source|share_medium|timestamp)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

function countBy(values, keyFor) {
  const counts = {};
  for (const value of values) {
    const key = keyFor(value);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
}

function shortHash(value) {
  return createHash("sha256").update(String(value)).digest("hex").slice(0, 16);
}

function requiredArgument(name) {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : null;
  if (!value) throw new Error(`缺少参数 ${name}`);
  return value;
}
