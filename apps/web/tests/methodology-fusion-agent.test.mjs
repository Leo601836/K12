import assert from "node:assert/strict";
import test from "node:test";

import {
  FUSION_AGENT_VERSION,
  FUSION_RESULT_SCHEMA_VERSION,
  FUSION_STYLE_POLICY,
  buildFusionPrompt,
  runFusionAgent,
  validateFusionResult,
} from "../../../scripts/methodology-agents/fusion-agent.mjs";

const FIXED_STATUS = "candidate_academic_review_required";

function extraction({
  id,
  teacherKey,
  suppliedName,
  evidenceId,
  claim,
  stance = "",
}) {
  return {
    id,
    subject: "math",
    knowledgeNodeId: "g3-math-function-range",
    status: FIXED_STATUS,
    teacher: { teacherKey, suppliedName, displayName: suppliedName },
    evidence: [
      {
        evidenceId,
        evidenceType: "public_title_and_authorized_structured_notes",
        contentId: `${evidenceId}-content`,
        title: `${suppliedName} 函数值域方法`,
      },
    ],
    methodology: {
      invariantCore: [
        {
          claim,
          claimKey: "range-first-check",
          stance,
          evidenceRefs: [evidenceId],
        },
      ],
      applicabilityConditions: [
        {
          condition: "题目要求确定函数值域",
          evidenceRefs: [evidenceId],
        },
      ],
      steps: [
        {
          action: claim,
          evidenceRefs: [evidenceId],
        },
      ],
      selfChecks: [
        {
          check: "回代端点并核对取值范围",
          evidenceRefs: [evidenceId],
        },
      ],
      commonErrors: [
        {
          error: "遗漏定义域限制",
          evidenceRefs: [evidenceId],
        },
      ],
      counterexamples: [
        {
          case: "参数改变定义域边界",
          evidenceRefs: [evidenceId],
        },
      ],
    },
  };
}

function inputFixture(overrides = {}) {
  return {
    runId: "fusion-run-test",
    subject: "math",
    knowledgeNode: {
      id: "g3-math-function-range",
      title: "函数值域",
    },
    extractionResults: [
      extraction({
        id: "extract-a",
        teacherKey: "teacher-a",
        suppliedName: "教师甲",
        evidenceId: "evidence-a",
        claim: "先锁定定义域，再分析函数变化",
      }),
      extraction({
        id: "extract-b",
        teacherKey: "teacher-b",
        suppliedName: "教师乙",
        evidenceId: "evidence-b",
        claim: "先锁定定义域，再选择值域工具",
      }),
    ],
    ...overrides,
  };
}

function validFusionResult(overrides = {}) {
  return {
    agentVersion: FUSION_AGENT_VERSION,
    schemaVersion: FUSION_RESULT_SCHEMA_VERSION,
    style_policy: FUSION_STYLE_POLICY,
    subject: "math",
    knowledgeNode: {
      id: "g3-math-function-range",
      title: "函数值域",
    },
    status: FIXED_STATUS,
    reviewDisposition: "academic_review_required",
    evidenceCoverage: {
      sourceResultCount: 2,
      supportedSourceResultCount: 2,
      teacherCount: 2,
      teachersWithUsableEvidence: 2,
      totalClaimCount: 12,
      supportedClaimCount: 12,
      ratioBps: 10_000,
    },
    teacherAssessments: [
      {
        teacherKey: "teacher-a",
        suppliedName: "教师甲",
        strengths: [
          {
            claim: "强调定义域对值域结论的约束",
            evidenceRefs: ["evidence-a"],
          },
        ],
        limitations: [
          {
            claim: "当前证据只覆盖定义域优先的值域任务",
            evidenceRefs: ["evidence-a"],
          },
        ],
        applicableConditions: [
          {
            condition: "定义域或参数边界是显式条件",
            evidenceRefs: ["evidence-a"],
          },
        ],
      },
      {
        teacherKey: "teacher-b",
        suppliedName: "教师乙",
        strengths: [
          {
            claim: "在定义域确认后再选择适配工具",
            evidenceRefs: ["evidence-b"],
          },
        ],
        limitations: [
          {
            claim: "当前证据未覆盖所有参数分类情形",
            evidenceRefs: ["evidence-b"],
          },
        ],
        applicableConditions: [
          {
            condition: "需要在多个值域工具之间选择",
            evidenceRefs: ["evidence-b"],
          },
        ],
      },
    ],
    fusedMethod: {
      invariantCore: [
        {
          claim: "任何值域工具使用前都先确认定义域",
          evidenceRefs: ["evidence-a", "evidence-b"],
          teacherRefs: ["teacher-a", "teacher-b"],
        },
      ],
      conditionalBranches: [
        {
          when: "函数单调性可直接确定",
          thenSteps: ["划定定义域", "利用单调性读取端点值"],
          evidenceRefs: ["evidence-a"],
          teacherRefs: ["teacher-a"],
        },
      ],
      steps: [
        {
          sequence: 1,
          action: "写出定义域及参数限制",
          evidenceRefs: ["evidence-a", "evidence-b"],
          teacherRefs: ["teacher-a", "teacher-b"],
        },
        {
          sequence: 2,
          action: "根据结构选择单调性、换元或判别式",
          evidenceRefs: ["evidence-b"],
          teacherRefs: ["teacher-b"],
        },
      ],
      selectionMatrix: [
        {
          condition: "可直接判断单调区间",
          choose: "单调性与端点法",
          avoid: "无必要的判别式展开",
          evidenceRefs: ["evidence-a"],
          teacherRefs: ["teacher-a"],
        },
      ],
      selfChecks: [
        {
          check: "回代端点并检查开闭区间",
          evidenceRefs: ["evidence-a", "evidence-b"],
          teacherRefs: ["teacher-a", "teacher-b"],
        },
      ],
      commonErrors: [
        {
          error: "换元后遗漏新变量范围",
          correction: "在换元同一行同步写出范围",
          evidenceRefs: ["evidence-b"],
          teacherRefs: ["teacher-b"],
        },
      ],
      counterexamples: [
        {
          case: "参数使定义域边界发生变化",
          whyMethodFails: "固定端点法不能覆盖全部参数区间",
          adjustment: "先按边界相对位置分类",
          evidenceRefs: ["evidence-a", "evidence-b"],
          teacherRefs: ["teacher-a", "teacher-b"],
        },
      ],
      teacherAttributions: [
        {
          teacherKey: "teacher-a",
          contribution: "定义域与端点核验",
          evidenceRefs: ["evidence-a"],
        },
        {
          teacherKey: "teacher-b",
          contribution: "工具选择与换元范围检查",
          evidenceRefs: ["evidence-b"],
        },
      ],
    },
    preservedDisagreements: [],
    gaps: [],
    ...overrides,
  };
}

test("fuses evidence-backed outputs across teachers through an injected adapter", async () => {
  const input = inputFixture();
  const prompt = buildFusionPrompt({
    ...input,
    publicMetrics: { viewCount: 999_999 },
  });
  assert.match(prompt, /不变核心/);
  assert.match(prompt, /选择矩阵/);
  assert.match(prompt, /粉丝数、播放量/);
  assert.doesNotMatch(prompt, /viewCount/);
  let adapterPayload;
  const expected = validFusionResult();
  const result = await runFusionAgent({
    input,
    generate: async (payload) => {
      adapterPayload = payload;
      return { output: expected };
    },
  });

  assert.deepEqual(result, expected);
  assert.equal(adapterPayload.agent, "methodology_fusion");
  assert.equal(adapterPayload.agentVersion, FUSION_AGENT_VERSION);
  assert.equal(adapterPayload.style_policy, FUSION_STYLE_POLICY);
  assert.doesNotMatch(adapterPayload.prompt, /view_count/);
  assert.equal(validateFusionResult(result, input).ok, true);
});

test("requires every known evidence conflict to remain explicit", async () => {
  const input = inputFixture({
    extractionResults: [
      extraction({
        id: "extract-a",
        teacherKey: "teacher-a",
        suppliedName: "教师甲",
        evidenceId: "evidence-a",
        claim: "优先使用单调性",
        stance: "monotonicity_first",
      }),
      extraction({
        id: "extract-b",
        teacherKey: "teacher-b",
        suppliedName: "教师乙",
        evidenceId: "evidence-b",
        claim: "优先使用判别式",
        stance: "discriminant_first",
      }),
    ],
    knownConflicts: [
      {
        id: "conflict-tool-order",
        issue: "首选工具顺序",
        positions: [
          {
            teacherKey: "teacher-a",
            position: "优先使用单调性",
            evidenceRefs: ["evidence-a"],
          },
          {
            teacherKey: "teacher-b",
            position: "优先使用判别式",
            evidenceRefs: ["evidence-b"],
          },
        ],
      },
    ],
  });
  const invalid = validFusionResult();
  const validation = validateFusionResult(invalid, input);
  assert.equal(validation.ok, false);
  assert.ok(
    validation.errors.some((error) =>
      error.includes("conflict-tool-order")
    ),
  );

  const safe = await runFusionAgent({
    input,
    generate: async () => invalid,
  });
  assert.equal(safe.status, FIXED_STATUS);
  assert.equal(safe.reviewDisposition, "human_review_required");
  assert.equal(safe.modelOutputRejected, true);
  assert.ok(
    safe.preservedDisagreements.some(
      (item) => item.conflictId === "conflict-tool-order",
    ),
  );
  assert.ok(safe.gaps.some((gap) => gap.code === "invalid_model_output"));
  assert.equal(validateFusionResult(safe, input).ok, true);
});

test("low evidence coverage short-circuits to a gap without calling the model", async () => {
  const input = inputFixture({
    extractionResults: [
      {
        id: "extract-only",
        subject: "math",
        knowledgeNodeId: "g3-math-function-range",
        teacher: {
          teacherKey: "teacher-a",
          suppliedName: "教师甲",
        },
        evidence: [{ evidenceId: "evidence-a", title: "公开标题" }],
        methodology: {
          steps: ["只有概括，没有逐结论证据引用"],
        },
      },
    ],
  });
  let called = false;
  const result = await runFusionAgent({
    input,
    generate: async () => {
      called = true;
      return validFusionResult();
    },
  });

  assert.equal(called, false);
  assert.equal(result.status, FIXED_STATUS);
  assert.equal(result.reviewDisposition, "human_review_required");
  assert.deepEqual(result.fusedMethod.invariantCore, []);
  assert.deepEqual(result.fusedMethod.steps, []);
  assert.ok(
    result.gaps.some((gap) => gap.code === "insufficient_teacher_coverage"),
  );
  assert.ok(
    result.gaps.some((gap) => gap.code === "insufficient_evidence_coverage"),
  );
  assert.equal(validateFusionResult(result, input).ok, true);
});

test("consumes the extractor agent's formal nested video output directly", async () => {
  function extractorOutput(teacherName, evidenceId) {
    return {
      agent_version: "methodology-extractor-agent-v1",
      subject: "math",
      teacher_supplied_name: teacherName,
      status: FIXED_STATUS,
      recommendation_status: "pending_review",
      style_policy: FUSION_STYLE_POLICY,
      videos: [
        {
          inventory_event_id: `inventory-${teacherName}`,
          native_content_id: `content-${teacherName}`,
          knowledge_node_ids: ["g3-math-function-range"],
          evidence_refs: [evidenceId],
          evidence_sufficiency: "sufficient",
          methodology_candidates: [
            {
              methodology_key: "domain_first",
              methodology_name: "定义域优先",
              problem_signals: ["求函数值域"],
              steps: ["先写定义域"],
              selection_rules: ["定义域含参数时先分类"],
              self_checks: ["检查端点开闭"],
              common_mistakes: ["遗漏换元范围"],
              applicability: ["函数值域题"],
              limitations: ["不能跳过参数边界分类"],
              evidence_refs: [evidenceId],
            },
          ],
        },
      ],
    };
  }

  const input = inputFixture({
    extractionResults: [
      extractorOutput("教师甲", "extractor-evidence-a"),
      extractorOutput("教师乙", "extractor-evidence-b"),
    ],
  });
  let called = false;
  const result = await runFusionAgent({
    input,
    generate: async () => {
      called = true;
      return {};
    },
  });

  assert.equal(called, true);
  assert.equal(result.status, FIXED_STATUS);
  assert.equal(result.evidenceCoverage.teacherCount, 2);
  assert.equal(result.evidenceCoverage.teachersWithUsableEvidence, 2);
  assert.equal(result.evidenceCoverage.ratioBps, 10_000);
  assert.ok(result.gaps.some((gap) => gap.code === "invalid_model_output"));
});

test("rejects automatic approval and popularity-based teacher ranking", async () => {
  const input = inputFixture();
  const attemptedApproval = validFusionResult({
    status: "approved",
    recommendationStatus: "recommended",
  });
  attemptedApproval.teacherAssessments[0].strengths[0].claim =
    "因为播放量更高，所以这位教师的方法更好";

  const direct = validateFusionResult(attemptedApproval, input);
  assert.equal(direct.ok, false);
  assert.ok(direct.errors.some((error) => error.includes("status must be")));
  assert.ok(
    direct.errors.some((error) =>
      error.includes("popularity/engagement")
    ),
  );
  assert.ok(
    direct.errors.some((error) =>
      error.includes("approve, publish, or recommend")
    ),
  );

  const safe = await runFusionAgent({
    input,
    generate: async () => attemptedApproval,
  });
  assert.equal(safe.status, FIXED_STATUS);
  assert.equal(safe.reviewDisposition, "human_review_required");
  assert.equal(safe.modelOutputRejected, true);
  assert.ok(safe.gaps.some((gap) => gap.code === "invalid_model_output"));
  assert.equal(validateFusionResult(safe, input).ok, true);
});

test("formal extractor output cannot inject an unassigned top-level methodology", () => {
  const poisoned = {
    agent_version: "methodology-extractor-agent-v1",
    teacher_supplied_name: "教师甲",
    videos: [{
      inventory_event_id: "inventory-a",
      native_content_id: "BV-a",
      knowledge_node_ids: [],
      evidence_refs: [],
      methodology_candidates: [],
    }],
    methodology: {
      steps: [{ action: "POISONED_TOP_LEVEL_METHOD", evidenceRefs: ["fake"] }],
    },
  };
  const prompt = buildFusionPrompt(inputFixture({ extractionResults: [poisoned] }));
  assert.equal(JSON.stringify(prompt).includes("POISONED_TOP_LEVEL_METHOD"), false);
});
