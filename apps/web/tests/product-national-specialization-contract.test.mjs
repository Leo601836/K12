import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const projectRoot = new URL("../", import.meta.url);

test("student product offers nationwide region context with a non-formal fallback", async () => {
  const [product, core, context, contextRoute, catalogRoute] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("public/product/product-learning-core.js", projectRoot), "utf8"),
    readFile(new URL("lib/exam-context.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/exam-context/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/platform/catalog/route.ts", projectRoot), "utf8"),
  ]);

  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(core, sandbox);
  assert.equal(sandbox.ProductLearningCore.GAOKAO_REGIONS.length, 32);
  assert.equal(sandbox.ProductLearningCore.GAOKAO_REGIONS[0], "全国通用");
  for (const region of ["北京", "河南", "广东", "西藏", "新疆"]) {
    assert.ok(sandbox.ProductLearningCore.GAOKAO_REGIONS.includes(region));
  }

  assert.match(product, /region:"全国通用"/);
  assert.match(product, /syncSelectOptions\(\$\("regionSelect"\),REGIONS,state\.region/);
  assert.match(product, /\$\("regionSelect"\)\.disabled=false/);
  assert.doesNotMatch(product, /region:"河南"/);
  assert.doesNotMatch(product, /data\.set\("region","河南"\)/);
  assert.match(context, /mode: "default_standard_fallback"/);
  assert.match(context, /formal: false/);
  assert.match(context, /不替代本省当年官方评分细则/);
  assert.match(contextRoute, /const region = url\.searchParams\.get\("region"\) \?\? "全国通用"/);
  assert.match(contextRoute, /GAOKAO_REGION_NAMES\.has/);
  assert.match(catalogRoute, /return "全国通用"/);
  assert.doesNotMatch(catalogRoute, /grade === "g3" \? "河南"/);
});

test("G3 specialization persists programs and grades only server snapshots", async () => {
  const [route, migration, product, core] = await Promise.all([
    readFile(new URL("app/api/specialization/route.ts", projectRoot), "utf8"),
    readFile(new URL("drizzle/0053_g3_specialization_programs.sql", projectRoot), "utf8"),
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("public/product/product-learning-core.js", projectRoot), "utf8"),
  ]);

  for (const table of [
    "specializationPrograms",
    "specializationProgramTopics",
    "specializationAssessments",
    "specializationAssessmentItems",
  ]) {
    assert.match(route, new RegExp(`\\b${table}\\b`));
  }
  assert.match(route, /gradeMockSubmission\(/);
  assert.match(route, /expectedAnswer: item\.expectedAnswerSnapshot/);
  assert.match(route, /gradingSpecJson: item\.gradingSpecSnapshotJson/);
  assert.match(route, /readAssessmentAnswers\(payload\.answers/);
  assert.doesNotMatch(route, /payload\.topicResults/);
  assert.doesNotMatch(route, /readSpecializationTopicResults/);
  assert.match(route, /passesAdaptiveEntry\(/);
  assert.match(route, /passesAdaptiveExit\(/);
  assert.match(route, /thresholdPolicyJson: JSON\.stringify\(frozenThresholdPolicy\)/);
  assert.match(route, /formalMastery: false/);
  assert.match(route, /primaryStorage: "specialization_programs"/);
  assert.match(route, /primaryStorage: "specialization_assessments"/);

  assert.match(route, /remediationFullExamSubmissions/);
  assert.match(route, /eq\(remediationFullExamSubmissions\.maxPointsX100, 15_000\)/);
  assert.match(route, /sourceType: "remediation_full_exam_submission"/);
  assert.match(route, /entryEvidenceType: latestEvidence\.sourceType/);
  assert.match(route, /entryEvidenceId: latestEvidence\.sourceId/);
  assert.match(route, /entryEvidenceObservedAt: latestEvidence\.occurredAt/);
  assert.match(migration, /entry_evidence_type/);
  assert.match(migration, /entry_score_x100` > `entry_threshold_x100/);
  assert.match(migration, /accuracy_bps` > `exit_threshold_bps_snapshot/);

  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(core, sandbox);
  assert.equal(sandbox.ProductLearningCore.specializationPassed(4, 5, 8_000), false);
  assert.equal(sandbox.ProductLearningCore.specializationPassed(5, 5, 8_000), true);
  assert.equal(sandbox.ProductLearningCore.specializationPassed(3, 4, 7_500), false);
  assert.equal(sandbox.ProductLearningCore.specializationPassed(4, 4, 8_800), true);
  assert.deepEqual(
    [...sandbox.ProductLearningCore.splitSpecializationTopics("导数\n数列，概率\n导数")],
    ["导数", "数列", "概率"],
  );
  assert.match(product, /data-specialization-path="paper_loop"/);
  assert.match(product, /id="specializationStartForm"/);
  assert.match(product, /id="specializationAssessmentForm"/);
  assert.match(product, /assessmentId:assessment\.id,answers/);
  assert.match(product, /答案由服务端题目快照判定/);
  assert.doesNotMatch(product, /topicResults/);
});

test("learning archive exposes clickable round packages and owned drill-down", async () => {
  const [product, records] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("app/api/learning-records/route.ts", projectRoot), "utf8"),
  ]);
  assert.match(product, /function roundPackageHtml/);
  assert.match(product, /data-round-detail=/);
  assert.match(product, /function openRoundDetail/);
  assert.match(product, /\/api\/learning-records\?roundId=/);
  assert.match(product, /按轮次查看学习包/);
  assert.match(records, /requestedRoundId/);
  assert.match(records, /eq\(learningRounds\.sessionId, sessionContext\.session\.id\)/);
  assert.match(records, /\{ rounds, nextRoundCursor, selectedRound, records \}/);
  assert.match(records, /events: \(eventsByRound\.get/);
});
