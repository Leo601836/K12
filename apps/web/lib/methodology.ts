export const METHODOLOGY_BASELINE_START = "2023-07-22T00:00:00+08:00";
export const METHODOLOGY_BASELINE_END = "2026-07-22T23:59:59+08:00";
export const METHODOLOGY_MATRIX_VERSION = "methodology-matrix-v1";
export const METHODOLOGY_ASSESSMENT_VERSION = "methodology-quality-v1";

export const METHODOLOGY_PLATFORMS = new Set(["bilibili", "douyin", "web"]);
export const METHODOLOGY_PRIORITY_LEVELS = new Set(["highest", "high", "normal"]);
export const METHODOLOGY_GRADE_STAGES = new Set(["g1", "g2", "g3", "all", "unknown"]);
export const METHODOLOGY_REVISION_ROUNDS = new Set([
  "daily",
  "first_round",
  "second_round",
  "third_round",
  "sprint",
  "unknown",
]);
export const METHODOLOGY_CONTENT_ROLES = new Set([
  "concept_explanation",
  "method_strategy",
  "problem_solving",
  "mistake_prevention",
  "exam_strategy",
  "study_planning",
  "review_system",
  "writing_framework",
  "memorization",
  "experiment",
  "unknown",
]);
export const METHODOLOGY_SUBJECTS = new Set([
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
  "informatics",
]);

type ReviewGate = {
  teacherReviewed?: boolean;
  rightsApproved?: boolean;
  privacyApproved?: boolean;
};

export function resolveMethodologyReviewStatus({
  teacherReviewed = false,
  rightsApproved = false,
  privacyApproved = false,
}: ReviewGate = {}) {
  return teacherReviewed && rightsApproved && privacyApproved
    ? "approved"
    : "pending_review";
}

type Metrics = {
  views?: number | null;
  likes?: number | null;
  favorites?: number | null;
  comments?: number | null;
  shares?: number | null;
  coins?: number | null;
};

type FeedbackAggregate = {
  sampleSize?: number | null;
  helpfulnessCount?: number | null;
  clarityCount?: number | null;
  transferCount?: number | null;
  confusionCount?: number | null;
};

type QualityInput = {
  metrics?: Metrics;
  feedback?: FeedbackAggregate;
  academicScore?: number;
  methodologyScore?: number;
  metadataCompleteness?: number;
  publishedAt?: string | Date | null;
  observedAt?: string | Date;
  riskPenalty?: number;
  teacherReviewed?: boolean;
  rightsApproved?: boolean;
  privacyApproved?: boolean;
};

export type MethodologyQualityScore = {
  popularityScoreBps: number;
  feedbackScoreBps: number;
  academicScoreBps: number;
  methodologyScoreBps: number;
  recencyScoreBps: number;
  evidenceConfidenceBps: number;
  riskPenaltyBps: number;
  totalScoreBps: number;
  ratingTier: "S" | "A" | "B" | "C" | "watchlist" | "pending_review";
  reviewStatus: "approved" | "pending_review";
};

/**
 * Produces a transparent candidate score. Engagement is only 25% of the total;
 * an item cannot receive a publishable tier until academic, rights, and privacy
 * review are all complete. Missing public metrics remain unknown and score 0;
 * callers must never coerce platform-unavailable values to a factual zero.
 */
export function scoreMethodologyContent(
  input: QualityInput,
): MethodologyQualityScore {
  const metrics = input.metrics ?? {};
  const feedback = input.feedback ?? {};
  const views = countOrNull(metrics.views);
  const likes = countOrNull(metrics.likes);
  const favorites = countOrNull(metrics.favorites);
  const comments = countOrNull(metrics.comments);
  const shares = countOrNull(metrics.shares);
  const coins = countOrNull(metrics.coins);

  const viewScore = views === null ? 0 : logarithmicScore(views, 10_000_000);
  const likeRateScore = rateScore(likes, views, 0.08);
  const saveRateScore = rateScore(sumKnown(favorites, coins), views, 0.08);
  const commentRateScore = rateScore(comments, views, 0.02);
  const shareRateScore = rateScore(shares, views, 0.02);
  const popularity =
    viewScore * 0.4 +
    likeRateScore * 0.2 +
    saveRateScore * 0.2 +
    commentRateScore * 0.1 +
    shareRateScore * 0.1;

  const sampleSize = countOrNull(feedback.sampleSize) ?? 0;
  const helpfulness = boundedRatio(feedback.helpfulnessCount, sampleSize);
  const clarity = boundedRatio(feedback.clarityCount, sampleSize);
  const transfer = boundedRatio(feedback.transferCount, sampleSize);
  const confusion = boundedRatio(feedback.confusionCount, sampleSize);
  const feedbackScore =
    sampleSize === 0
      ? 0
      : clamp100((helpfulness * 0.35 + clarity * 0.35 + transfer * 0.3 - confusion * 0.25) * 100);

  const academic = clamp100(input.academicScore ?? 0);
  const methodology = clamp100(input.methodologyScore ?? 0);
  const recency = recencyScore(input.publishedAt, input.observedAt);
  const riskPenalty = clamp100(input.riskPenalty ?? 0);
  const total = clamp100(
    popularity * 0.25 +
      feedbackScore * 0.2 +
      academic * 0.25 +
      methodology * 0.2 +
      recency * 0.1 -
      riskPenalty,
  );

  const metricCompleteness = [views, likes, favorites, comments, shares]
    .filter((value) => value !== null).length / 5;
  const feedbackConfidence = Math.min(1, Math.log10(sampleSize + 1) / 2);
  const evidenceConfidence = clamp100(
    clamp100(input.metadataCompleteness ?? 0) * 0.5 +
      metricCompleteness * 100 * 0.25 +
      feedbackConfidence * 100 * 0.25,
  );
  const reviewStatus = resolveMethodologyReviewStatus({
    teacherReviewed: input.teacherReviewed,
    rightsApproved: input.rightsApproved,
    privacyApproved: input.privacyApproved,
  });

  return {
    popularityScoreBps: toBasisPoints(popularity),
    feedbackScoreBps: toBasisPoints(feedbackScore),
    academicScoreBps: toBasisPoints(academic),
    methodologyScoreBps: toBasisPoints(methodology),
    recencyScoreBps: toBasisPoints(recency),
    evidenceConfidenceBps: toBasisPoints(evidenceConfidence),
    riskPenaltyBps: toBasisPoints(riskPenalty),
    totalScoreBps: toBasisPoints(total),
    ratingTier: reviewStatus === "approved" ? tierFor(total) : "pending_review",
    reviewStatus,
  };
}

export function nullablePublicMetric(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("互动指标必须是非负整数或 NULL");
  }
  return parsed;
}

function tierFor(score: number): MethodologyQualityScore["ratingTier"] {
  if (score >= 85) return "S";
  if (score >= 75) return "A";
  if (score >= 65) return "B";
  if (score >= 55) return "C";
  return "watchlist";
}

function recencyScore(publishedAt: QualityInput["publishedAt"], observedAt: QualityInput["observedAt"]) {
  if (!publishedAt) return 0;
  const published = publishedAt instanceof Date
    ? publishedAt.getTime()
    : new Date(publishedAt).getTime();
  const observed = observedAt instanceof Date
    ? observedAt.getTime()
    : new Date(observedAt ?? Date.now()).getTime();
  if (!Number.isFinite(published) || !Number.isFinite(observed) || published > observed) return 0;
  const ageDays = (observed - published) / 86_400_000;
  if (ageDays <= 180) return 100;
  return clamp100(100 * (1 - (ageDays - 180) / (3 * 365 - 180)));
}

function countOrNull(value: number | null | undefined) {
  return value === null || value === undefined ? null : nullablePublicMetric(value);
}

function sumKnown(left: number | null, right: number | null) {
  if (left === null && right === null) return null;
  return (left ?? 0) + (right ?? 0);
}

function boundedRatio(value: number | null | undefined, denominator: number) {
  const count = countOrNull(value) ?? 0;
  return denominator > 0 ? Math.min(1, count / denominator) : 0;
}

function rateScore(value: number | null, views: number | null, cap: number) {
  if (value === null || views === null || views === 0) return 0;
  return clamp100((value / views / cap) * 100);
}

function logarithmicScore(value: number, reference: number) {
  return clamp100((Math.log10(value + 1) / Math.log10(reference + 1)) * 100);
}

function clamp100(value: number) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function toBasisPoints(value: number) {
  return Math.round(clamp100(value) * 100);
}
