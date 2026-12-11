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
  required: ["itemId", "questionNumber", "field", "quote"],
  properties: {
    itemId: { type: "string" },
    questionNumber: { type: "string" },
    field: {
      type: "string",
      enum: ["promptText", "studentAnswer", "teacherMark"],
    },
    quote: { type: "string" },
  },
} as const;

const internalKeySchema = {
  type: "string",
  minLength: 1,
  maxLength: 80,
  pattern: "^[A-Za-z0-9][A-Za-z0-9_-]*$",
} as const;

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
        totalAwardedScore: { type: ["number", "null"], minimum: 0 },
        totalMaxScore: { type: ["number", "null"], minimum: 0 },
        limitations: {
          type: "array",
          maxItems: 8,
          items: { type: "string" },
        },
      },
    },
    strengths: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "title", "evidenceRefs"],
        properties: {
          key: internalKeySchema,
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
      minItems: 1,
      maxItems: 20,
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
          key: internalKeySchema,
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
      minItems: 1,
      maxItems: 12,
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
          key: internalKeySchema,
          title: { type: "string" },
          objective: { type: "string" },
          sourceFindingKeys: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: internalKeySchema,
          },
          suggestedMinutes: { type: "integer", minimum: 5, maximum: 240 },
          completionEvidence: { type: "string" },
        },
      },
    },
    caution: { type: ["string", "null"] },
  },
} as const;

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
  const data = record(value, "分析结果必须是 JSON 对象");
  exactKeys(
    data,
    ["schemaVersion", "summary", "strengths", "findings", "nextSteps", "caution"],
    "分析结果",
  );
  if (data.schemaVersion !== paperAnalysisPromptVersion) {
    throw new PaperContractError("分析结果版本无效");
  }
  const itemMap = new Map(confirmedItems.map((item) => [item.id, item]));
  const summaryValue = record(data.summary, "summary 无效");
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
    headline: boundedString(summaryValue.headline, 1, 200, "headline"),
    overallAssessment: boundedString(
      summaryValue.overallAssessment,
      1,
      2_000,
      "overallAssessment",
    ),
    totalAwardedScore: nullableScore(
      summaryValue.totalAwardedScore,
      "totalAwardedScore",
    ),
    totalMaxScore: nullableScore(summaryValue.totalMaxScore, "totalMaxScore"),
    limitations: stringArray(summaryValue.limitations, 8, 500, "limitations"),
  };

  const strengthsRaw = arrayBetween(data.strengths, 0, 8, "strengths");
  const strengths = strengthsRaw.map((value, index) => {
    const item = record(value, `strengths[${index}] 无效`);
    exactKeys(item, ["key", "title", "evidenceRefs"], `strengths[${index}]`);
    return {
      key: boundedKey(item.key, `strengths[${index}].key`),
      title: boundedString(item.title, 1, 300, "strength.title"),
      evidenceRefs: validateEvidenceRefs(item.evidenceRefs, itemMap, 1, 6),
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
  const findingsRaw = arrayBetween(data.findings, 1, 20, "findings");
  const findings = findingsRaw.map((value, index) => {
    const item = record(value, `findings[${index}] 无效`);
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
    const priority = enumValue(item.priority, priorities, "priority");
    const type = enumValue(item.type, findingTypes, "type");
    return {
      key: boundedKey(item.key, `findings[${index}].key`),
      priority: priority as PaperAnalysisResult["findings"][number]["priority"],
      type: type as PaperAnalysisResult["findings"][number]["type"],
      title: boundedString(item.title, 1, 300, "finding.title"),
      explanation: boundedString(item.explanation, 1, 2_000, "explanation"),
      evidenceRefs: validateEvidenceRefs(item.evidenceRefs, itemMap, 1, 8),
      recommendedAction: boundedString(
        item.recommendedAction,
        1,
        1_200,
        "recommendedAction",
      ),
    };
  });
  assertUniqueKeys(findings, "findings");
  const findingKeys = new Set(findings.map((finding) => finding.key));

  const nextStepsRaw = arrayBetween(data.nextSteps, 1, 12, "nextSteps");
  const nextSteps = nextStepsRaw.map((value, index) => {
    const item = record(value, `nextSteps[${index}] 无效`);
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
    const sourceFindingKeys = stringArray(
      item.sourceFindingKeys,
      6,
      80,
      "sourceFindingKeys",
      1,
    );
    if (sourceFindingKeys.some((key) => !findingKeys.has(key))) {
      throw new PaperContractError("学习建议引用了未知分析发现");
    }
    const suggestedMinutes = finiteNumber(item.suggestedMinutes, "suggestedMinutes");
    if (!Number.isInteger(suggestedMinutes) || suggestedMinutes < 5 || suggestedMinutes > 240) {
      throw new PaperContractError("建议时长必须是 5 到 240 分钟的整数");
    }
    return {
      key: boundedKey(item.key, `nextSteps[${index}].key`),
      title: boundedString(item.title, 1, 300, "nextStep.title"),
      objective: boundedString(item.objective, 1, 1_200, "objective"),
      sourceFindingKeys,
      suggestedMinutes,
      completionEvidence: boundedString(
        item.completionEvidence,
        1,
        1_200,
        "completionEvidence",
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

export function canonicalisePaperAnalysisKeys(value: unknown): unknown {
  const data = plainRecord(value);
  if (
    !data ||
    !Array.isArray(data.strengths) ||
    !Array.isArray(data.findings) ||
    !Array.isArray(data.nextSteps)
  ) {
    return value;
  }

  const findingRecords = data.findings.map(plainRecord);
  if (findingRecords.some((finding) => !finding || typeof finding.key !== "string")) {
    return value;
  }
  const originalFindingKeys = findingRecords.map((finding) => finding!.key as string);
  const findingKeyMap = new Map<string, string[]>();
  originalFindingKeys.forEach((key, index) => {
    const canonicalKey = `finding-${index + 1}`;
    findingKeyMap.set(key, [...(findingKeyMap.get(key) ?? []), canonicalKey]);
  });
  return {
    ...data,
    strengths: data.strengths.map((entry, index) => {
      const strength = plainRecord(entry);
      return strength ? { ...strength, key: `strength-${index + 1}` } : entry;
    }),
    findings: data.findings.map((entry, index) => {
      const finding = plainRecord(entry);
      return finding ? { ...finding, key: `finding-${index + 1}` } : entry;
    }),
    nextSteps: data.nextSteps.map((entry, index) => {
      const step = plainRecord(entry);
      if (!step) return entry;
      return {
        ...step,
        key: `step-${index + 1}`,
        sourceFindingKeys: Array.isArray(step.sourceFindingKeys)
          ? dedupeReferenceKeys(
              step.sourceFindingKeys.flatMap((key) =>
                typeof key === "string" ? findingKeyMap.get(key) ?? [key] : [key],
              ),
            )
          : step.sourceFindingKeys,
      };
    }),
  };
}

function dedupeReferenceKeys(values: unknown[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    if (typeof value !== "string") return true;
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

export function canonicalisePaperAnalysisEvidenceRefs(
  value: unknown,
  confirmedItems: ConfirmedPaperItem[],
): unknown {
  const data = plainRecord(value);
  if (!data) return value;

  const itemMap = new Map(confirmedItems.map((item) => [item.id, item]));
  const itemsByQuestionNumber = new Map<string, ConfirmedPaperItem[]>();
  confirmedItems.forEach((item) => {
    const key = normaliseQuestionNumber(item.questionNumber);
    itemsByQuestionNumber.set(key, [
      ...(itemsByQuestionNumber.get(key) ?? []),
      item,
    ]);
  });
  const canonicaliseEntries = (entries: unknown) => {
    if (!Array.isArray(entries)) return entries;
    return entries.map((entry) => {
      const recordEntry = plainRecord(entry);
      if (!recordEntry || !Array.isArray(recordEntry.evidenceRefs)) return entry;
      return {
        ...recordEntry,
        evidenceRefs: recordEntry.evidenceRefs.map((referenceValue) => {
          const reference = plainRecord(referenceValue);
          if (!reference || typeof reference.itemId !== "string") {
            return referenceValue;
          }
          const questionNumberMatches =
            typeof reference.questionNumber === "string"
              ? itemsByQuestionNumber.get(
                  normaliseQuestionNumber(reference.questionNumber),
                ) ?? []
              : [];
          const confirmedItem =
            itemMap.get(reference.itemId) ??
            (questionNumberMatches.length === 1 ? questionNumberMatches[0] : undefined);
          return confirmedItem
            ? {
                ...reference,
                itemId: confirmedItem.id,
                questionNumber: confirmedItem.questionNumber,
              }
            : referenceValue;
        }),
      };
    });
  };

  return {
    ...data,
    strengths: canonicaliseEntries(data.strengths),
    findings: canonicaliseEntries(data.findings),
  };
}

function normaliseQuestionNumber(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/^第\s*/u, "")
    .replace(/\s*(?:题|問|问)\s*$/u, "")
    .replace(/[\s.．、:：-]+/g, "")
    .toLocaleLowerCase("zh-CN");
}

function validateEvidenceRefs(
  value: unknown,
  itemMap: ReadonlyMap<string, ConfirmedPaperItem>,
  minimum: number,
  maximum: number,
) {
  return arrayBetween(value, minimum, maximum, "evidenceRefs").map(
    (referenceValue) => {
      const reference = record(referenceValue, "evidenceRef 无效");
      exactKeys(
        reference,
        ["itemId", "questionNumber", "field", "quote"],
        "evidenceRef",
      );
      const itemId = boundedString(reference.itemId, 1, 100, "itemId");
      const item = itemMap.get(itemId);
      if (!item) throw new PaperContractError("分析证据引用了未知题目");
      const questionNumber = boundedString(
        reference.questionNumber,
        1,
        80,
        "questionNumber",
      );
      if (questionNumber !== item.questionNumber) {
        throw new PaperContractError("分析证据题号与题目不一致");
      }
      const field = enumValue(
        reference.field,
        new Set(["promptText", "studentAnswer", "teacherMark"]),
        "field",
      ) as EvidenceField;
      const quote = boundedString(reference.quote, 1, 500, "quote");
      const source = item[field];
      if (!source || !evidenceGroundedInSource(source, quote)) {
        throw new PaperContractError("分析证据无法回指已确认试卷原文");
      }
      return { itemId, questionNumber, field, quote };
    },
  );
}

function evidenceGroundedInSource(source: string, quote: string) {
  if (normaliseEvidence(source).includes(normaliseEvidence(quote))) return true;
  const comparableQuote = normaliseEvidenceFormatting(quote);
  if (comparableQuote.length < 6) return false;
  return normaliseEvidenceFormatting(source).includes(comparableQuote);
}

function normaliseEvidence(value: string) {
  return decodeHtmlEntities(value)
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("zh-CN");
}

function normaliseEvidenceFormatting(value: string) {
  return decodeHtmlEntities(value)
    .normalize("NFKC")
    .replace(/\\(?:left|right)/gi, "")
    .replace(/\\(?:times|cdot)/gi, "*")
    .replace(/\\(?:div)/gi, "/")
    .replace(/\\(?:leq|le)/gi, "<=")
    .replace(/\\(?:geq|ge)/gi, ">=")
    .replace(/\\(?:neq|ne)/gi, "!=")
    .replace(/\\(?:infty)/gi, "∞")
    .replace(/\\[()[\]]|\$/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[−–—]/g, "-")
    .replace(/[×·∙]/g, "*")
    .replace(/÷/g, "/")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/\{([a-z0-9])\}/gi, "$1")
    .replace(/[\^_]([a-z0-9])/gi, "$1")
    .replace(/\s+/g, "")
    .toLocaleLowerCase("zh-CN");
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

function record(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PaperContractError(message);
  }
  return value as Record<string, unknown>;
}

function exactKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  field: string,
) {
  const allowed = new Set(allowedKeys);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    throw new PaperContractError(`${field} 包含未允许字段`);
  }
}

function boundedString(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
) {
  if (typeof value !== "string") throw new PaperContractError(`${field} 必须是字符串`);
  const trimmed = value.trim();
  if (trimmed.length < minimum || trimmed.length > maximum) {
    throw new PaperContractError(`${field} 长度无效`);
  }
  return trimmed;
}

function nullableString(value: unknown, maximum: number, field: string) {
  if (value === null) return null;
  return boundedString(value, 1, maximum, field);
}

function finiteNumber(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new PaperContractError(`${field} 必须是有限数字`);
  }
  return value;
}

function nullableScore(value: unknown, field: string) {
  if (value === null) return null;
  const score = finiteNumber(value, field);
  if (score < 0 || score > 1_000 || Math.round(score * 100) !== score * 100) {
    throw new PaperContractError(`${field} 必须是 0 到 1000 之间且最多两位小数`);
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
    throw new PaperContractError(`${field} 必须是有效整数`);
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

function arrayBetween(
  value: unknown,
  minimum: number,
  maximum: number,
  field: string,
): unknown[] {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) {
    throw new PaperContractError(`${field} 数量无效`);
  }
  return value;
}

function boundedKey(value: unknown, field: string) {
  const key = boundedString(value, 1, 80, field);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(key)) {
    throw new PaperContractError(`${field} 格式无效`);
  }
  return key;
}

function enumValue(value: unknown, allowed: ReadonlySet<string>, field: string) {
  if (typeof value !== "string" || !allowed.has(value)) {
    throw new PaperContractError(`${field} 值无效`);
  }
  return value;
}

function assertUniqueKeys(values: Array<{ key: string }>, field: string) {
  if (new Set(values.map((value) => value.key)).size !== values.length) {
    throw new PaperContractError(`${field} 中存在重复 key`);
  }
}

export class PaperContractError extends Error {}
