import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const projectRoot = new URL("../", import.meta.url);

test("knowledge graphs expose bounded zoom controls and keyboard or wheel input", async () => {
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
  assert.match(product, /product-learning-core\.js/);
  assert.match(product, /data-knowledge-graph/);
  assert.match(product, /data-graph-canvas/);
  assert.match(product, /data-graph-action="zoom-in"/);
  assert.match(product, /data-graph-action="zoom-out"/);
  assert.match(product, /data-graph-action="reset"/);
  assert.match(product, /aria-label="放大知识图谱"/);
  assert.match(product, /aria-label="缩小知识图谱"/);
  assert.match(product, /aria-label="复位知识图谱"/);
  assert.match(core, /addEventListener\(\s*"wheel"/);
  assert.match(core, /event\.key === "\+"/);
  assert.match(styles, /\.knowledge-map-viewport/);
  assert.match(styles, /overflow:auto/);

  const context = {};
  context.globalThis = context;
  vm.runInNewContext(core, context);
  const api = context.ProductLearningCore;
  assert.equal(api.clampGraphScale(9), 1.8);
  assert.equal(api.clampGraphScale(-2), 0.6);
  assert.equal(api.nextGraphScale(1.7, "in"), 1.8);
  assert.equal(api.nextGraphScale(0.7, "out"), 0.6);
  assert.equal(api.stageStateAt(null, 0), "available");
  assert.equal(api.stageStateAt(null, 1), "locked");
});

test("product stages use server progress, bound evidence, sequential locks, and D1 persistence", async () => {
  const [product, route, practiceRoute, learningCore, migration] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(
      new URL("app/api/learning-paths/progress/route.ts", projectRoot),
      "utf8",
    ),
    readFile(
      new URL("app/api/practice/attempts/route.ts", projectRoot),
      "utf8",
    ),
    readFile(new URL("lib/product-learning.ts", projectRoot), "utf8"),
    readFile(
      new URL("drizzle/0015_giant_ezekiel_stane.sql", projectRoot),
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
  assert.match(product, /studyPlanId:latestPlan\(\)\?\.id/);
  assert.doesNotMatch(product, /localStorage[^\n]*completedStage/i);

  assert.match(route, /payload\.action !== "complete_stage"/);
  assert.match(route, /requested\.status !== "available"/);
  assert.match(route, /eq\(attempts\.isCorrect, true\)/);
  assert.match(route, /eq\(paperAnalyses\.parseVersion, paper\.currentParseVersion\)/);
  assert.match(route, /eq\(productAttemptContexts\.studyPlanId, plan\.id\)/);
  assert.match(route, /gte\(attempts\.createdAt, plan\.completedAt!/);
  assert.match(route, /attempt\.evidenceType === "independent_retest"/);
  assert.match(route, /attempt\.hintLevel === 0/);
  assert.match(route, /db\.batch\(\[/);
  assert.match(route, /completionMode: "self_reported_navigation"/);
  assert.match(practiceRoute, /selectedPath\.grade !== published\.grade/);
  assert.match(practiceRoute, /eq\(studyPlans\.status, "completed"\)/);
  assert.match(practiceRoute, /eq\(paperAnalyses\.parseVersion, paperCases\.currentParseVersion\)/);
  assert.match(practiceRoute, /请先在当前试卷和计划下正确完成专项练习/);
  assert.match(practiceRoute, /db\.insert\(productAttemptContexts\)/);
  assert.match(migration, /CREATE TABLE `product_attempt_contexts`/);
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
