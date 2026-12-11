import candidateRoute from "../../../data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json" with { type: "json" };

import {
  adaptiveThresholdAgentVersion,
  deriveAdaptiveThresholdPolicy,
  passesAdaptiveExit,
  type AdaptiveThresholdEvidence,
  type AdaptiveThresholdPolicy,
} from "./growth/adaptive-thresholds.ts";

export const G1_MATH_PATH_AGENT_VERSION = "g1-math-path-agent-v1";
export const G1_ROUTE_ID = candidateRoute.routeId;
export const G1_ROUTE_DIGEST = candidateRoute.integrity.payloadSha256;
export const G1_NODE_COUNT = 14;

export type G1PathMode = "continue_new" | "check_old";
export type G1SelfReportedState = "learned" | "not_learned";
export type G1ProgressStatus =
  | "self_reported_learned"
  | "needs_learning"
  | "candidate_practiced"
  | "candidate_checked"
  | "needs_explanation"
  | "pending_content";

export interface G1InventoryStateInput {
  nodeId: string;
  state: G1SelfReportedState;
}

export interface G1ProgressLike {
  nodeId: string;
  selfReportedState: G1SelfReportedState;
  progressStatus: G1ProgressStatus;
}

export interface G1AssessmentItemSnapshot {
  id: string;
  nodeId: string;
  nodeTitle: string;
  level: "easy" | "medium" | "gaokao_candidate";
  prompt: string;
  expectedAnswer: string;
  solutionSteps: string[];
  academicReviewStatus: "pending_academic_review";
  productEligible: false;
  formalMastery: false;
}

export interface G1SubmittedAnswer {
  itemId: string;
  answer: string;
}

export interface G1AssessmentResult {
  itemId: string;
  nodeId: string;
  answer: string;
  expectedAnswer: string;
  correct: boolean;
  solutionSteps: string[];
}

export function g1RoutePublicDto() {
  return {
    id: candidateRoute.routeId,
    schemaVersion: candidateRoute.schemaVersion,
    title: candidateRoute.title,
    builtAt: candidateRoute.builtAt,
    routeDigest: G1_ROUTE_DIGEST,
    scope: candidateRoute.scope,
    summary: candidateRoute.summary,
    themes: candidateRoute.themes,
    units: candidateRoute.units.map((unit) => ({
      id: unit.id,
      order: unit.order,
      themeId: unit.themeId,
      title: unit.title,
      prerequisites: unit.prerequisites,
      externalPrerequisites: unit.externalPrerequisites,
      standardBasis: unit.standardBasis,
      learningObjectives: unit.learningObjectives,
      methodSteps: unit.methodSteps,
      originalExample: unit.originalExample,
      practiceLevels: unit.practiceDrafts.map((practice) => ({
        level: practice.level,
        prompt: practice.prompt,
        academicReviewStatus: practice.academicReviewStatus,
        productEligible: false as const,
      })),
      academicReviewStatus: "pending_academic_review" as const,
      contentStatus: "candidate_preview" as const,
      humanReviewRequired: true as const,
      productEligible: false as const,
      formalMastery: false as const,
    })),
    governance: {
      ...candidateRoute.governance,
      academicReviewStatus: "pending_academic_review" as const,
      contentStatus: "candidate_preview" as const,
      humanReviewRequired: true as const,
      productEligible: false as const,
      formalCourse: false as const,
      formalMastery: false as const,
      masteryConclusion: false as const,
    },
  };
}

export function validateCandidateRoute() {
  const gaps: Array<{
    nodeId: string | null;
    gapType: "node_not_found" | "training_content_missing" | "assessment_content_missing" | "route_snapshot_mismatch";
    detail: Record<string, unknown>;
  }> = [];
  if (candidateRoute.units.length !== G1_NODE_COUNT || candidateRoute.summary.unitCount !== G1_NODE_COUNT) {
    gaps.push({
      nodeId: null,
      gapType: "route_snapshot_mismatch",
      detail: { expectedNodeCount: G1_NODE_COUNT, actualNodeCount: candidateRoute.units.length },
    });
  }
  const ids = new Set<string>();
  for (const unit of candidateRoute.units) {
    if (ids.has(unit.id)) {
      gaps.push({ nodeId: unit.id, gapType: "route_snapshot_mismatch", detail: { reason: "duplicate_node_id" } });
    }
    ids.add(unit.id);
    if (!unit.learningObjectives.length || !unit.methodSteps.length || !unit.originalExample?.prompt) {
      gaps.push({ nodeId: unit.id, gapType: "training_content_missing", detail: { reason: "explanation_or_method_missing" } });
    }
    const levels = new Set(unit.practiceDrafts.map((practice) => practice.level));
    if (
      unit.practiceDrafts.length !== 3 ||
      !levels.has("easy") ||
      !levels.has("medium") ||
      !levels.has("gaokao_candidate") ||
      unit.practiceDrafts.some((practice) => !practice.prompt || !practice.answer || !practice.solutionSteps.length)
    ) {
      gaps.push({ nodeId: unit.id, gapType: "assessment_content_missing", detail: { reason: "three_level_practice_incomplete" } });
    }
  }
  return { ready: gaps.length === 0, gaps };
}

export function readCompleteInventory(value: unknown): G1InventoryStateInput[] {
  if (!Array.isArray(value) || value.length !== G1_NODE_COUNT) {
    throw new Error("必须一次标记全部 14 个高一数学候选知识点。 ");
  }
  const expectedIds = new Set(candidateRoute.units.map((unit) => unit.id));
  const seen = new Set<string>();
  const states = value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("知识点盘点格式无效。");
    }
    const record = item as Record<string, unknown>;
    const nodeId = typeof record.nodeId === "string" ? record.nodeId : "";
    const state = record.state;
    if (!expectedIds.has(nodeId) || seen.has(nodeId)) {
      throw new Error("知识点盘点包含未知、遗漏或重复节点。");
    }
    if (state !== "learned" && state !== "not_learned") {
      throw new Error("每个知识点只能标记为已学或未学。");
    }
    seen.add(nodeId);
    return { nodeId, state: state as G1SelfReportedState };
  });
  return candidateRoute.units.map((unit) => states.find((state) => state.nodeId === unit.id)!);
}

export function initialProgressStatus(state: G1SelfReportedState): G1ProgressStatus {
  return state === "learned" ? "self_reported_learned" : "needs_learning";
}

export function deriveG1AccuracyThresholdPolicy(
  evidence: readonly AdaptiveThresholdEvidence[],
): AdaptiveThresholdPolicy {
  const base = deriveAdaptiveThresholdPolicy(evidence);
  if (base.mode === "adaptive") return base;
  const rateEvidence = evidence
    .filter((item) => typeof item.correctRate === "number" && Number.isFinite(item.correctRate))
    .slice(-5) as Array<AdaptiveThresholdEvidence & { correctRate: number }>;
  if (rateEvidence.length < 3) return base;
  const weights = rateEvidence.map((_, index) => index + 1);
  const weightedRate = rateEvidence.reduce(
    (sum, item, index) => sum + item.correctRate * weights[index],
    0,
  ) / weights.reduce((sum, weight) => sum + weight, 0);
  const exitRate = Math.min(88, Math.max(75, Math.round(weightedRate - 5)));
  return {
    ...base,
    mode: "adaptive",
    agentVersion: `${G1_MATH_PATH_AGENT_VERSION}+${adaptiveThresholdAgentVersion}`,
    exitAccuracyBps: exitRate * 100,
    evidenceRoundIds: rateEvidence.map((item) => item.roundId),
    evidenceRoundCount: rateEvidence.length,
    confidenceBps: Math.min(8_000, 4_000 + rateEvidence.length * 600),
    reason: [
      `已使用最近 ${rateEvidence.length} 轮服务端判分正确率进行高一候选路径自适应。`,
      `本轮通过线为 ${exitRate}%，必须严格高于；结果仍不是正式掌握认定。`,
    ],
    formalMastery: false,
  };
}

export function planG1Cycle(mode: G1PathMode, progress: readonly G1ProgressLike[]) {
  const ordered = candidateRoute.units.map((unit) => ({
    unit,
    progress: progress.find((item) => item.nodeId === unit.id),
  }));
  const unknownNode = progress.find((item) => !candidateRoute.units.some((unit) => unit.id === item.nodeId));
  if (unknownNode) {
    return {
      ready: false as const,
      gap: { nodeId: unknownNode.nodeId, gapType: "node_not_found" as const, detail: { reason: "progress_node_not_in_route" } },
    };
  }
  if (ordered.some((item) => !item.progress)) {
    const missing = ordered.find((item) => !item.progress)!;
    return {
      ready: false as const,
      gap: { nodeId: missing.unit.id, gapType: "node_not_found" as const, detail: { reason: "inventory_progress_missing" } },
    };
  }
  const targets = mode === "continue_new"
    ? ordered.filter(({ progress: item }) => item!.progressStatus === "needs_learning" || item!.progressStatus === "needs_explanation").slice(0, 1)
    : ordered.filter(({ progress: item }) => item!.selfReportedState === "learned");
  if (!targets.length) {
    return {
      ready: false as const,
      gap: {
        nodeId: null,
        gapType: "assessment_content_missing" as const,
        detail: { reason: mode === "continue_new" ? "no_new_node_remaining" : "no_self_reported_learned_node" },
      },
    };
  }
  return {
    ready: true as const,
    assessmentKind: mode === "continue_new" ? "layered_practice" as const : "diagnostic_check" as const,
    targetNodes: targets.map(({ unit }) => ({ id: unit.id, order: unit.order, title: unit.title })),
  };
}

export function buildG1Assessment(
  cycleId: string,
  mode: G1PathMode,
  targetNodeIds: readonly string[],
): { ready: true; items: G1AssessmentItemSnapshot[] } | {
  ready: false;
  gaps: ReturnType<typeof validateCandidateRoute>["gaps"];
} {
  const gaps: ReturnType<typeof validateCandidateRoute>["gaps"] = [];
  const items: G1AssessmentItemSnapshot[] = [];
  for (const nodeId of targetNodeIds) {
    const unit = candidateRoute.units.find((candidate) => candidate.id === nodeId);
    if (!unit) {
      gaps.push({ nodeId, gapType: "node_not_found", detail: { reason: "assessment_target_not_found" } });
      continue;
    }
    const practices = mode === "continue_new"
      ? unit.practiceDrafts
      : unit.practiceDrafts.filter((practice) => practice.level === "gaokao_candidate");
    if (!practices.length || practices.some((practice) => !practice.answer || !practice.prompt || !practice.solutionSteps.length)) {
      gaps.push({ nodeId, gapType: "assessment_content_missing", detail: { reason: "practice_draft_missing" } });
      continue;
    }
    for (const practice of practices) {
      items.push({
        id: `${cycleId}:${unit.order}:${practice.level}`,
        nodeId: unit.id,
        nodeTitle: unit.title,
        level: practice.level as G1AssessmentItemSnapshot["level"],
        prompt: practice.prompt,
        expectedAnswer: practice.answer,
        solutionSteps: practice.solutionSteps,
        academicReviewStatus: "pending_academic_review",
        productEligible: false,
        formalMastery: false,
      });
    }
  }
  return gaps.length ? { ready: false, gaps } : { ready: true, items };
}

export function gradeG1Assessment(
  items: readonly G1AssessmentItemSnapshot[],
  answersValue: unknown,
  thresholdPolicy: AdaptiveThresholdPolicy,
) {
  const answers = readAnswers(answersValue, items.map((item) => item.id));
  const byId = new Map(answers.map((answer) => [answer.itemId, answer]));
  const results: G1AssessmentResult[] = items.map((item) => {
    const answer = byId.get(item.id)!;
    return {
      itemId: item.id,
      nodeId: item.nodeId,
      answer: answer.answer,
      expectedAnswer: item.expectedAnswer,
      correct: normalizeAnswer(answer.answer) === normalizeAnswer(item.expectedAnswer),
      solutionSteps: item.solutionSteps,
    };
  });
  const correctCount = results.filter((result) => result.correct).length;
  const totalCount = results.length;
  const accuracyBps = Math.round(correctCount * 10_000 / totalCount);
  return {
    answers,
    results,
    correctCount,
    totalCount,
    accuracyBps,
    thresholdBps: thresholdPolicy.exitAccuracyBps,
    passed: passesAdaptiveExit(correctCount, totalCount, thresholdPolicy),
    gradingMode: "server_snapshot_exact_v1" as const,
    formalMastery: false as const,
  };
}

export function buildG1Guidance(results: readonly G1AssessmentResult[]) {
  const failedNodeIds = [...new Set(results.filter((result) => !result.correct).map((result) => result.nodeId))];
  return failedNodeIds.flatMap((nodeId) => {
    const unit = candidateRoute.units.find((candidate) => candidate.id === nodeId);
    if (!unit) return [];
    return [{
      nodeId: unit.id,
      nodeTitle: unit.title,
      explanation: unit.learningObjectives,
      methodSteps: unit.methodSteps,
      example: unit.originalExample,
      nextAction: "review_then_choose_path_again" as const,
      contentStatus: "candidate_preview" as const,
      humanReviewRequired: true as const,
      productEligible: false as const,
      formalMastery: false as const,
    }];
  });
}

export function allNodesBridgeReady(progress: readonly G1ProgressLike[]) {
  if (progress.length !== G1_NODE_COUNT) return false;
  const ids = new Set(progress.map((item) => item.nodeId));
  return candidateRoute.units.every((unit) => ids.has(unit.id)) && progress.every(
    (item) => item.progressStatus === "candidate_practiced" || item.progressStatus === "candidate_checked",
  );
}

export async function digestJson(value: unknown) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readAnswers(value: unknown, expectedItemIds: string[]): G1SubmittedAnswer[] {
  if (!Array.isArray(value) || value.length !== expectedItemIds.length) {
    throw new Error("必须一次提交本轮全部题目的答案。");
  }
  const expected = new Set(expectedItemIds);
  const seen = new Set<string>();
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("答案格式无效。");
    const record = item as Record<string, unknown>;
    const itemId = typeof record.itemId === "string" ? record.itemId : "";
    const answer = typeof record.answer === "string" ? record.answer.trim() : "";
    if (!expected.has(itemId) || seen.has(itemId)) throw new Error("题号未知、遗漏或重复。");
    if (!answer || answer.length > 4_000) throw new Error("答案不能为空且不能超过 4000 字符。");
    seen.add(itemId);
    return { itemId, answer };
  });
}

function normalizeAnswer(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s，。；;：:“”‘’（）()【】\[\]、]/g, "")
    .replace(/元|人|分钟|cm³|cm3/g, "");
}
