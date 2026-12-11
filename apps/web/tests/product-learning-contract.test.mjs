import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const projectRoot = new URL("../", import.meta.url);

test("all nine G3 subjects render every circle node with direct zoom, drag, routes, and methodology detail", async () => {
  const [product, core, styles] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(
      new URL("public/product/product-learning-core.js", projectRoot),
      "utf8",
    ),
    readFile(
      new URL("public/product/product-learning.css", projectRoot),
      "utf8",
    ),
  ]);
  assert.match(product, /product-learning\.css/);
  assert.match(product, /g3-knowledge-graph-data\.js/);
  assert.match(product, /product-learning-core\.js/);
  assert.match(product, /window\.G3_KNOWLEDGE_GRAPH_DATA/);
  assert.match(product, /function g3GraphSubject/);
  assert.match(product, /function g3KnowledgeGraphHtml/);
  assert.match(product, /function graphNodeDetailHtml/);
  assert.match(product, /data-knowledge-graph/);
  assert.match(product, /data-graph-canvas/);
  assert.match(product, /<svg class="knowledge-map knowledge-map-canvas kg-canvas"/);
  assert.match(product, /<line class="kg-edge/);
  assert.match(product, /kg-edge--parent-order/);
  assert.match(product, /kg-edge--child-order/);
  assert.match(product, /function graphEdgeCoordinates\(from,to,directional\)/);
  assert.match(product, /const endOffset=graphNodeRadius\(to\)\+8/);
  assert.match(product, /父节点顺序/);
  assert.match(product, /子节点顺序/);
  assert.match(product, /kg-shell--nexus/);
  assert.match(product, /<circle class="kg-node__circle"/);
  assert.match(product, /data-graph-node-id=/);
  assert.match(product, /subject\.nodes\.map\(node=>graphNodeSvg/);
  assert.match(product, /data-graph-action="zoom-in"/);
  assert.match(product, /data-graph-action="zoom-out"/);
  assert.match(product, /data-graph-action="fit"/);
  assert.match(product, /data-graph-action="reset"/);
  assert.match(product, /aria-label="放大知识图谱"/);
  assert.match(product, /aria-label="缩小知识图谱"/);
  assert.match(product, /aria-label="复位知识图谱"/);
  assert.match(product, /大圆是父节点/);
  assert.match(product, /小圆是子节点/);
  assert.match(product, /父节点顺序/);
  assert.match(product, /子节点顺序/);
  assert.match(product, /function graphApprovedMethodologyItem/);
  assert.match(product, /recommendationStatus === "approved"/);
  assert.match(product, /已审核方法/);
  assert.match(product, /已批准教师资源/);
  assert.match(product, /data-graph-show-more/);
  assert.match(product, /按发布时间从新到旧/);
  assert.match(product, /候选知识图谱 · 待教研审核；方法与教师资源仅展示已批准项/);
  assert.match(product, /候选建议方法步骤（待教研审核）/);
  assert.match(product, /待审核候选只在内部审阅页可见/);
  assert.match(product, /高三数学知识点 × 题型路线/);
  assert.match(product, /高三\$\{esc\(state\.subject\)\}差异化学习路线/);
  assert.match(product, /const key=SUBJECT_CODES\[state\.subject\]/);
  assert.match(product, /function g3OrganizationLabel/);
  for (const code of [
    "math",
    "chinese",
    "english",
    "physics",
    "chemistry",
    "biology",
    "history",
    "geography",
    "politics",
  ]) {
    assert.match(product, new RegExp(`"${code}"`), `${code}缺少全学科图谱入口`);
  }
  assert.match(product, /\$\{knowledgeGraphHtml\(ex\.nodes\)\}/);
  assert.match(product, /\$\{knowledgeGraphHtml\(\[\]\)\}/);

  assert.match(core, /addEventListener\(\s*"wheel"/);
  assert.doesNotMatch(core, /if \(!event\.ctrlKey && !event\.metaKey\) return/);
  assert.match(core, /function applyGraphScaleAtPoint/);
  assert.match(core, /function nextGraphWheelScale/);
  assert.match(core, /if \(next === clampGraphScale\(current\)\) return/);
  assert.match(core, /target\?\.closest\("\[data-graph-viewport\]"\)/);
  assert.match(core, /addEventListener\("pointerdown"/);
  assert.match(core, /event\.button !== 0/);
  assert.match(core, /viewport\.scrollLeft/);
  assert.match(core, /event\.key === "ArrowLeft"/);
  assert.match(core, /event\.key === "ArrowRight"/);
  assert.match(core, /initializeKnowledgeGraphs/);
  assert.match(core, /ResizeObserver/);
  assert.match(core, /data-graph-fit-mode='true'/);

  assert.match(product, /\.\.\.complete,\.\.\.nodes/);
  assert.doesNotMatch(product, /nodes\.slice\(0,5\)/);
  assert.match(product, /MATH_ROUTE_PHASES/);
  assert.match(product, /KNOWLEDGE_SUBPOINTS/);
  assert.match(product, /SUBJECT_KNOWLEDGE_PATHS/);
  assert.match(product, /竞赛赛道待建设/);
  assert.match(product, /信息学不属于本轮普通高考九科候选图谱/);
  assert.doesNotMatch(
    product,
    /value=>value\+" · 路线已建立"/,
    "未建图学科不能被统一标成路线已建立",
  );
  for (const subject of ["语文", "英语", "物理", "化学", "生物", "历史", "地理", "思想政治", "信息学"]) {
    assert.match(product, new RegExp(`"${subject}"\\s*:`), `${subject}缺少完整学习路径`);
  }
  for (const grade of ["g1", "g2", "g3"]) {
    assert.match(product, new RegExp(`${grade}:"[^\"]+"\\.split`), `${grade}缺少学科节点`);
  }

  assert.match(styles, /\.kg-node--domain \.kg-node__circle/);
  assert.match(styles, /\.kg-node--root \.kg-node__circle/);
  assert.match(styles, /\.kg-edge--learning_sequence/);
  assert.match(styles, /\.kg-edge--parent-order/);
  assert.match(styles, /\.kg-edge--child-order/);
  assert.match(styles, /height:min\(32vh,295px\)/);
  assert.match(styles, /\.kg-detail-grid/);
  assert.match(styles, /\.kg-video-list/);
  assert.match(styles, /\.knowledge-map-viewport/);
  assert.match(styles, /overflow:auto/);

  const context = {};
  context.globalThis = context;
  vm.runInNewContext(core, context);
  const api = context.ProductLearningCore;
  assert.equal(api.clampGraphScale(9), 1.8);
  assert.equal(api.clampGraphScale(-2), 0.1);
  assert.equal(api.nextGraphScale(1.7, "in"), 1.8);
  assert.equal(api.nextGraphScale(0.2, "out"), 0.1);
  assert.ok(api.nextGraphWheelScale(1, -100) > 1);
  assert.ok(api.nextGraphWheelScale(1, -100) < 1.1);
  assert.ok(api.nextGraphWheelScale(1, 100) < 1);
  assert.ok(api.nextGraphWheelScale(1, 100) > 0.9);
  assert.equal(api.stageStateAt(null, 0), "available");
  assert.equal(api.stageStateAt(null, 1), "locked");

  const canvas = {
    dataset: { graphWidth: "1200", graphHeight: "900" },
    style: {},
  };
  const space = { style: {} };
  const viewport = {
    clientWidth: 800,
    clientHeight: 500,
    scrollLeft: 100,
    scrollTop: 50,
    getBoundingClientRect: () => ({
      left: 100,
      top: 50,
      width: 800,
      height: 500,
    }),
  };
  const label = { textContent: "" };
  const graph = {
    dataset: { graphScale: "1" },
    querySelector(selector) {
      return {
        "[data-graph-canvas]": canvas,
        "[data-graph-space]": space,
        "[data-graph-viewport]": viewport,
        "[data-graph-scale-label]": label,
      }[selector];
    },
  };
  assert.equal(api.applyGraphScaleAtPoint(graph, 1.2, 300, 200), 1.2);
  assert.equal(viewport.scrollLeft, 160);
  assert.equal(viewport.scrollTop, 90);
  assert.equal(label.textContent, "120%");

  canvas.dataset.graphWidth = "2230";
  canvas.dataset.graphHeight = "900";
  viewport.clientWidth = 340;
  viewport.clientHeight = 220;
  assert.equal(api.fitGraph(graph), 0.142);
  assert.equal(graph.dataset.graphFitMode, "true");
  assert.equal(space.style.width, "317px");
});

test("product stages use remediation cycles, sequential locks, and D1 evidence", async () => {
  const [product, route, remediationService, learningCore, migration, twoStageMigration] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(
      new URL("app/api/learning-paths/progress/route.ts", projectRoot),
      "utf8",
    ),
    readFile(new URL("lib/remediation/service.ts", projectRoot), "utf8"),
    readFile(new URL("lib/product-learning.ts", projectRoot), "utf8"),
    readFile(
      new URL("drizzle/0046_stage_0_5_remediation_loop.sql", projectRoot),
      "utf8",
    ),
    readFile(
      new URL("drizzle/0049_two_stage_remediation_assessment.sql", projectRoot),
      "utf8",
    ),
  ]);
  assert.match(product, /\/api\/learning-paths\/progress/);
  assert.match(product, /data-stage-state=/);
  assert.match(product, /disabled/);
  assert.match(product, /aria-disabled=/);
  assert.match(product, /function stageGateHtml/);
  assert.match(product, /function completeLearningStage/);
  assert.match(product, /paperId:runtime\.paper\?\.id/);
  assert.match(product, /studyPlanId:activatePlan\.dataset\.activatePlan/);
  assert.match(product, /selectedFindingKeys/);
  assert.match(product, /remediationAttemptForm/);
  assert.match(product, /data-remediation-exercise-id=/);
  assert.match(product, /data-remediation-result role="status" tabindex="-1"/);
  assert.match(product, /function renderCurrentPreservingViewport\(\)\{const left=window\.scrollX,top=window\.scrollY;renderCurrent\(\);window\.scrollTo\(\{left,top,behavior:"auto"\}\)\}/);
  assert.match(product, /const render=options\.preserveViewport\?renderCurrentPreservingViewport:renderCurrent/);
  assert.equal(product.match(/\{preserveViewport:true\}/g)?.length, 1);
  assert.match(product, /if\(submitted\)focusRemediationResult\(exerciseId\)/);
  assert.match(product, /result\.focus\(\{preventScroll:true\}\)/);
  assert.match(product, /syncRuntimeChrome\(\);window\.scrollTo\(0,0\);return/);
  assert.match(product, /data-demo-master-target/);
  assert.match(product, /remediationMockForm/);
  assert.match(product, /remediationFullExamForm/);
  assert.match(product, /cycle\?\.assessmentStage==="finished"\?mocks\[0\]\|\|null:null/);
  assert.match(product, /multiple_choice/);
  assert.match(product, /type="checkbox"/);
  assert.match(product, /data-answer-part=/);
  assert.match(product, /collectRemediationAnswers/);
  assert.match(product, /\/api\/remediation\/full-exams\/\$\{encodeURIComponent\(form\.dataset\.fullExamId\)\}\/submissions/);
  assert.match(product, /19 题、150 分完整结构卷/);
  assert.doesNotMatch(product, /localStorage[^\n]*completedStage/i);

  assert.match(route, /payload\.action !== "complete_stage"/);
  assert.match(route, /requested\.status !== "available"/);
  assert.match(route, /eq\(paperAnalyses\.parseVersion, paper\.currentParseVersion\)/);
  assert.match(route, /eq\(remediationCycles\.studyPlanId, plan\.id\)/);
  assert.match(route, /target\.status === "demo_mastered"/);
  assert.match(route, /eq\(remediationFullExamSubmissions\.allCorrect, true\)/);
  assert.match(route, /mode: "demo_targets_completed"/);
  assert.match(route, /mode: "demo_full_exam_all_correct"/);
  assert.match(route, /formalMastery: false/);
  assert.match(route, /db\.batch\(\[/);
  assert.match(route, /completionMode: "self_reported_navigation"/);
  assert.match(remediationService, /owned\.target\.status !== "current"/);
  assert.match(remediationService, /nextAllowedTier/);
  assert.match(remediationService, /demoMasteryEligibility/);
  assert.match(remediationService, /wrongTargetIds/);
  assert.match(remediationService, /nextCycleId/);
  assert.match(migration, /CREATE TABLE `remediation_cycles`/);
  assert.match(migration, /CREATE TABLE `remediation_targets`/);
  assert.match(migration, /CREATE TABLE `remediation_target_attempts`/);
  assert.match(migration, /CREATE TABLE `remediation_mock_exams`/);
  assert.match(twoStageMigration, /CREATE TABLE `remediation_full_exams`/);
  assert.match(twoStageMigration, /CREATE TABLE `remediation_full_exam_submissions`/);
  assert.match(twoStageMigration, /'single_choice'/);
  assert.match(twoStageMigration, /'multiple_choice'/);
  assert.match(twoStageMigration, /'fill_blank'/);
  assert.match(twoStageMigration, /'solution'/);
  assert.match(learningCore, /completedStagePrefix/);
  assert.match(learningCore, /"step-1"[\s\S]*"step-5"/);
});

test("catalog isolates content by exact grade before high-school expansion", async () => {
  const source = await readFile(
    new URL("app/api/catalog/route.ts", projectRoot),
    "utf8",
  );
  assert.match(source, /"高一", "高二", "高三"/);
  assert.match(source, /eq\(knowledgeNodes\.grade, grade\)/);
  assert.doesNotMatch(source, /shared_phase1_unit/);
});
