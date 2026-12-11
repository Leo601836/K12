import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMethodologyPipelinePlan,
  inspectMethodologyPipelineReadiness,
  normalizeMethodologyPipelineInput,
  runMethodologyAnalysisPipeline,
  supportsMethodSteps,
} from "../../../scripts/methodology-agent-pipeline.mjs";

function pipelineInput({ methodReady = false } = {}) {
  const teacherBatch = (name, suffix) => ({
    teacher: {
      suppliedName: name,
      resolvedDisplayName: `${name}高中数学`,
      identityStatus: "resolved",
    },
    inventoryEvents: [
      {
        id: `inventory-${suffix}`,
        native_content_id: `BV${suffix}`,
        canonical_url: `https://www.bilibili.com/video/BV${suffix}`,
        title: `${name}函数方法`,
        subjects: ["math"],
        track: "gaokao",
        priority_level: "highest",
        recommendation_status: "pending_review",
        grade_stages: ["g3"],
        revision_rounds: ["first_round"],
      },
    ],
    evidencePackets: [
      {
        id: `evidence-${suffix}`,
        inventory_event_id: `inventory-${suffix}`,
        type: methodReady ? "public_description" : "public_title",
        text:
          methodReady
            ? "先核对定义域，再分析单调区间，最后回代原式检查。"
            : `${name}函数方法`,
        source_url: `https://www.bilibili.com/video/BV${suffix}`,
        supports_method_steps: methodReady,
      },
    ],
  });
  return {
    subject: "math",
    knowledgeGraphReleaseId: "g3-all-subjects-candidate-v1",
    knowledgeNode: {
      id: "g3-math-functions",
      title: "函数",
    },
    teachers: [
      teacherBatch("一数", "one"),
      teacherBatch("赵礼显", "two"),
    ],
  };
}

test("method-supporting evidence requires both a suitable class and transcript rights", () => {
  assert.equal(
    supportsMethodSteps({
      type: "public_description",
      supports_method_steps: true,
    }),
    true,
  );
  assert.equal(
    supportsMethodSteps({
      type: "public_title",
      supports_method_steps: true,
    }),
    false,
  );
  assert.equal(
    supportsMethodSteps({
      type: "authorized_transcript_segment",
      supports_method_steps: true,
      authorized: false,
      rights_basis: "unknown",
    }),
    false,
  );
  assert.equal(
    supportsMethodSteps({
      type: "authorized_transcript_segment",
      supports_method_steps: true,
      authorized: true,
      rights_basis: "licensed",
    }),
    false,
  );
  assert.equal(
    supportsMethodSteps({
      type: "authorized_transcript_segment",
      supports_method_steps: true,
      authorized: true,
      rights_basis: "licensed",
      rights_class: "authorized_analysis",
    }),
    true,
  );
  assert.equal(
    supportsMethodSteps({
      type: "human_annotation",
      supports_method_steps: true,
      authorized: false,
      rights_basis: "unknown",
      rights_class: "authorized_analysis",
    }),
    false,
  );
});

test("metadata-only input produces a fail-closed plan without pretending to analyze", () => {
  const input = pipelineInput();
  const readiness = inspectMethodologyPipelineReadiness(input);
  assert.equal(readiness.totals.teachers, 2);
  assert.equal(readiness.totals.inventoryEvents, 2);
  assert.equal(readiness.totals.methodReadyInventoryEvents, 0);
  assert.equal(readiness.canExecuteMethodAnalysis, false);

  const plan = buildMethodologyPipelinePlan(input, {
    generatedAt: "2026-07-24T00:00:00.000Z",
  });
  assert.equal(plan.status, "human_review_required");
  assert.equal(plan.execution, "planned_not_run");
  assert.equal(plan.stylePolicy, "method_structure_without_identity_or_voice_imitation");
  assert.equal(plan.gaps[0].code, "no_method_supporting_evidence");
});

test("no-evidence execution stops before model and all three agents", async () => {
  let modelCalls = 0;
  let agentCalls = 0;
  const result = await runMethodologyAnalysisPipeline({
    input: pipelineInput(),
    generate: async () => {
      modelCalls += 1;
      throw new Error("must not run");
    },
    agents: {
      extractor: async () => {
        agentCalls += 1;
      },
      fusion: async () => {
        agentCalls += 1;
      },
      reviewer: async () => {
        agentCalls += 1;
      },
    },
  });
  assert.equal(result.execution, "stopped_before_model_call");
  assert.equal(result.status, "human_review_required");
  assert.equal(modelCalls, 0);
  assert.equal(agentCalls, 0);
});

test("ready input is orchestrated as extractor then fusion then independent reviewer", async () => {
  const stages = [];
  const extractorOutputs = [];
  const result = await runMethodologyAnalysisPipeline({
    input: pipelineInput({ methodReady: true }),
    generate: async () => {
      throw new Error("agent stubs own generation in this test");
    },
    agents: {
      extractor: async ({ input }) => {
        stages.push(`extractor:${input.teacher.suppliedName}`);
        const output = {
          status: "candidate_academic_review_required",
          teacher_supplied_name: input.teacher.suppliedName,
          videos: [],
        };
        extractorOutputs.push(output);
        return output;
      },
      fusion: async ({ input }) => {
        stages.push("fusion");
        assert.equal(input.extractionResults.length, 2);
        assert.deepEqual(
          new Set(
            input.extractionResults.map((row) => row.teacher_supplied_name),
          ),
          new Set(["一数", "赵礼显"]),
        );
        return {
          status: "candidate_academic_review_required",
          reviewDisposition: "academic_review_required",
          fusedMethod: { steps: [] },
        };
      },
      reviewer: async ({
        input,
        validateExtractorOutputs,
        validateFusionOutput,
      }) => {
        stages.push("reviewer");
        assert.equal(input.rawEvidence.length, 2);
        assert.equal(input.extractorOutputs.length, 2);
        assert.equal(input.fusionOutput.reviewDisposition, "academic_review_required");
        assert.equal(typeof validateExtractorOutputs, "function");
        assert.equal(typeof validateFusionOutput, "function");
        const extractorContract = await validateExtractorOutputs(
          input.extractorOutputs,
        );
        const fusionContract = await validateFusionOutput(
          input.fusionOutput,
          { extractorOutputs: input.extractorOutputs },
        );
        assert.equal(extractorContract.ok, false);
        assert.equal(fusionContract.ok, false);
        return {
          status: "candidate_academic_review_required",
          agreement_status: "consistent",
          human_review_required: false,
        };
      },
    },
  });

  assert.equal(stages.filter((stage) => stage.startsWith("extractor")).length, 2);
  assert.ok(stages.indexOf("fusion") > stages.findLastIndex(
    (stage) => stage.startsWith("extractor"),
  ));
  assert.ok(stages.indexOf("reviewer") > stages.indexOf("fusion"));
  assert.equal(result.execution, "three_agent_pipeline_completed");
  assert.equal(result.status, "candidate_academic_review_required");
  assert.equal(result.extractorOutputs.length, extractorOutputs.length);
  assert.equal(result.gaps.length, 0);
});

test("cross-teacher evidence references are rejected before execution", () => {
  const input = pipelineInput({ methodReady: true });
  input.teachers[0].evidencePackets[0].inventory_event_id = "inventory-two";
  assert.throws(
    () => normalizeMethodologyPipelineInput(input),
    /outside teacher batch/,
  );
});
