export const paperExtractionPromptVersion = "paper-extraction-v1";
export const paperAnalysisPromptVersion = "paper-analysis-v1";

export interface PaperExtractionItem {
  sourceAssetId: string;
  questionNumber: string;
  promptText: string;
  studentAnswer: string | null;
  teacherMark: string | null;
  awardedScore: number | null;
  maxScore: number | null;
  pageNumber: number | null;
  confidence: number;
}

export interface PaperExtractionResult {
  schemaVersion: "paper-extraction-v1";
  items: PaperExtractionItem[];
  warnings: string[];
}

export type EvidenceField = "promptText" | "studentAnswer" | "teacherMark";

export interface PaperEvidenceRef {
  itemId: string;
  questionNumber: string;
  field: EvidenceField;
  quote: string;
}

export interface PaperAnalysisResult {
  schemaVersion: "paper-analysis-v1";
  summary: {
    headline: string;
    overallAssessment: string;
    totalAwardedScore: number | null;
    totalMaxScore: number | null;
    limitations: string[];
  };
  strengths: Array<{
    key: string;
    title: string;
    evidenceRefs: PaperEvidenceRef[];
  }>;
  findings: Array<{
    key: string;
    priority: "critical" | "high" | "medium" | "low";
    type:
      | "knowledge"
      | "method"
      | "calculation"
      | "reading"
      | "time_management"
      | "format"
      | "unclassified";
    title: string;
    explanation: string;
    evidenceRefs: PaperEvidenceRef[];
    recommendedAction: string;
  }>;
  nextSteps: Array<{
    key: string;
    title: string;
    objective: string;
    sourceFindingKeys: string[];
    suggestedMinutes: number;
    completionEvidence: string;
  }>;
  caution: string | null;
}

export interface ConfirmedPaperItem {
  id: string;
  questionNumber: string;
  promptText: string;
  studentAnswer: string | null;
  teacherMark: string | null;
  awardedScore: number | null;
  maxScore: number | null;
  pageNumber: number | null;
}

export interface PaperAnalysisEvidenceCatalogEntry {
  evidenceId: string;
  itemId: string;
  field: EvidenceField;
  quote: string;
}

const PAPER_ANALYSIS_EVIDENCE_CHUNK_SIZE = 480;
export const PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS = 64_000;
export const PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES = 192;

export function truncateWithoutSplittingSurrogatePair(value: string, maximum: number) {
  if (value.length <= maximum) return value;
  let end = Math.max(0, maximum);
  if (
    /[\uD800-\uDBFF]/.test(value[end - 1] ?? "") &&
    /[\uDC00-\uDFFF]/.test(value[end] ?? "")
  ) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function buildPaperAnalysisEvidenceCatalog(
  items: ConfirmedPaperItem[],
): PaperAnalysisEvidenceCatalogEntry[] {
  const fields: EvidenceField[] = ["promptText", "studentAnswer", "teacherMark"];
  const catalog: PaperAnalysisEvidenceCatalogEntry[] = [];
  let sourceCharacterCount = 0;
  for (const item of items) {
    for (const field of fields) {
      const source = item[field];
      if (!source) continue;
      sourceCharacterCount += source.length;
      if (sourceCharacterCount > PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS) {
        throw new PaperContractError("试卷分析输入总字符数超过安全上限", {
          code: "analysis_input_too_large",
          path: "items",
          context: {
            sourceCharacterCount,
            maximum: PAPER_ANALYSIS_MAX_SOURCE_CHARACTERS,
          },
        });
      }
      for (let offset = 0, chunk = 1; offset < source.length; chunk += 1) {
        let end = Math.min(source.length, offset + PAPER_ANALYSIS_EVIDENCE_CHUNK_SIZE);
        if (
          end < source.length &&
          /[\uD800-\uDBFF]/.test(source[end - 1] ?? "") &&
          /[\uDC00-\uDFFF]/.test(source[end] ?? "")
        ) {
          end -= 1;
        }
        const quote = source.slice(offset, end);
        if (catalog.length >= PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES) {
          throw new PaperContractError("试卷分析证据片段数量超过安全上限", {
            code: "analysis_input_too_large",
            path: "items",
            context: {
              evidenceEntryCount: catalog.length + 1,
              maximum: PAPER_ANALYSIS_MAX_EVIDENCE_ENTRIES,
            },
          });
        }
        catalog.push({
          evidenceId: `${item.id}-${field}-${chunk}`,
          itemId: item.id,
          field,
          quote,
        });
        offset += quote.length;
      }
    }
  }
  return catalog;
}

export function expandPaperAnalysisProviderEvidence(
  value: unknown,
  catalog: PaperAnalysisEvidenceCatalogEntry[],
): unknown {
  const data = plainRecord(value);
  if (!data) return value;
  const evidenceById = new Map(catalog.map((entry) => [entry.evidenceId, entry]));
  const expandRefs = (refs: unknown, path: string) => {
    if (!Array.isArray(refs)) return refs;
    return refs.map((referenceValue, index) => {
      const reference = plainRecord(referenceValue);
      if (!reference || !("evidenceId" in reference)) return referenceValue;
      const referencePath = `${path}[${index}]`;
      exactKeys(reference, ["evidenceId"], referencePath);
      const evidenceId = boundedExactString(
        reference.evidenceId,
        1,
        100,
        `${referencePath}.evidenceId`,
      );
      const entry = evidenceById.get(evidenceId);
      if (!entry) {
        throw new PaperContractError("分析结果引用了未知证据片段", {
          code: "unknown_evidence",
          path: `${referencePath}.evidenceId`,
          context: { evidenceId },
        });
      }
      return {
        itemId: entry.itemId,
        field: entry.field,
        quote: entry.quote,
      };
    });
  };
  const expandSection = (section: unknown, path: "strengths" | "findings") =>
    Array.isArray(section)
      ? section.map((entryValue, index) => {
          const entry = plainRecord(entryValue);
          return entry
            ? {
                ...entry,
                evidenceRefs: expandRefs(
                  entry.evidenceRefs,
                  `${path}[${index}].evidenceRefs`,
                ),
              }
            : entryValue;
        })
      : section;
  return {
    ...data,
    strengths: expandSection(data.strengths, "strengths"),
    findings: expandSection(data.findings, "findings"),
  };
}

export function paperAnalysisProviderItems(
  items: ConfirmedPaperItem[],
): ConfirmedPaperItem[] {
  return items.map((item, index) => ({
    ...item,
    id: `item-${index + 1}`,
  }));
}

export function restorePaperAnalysisInternalItemIds(
  result: PaperAnalysisResult,
  internalItems: ConfirmedPaperItem[],
): PaperAnalysisResult {
  const internalIdByProviderId = new Map(
    internalItems.map((item, index) => [`item-${index + 1}`, item.id]),
  );
  const restoreRefs = (refs: PaperEvidenceRef[]) =>
    refs.map((reference) => {
      const internalId = internalIdByProviderId.get(reference.itemId);
      if (!internalId) {
        throw new PaperContractError("分析证据引用了未知临时题目标识", {
          code: "unknown_item",
          path: "evidenceRefs.itemId",
        });
      }
      return { ...reference, itemId: internalId };
    });
  return {
    ...result,
    strengths: result.strengths.map((strength) => ({
      ...strength,
      evidenceRefs: restoreRefs(strength.evidenceRefs),
    })),
    findings: result.findings.map((finding) => ({
      ...finding,
      evidenceRefs: restoreRefs(finding.evidenceRefs),
    })),
  };
}

export const paperExtractionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "items", "warnings"],
  properties: {
    schemaVersion: { type: "string", const: "paper-extraction-v1" },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 150,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "sourceAssetId",
          "questionNumber",
          "promptText",
          "studentAnswer",
          "teacherMark",
          "awardedScore",
          "maxScore",
          "pageNumber",
          "confidence",
        ],
        properties: {
          sourceAssetId: { type: "string" },
          questionNumber: { type: "string" },
          promptText: { type: "string" },
          studentAnswer: { type: ["string", "null"] },
          teacherMark: { type: ["string", "null"] },
          awardedScore: { type: ["number", "null"], minimum: 0 },
          maxScore: { type: ["number", "null"], minimum: 0 },
          pageNumber: { type: ["integer", "null"], minimum: 1 },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
      },
    },
    warnings: {
      type: "array",
      maxItems: 20,
      items: { type: "string" },
    },
  },
} as const;

const evidenceRefSchema = {
  type: "object",
  additionalProperties: false,
  required: ["evidenceId"],
  properties: {
    evidenceId: {
      type: "string",
      maxLength: 100,
      pattern: "^item-[0-9]+-(promptText|studentAnswer|teacherMark)-[0-9]+$",
    },
  },
} as const;

const internalKeySchema = {
  type: "string",
  minLength: 1,
  maxLength: 80,
  pattern: "^[A-Za-z0-9][A-Za-z0-9_-]*$",
} as const;

function sequentialKeySchema(prefix: "strength" | "finding" | "step", maximum: number) {
  return {
    ...internalKeySchema,
    enum: Array.from({ length: maximum }, (_, index) => `${prefix}-${index + 1}`),
    description: `The array item at zero-based index n must use ${prefix}-(n+1).`,
  } as const;
}

const strengthKeySchema = sequentialKeySchema("strength", 4);
const findingKeySchema = sequentialKeySchema("finding", 8);
const stepKeySchema = sequentialKeySchema("step", 4);

export const paperAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "schemaVersion",
    "summary",
    "strengths",
    "findings",
    "nextSteps",
    "caution",
  ],
  properties: {
    schemaVersion: { type: "string", const: "paper-analysis-v1" },
    summary: {
      type: "object",
      additionalProperties: false,
      required: [
        "headline",
        "overallAssessment",
        "totalAwardedScore",
        "totalMaxScore",
        "limitations",
      ],
      properties: {
        headline: { type: "string" },
        overallAssessment: { type: "string" },
        totalAwardedScore: { type: "null" },
        totalMaxScore: { type: "null" },
        limitations: {
          type: "array",
          maxItems: 8,
          items: { type: "string" },
        },
      },
    },
    strengths: {
      type: "array",
      maxItems: 4,
      uniqueItems: true,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "title", "evidenceRefs"],
        properties: {
          key: strengthKeySchema,
          title: { type: "string" },
          evidenceRefs: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: evidenceRefSchema,
          },
        },
      },
    },
    findings: {
      type: "array",
      minItems: 0,
      maxItems: 8,
      uniqueItems: true,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "key",
          "priority",
          "type",
          "title",
          "explanation",
          "evidenceRefs",
          "recommendedAction",
        ],
        properties: {
          key: findingKeySchema,
          priority: {
            type: "string",
            enum: ["critical", "high", "medium", "low"],
          },
          type: {
            type: "string",
            enum: [
              "knowledge",
              "method",
              "calculation",
              "reading",
              "time_management",
              "format",
              "unclassified",
            ],
          },
          title: { type: "string" },
          explanation: { type: "string" },
          evidenceRefs: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: evidenceRefSchema,
          },
          recommendedAction: { type: "string" },
        },
      },
    },
    nextSteps: {
      type: "array",
      minItems: 0,
      maxItems: 4,
      uniqueItems: true,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "key",
          "title",
          "objective",
          "sourceFindingKeys",
          "suggestedMinutes",
          "completionEvidence",
        ],
        properties: {
          key: stepKeySchema,
          title: { type: "string" },
          objective: { type: "string" },
          sourceFindingKeys: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            uniqueItems: true,
            items: findingKeySchema,
          },
          suggestedMinutes: { type: "integer", minimum: 5, maximum: 240 },
          completionEvidence: { type: "string" },
        },
      },
    },
    caution: { type: ["string", "null"] },
  },
} as const;

const MAX_STRUCTURED_OUTPUT_CHARS = 200_000;

export function parsePaperStructuredJson(rawText: string): unknown {
  const trimmed = rawText.trim().replace(/^\uFEFF/, "");
  if (!trimmed || trimmed.length > MAX_STRUCTURED_OUTPUT_CHARS) {
    throw new PaperContractError("模型输出长度无效", {
      code: "invalid_output_length",
      path: "$",
      context: { maximumChars: MAX_STRUCTURED_OUTPUT_CHARS },
    });
  }

  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const directCandidate = (fenced?.[1] ?? trimmed).trim();
  if (directCandidate.startsWith("[") && directCandidate.endsWith("]")) {
    throw new PaperContractError("模型输出根节点不能是数组", {
      code: "array_root",
      path: "$",
    });
  }
  if (directCandidate.startsWith("{") && directCandidate.endsWith("}")) {
    return parseJsonObject(directCandidate);
  }

  const candidate = extractUniqueTopLevelObject(trimmed);
  return parseJsonObject(candidate);
}

function parseJsonObject(candidate: string) {
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new PaperContractError("模型输出根节点必须是对象", {
        code: "invalid_root",
        path: "$",
      });
    }
    return parsed;
  } catch (error) {
    if (error instanceof PaperContractError) throw error;
    throw new PaperContractError("模型输出不是有效 JSON 对象", {
      code: "invalid_json",
      path: "$",
    });
  }
}

function extractUniqueTopLevelObject(value: string) {
  let start = -1;
  let end = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (start < 0) {
      if (character === "{") {
        if (value.slice(0, index).trim().endsWith("[")) {
          throw new PaperContractError("模型输出根节点不能是数组", {
            code: "array_root",
            path: "$",
          });
        }
        start = index;
        depth = 1;
      }
      continue;
    }
    if (end >= 0) {
      if (character === "{") {
        throw new PaperContractError("模型输出包含多个 JSON 对象", {
          code: "multiple_json_objects",
          path: "$",
        });
      }
      continue;
    }
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }
    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) end = index + 1;
    }
  }

  if (start < 0 || end < 0 || inString || depth !== 0) {
    throw new PaperContractError("模型输出不包含完整 JSON 对象", {
      code: "incomplete_json",
      path: "$",
    });
  }
  if (value.slice(end).trim().startsWith("]")) {
    throw new PaperContractError("模型输出根节点不能是数组", {
      code: "array_root",
      path: "$",
    });
  }
  return value.slice(start, end);
}

export function validatePaperExtraction(
  value: unknown,
  allowedAssetIds: ReadonlySet<string>,
): PaperExtractionResult {
  const data = record(value, "提取结果必须是 JSON 对象");
  exactKeys(data, ["schemaVersion", "items", "warnings"], "提取结果");
  if (data.schemaVersion !== paperExtractionPromptVersion) {
    throw new PaperContractError("提取结果版本无效");
  }
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 150) {
    throw new PaperContractError("提取结果题目数量无效");
  }
  const items = data.items.map((itemValue, index) => {
    const item = record(itemValue, `第 ${index + 1} 题不是对象`);
    exactKeys(
      item,
      [
        "sourceAssetId",
        "questionNumber",
        "promptText",
        "studentAnswer",
        "teacherMark",
        "awardedScore",
        "maxScore",
        "pageNumber",
        "confidence",
      ],
      `items[${index}]`,
    );
    const sourceAssetId = boundedString(item.sourceAssetId, 1, 100, "sourceAssetId");
    if (!allowedAssetIds.has(sourceAssetId)) {
      throw new PaperContractError("提取结果引用了未知试卷文件");
    }
    const awardedScore = nullableScore(item.awardedScore, "awardedScore");
    const maxScore = nullableScore(item.maxScore, "maxScore");
    if (
      awardedScore !== null &&
      maxScore !== null &&
      awardedScore > maxScore
    ) {
      throw new PaperContractError("题目得分不能高于满分");
    }
    const confidence = finiteNumber(item.confidence, "confidence");
    if (confidence < 0 || confidence > 1) {
      throw new PaperContractError("题目置信度必须位于 0 到 1 之间");
    }
    return {
      sourceAssetId,
      questionNumber: boundedString(item.questionNumber, 1, 80, "questionNumber"),
      promptText: boundedString(item.promptText, 1, 16_000, "promptText"),
      studentAnswer: nullableString(item.studentAnswer, 12_000, "studentAnswer"),
      teacherMark: nullableString(item.teacherMark, 4_000, "teacherMark"),
      awardedScore,
      maxScore,
      pageNumber: nullableInteger(item.pageNumber, 1, 2_000, "pageNumber"),
      confidence,
    };
  });
  return {
    schemaVersion: paperExtractionPromptVersion,
    items,
    warnings: stringArray(data.warnings, 20, 500, "warnings"),
  };
}

export function validatePaperAnalysis(
  value: unknown,
  confirmedItems: ConfirmedPaperItem[],
): PaperAnalysisResult {
  const data = record(value, "分析结果必须是 JSON 对象", {
    code: "invalid_type",
    path: "$",
    context: { expectedType: "object" },
  });
  exactKeys(
    data,
    ["schemaVersion", "summary", "strengths", "findings", "nextSteps", "caution"],
    "$",
  );
  if (data.schemaVersion !== paperAnalysisPromptVersion) {
    throw new PaperContractError("分析结果版本无效", {
      code: "invalid_version",
      path: "schemaVersion",
    });
  }
  const itemMap = new Map(confirmedItems.map((item) => [item.id, item]));
  const summaryValue = record(data.summary, "summary 无效", {
    code: "invalid_type",
    path: "summary",
    context: { expectedType: "object" },
  });
  exactKeys(
    summaryValue,
    [
      "headline",
      "overallAssessment",
      "totalAwardedScore",
      "totalMaxScore",
      "limitations",
    ],
    "summary",
  );
  const summary = {
    headline: boundedString(summaryValue.headline, 1, 200, "summary.headline"),
    overallAssessment: boundedString(
      summaryValue.overallAssessment,
      1,
      2_000,
      "summary.overallAssessment",
    ),
    totalAwardedScore: nullableScore(
      summaryValue.totalAwardedScore,
      "summary.totalAwardedScore",
    ),
    totalMaxScore: nullableScore(summaryValue.totalMaxScore, "summary.totalMaxScore"),
    limitations: stringArray(summaryValue.limitations, 8, 500, "summary.limitations"),
  };

  const strengthsRaw = arrayBetween(data.strengths, 0, 4, "strengths");
  const strengths = strengthsRaw.map((value, index) => {
    const item = record(value, `strengths[${index}] 无效`, {
      code: "invalid_type",
      path: `strengths[${index}]`,
      context: { expectedType: "object" },
    });
    exactKeys(item, ["key", "title", "evidenceRefs"], `strengths[${index}]`);
    return {
      key: boundedKey(item.key, `strengths[${index}].key`),
      title: boundedString(item.title, 1, 300, `strengths[${index}].title`),
      evidenceRefs: validateEvidenceRefs(
        item.evidenceRefs,
        itemMap,
        1,
        6,
        `strengths[${index}].evidenceRefs`,
      ),
    };
  });
  assertUniqueKeys(strengths, "strengths");

  const priorities = new Set(["critical", "high", "medium", "low"]);
  const findingTypes = new Set([
    "knowledge",
    "method",
    "calculation",
    "reading",
    "time_management",
    "format",
    "unclassified",
  ]);
  const findingsRaw = arrayBetween(data.findings, 0, 8, "findings");
  const findings = findingsRaw.map((value, index) => {
    const item = record(value, `findings[${index}] 无效`, {
      code: "invalid_type",
      path: `findings[${index}]`,
      context: { expectedType: "object" },
    });
    exactKeys(
      item,
      [
        "key",
        "priority",
        "type",
        "title",
        "explanation",
        "evidenceRefs",
        "recommendedAction",
      ],
      `findings[${index}]`,
    );
    const priority = enumValue(item.priority, priorities, `findings[${index}].priority`);
    const type = enumValue(item.type, findingTypes, `findings[${index}].type`);
    return {
      key: boundedKey(item.key, `findings[${index}].key`),
      priority: priority as PaperAnalysisResult["findings"][number]["priority"],
      type: type as PaperAnalysisResult["findings"][number]["type"],
      title: boundedString(item.title, 1, 300, `findings[${index}].title`),
      explanation: boundedString(
        item.explanation,
        1,
        2_000,
        `findings[${index}].explanation`,
      ),
      evidenceRefs: validateEvidenceRefs(
        item.evidenceRefs,
        itemMap,
        1,
        8,
        `findings[${index}].evidenceRefs`,
      ),
      recommendedAction: boundedString(
        item.recommendedAction,
        1,
        1_200,
        `findings[${index}].recommendedAction`,
      ),
    };
  });
  assertUniqueKeys(findings, "findings");
  const findingKeys = new Set(findings.map((finding) => finding.key));

  const nextStepsRaw = arrayBetween(data.nextSteps, 0, 4, "nextSteps");
  const nextSteps = nextStepsRaw.map((value, index) => {
    const item = record(value, `nextSteps[${index}] 无效`, {
      code: "invalid_type",
      path: `nextSteps[${index}]`,
      context: { expectedType: "object" },
    });
    exactKeys(
      item,
      [
        "key",
        "title",
        "objective",
        "sourceFindingKeys",
        "suggestedMinutes",
        "completionEvidence",
      ],
      `nextSteps[${index}]`,
    );
    const sourceFindingKeys = strictStringArray(
      item.sourceFindingKeys,
      6,
      80,
      `nextSteps[${index}].sourceFindingKeys`,
      1,
    );
    if (sourceFindingKeys.some((key) => !findingKeys.has(key))) {
      throw new PaperContractError("学习建议引用了未知分析发现", {
        code: "unknown_finding_ref",
        path: `nextSteps[${index}].sourceFindingKeys`,
      });
    }
    const suggestedMinutes = finiteNumber(
      item.suggestedMinutes,
      `nextSteps[${index}].suggestedMinutes`,
    );
    if (!Number.isInteger(suggestedMinutes) || suggestedMinutes < 5 || suggestedMinutes > 240) {
      throw new PaperContractError("建议时长必须是 5 到 240 分钟的整数", {
        code: "invalid_number",
        path: `nextSteps[${index}].suggestedMinutes`,
        context: { minimum: 5, maximum: 240 },
      });
    }
    return {
      key: boundedKey(item.key, `nextSteps[${index}].key`),
      title: boundedString(item.title, 1, 300, `nextSteps[${index}].title`),
      objective: boundedString(
        item.objective,
        1,
        1_200,
        `nextSteps[${index}].objective`,
      ),
      sourceFindingKeys,
      suggestedMinutes,
      completionEvidence: boundedString(
        item.completionEvidence,
        1,
        1_200,
        `nextSteps[${index}].completionEvidence`,
      ),
    };
  });
  assertUniqueKeys(nextSteps, "nextSteps");

  return {
    schemaVersion: paperAnalysisPromptVersion,
    summary,
    strengths,
    findings,
    nextSteps,
    caution: nullableString(data.caution, 1_000, "caution"),
  };
}

export function canonicalisePaperAnalysisServerFields(
  value: unknown,
  confirmedItems: ConfirmedPaperItem[],
): unknown {
  const data = plainRecord(value);
  const summary = plainRecord(data?.summary);
  if (!data || !summary) return value;
  return {
    ...data,
    summary: {
      ...summary,
      totalAwardedScore: confirmedScoreTotal(confirmedItems, "awardedScore"),
      totalMaxScore: confirmedScoreTotal(confirmedItems, "maxScore"),
    },
  };
}

export function validatePaperAnalysisProviderOutput(
  value: unknown,
  confirmedItems: ConfirmedPaperItem[],
  evidenceCatalog: PaperAnalysisEvidenceCatalogEntry[] = [],
) {
  const providerValue = evidenceCatalog.length
    ? expandPaperAnalysisProviderEvidence(value, evidenceCatalog)
    : value;
  assertPaperAnalysisProviderSequentialKeys(providerValue);
  const validated = validatePaperAnalysis(providerValue, confirmedItems);
  if (
    validated.summary.totalAwardedScore !== null ||
    validated.summary.totalMaxScore !== null
  ) {
    throw new PaperContractError("模型输出总分字段必须为 null", {
      code: "provider_total_not_null",
      path: "summary",
    });
  }
  return validated;
}

function assertPaperAnalysisProviderSequentialKeys(value: unknown) {
  const data = plainRecord(value);
  if (!data) return;
  const sections = [
    ["strengths", "strength"],
    ["findings", "finding"],
    ["nextSteps", "step"],
  ] as const;
  for (const [section, prefix] of sections) {
    const entries = data[section];
    if (!Array.isArray(entries)) continue;
    for (const [index, entryValue] of entries.entries()) {
      const entry = plainRecord(entryValue);
      if (!entry || !("key" in entry)) continue;
      boundedSequentialKey(entry.key, prefix, index, `${section}[${index}].key`);
    }
  }
}

function confirmedScoreTotal(
  items: ConfirmedPaperItem[],
  field: "awardedScore" | "maxScore",
) {
  const scores = items
    .map((item) => item[field])
    .filter((score): score is number => score !== null);
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((sum, score) => sum + score, 0) * 100) / 100;
}

function validateEvidenceRefs(
  value: unknown,
  itemMap: ReadonlyMap<string, ConfirmedPaperItem>,
  minimum: number,
  maximum: number,
  path: string,
) {
  return arrayBetween(value, minimum, maximum, path).map(
    (referenceValue, index) => {
      const referencePath = `${path}[${index}]`;
      const reference = record(referenceValue, "evidenceRef 无效", {
        code: "invalid_type",
        path: referencePath,
      });
      exactKeys(
        reference,
        ["itemId", "questionNumber", "field", "quote"],
        referencePath,
      );
      const itemId = boundedExactString(
        reference.itemId,
        1,
        100,
        `${referencePath}.itemId`,
      );
      const item = itemMap.get(itemId);
      if (!item) {
        throw new PaperContractError("分析证据引用了未知题目", {
          code: "unknown_item",
          path: `${referencePath}.itemId`,
          context: { itemId },
        });
      }
      const field = enumValue(
        reference.field,
        new Set(["promptText", "studentAnswer", "teacherMark"]),
        `${referencePath}.field`,
      ) as EvidenceField;
      const quote = boundedString(reference.quote, 1, 500, `${referencePath}.quote`);
      const source = item[field];
      if (!source || !evidenceGroundedInSource(source, quote)) {
        throw new PaperContractError("分析证据无法回指已确认试卷原文", {
          code: "evidence_quote_ungrounded",
          path: `${referencePath}.quote`,
          context: { itemId, field },
        });
      }
      // itemId is the only model-supplied identity. questionNumber is always
      // derived from the authoritative confirmed item. A legacy provider or
      // persisted result may still include questionNumber; it is intentionally
      // ignored so harmless display-format drift cannot invalidate the report.
      return { itemId, questionNumber: item.questionNumber, field, quote };
    },
  );
}

function evidenceGroundedInSource(source: string, quote: string) {
  const normalisedSource = normaliseEvidence(source);
  const normalisedQuote = normaliseEvidence(quote);
  return normalisedQuote.length > 0 && normalisedSource.includes(normalisedQuote);
}

function normaliseEvidence(value: string) {
  return decodeHtmlEntities(value)
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (entity, digits: string) =>
      safeCodePoint(entity, Number.parseInt(digits, 16)),
    )
    .replace(/&#([0-9]+);/g, (entity, digits: string) =>
      safeCodePoint(entity, Number.parseInt(digits, 10)),
    )
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function safeCodePoint(original: string, codePoint: number) {
  if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
    return original;
  }
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return original;
  }
}

function plainRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function record(
  value: unknown,
  message: string,
  options?: PaperContractErrorOptions,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PaperContractError(message, options);
  }
  return value as Record<string, unknown>;
}

function exactKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  field: string,
) {
  const allowed = new Set(allowedKeys);
  const extraKey = Object.keys(value).find((key) => !allowed.has(key));
  if (extraKey) {
    throw new PaperContractError(`${field} 包含未允许字段`, {
      code: "extra_field",
      path: `${field}.${extraKey}`,
      context: { field: extraKey },
    });
  }
}

function boundedString(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
) {
  if (typeof value !== "string") {
    throw new PaperContractError(`${field} 必须是字符串`, {
      code: "invalid_type",
      path: field,
      context: { expectedType: "string" },
    });
  }
  const trimmed = value.trim();
  if (trimmed.length < minimum || trimmed.length > maximum) {
    throw new PaperContractError(`${field} 长度无效`, {
      code: "invalid_length",
      path: field,
      context: { minimum, maximum },
    });
  }
  return trimmed;
}

function boundedExactString(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
) {
  if (typeof value !== "string") {
    throw new PaperContractError(`${field} 必须是字符串`, {
      code: "invalid_type",
      path: field,
      context: { expectedType: "string" },
    });
  }
  if (value.length < minimum || value.length > maximum) {
    throw new PaperContractError(`${field} 长度无效`, {
      code: "invalid_length",
      path: field,
      context: { minimum, maximum },
    });
  }
  return value;
}

function nullableString(value: unknown, maximum: number, field: string) {
  if (value === null) return null;
  return boundedString(value, 1, maximum, field);
}

function finiteNumber(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new PaperContractError(`${field} 必须是有限数字`, {
      code: "invalid_number",
      path: field,
    });
  }
  return value;
}

function nullableScore(value: unknown, field: string) {
  if (value === null) return null;
  const score = finiteNumber(value, field);
  if (score < 0 || score > 1_000 || Math.round(score * 100) !== score * 100) {
    throw new PaperContractError(`${field} 必须是 0 到 1000 之间且最多两位小数`, {
      code: "invalid_number",
      path: field,
      context: { minimum: 0, maximum: 1_000, decimalPlaces: 2 },
    });
  }
  return score;
}

function nullableInteger(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
) {
  if (value === null) return null;
  const number = finiteNumber(value, field);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new PaperContractError(`${field} 必须是有效整数`, {
      code: "invalid_number",
      path: field,
      context: { minimum, maximum, integer: true },
    });
  }
  return number;
}

function stringArray(
  value: unknown,
  maximumItems: number,
  maximumLength: number,
  field: string,
  minimumItems = 0,
) {
  const values = arrayBetween(value, minimumItems, maximumItems, field);
  return values.map((item) => boundedString(item, 1, maximumLength, field));
}

function strictStringArray(
  value: unknown,
  maximumItems: number,
  maximumLength: number,
  field: string,
  minimumItems = 0,
) {
  const values = arrayBetween(value, minimumItems, maximumItems, field);
  return values.map((item) =>
    boundedExactString(item, 1, maximumLength, field),
  );
}

function arrayBetween(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
): unknown[] {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) {
    throw new PaperContractError(`${field} 数量无效`, {
      code: "invalid_count",
      path: field,
      context: { minimum, maximum },
    });
  }
  return value;
}

function boundedKey(value: unknown, field: string) {
  const key = boundedExactString(value, 1, 80, field);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(key)) {
    throw new PaperContractError(`${field} 格式无效`, {
      code: "invalid_format",
      path: field,
      context: { format: "ascii_key" },
    });
  }
  return key;
}

function boundedSequentialKey(
  value: unknown,
  prefix: "strength" | "finding" | "step",
  index: number,
  field: string,
) {
  const key = boundedKey(value, field);
  const expected = `${prefix}-${index + 1}`;
  if (key !== expected) {
    throw new PaperContractError(`${field} 必须按数组位置连续编号`, {
      code: "invalid_format",
      path: field,
      context: { expectedKey: expected },
    });
  }
  return key;
}

function enumValue(value: unknown, allowed: ReadonlySet<string>, field: string) {
  if (typeof value !== "string" || !allowed.has(value)) {
    throw new PaperContractError(`${field} 值无效`, {
      code: "invalid_enum",
      path: field,
      context: { allowed: [...allowed].join("|") },
    });
  }
  return value;
}

function assertUniqueKeys(values: Array<{ key: string }>, field: string) {
  const firstIndexByKey = new Map<string, number>();
  for (const [index, value] of values.entries()) {
    const firstIndex = firstIndexByKey.get(value.key);
    if (firstIndex !== undefined) {
      throw new PaperContractError(`${field} 中存在重复 key`, {
        code: "duplicate_key",
        path: `${field}[${index}].key`,
        context: {
          duplicateKey: value.key,
          firstIndex,
          duplicateIndex: index,
        },
      });
    }
    firstIndexByKey.set(value.key, index);
  }
}

export type PaperContractErrorCode =
  | "analysis_contract_invalid"
  | "analysis_input_too_large"
  | "array_root"
  | "duplicate_key"
  | "evidence_quote_ungrounded"
  | "extra_field"
  | "incomplete_json"
  | "invalid_count"
  | "invalid_enum"
  | "invalid_format"
  | "invalid_json"
  | "invalid_length"
  | "invalid_number"
  | "invalid_output_length"
  | "invalid_root"
  | "invalid_type"
  | "invalid_version"
  | "multiple_json_objects"
  | "provider_total_not_null"
  | "unknown_evidence"
  | "unknown_finding_ref"
  | "unknown_item";

export type PaperContractErrorContextValue = string | number | boolean | null;

export interface PaperContractErrorOptions {
  code?: PaperContractErrorCode;
  path?: string;
  context?: Readonly<Record<string, PaperContractErrorContextValue>>;
}

export class PaperContractError extends Error {
  readonly code: PaperContractErrorCode;
  readonly path: string;
  readonly context: Readonly<Record<string, PaperContractErrorContextValue>>;

  constructor(message: string, options: PaperContractErrorOptions = {}) {
    super(message);
    this.name = "PaperContractError";
    this.code = options.code ?? "analysis_contract_invalid";
    this.path = options.path ?? "$";
    this.context = Object.freeze({ ...(options.context ?? {}) });
  }
}
