import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  canonicalisePaperAnalysisServerFields,
  buildPaperAnalysisEvidenceCatalog,
  PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES,
  PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS,
  parsePaperStructuredJson,
  PaperContractError,
  paperAnalysisProviderItems,
  paperAnalysisJsonSchema,
  paperExtractionJsonSchema,
  validatePaperAnalysis,
  validatePaperAnalysisProviderOutput,
  validatePaperExtraction,
  restorePaperAnalysisInternalItemIds,
  truncateWithoutSplittingSurrogatePair,
} from "../lib/papers/contracts.ts";
import {
  paperAnalysisPublicErrorCode,
  paperAnalysisRetryAfterSeconds,
  providerFailureReasonCode,
  safeAnalysisIdentity,
} from "../lib/papers/analysis-diagnostics.ts";
import {
  buildZhipuChatBody,
  buildZhipuLayoutBody,
} from "../lib/papers/zhipu-protocol.ts";
import {
  consumeProviderRequest,
  createProviderRequestBudget,
  providerOverloadRetriesForBudget,
  remainingProviderRequests,
} from "../lib/papers/provider-request-budget.ts";
import {
  fetchProvider,
  LlmServiceError,
  withProviderOverloadRetry,
} from "../lib/llm/transport.ts";

const projectRoot = new URL("../", import.meta.url);

test("paper extraction accepts only strictly grounded asset references", () => {
  const extracted = validatePaperExtraction(
    {
      schemaVersion: "paper-extraction-v1",
      items: [
        {
          sourceAssetId: "asset-1",
          questionNumber: "1",
          promptText: "已知函数 f(x)=x²。",
          studentAnswer: "f'(x)=2x",
          teacherMark: "过程正确",
          awardedScore: 5,
          maxScore: 5,
          pageNumber: 1,
          confidence: 0.98,
        },
      ],
      warnings: [],
    },
    new Set(["asset-1"]),
  );
  assert.equal(extracted.items[0].sourceAssetId, "asset-1");
  assert.throws(
    () =>
      validatePaperExtraction(
        {
          ...extracted,
          items: [{ ...extracted.items[0], sourceAssetId: "another-user-asset" }],
        },
        new Set(["asset-1"]),
      ),
    PaperContractError,
  );
  assert.equal(paperExtractionJsonSchema.additionalProperties, false);
});

test("paper analysis evidence must quote a confirmed item and next steps must reference findings", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数 f(x)=x² 的导数。",
      studentAnswer: "f'(x)=2x",
      teacherMark: "过程正确；集合 A 判定正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const value = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "基础求导稳定",
      overallAssessment: "这道题的求导过程完整。",
      totalAwardedScore: 5,
      totalMaxScore: 5,
      limitations: ["目前只有一道已确认题目。"],
    },
    strengths: [
      {
        key: "strength-1",
        title: "求导结果正确",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "studentAnswer",
            quote: "f'(x)=2x",
          },
        ],
      },
    ],
    findings: [
      {
        key: "finding-1",
        priority: "low",
        type: "method",
        title: "需要扩大证据样本",
        explanation: "单题不足以判断综合稳定性。",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "promptText",
            quote: "求函数 f(x)=x² 的导数",
          },
        ],
        recommendedAction: "再完成两道同类变式题。",
      },
    ],
    nextSteps: [
      {
        key: "step-1",
        title: "完成变式练习",
        objective: "验证求导规则能否迁移。",
        sourceFindingKeys: ["finding-1"],
        suggestedMinutes: 20,
        completionEvidence: "提交两道题的完整过程。",
      },
    ],
    caution: null,
  };
  assert.equal(validatePaperAnalysis(value, confirmedItems).findings.length, 1);
  assert.throws(
    () =>
      validatePaperAnalysis(
        {
          ...value,
          findings: [
            {
              ...value.findings[0],
              evidenceRefs: [
                {
                  ...value.findings[0].evidenceRefs[0],
                  quote: "输入中不存在的结论",
                },
              ],
            },
          ],
        },
        confirmedItems,
      ),
    PaperContractError,
  );
  assert.equal(paperAnalysisJsonSchema.additionalProperties, false);
  assert.deepEqual(
    paperAnalysisJsonSchema.properties.strengths.items.properties.key.enum,
    ["strength-1", "strength-2", "strength-3", "strength-4"],
  );
  assert.deepEqual(
    paperAnalysisJsonSchema.properties.findings.items.properties.key.enum,
    Array.from({ length: 8 }, (_, index) => `finding-${index + 1}`),
  );
  assert.deepEqual(
    paperAnalysisJsonSchema.properties.nextSteps.items.properties.key.enum,
    ["step-1", "step-2", "step-3", "step-4"],
  );
});

test("paper analysis permits an evidence-bounded no-weakness result without invented steps", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数 f(x)=x² 的导数。",
      studentAnswer: "f'(x)=2x",
      teacherMark: "过程正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const value = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "当前证据未发现薄弱点",
      overallAssessment: "仅根据已确认题目，暂不生成补弱问题。",
      totalAwardedScore: null,
      totalMaxScore: null,
      limitations: ["证据范围仅限当前已确认题目。"],
    },
    strengths: [],
    findings: [],
    nextSteps: [],
    caution: null,
  };

  const result = validatePaperAnalysisProviderOutput(value, confirmedItems);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.nextSteps, []);
  assert.equal(paperAnalysisJsonSchema.properties.findings.minItems, 0);
  assert.equal(paperAnalysisJsonSchema.properties.nextSteps.minItems, 0);

  const inventedStep = structuredClone(value);
  inventedStep.nextSteps.push({
    key: "step-1",
    title: "无依据建议",
    objective: "不应通过校验。",
    sourceFindingKeys: ["finding-1"],
    suggestedMinutes: 20,
    completionEvidence: "不存在。",
  });
  assert.throws(
    () => validatePaperAnalysisProviderOutput(inventedStep, confirmedItems),
    (error) =>
      error instanceof PaperContractError && error.code === "unknown_finding_ref",
  );
});

test("paper analysis uses short provider item ids and restores internal ids after validation", () => {
  const internalItems = [
    {
      id: "773587ad-fb2a-4afc-ab74-1c3a28a9ef9e",
      questionNumber: "1",
      promptText: "集合 A=[0,2]，B=[1,3]，求 A∩B。",
      studentAnswer: "A∩B=[1,2]。",
      teacherMark: "正确。",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 2,
    },
  ];
  const providerItems = paperAnalysisProviderItems(internalItems);
  const evidenceCatalog = buildPaperAnalysisEvidenceCatalog(providerItems);
  assert.equal(providerItems[0].id, "item-1");
  assert.equal(providerItems[0].questionNumber, "1");
  assert.ok(evidenceCatalog.every((entry) => entry.quote.length <= 480));
  const studentEvidence = evidenceCatalog.find(
    (entry) => entry.itemId === "item-1" && entry.field === "studentAnswer",
  );
  assert.ok(studentEvidence);

  const providerCandidate =
    {
      schemaVersion: "paper-analysis-v1",
      summary: {
        headline: "集合运算稳定",
        overallAssessment: "当前题目的集合交集计算正确。",
        totalAwardedScore: null,
        totalMaxScore: null,
        limitations: ["当前仅依据一份试卷。"],
      },
      strengths: [],
      findings: [
        {
          key: "finding-1",
          priority: "low",
          type: "method",
          title: "保持区间端点核对",
          explanation: "本题结果正确，后续继续核对端点。",
          evidenceRefs: [
            {
              evidenceId: studentEvidence.evidenceId,
            },
          ],
          recommendedAction: "完成一道交集变式题。",
        },
      ],
      nextSteps: [
        {
          key: "step-1",
          title: "交集变式",
          objective: "核对端点开闭。",
          sourceFindingKeys: ["finding-1"],
          suggestedMinutes: 10,
          completionEvidence: "提交区间表示和验算。",
        },
      ],
      caution: null,
    };
  const providerResult = validatePaperAnalysisProviderOutput(
    providerCandidate,
    providerItems,
    evidenceCatalog,
  );
  const restored = restorePaperAnalysisInternalItemIds(providerResult, internalItems);
  assert.equal(restored.findings[0].evidenceRefs[0].itemId, internalItems[0].id);
  assert.equal(restored.findings[0].evidenceRefs[0].questionNumber, "1");
  assert.equal(restored.findings[0].evidenceRefs[0].quote, "A∩B=[1,2]。");

  const unknownEvidence = structuredClone(providerCandidate);
  unknownEvidence.findings[0].evidenceRefs[0].evidenceId = "item-1-studentAnswer-99";
  assert.throws(
    () => validatePaperAnalysisProviderOutput(unknownEvidence, providerItems, evidenceCatalog),
    (error) => error instanceof PaperContractError && error.code === "unknown_evidence",
  );

  const duplicateProviderFinding = structuredClone(providerCandidate);
  duplicateProviderFinding.findings.push(structuredClone(duplicateProviderFinding.findings[0]));
  assert.throws(
    () =>
      validatePaperAnalysisProviderOutput(
        duplicateProviderFinding,
        providerItems,
        evidenceCatalog,
      ),
    (error) =>
      error instanceof PaperContractError &&
      error.code === "invalid_format" &&
      error.path === "findings[1].key" &&
      error.context.expectedKey === "finding-2",
  );

  const misplacedProviderStrength = structuredClone(providerCandidate);
  misplacedProviderStrength.strengths = [
    {
      key: "strength-2",
      title: "集合运算正确",
      evidenceRefs: [{ evidenceId: studentEvidence.evidenceId }],
    },
  ];
  assert.throws(
    () =>
      validatePaperAnalysisProviderOutput(
        misplacedProviderStrength,
        providerItems,
        evidenceCatalog,
      ),
    (error) =>
      error instanceof PaperContractError &&
      error.path === "strengths[0].key" &&
      error.context.expectedKey === "strength-1",
  );

  const misplacedProviderStep = structuredClone(providerCandidate);
  misplacedProviderStep.nextSteps[0].key = "step-2";
  assert.throws(
    () =>
      validatePaperAnalysisProviderOutput(misplacedProviderStep, providerItems, evidenceCatalog),
    (error) =>
      error instanceof PaperContractError &&
      error.path === "nextSteps[0].key" &&
      error.context.expectedKey === "step-1",
  );

  const unknownFindingReference = structuredClone(providerCandidate);
  unknownFindingReference.nextSteps[0].sourceFindingKeys = ["finding-2"];
  assert.throws(
    () =>
      validatePaperAnalysisProviderOutput(
        unknownFindingReference,
        providerItems,
        evidenceCatalog,
      ),
    (error) =>
      error instanceof PaperContractError && error.code === "unknown_finding_ref",
  );

  const twoFindingCandidate = structuredClone(providerCandidate);
  twoFindingCandidate.findings.push({
    ...structuredClone(twoFindingCandidate.findings[0]),
    key: "finding-2",
    title: "继续验证集合方法",
  });
  twoFindingCandidate.nextSteps.push({
    ...structuredClone(twoFindingCandidate.nextSteps[0]),
    key: "step-2",
    title: "第二次集合检验",
    sourceFindingKeys: ["finding-2"],
  });
  const twoFindingResult = validatePaperAnalysisProviderOutput(
    twoFindingCandidate,
    providerItems,
    evidenceCatalog,
  );
  assert.deepEqual(
    twoFindingResult.nextSteps.map((step) => step.sourceFindingKeys),
    [["finding-1"], ["finding-2"]],
  );
});

test("paper analysis input budget rejects oversized but field-valid evidence before provider use", () => {
  const oversizedSource = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "x".repeat(PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS + 1),
      studentAnswer: null,
      teacherMark: null,
      awardedScore: null,
      maxScore: null,
      pageNumber: 1,
    },
  ];
  assert.throws(
    () => buildPaperAnalysisEvidenceCatalog(oversizedSource),
    (error) =>
      error instanceof PaperContractError &&
      error.code === "analysis_input_too_large" &&
      error.context.maximum === PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS,
  );

  const tooManyEntries = Array.from(
    { length: Math.floor(PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES / 3) + 1 },
    (_, index) => ({
      id: `item-${index + 1}`,
      questionNumber: String(index + 1),
      promptText: "p",
      studentAnswer: "a",
      teacherMark: "m",
      awardedScore: null,
      maxScore: null,
      pageNumber: 1,
    }),
  );
  assert.throws(
    () => buildPaperAnalysisEvidenceCatalog(tooManyEntries),
    (error) =>
      error instanceof PaperContractError &&
      error.code === "analysis_input_too_large" &&
      error.context.maximum === PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES,
  );
});

test("analysis evidence and repair truncation preserve Unicode surrogate pairs", () => {
  const source = `${"x".repeat(479)}😀${"y".repeat(484)}`;
  const catalog = buildPaperAnalysisEvidenceCatalog([
    {
      id: "item-1",
      questionNumber: "1",
      promptText: source,
      studentAnswer: null,
      teacherMark: null,
      awardedScore: null,
      maxScore: null,
      pageNumber: 1,
    },
  ]);
  assert.equal(catalog.map((entry) => entry.quote).join(""), source);
  assert.ok(catalog.every((entry) => !/[\uD800-\uDBFF]$/.test(entry.quote)));
  assert.ok(catalog.every((entry) => !/^[\uDC00-\uDFFF]/.test(entry.quote)));
  assert.equal(truncateWithoutSplittingSurrogatePair("abc😀tail", 4), "abc");
  assert.equal(truncateWithoutSplittingSurrogatePair("abc😀tail", 5), "abc😀");
});

test("paper analysis requires exact keys, references, fields, and continuous evidence", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数的导数",
      studentAnswer: "f'(x)=2x < 3",
      teacherMark: "过程正确；集合 A 判定正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const valid = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "求导过程稳定",
      overallAssessment: "当前证据支持这道题作答正确。",
      totalAwardedScore: 5,
      totalMaxScore: 5,
      limitations: [],
    },
    strengths: [
      {
        key: "strength-1",
        title: "计算正确",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "studentAnswer",
            quote: "f'(x)=2x",
          },
        ],
      },
    ],
    findings: [
      {
        key: "finding-1",
        priority: "low",
        type: "method",
        title: "扩大证据样本",
        explanation: "目前只有一道已确认题目。",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "studentAnswer",
            quote: "f'(x)=2x",
          },
        ],
        recommendedAction: "再完成一道同类题。",
      },
    ],
    nextSteps: [
      {
        key: "step-1",
        title: "同类练习",
        objective: "验证方法迁移。",
        sourceFindingKeys: ["finding-1"],
        suggestedMinutes: 10,
        completionEvidence: "提交完整过程。",
      },
    ],
    caution: null,
  };

  const result = validatePaperAnalysis(valid, confirmedItems);
  assert.equal(result.strengths[0].key, "strength-1");
  assert.equal(result.findings[0].key, "finding-1");
  assert.equal(result.nextSteps[0].key, "step-1");
  assert.deepEqual(result.nextSteps[0].sourceFindingKeys, ["finding-1"]);
  assert.equal(result.strengths[0].evidenceRefs[0].questionNumber, "1");
  assert.equal(result.strengths[0].evidenceRefs[0].itemId, "item-1");

  const providerShape = structuredClone(valid);
  delete providerShape.strengths[0].evidenceRefs[0].questionNumber;
  delete providerShape.findings[0].evidenceRefs[0].questionNumber;
  const providerResult = validatePaperAnalysis(providerShape, confirmedItems);
  assert.equal(providerResult.strengths[0].evidenceRefs[0].questionNumber, "1");
  assert.equal(providerResult.findings[0].evidenceRefs[0].questionNumber, "1");

  const legacyQuestionNumberDrift = structuredClone(valid);
  legacyQuestionNumberDrift.strengths[0].evidenceRefs[0].questionNumber = "第 1 题";
  legacyQuestionNumberDrift.findings[0].evidenceRefs[0].questionNumber = " 1 ";
  const canonicalLegacy = validatePaperAnalysis(legacyQuestionNumberDrift, confirmedItems);
  assert.equal(canonicalLegacy.strengths[0].evidenceRefs[0].questionNumber, "1");
  assert.equal(canonicalLegacy.findings[0].evidenceRefs[0].questionNumber, "1");

  const nonAsciiKey = structuredClone(valid);
  nonAsciiKey.findings[0].key = "发现一";
  assert.throws(() => validatePaperAnalysis(nonAsciiKey, confirmedItems), PaperContractError);

  const duplicateKey = structuredClone(valid);
  duplicateKey.findings.push(structuredClone(duplicateKey.findings[0]));
  assert.throws(
    () => validatePaperAnalysis(duplicateKey, confirmedItems),
    (error) =>
      error instanceof PaperContractError &&
      error.code === "duplicate_key" &&
      error.path === "findings[1].key" &&
      error.context.duplicateKey === "finding-1",
  );

  const historicalUniqueKeys = structuredClone(valid);
  historicalUniqueKeys.strengths[0].key = "legacy-strength";
  historicalUniqueKeys.findings[0].key = "legacy-finding";
  historicalUniqueKeys.nextSteps[0].key = "legacy-step";
  historicalUniqueKeys.nextSteps[0].sourceFindingKeys = ["legacy-finding"];
  assert.equal(
    validatePaperAnalysis(historicalUniqueKeys, confirmedItems).findings[0].key,
    "legacy-finding",
  );

  const unknownReference = structuredClone(valid);
  unknownReference.nextSteps[0].sourceFindingKeys = ["未知发现"];
  assert.throws(
    () => validatePaperAnalysis(unknownReference, confirmedItems),
    PaperContractError,
  );

  const inferredEvidence = structuredClone(valid);
  inferredEvidence.strengths[0].evidenceRefs[0] = {
    itemId: "1",
    questionNumber: "第 1 题",
    field: "答案",
    quote: "f'(x)=2x",
  };
  assert.throws(
    () => validatePaperAnalysis(inferredEvidence, confirmedItems),
    PaperContractError,
  );

  const formattingDrift = structuredClone(valid);
  formattingDrift.strengths[0].evidenceRefs[0].quote = "f’(x) = 2x";
  assert.throws(
    () => validatePaperAnalysis(formattingDrift, confirmedItems),
    PaperContractError,
  );

  const blankEntityEvidence = structuredClone(valid);
  blankEntityEvidence.strengths[0].evidenceRefs[0].quote = "&#32;";
  assert.throws(
    () => validatePaperAnalysis(blankEntityEvidence, confirmedItems),
    PaperContractError,
  );

  const caseChangedEvidence = structuredClone(valid);
  caseChangedEvidence.strengths[0].evidenceRefs[0] = {
    itemId: "item-1",
    questionNumber: "1",
    field: "teacherMark",
    quote: "集合 a 判定正确",
  };
  assert.throws(
    () => validatePaperAnalysis(caseChangedEvidence, confirmedItems),
    PaperContractError,
  );

  for (const paddedIdentifier of [
    (() => {
      const candidate = structuredClone(valid);
      candidate.strengths[0].key = " strength-1 ";
      return candidate;
    })(),
    (() => {
      const candidate = structuredClone(valid);
      candidate.strengths[0].evidenceRefs[0].itemId = " item-1 ";
      return candidate;
    })(),
    (() => {
      const candidate = structuredClone(valid);
      candidate.nextSteps[0].sourceFindingKeys = [" finding-1 "];
      return candidate;
    })(),
  ]) {
    assert.throws(
      () => validatePaperAnalysis(paddedIdentifier, confirmedItems),
      PaperContractError,
    );
  }

  const tooManyStrengths = structuredClone(valid);
  tooManyStrengths.strengths = Array.from({ length: 5 }, (_, index) => ({
    ...structuredClone(valid.strengths[0]),
    key: `strength-${index + 1}`,
  }));
  assert.throws(
    () => validatePaperAnalysis(tooManyStrengths, confirmedItems),
    PaperContractError,
  );

  const tooManyFindings = structuredClone(valid);
  tooManyFindings.findings = Array.from({ length: 9 }, (_, index) => ({
    ...structuredClone(valid.findings[0]),
    key: `finding-${index + 1}`,
  }));
  assert.throws(
    () => validatePaperAnalysis(tooManyFindings, confirmedItems),
    PaperContractError,
  );

  const tooManyNextSteps = structuredClone(valid);
  tooManyNextSteps.nextSteps = Array.from({ length: 5 }, (_, index) => ({
    ...structuredClone(valid.nextSteps[0]),
    key: `step-${index + 1}`,
  }));
  assert.throws(
    () => validatePaperAnalysis(tooManyNextSteps, confirmedItems),
    PaperContractError,
  );

  assert.equal(paperAnalysisJsonSchema.properties.strengths.maxItems, 4);
  assert.equal(paperAnalysisJsonSchema.properties.findings.maxItems, 8);
  assert.equal(paperAnalysisJsonSchema.properties.nextSteps.maxItems, 4);
  const providerEvidenceSchema =
    paperAnalysisJsonSchema.properties.findings.items.properties.evidenceRefs.items;
  assert.deepEqual(providerEvidenceSchema.required, ["evidenceId"]);
  assert.deepEqual(Object.keys(providerEvidenceSchema.properties), ["evidenceId"]);
});

test("paper analysis reports safe evidence violations and accepts a repaired candidate", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数 f(x)=x² 的导数。",
      studentAnswer: "f'(x)=2x",
      teacherMark: "过程正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const candidate = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "基础求导",
      overallAssessment: "当前仅根据一道已确认题目判断。",
      totalAwardedScore: null,
      totalMaxScore: null,
      limitations: ["证据样本有限。"],
    },
    strengths: [],
    findings: [
      {
        key: "finding-1",
        priority: "low",
        type: "method",
        title: "继续验证稳定性",
        explanation: "单题不足以判断迁移能力。",
        evidenceRefs: [
          {
            itemId: "missing-item",
            field: "studentAnswer",
            quote: "f'(x)=2x",
          },
        ],
        recommendedAction: "再完成一道同类题。",
      },
    ],
    nextSteps: [
      {
        key: "step-1",
        title: "完成同类题",
        objective: "验证求导规则。",
        sourceFindingKeys: ["finding-1"],
        suggestedMinutes: 10,
        completionEvidence: "提交完整过程。",
      },
    ],
    caution: null,
  };

  assert.throws(
    () => validatePaperAnalysisProviderOutput(candidate, confirmedItems),
    (error) => {
      assert.ok(error instanceof PaperContractError);
      assert.equal(error.code, "unknown_item");
      assert.equal(error.path, "findings[0].evidenceRefs[0].itemId");
      assert.deepEqual(error.context, { itemId: "missing-item" });
      assert.equal(JSON.stringify(error.context).includes("f'(x)=2x"), false);
      return true;
    },
  );

  const repaired = structuredClone(candidate);
  repaired.findings[0].evidenceRefs[0].itemId = "item-1";
  const repairedResult = validatePaperAnalysisProviderOutput(repaired, confirmedItems);
  assert.equal(repairedResult.findings[0].evidenceRefs[0].itemId, "item-1");
  assert.equal(repairedResult.findings[0].evidenceRefs[0].questionNumber, "1");

  const ungrounded = structuredClone(repaired);
  ungrounded.findings[0].evidenceRefs[0].quote = "不存在的学生原文";
  assert.throws(
    () => validatePaperAnalysisProviderOutput(ungrounded, confirmedItems),
    (error) => {
      assert.ok(error instanceof PaperContractError);
      assert.equal(error.code, "evidence_quote_ungrounded");
      assert.equal(error.path, "findings[0].evidenceRefs[0].quote");
      assert.deepEqual(error.context, {
        itemId: "item-1",
        field: "studentAnswer",
      });
      assert.equal(JSON.stringify(error.context).includes("不存在的学生原文"), false);
      return true;
    },
  );
});

test("paper structured JSON extraction accepts one object and rejects ambiguous roots", () => {
  assert.deepEqual(parsePaperStructuredJson('{"answer":"{保留字符串内花括号}"}'), {
    answer: "{保留字符串内花括号}",
  });
  assert.deepEqual(parsePaperStructuredJson('```json\n{"answer":"ok"}\n```'), {
    answer: "ok",
  });
  assert.deepEqual(
    parsePaperStructuredJson('模型输出如下：\n{"answer":"ok"}\n以上为结果。'),
    { answer: "ok" },
  );
  for (const invalid of [
    '{"answer":"one"} trailing {"answer":"two"}',
    '[{"answer":"array-root"}]',
    '模型输出：{"answer":"truncated"',
  ]) {
    assert.throws(() => parsePaperStructuredJson(invalid), PaperContractError);
  }
});

test("paper analysis validates provider totals before applying authoritative server totals", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数 f(x)=x² 的导数。",
      studentAnswer: "f'(x)=2x",
      teacherMark: "过程正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const providerValue = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "基础求导稳定",
      overallAssessment: "当前证据支持这道题作答正确。",
      totalAwardedScore: null,
      totalMaxScore: null,
      limitations: [],
    },
    strengths: [],
    findings: [
      {
        key: "finding-1",
        priority: "low",
        type: "method",
        title: "继续扩大样本",
        explanation: "目前只有一道已确认题目。",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "studentAnswer",
            quote: "f'(x)=2x",
          },
        ],
        recommendedAction: "再完成一道同类题。",
      },
    ],
    nextSteps: [
      {
        key: "step-1",
        title: "同类练习",
        objective: "验证方法迁移。",
        sourceFindingKeys: ["finding-1"],
        suggestedMinutes: 10,
        completionEvidence: "提交完整过程。",
      },
    ],
    caution: null,
  };

  const validatedProvider = validatePaperAnalysisProviderOutput(
    providerValue,
    confirmedItems,
  );
  const canonical = canonicalisePaperAnalysisServerFields(validatedProvider, confirmedItems);
  const result = validatePaperAnalysis(canonical, confirmedItems);
  assert.equal(result.summary.totalAwardedScore, 5);
  assert.equal(result.summary.totalMaxScore, 5);
  assert.equal(result.caution, null);
  assert.equal(result.findings[0].evidenceRefs[0].itemId, "item-1");
  assert.equal(result.findings[0].evidenceRefs[0].field, "studentAnswer");
  assert.deepEqual(result.nextSteps[0].sourceFindingKeys, ["finding-1"]);

  const inventedTotals = structuredClone(providerValue);
  inventedTotals.summary.totalAwardedScore = 999;
  inventedTotals.summary.totalMaxScore = 999;
  assert.throws(
    () => validatePaperAnalysisProviderOutput(inventedTotals, confirmedItems),
    PaperContractError,
  );

  const numericReference = structuredClone(providerValue);
  numericReference.nextSteps[0].sourceFindingKeys = [1];
  assert.throws(
    () =>
      validatePaperAnalysis(
        canonicalisePaperAnalysisServerFields(numericReference, confirmedItems),
        confirmedItems,
      ),
    PaperContractError,
  );

  const extraField = structuredClone(providerValue);
  extraField.findings[0].hiddenInstruction = "must not survive strict validation";
  assert.throws(
    () =>
      validatePaperAnalysis(
        canonicalisePaperAnalysisServerFields(extraField, confirmedItems),
        confirmedItems,
      ),
    PaperContractError,
  );

  const paraphrasedEvidence = structuredClone(providerValue);
  paraphrasedEvidence.findings[0].evidenceRefs[0].quote = "这道题求导完全正确";
  assert.throws(
    () =>
      validatePaperAnalysis(
        canonicalisePaperAnalysisServerFields(paraphrasedEvidence, confirmedItems),
        confirmedItems,
      ),
    PaperContractError,
  );
});

test("paper analysis shares one three-request provider budget across output attempts", async () => {
  const budget = createProviderRequestBudget(3);
  assert.equal(remainingProviderRequests(budget), 3);
  assert.equal(providerOverloadRetriesForBudget(budget), 2);

  let firstRequests = 0;
  await withProviderOverloadRetry(
    async () => {
      assert.equal(consumeProviderRequest(budget, 1), true);
      firstRequests += 1;
      if (firstRequests === 1) {
        throw new LlmServiceError("1305", "platform overloaded", 503);
      }
      return "first-invalid-output";
    },
    {
      maxRetries: providerOverloadRetriesForBudget(budget),
      initialDelayMs: 0,
      maxDelayMs: 0,
    },
  );
  assert.equal(firstRequests, 2);
  assert.equal(budget.logicalAttempts.size, 1);
  assert.equal(remainingProviderRequests(budget), 1);
  assert.equal(providerOverloadRetriesForBudget(budget), 0);

  await withProviderOverloadRetry(
    async () => {
      assert.equal(consumeProviderRequest(budget, 2), true);
      return "repaired-output";
    },
    {
      maxRetries: providerOverloadRetriesForBudget(budget),
      initialDelayMs: 0,
      maxDelayMs: 0,
    },
  );
  assert.equal(budget.logicalAttempts.size, 2);
  assert.equal(remainingProviderRequests(budget), 0);
  assert.equal(providerOverloadRetriesForBudget(budget), 0);
  assert.equal(consumeProviderRequest(budget), false);
});

test("paper analysis may borrow the repair reserve only for continuous overload", async () => {
  const budget = createProviderRequestBudget(3);
  let calls = 0;
  const result = await withProviderOverloadRetry(
    async () => {
      assert.equal(consumeProviderRequest(budget, 1), true);
      calls += 1;
      if (calls < 3) {
        throw new LlmServiceError("1305", "platform overloaded", 429);
      }
      return "valid-output";
    },
    {
      maxRetries: providerOverloadRetriesForBudget(budget),
      initialDelayMs: 0,
      maxDelayMs: 0,
    },
  );
  assert.equal(result, "valid-output");
  assert.equal(calls, 3);
  assert.equal(budget.used, 3);
  assert.equal(budget.logicalAttempts.size, 1);
  assert.equal(remainingProviderRequests(budget), 0);
});

test("soft overload borrowing fails closed when the third response is invalid", async () => {
  const budget = createProviderRequestBudget(3);
  let calls = 0;
  const candidate = await withProviderOverloadRetry(
    async () => {
      assert.equal(consumeProviderRequest(budget, 1), true);
      calls += 1;
      if (calls < 3) {
        throw new LlmServiceError("provider_overloaded", "platform overloaded", 429);
      }
      return "invalid-output";
    },
    {
      maxRetries: providerOverloadRetriesForBudget(budget),
      initialDelayMs: 0,
      maxDelayMs: 0,
    },
  );
  assert.equal(candidate, "invalid-output");
  assert.equal(remainingProviderRequests(budget), 0);
  assert.equal(calls, 3);
});

test("paper analysis diagnostics use fixed reason codes and bounded configured identities", () => {
  assert.equal(providerFailureReasonCode("invalid_output"), "provider_output_missing");
  assert.equal(providerFailureReasonCode("1305"), "provider_overloaded");
  assert.equal(
    providerFailureReasonCode('evil-code\" rawText="student answer"'),
    "provider_error",
  );
  assert.equal(paperAnalysisPublicErrorCode("1305"), "provider_overloaded");
  assert.equal(paperAnalysisPublicErrorCode("1302"), "provider_account_rate_limit");
  assert.equal(paperAnalysisPublicErrorCode("provider_rate_limit"), "provider_rate_limit");
  assert.equal(paperAnalysisPublicErrorCode("platform_rate_limit"), "platform_rate_limit");
  assert.equal(paperAnalysisPublicErrorCode("platform_daily_limit"), "platform_daily_limit");
  assert.equal(paperAnalysisRetryAfterSeconds("provider_overloaded", null), 60);
  assert.equal(paperAnalysisRetryAfterSeconds("provider_overloaded", 90_000), 90);
  assert.equal(paperAnalysisRetryAfterSeconds("provider_account_rate_limit", null), 60);
  assert.equal(paperAnalysisRetryAfterSeconds("provider_rate_limit", 90_000), 90);
  assert.equal(paperAnalysisRetryAfterSeconds("provider_overloaded", 3_601_000), 3_601);
  assert.equal(paperAnalysisRetryAfterSeconds("provider_overloaded", 86_400_000), 86_400);
  assert.equal(paperAnalysisRetryAfterSeconds("platform_rate_limit", 15_000), 15);
  assert.equal(paperAnalysisRetryAfterSeconds("platform_daily_limit", 90_000), 90);
  assert.equal(paperAnalysisRetryAfterSeconds("invalid_output", 90_000), null);
  assert.equal(
    paperAnalysisPublicErrorCode('evil-code\" rawText="student answer"'),
    "provider_error",
  );
  assert.equal(safeAnalysisIdentity("zhipu", "configured-provider", 64), "zhipu");
  assert.equal(
    safeAnalysisIdentity('zhipu\" rawText="student answer"', "configured-provider", 64),
    "configured-provider",
  );
  assert.equal(
    safeAnalysisIdentity("x".repeat(121), "configured-model", 120),
    "configured-model",
  );
});

test("paper AI routes fail closed and enforce owner/same-origin boundaries", async () => {
  const [client, extractRoute, analysisRoute, paperRoute, tutorRoute] = await Promise.all([
    readFile(new URL("lib/papers/ai.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/extract/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/analysis/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/ai/tutor/route.ts", projectRoot), "utf8"),
  ]);
  assert.match(client, /throw new LlmServiceError\(\s*"not_configured"/);
  assert.doesNotMatch(client, /mock|fixture|sampleResponse/i);
  for (const route of [extractRoute, analysisRoute]) {
    assert.match(route, /verifySameOrigin\(request\)/);
    assert.match(route, /findOwnedPaper\(id, session/);
    assert.match(route, /eq\(paperCases\.sessionId, sessionId\)/);
    assert.match(route, /status: "failed"/);
  }
  assert.match(extractRoute, /getPaperObject\(asset\.objectKey\)/);
  assert.match(extractRoute, /reviewStatus: "model_extracted"/);
  assert.match(extractRoute, /paperExtractionFailureDetails\(error\)/);
  assert.match(extractRoute, /provider: failureProvider/);
  assert.match(extractRoute, /model: failureModel/);
  assert.match(extractRoute, /stage: failureStage/);
  assert.match(extractRoute, /paper-extraction-failure-v2/);
  assert.match(extractRoute, /provider: "unknown"/);
  assert.match(extractRoute, /model: "unknown"/);
  assert.doesNotMatch(extractRoute, /provider: "pending"/);
  assert.doesNotMatch(extractRoute, /model: "pending"/);
  assert.match(client, /stage: "layout_ocr" as const/);
  assert.match(client, /stage: "structured_extract"/);
  assert.match(client, /stage: "output_validation"/);
  assert.match(extractRoute, /createdAt:\s*sql<Date>`unixepoch\(\)`\.as\("created_at"\)/);
  assert.match(extractRoute, /updatedAt:\s*sql<Date>`unixepoch\(\)`\.as\("updated_at"\)/);
  assert.match(analysisRoute, /item\.reviewStatus !== "confirmed"/);
  assert.match(analysisRoute, /analysis_input_too_large/);
  assert.ok(
    analysisRoute.indexOf("buildPaperAnalysisEvidenceCatalog(paperAnalysisProviderItems(confirmedItems))") <
      analysisRoute.indexOf("await enforceAiRateLimit"),
  );
  assert.match(analysisRoute, /resultJson: JSON\.stringify\(finalResult\)/);
  assert.match(
    analysisRoute,
    /logicalAttemptCount: result\.logicalAttemptCount \?\? 1/,
  );
  assert.match(analysisRoute, /providerRequestCount: result\.providerRequestCount \?\? 1/);
  assert.match(analysisRoute, /reasonCode:\s*analysisFailure\?\.reasonCode/);
  assert.match(analysisRoute, /paperAnalysisPublicErrorCode\(error\.code\)/);
  assert.match(analysisRoute, /publicLlmRetryAfterSeconds\(error\)/);
  assert.doesNotMatch(analysisRoute, /code: error\.code, runId, analysisId/);
  assert.match(analysisRoute, /let completedProviderCall:/);
  assert.match(analysisRoute, /completedProviderCall\?\.providerRequestCount/);
  assert.match(analysisRoute, /completedProviderCall \? "persistence_error"/);
  assert.match(analysisRoute, /paper-analysis-failure-v3/);
  assert.match(analysisRoute, /paper-analysis-success-v3/);
  assert.match(analysisRoute, /finishReason: result\.finishReason/);
  assert.match(analysisRoute, /outputLength: failureOutputLength/);
  assert.match(analysisRoute, /retryAfterSeconds/);
  assert.match(analysisRoute, /"Retry-After": String\(retryAfterSeconds\)/);
  assert.match(extractRoute, /publicLlmRetryAfterSeconds\(error\)/);
  assert.match(extractRoute, /"Retry-After": String\(retryAfterSeconds\)/);
  assert.match(tutorRoute, /publicLlmRetryAfterSeconds\(error\)/);
  assert.match(tutorRoute, /"Retry-After": String\(retryAfterSeconds\)/);
  assert.doesNotMatch(tutorRoute, /"Retry-After": "60"/);
  assert.match(
    paperRoute,
    /completedAt: analysis\.completedAt\?\.toISOString\(\) \?\? null/,
  );
  assert.match(analysisRoute, /insertAnalysisAuditIfOwned\(/);
  const failureAudit = analysisRoute.slice(
    analysisRoute.indexOf("const failureAuditMetadata"),
    analysisRoute.indexOf("let failureApplied"),
  );
  assert.doesNotMatch(
    failureAudit,
    /rawText|candidate|promptText|studentAnswer|teacherMark|textInput|error\.message|stack/,
  );
});

test("BigModel paper adapter uses document OCR for PDFs and never falls back to fake output", async () => {
  const [paperClient, protocolClient, tutorClient, environmentExample] = await Promise.all([
    readFile(new URL("lib/papers/ai.ts", projectRoot), "utf8"),
    readFile(new URL("lib/papers/zhipu-protocol.ts", projectRoot), "utf8"),
    readFile(new URL("lib/llm/client.ts", projectRoot), "utf8"),
    readFile(new URL(".env.example", projectRoot), "utf8"),
  ]);

  assert.match(paperClient, /\/layout_parsing/);
  assert.match(paperClient, /PAPER_PDF_INPUT_MODE/);
  assert.match(paperClient, /zhipu_layout_ocr/);
  assert.match(paperClient, /PAPER_OCR_MODEL/);
  assert.match(paperClient, /md_results/);
  assert.match(paperClient, /hasVisualAssets \? "prompt_only" : "json_object"/);
  assert.match(paperClient, /PAPER_OCR_TOTAL_TEXT_CHARS/);
  assert.match(paperClient, /PAPER_EXTRACTION_TOTAL_TIMEOUT_MS/);
  assert.match(paperClient, /PAPER_ANALYSIS_TOTAL_TIMEOUT_MS/);
  assert.match(paperClient, /PAPER_PROVIDER_OVERLOAD_RETRY_MS/);
  assert.match(paperClient, /PAPER_PROVIDER_OVERLOAD_MAX_RETRY_MS/);
  assert.match(paperClient, /paper_analysis_output_retry/);
  assert.match(paperClient, /STRICT KEY RULE:[^]*strength-n[^]*finding-n[^]*step-n/);
  assert.match(
    paperClient,
    /findings 控制在 0 到 8 条[^]*findings 和 nextSteps 必须同时输出空数组[^]*绝不能为了凑数编造/,
  );
  assert.match(paperClient, /STRICT KEY REPAIR:[^]*sourceFindingKeys/);
  assert.match(paperClient, /validatePaperAnalysisProviderOutput/);
  assert.match(paperClient, /paperAnalysisPublicErrorCode\(publicFailure\.code\)/);
  assert.match(paperClient, /const analysisIdentity = readModelIdentity\("analysis"\)/);
  assert.match(paperClient, /logicalAttemptCount: requestBudget\.logicalAttempts\.size/);
  assert.match(paperClient, /MAX_ANALYSIS_PROVIDER_REQUESTS = 3/);
  assert.match(paperClient, /providerOverloadRetriesForBudget/);
  assert.match(
    paperClient,
    /remainingProviderRequests\(requestBudget\) < 1[^]*paperAnalysisFailure\(firstFailure/,
  );
  assert.match(
    paperClient,
    /reserveProviderRequest\(args\.requestBudget, args\.logicalAttempt\)/,
  );
  assert.doesNotMatch(
    paperClient,
    /canonicalisePaperAnalysisKeys|canonicalisePaperAnalysisEvidenceRefs/,
  );
  assert.doesNotMatch(paperClient, /error\.message\.slice/);
  assert.match(
    paperClient,
    /truncateWithoutSplittingSurrogatePair\(firstRaw\.rawText, 32_000\)/,
  );
  assert.match(
    paperClient,
    /每个 evidenceRef 只输出 evidenceId[^]*不要输出 itemId、questionNumber、field 或 quote/,
  );
  assert.match(paperClient, /const providerItems = paperAnalysisProviderItems\(args\.items\)/);
  assert.match(paperClient, /buildPaperAnalysisEvidenceCatalog\(providerItems\)/);
  assert.match(paperClient, /restorePaperAnalysisInternalItemIds/);
  assert.match(paperClient, /repairViolation[^]*path: error\.path[^]*context: error\.context/);
  assert.doesNotMatch(paperClient, /failureCategory:/);
  assert.match(paperClient, /error\.code === "invalid_output" \|\| error\.code === "invalid_json"/);
  assert.match(paperClient, /error\.code !== "provider_overloaded"/);
  assert.match(paperClient, /appendOcrSections\(/);
  assert.match(paperClient, /视觉模型平台繁忙，本次已使用 OCR 文本降级提取/);
  assert.doesNotMatch(paperClient, /displayName/);
  assert.doesNotMatch(paperClient, /mock|fixture|sampleResponse/i);
  assert.match(protocolClient, /if \(zhipuSupportsThinking\(args\.model\)\)/);
  assert.match(protocolClient, /你必须严格按下面的 JSON Schema/);

  assert.match(tutorClient, /response_format: \{ type: "json_object" \}/);
  assert.match(tutorClient, /buildZhipuChatBody\([^]*schema: tutorJsonSchema/);
  assert.match(environmentExample, /^LLM_MODEL=glm-4-flash-250414$/m);
  assert.match(environmentExample, /PAPER_VISION_MODEL=glm-4\.6v-flash/);
  assert.match(environmentExample, /PAPER_OCR_MODEL=glm-ocr/);
  assert.doesNotMatch(environmentExample, /LLM_API_KEY=\S+/);
});

test("workerd transport errors become stable provider-unavailable failures", async () => {
  await assert.rejects(
    () =>
      fetchProvider(
        "https://open.bigmodel.cn/api/paas/v4/chat/completions",
        { method: "POST" },
        "provider unavailable",
        async () => {
          throw new Error("internal error; platform reference must stay private");
        },
      ),
    (error) => {
      assert(error instanceof LlmServiceError);
      assert.equal(error.code, "provider_unavailable");
      assert.equal(error.status, 503);
      assert.equal(error.message, "provider unavailable");
      assert.doesNotMatch(error.message, /platform reference/);
      return true;
    },
  );
});

test("BigModel request builders emit the executable vision, text, and PDF OCR protocol", () => {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["answer"],
    properties: { answer: { type: "string" } },
  };
  const imageDataUrl = "data:image/png;base64,iVBORw0KGgo=";
  const vision = buildZhipuChatBody({
    model: "glm-4.6v-flash",
    instructions: "extract",
    textInput: "asset-1",
    images: [{ dataUrl: imageDataUrl }],
    schema,
    maxOutputTokens: 16000,
    structuredMode: "prompt_only",
  });
  assert.deepEqual(vision.thinking, { type: "disabled" });
  assert.equal(vision.response_format, undefined);
  assert.equal(vision.model, "glm-4.6v-flash");
  assert.equal(vision.max_tokens, 16000);
  assert.match(vision.messages[0].content, /additionalProperties/);
  assert.deepEqual(vision.messages[1].content, [
    { type: "text", text: "asset-1" },
    {
      type: "image_url",
      image_url: { url: imageDataUrl },
    },
  ]);

  const textBody = buildZhipuChatBody({
    model: "glm-4.7-flash",
    instructions: "analyse",
    textInput: "confirmed items",
    images: [],
    schema,
    maxOutputTokens: 10000,
    structuredMode: "json_object",
  });
  assert.deepEqual(textBody.response_format, { type: "json_object" });
  assert.equal(textBody.messages[1].content, "confirmed items");

  const pdfDataUrl = "data:application/pdf;base64,JVBERi0xLjQ=";
  assert.deepEqual(
    buildZhipuLayoutBody({
      model: "glm-ocr",
      fileDataUrl: pdfDataUrl,
      requestId: "request-123456",
    }),
    {
      model: "glm-ocr",
      file: pdfDataUrl,
      return_crop_images: false,
      need_layout_visualization: false,
      request_id: "request-123456",
    },
  );
});

test("paper contracts reject unreviewed extra fields even without provider-side JSON Schema", () => {
  assert.throws(
    () =>
      validatePaperExtraction(
        {
          schemaVersion: "paper-extraction-v1",
          items: [
            {
              sourceAssetId: "asset-1",
              questionNumber: "1",
              promptText: "题干",
              studentAnswer: null,
              teacherMark: null,
              awardedScore: null,
              maxScore: null,
              pageNumber: 1,
              confidence: 0.8,
              hiddenInstruction: "must not survive",
            },
          ],
          warnings: [],
        },
        new Set(["asset-1"]),
      ),
    PaperContractError,
  );
});
