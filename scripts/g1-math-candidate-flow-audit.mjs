import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  routeData: "data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json",
  migration: "apps/web/drizzle/0062_g1_math_candidate_path.sql",
  schema: "apps/web/db/schema.ts",
  agent: "apps/web/lib/g1-math-path-agent.ts",
  api: "apps/web/app/api/g1-math/path/route.ts",
  learningRecordsApi: "apps/web/app/api/learning-records/route.ts",
  product: "apps/web/public/product/index.html",
  productCore: "apps/web/public/product/product-learning-core.js",
  productCss: "apps/web/public/product/product-learning.css",
  contentTest: "apps/web/tests/g1-math-candidate-route-contract.test.mjs",
  apiTest: "apps/web/tests/g1-math-path-contract.test.mjs",
  uiTest: "apps/web/tests/g1-math-product-ui-contract.test.mjs",
  learningRecordsTest: "apps/web/tests/learning-records-g1-contract.test.mjs",
};

const textByKey = Object.fromEntries(
  Object.entries(paths).map(([key, path]) => [key, read(path)]),
);
const route = parseJson(textByKey.routeData);

const checks = [
  check(
    "official_scope_candidate_package",
    route?.themes?.length === 5 &&
      route?.units?.length === 14 &&
      route?.governance?.academicReviewStatus === "pending_academic_review" &&
      route?.governance?.productEligible === false &&
      route?.governance?.formalCourse === false &&
      route?.governance?.masteryConclusion === false,
    "5 主题、14 单元齐全，并保持待学术审核、非正式课程、非掌握结论。",
  ),
  check(
    "candidate_content_complete",
    Array.isArray(route?.units) && route.units.every((unit) =>
      Array.isArray(unit.learningObjectives) && unit.learningObjectives.length > 0 &&
      Array.isArray(unit.methodSteps) && unit.methodSteps.length > 0 &&
      unit.originalExample?.prompt &&
      Array.isArray(unit.practiceDrafts) && unit.practiceDrafts.length === 3 &&
      unit.practiceDrafts.every((item) => item.prompt && item.answer && item.productEligible === false),
    ),
    "每个节点都有候选目标、方法、原创例题与三层练习；全部不可直接发布。",
  ),
  check(
    "database_and_tenant_boundary",
    hasAll(textByKey.migration, [
      "g1_math_programs",
      "g1_math_inventory_snapshots",
      "g1_math_node_progress",
      "g1_math_path_cycles",
      "g1_math_assessment_snapshots",
      "g1_math_assessment_submissions",
      "g1_math_agent_runs",
      "g1_math_content_gaps",
      "ownership mismatch",
      "append-only",
      "product_eligible`=0",
      "formal_mastery`=0",
    ]) && hasAll(textByKey.schema, [
      "g1MathPrograms",
      "g1MathInventorySnapshots",
      "g1MathNodeProgress",
      "g1MathPathCycles",
      "g1MathAssessmentSnapshots",
      "g1MathAssessmentSubmissions",
      "g1MathAgentRuns",
      "g1MathContentGaps",
    ]),
    "0062 与 Drizzle schema 覆盖盘点、节点进度、循环、题目快照、提交、Agent 和缺口队列。",
  ),
  check(
    "path_agent_and_adaptive_threshold",
    hasAll(textByKey.agent, [
      "deriveG1AccuracyThresholdPolicy",
      "buildG1Assessment",
      "gradeG1Assessment",
      "passesAdaptiveExit",
      "allNodesBridgeReady",
      "server_snapshot_exact_v1",
      "standardBasis",
      "formalMastery: false",
    ]) && /Math\.min\(88, Math\.max\(75,/.test(textByKey.agent),
    "候选路径 Agent 使用 75%–88% 自适应范围、服务端快照判题和候选高三桥接。",
  ),
  check(
    "api_complete_and_session_scoped",
    hasAll(textByKey.api, [
      'case "save_inventory"',
      'case "choose_path"',
      'case "submit_assessment"',
      'case "continue_to_g3"',
      "getOrCreateDemoSession",
      "loadOwnedProgram",
      "RouteSnapshotMismatchError",
      'code = "route_snapshot_mismatch"',
      "assertCurrentRouteDigest",
      "loadProductGradingContext",
      "gradingContextForAi",
      "formalScoring: false",
      "rejectClientGradingClaims",
      "g1_new_learning",
      "g1_mastery_check",
      "learningRoundEvents",
      "candidate_preview",
      "productEligible: false",
      "formalMastery: false",
    ]) && !/payload\.(accuracy|accuracyBps|correctCount|passed|score)\s*[?!=<>]/.test(textByKey.api),
    "GET/四动作 POST、会话所有权、逐轮学习包及客户端判分字段拒绝均已接入。",
  ),
  check(
    "learning_round_packages_are_replayable",
    hasAll(textByKey.product, [
      "refreshLearningRecords",
      "isMvpSlice()||isG1MathSlice()",
      "roundG1DetailHtml",
      "冻结候选答案",
      "尚未提交，只显示本轮冻结题面",
    ]) && hasAll(textByKey.learningRecordsApi, [
      "loadG1CandidateDetail",
      "g1CandidateDetail",
      "studentAnswer",
      "candidateAnswer",
      "solutionSteps",
      "本轮尚未提交，只展示冻结题目，不展示候选答案、解析或补讲指导",
    ]) && textByKey.learningRecordsTest.length > 0,
    "高一轮次进入真实学习档案；旧轮可点开，提交前隐藏答案，提交后回看题目、作答、判定、解析与补讲。",
  ),
  check(
    "unsubmitted_answers_not_exposed",
    hasAll(textByKey.api, [
      "readAssessmentSnapshot",
      "expectedAnswer",
      "solutionSteps",
      "items:",
      "submitted: Boolean(submission)",
    ]) && /items:\s*items\.map\(/.test(textByKey.api),
    "未提交题目 DTO 经服务端清洗；答案和解析只在提交结果中返回。",
  ),
  check(
    "student_ui_complete_and_fail_closed",
    hasAll(textByKey.product, [
      "/api/g1-math/path",
      'action:"save_inventory"',
      'action:"choose_path"',
      'action:"submit_assessment"',
      'action:"continue_to_g3"',
      "继续新知识",
      "先检查旧知识",
      "学生端候选预览 · 尚未正式发布",
      'data-g1-product-eligible="false"',
      "非正式课程 · 非掌握结论",
      "全国通用候选回退",
      "不在浏览器中伪造正确率或掌握状态",
    ]) && hasAll(textByKey.productCore, [
      "G1_MATH_CANDIDATE_ROUTE_FALLBACK",
      "normalizeG1MathPathResponse",
      "productEligible: false",
      "formalMastery: false",
    ]) && hasAll(textByKey.productCss, [
      ".g1-theme-grid",
      ".g1-inventory-grid",
      ".g1-choice-grid",
      "@media(max-width:720px)",
    ]),
    "同页知识图、详情、盘点、双路径、测验反馈和窄屏布局已接入；失败时只显示安全空态。",
  ),
  check(
    "contract_tests_present",
    textByKey.contentTest.length > 0 && textByKey.apiTest.length > 0 && textByKey.uiTest.length > 0 && textByKey.learningRecordsTest.length > 0,
    "内容、API/数据库、学生端与学习档案均有独立合同测试文件。",
  ),
];

const failed = checks.filter((item) => !item.passed);
const report = {
  schemaVersion: "g1-math-candidate-flow-audit-v1",
  observedAt: new Date().toISOString(),
  gate: failed.length ? "BLOCKED" : "READY_FOR_CANDIDATE_DEMO",
  scope: "g1 / gaokao / math / nationwide-safe-fallback / 2026 candidate preview",
  checks,
  failedCount: failed.length,
  candidateBoundary: {
    academicReviewStatus: "pending_academic_review",
    productEligible: false,
    formalCourse: false,
    formalMastery: false,
    publicLaunchAccepted: false,
    regionalFormalScoringEnabled: false,
  },
  files: paths,
};

const jsonPath = resolve(root, "reports/g1-math-candidate-flow-audit-2026-08-28.json");
const markdownPath = resolve(root, "reports/g1-math-candidate-flow-audit-2026-08-28.md");
mkdirSync(dirname(jsonPath), { recursive: true });
writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(markdownPath, renderMarkdown(report));
console.log(JSON.stringify({ gate: report.gate, failedCount: report.failedCount, outputJson: relative(jsonPath), outputMarkdown: relative(markdownPath) }, null, 2));
if (failed.length) process.exitCode = 2;

function check(id, passed, note) {
  return { id, passed: Boolean(passed), note };
}

function read(path) {
  try { return readFileSync(resolve(root, path), "utf8"); } catch { return ""; }
}

function parseJson(value) {
  try { return JSON.parse(value); } catch { return null; }
}

function hasAll(value, tokens) {
  return tokens.every((token) => value.includes(token));
}

function relative(path) {
  return path.slice(root.length + 1).replaceAll("\\", "/");
}

function renderMarkdown(report) {
  const rows = report.checks
    .map((item) => `| ${item.id} | ${item.passed ? "PASS" : "BLOCKED"} | ${item.note} |`)
    .join("\n");
  return `# 高一数学候选学习闭环审计（2026-08-28）\n\n> gate=\`${report.gate}\`。这只判断本地候选 Demo 的工程闭环，不是正式课程、正式掌握、地方正式评分或公网验收。\n\n| 检查 | 状态 | 说明 |\n|---|---:|---|\n${rows}\n\n## 边界\n\n- 课程与题目：\`pending_academic_review\`，\`productEligible=false\`。\n- 学生状态：只保存自报和候选练习证据，\`formalMastery=false\`。\n- 地区：缺少正式证据时使用全国通用候选回退，不启用地方正式评分。\n- 公网上线：本审计不批准公网；仍需真实身份、云端 D1/R2、隐私、运维和人工验收。\n\n重跑命令：\`node scripts/g1-math-candidate-flow-audit.mjs\`。\n`;
}
