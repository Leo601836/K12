import {
  deriveAdaptiveThresholdPolicy,
  type AdaptiveThresholdPolicy,
} from "./adaptive-thresholds.ts";

export const learnerGrowthAgentVersion = "learner-growth-evidence-v2";

export interface GrowthRoundEvidence {
  id: string;
  roundNumber: number;
  roundKind: string;
  title: string;
  status: string;
  startedAt: string;
  summary: Record<string, unknown>;
  events: Array<{
    type: string;
    payload: Record<string, unknown>;
  }>;
}

export interface LearnerGrowthResult {
  agentVersion: string;
  status: "succeeded" | "insufficient_evidence";
  formalMastery: false;
  growthPath: Array<{
    roundId: string;
    roundNumber: number;
    kind: string;
    label: string;
    score: number | null;
    correctRate: number | null;
    evidence: string[];
  }>;
  nextSteps: Array<{
    key: string;
    title: string;
    reason: string;
    available: boolean;
  }>;
  learningStyle: {
    label: string;
    confidence: "insufficient" | "low" | "medium";
    evidence: string[];
    caveat: string;
  };
  confidenceBps: number;
  evidenceSummary: {
    roundCount: number;
    completedRoundCount: number;
    practiceAttemptCount: number;
    assessmentCount: number;
  };
  thresholdPolicy: AdaptiveThresholdPolicy;
  disclaimer: string;
}

const disclaimer =
  "这是由当前学习记录生成的个性化建议，不是正式掌握结论；证据不足时只给下一步采样建议。";

export function analyzeLearnerGrowth(
  sourceRounds: GrowthRoundEvidence[],
): LearnerGrowthResult {
  const rounds = [...sourceRounds].sort(
    (left, right) => left.roundNumber - right.roundNumber,
  );
  const growthPath = rounds.map((round) => {
    const score = roundScore(round);
    const correctRate = roundCorrectRate(round);
    const evidence: string[] = [];
    if (score !== null) evidence.push(`整卷得分 ${formatNumber(score)} 分`);
    if (correctRate !== null) {
      evidence.push(`本轮正确率 ${formatNumber(correctRate)}%`);
    }
    const practiceCount = round.events.filter(
      (event) => event.type === "practice.submitted",
    ).length;
    if (practiceCount > 0) evidence.push(`完成 ${practiceCount} 次分层练习`);
    if (evidence.length === 0) evidence.push("本轮已有记录，但尚无可比较成绩");
    return {
      roundId: round.id,
      roundNumber: round.roundNumber,
      kind: round.roundKind,
      label: round.title,
      score,
      correctRate,
      evidence,
    };
  });

  const events = rounds.flatMap((round) => round.events);
  const practiceAttempts = events.filter(
    (event) => event.type === "practice.submitted",
  );
  const assessments = events.filter((event) =>
    ["assessment.submitted", "full_exam.submitted", "specialization.assessed"].includes(
      event.type,
    ),
  );
  const completedRoundCount = rounds.filter((round) =>
    ["completed", "follow_up_ready"].includes(round.status),
  ).length;
  const evidenceSummary = {
    roundCount: rounds.length,
    completedRoundCount,
    practiceAttemptCount: practiceAttempts.length,
    assessmentCount: assessments.length,
  };
  const latest = rounds.at(-1) ?? null;
  const latestPath = growthPath.at(-1) ?? null;
  const thresholdPolicy = deriveAdaptiveThresholdPolicy(
    growthPath.map((round) => ({
      roundId: round.roundId,
      score: round.score,
      correctRate: round.correctRate,
    })),
  );
  const nextSteps = buildNextSteps(latest, latestPath, thresholdPolicy);
  const learningStyle = inferLearningStyle(rounds, practiceAttempts);
  const enoughForDirection = rounds.length > 0;
  const confidenceBps = enoughForDirection
    ? Math.min(
        6500,
        1600 + rounds.length * 700 + practiceAttempts.length * 120 + assessments.length * 250,
      )
    : 0;

  return {
    agentVersion: learnerGrowthAgentVersion,
    status: enoughForDirection ? "succeeded" : "insufficient_evidence",
    formalMastery: false,
    growthPath,
    nextSteps,
    learningStyle,
    confidenceBps,
    evidenceSummary,
    thresholdPolicy,
    disclaimer,
  };
}

function buildNextSteps(
  latest: GrowthRoundEvidence | null,
  latestPath: LearnerGrowthResult["growthPath"][number] | null,
  thresholdPolicy: AdaptiveThresholdPolicy,
) {
  if (!latest || !latestPath) {
    return [
      {
        key: "complete_first_round",
        title: "先完成一轮可评分学习",
        reason: "目前没有学习轮次证据，不能拟合个人学习方式。",
        available: true,
      },
    ];
  }
  if (
    latest.roundKind === "specialized_training" &&
    latestPath.correctRate !== null &&
    latestPath.correctRate * 100 > thresholdPolicy.exitAccuracyBps
  ) {
    return [
      {
        key: "reselect_specialization",
        title: "本专项已通过，可重新选题",
        reason: `最终检测正确率 ${formatNumber(latestPath.correctRate)}%，严格高于本次个人门槛 ${thresholdPolicy.exitAccuracyBps / 100}%。`,
        available: true,
      },
      {
        key: "return_paper_loop",
        title: "回到综合套题循环",
        reason: "用综合卷检查专项能力能否迁移。",
        available: true,
      },
    ];
  }
  if (latest.roundKind === "specialized_training") {
    return [
      {
        key: "continue_specialization",
        title: "继续当前专项",
        reason:
          latestPath.correctRate === null
            ? "还没有最终检测证据。"
            : `最终检测正确率 ${formatNumber(latestPath.correctRate)}%，尚未严格高于本次个人门槛 ${thresholdPolicy.exitAccuracyBps / 100}%。`,
        available: true,
      },
    ];
  }
  if (
    latestPath.score !== null &&
    latestPath.score * 100 > thresholdPolicy.entryScoreX100
  ) {
    return [
      {
        key: "choose_specialization",
        title: "选择专项训练",
        reason: `最近完整卷 ${formatNumber(latestPath.score)} 分，高于本次个人门槛 ${thresholdPolicy.entryScoreX100 / 100} 分。`,
        available: true,
      },
      {
        key: "continue_paper_loop",
        title: "继续套题循环",
        reason: "保持完整卷诊断与补弱节奏。",
        available: true,
      },
    ];
  }
  return [
    {
      key: "continue_paper_loop",
      title: "继续当前套题补弱循环",
      reason:
        latestPath.score === null
          ? "还没有可核验的 150 分完整卷成绩。"
          : `最近完整卷 ${formatNumber(latestPath.score)} 分，尚未高于本次个人门槛 ${thresholdPolicy.entryScoreX100 / 100} 分。`,
      available: true,
    },
  ];
}

function inferLearningStyle(
  rounds: GrowthRoundEvidence[],
  practiceAttempts: GrowthRoundEvidence["events"],
): LearnerGrowthResult["learningStyle"] {
  if (rounds.length < 3 || practiceAttempts.length < 6) {
    return {
      label: "尚待观察",
      confidence: "insufficient",
      evidence: [
        `当前仅 ${rounds.length} 轮、${practiceAttempts.length} 次分层练习`,
        "至少需要 3 轮且 6 次练习，才能给出初步偏好",
      ],
      caveat: "不能把单轮表现当作稳定学习风格。",
    };
  }
  const correctCount = practiceAttempts.filter(
    (event) => event.payload.isCorrect === true,
  ).length;
  const accuracy = correctCount / practiceAttempts.length;
  if (accuracy >= 0.75) {
    return {
      label: "短讲解后立即分层练习",
      confidence: rounds.length >= 5 ? "medium" : "low",
      evidence: [
        `${practiceAttempts.length} 次分层练习中 ${correctCount} 次正确`,
        `覆盖 ${rounds.length} 个学习轮次`,
      ],
      caveat: "这是行为数据拟合出的候选方式，仍需后续轮次交叉验证。",
    };
  }
  return {
    label: "讲解—示例—订正—再测",
    confidence: rounds.length >= 5 ? "medium" : "low",
    evidence: [
      `${practiceAttempts.length} 次分层练习中 ${correctCount} 次正确`,
      "当前更需要在新题前保留示例和订正步骤",
    ],
    caveat: "这是行为数据拟合出的候选方式，仍需后续轮次交叉验证。",
  };
}

function roundScore(round: GrowthRoundEvidence) {
  const direct = finiteNumber(round.summary.score);
  if (direct !== null) return direct;
  const fullExam = [...round.events]
    .reverse()
    .find((event) => event.type === "full_exam.submitted");
  const earnedX100 = finiteNumber(fullExam?.payload.earnedPointsX100);
  return earnedX100 === null ? null : earnedX100 / 100;
}

function roundCorrectRate(round: GrowthRoundEvidence) {
  const direct = finiteNumber(round.summary.correctRate);
  if (direct !== null) return direct;
  const assessment = [...round.events]
    .reverse()
    .find((event) =>
      ["specialization.assessed", "full_exam.submitted", "assessment.submitted"].includes(
        event.type,
      ),
    );
  const correct = finiteNumber(assessment?.payload.correctCount);
  const total = finiteNumber(assessment?.payload.totalCount);
  if (correct === null || total === null || total <= 0) return null;
  return (correct / total) * 100;
}

function finiteNumber(value: unknown) {
  const number = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
