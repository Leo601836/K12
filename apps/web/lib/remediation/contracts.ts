export const remediationTiers = ["easy", "medium", "gaokao"] as const;

export type RemediationTier = (typeof remediationTiers)[number];
export type RemediationTargetKind =
  | "knowledge"
  | "method"
  | "calculation"
  | "reading"
  | "format";

export interface RemediationFindingLike {
  key: string;
  type: string;
  title: string;
  explanation: string;
  recommendedAction: string;
}

export interface RemediationCardMatchLike {
  id: string;
  slug: string;
  topicKey: string;
  title: string;
  matchTermsJson: string;
}

export interface RemediationEvidenceRefMatchLike {
  itemId: string;
  quote: string;
}

export interface RemediationConfirmedItemMatchLike {
  id: string;
  promptText: string;
}

export interface MockGradeItem {
  itemId: string;
  targetId: string;
  contentCardId?: string;
  expectedAnswer: string;
  explanation: string;
  explanationSteps?: readonly unknown[];
  answerNormalization?: string;
  questionType?: RemediationQuestionType;
  maxPointsX100?: number;
  gradingSpecJson?: string;
}

export interface MockSubmittedAnswer {
  itemId: string;
  answer: RemediationAnswerValue;
}

export type RemediationQuestionType =
  | "single_choice"
  | "multiple_choice"
  | "fill_blank"
  | "solution";

export type RemediationAnswerValue = string | string[] | Record<string, string>;

export function targetKindForFinding(type: string): RemediationTargetKind {
  if (
    type === "knowledge" ||
    type === "method" ||
    type === "calculation" ||
    type === "reading" ||
    type === "format"
  ) {
    return type;
  }
  if (type === "time_management") return "method";
  return "knowledge";
}

export function matchFindingToContentCard<T extends RemediationCardMatchLike>(
  finding: RemediationFindingLike,
  cards: T[],
  verifiedEvidenceContext = "",
): T | null {
  const summaryHaystack = normalizeMatchText(
    `${finding.title} ${finding.explanation} ${finding.recommendedAction}`,
  );
  const summaryMatch = uniqueCardMatch(cards, summaryHaystack);
  if (summaryMatch) return summaryMatch;

  const evidenceHaystack = normalizeMatchText(verifiedEvidenceContext);
  if (!evidenceHaystack) return null;
  return uniqueCardMatch(cards, `${summaryHaystack}${evidenceHaystack}`);
}

export function buildVerifiedFindingMatchContext(
  evidenceRefs: readonly RemediationEvidenceRefMatchLike[],
  confirmedItems: readonly RemediationConfirmedItemMatchLike[],
) {
  const itemById = new Map(confirmedItems.map((item) => [item.id, item]));
  const includedPromptIds = new Set<string>();
  const segments: string[] = [];
  for (const reference of evidenceRefs) {
    const item = itemById.get(reference.itemId);
    if (!item) continue;
    segments.push(reference.quote);
    if (!includedPromptIds.has(item.id)) {
      segments.push(item.promptText.slice(0, 4_000));
      includedPromptIds.add(item.id);
    }
  }
  return segments.join(" ").slice(0, 12_000);
}

function uniqueCardMatch<T extends RemediationCardMatchLike>(
  cards: T[],
  haystack: string,
): T | null {
  const ranked = cards
    .map((card) => ({ card, score: cardMatchScore(card, haystack) }))
    .filter((entry) => entry.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score || left.card.slug.localeCompare(right.card.slug),
    );
  if (!ranked[0]) return null;
  if (ranked[1] && ranked[0].score - ranked[1].score < 5) return null;
  return ranked[0].card;
}

export function nextAllowedTier(
  attemptedTiers: readonly string[],
): RemediationTier | null {
  const attempted = new Set(attemptedTiers);
  for (let index = 0; index < remediationTiers.length; index += 1) {
    const tier = remediationTiers[index];
    const prerequisites = remediationTiers.slice(0, index);
    if (!attempted.has(tier) && prerequisites.every((item) => attempted.has(item))) {
      return tier;
    }
  }
  return null;
}

export function demoMasteryEligibility(input: {
  demoEnvironment: boolean;
  cycleMode: string;
  masteryPolicy: string;
  targetStatus: string;
  attemptedTiers: readonly string[];
}) {
  if (!input.demoEnvironment) {
    return { eligible: false as const, reason: "demo_environment_required" };
  }
  if (
    input.cycleMode !== "demo" ||
    input.masteryPolicy !== "demo_attempt_completion"
  ) {
    return { eligible: false as const, reason: "demo_policy_required" };
  }
  if (input.targetStatus !== "current") {
    return { eligible: false as const, reason: "target_not_current" };
  }
  const attempted = new Set(input.attemptedTiers);
  if (!remediationTiers.every((tier) => attempted.has(tier))) {
    return { eligible: false as const, reason: "all_tiers_must_be_attempted" };
  }
  return { eligible: true as const, reason: "demo_attempt_completion" };
}

export function normalizeRemediationAnswer(value: string, mode = "choice_uppercase") {
  const trimmed = value.trim();
  if (mode === "choice_uppercase") {
    const upper = trimmed.toUpperCase();
    const match = upper.match(/^[（(]?\s*([A-D])\s*[）)]?\s*[.、:]?\s*$/);
    return match?.[1] ?? upper;
  }
  return trimmed.replace(/\s+/g, " ");
}

export function seededShuffle<T>(values: readonly T[], seed: string): T[] {
  const shuffled = [...values];
  let state = hashSeed(seed) || 0x9e3779b9;
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const randomIndex = (state >>> 0) % (index + 1);
    [shuffled[index], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

export function selectMixedAssessmentItems<
  TTarget extends { id: string; contentCardId: string },
  TAssessment extends {
    id: string;
    contentCardId: string;
    questionType: string;
  },
>(targets: TTarget[], pool: TAssessment[], randomSeed: string) {
  const entries = targets.map((target) => ({
    target,
    candidates: seededShuffle(
      pool.filter((item) => item.contentCardId === target.contentCardId),
      `${randomSeed}:${target.id}`,
    ),
  }));
  if (entries.some((entry) => entry.candidates.length === 0)) {
    throw new Error("assessment_pool_missing");
  }
  const chosen = new Map<string, TAssessment>();
  const usedAssessmentIds = new Set<string>();
  const desiredTypes = [
    "multiple_choice",
    "solution",
    "fill_blank",
    "single_choice",
  ];
  for (const desired of desiredTypes) {
    if (chosen.size >= entries.length) break;
    const availableEntries = seededShuffle(entries, `${randomSeed}:desired:${desired}`);
    const selectedEntry = availableEntries.find(
      (entry) =>
        !chosen.has(entry.target.id) &&
        entry.candidates.some((candidate) => candidate.questionType === desired),
    );
    if (!selectedEntry) continue;
    const selected = selectedEntry.candidates.find(
      (candidate) => candidate.questionType === desired,
    )!;
    chosen.set(selectedEntry.target.id, selected);
    usedAssessmentIds.add(selected.id);
  }
  for (const entry of entries) {
    if (chosen.has(entry.target.id)) continue;
    const selected =
      entry.candidates.find((candidate) => !usedAssessmentIds.has(candidate.id)) ??
      entry.candidates[0];
    chosen.set(entry.target.id, selected);
    usedAssessmentIds.add(selected.id);
  }
  const hasNonChoice = [...chosen.values()].some(
    (assessment) =>
      assessment.questionType === "fill_blank" ||
      assessment.questionType === "solution",
  );
  if (!hasNonChoice) {
    const replacementEntry = seededShuffle(entries, `${randomSeed}:non-choice`).find(
      (entry) =>
        entry.candidates.some(
          (candidate) =>
            candidate.questionType === "fill_blank" ||
            candidate.questionType === "solution",
        ),
    );
    const replacement = replacementEntry?.candidates.find(
      (candidate) =>
        candidate.questionType === "solution" ||
        candidate.questionType === "fill_blank",
    );
    if (!replacementEntry || !replacement) {
      throw new Error("non_choice_assessment_required");
    }
    chosen.set(replacementEntry.target.id, replacement);
  }
  return targets.map((target) => ({
    target,
    assessment: chosen.get(target.id)!,
  }));
}

export function gradeMockSubmission(
  items: readonly MockGradeItem[],
  submittedAnswers: readonly MockSubmittedAnswer[],
) {
  const submittedByItem = new Map(
    submittedAnswers.map((answer) => [answer.itemId, answer.answer]),
  );
  const results = items.map((item) => {
    const submittedAnswer = submittedByItem.get(item.itemId) ?? "";
    const questionType = item.questionType ?? "single_choice";
    const maxPointsX100 = item.maxPointsX100 ?? 100;
    const grading = gradeAnswerValue({
      submittedAnswer,
      expectedAnswer: item.expectedAnswer,
      questionType,
      answerNormalization: item.answerNormalization,
      gradingSpecJson: item.gradingSpecJson,
      maxPointsX100,
    });
    return {
      itemId: item.itemId,
      targetId: item.targetId,
      contentCardId: item.contentCardId ?? null,
      questionType,
      submittedAnswer,
      normalizedAnswer: grading.normalizedAnswer,
      expectedAnswer: item.expectedAnswer,
      isCorrect: grading.isCorrect,
      earnedPointsX100: grading.earnedPointsX100,
      maxPointsX100,
      explanation: item.explanation,
      explanationSteps: item.explanationSteps ?? [],
    };
  });
  const correctCount = results.filter((result) => result.isCorrect).length;
  const totalCount = results.length;
  const earnedPointsX100 = results.reduce(
    (total, result) => total + result.earnedPointsX100,
    0,
  );
  const maxPointsX100 = results.reduce(
    (total, result) => total + result.maxPointsX100,
    0,
  );
  return {
    results,
    correctCount,
    totalCount,
    allCorrect: totalCount > 0 && correctCount === totalCount,
    earnedPointsX100,
    maxPointsX100,
    scoreX100:
      maxPointsX100 === 0
        ? 0
        : Math.round((earnedPointsX100 / maxPointsX100) * 10_000),
  };
}

function gradeAnswerValue(input: {
  submittedAnswer: RemediationAnswerValue;
  expectedAnswer: string;
  questionType: RemediationQuestionType;
  answerNormalization?: string;
  gradingSpecJson?: string;
  maxPointsX100: number;
}) {
  const spec = readGradingSpec(input.gradingSpecJson);
  if (spec.mode === "parts" && Array.isArray(spec.parts)) {
    const submitted = readParts(input.submittedAnswer);
    const normalizedParts: Record<string, string> = {};
    let earnedPointsX100 = 0;
    for (const rawPart of spec.parts) {
      if (!isRecord(rawPart) || typeof rawPart.key !== "string") continue;
      const key = rawPart.key;
      const normalized = normalizeMathComparable(submitted[key] ?? "");
      normalizedParts[key] = normalized;
      const accepted = readAccepted(rawPart.accepted);
      if (accepted.some((answer) => normalizeMathComparable(answer) === normalized)) {
        const points = Number(rawPart.pointsX100);
        if (Number.isSafeInteger(points) && points > 0) earnedPointsX100 += points;
      }
    }
    earnedPointsX100 = Math.min(earnedPointsX100, input.maxPointsX100);
    return {
      normalizedAnswer: normalizedParts,
      earnedPointsX100,
      isCorrect: earnedPointsX100 === input.maxPointsX100,
    };
  }

  if (spec.mode === "rubric_aliases" && Array.isArray(spec.points)) {
    const normalized = normalizeMathComparable(readScalarAnswer(input.submittedAnswer));
    let earnedPointsX100 = 0;
    for (const rawPoint of spec.points) {
      if (!isRecord(rawPoint)) continue;
      const points = Number(rawPoint.pointsX100);
      const aliases = readAccepted(rawPoint.aliases).map(normalizeMathComparable);
      if (
        Number.isSafeInteger(points) &&
        points > 0 &&
        aliases.some((alias) => alias.length > 0 && normalized.includes(alias))
      ) {
        earnedPointsX100 += points;
      }
    }
    earnedPointsX100 = Math.min(earnedPointsX100, input.maxPointsX100);
    return {
      normalizedAnswer: normalized,
      earnedPointsX100,
      isCorrect: earnedPointsX100 === input.maxPointsX100,
    };
  }

  if (spec.mode === "choice_set" || input.questionType === "multiple_choice") {
    const normalized = normalizeChoiceSet(input.submittedAnswer);
    const accepted = readAccepted(spec.accepted);
    const expected = accepted.length
      ? accepted.map((answer) => normalizeChoiceSet(answer))
      : [normalizeChoiceSet(input.expectedAnswer)];
    const isCorrect = expected.includes(normalized);
    return {
      normalizedAnswer: normalized,
      earnedPointsX100: isCorrect ? input.maxPointsX100 : 0,
      isCorrect,
    };
  }

  if (
    spec.mode === "accepted_text" ||
    input.questionType === "fill_blank" ||
    input.questionType === "solution"
  ) {
    const normalized = normalizeMathComparable(readScalarAnswer(input.submittedAnswer));
    const accepted = readAccepted(spec.accepted);
    const expected = accepted.length ? accepted : [input.expectedAnswer];
    const isCorrect = expected.some(
      (answer) => normalizeMathComparable(answer) === normalized,
    );
    return {
      normalizedAnswer: normalized,
      earnedPointsX100: isCorrect ? input.maxPointsX100 : 0,
      isCorrect,
    };
  }

  const submitted = normalizeRemediationAnswer(
    readScalarAnswer(input.submittedAnswer),
    input.answerNormalization,
  );
  const expected = normalizeRemediationAnswer(
    input.expectedAnswer,
    input.answerNormalization,
  );
  const isCorrect = submitted === expected;
  return {
    normalizedAnswer: submitted,
    earnedPointsX100: isCorrect ? input.maxPointsX100 : 0,
    isCorrect,
  };
}

function readGradingSpec(value?: string): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readAccepted(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function readParts(value: RemediationAnswerValue) {
  if (isRecord(value)) return readStringRecord(value);
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      if (isRecord(parsed)) return readStringRecord(parsed);
    } catch {
      return {};
    }
  }
  return {};
}

function readScalarAnswer(value: RemediationAnswerValue) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.join("");
  return JSON.stringify(value);
}

function normalizeChoiceSet(value: RemediationAnswerValue | string) {
  const raw = Array.isArray(value) ? value.join("") : readScalarAnswer(value);
  return [...new Set(raw.toUpperCase().match(/[A-D]/g) ?? [])].sort().join("");
}

function normalizeMathComparable(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replaceAll("，", ",")
    .replaceAll("（", "(")
    .replaceAll("）", ")")
    .replaceAll("＜", "<")
    .replaceAll("＞", ">")
    .replaceAll("＝", "=")
    .replace(/\s+/g, "");
}

function readStringRecord(value: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cardMatchScore(card: RemediationCardMatchLike, haystack: string) {
  const anchor = topicAnchorExpressions[card.topicKey];
  if (!anchor || !anchor.test(haystack)) return 0;
  const terms = parseStringArray(card.matchTermsJson);
  let score = 40;
  for (const rawTerm of terms) {
    const term = normalizeMatchText(rawTerm);
    if (term && haystack.includes(term)) score += 10 + Math.min(term.length, 12);
  }
  const topic = normalizeMatchText(card.topicKey.replaceAll("_", ""));
  const title = normalizeMatchText(card.title);
  if (topic && haystack.includes(topic)) score += 20;
  if (title && haystack.includes(title)) score += 24;
  return score;
}

const topicAnchorExpressions: Record<string, RegExp> = {
  complex: /复数|虚数|共轭|复平面|实部|虚部|i²/,
  approximation: /近似|估算|取整|四舍五入|精确到整数|覆盖量/,
  ellipse: /椭圆|圆锥曲线|离心率|焦点/,
  conic_eccentricity_distinction:
    /双曲线|椭圆.*双曲线|圆锥曲线性质混淆|离心率误用|c²=a²\+b²|e>1/,
  monotonicity: /单调|递增|递减|增区间|减区间/,
  derivative_parameter_discussion:
    /导数|求导|参数讨论|临界点|零点个数|含参不等式|指数函数不等式|参数不等式|e\^x|(?:参数范围|恒成立).{0,24}(?:临界值|边界|端点|等号)|(?:临界值|边界|端点|等号).{0,24}(?:参数范围|恒成立)/,
  spatial_vector_angle: /空间向量|法向量|向量夹角|二面角|平面夹角/,
  telescoping_sequence_sum: /数列|裂项|相消|通项求和|数列求和/,
  multiple_choice_exact_set_checking: /多选|漏选|少选|正确命题|逐项判断/,
  probability_expectation_order: /概率|数学期望|首次成功|尝试次数|尾和公式/,
  solution_completeness_scoring:
    /步骤完整|步骤跳跃|逻辑链|未完成最后一问|最后一问|评分点|过程不完整|解答题.*(?:步骤|完整|跳跃|未完成|逻辑)/,
};

function parseStringArray(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // A malformed demo card must never win matching.
  }
  return [];
}

function normalizeMatchText(value: string) {
  return value.toLowerCase().replace(/[\s，。；：、,.!?！？;:()（）\[\]【】_-]+/g, "");
}

function hashSeed(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
