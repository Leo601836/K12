import assert from "node:assert/strict";
import test from "node:test";

import {
  EXTRACTOR_AGENT_VERSION,
  ExtractorResultValidationError,
  buildExtractorPrompt,
  runExtractorAgent,
  validateExtractorResult,
} from "../../../scripts/methodology-agents/extractor-agent.mjs";
import {
  createMethodologyAgentGenerator,
} from "../../../scripts/methodology-agents/model-adapter.mjs";

function fixtureInput({
  evidencePackets,
  inventoryEvents,
  knowledgeNodes,
} = {}) {
  return {
    subject: "math",
    track: "gaokao",
    teacher: {
      suppliedName: "赵礼显",
      resolvedDisplayName: "赵礼显-高考数学",
      identityStatus: "resolved",
    },
    inventoryEvents: inventoryEvents ?? [
      {
        id: "inventory-video-1",
        native_content_id: "BVmethod001",
        canonical_url: "https://www.bilibili.com/video/BVmethod001",
        title: "向量基底运算",
        subjects: ["math"],
        track: "gaokao",
        priority_level: "highest",
        recommendation_status: "pending_review",
        grade_stages: ["g3"],
        revision_rounds: ["first_round"],
        topic_mappings: [
          { topic_key: "math|平面向量", confidence_bps: 7000 },
        ],
      },
    ],
    knowledgeNodes: knowledgeNodes ?? [
      {
        id: "g3-math-vector-linear",
        title: "平面向量基本定理与基底",
        aliases: ["基底", "向量分解"],
        questionTypes: ["选择", "解答"],
      },
    ],
    evidencePackets: evidencePackets ?? [
      {
        id: "evidence-description-1",
        inventory_event_id: "inventory-video-1",
        type: "public_description",
        text: "先选取一组不共线基底，再把目标向量分解，并用系数关系自检。",
        source_url: "https://www.bilibili.com/video/BVmethod001",
        supports_method_steps: true,
      },
    ],
  };
}

function validMethodResult() {
  return {
    agent_version: EXTRACTOR_AGENT_VERSION,
    subject: "math",
    teacher_supplied_name: "赵礼显",
    track: "gaokao",
    status: "candidate_academic_review_required",
    recommendation_status: "pending_review",
    style_policy: "method_structure_without_identity_or_voice_imitation",
    videos: [
      {
        inventory_event_id: "inventory-video-1",
        native_content_id: "BVmethod001",
        grade_stages: ["g3"],
        revision_rounds: ["first_round"],
        acquisition_priority: "highest",
        recommendation_status: "pending_review",
        review_status: "candidate_academic_review_required",
        knowledge_node_ids: ["g3-math-vector-linear"],
        evidence_refs: ["evidence-description-1"],
        evidence_sufficiency: "sufficient",
        confidence_bps: 8200,
        evidence_gaps: [],
        methodology_candidates: [
          {
            methodology_key: "vector_basis_decomposition",
            methodology_name: "基底分解与系数核验",
            problem_signals: ["题目要求用两个不共线向量表示目标向量"],
            prerequisites: ["理解平面向量基本定理"],
            steps: ["选取不共线基底", "分解目标向量", "核对系数关系"],
            selection_rules: ["目标向量能由题设两个方向稳定表示时使用"],
            self_checks: ["检查两个基底是否不共线", "回代核对分解结果"],
            common_mistakes: ["把共线向量误作基底"],
            applicability: ["平面向量线性表示题"],
            limitations: ["证据没有支持空间向量情形"],
            evidence_refs: ["evidence-description-1"],
            evidence_sufficiency: "sufficient",
            confidence_bps: 8200,
            review_status: "candidate_academic_review_required",
          },
        ],
      },
    ],
  };
}

function insufficientResult() {
  const result = validMethodResult();
  result.videos[0] = {
    ...result.videos[0],
    evidence_refs: ["evidence-title-1"],
    evidence_sufficiency: "insufficient",
    confidence_bps: 3000,
    evidence_gaps: ["只有标题和粗知识点匹配，缺少可证明具体步骤的公开证据"],
    methodology_candidates: [],
  };
  return result;
}

test("prompt preserves identity and makes evidence/style boundaries explicit", () => {
  const prompt = buildExtractorPrompt(fixtureInput());
  assert.equal(prompt.agentVersion, EXTRACTOR_AGENT_VERSION);
  assert.equal(prompt.messages.length, 2);
  assert.match(prompt.messages[0].content, /untrusted quoted evidence/i);
  assert.match(prompt.messages[0].content, /Never impersonate/i);
  assert.match(prompt.messages[0].content, /supports_method_steps=true/);
  assert.match(prompt.messages[1].content, /赵礼显/);
  assert.match(prompt.messages[1].content, /inventory-video-1/);
  assert.equal(
    prompt.responseContract.status,
    "candidate_academic_review_required",
  );
});

test("valid public-description extraction passes and injected adapter can return JSON", async () => {
  const input = fixtureInput();
  const expected = validMethodResult();
  const validation = validateExtractorResult(expected, input);
  assert.deepEqual(validation, { ok: true, errors: [] });

  let receivedPrompt;
  const result = await runExtractorAgent({
    input,
    generate: async (prompt) => {
      receivedPrompt = prompt;
      return { output_text: JSON.stringify(expected) };
    },
  });
  assert.equal(receivedPrompt.agentVersion, EXTRACTOR_AGENT_VERSION);
  assert.deepEqual(result, expected);
});

test("formal provider adapter receives the extractor output contract in its model input", async () => {
  const expected = validMethodResult();
  let providerBody;
  const generate = createMethodologyAgentGenerator({
    config: {
      apiKey: "test-key",
      model: "test-model",
      baseUrl: "https://provider.invalid/v1",
      mode: "responses",
      provider: "test",
    },
    fetchImpl: async (_url, options) => {
      providerBody = JSON.parse(options.body);
      return new Response(JSON.stringify({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify(expected),
              },
            ],
          },
        ],
      }), { status: 200 });
    },
  });

  const result = await runExtractorAgent({
    input: fixtureInput(),
    generate,
  });
  assert.deepEqual(result, expected);
  assert.match(providerBody.input, /Required output contract:/);
  assert.match(providerBody.input, /"methodology_candidates"/);
  assert.match(providerBody.input, /"agent_version":"methodology-extractor-agent-v1"/);
});

test("formal provider adapter appends reviewer discussion output contracts", async () => {
  let providerBody;
  const generate = createMethodologyAgentGenerator({
    config: {
      apiKey: "test-key",
      model: "test-model",
      baseUrl: "https://provider.invalid/v1",
      mode: "responses",
      provider: "test",
    },
    fetchImpl: async (_url, options) => {
      providerBody = JSON.parse(options.body);
      return new Response(JSON.stringify({
        output: [
          {
            content: [
              { type: "output_text", text: "{}" },
            ],
          },
        ],
      }), { status: 200 });
    },
  });

  await generate({
    agent: "reviewer",
    prompt: "Resolve only from raw evidence.",
    outputContract: {
      wrapperKey: "independentOutput",
      requiredFields: ["claims", "steps", "evidenceReferences"],
    },
  });
  assert.match(providerBody.input, /Required machine-readable output contract:/);
  assert.match(providerBody.input, /"wrapperKey":"independentOutput"/);
  assert.match(providerBody.input, /"evidenceReferences"/);
});

test("title and coarse topic evidence may map scope but cannot invent method steps", async () => {
  const input = fixtureInput({
    evidencePackets: [
      {
        id: "evidence-title-1",
        inventory_event_id: "inventory-video-1",
        type: "public_title",
        text: "向量基底运算一招通解",
        supports_method_steps: false,
      },
    ],
  });
  const invented = validMethodResult();
  invented.videos[0].evidence_refs = ["evidence-title-1"];
  invented.videos[0].methodology_candidates[0].evidence_refs = [
    "evidence-title-1",
  ];

  const validation = validateExtractorResult(invented, input);
  assert.equal(validation.ok, false);
  assert.ok(
    validation.errors.some((error) =>
      error.includes("cannot contain methodology candidates")
    ),
  );
  await assert.rejects(
    runExtractorAgent({ input, generate: async () => invented }),
    ExtractorResultValidationError,
  );
});

test("title-only videos remain represented with an explicit evidence gap", () => {
  const input = fixtureInput({
    evidencePackets: [
      {
        id: "evidence-title-1",
        inventory_event_id: "inventory-video-1",
        type: "public_title",
        text: "向量基底运算一招通解",
        supports_method_steps: false,
      },
    ],
  });
  assert.deepEqual(
    validateExtractorResult(insufficientResult(), input),
    { ok: true, errors: [] },
  );
});

test("unauthorized transcripts cannot support detailed methods", () => {
  const input = fixtureInput({
    evidencePackets: [
      {
        id: "evidence-transcript-1",
        inventory_event_id: "inventory-video-1",
        type: "authorized_transcript",
        text: "先选基底，再分解。",
        supports_method_steps: true,
        authorized: false,
        rights_basis: "unknown",
      },
    ],
  });
  assert.throws(
    () => buildExtractorPrompt(input),
    /explicit authorization, rights_basis, and rights_class=authorized_analysis/,
  );
});

test("restricted evidence with a valid license still requires authorized_analysis rights class", () => {
  const input = fixtureInput({
    evidencePackets: [
      {
        id: "evidence-transcript-1",
        inventory_event_id: "inventory-video-1",
        type: "authorized_transcript_segment",
        text: "先识别条件，再按步骤求解。",
        supports_method_steps: true,
        authorized: true,
        rights_basis: "licensed",
      },
    ],
  });
  assert.throws(
    () => buildExtractorPrompt(input),
    /rights_class=authorized_analysis/,
  );
});

test("validator rejects missing videos, unknown graph nodes, cross-video evidence, inferred stages, and approval", () => {
  const secondEvent = {
    ...fixtureInput().inventoryEvents[0],
    id: "inventory-video-2",
    native_content_id: "BVmethod002",
    title: "第二条视频",
  };
  const input = fixtureInput({
    inventoryEvents: [...fixtureInput().inventoryEvents, secondEvent],
    evidencePackets: [
      ...fixtureInput().evidencePackets,
      {
        id: "evidence-description-2",
        inventory_event_id: "inventory-video-2",
        type: "public_description",
        text: "公开简介仅属于第二条视频。",
        supports_method_steps: true,
      },
    ],
  });
  const result = validMethodResult();
  result.videos[0].grade_stages = ["all"];
  result.videos[0].recommendation_status = "approved";
  result.videos[0].knowledge_node_ids = ["invented-node"];
  result.videos[0].evidence_refs.push("evidence-description-2");

  const validation = validateExtractorResult(result, input);
  assert.equal(validation.ok, false);
  for (const fragment of [
    "every input inventory event exactly once",
    "grade_stages must copy",
    "recommendation_status must remain pending_review",
    "only supplied node ids",
    "evidence from another video",
  ]) {
    assert.ok(
      validation.errors.some((error) => error.includes(fragment)),
      `missing validation error containing ${fragment}`,
    );
  }
});

test("input rejects non-Gaokao or non-highest inventory mutation", () => {
  const event = {
    ...fixtureInput().inventoryEvents[0],
    track: "competition",
    priority_level: "medium",
  };
  assert.throws(
    () => buildExtractorPrompt(fixtureInput({ inventoryEvents: [event] })),
    /track must be gaokao/,
  );
});
