import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputDirectory = path.join(workspaceRoot, "data", "methodology", "matrix");
const outputDirectory = argumentValue("--output-dir")
  ? path.resolve(argumentValue("--output-dir"))
  : defaultOutputDirectory;
const productPath = path.join(workspaceRoot, "apps", "web", "public", "product", "index.html");

const WINDOW_FROM = "2023-07-22";
const WINDOW_TO = shanghaiDate(parseAsOf(argumentValue("--as-of")));
const MATRIX_VERSION = "methodology-matrix-v1";
const SOURCE_REGISTRY_VERSION = "methodology-sources-v1";
const sources = [
  {
    id: "methodology-source-bilibili",
    type: "bilibili",
    acquisitionMode: "manual_public_link",
    requiredDepth: 5,
  },
  {
    id: "methodology-source-douyin",
    type: "douyin",
    acquisitionMode: "manual_public_link",
    requiredDepth: 5,
  },
  {
    id: "methodology-source-web",
    type: "web",
    acquisitionMode: "per_source_review",
    requiredDepth: 3,
  },
];
const intents = [
  { id: "concept_explanation", phrase: "概念讲解 例题" },
  { id: "method_strategy", phrase: "解题方法 思路" },
  { id: "misconception_counterexample", phrase: "易错 误区 反例" },
];

const source = extractKnowledgeRouteSource(readFileSync(productPath, "utf8"));
const context = { globalThis: {} };
vm.runInNewContext(
  `${source}\nglobalThis.__matrix = { SUBJECTS, SUBJECT_CODES, MATH_KNOWLEDGE_NODES, SUBJECT_KNOWLEDGE_PATHS, KNOWLEDGE_SUBPOINTS };`,
  context,
);
const route = context.globalThis.__matrix;
if (!route || !Array.isArray(route.SUBJECTS)) {
  throw new Error("无法从正式产品页面读取知识路线");
}

const points = [];
let majorOrder = 0;
for (const subjectName of route.SUBJECTS) {
  const subject = route.SUBJECT_CODES[subjectName];
  if (!subject) throw new Error(`学科缺少代码：${subjectName}`);
  for (const grade of ["g1", "g2", "g3"]) {
    const majors = subject === "math"
      ? route.MATH_KNOWLEDGE_NODES[grade]
      : route.SUBJECT_KNOWLEDGE_PATHS[subjectName]?.[grade];
    if (!Array.isArray(majors) || majors.length === 0) {
      throw new Error(`${subjectName}/${grade} 缺少知识路线`);
    }
    for (const [index, title] of majors.entries()) {
      majorOrder += 1;
      const majorId = `methodology-topic-${subject}-${grade}-${shortHash(title)}`;
      const curated = route.KNOWLEDGE_SUBPOINTS[title];
      const subpoints = Array.isArray(curated) && curated.length === 3
        ? curated
        : [`${title}的核心概念`, `${title}的基本方法`, `${title}的典型应用`];
      points.push({
        id: majorId,
        parent_id: null,
        knowledge_node_id: null,
        subject,
        subject_name: subjectName,
        grade,
        track: "gaokao",
        title,
        topic_level: "major",
        route_order: majorOrder,
        query_terms: [title, `高中${subjectName}`, gradeLabel(grade)],
        curation_status: curated ? "curated" : "route_source",
        status: "active",
        version: MATRIX_VERSION,
      });
      for (const [subpointIndex, subpoint] of subpoints.entries()) {
        points.push({
          id: `${majorId}-p${subpointIndex + 1}`,
          parent_id: majorId,
          knowledge_node_id: null,
          subject,
          subject_name: subjectName,
          grade,
          track: "gaokao",
          title: subpoint,
          topic_level: "leaf",
          route_order: index * 3 + subpointIndex + 1,
          query_terms: [subpoint, title, `高中${subjectName}`, gradeLabel(grade)],
          curation_status: curated ? "curated" : "fallback_generated",
          status: "active",
          version: MATRIX_VERSION,
        });
      }
    }
  }
}

const majors = points.filter((point) => point.topic_level === "major");
const leaves = points.filter((point) => point.topic_level === "leaf");
if (majors.length !== 302 || leaves.length !== 906) {
  throw new Error(`知识路线数量漂移：大点 ${majors.length}，小点 ${leaves.length}`);
}

const queryCells = [];
for (const point of leaves) {
  for (const sourceEntry of sources) {
    for (const intent of intents) {
      const queryText = `"${point.title}" "高中${point.subject_name}" ${intent.phrase}`;
      queryCells.push({
        id: `methodology-query-${shortHash(`${MATRIX_VERSION}|${point.id}|${sourceEntry.id}|${intent.id}`)}`,
        matrix_version: MATRIX_VERSION,
        source_registry_version: SOURCE_REGISTRY_VERSION,
        topic_id: point.id,
        knowledge_node_id: point.knowledge_node_id,
        subject: point.subject,
        grade: point.grade,
        source_registry_id: sourceEntry.id,
        source_type: sourceEntry.type,
        acquisition_mode: sourceEntry.acquisitionMode,
        intent: intent.id,
        query_intent: intent.id,
        window_from: WINDOW_FROM,
        window_to: WINDOW_TO,
        query_text: queryText,
        applicability_status: "applicable",
        not_applicable_reason: null,
        required_depth: sourceEntry.requiredDepth,
        status: "expected",
      });
    }
  }
}
if (queryCells.length !== 8_154) {
  throw new Error(`查询矩阵数量漂移：${queryCells.length}`);
}

mkdirSync(outputDirectory, { recursive: true });
writeJsonLinesAtomic(path.join(outputDirectory, "knowledge-points.jsonl"), points);
writeJsonLinesAtomic(path.join(outputDirectory, "query-cells.jsonl"), queryCells);
const summary = {
  matrix_version: MATRIX_VERSION,
  source_registry_version: SOURCE_REGISTRY_VERSION,
  window_from: WINDOW_FROM,
  window_to: WINDOW_TO,
  subjects: route.SUBJECTS.length,
  major_topics: majors.length,
  leaf_topics: leaves.length,
  curated_major_topics: majors.filter((point) => point.curation_status === "curated").length,
  curated_leaf_topics: leaves.filter((point) => point.curation_status === "curated").length,
  fallback_leaf_topics: leaves.filter((point) => point.curation_status === "fallback_generated").length,
  source_lanes: sources.length,
  intents: intents.length,
  applicable_query_cells: queryCells.length,
  output_directory: outputDirectory,
};
writeJsonAtomic(path.join(outputDirectory, "summary.json"), summary);
console.log(JSON.stringify(summary, null, 2));

function extractKnowledgeRouteSource(html) {
  const start = html.indexOf("const SUBJECTS=");
  const end = html.indexOf("const PRODUCT_STAGE_IDS=");
  if (start < 0 || end <= start) throw new Error("正式产品知识路线标记缺失");
  return html.slice(start, end);
}

function gradeLabel(grade) {
  return { g1: "高一", g2: "高二", g3: "高三" }[grade];
}

function shortHash(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function writeJsonLinesAtomic(filePath, values) {
  const temporary = `${filePath}.tmp-${process.pid}`;
  writeFileSync(temporary, `${values.map((value) => JSON.stringify(value)).join("\n")}\n`, "utf8");
  renameSync(temporary, filePath);
}

function writeJsonAtomic(filePath, value) {
  const temporary = `${filePath}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(temporary, filePath);
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

function parseAsOf(value) {
  if (!value) return new Date();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T12:00:00+08:00`
    : value;
  const parsed = new Date(normalized);
  if (!Number.isFinite(parsed.getTime())) throw new Error(`--as-of 无效：${value}`);
  return parsed;
}

function shanghaiDate(value) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}
