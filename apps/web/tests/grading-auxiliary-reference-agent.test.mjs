import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeAuxiliaryGradingReferences,
  GRADING_AUXILIARY_REFERENCE_AGENT_VERSION,
} from "../lib/grading-auxiliary-reference-agent.ts";

function lead(overrides = {}) {
  return {
    id: "lead-a",
    regionCode: "CN-33",
    examYear: 2026,
    subject: "math",
    sourceTier: "school_or_teaching_research",
    publisher: "学校甲",
    artifactType: "step_scoring_example",
    regionClaimStrength: "explicit_region_and_exam",
    verificationStatus: "content_excerpt_verified",
    candidateSignals: ["stepwise_partial_credit"],
    ...overrides,
  };
}

test("auxiliary grading agent creates research-only hypotheses from cross-source evidence", () => {
  const result = analyzeAuxiliaryGradingReferences({
    regionCode: "CN-33",
    examYear: 2026,
    subject: "math",
    leads: [
      lead(),
      lead({
        id: "lead-b",
        publisher: "题库乙",
        sourceTier: "commercial_question_bank",
        regionClaimStrength: "paper_label_only",
      }),
    ],
  });

  assert.equal(result.agentVersion, GRADING_AUXILIARY_REFERENCE_AGENT_VERSION);
  assert.equal(result.status, "candidate_hypothesis");
  assert.deepEqual(result.candidateRegionalHypotheses, ["stepwise_partial_credit"]);
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.requiresOfficialCorroboration, true);
  assert.equal(result.productEligible, false);
  assert.equal(result.formalScoringAuthority, false);
  assert.equal(result.mayAffectFormalScoring, false);
});

test("one commercial question-bank lead cannot become a regional style", () => {
  const result = analyzeAuxiliaryGradingReferences({
    regionCode: "CN-33",
    examYear: 2026,
    subject: "math",
    leads: [
      lead({
        sourceTier: "commercial_question_bank",
        regionClaimStrength: "paper_label_only",
      }),
    ],
  });

  assert.equal(result.status, "insufficient_cross_source_evidence");
  assert.deepEqual(result.candidateRegionalHypotheses, []);
  assert.match(result.warnings.join(" "), /question_bank_labels_do_not_prove/u);
});

test("community-only and unverified claims remain excluded from hypotheses", () => {
  const result = analyzeAuxiliaryGradingReferences({
    regionCode: "CN-33",
    examYear: 2026,
    subject: "math",
    leads: [
      lead({
        sourceTier: "community",
        publisher: "创作者甲",
      }),
      lead({
        id: "lead-b",
        sourceTier: "community",
        publisher: "创作者乙",
      }),
      lead({
        id: "lead-c",
        publisher: "文档平台丙",
        verificationStatus: "unverified_claim",
      }),
    ],
  });

  assert.equal(result.status, "insufficient_cross_source_evidence");
  assert.deepEqual(result.candidateRegionalHypotheses, []);
  assert.deepEqual(result.excludedSourceIds, ["lead-c"]);
});

test("auxiliary grading agent rejects invalid scope and signal tokens", () => {
  assert.throws(
    () =>
      analyzeAuxiliaryGradingReferences({
        regionCode: "浙江",
        examYear: 2026,
        subject: "math",
        leads: [],
      }),
    /invalid auxiliary grading region code/u,
  );
  assert.throws(
    () =>
      analyzeAuxiliaryGradingReferences({
        regionCode: "CN-33",
        examYear: 2026,
        subject: "math",
        leads: [lead({ candidateSignals: ["不是 token"] })],
      }),
    /invalid auxiliary grading signal/u,
  );
});
