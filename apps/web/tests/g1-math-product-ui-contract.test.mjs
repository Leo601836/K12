import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Script, createContext } from "node:vm";

const projectRoot = new URL("../", import.meta.url);

async function loadCore() {
  const source = await readFile(
    new URL("public/product/product-learning-core.js", projectRoot),
    "utf8",
  );
  const context = createContext({});
  new Script(source, { filename: "product-learning-core.js" }).runInContext(context);
  return context.ProductLearningCore;
}

test("G1 math candidate route stays scoped to g1 + gaokao + math and exposes 5 themes / 14 units", async () => {
  const core = await loadCore();
  assert.equal(core.isG1MathCandidateContext({ grade: "g1", track: "gaokao", subject: "math" }), true);
  assert.equal(core.isG1MathCandidateContext({ grade: "g1", track: "gaokao", subject: "数学" }), true);
  assert.equal(core.isG1MathCandidateContext({ grade: "g3", track: "gaokao", subject: "math" }), false);
  assert.equal(core.isG1MathCandidateContext({ grade: "g1", track: "competition", subject: "math" }), false);

  const normalized = core.normalizeG1MathPathResponse({});
  assert.equal(normalized.route.themes.length, 5);
  assert.equal(normalized.route.units.length, 14);
  assert.equal(normalized.route.candidatePreview, true);
  assert.equal(normalized.route.formalCourse, false);
  assert.equal(normalized.route.masteryConclusion, false);
  assert.equal(normalized.route.productEligible, false);
  assert.equal(Object.values(normalized.inventoryByNodeId).every((value) => value === "pending_confirmation"), true);
});

test("G1 math UI calls the agreed path contract and preserves candidate boundaries", async () => {
  const [source, css] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("public/product/product-learning.css", projectRoot), "utf8"),
  ]);

  assert.match(source, /\/api\/g1-math\/path/);
  for (const action of ["save_inventory", "choose_path", "submit_assessment", "continue_to_g3"]) {
    assert.match(source, new RegExp(`action:\\"${action}\\"`));
  }
  assert.match(source, /mode:g1Choice\.dataset\.g1PathChoice/);
  assert.match(source, /states=units\.map\(unit=>\(\{nodeId:unit\.id,state:/);
  assert.match(source, /answers=\[\.\.\.form\.querySelectorAll\("\[data-g1-item-id\]"\)\]/);
  assert.match(source, /继续新知识/);
  assert.match(source, /先检查旧知识/);
  assert.match(source, /data-g1-product-eligible="false"/);
  assert.match(source, /学生端候选预览 · 尚未正式发布/);
  assert.match(source, /待高中数学教研审核/);
  assert.match(source, /正式产品未开放/);
  assert.match(source, /审核前不作为正式课程/);
  assert.match(source, /不作正式掌握认定/);
  assert.match(source, /全国通用候选回退/);
  assert.match(source, /不是高考真题/);
  assert.match(source, /这不代表已经正式掌握/);
  assert.match(source, /program\?\.status===\"bridge_ready_candidate\"/);
  assert.match(source, /Array\.isArray\(unit\?\.practiceLevels\)\?unit\.practiceLevels/);
  assert.match(source, /items\.length&&!assessment\?\.submitted/);
  assert.match(source, /function g1AssessmentResultsHtml/);
  assert.match(source, /function g1GuidanceHtml/);
  assert.match(source, /function refreshLearningRecords/);
  assert.match(source, /学习状态已保存，但档案列表暂时无法刷新/);
  const g1RefreshSource = source.slice(
    source.indexOf("async function refreshG1MathPath"),
    source.indexOf("async function runG1PathAction"),
  );
  assert.match(g1RefreshSource, /finally\{[\s\S]*?await refreshLearningRecords\(\{failSoft:true\}\)/);
  assert.match(source, /beforeRound/);
  assert.match(source, /nextRoundCursor/);
  assert.match(source, /data-load-more-rounds/);
  assert.match(source, /加载更早轮次/);
  assert.match(source, /isMvpSlice\(\)\|\|isG1MathSlice\(\)/);
  assert.match(source, /function roundG1DetailHtml/);
  assert.match(source, /function roundG1TeachingHtml/);
  assert.match(source, /本轮冻结的知识讲解/);
  assert.match(source, /function roundPaperLoopDetailHtml/);
  assert.match(source, /本轮逐点讲解与分层练习/);
  assert.match(source, /function roundSpecializationDetailHtml/);
  assert.match(source, /专项最终检测/);
  assert.match(source, /冻结候选答案/);
  assert.match(source, /尚未提交，只显示本轮冻结题面/);
  assert.match(source, /result\.correct\?\"作答正确\":\"需要订正\"/);
  assert.match(css, /\.g1-theme-grid/);
  assert.match(css, /\.g1-boundary__pill/);
  assert.match(css, /\.g1-inventory-grid/);
  assert.match(css, /\.g1-choice-grid/);
  assert.match(css, /@media\(max-width:720px\)[\s\S]*\.g1-practice-grid,\.g1-choice-grid\{grid-template-columns:1fr\}/);

  const g1AssessmentRenderer = source.slice(
    source.indexOf("function g1AssessmentHtml"),
    source.indexOf("function g1AssessmentResultsHtml"),
  );
  assert.doesNotMatch(g1AssessmentRenderer, /expectedAnswer|correctAnswer|correctCount|score\s*=/);
  assert.match(source, /页面只展示返回结果，不在浏览器中伪造正确率或掌握状态/);
});

test("G1 response normalization merges server detail without allowing formal-course flags", async () => {
  const core = await loadCore();
  const normalized = core.normalizeG1MathPathResponse({
    route: {
      formalCourse: true,
      masteryConclusion: true,
      productEligible: true,
      themes: [{ id: "g1-math-theme-01-preparatory", title: "预备知识" }],
      units: [{
        id: "g1-math-required-01-sets",
        title: "集合",
        learningObjectives: ["候选目标"],
        originalExample: { prompt: "原创草案" },
        productEligible: true,
        formalMastery: true,
      }],
    },
    inventory: { states: [{ nodeId: "g1-math-required-01-sets", state: "learned" }] },
    gradingContext: { formalScoring: true, productUse: "formal_scoring" },
  });

  assert.deepEqual([...normalized.route.units[0].learningObjectives], ["候选目标"]);
  assert.equal(normalized.route.units[0].originalExample.prompt, "原创草案");
  assert.equal(normalized.inventoryByNodeId["g1-math-required-01-sets"], "learned");
  assert.equal(normalized.route.formalCourse, false);
  assert.equal(normalized.route.masteryConclusion, false);
  assert.equal(normalized.route.productEligible, false);
  assert.equal(normalized.route.units[0].productEligible, false);
  assert.equal(normalized.route.units[0].formalMastery, false);
  assert.equal(normalized.route.units[0].humanReviewRequired, true);
  assert.equal(normalized.gradingContext.formalScoring, false);
  assert.equal(normalized.gradingContext.productUse, "teaching_context_only");
});
