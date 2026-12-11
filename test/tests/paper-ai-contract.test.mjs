import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  canonicalisePaperAnalysisEvidenceRefs,
  canonicalisePaperAnalysisKeys,
  PaperContractError,
  paperAnalysisJsonSchema,
  paperExtractionJsonSchema,
  validatePaperAnalysis,
  validatePaperExtraction,
} from "../lib/papers/contracts.ts";
import {
  buildZhipuChatBody,
  buildZhipuLayoutBody,
} from "../lib/papers/zhipu-protocol.ts";
import { fetchProvider, LlmServiceError } from "../lib/llm/transport.ts";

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
      teacherMark: "过程正确",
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
});

test("paper analysis canonicalises internal keys without weakening evidence links", () => {
  const confirmedItems = [
    {
      id: "item-1",
      questionNumber: "1",
      promptText: "求函数的导数",
      studentAnswer: "f&#x27;(x)=2x &lt; 3",
      teacherMark: "过程正确",
      awardedScore: 5,
      maxScore: 5,
      pageNumber: 1,
    },
  ];
  const raw = {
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
        key: "优势一",
        title: "计算正确",
        evidenceRefs: [
          {
            itemId: "item-1",
            questionNumber: "1",
            field: "studentAnswer",
            quote: "f’(x) = 2x",
          },
        ],
      },
    ],
    findings: [
      {
        key: "发现一",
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
        key: "步骤一",
        title: "同类练习",
        objective: "验证方法迁移。",
        sourceFindingKeys: ["发现一"],
        suggestedMinutes: 10,
        completionEvidence: "提交完整过程。",
      },
    ],
    caution: null,
  };

  raw.findings.push({
    ...structuredClone(raw.findings[0]),
    title: "继续补充同类证据",
  });
  raw.strengths[0].evidenceRefs[0].itemId = "模型临时题号";
  raw.strengths[0].evidenceRefs[0].questionNumber = "第 1 题";
  const canonical = canonicalisePaperAnalysisEvidenceRefs(
    canonicalisePaperAnalysisKeys(raw),
    confirmedItems,
  );
  const result = validatePaperAnalysis(canonical, confirmedItems);
  assert.equal(result.strengths[0].key, "strength-1");
  assert.equal(result.findings[0].key, "finding-1");
  assert.equal(result.findings[1].key, "finding-2");
  assert.equal(result.nextSteps[0].key, "step-1");
  assert.deepEqual(result.nextSteps[0].sourceFindingKeys, [
    "finding-1",
    "finding-2",
  ]);
  assert.equal(result.strengths[0].evidenceRefs[0].questionNumber, "1");
  assert.equal(result.strengths[0].evidenceRefs[0].itemId, "item-1");

  const unknownEvidence = structuredClone(raw);
  unknownEvidence.strengths[0].evidenceRefs[0].questionNumber = "999";
  assert.throws(
    () =>
      validatePaperAnalysis(
        canonicalisePaperAnalysisEvidenceRefs(
          canonicalisePaperAnalysisKeys(unknownEvidence),
          confirmedItems,
        ),
        confirmedItems,
      ),
    PaperContractError,
  );

  const unknownReference = structuredClone(raw);
  unknownReference.nextSteps[0].sourceFindingKeys = ["未知发现"];
  assert.throws(
    () =>
      validatePaperAnalysis(
        canonicalisePaperAnalysisEvidenceRefs(
          canonicalisePaperAnalysisKeys(unknownReference),
          confirmedItems,
        ),
        confirmedItems,
      ),
    PaperContractError,
  );
});

test("paper AI routes fail closed and enforce owner/same-origin boundaries", async () => {
  const [client, extractRoute, analysisRoute] = await Promise.all([
    readFile(new URL("lib/papers/ai.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/extract/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/analysis/route.ts", projectRoot), "utf8"),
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
  assert.match(extractRoute, /createdAt:\s*sql<Date>`unixepoch\(\)`\.as\("created_at"\)/);
  assert.match(extractRoute, /updatedAt:\s*sql<Date>`unixepoch\(\)`\.as\("updated_at"\)/);
  assert.match(analysisRoute, /item\.reviewStatus !== "confirmed"/);
  assert.match(analysisRoute, /resultJson: JSON\.stringify\(finalResult\)/);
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
  assert.match(paperClient, /error\.code !== "1305"/);
  assert.match(paperClient, /appendOcrSections\(/);
  assert.match(paperClient, /视觉模型平台繁忙，本次已使用 OCR 文本降级提取/);
  assert.doesNotMatch(paperClient, /displayName/);
  assert.doesNotMatch(paperClient, /mock|fixture|sampleResponse/i);
  assert.match(protocolClient, /thinking: \{ type: "disabled" \}/);
  assert.match(protocolClient, /你必须严格按下面的 JSON Schema/);

  assert.match(tutorClient, /response_format: \{ type: "json_object" \}/);
  assert.match(tutorClient, /body\.thinking = \{ type: "disabled" \}/);
  assert.match(environmentExample, /LLM_MODEL=glm-4\.7-flash/);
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
