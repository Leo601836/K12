import assert from "node:assert/strict";
import test from "node:test";

import {
  allNodesBridgeReady,
  buildG1Assessment,
  deriveG1AccuracyThresholdPolicy,
  G1_NODE_COUNT,
  g1RoutePublicDto,
  gradeG1Assessment,
  planG1Cycle,
  readCompleteInventory,
  validateCandidateRoute,
} from "../lib/g1-math-path-agent.ts";

test("G1 candidate route exposes exactly 14 governed nodes without practice answers", () => {
  const route = g1RoutePublicDto();
  assert.equal(route.units.length, G1_NODE_COUNT);
  assert.equal(validateCandidateRoute().ready, true);
  assert.equal(route.governance.productEligible, false);
  assert.equal(route.governance.formalMastery, false);
  assert.equal(route.governance.humanReviewRequired, true);
  for (const unit of route.units) {
    assert.equal(unit.productEligible, false);
    assert.equal(unit.formalMastery, false);
    assert.ok(Array.isArray(unit.standardBasis.printedPages) && unit.standardBasis.printedPages.length > 0);
    assert.ok(Array.isArray(unit.standardBasis.pdfPages) && unit.standardBasis.pdfPages.length > 0);
    assert.ok(unit.practiceLevels.length === 3);
    assert.ok(unit.practiceLevels.every((practice) => !("answer" in practice) && !("solutionSteps" in practice)));
  }
});

test("inventory requires one learned/not-learned self-report for every node", () => {
  const route = g1RoutePublicDto();
  const states = route.units.map((unit, index) => ({ nodeId: unit.id, state: index < 4 ? "learned" : "not_learned" }));
  assert.equal(readCompleteInventory(states).length, 14);
  assert.throws(() => readCompleteInventory(states.slice(1)), /14/);
  assert.throws(() => readCompleteInventory([...states.slice(0, 13), states[0]]), /未知、遗漏或重复/);
  assert.throws(() => readCompleteInventory(states.map((state, index) => index ? state : { ...state, state: "mastered" })), /已学或未学/);
});

test("new-learning uses three levels while old-knowledge check uses one candidate item per learned node", () => {
  const route = g1RoutePublicDto();
  const progress = route.units.map((unit, index) => ({
    nodeId: unit.id,
    selfReportedState: index < 2 ? "learned" : "not_learned",
    progressStatus: index < 2 ? "self_reported_learned" : "needs_learning",
  }));
  const newPlan = planG1Cycle("continue_new", progress);
  assert.equal(newPlan.ready, true);
  assert.equal(newPlan.targetNodes.length, 1);
  const newAssessment = buildG1Assessment("cycle-new-1", "continue_new", newPlan.targetNodes.map((node) => node.id));
  assert.equal(newAssessment.ready, true);
  assert.deepEqual(newAssessment.items.map((item) => item.level), ["easy", "medium", "gaokao_candidate"]);

  const oldPlan = planG1Cycle("check_old", progress);
  assert.equal(oldPlan.ready, true);
  assert.equal(oldPlan.targetNodes.length, 2);
  const oldAssessment = buildG1Assessment("cycle-old-1", "check_old", oldPlan.targetNodes.map((node) => node.id));
  assert.equal(oldAssessment.ready, true);
  assert.equal(oldAssessment.items.length, 2);
  assert.ok(oldAssessment.items.every((item) => item.level === "gaokao_candidate"));
});

test("server snapshot alone determines strict pass/fail and rate-only evidence adapts within 75%-88%", () => {
  const route = g1RoutePublicDto();
  const assessment = buildG1Assessment("cycle-grade-1", "continue_new", [route.units[0].id]);
  assert.equal(assessment.ready, true);
  const defaultPolicy = deriveG1AccuracyThresholdPolicy([
    { roundId: "r1", correctRate: 90 },
    { roundId: "r2", correctRate: 88 },
  ]);
  assert.equal(defaultPolicy.mode, "default_insufficient_evidence");
  assert.equal(defaultPolicy.exitAccuracyBps, 8_000);
  const exact = assessment.items.map((item) => ({ itemId: item.id, answer: item.expectedAnswer }));
  const passed = gradeG1Assessment(assessment.items, exact, defaultPolicy);
  assert.equal(passed.passed, true);
  const twoOfThree = exact.map((answer, index) => index ? answer : { ...answer, answer: "错误答案" });
  const failed = gradeG1Assessment(assessment.items, twoOfThree, defaultPolicy);
  assert.equal(failed.accuracyBps, 6_667);
  assert.equal(failed.passed, false);

  const adaptive = deriveG1AccuracyThresholdPolicy([
    { roundId: "r1", correctRate: 80 },
    { roundId: "r2", correctRate: 84 },
    { roundId: "r3", correctRate: 88 },
  ]);
  assert.equal(adaptive.mode, "adaptive");
  assert.ok(adaptive.exitAccuracyBps >= 7_500 && adaptive.exitAccuracyBps <= 8_800);
  assert.equal(adaptive.formalMastery, false);
});

test("all-node completion only creates a candidate bridge, never mastery", () => {
  const route = g1RoutePublicDto();
  const progress = route.units.map((unit) => ({
    nodeId: unit.id,
    selfReportedState: "learned",
    progressStatus: "candidate_checked",
  }));
  assert.equal(allNodesBridgeReady(progress), true);
  assert.equal(allNodesBridgeReady(progress.slice(1)), false);
});
