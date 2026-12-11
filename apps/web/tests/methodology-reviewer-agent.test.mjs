import assert from "node:assert/strict";
import test from "node:test";

import {
  REVIEWER_AGENT_VERSION,
  buildIndependentReviewPrompt,
  compareMethodologyClaims,
  runReviewerAgent,
} from "../../../scripts/methodology-agents/reviewer-agent.mjs";

const RAW_EVIDENCE = [
  {
    id: "evidence-video-1",
    title: "公开课例：先辨条件，再按步骤求解",
    publicSummary: "例题展示了条件识别、分步求解和反查限制。",
  },
];

const KNOWLEDGE_NODES = [
  {
    id: "math-function-domain",
    subject: "math",
    name: "函数定义域",
  },
];

const METHOD_A = {
  claims: [
    {
      id: "claim-condition-first",
      statement: "先识别定义域条件，再执行代数步骤。",
      evidenceReferences: ["evidence-video-1"],
    },
  ],
  steps: [
    {
      order: 1,
      action: "列出题目中的定义域约束。",
      evidenceReferences: ["evidence-video-1"],
    },
    {
      order: 2,
      action: "在约束内完成化简并反查。",
      evidenceReferences: ["evidence-video-1"],
    },
  ],
  applicability: ["含根式、分式或对数条件的函数题"],
  limitations: ["不能跳过原式定义域复核"],
  evidenceReferences: ["evidence-video-1"],
};

const METHOD_B = {
  claims: [
    {
      id: "claim-transform-first",
      statement: "先做代数变形，再补充定义域条件。",
      evidenceReferences: ["evidence-video-1"],
    },
  ],
  steps: [
    {
      order: 1,
      action: "先完成代数化简。",
      evidenceReferences: ["evidence-video-1"],
    },
    {
      order: 2,
      action: "最后补查定义域。",
      evidenceReferences: ["evidence-video-1"],
    },
  ],
  applicability: ["一般函数题"],
  limitations: ["可能引入增根"],
  evidenceReferences: ["evidence-video-1"],
};

function methodWithEvidence(method, evidenceId) {
  return JSON.parse(
    JSON.stringify(method).replaceAll("evidence-video-1", evidenceId),
  );
}

test("first reviewer prompt and adapter request are independent of upstream outputs", async () => {
  const extractorSentinel = "UPSTREAM_EXTRACTOR_SENTINEL";
  const fusionSentinel = "UPSTREAM_FUSION_SENTINEL";
  const input = {
    rawEvidence: RAW_EVIDENCE,
    knowledgeNodes: KNOWLEDGE_NODES,
    subject: "math",
    extractorOutputs: [{
      ...METHOD_A,
      privateMarker: extractorSentinel,
    }],
    fusionOutput: {
      ...METHOD_A,
      privateMarker: fusionSentinel,
    },
  };

  const prompt = buildIndependentReviewPrompt(input);
  assert.doesNotMatch(prompt, new RegExp(extractorSentinel));
  assert.doesNotMatch(prompt, new RegExp(fusionSentinel));
  assert.match(prompt, /raw evidence and knowledge nodes only/i);
  assert.match(prompt, /Do not impersonate a teacher/i);

  const requests = [];
  const result = await runReviewerAgent({
    input,
    generateIndependent: async (request) => {
      requests.push(request);
      return METHOD_A;
    },
  });

  assert.equal(result.status, "candidate_academic_review_required");
  assert.equal(result.agreement_status, "consistent");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].phase, "independent_review");
  assert.deepEqual(requests[0].input.rawEvidence, RAW_EVIDENCE);
  assert.deepEqual(requests[0].input.knowledgeNodes, KNOWLEDGE_NODES);
  assert.equal("extractorOutputs" in requests[0].input, false);
  assert.equal("fusionOutput" in requests[0].input, false);
  assert.doesNotMatch(JSON.stringify(requests[0]), new RegExp(extractorSentinel));
  assert.doesNotMatch(JSON.stringify(requests[0]), new RegExp(fusionSentinel));
});

test("matching claims, steps, conditions, limitations, and evidence create a consistent pending candidate", async () => {
  const comparison = compareMethodologyClaims({
    extractorOutputs: [METHOD_A],
    fusionOutput: METHOD_A,
    independentOutput: METHOD_A,
  });
  assert.equal(comparison.status, "consistent");
  assert.equal(comparison.consistent, true);
  for (const dimension of [
    "claims",
    "steps",
    "applicability",
    "limitations",
    "evidenceReferences",
  ]) {
    assert.equal(comparison.dimensions[dimension].consistent, true);
  }

  let extractorConsultations = 0;
  let fusionConsultations = 0;
  const result = await runReviewerAgent({
    input: {
      rawEvidence: RAW_EVIDENCE,
      knowledgeNodes: KNOWLEDGE_NODES,
      extractorOutputs: [METHOD_A],
      fusionOutput: METHOD_A,
    },
    generateIndependent: async () => METHOD_A,
    consultExtractor: async () => {
      extractorConsultations += 1;
      return [METHOD_A];
    },
    consultFusion: async () => {
      fusionConsultations += 1;
      return METHOD_A;
    },
  });

  assert.equal(result.agentVersion, REVIEWER_AGENT_VERSION);
  assert.equal(result.status, "candidate_academic_review_required");
  assert.equal(result.agreement_status, "consistent");
  assert.equal(result.decision, "candidate_academic_review_required");
  assert.deepEqual(result.candidate.claims, METHOD_A.claims);
  assert.deepEqual(result.candidate.steps, METHOD_A.steps);
  assert.equal(
    result.candidate.style_policy,
    "method_structure_without_identity_or_voice_imitation",
  );
  assert.equal(result.resolution, "direct_independent_agreement");
  assert.equal(result.discussion_rounds_used, 0);
  assert.equal(result.human_review_required, false);
  assert.equal(result.automatic_approval, false);
  assert.equal(result.recommendation_status, "pending_review");
  assert.equal(extractorConsultations, 0);
  assert.equal(fusionConsultations, 0);
});

test("comparison reads extractor videos[].methodology_candidates and fusion fusedMethod contracts", () => {
  const extractorOutput = {
    status: "candidate_academic_review_required",
    style_policy: "method_structure_without_identity_or_voice_imitation",
    videos: [
      {
        inventory_event_id: "video-1",
        methodology_candidates: [
          {
            methodology_key: "condition_first",
            methodology_name: "先辨条件",
            steps: ["列约束", "求解后反查"],
            applicability: ["含定义域约束的函数题"],
            limitations: ["不能跳过原式复核"],
            evidence_refs: ["evidence-video-1"],
          },
        ],
      },
    ],
  };
  const fusionOutput = {
    status: "candidate_academic_review_required",
    style_policy: "method_structure_without_identity_or_voice_imitation",
    reviewDisposition: "academic_review_required",
    teacherAssessments: [],
    fusedMethod: {
      invariantCore: [
        {
          claim: "先识别定义域条件，再执行代数步骤。",
          evidenceRefs: ["evidence-video-1"],
          teacherRefs: ["teacher-1"],
        },
      ],
      conditionalBranches: [
        {
          when: "题目含有定义域约束",
          thenSteps: ["先列约束"],
          evidenceRefs: ["evidence-video-1"],
          teacherRefs: ["teacher-1"],
        },
      ],
      steps: [
        {
          sequence: 1,
          action: "列出约束并在求解后反查",
          evidenceRefs: ["evidence-video-1"],
          teacherRefs: ["teacher-1"],
        },
      ],
      selectionMatrix: [],
      selfChecks: [],
      commonErrors: [],
      counterexamples: [
        {
          case: "忽略原式定义域",
          whyMethodFails: "可能保留无效解",
          adjustment: "代回原式复核",
          evidenceRefs: ["evidence-video-1"],
          teacherRefs: ["teacher-1"],
        },
      ],
      teacherAttributions: [],
    },
  };
  const independentOutput = {
    status: "candidate_academic_review_required",
    style_policy: "method_structure_without_identity_or_voice_imitation",
    claims: fusionOutput.fusedMethod.invariantCore,
    steps: fusionOutput.fusedMethod.steps,
    applicability: fusionOutput.fusedMethod.conditionalBranches,
    limitations: fusionOutput.fusedMethod.counterexamples,
    evidenceReferences: ["evidence-video-1"],
  };

  const comparison = compareMethodologyClaims({
    extractorOutputs: [extractorOutput],
    fusionOutput,
    independentOutput,
  });

  assert.equal(comparison.status, "consistent");
  assert.equal(comparison.consistent, true);
  assert.equal(comparison.normalized_views.extractors.claims.length, 1);
  assert.equal(comparison.normalized_views.fusion.claims.length, 1);
  assert.equal(comparison.normalized_views.fusion.steps.length, 1);
  assert.deepEqual(
    comparison.extractor_support.unsupported_fusion_evidence_references,
    [],
  );
});

test("a bounded discussion can converge when upstream agents revise to the independent evidence-grounded view", async () => {
  const extractorRequests = [];
  const fusionRequests = [];
  const result = await runReviewerAgent({
    input: {
      rawEvidence: RAW_EVIDENCE,
      knowledgeNodes: KNOWLEDGE_NODES,
      extractorOutputs: [METHOD_A],
      fusionOutput: METHOD_A,
    },
    generateIndependent: async () => METHOD_B,
    consultExtractor: async (request) => {
      extractorRequests.push(request);
      return {
        extractorOutputs: [METHOD_B],
        changes: ["按原始证据修正了步骤顺序"],
      };
    },
    consultFusion: async (request) => {
      fusionRequests.push(request);
      return {
        fusionOutput: METHOD_B,
        changes: ["采用修正后的证据化步骤"],
      };
    },
    maxDiscussionRounds: 2,
  });

  assert.equal(result.status, "candidate_academic_review_required");
  assert.equal(result.agreement_status, "resolved_after_discussion");
  assert.equal(result.resolution, "bounded_discussion_converged");
  assert.equal(result.discussion_rounds_used, 1);
  assert.equal(result.human_review_required, false);
  assert.equal(result.automatic_approval, false);
  assert.deepEqual(result.candidate.claims, METHOD_B.claims);
  assert.deepEqual(result.candidate.steps, METHOD_B.steps);
  assert.equal(extractorRequests.length, 1);
  assert.equal(fusionRequests.length, 1);
  assert.equal(result.discussion[0].round, 1);
  assert.ok(
    result.discussion[0].extractor.changed_dimensions.includes("claims"),
  );
  assert.ok(result.discussion[0].fusion.changed_dimensions.includes("steps"));
  assert.deepEqual(
    result.discussion[0].extractor.evidence_references,
    ["evidence-video-1"],
  );
  assert.equal(result.discussion[0].comparison_after.consistent, true);
});

test("three agents cannot manufacture the same evidence reference and call it consensus", async () => {
  const fabricated = methodWithEvidence(METHOD_A, "fabricated-evidence");
  const result = await runReviewerAgent({
    input: {
      rawEvidence: RAW_EVIDENCE,
      knowledgeNodes: KNOWLEDGE_NODES,
      extractorOutputs: [fabricated],
      fusionOutput: fabricated,
    },
    generateIndependent: async () => fabricated,
    maxDiscussionRounds: 1,
  });

  assert.equal(result.status, "human_review_required");
  assert.equal(result.agreement_status, "unresolved");
  assert.equal(result.candidate, null);
  assert.ok(result.comparison.disagreements.some(
    (item) => item.kind === "evidence_reference_not_in_raw_evidence",
  ));
  assert.deepEqual(
    result.comparison.safety.unknown_raw_evidence_references.fusion,
    ["fabricated-evidence"],
  );
});

test("discussion revisions failing extractor or fusion contracts are rejected", async () => {
  const rejectMethodB = async (candidate) => {
    const invalid = JSON.stringify(candidate).includes("先完成代数化简");
    return invalid
      ? { ok: false, errors: ["synthetic contract rejection"] }
      : { ok: true, errors: [] };
  };
  const result = await runReviewerAgent({
    input: {
      rawEvidence: RAW_EVIDENCE,
      knowledgeNodes: KNOWLEDGE_NODES,
      extractorOutputs: [METHOD_A],
      fusionOutput: METHOD_A,
    },
    generateIndependent: async () => METHOD_B,
    consultExtractor: async () => ({ extractorOutputs: [METHOD_B] }),
    consultFusion: async () => ({ fusionOutput: METHOD_B }),
    validateExtractorOutputs: rejectMethodB,
    validateFusionOutput: rejectMethodB,
    maxDiscussionRounds: 1,
  });

  assert.equal(result.status, "human_review_required");
  assert.equal(result.agreement_status, "unresolved");
  assert.equal(
    result.discussion[0].extractor.error.name,
    "DiscussionContractValidationError",
  );
  assert.equal(
    result.discussion[0].fusion.error.name,
    "DiscussionContractValidationError",
  );
  assert.deepEqual(result.discussion[0].extractor.changed_dimensions, []);
  assert.deepEqual(result.discussion[0].fusion.changed_dimensions, []);
});

test("discussion limit leaves disagreement unresolved and requires human review without voting or approval", async () => {
  let independentCalls = 0;
  let extractorCalls = 0;
  let fusionCalls = 0;
  const result = await runReviewerAgent({
    input: {
      rawEvidence: RAW_EVIDENCE,
      knowledgeNodes: KNOWLEDGE_NODES,
      extractorOutputs: [METHOD_A],
      fusionOutput: METHOD_A,
    },
    generateIndependent: async () => {
      independentCalls += 1;
      return METHOD_B;
    },
    consultExtractor: async () => {
      extractorCalls += 1;
      return {
        extractorOutputs: [METHOD_A],
        changes: [],
      };
    },
    consultFusion: async () => {
      fusionCalls += 1;
      return {
        fusionOutput: METHOD_A,
        changes: [],
      };
    },
    maxDiscussionRounds: 2,
  });

  assert.equal(result.status, "human_review_required");
  assert.equal(result.agreement_status, "unresolved");
  assert.equal(result.decision, "human_review_required");
  assert.equal(result.human_review_required, true);
  assert.equal(result.candidate, null);
  assert.equal(result.automatic_approval, false);
  assert.equal(result.recommendation_status, "pending_review");
  assert.equal(result.resolution, "discussion_limit_reached");
  assert.equal(result.discussion_rounds_used, 2);
  assert.equal(result.discussion.length, 2);
  assert.equal(extractorCalls, 2);
  assert.equal(fusionCalls, 2);
  assert.equal(independentCalls, 3);
  assert.ok(result.comparison.disagreements.length > 0);
  assert.equal(
    result.safety.majority_vote_resolution,
    "prohibited",
  );
});
