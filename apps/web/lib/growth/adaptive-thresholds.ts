export const adaptiveThresholdAgentVersion = "adaptive-learning-threshold-v1";

export interface AdaptiveThresholdEvidence {
  roundId: string;
  score?: number | null;
  correctRate?: number | null;
}

export interface AdaptiveThresholdPolicy {
  mode: "default_insufficient_evidence" | "adaptive";
  agentVersion: string;
  entryScoreX100: number;
  exitAccuracyBps: number;
  comparator: "strictly_greater_than";
  evidenceRoundIds: string[];
  evidenceRoundCount: number;
  confidenceBps: number;
  reason: string[];
  bounds: {
    entryScoreX100: { min: 10_500; max: 12_000 };
    exitAccuracyBps: { min: 7_500; max: 8_800 };
  };
  formalMastery: false;
}

const defaults = {
  entryScoreX100: 11_000,
  exitAccuracyBps: 8_000,
} as const;

/**
 * Produces a bounded, explainable policy from the latest five scored rounds.
 * Thresholds only control the demo learning path; they never establish formal
 * mastery. Three scored rounds are required before the defaults may move.
 */
export function deriveAdaptiveThresholdPolicy(
  sourceEvidence: readonly AdaptiveThresholdEvidence[],
): AdaptiveThresholdPolicy {
  const scored = sourceEvidence
    .filter((item) => finite(item.score) !== null)
    .slice(-5);
  const evidenceRoundIds = scored.map((item) => item.roundId);
  const bounds = {
    entryScoreX100: { min: 10_500 as const, max: 12_000 as const },
    exitAccuracyBps: { min: 7_500 as const, max: 8_800 as const },
  };
  if (scored.length < 3) {
    return {
      mode: "default_insufficient_evidence",
      agentVersion: adaptiveThresholdAgentVersion,
      ...defaults,
      comparator: "strictly_greater_than",
      evidenceRoundIds,
      evidenceRoundCount: scored.length,
      confidenceBps: scored.length * 1_000,
      reason: [
        `目前只有 ${scored.length} 个可评分轮次，少于自适应所需的 3 轮。`,
        "暂用 110 分与 80% 默认门槛，积累证据后再调整。",
      ],
      bounds,
      formalMastery: false,
    };
  }

  const weights = scored.map((_, index) => index + 1);
  const weightedScore = weightedAverage(
    scored.map((item) => finite(item.score)!),
    weights,
  );
  const scoreVariability = standardDeviation(
    scored.map((item) => finite(item.score)!),
  );
  // A learner sees the optional high-score branch when the newest stable level
  // is about five points above the threshold. Round to five points so the rule
  // stays understandable, then clamp to the user-requested 105–120 range.
  const entryScore = clamp(
    roundTo(weightedScore - 5 - Math.min(5, scoreVariability / 2), 5),
    105,
    120,
  );

  const rateEvidence = scored
    .map((item, index) => ({ value: finite(item.correctRate), weight: weights[index] }))
    .filter(
      (item): item is { value: number; weight: number } => item.value !== null,
    );
  const exitRate = rateEvidence.length >= 2
    ? clamp(
        roundTo(
          weightedAverage(
            rateEvidence.map((item) => item.value),
            rateEvidence.map((item) => item.weight),
          ) - 5,
          1,
        ),
        75,
        88,
      )
    : scoreDerivedExitRate(weightedScore);
  const entryScoreX100 = entryScore * 100;
  const exitAccuracyBps = exitRate * 100;
  const confidenceBps = Math.min(
    8000,
    Math.max(
      3500,
      4000 +
        scored.length * 600 +
        rateEvidence.length * 250 -
        Math.round(scoreVariability * 50),
    ),
  );
  const direction =
    entryScoreX100 > defaults.entryScoreX100
      ? "近期成绩较高，因此提高进入专项分流的门槛"
      : entryScoreX100 < defaults.entryScoreX100
        ? "近期成绩仍在发展，因此降低进入专项分流的门槛"
        : "近期成绩接近默认区间，保留默认分流门槛";
  return {
    mode: "adaptive",
    agentVersion: adaptiveThresholdAgentVersion,
    entryScoreX100,
    exitAccuracyBps,
    comparator: "strictly_greater_than",
    evidenceRoundIds,
    evidenceRoundCount: scored.length,
    confidenceBps,
    reason: [
      `${direction}：${entryScore} 分。`,
      `专项最终检测门槛为 ${exitRate}%，仍需严格高于该值。`,
      `本次只使用最近 ${scored.length} 个可评分轮次；近期分数波动约 ${scoreVariability.toFixed(1)} 分，并将结果限制在安全范围内。`,
    ],
    bounds,
    formalMastery: false,
  };
}

export function passesAdaptiveEntry(scoreX100: number, policy: AdaptiveThresholdPolicy) {
  return scoreX100 > policy.entryScoreX100;
}

export function passesAdaptiveExit(
  correctCount: number,
  totalCount: number,
  policy: AdaptiveThresholdPolicy,
) {
  return (
    Number.isSafeInteger(correctCount) &&
    Number.isSafeInteger(totalCount) &&
    totalCount > 0 &&
    correctCount >= 0 &&
    correctCount <= totalCount &&
    correctCount * 10_000 > totalCount * policy.exitAccuracyBps
  );
}

function scoreDerivedExitRate(weightedScore: number) {
  if (weightedScore >= 125) return 85;
  if (weightedScore >= 115) return 82;
  if (weightedScore >= 105) return 80;
  return 75;
}

function weightedAverage(values: number[], weights: number[]) {
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  return values.reduce((sum, value, index) => sum + value * weights[index], 0) /
    weightTotal;
}

function standardDeviation(values: number[]) {
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce(
    (sum, value) => sum + (value - average) ** 2,
    0,
  ) / values.length;
  return Math.sqrt(variance);
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finite(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
