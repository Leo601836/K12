import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";

import { getDb } from "../../db";
import {
  auditEvents,
  paperAnalyses,
  paperCases,
  paperItems,
  remediationAssessmentItems,
  remediationContentCardDetails,
  remediationContentCards,
  remediationCycles,
  remediationExercises,
  remediationFullExamBankItems,
  remediationFullExamItems,
  remediationFullExamSubmissions,
  remediationFullExams,
  remediationFullExamTemplates,
  remediationMockExams,
  remediationMockItems,
  remediationMockSubmissions,
  remediationExplanationDetails,
  remediationTargetAttempts,
  remediationTargets,
  studyPlanItems,
  studyPlans,
} from "../../db/schema";
import { RequestBodyError } from "../http";
import {
  PaperContractError,
  validatePaperAnalysis,
  type ConfirmedPaperItem,
  type PaperAnalysisResult,
} from "../papers/contracts";
import { getRuntimeValue } from "../runtime-env";
import {
  buildVerifiedFindingMatchContext,
  demoMasteryEligibility,
  gradeMockSubmission,
  matchFindingToContentCard,
  nextAllowedTier,
  normalizeRemediationAnswer,
  remediationTiers,
  selectMixedAssessmentItems,
  seededShuffle,
  targetKindForFinding,
  type RemediationAnswerValue,
} from "./contracts";

const remediationDisclaimer =
  "阶段0.5高三数学本地演示：内容为平台原创合成草案，不是高考真题、预测题或正式题库；Demo 掌握只表示完成规定尝试，不构成正式掌握认定。";

export interface CreateCycleInput {
  paperId: string;
  analysisId: string;
  studyPlanId: string;
}

export interface AttemptInput {
  exerciseId: string;
  answer: string;
  expectedCycleVersion?: number;
}

export interface VersionInput {
  expectedCycleVersion?: number;
}

export interface MockSubmissionInput extends VersionInput {
  answers: Array<{ itemId: string; answer: RemediationAnswerValue }>;
}

export interface FullExamSubmissionInput extends VersionInput {
  answers: Array<{ itemId: string; answer: RemediationAnswerValue }>;
  expectedFullExamVersion?: number;
}

export function isRemediationDemoEnvironment(request: Request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    getRuntimeValue("REMEDIATION_DEMO_MODE") === "1"
  );
}

export async function listRemediationCycles(sessionId: string, studyPlanId: string) {
  const db = getDb();
  const plan = await db.query.studyPlans.findFirst({
    where: and(eq(studyPlans.id, studyPlanId), eq(studyPlans.sessionId, sessionId)),
  });
  if (!plan) throw new RequestBodyError("补弱计划不存在或不属于当前会话。", 404);
  const rows = await db
    .select()
    .from(remediationCycles)
    .where(
      and(
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.studyPlanId, studyPlanId),
      ),
    )
    .orderBy(desc(remediationCycles.cycleNumber));
  const cycles = [];
  for (const row of rows) {
    const detail = await loadRemediationCycleDetail(sessionId, row.id);
    cycles.push(cycleSummary(detail));
  }
  return cycles;
}

export async function createRemediationCycle(
  sessionId: string,
  input: CreateCycleInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({ plan: studyPlans, analysis: paperAnalyses, paper: paperCases })
    .from(studyPlans)
    .innerJoin(paperAnalyses, eq(studyPlans.analysisId, paperAnalyses.id))
    .innerJoin(paperCases, eq(studyPlans.paperId, paperCases.id))
    .where(
      and(
        eq(studyPlans.id, input.studyPlanId),
        eq(studyPlans.sessionId, sessionId),
        eq(studyPlans.paperId, input.paperId),
        eq(studyPlans.analysisId, input.analysisId),
        eq(paperAnalyses.id, input.analysisId),
        eq(paperAnalyses.sessionId, sessionId),
        eq(paperCases.id, input.paperId),
        eq(paperCases.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) {
    throw new RequestBodyError(
      "试卷、分析报告与补弱计划不存在、关联不一致或不属于当前会话。",
      404,
    );
  }
  if (
    owned.paper.grade !== "高三" ||
    owned.paper.track !== "gaokao" ||
    owned.paper.subject !== "math"
  ) {
    throw new RequestBodyError("阶段0.5逐点补弱目前只开放高三高考数学。", 422);
  }
  if (
    owned.analysis.status !== "succeeded" ||
    owned.analysis.staleAt !== null ||
    owned.analysis.parseVersion !== owned.paper.currentParseVersion
  ) {
    throw new RequestBodyError("分析报告不是当前试卷版本的成功报告，请重新分析。", 409);
  }
  const [currentAnalysis] = await db
    .select({ id: paperAnalyses.id })
    .from(paperAnalyses)
    .where(
      and(
        eq(paperAnalyses.paperId, owned.paper.id),
        eq(paperAnalyses.sessionId, sessionId),
        eq(paperAnalyses.status, "succeeded"),
        eq(paperAnalyses.parseVersion, owned.paper.currentParseVersion),
        isNull(paperAnalyses.staleAt),
      ),
    )
    .orderBy(desc(paperAnalyses.createdAt))
    .limit(1);
  if (!currentAnalysis || currentAnalysis.id !== owned.analysis.id) {
    throw new RequestBodyError("请选择当前最新的成功分析报告。", 409);
  }

  const existing = await db
    .select({ id: remediationCycles.id })
    .from(remediationCycles)
    .where(
      and(
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.studyPlanId, owned.plan.id),
      ),
    )
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  if (existing[0]) {
    return { cycle: await loadRemediationCycleDetail(sessionId, existing[0].id), created: false };
  }
  if (
    owned.plan.status !== "draft" &&
    owned.plan.status !== "active" &&
    owned.plan.status !== "completed"
  ) {
    throw new RequestBodyError(
      "只有草稿、已启动计划或尚未升级的历史已完成计划可以进入新版逐点补弱。",
      409,
    );
  }

  const confirmedRows = await db
    .select()
    .from(paperItems)
    .where(
      and(
        eq(paperItems.paperId, owned.paper.id),
        eq(paperItems.parseVersion, owned.analysis.parseVersion),
      ),
    )
    .orderBy(asc(paperItems.itemOrder));
  if (
    confirmedRows.length === 0 ||
    confirmedRows.some((item) => item.reviewStatus !== "confirmed")
  ) {
    throw new RequestBodyError("逐点补弱必须基于全部人工确认的题目证据。", 409);
  }
  const confirmedItems = confirmedRows.map(toConfirmedPaperItem);
  const analysis = readVerifiedAnalysis(owned.analysis.resultJson, confirmedItems);
  const planItems = await db
    .select({
      itemOrder: studyPlanItems.itemOrder,
      sourceFindingKey: studyPlanItems.sourceFindingKey,
    })
    .from(studyPlanItems)
    .where(eq(studyPlanItems.planId, owned.plan.id))
    .orderBy(asc(studyPlanItems.itemOrder));
  if (planItems.length === 0) {
    throw new RequestBodyError("补弱计划没有已选择的分析问题，不能扩张为整份报告的全部问题。", 409);
  }
  const rawFindingKeys = planItems.flatMap((item) =>
    readPlanFindingKeys(item.sourceFindingKey, item.itemOrder),
  );
  const deduplicatedFindingKeys = [
    ...new Set(
      rawFindingKeys.filter((key, index) => rawFindingKeys.indexOf(key) !== index),
    ),
  ];
  const selectedFindingKeys = rawFindingKeys.filter(
    (key, index) => rawFindingKeys.indexOf(key) === index,
  );
  const findingByKey = new Map(analysis.findings.map((finding) => [finding.key, finding]));
  const missingFindingKeys = selectedFindingKeys.filter((key) => !findingByKey.has(key));
  if (missingFindingKeys.length > 0) {
    throw new RequestBodyError(
      `补弱计划引用的分析问题 ${missingFindingKeys.join("、")} 已失效，请重新生成计划。`,
      409,
    );
  }
  const selectedFindings = selectedFindingKeys.map((key) => findingByKey.get(key)!);

  const availableCards = await db
    .select()
    .from(remediationContentCards)
    .where(
      and(
        eq(remediationContentCards.grade, "高三"),
        eq(remediationContentCards.track, "gaokao"),
        eq(remediationContentCards.subject, "math"),
        eq(remediationContentCards.releaseStatus, "demo_only"),
        eq(remediationContentCards.sourceKind, "platform_synthesis_draft"),
        eq(remediationContentCards.usageScope, "remediation_demo"),
      ),
    );
  const latestCardByTopic = new Map<string, (typeof availableCards)[number]>();
  for (const card of availableCards) {
    const current = latestCardByTopic.get(card.topicKey);
    if (!current || card.version > current.version) latestCardByTopic.set(card.topicKey, card);
  }
  const cards = [...latestCardByTopic.values()];
  const matched = selectedFindings.map((finding) => ({
    finding,
    card: matchFindingToContentCard(
      finding,
      cards,
      buildVerifiedFindingMatchContext(finding.evidenceRefs, confirmedItems),
    ),
  }));
  const unmatched = matched.filter((item) => !item.card).map((item) => item.finding.key);
  if (unmatched.length > 0) {
    throw new RequestBodyError(
      `分析发现 ${unmatched.join("、")} 未能唯一匹配到阶段0.5演示题卡，不能用无关内容替代。`,
      422,
    );
  }

  const cycleId = crypto.randomUUID();
  const now = new Date();
  const activateDraftPlan = owned.plan.status === "draft";
  const cycleOriginPlanStatus = activateDraftPlan ? "active" : owned.plan.status;
  const targets = matched.map(({ finding, card }, index) => ({
    id: crypto.randomUUID(),
    card: card!,
    finding,
    order: index + 1,
  }));
  const cycleStatements = [
    db.insert(remediationCycles).values({
      id: cycleId,
      sessionId,
      paperId: owned.paper.id,
      analysisId: owned.analysis.id,
      studyPlanId: owned.plan.id,
      originPlanStatus: cycleOriginPlanStatus,
      cycleNumber: 1,
      status: "learning",
      mode: "demo",
      masteryPolicy: "demo_attempt_completion",
      disclaimer: remediationDisclaimer,
      version: 1,
      createdAt: now,
      updatedAt: now,
    }),
    ...targets.map(({ id, card, finding, order }) =>
      db.insert(remediationTargets).values({
        id,
        cycleId,
        contentCardId: card.id,
        contentCardVersion: card.version,
        targetOrder: order,
        sourceFindingKey: finding.key,
        targetKind: targetKindForFinding(finding.type),
        priority: finding.priority,
        title: finding.title,
        findingExplanation: finding.explanation,
        recommendedAction: finding.recommendedAction,
        evidenceJson: JSON.stringify(finding.evidenceRefs),
        status: order === 1 ? "current" : "locked",
        masteryStatus: "not_mastered",
        version: 1,
        startedAt: order === 1 ? now : null,
        createdAt: now,
        updatedAt: now,
      }),
    ),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "remediation.cycle.create",
      resourceType: "remediation_cycle",
      resourceId: cycleId,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        paperId: owned.paper.id,
        analysisId: owned.analysis.id,
        studyPlanId: owned.plan.id,
        previousPlanStatus: owned.plan.status,
        previousPlanCompletedAt: toIso(owned.plan.completedAt),
        legacyCompletedPlanPreserved: owned.plan.status === "completed",
        studyPlanMutated: activateDraftPlan,
        analysisSource: "findings",
        nextStepsUsed: false,
        selectedPlanItemCount: planItems.length,
        duplicateFindingKeys: deduplicatedFindingKeys,
        deduplicatedFindingKeys,
        dedupApplied: deduplicatedFindingKeys.length > 0,
        targetCount: targets.length,
        mappings: targets.map((target) => ({
          findingKey: target.finding.key,
          cardId: target.card.id,
          cardVersion: target.card.version,
        })),
      }),
    }),
  ] as const;
  if (activateDraftPlan) {
    await db.batch([
      db
        .update(studyPlans)
        .set({ status: "active", activatedAt: now, updatedAt: now })
        .where(
          and(
            eq(studyPlans.id, owned.plan.id),
            eq(studyPlans.sessionId, sessionId),
            eq(studyPlans.status, "draft"),
            eq(studyPlans.version, owned.plan.version),
          ),
        ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action: "study_plan.activate",
        resourceType: "study_plan",
        resourceId: owned.plan.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          paperId: owned.paper.id,
          itemCount: planItems.length,
          version: owned.plan.version,
          activationSource: "remediation_cycle_create",
        }),
      }),
      ...cycleStatements,
    ]);
  } else {
    await db.batch(cycleStatements);
  }
  return { cycle: await loadRemediationCycleDetail(sessionId, cycleId), created: true };
}

export async function loadRemediationCycleDetail(sessionId: string, cycleId: string) {
  const db = getDb();
  const [cycle] = await db
    .select()
    .from(remediationCycles)
    .where(
      and(eq(remediationCycles.id, cycleId), eq(remediationCycles.sessionId, sessionId)),
    )
    .limit(1);
  if (!cycle) throw new RequestBodyError("补弱循环不存在或不属于当前会话。", 404);

  const targets = await db
    .select()
    .from(remediationTargets)
    .where(eq(remediationTargets.cycleId, cycle.id))
    .orderBy(asc(remediationTargets.targetOrder));
  const cardIds = [...new Set(targets.map((target) => target.contentCardId))];
  const targetIds = targets.map((target) => target.id);
  const cards = cardIds.length
    ? await db
        .select()
        .from(remediationContentCards)
         .where(inArray(remediationContentCards.id, cardIds))
     : [];
  const cardDetails = cardIds.length
    ? await db
        .select()
        .from(remediationContentCardDetails)
        .where(inArray(remediationContentCardDetails.contentCardId, cardIds))
        .orderBy(desc(remediationContentCardDetails.detailVersion))
    : [];
  const exercises = cardIds.length
    ? await db
        .select()
        .from(remediationExercises)
        .where(inArray(remediationExercises.contentCardId, cardIds))
        .orderBy(asc(remediationExercises.tierOrder))
    : [];
  const attempts = targetIds.length
    ? await db
        .select()
        .from(remediationTargetAttempts)
        .where(inArray(remediationTargetAttempts.targetId, targetIds))
        .orderBy(asc(remediationTargetAttempts.attemptOrder))
    : [];
  const mockRows = await db
    .select()
    .from(remediationMockExams)
    .where(eq(remediationMockExams.cycleId, cycle.id))
    .orderBy(desc(remediationMockExams.mockNumber));
  const mockIds = mockRows.map((mock) => mock.id);
  const mockItems = mockIds.length
    ? await db
        .select()
        .from(remediationMockItems)
        .where(inArray(remediationMockItems.mockExamId, mockIds))
        .orderBy(asc(remediationMockItems.itemOrder))
    : [];
  const submissions = mockIds.length
    ? await db
        .select()
        .from(remediationMockSubmissions)
        .where(inArray(remediationMockSubmissions.mockExamId, mockIds))
    : [];
  const fullExamRows = await db
    .select()
    .from(remediationFullExams)
    .where(eq(remediationFullExams.cycleId, cycle.id))
    .orderBy(desc(remediationFullExams.createdAt));
  const fullExamIds = fullExamRows.map((exam) => exam.id);
  const fullExamItems = fullExamIds.length
    ? await db
        .select()
        .from(remediationFullExamItems)
        .where(inArray(remediationFullExamItems.fullExamId, fullExamIds))
        .orderBy(asc(remediationFullExamItems.itemOrder))
    : [];
  const fullExamSubmissions = fullExamIds.length
    ? await db
        .select()
        .from(remediationFullExamSubmissions)
        .where(inArray(remediationFullExamSubmissions.fullExamId, fullExamIds))
    : [];
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const cardDetailByCardId = new Map<
    string,
    (typeof cardDetails)[number]
  >();
  for (const detail of cardDetails) {
    if (!cardDetailByCardId.has(detail.contentCardId)) {
      cardDetailByCardId.set(detail.contentCardId, detail);
    }
  }
  const attemptsByTarget = groupBy(attempts, (attempt) => attempt.targetId);

  const targetDtos = targets.map((target) => {
    const card = cardById.get(target.contentCardId);
    if (!card || card.version !== target.contentCardVersion) {
      throw new RequestBodyError("补弱题卡版本已损坏，不能继续学习。", 409);
    }
    const cardDetail = cardDetailByCardId.get(card.id);
    if (
      !cardDetail ||
      cardDetail.contentCardVersion !== target.contentCardVersion ||
      cardDetail.releaseStatus !== "demo_only" ||
      cardDetail.sourceKind !== "platform_synthesis_draft"
    ) {
      throw new RequestBodyError("补弱题卡缺少可核验的详细讲解版本。", 409);
    }
    const targetAttempts = attemptsByTarget.get(target.id) ?? [];
    const allowedTier = nextAllowedTier(targetAttempts.map((attempt) => attempt.tier));
    const attemptByExercise = new Map(
      targetAttempts.map((attempt) => [attempt.exerciseId, attempt]),
    );
    const exerciseDtos = exercises
      .filter((exercise) => exercise.contentCardId === card.id)
      .map((exercise) => {
        const attempt = attemptByExercise.get(exercise.id);
        const status = attempt
          ? "submitted"
          : target.status === "current" && exercise.tier === allowedTier
            ? "available"
            : "locked";
        return {
          id: exercise.id,
          tier: exercise.tier,
          order: exercise.tierOrder,
          prompt: exercise.promptText,
          options: parseJsonArray(exercise.optionsJson),
          status,
          submission: attempt
            ? {
                id: attempt.id,
                submittedAnswer: attempt.submittedAnswer,
                normalizedAnswer: attempt.normalizedAnswer,
                isCorrect: attempt.isCorrect,
                expectedAnswer: attempt.expectedAnswerSnapshot,
                explanation: exercise.explanation,
                explanationSteps:
                  parseJsonArray(attempt.explanationStepsSnapshotJson) ?? [],
                submittedAt: toIso(attempt.createdAt),
              }
            : null,
        };
      });
    return {
      id: target.id,
      contentCardId: card.id,
      order: target.targetOrder,
      sourceFindingKey: target.sourceFindingKey,
      sourceType: target.sourceType,
      targetKind: target.targetKind,
      priority: target.priority,
      title: target.title,
      findingExplanation: target.findingExplanation,
      recommendedAction: target.recommendedAction,
      evidenceRefs: parseJsonArray(target.evidenceJson),
      status: target.status,
      masteryStatus: target.masteryStatus,
      formalMastery: false,
      version: target.version,
      startedAt: toIso(target.startedAt),
      masteredAt: toIso(target.masteredAt),
      content: {
        id: card.id,
        slug: card.slug,
        topicKey: card.topicKey,
        title: card.title,
        version: card.version,
        knowledgeExplanation: cardDetail.knowledgeExplanation,
        methodSteps: parseJsonArray(cardDetail.methodStepsJson),
        workedExamples: parseJsonArray(cardDetail.workedExamplesJson),
        commonMistakes: parseJsonArray(card.commonMistakesJson),
        sourceKind: cardDetail.sourceKind,
        releaseStatus: cardDetail.releaseStatus,
        usageScope: cardDetail.usageScope,
        disclaimer: cardDetail.disclaimer,
        detailVersion: cardDetail.detailVersion,
      },
      exercises: exerciseDtos,
    };
  });
  const submissionByMock = new Map(
    submissions.map((submission) => [submission.mockExamId, submission]),
  );
  const mocks = mockRows.map((mock) => {
    const submission = submissionByMock.get(mock.id);
    const itemRows = mockItems.filter((item) => item.mockExamId === mock.id);
    const explanationStepsByItem = new Map(
      itemRows.map((item) => [
        item.id,
        parseJsonArray(item.explanationStepsSnapshotJson) ?? [],
      ]),
    );
    const items = itemRows
      .map((item) => ({
        id: item.id,
        order: item.itemOrder,
        targetId: item.targetId,
        questionType: item.questionTypeSnapshot,
        module: item.moduleSnapshot,
        maxScore: item.maxPointsX100Snapshot / 100,
        prompt: item.promptSnapshot,
        options: parseJsonArray(item.optionsSnapshotJson),
        responseSchema: parseJsonObject(item.responseSchemaSnapshotJson),
      }));
    return {
      id: mock.id,
      cycleId: mock.cycleId,
      mockNumber: mock.mockNumber,
      title: mock.title,
      disclaimer: mock.disclaimer,
      randomSeed: mock.randomSeed,
      status: mock.status,
      examKind: mock.examKind,
      formatVersion: mock.formatVersion,
      totalScore:
        mock.totalPointsX100 === null ? null : mock.totalPointsX100 / 100,
      officialPaper: false,
      version: mock.version,
      itemCount: items.length,
      items,
      submission: submission
        ? {
            id: submission.id,
            score: submission.scoreX100 / 100,
            correctCount: submission.correctCount,
            totalCount: submission.totalCount,
            allCorrect: submission.allCorrect,
            results: parseScoredResults(
              submission.resultsJson,
              explanationStepsByItem,
            ),
            nextCycleId: submission.nextCycleId,
            submittedAt: toIso(submission.createdAt),
          }
        : null,
      createdAt: toIso(mock.createdAt),
    };
  });
  const fullExamSubmissionByExam = new Map(
    fullExamSubmissions.map((submission) => [submission.fullExamId, submission]),
  );
  const fullExams = fullExamRows.map((exam) => {
    const submission = fullExamSubmissionByExam.get(exam.id);
    const itemRows = fullExamItems.filter((item) => item.fullExamId === exam.id);
    const explanationStepsByItem = new Map(
      itemRows.map((item) => [
        item.id,
        parseJsonArray(item.explanationStepsSnapshotJson) ?? [],
      ]),
    );
    const items = itemRows
      .map((item) => ({
        id: item.id,
        order: item.itemOrder,
        questionNumber: item.questionNumber,
        section: item.sectionKey,
        questionType: item.questionType,
        module: item.module,
        maxScore: item.maxPointsX100 / 100,
        prompt: item.promptSnapshot,
        options: parseJsonArray(item.optionsSnapshotJson),
        responseSchema: parseJsonObject(item.responseSchemaSnapshotJson),
      }));
    return {
      id: exam.id,
      cycleId: exam.cycleId,
      sourceMockExamId: exam.sourceMockExamId,
      title: exam.title,
      disclaimer: exam.disclaimer,
      randomSeed: exam.randomSeed,
      durationMinutes: exam.durationMinutes,
      totalScore: exam.totalPointsX100 / 100,
      questionCount: exam.questionCount,
      status: exam.status,
      version: exam.version,
      items,
      submission: submission
        ? {
            id: submission.id,
            score: submission.earnedPointsX100 / 100,
            percentage: submission.scoreX100 / 100,
            maxScore: submission.maxPointsX100 / 100,
            correctCount: submission.correctCount,
            totalCount: submission.totalCount,
            allCorrect: submission.allCorrect,
            results: parseScoredResults(
              submission.resultsJson,
              explanationStepsByItem,
            ),
            nextCycleId: submission.nextCycleId,
            submittedAt: toIso(submission.createdAt),
          }
        : null,
      createdAt: toIso(exam.createdAt),
      updatedAt: toIso(exam.updatedAt),
    };
  });
  const completedTargetCount = targetDtos.filter(
    (target) => target.status === "demo_mastered",
  ).length;
  const currentTarget = targetDtos.find((target) => target.status === "current") ?? null;
  return {
    id: cycle.id,
    paperId: cycle.paperId,
    analysisId: cycle.analysisId,
    studyPlanId: cycle.studyPlanId,
    parentCycleId: cycle.parentCycleId,
    originPlanStatus: cycle.originPlanStatus,
    cycleNumber: cycle.cycleNumber,
    status: cycle.status,
    assessmentStage: cycle.assessmentStage,
    mode: cycle.mode,
    masteryPolicy: cycle.masteryPolicy,
    formalMastery: false,
    disclaimer: cycle.disclaimer,
    version: cycle.version,
    targetCount: targetDtos.length,
    completedTargetCount,
    targets: targetDtos,
    currentTarget,
    mocks,
    fullExams,
    completedAt: toIso(cycle.completedAt),
    createdAt: toIso(cycle.createdAt),
    updatedAt: toIso(cycle.updatedAt),
  };
}

export async function submitRemediationTargetAttempt(
  sessionId: string,
  targetId: string,
  input: AttemptInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({ target: remediationTargets, cycle: remediationCycles, plan: studyPlans })
    .from(remediationTargets)
    .innerJoin(remediationCycles, eq(remediationTargets.cycleId, remediationCycles.id))
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationTargets.id, targetId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) throw new RequestBodyError("补弱知识点不存在或不属于当前会话。", 404);
  if (owned.cycle.status !== "learning" || owned.target.status !== "current") {
    throw new RequestBodyError("只能练习当前解锁的知识点。", 409);
  }
  const [exercise] = await db
    .select()
    .from(remediationExercises)
    .where(
      and(
        eq(remediationExercises.id, input.exerciseId),
        eq(remediationExercises.contentCardId, owned.target.contentCardId),
        eq(remediationExercises.releaseStatus, "demo_only"),
        eq(remediationExercises.sourceKind, "platform_synthesis_draft"),
      ),
    )
    .limit(1);
  if (!exercise) throw new RequestBodyError("练习不存在或不属于当前知识点。", 404);
  const [explanationDetail] = await db
    .select()
    .from(remediationExplanationDetails)
    .where(
      and(
        eq(remediationExplanationDetails.exerciseId, exercise.id),
        eq(remediationExplanationDetails.releaseStatus, "demo_only"),
        eq(remediationExplanationDetails.sourceKind, "platform_synthesis_draft"),
      ),
    )
    .orderBy(desc(remediationExplanationDetails.detailVersion))
    .limit(1);
  if (!explanationDetail) {
    throw new RequestBodyError("练习缺少可核验的逐步解析版本。", 409);
  }
  const attempts = await db
    .select()
    .from(remediationTargetAttempts)
    .where(eq(remediationTargetAttempts.targetId, owned.target.id))
    .orderBy(asc(remediationTargetAttempts.attemptOrder));
  const allowedTier = nextAllowedTier(attempts.map((attempt) => attempt.tier));
  if (!allowedTier) throw new RequestBodyError("三层练习已全部提交，请进行 Demo 掌握确认。", 409);
  if (exercise.tier !== allowedTier) {
    throw new RequestBodyError(`请按 easy→medium→gaokao 顺序提交；当前应完成 ${allowedTier}。`, 409);
  }
  const answer = readAnswer(input.answer);
  const normalized = normalizeRemediationAnswer(answer, exercise.answerNormalization);
  const expected = normalizeRemediationAnswer(
    exercise.expectedAnswer,
    exercise.answerNormalization,
  );
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({ version: expectedVersion + 1, updatedAt: now })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.status, "learning"),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();
  const attemptId = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(remediationTargetAttempts).values({
      id: attemptId,
      sessionId,
      cycleId: owned.cycle.id,
      targetId: owned.target.id,
      exerciseId: exercise.id,
      tier: exercise.tier,
      attemptOrder: exercise.tierOrder,
      submittedAnswer: answer,
      normalizedAnswer: normalized,
      expectedAnswerSnapshot: expected,
      explanationStepsSnapshotJson: explanationDetail.explanationStepsJson,
      isCorrect: normalized === expected,
      masteryPolicy: owned.cycle.masteryPolicy,
      createdAt: now,
    }),
      db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "remediation.target.attempt",
      resourceType: "remediation_target",
      resourceId: owned.target.id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        cycleId: owned.cycle.id,
        exerciseId: exercise.id,
        tier: exercise.tier,
        isCorrect: normalized === expected,
        fromVersion: expectedVersion,
        toVersion: expectedVersion + 1,
      }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  return {
    attempt: {
      id: attemptId,
      targetId: owned.target.id,
      exerciseId: exercise.id,
      tier: exercise.tier,
      submittedAnswer: answer,
      normalizedAnswer: normalized,
      isCorrect: normalized === expected,
      expectedAnswer: expected,
      explanation: exercise.explanation,
      explanationSteps: parseJsonArray(explanationDetail.explanationStepsJson) ?? [],
      submittedAt: now.toISOString(),
    },
    target: cycle.targets.find((target) => target.id === owned.target.id),
    cycle,
  };
}

export async function markRemediationTargetDemoMastered(
  sessionId: string,
  targetId: string,
  input: VersionInput,
  demoEnvironment: boolean,
) {
  const db = getDb();
  const [owned] = await db
    .select({ target: remediationTargets, cycle: remediationCycles, plan: studyPlans })
    .from(remediationTargets)
    .innerJoin(remediationCycles, eq(remediationTargets.cycleId, remediationCycles.id))
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationTargets.id, targetId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) throw new RequestBodyError("补弱知识点不存在或不属于当前会话。", 404);
  if (owned.cycle.status !== "learning") {
    throw new RequestBodyError("补弱计划当前不能确认 Demo 掌握。", 409);
  }
  const attempts = await db
    .select({ tier: remediationTargetAttempts.tier })
    .from(remediationTargetAttempts)
    .where(eq(remediationTargetAttempts.targetId, owned.target.id));
  const eligibility = demoMasteryEligibility({
    demoEnvironment,
    cycleMode: owned.cycle.mode,
    masteryPolicy: owned.cycle.masteryPolicy,
    targetStatus: owned.target.status,
    attemptedTiers: attempts.map((attempt) => attempt.tier),
  });
  if (!eligibility.eligible) {
    const status = eligibility.reason === "demo_environment_required" ? 403 : 409;
    throw new RequestBodyError(
      eligibility.reason === "demo_environment_required"
        ? "Demo 默认掌握只允许在本地或显式启用的演示环境使用。"
        : "必须按顺序完成 easy、medium、gaokao 三层尝试后才能记录 Demo 掌握。",
      status,
    );
  }
  const [next] = await db
    .select()
    .from(remediationTargets)
    .where(
      and(
        eq(remediationTargets.cycleId, owned.cycle.id),
        eq(remediationTargets.status, "locked"),
        gt(remediationTargets.targetOrder, owned.target.targetOrder),
      ),
    )
    .orderBy(asc(remediationTargets.targetOrder))
    .limit(1);
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({
      version: expectedVersion + 1,
      updatedAt: now,
    })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.status, "learning"),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();
  try {
    await db.batch([
      db
      .update(remediationCycles)
      .set({
        status: next ? "learning" : "comprehensive_ready",
        assessmentStage: next ? "not_ready" : "targeted_ready",
        updatedAt: now,
      })
      .where(
        and(
          eq(remediationCycles.id, owned.cycle.id),
          eq(remediationCycles.sessionId, sessionId),
          eq(remediationCycles.status, "learning"),
          eq(remediationCycles.version, expectedVersion + 1),
        ),
      ),
      db
      .update(remediationTargets)
      .set({
        status: "demo_mastered",
        masteryStatus: "demo_mastered",
        version: owned.target.version + 1,
        masteredAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(remediationTargets.id, owned.target.id),
          eq(remediationTargets.status, "current"),
          eq(remediationTargets.version, owned.target.version),
        ),
      ),
      ...(next
      ? [
          db
            .update(remediationTargets)
            .set({
              status: "current",
              version: next.version + 1,
              startedAt: now,
              updatedAt: now,
            })
            .where(
              and(
                eq(remediationTargets.id, next.id),
                eq(remediationTargets.status, "locked"),
                eq(remediationTargets.version, next.version),
              ),
            ),
        ]
      : []),
      db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "remediation.target.demo_mastered",
      resourceType: "remediation_target",
      resourceId: owned.target.id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        cycleId: owned.cycle.id,
        policy: "demo_attempt_completion",
        formalMastery: false,
        attemptedTiers: remediationTiers,
        nextTargetId: next?.id ?? null,
        cycleStatus: next ? "learning" : "comprehensive_ready",
      }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  return {
    target: cycle.targets.find((target) => target.id === owned.target.id),
    nextTarget: next ? cycle.targets.find((target) => target.id === next.id) : null,
    cycle,
  };
}

export async function generateRemediationMock(
  sessionId: string,
  cycleId: string,
  input: VersionInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({ cycle: remediationCycles, plan: studyPlans })
    .from(remediationCycles)
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationCycles.id, cycleId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) throw new RequestBodyError("补弱循环不存在或不属于当前会话。", 404);
  if (owned.cycle.status === "completed") {
    const detail = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
    const existing = detail.mocks[0];
    if (!existing) {
      throw new RequestBodyError("已完成循环没有可读取的综合验证记录。", 409);
    }
    return { mock: existing, cycle: detail, created: false, completed: true };
  }
  if (owned.cycle.status !== "comprehensive_ready") {
    throw new RequestBodyError("完成全部薄弱点后才能生成综合验证卷。", 409);
  }
  if (
    owned.cycle.assessmentStage !== "targeted_ready" &&
    owned.cycle.assessmentStage !== "targeted_generated"
  ) {
    throw new RequestBodyError("当前补弱循环不在薄弱点综合测验阶段。", 409);
  }
  const [latestCycle] = await db
    .select({ id: remediationCycles.id })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  if (!latestCycle || latestCycle.id !== owned.cycle.id) {
    throw new RequestBodyError("旧补弱循环只能查看，不能再次生成综合验证卷。", 409);
  }
  const targets = await db
    .select()
    .from(remediationTargets)
    .where(eq(remediationTargets.cycleId, owned.cycle.id))
    .orderBy(asc(remediationTargets.targetOrder));
  if (
    targets.length === 0 ||
    targets.some((target) => target.status !== "demo_mastered")
  ) {
    throw new RequestBodyError("仍有薄弱点未完成 Demo 掌握。", 409);
  }
  const existingGenerated = await db
    .select({ id: remediationMockExams.id })
    .from(remediationMockExams)
    .where(
      and(
        eq(remediationMockExams.cycleId, owned.cycle.id),
        eq(remediationMockExams.status, "generated"),
        eq(remediationMockExams.examKind, "targeted_comprehensive"),
        eq(remediationMockExams.formatVersion, 2),
      ),
    )
    .orderBy(desc(remediationMockExams.mockNumber))
    .limit(1);
  if (existingGenerated[0]) {
    const detail = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
    return {
      mock: detail.mocks.find((mock) => mock.id === existingGenerated[0].id),
      cycle: detail,
      created: false,
    };
  }
  const cardIds = [...new Set(targets.map((target) => target.contentCardId))];
  const assessmentPool = await db
    .select()
    .from(remediationAssessmentItems)
    .where(
      and(
        inArray(remediationAssessmentItems.contentCardId, cardIds),
        eq(remediationAssessmentItems.purpose, "independent_comprehensive"),
        eq(remediationAssessmentItems.difficulty, "gaokao"),
        eq(remediationAssessmentItems.releaseStatus, "demo_only"),
        eq(remediationAssessmentItems.sourceKind, "platform_synthesis_draft"),
      ),
    );
  const randomSeed = makeRandomSeed();
  let sourceItems;
  try {
    sourceItems = selectMixedAssessmentItems(targets, assessmentPool, randomSeed);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    throw new RequestBodyError(
      code === "assessment_pool_missing"
        ? "当前知识主题缺少独立综合测验题，不能复用已经展示答案的训练题。"
        : "薄弱点综合测验至少需要一道填空题或解答题。",
      409,
    );
  }
  const selectedAssessmentIds = sourceItems.map((item) => item.assessment.id);
  const assessmentExplanationDetails = await db
    .select()
    .from(remediationExplanationDetails)
    .where(
      and(
        inArray(
          remediationExplanationDetails.assessmentItemId,
          selectedAssessmentIds,
        ),
        eq(remediationExplanationDetails.releaseStatus, "demo_only"),
        eq(remediationExplanationDetails.sourceKind, "platform_synthesis_draft"),
      ),
    )
    .orderBy(desc(remediationExplanationDetails.detailVersion));
  const assessmentExplanationById = new Map<
    string,
    (typeof assessmentExplanationDetails)[number]
  >();
  for (const detail of assessmentExplanationDetails) {
    if (
      detail.assessmentItemId &&
      !assessmentExplanationById.has(detail.assessmentItemId)
    ) {
      assessmentExplanationById.set(detail.assessmentItemId, detail);
    }
  }
  if (
    selectedAssessmentIds.some((id) => !assessmentExplanationById.has(id))
  ) {
    throw new RequestBodyError("综合测验题缺少可核验的逐步解析版本。", 409);
  }
  const [lastMock] = await db
    .select({ mockNumber: remediationMockExams.mockNumber })
    .from(remediationMockExams)
    .where(eq(remediationMockExams.cycleId, owned.cycle.id))
    .orderBy(desc(remediationMockExams.mockNumber))
    .limit(1);
  const mockNumber = (lastMock?.mockNumber ?? 0) + 1;
  const shuffled = seededShuffle(sourceItems, `${randomSeed}:order`);
  const totalPointsX100 = shuffled.reduce(
    (sum, item) => sum + item.assessment.maxPointsX100,
    0,
  );
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({
      version: expectedVersion + 1,
      assessmentStage: "targeted_generated",
      updatedAt: now,
    })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();
  const mockId = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(remediationMockExams).values({
      id: mockId,
      sessionId,
      cycleId: owned.cycle.id,
      mockNumber,
      title: "阶段0.5高考难度综合验证卷",
      disclaimer: remediationDisclaimer,
      randomSeed,
      examKind: "targeted_comprehensive",
      formatVersion: 2,
      totalPointsX100,
      status: "generated",
      version: 1,
      createdAt: now,
      updatedAt: now,
    }),
      ...shuffled.map((item, index) =>
      db.insert(remediationMockItems).values({
        id: crypto.randomUUID(),
        mockExamId: mockId,
        targetId: item.target.id,
        exerciseId: null,
        assessmentItemId: item.assessment!.id,
        itemOrder: index + 1,
        questionTypeSnapshot: item.assessment.questionType,
        moduleSnapshot: item.assessment.module,
        maxPointsX100Snapshot: item.assessment.maxPointsX100,
        promptSnapshot: item.assessment!.promptText,
        optionsSnapshotJson: item.assessment!.optionsJson,
        expectedAnswerSnapshot: item.assessment!.expectedAnswer,
        explanationSnapshot: item.assessment!.explanation,
        explanationStepsSnapshotJson:
          assessmentExplanationById.get(item.assessment!.id)!.explanationStepsJson,
        answerNormalizationSnapshot: item.assessment!.answerNormalization,
        responseSchemaSnapshotJson: item.assessment.responseSchemaJson,
        gradingSpecSnapshotJson: item.assessment.gradingSpecJson,
        createdAt: now,
      }),
    ),
      db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "remediation.mock.generate",
      resourceType: "remediation_mock_exam",
      resourceId: mockId,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        cycleId: owned.cycle.id,
        mockNumber,
        randomSeed,
        itemCount: shuffled.length,
        difficulty: "gaokao",
        assessmentPurpose: "independent_comprehensive",
        reusedTrainingExercise: false,
        officialPaper: false,
        formatVersion: 2,
        questionTypes: [...new Set(shuffled.map((item) => item.assessment.questionType))],
      }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const detail = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  return {
    mock: detail.mocks.find((mock) => mock.id === mockId),
    cycle: detail,
    created: true,
  };
}

export async function submitRemediationMock(
  sessionId: string,
  mockId: string,
  input: MockSubmissionInput,
) {
  const [owned] = await getDb()
    .select({ mock: remediationMockExams, cycle: remediationCycles })
    .from(remediationMockExams)
    .innerJoin(remediationCycles, eq(remediationMockExams.cycleId, remediationCycles.id))
    .where(
      and(
        eq(remediationMockExams.id, mockId),
        eq(remediationMockExams.sessionId, sessionId),
        eq(remediationCycles.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) {
    throw new RequestBodyError("综合测验不存在或不属于当前会话。", 404);
  }
  if (
    owned.mock.formatVersion < 2 ||
    owned.mock.examKind === "legacy_comprehensive"
  ) {
    return submitLegacyRemediationMock(sessionId, mockId, input);
  }
  return submitTargetedRemediationMock(sessionId, mockId, input);
}

async function submitTargetedRemediationMock(
  sessionId: string,
  mockId: string,
  input: MockSubmissionInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({ mock: remediationMockExams, cycle: remediationCycles, plan: studyPlans })
    .from(remediationMockExams)
    .innerJoin(remediationCycles, eq(remediationMockExams.cycleId, remediationCycles.id))
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationMockExams.id, mockId),
        eq(remediationMockExams.sessionId, sessionId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
        eq(remediationMockExams.examKind, "targeted_comprehensive"),
        eq(remediationMockExams.formatVersion, 2),
      ),
    )
    .limit(1);
  if (!owned) {
    throw new RequestBodyError("新版薄弱点综合测验不存在或不属于当前会话。", 404);
  }
  if (owned.mock.status === "submitted") {
    const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
    const mock = cycle.mocks.find((item) => item.id === owned.mock.id);
    const fullExam = cycle.fullExams.find(
      (item) => item.sourceMockExamId === owned.mock.id,
    );
    if (!mock?.submission || !fullExam) {
      throw new RequestBodyError("综合测验已提交，但完整卷生成记录不完整。", 409);
    }
    return {
      submission: mock.submission,
      cycle,
      fullExam,
      nextCycle: null,
      planCompleted: false,
      reused: true,
    };
  }
  if (
    owned.mock.status !== "generated" ||
    owned.cycle.status !== "comprehensive_ready" ||
    owned.cycle.assessmentStage !== "targeted_generated"
  ) {
    throw new RequestBodyError("当前补弱循环不能提交薄弱点综合测验。", 409);
  }
  const [latestCycle] = await db
    .select({ id: remediationCycles.id })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  if (!latestCycle || latestCycle.id !== owned.cycle.id) {
    throw new RequestBodyError("旧补弱循环只能查看，不能再次提交。", 409);
  }

  const items = await db
    .select()
    .from(remediationMockItems)
    .where(eq(remediationMockItems.mockExamId, owned.mock.id))
    .orderBy(asc(remediationMockItems.itemOrder));
  const answers = readMockAnswers(input.answers, items.map((item) => item.id));
  const grade = gradeMockSubmission(
    items.map((item) => ({
      itemId: item.id,
      targetId: item.targetId,
      expectedAnswer: item.expectedAnswerSnapshot,
      explanation: item.explanationSnapshot,
      explanationSteps:
        parseJsonArray(item.explanationStepsSnapshotJson) ?? [],
      answerNormalization: item.answerNormalizationSnapshot,
      questionType: item.questionTypeSnapshot as
        | "single_choice"
        | "multiple_choice"
        | "fill_blank"
        | "solution",
      maxPointsX100: item.maxPointsX100Snapshot,
      gradingSpecJson: item.gradingSpecSnapshotJson,
    })),
    answers,
  );
  if (
    grade.totalCount === 0 ||
    grade.maxPointsX100 !== owned.mock.totalPointsX100
  ) {
    throw new RequestBodyError("综合测验题目分值快照损坏，不能提交。", 409);
  }

  const fullPaper = await prepareFullExamGeneration(owned.cycle.id, owned.mock.id);
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({ version: expectedVersion + 1, updatedAt: now })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.status, "comprehensive_ready"),
        eq(remediationCycles.assessmentStage, "targeted_generated"),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();

  const submissionId = crypto.randomUUID();
  try {
    await db.batch([
      db
        .update(remediationCycles)
        .set({ assessmentStage: "full_generated", updatedAt: now })
        .where(
          and(
            eq(remediationCycles.id, owned.cycle.id),
            eq(remediationCycles.sessionId, sessionId),
            eq(remediationCycles.version, expectedVersion + 1),
          ),
        ),
      db
        .update(remediationMockExams)
        .set({ status: "submitted", version: owned.mock.version + 1, updatedAt: now })
        .where(
          and(
            eq(remediationMockExams.id, owned.mock.id),
            eq(remediationMockExams.status, "generated"),
            eq(remediationMockExams.version, owned.mock.version),
          ),
        ),
      db.insert(remediationMockSubmissions).values({
        id: submissionId,
        sessionId,
        mockExamId: owned.mock.id,
        submittedAnswersJson: JSON.stringify(answers),
        resultsJson: JSON.stringify(grade.results),
        scoreX100: grade.scoreX100,
        earnedPointsX100: grade.earnedPointsX100,
        maxPointsX100: grade.maxPointsX100,
        correctCount: grade.correctCount,
        totalCount: grade.totalCount,
        allCorrect: grade.allCorrect,
        formalMastery: false,
        nextCycleId: null,
        createdAt: now,
      }),
      db.insert(remediationFullExams).values({
        id: fullPaper.id,
        sessionId,
        cycleId: owned.cycle.id,
        sourceMockExamId: owned.mock.id,
        templateId: fullPaper.template.id,
        templateVersion: fullPaper.template.version,
        title: fullPaper.template.title,
        disclaimer: fullPaper.template.disclaimer,
        randomSeed: fullPaper.randomSeed,
        durationMinutes: fullPaper.template.durationMinutes,
        totalPointsX100: fullPaper.template.totalPointsX100,
        questionCount: fullPaper.template.questionCount,
        status: "generated",
        version: 1,
        createdAt: now,
        updatedAt: now,
      }),
      ...fullPaper.items.map((item, index) =>
        db.insert(remediationFullExamItems).values({
          id: crypto.randomUUID(),
          fullExamId: fullPaper.id,
          bankItemId: item.id,
          bankItemVersion: item.version,
          contentCardId: item.contentCardId,
          contentCardVersion: item.contentCardVersion,
          itemOrder: index + 1,
          questionNumber: item.slotNumber,
          sectionKey: item.sectionKey,
          questionType: item.questionType,
          module: item.module,
          maxPointsX100: item.maxPointsX100,
          promptSnapshot: item.promptText,
          optionsSnapshotJson: item.optionsJson,
          responseSchemaSnapshotJson: item.responseSchemaJson,
          gradingSpecSnapshotJson: item.gradingSpecJson,
          expectedAnswerSnapshot: item.expectedAnswer,
          explanationSnapshot: item.explanation,
          explanationStepsSnapshotJson: item.explanationStepsJson,
          createdAt: now,
        }),
      ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action: "remediation.targeted_assessment.submit_and_full_exam.generate",
        resourceType: "remediation_mock_exam",
        resourceId: owned.mock.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          cycleId: owned.cycle.id,
          fullExamId: fullPaper.id,
          targetedCorrectCount: grade.correctCount,
          targetedTotalCount: grade.totalCount,
          nextCycleCreated: false,
          planCompleted: false,
          fullExamQuestionCount: fullPaper.items.length,
          fullExamMaxPointsX100: fullPaper.template.totalPointsX100,
          officialPaper: false,
        }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  const mock = cycle.mocks.find((item) => item.id === owned.mock.id);
  const fullExam = cycle.fullExams.find((item) => item.id === fullPaper.id);
  if (!mock?.submission || !fullExam) {
    throw new RequestBodyError("综合测验提交后未能回读完整卷。", 409);
  }
  return {
    submission: mock.submission,
    cycle,
    fullExam,
    nextCycle: null,
    planCompleted: false,
  };
}

async function submitLegacyRemediationMock(
  sessionId: string,
  mockId: string,
  input: MockSubmissionInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({ mock: remediationMockExams, cycle: remediationCycles, plan: studyPlans })
    .from(remediationMockExams)
    .innerJoin(remediationCycles, eq(remediationMockExams.cycleId, remediationCycles.id))
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationMockExams.id, mockId),
        eq(remediationMockExams.sessionId, sessionId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) throw new RequestBodyError("综合验证卷不存在或不属于当前会话。", 404);
  if (owned.mock.status === "submitted") {
    const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
    const stored = cycle.mocks.find((mock) => mock.id === owned.mock.id)?.submission;
    if (!stored) throw new RequestBodyError("已提交综合卷的判分记录缺失。", 409);
    const nextCycle = stored.nextCycleId
      ? await loadRemediationCycleDetail(sessionId, stored.nextCycleId)
      : null;
    return {
      submission: { ...stored, mockId: owned.mock.id, formalMastery: false },
      cycle,
      nextCycle,
      planCompleted: stored.allCorrect,
      reused: true,
    };
  }
  if (owned.mock.status !== "generated") {
    throw new RequestBodyError("综合验证卷状态无效。", 409);
  }
  if (owned.cycle.status !== "comprehensive_ready") {
    throw new RequestBodyError("当前补弱循环不能提交综合验证。", 409);
  }
  const [latestCycle] = await db
    .select({ id: remediationCycles.id })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  if (!latestCycle || latestCycle.id !== owned.cycle.id) {
    throw new RequestBodyError("旧补弱循环只能查看，不能再次提交综合验证。", 409);
  }
  const items = await db
    .select()
    .from(remediationMockItems)
    .where(eq(remediationMockItems.mockExamId, owned.mock.id))
    .orderBy(asc(remediationMockItems.itemOrder));
  const answers = readMockAnswers(input.answers, items.map((item) => item.id));
  const grade = gradeMockSubmission(
    items.map((item) => ({
      itemId: item.id,
      targetId: item.targetId,
      expectedAnswer: item.expectedAnswerSnapshot,
      explanation: item.explanationSnapshot,
      explanationSteps:
        parseJsonArray(item.explanationStepsSnapshotJson) ?? [],
      answerNormalization: item.answerNormalizationSnapshot,
    })),
    answers,
  );
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({
      version: expectedVersion + 1,
      updatedAt: now,
    })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();

  const wrongTargetIds = [
    ...new Set(grade.results.filter((result) => !result.isCorrect).map((result) => result.targetId)),
  ];
  const sourceTargets = wrongTargetIds.length
    ? await db
        .select()
        .from(remediationTargets)
        .where(inArray(remediationTargets.id, wrongTargetIds))
        .orderBy(asc(remediationTargets.targetOrder))
    : [];
  const [lastCycle] = await db
    .select({ cycleNumber: remediationCycles.cycleNumber })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  const nextCycleId = grade.allCorrect ? null : crypto.randomUUID();
  const preserveFormalPlan = owned.cycle.originPlanStatus === "completed";
  const nextTargets = sourceTargets.map((source, index) => ({
    id: crypto.randomUUID(),
    source,
    order: index + 1,
  }));
  const submissionId = crypto.randomUUID();
  try {
    await db.batch([
      db
      .update(remediationCycles)
      .set({
        status: "completed",
        assessmentStage: "finished",
        completedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(remediationCycles.id, owned.cycle.id),
          eq(remediationCycles.sessionId, sessionId),
          eq(remediationCycles.version, expectedVersion + 1),
        ),
      ),
      db
      .update(remediationMockExams)
      .set({ status: "submitted", version: owned.mock.version + 1, updatedAt: now })
      .where(
        and(
          eq(remediationMockExams.id, owned.mock.id),
          eq(remediationMockExams.status, "generated"),
          eq(remediationMockExams.version, owned.mock.version),
        ),
      ),
      ...(nextCycleId
      ? [
          db.insert(remediationCycles).values({
            id: nextCycleId,
            sessionId,
            paperId: owned.cycle.paperId,
            analysisId: owned.cycle.analysisId,
            studyPlanId: owned.cycle.studyPlanId,
            parentCycleId: owned.cycle.id,
            originPlanStatus: owned.cycle.originPlanStatus,
            cycleNumber: (lastCycle?.cycleNumber ?? owned.cycle.cycleNumber) + 1,
            status: "learning",
            assessmentStage: "not_ready",
            mode: "demo",
            masteryPolicy: "demo_attempt_completion",
            disclaimer: remediationDisclaimer,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }),
          ...nextTargets.map(({ id, source, order }) =>
            db.insert(remediationTargets).values({
              id,
              cycleId: nextCycleId,
              contentCardId: source.contentCardId,
              contentCardVersion: source.contentCardVersion,
              sourceType: source.sourceType,
              targetOrder: order,
              sourceFindingKey: source.sourceFindingKey,
              targetKind: source.targetKind,
              priority: source.priority,
              title: source.title,
              findingExplanation: source.findingExplanation,
              recommendedAction: source.recommendedAction,
              evidenceJson: source.evidenceJson,
              status: order === 1 ? "current" : "locked",
              masteryStatus: "not_mastered",
              version: 1,
              startedAt: order === 1 ? now : null,
              createdAt: now,
              updatedAt: now,
            }),
          ),
        ]
      : []),
      db.insert(remediationMockSubmissions).values({
      id: submissionId,
      sessionId,
      mockExamId: owned.mock.id,
      submittedAnswersJson: JSON.stringify(answers),
      resultsJson: JSON.stringify(grade.results),
      scoreX100: grade.scoreX100,
      earnedPointsX100: grade.earnedPointsX100,
      maxPointsX100: grade.maxPointsX100,
      correctCount: grade.correctCount,
      totalCount: grade.totalCount,
      allCorrect: grade.allCorrect,
      formalMastery: false,
      nextCycleId,
      createdAt: now,
    }),
      ...(!preserveFormalPlan && grade.allCorrect
      ? [
          db
            .update(studyPlans)
            .set({
              status: "demo_completed",
              completedAt: now,
              version: owned.plan.version + 1,
              updatedAt: now,
            })
            .where(
              and(
                eq(studyPlans.id, owned.plan.id),
                eq(studyPlans.sessionId, sessionId),
                eq(studyPlans.status, "active"),
                eq(studyPlans.version, owned.plan.version),
              ),
            ),
        ]
      : []),
      ...(!preserveFormalPlan && grade.allCorrect
      ? [
          db
            .update(studyPlanItems)
            .set({
              status: "demo_completed",
              completionEvidenceText:
                "阶段0.5 Demo 逐点补弱与综合验证已完成；仅表示完成演示流程，不构成正式掌握认定。",
              completedAt: now,
              updatedAt: now,
            })
            .where(
              and(
                eq(studyPlanItems.planId, owned.plan.id),
                eq(studyPlanItems.status, "pending"),
              ),
            ),
        ]
      : []),
      db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "remediation.mock.submit",
      resourceType: "remediation_mock_exam",
      resourceId: owned.mock.id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        cycleId: owned.cycle.id,
        correctCount: grade.correctCount,
        totalCount: grade.totalCount,
        allCorrect: grade.allCorrect,
        formalMastery: false,
        originPlanStatus: owned.cycle.originPlanStatus,
        legacyFormalPlanPreserved: preserveFormalPlan,
        nextCycleId,
        nextTargetCount: nextTargets.length,
      }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  const nextCycle = nextCycleId
    ? await loadRemediationCycleDetail(sessionId, nextCycleId)
    : null;
  return {
    submission: {
      id: submissionId,
      mockId: owned.mock.id,
      score: grade.scoreX100 / 100,
      correctCount: grade.correctCount,
      totalCount: grade.totalCount,
      allCorrect: grade.allCorrect,
      results: grade.results,
      nextCycleId,
      submittedAt: now.toISOString(),
    },
    cycle,
    nextCycle,
    planCompleted: grade.allCorrect,
  };
}

export async function submitRemediationFullExam(
  sessionId: string,
  fullExamId: string,
  input: FullExamSubmissionInput,
) {
  const db = getDb();
  const [owned] = await db
    .select({
      fullExam: remediationFullExams,
      cycle: remediationCycles,
      plan: studyPlans,
    })
    .from(remediationFullExams)
    .innerJoin(remediationCycles, eq(remediationFullExams.cycleId, remediationCycles.id))
    .innerJoin(studyPlans, eq(remediationCycles.studyPlanId, studyPlans.id))
    .where(
      and(
        eq(remediationFullExams.id, fullExamId),
        eq(remediationFullExams.sessionId, sessionId),
        eq(remediationCycles.sessionId, sessionId),
        eq(studyPlans.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!owned) {
    throw new RequestBodyError("完整演示卷不存在或不属于当前会话。", 404);
  }
  if (owned.fullExam.status === "submitted") {
    const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
    const fullExam = cycle.fullExams.find((exam) => exam.id === owned.fullExam.id);
    if (!fullExam?.submission) {
      throw new RequestBodyError("完整卷已提交，但判分记录缺失。", 409);
    }
    const nextCycle = fullExam.submission.nextCycleId
      ? await loadRemediationCycleDetail(sessionId, fullExam.submission.nextCycleId)
      : null;
    return {
      submission: fullExam.submission,
      cycle,
      nextCycle,
      planCompleted: fullExam.submission.allCorrect,
      reused: true,
    };
  }
  if (
    owned.fullExam.status !== "generated" ||
    owned.cycle.status !== "comprehensive_ready" ||
    owned.cycle.assessmentStage !== "full_generated"
  ) {
    throw new RequestBodyError("当前补弱循环不能提交完整演示卷。", 409);
  }
  const [latestCycle] = await db
    .select({ id: remediationCycles.id })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  if (!latestCycle || latestCycle.id !== owned.cycle.id) {
    throw new RequestBodyError("旧补弱循环只能查看，不能再次提交完整卷。", 409);
  }

  const items = await db
    .select()
    .from(remediationFullExamItems)
    .where(eq(remediationFullExamItems.fullExamId, owned.fullExam.id))
    .orderBy(asc(remediationFullExamItems.itemOrder));
  const answers = readMockAnswers(input.answers, items.map((item) => item.id));
  const grade = gradeMockSubmission(
    items.map((item) => ({
      itemId: item.id,
      targetId: item.contentCardId,
      contentCardId: item.contentCardId,
      expectedAnswer: item.expectedAnswerSnapshot,
      explanation: item.explanationSnapshot,
      explanationSteps:
        parseJsonArray(item.explanationStepsSnapshotJson) ?? [],
      questionType: item.questionType as
        | "single_choice"
        | "multiple_choice"
        | "fill_blank"
        | "solution",
      maxPointsX100: item.maxPointsX100,
      gradingSpecJson: item.gradingSpecSnapshotJson,
    })),
    answers,
  );
  if (
    grade.totalCount !== owned.fullExam.questionCount ||
    grade.totalCount !== 19 ||
    grade.maxPointsX100 !== owned.fullExam.totalPointsX100 ||
    grade.maxPointsX100 !== 15_000
  ) {
    throw new RequestBodyError("完整卷题数或150分分值快照损坏，不能提交。", 409);
  }

  const wrongCardIds = [
    ...new Set(
      grade.results
        .filter((result) => !result.isCorrect && result.contentCardId)
        .map((result) => result.contentCardId as string),
    ),
  ];
  const cards = wrongCardIds.length
    ? await db
        .select()
        .from(remediationContentCards)
        .where(inArray(remediationContentCards.id, wrongCardIds))
    : [];
  if (cards.length !== wrongCardIds.length) {
    throw new RequestBodyError("完整卷错题无法映射到可回补的Demo内容卡。", 409);
  }
  const currentTargets = await db
    .select()
    .from(remediationTargets)
    .where(eq(remediationTargets.cycleId, owned.cycle.id))
    .orderBy(asc(remediationTargets.targetOrder));
  const sourceTargetByCard = new Map<string, (typeof currentTargets)[number]>();
  for (const target of currentTargets) {
    if (!sourceTargetByCard.has(target.contentCardId)) {
      sourceTargetByCard.set(target.contentCardId, target);
    }
  }
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const [lastCycle] = await db
    .select({ cycleNumber: remediationCycles.cycleNumber })
    .from(remediationCycles)
    .where(eq(remediationCycles.studyPlanId, owned.cycle.studyPlanId))
    .orderBy(desc(remediationCycles.cycleNumber))
    .limit(1);
  const nextCycleId = grade.allCorrect ? null : crypto.randomUUID();
  const nextTargets = wrongCardIds.map((cardId, index) => {
    const card = cardById.get(cardId)!;
    const source = sourceTargetByCard.get(cardId);
    const wrongItems = grade.results.filter(
      (result) => !result.isCorrect && result.contentCardId === cardId,
    );
    return {
      id: crypto.randomUUID(),
      order: index + 1,
      card,
      source,
      sourceFindingKey: `full-exam-${owned.fullExam.id}-${card.topicKey}`,
      evidenceJson: JSON.stringify(
        wrongItems.map((result) => ({
          source: "full_exam_submission",
          fullExamId: owned.fullExam.id,
          fullExamItemId: result.itemId,
          earnedPointsX100: result.earnedPointsX100,
          maxPointsX100: result.maxPointsX100,
        })),
      ),
    };
  });
  const preserveFormalPlan = owned.cycle.originPlanStatus === "completed";
  const expectedVersion = readExpectedVersion(
    input.expectedCycleVersion,
    owned.cycle.version,
  );
  const expectedFullExamVersion = readExpectedVersion(
    input.expectedFullExamVersion,
    owned.fullExam.version,
  );
  const now = new Date();
  const claimed = await db
    .update(remediationCycles)
    .set({ version: expectedVersion + 1, updatedAt: now })
    .where(
      and(
        eq(remediationCycles.id, owned.cycle.id),
        eq(remediationCycles.sessionId, sessionId),
        eq(remediationCycles.status, "comprehensive_ready"),
        eq(remediationCycles.assessmentStage, "full_generated"),
        eq(remediationCycles.version, expectedVersion),
      ),
    )
    .returning({ id: remediationCycles.id });
  if (claimed.length === 0) throw versionConflict();

  const submissionId = crypto.randomUUID();
  try {
    await db.batch([
      db
        .update(remediationCycles)
        .set({
          status: "completed",
          assessmentStage: "finished",
          completedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(remediationCycles.id, owned.cycle.id),
            eq(remediationCycles.sessionId, sessionId),
            eq(remediationCycles.version, expectedVersion + 1),
          ),
        ),
      db
        .update(remediationFullExams)
        .set({
          status: "submitted",
          version: expectedFullExamVersion + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(remediationFullExams.id, owned.fullExam.id),
            eq(remediationFullExams.sessionId, sessionId),
            eq(remediationFullExams.status, "generated"),
            eq(remediationFullExams.version, expectedFullExamVersion),
          ),
        ),
      ...(nextCycleId
        ? [
            db.insert(remediationCycles).values({
              id: nextCycleId,
              sessionId,
              paperId: owned.cycle.paperId,
              analysisId: owned.cycle.analysisId,
              studyPlanId: owned.cycle.studyPlanId,
              parentCycleId: owned.cycle.id,
              originPlanStatus: owned.cycle.originPlanStatus,
              cycleNumber: (lastCycle?.cycleNumber ?? owned.cycle.cycleNumber) + 1,
              status: "learning",
              assessmentStage: "not_ready",
              mode: "demo",
              masteryPolicy: "demo_attempt_completion",
              disclaimer: remediationDisclaimer,
              version: 1,
              createdAt: now,
              updatedAt: now,
            }),
            ...nextTargets.map(({ id, order, card, source, sourceFindingKey, evidenceJson }) =>
              db.insert(remediationTargets).values({
                id,
                cycleId: nextCycleId,
                contentCardId: card.id,
                contentCardVersion: card.version,
                targetOrder: order,
                sourceFindingKey,
                sourceType: "full_exam_result",
                targetKind: source?.targetKind ?? "knowledge",
                priority: source?.priority ?? "high",
                title: card.title,
                findingExplanation: `完整150分演示卷中“${card.title}”相关题目未获满分。`,
                recommendedAction:
                  source?.recommendedAction ??
                  "回到知识讲解和方法步骤，并重新完成易、中、高三层练习。",
                evidenceJson,
                status: order === 1 ? "current" : "locked",
                masteryStatus: "not_mastered",
                version: 1,
                startedAt: order === 1 ? now : null,
                createdAt: now,
                updatedAt: now,
              }),
            ),
          ]
        : []),
      db.insert(remediationFullExamSubmissions).values({
        id: submissionId,
        sessionId,
        fullExamId: owned.fullExam.id,
        submittedAnswersJson: JSON.stringify(answers),
        resultsJson: JSON.stringify(grade.results),
        earnedPointsX100: grade.earnedPointsX100,
        maxPointsX100: grade.maxPointsX100,
        scoreX100: grade.scoreX100,
        correctCount: grade.correctCount,
        totalCount: grade.totalCount,
        allCorrect: grade.allCorrect,
        formalMastery: false,
        nextCycleId,
        createdAt: now,
      }),
      ...(!preserveFormalPlan && grade.allCorrect
        ? [
            db
              .update(studyPlans)
              .set({
                status: "demo_completed",
                completedAt: now,
                version: owned.plan.version + 1,
                updatedAt: now,
              })
              .where(
                and(
                  eq(studyPlans.id, owned.plan.id),
                  eq(studyPlans.sessionId, sessionId),
                  eq(studyPlans.status, "active"),
                  eq(studyPlans.version, owned.plan.version),
                ),
              ),
            db
              .update(studyPlanItems)
              .set({
                status: "demo_completed",
                completionEvidenceText:
                  "阶段0.5 Demo逐点补弱、混合综合测验与150分完整演示卷已完成；不构成正式掌握认定。",
                completedAt: now,
                updatedAt: now,
              })
              .where(
                and(
                  eq(studyPlanItems.planId, owned.plan.id),
                  eq(studyPlanItems.status, "pending"),
                ),
              ),
          ]
        : []),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId,
        action: "remediation.full_exam.submit",
        resourceType: "remediation_full_exam",
        resourceId: owned.fullExam.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          cycleId: owned.cycle.id,
          earnedPointsX100: grade.earnedPointsX100,
          maxPointsX100: grade.maxPointsX100,
          correctCount: grade.correctCount,
          totalCount: grade.totalCount,
          allCorrect: grade.allCorrect,
          wrongContentCardIds: wrongCardIds,
          nextCycleId,
          nextTargetCount: nextTargets.length,
          originPlanStatus: owned.cycle.originPlanStatus,
          legacyFormalPlanPreserved: preserveFormalPlan,
          formalMastery: false,
        }),
      }),
    ]);
  } catch (error) {
    await releaseCycleVersionClaim(sessionId, owned.cycle.id, expectedVersion);
    throw error;
  }
  const cycle = await loadRemediationCycleDetail(sessionId, owned.cycle.id);
  const fullExam = cycle.fullExams.find((exam) => exam.id === owned.fullExam.id);
  const nextCycle = nextCycleId
    ? await loadRemediationCycleDetail(sessionId, nextCycleId)
    : null;
  if (!fullExam?.submission) {
    throw new RequestBodyError("完整卷提交后未能回读判分结果。", 409);
  }
  return {
    submission: fullExam.submission,
    cycle,
    nextCycle,
    planCompleted: grade.allCorrect,
  };
}

function cycleSummary(cycle: Awaited<ReturnType<typeof loadRemediationCycleDetail>>) {
  return {
    id: cycle.id,
    paperId: cycle.paperId,
    analysisId: cycle.analysisId,
    studyPlanId: cycle.studyPlanId,
    parentCycleId: cycle.parentCycleId,
    cycleNumber: cycle.cycleNumber,
    status: cycle.status,
    assessmentStage: cycle.assessmentStage,
    mode: cycle.mode,
    masteryPolicy: cycle.masteryPolicy,
    disclaimer: cycle.disclaimer,
    version: cycle.version,
    targetCount: cycle.targetCount,
    completedTargetCount: cycle.completedTargetCount,
    currentTarget: cycle.currentTarget
      ? {
          id: cycle.currentTarget.id,
          order: cycle.currentTarget.order,
          title: cycle.currentTarget.title,
          targetKind: cycle.currentTarget.targetKind,
        }
      : null,
    latestMock: cycle.mocks[0] ?? null,
    latestFullExam: cycle.fullExams[0] ?? null,
    completedAt: cycle.completedAt,
    createdAt: cycle.createdAt,
    updatedAt: cycle.updatedAt,
  };
}

function readVerifiedAnalysis(
  resultJson: string | null,
  confirmedItems: ConfirmedPaperItem[],
): PaperAnalysisResult {
  let value: unknown;
  try {
    value = resultJson ? JSON.parse(resultJson) : null;
  } catch {
    throw new RequestBodyError("分析报告 JSON 已损坏，不能生成逐点补弱。", 409);
  }
  try {
    return validatePaperAnalysis(value, confirmedItems);
  } catch (error) {
    if (error instanceof PaperContractError) {
      throw new RequestBodyError("分析报告结构或原题证据校验失败，不能生成逐点补弱。", 409);
    }
    throw error;
  }
}

function toConfirmedPaperItem(item: typeof paperItems.$inferSelect): ConfirmedPaperItem {
  return {
    id: item.id,
    questionNumber: item.questionNumber,
    promptText: item.promptText,
    studentAnswer: item.studentAnswer,
    teacherMark: item.teacherMark,
    awardedScore:
      item.awardedPointsX100 === null ? null : item.awardedPointsX100 / 100,
    maxScore: item.maxPointsX100 === null ? null : item.maxPointsX100 / 100,
    pageNumber: item.pageNumber,
  };
}

function readPlanFindingKeys(value: string | null, itemOrder: number) {
  const invalid = () =>
    new RequestBodyError(
      `补弱计划第 ${itemOrder} 项没有可验证的分析问题引用，请重新生成计划。`,
      409,
    );
  if (typeof value !== "string" || !value.trim()) throw invalid();

  let candidate: unknown;
  try {
    candidate = JSON.parse(value);
  } catch {
    candidate = value.split(",").map((key) => key.trim());
  }
  if (typeof candidate === "string") {
    candidate = candidate.split(",").map((key) => key.trim());
  }
  if (!Array.isArray(candidate) || candidate.length === 0 || candidate.length > 8) {
    throw invalid();
  }
  const keys = candidate.map((key) => (typeof key === "string" ? key.trim() : ""));
  if (
    keys.some((key) => !/^[A-Za-z0-9_-]{1,80}$/.test(key)) ||
    new Set(keys).size !== keys.length
  ) {
    throw invalid();
  }
  return keys;
}

function parseJsonArray(value: string | null) {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseJsonObject(value: string | null) {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function parseScoredResults(
  value: string | null,
  explanationStepsByItem: ReadonlyMap<string, unknown[]> = new Map(),
) {
  const results = parseJsonArray(value);
  if (!results) return null;
  return results.map((result) => {
    if (!result || typeof result !== "object" || Array.isArray(result)) return result;
    const record = result as Record<string, unknown>;
    const earned = Number(record.earnedPointsX100);
    const maximum = Number(record.maxPointsX100);
    const itemId = typeof record.itemId === "string" ? record.itemId : "";
    const explanationSteps = Array.isArray(record.explanationSteps)
      ? record.explanationSteps
      : explanationStepsByItem.get(itemId) ?? [];
    return {
      ...record,
      explanationSteps,
      earnedScore: Number.isFinite(earned) ? earned / 100 : null,
      maxScore: Number.isFinite(maximum) ? maximum / 100 : null,
    };
  });
}

function groupBy<T, K>(rows: T[], key: (row: T) => K) {
  const grouped = new Map<K, T[]>();
  for (const row of rows) {
    const value = key(row);
    grouped.set(value, [...(grouped.get(value) ?? []), row]);
  }
  return grouped;
}

function toIso(value: Date | null | undefined) {
  return value?.toISOString() ?? null;
}

function readAnswer(value: unknown) {
  if (typeof value !== "string") throw new RequestBodyError("答案必须是文本。", 400);
  const answer = value.trim();
  if (!answer || answer.length > 500) {
    throw new RequestBodyError("答案不能为空且不能超过 500 个字符。", 400);
  }
  return answer;
}

function readMockAnswers(value: unknown, expectedItemIds: string[]) {
  if (!Array.isArray(value) || value.length !== expectedItemIds.length) {
    throw new RequestBodyError("必须一次提交综合验证卷的全部答案。", 400);
  }
  const expected = new Set(expectedItemIds);
  const seen = new Set<string>();
  const answers = value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new RequestBodyError("综合验证答案格式无效。", 400);
    }
    const record = item as Record<string, unknown>;
    const itemId = typeof record.itemId === "string" ? record.itemId : "";
    if (!expected.has(itemId) || seen.has(itemId)) {
      throw new RequestBodyError("综合验证题号无效、遗漏或重复。", 400);
    }
    seen.add(itemId);
    return { itemId, answer: readAssessmentAnswer(record.answer) };
  });
  return answers;
}

function readAssessmentAnswer(value: unknown): RemediationAnswerValue {
  if (typeof value === "string") {
    const answer = value.trim();
    if (!answer || answer.length > 12_000) {
      throw new RequestBodyError("测验答案不能为空且不能超过 12000 个字符。", 400);
    }
    return answer;
  }
  if (Array.isArray(value)) {
    if (value.length < 1 || value.length > 4) {
      throw new RequestBodyError("多选答案必须包含 1 至 4 个选项。", 400);
    }
    const answers = value.map((item) => {
      if (typeof item !== "string" || !/^[A-Da-d]$/.test(item.trim())) {
        throw new RequestBodyError("多选答案只能包含 A、B、C、D。", 400);
      }
      return item.trim().toUpperCase();
    });
    if (new Set(answers).size !== answers.length) {
      throw new RequestBodyError("多选答案不能包含重复选项。", 400);
    }
    return answers;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length < 1 || entries.length > 12) {
      throw new RequestBodyError("解答题分问数量无效。", 400);
    }
    let totalLength = 0;
    const parts: Record<string, string> = {};
    for (const [key, raw] of entries) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(key) || typeof raw !== "string") {
        throw new RequestBodyError("解答题分问答案格式无效。", 400);
      }
      const answer = raw.trim();
      totalLength += answer.length;
      if (!answer || answer.length > 4_000 || totalLength > 12_000) {
        throw new RequestBodyError("解答题分问不能为空且总长度不能超过 12000 字符。", 400);
      }
      parts[key] = answer;
    }
    return parts;
  }
  throw new RequestBodyError("测验答案必须是文本、选项数组或分问对象。", 400);
}

async function prepareFullExamGeneration(cycleId: string, sourceMockExamId: string) {
  const db = getDb();
  const [template] = await db
    .select()
    .from(remediationFullExamTemplates)
    .where(
      and(
        eq(remediationFullExamTemplates.id, "full-template-g3-math-henan-2026-v1"),
        eq(remediationFullExamTemplates.releaseStatus, "demo_only"),
        eq(remediationFullExamTemplates.sourceKind, "platform_synthesis_draft"),
      ),
    )
    .limit(1);
  if (!template) {
    throw new RequestBodyError("完整150分演示卷模板不存在。", 409);
  }
  const bank = await db
    .select()
    .from(remediationFullExamBankItems)
    .where(
      and(
        eq(remediationFullExamBankItems.templateId, template.id),
        eq(remediationFullExamBankItems.templateVersion, template.version),
        eq(remediationFullExamBankItems.releaseStatus, "demo_only"),
        eq(remediationFullExamBankItems.sourceKind, "platform_synthesis_draft"),
      ),
    );
  const fullExamExplanationDetails = await db
    .select()
    .from(remediationExplanationDetails)
    .where(
      and(
        inArray(
          remediationExplanationDetails.fullExamBankItemId,
          bank.map((item) => item.id),
        ),
        eq(remediationExplanationDetails.releaseStatus, "demo_only"),
        eq(remediationExplanationDetails.sourceKind, "platform_synthesis_draft"),
      ),
    )
    .orderBy(desc(remediationExplanationDetails.detailVersion));
  const fullExamExplanationById = new Map<
    string,
    (typeof fullExamExplanationDetails)[number]
  >();
  for (const detail of fullExamExplanationDetails) {
    if (
      detail.fullExamBankItemId &&
      !fullExamExplanationById.has(detail.fullExamBankItemId)
    ) {
      fullExamExplanationById.set(detail.fullExamBankItemId, detail);
    }
  }
  const randomSeed = makeRandomSeed();
  const expectedSlots = Array.from({ length: 19 }, (_, index) => {
    const slot = index + 1;
    if (slot <= 8) return { slot, type: "single_choice", points: 500 };
    if (slot <= 11) return { slot, type: "multiple_choice", points: 600 };
    if (slot <= 14) return { slot, type: "fill_blank", points: 500 };
    return {
      slot,
      type: "solution",
      points: [1300, 1500, 1500, 1700, 1700][slot - 15],
    };
  });
  const items = expectedSlots.map((expected) => {
    const candidates = seededShuffle(
      bank.filter((item) => item.slotNumber === expected.slot),
      `${randomSeed}:slot:${expected.slot}`,
    );
    const item = candidates[0];
    if (
      !item ||
      item.questionType !== expected.type ||
      item.sectionKey !== expected.type ||
      item.maxPointsX100 !== expected.points
    ) {
      throw new RequestBodyError(
        `完整演示卷第 ${expected.slot} 题缺少符合蓝图的Demo题目。`,
        409,
      );
    }
    const explanationDetail = fullExamExplanationById.get(item.id);
    if (!explanationDetail) {
      throw new RequestBodyError(
        `完整演示卷第 ${expected.slot} 题缺少可核验的逐步解析版本。`,
        409,
      );
    }
    return {
      ...item,
      explanationStepsJson: explanationDetail.explanationStepsJson,
    };
  });
  const totalPointsX100 = items.reduce(
    (sum, item) => sum + item.maxPointsX100,
    0,
  );
  if (
    items.length !== template.questionCount ||
    items.length !== 19 ||
    totalPointsX100 !== template.totalPointsX100 ||
    totalPointsX100 !== 15_000
  ) {
    throw new RequestBodyError("完整演示卷题数或150分蓝图校验失败。", 409);
  }
  return {
    id: crypto.randomUUID(),
    cycleId,
    sourceMockExamId,
    template,
    randomSeed,
    items,
  };
}

function readExpectedVersion(value: unknown, fallback: number) {
  if (value === undefined) return fallback;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new RequestBodyError("补弱循环版本无效。", 400);
  }
  return value;
}

function versionConflict() {
  return new RequestBodyError("补弱状态已被其他操作更新，请刷新后重试。", 409);
}

async function releaseCycleVersionClaim(
  sessionId: string,
  cycleId: string,
  expectedVersion: number,
) {
  try {
    await getDb()
      .update(remediationCycles)
      .set({ version: expectedVersion, updatedAt: new Date() })
      .where(
        and(
          eq(remediationCycles.id, cycleId),
          eq(remediationCycles.sessionId, sessionId),
          eq(remediationCycles.version, expectedVersion + 1),
        ),
      );
  } catch {
    // Preserve the original mutation error. A later refresh exposes any claim
    // that could not be safely released because another writer already advanced it.
  }
}

function makeRandomSeed() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}
