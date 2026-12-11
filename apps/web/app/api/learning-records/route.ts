import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  attempts,
  auditEvents,
  g1MathAgentRuns,
  g1MathAssessmentSnapshots,
  g1MathAssessmentSubmissions,
  g1MathPathCycles,
  learningRoundEvents,
  learningRounds,
  paperCases,
  specializationAssessmentItems,
  specializationAssessments,
  specializationProgramTopics,
  specializationPrograms,
  studyPlanItems,
  studyPlans,
} from "../../../db/schema";
import { jsonResponse, publicError, RequestBodyError } from "../../../lib/http";
import { loadRemediationCycleDetail } from "../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../lib/session";

const visibleActions = [
  "paper.upload",
  "paper.extract",
  "paper.parse.confirm",
  "paper.analyze",
  "study_plan.create",
  "study_plan.activate",
  "study_plan.complete",
];

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const searchParams = new URL(request.url).searchParams;
    const requestedRoundId = searchParams.get("roundId");
    const beforeRound = readBeforeRound(searchParams.get("beforeRound"));
    if (requestedRoundId && requestedRoundId.length > 200) {
      return jsonResponse(
        { error: "学习轮次编号不合法" },
        { status: 400, cookie: sessionContext.setCookie },
      );
    }
    const [audits, practiceAttempts, completedPlanItems, papers, roundRows, selected] = await Promise.all([
      db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.sessionId, sessionContext.session.id),
            inArray(auditEvents.action, visibleActions),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
        .limit(100),
      db
        .select()
        .from(attempts)
        .where(eq(attempts.sessionId, sessionContext.session.id))
        .orderBy(desc(attempts.createdAt))
        .limit(100),
      db
        .select({ item: studyPlanItems, plan: studyPlans })
        .from(studyPlanItems)
        .innerJoin(studyPlans, eq(studyPlanItems.planId, studyPlans.id))
        .where(
          and(
            eq(studyPlans.sessionId, sessionContext.session.id),
            eq(studyPlanItems.status, "completed"),
          ),
        )
        .orderBy(desc(studyPlanItems.completedAt))
        .limit(100),
      db
        .select({ id: paperCases.id, title: paperCases.title })
        .from(paperCases)
        .where(eq(paperCases.sessionId, sessionContext.session.id)),
      db
        .select()
        .from(learningRounds)
        .where(and(
          eq(learningRounds.sessionId, sessionContext.session.id),
          ...(beforeRound === null ? [] : [lt(learningRounds.roundNumber, beforeRound)]),
        ))
        .orderBy(desc(learningRounds.roundNumber))
        .limit(101),
      requestedRoundId
        ? db.query.learningRounds.findFirst({
            where: and(
              eq(learningRounds.id, requestedRoundId),
              eq(learningRounds.sessionId, sessionContext.session.id),
            ),
          })
        : Promise.resolve(null),
    ]);
    if (requestedRoundId && !selected) {
      return jsonResponse(
        { error: "没有找到这个学习轮次" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }
    const hasMoreRounds = roundRows.length > 100;
    const visibleRoundRows = roundRows.slice(0, 100);
    const nextRoundCursor = hasMoreRounds
      ? String(visibleRoundRows.at(-1)!.roundNumber)
      : null;
    const eventRoundIds = [...new Set([
      ...visibleRoundRows.map((round) => round.id),
      ...(selected ? [selected.id] : []),
    ])];
    const roundEvents = eventRoundIds.length
      ? await db
          .select()
          .from(learningRoundEvents)
          .where(
            and(
              eq(learningRoundEvents.sessionId, sessionContext.session.id),
              inArray(
                learningRoundEvents.roundId,
                eventRoundIds,
              ),
            ),
          )
          .orderBy(asc(learningRoundEvents.eventOrder))
      : [];
    const eventsByRound = new Map<string, typeof roundEvents>();
    for (const event of roundEvents) {
      const current = eventsByRound.get(event.roundId) ?? [];
      current.push(event);
      eventsByRound.set(event.roundId, current);
    }
    const paperTitles = new Map(papers.map((paper) => [paper.id, paper.title]));
    const auditRecords = audits
      .filter(
        (audit) =>
          visibleActions.includes(audit.action) && audit.outcome === "succeeded",
      )
      .map((audit) => {
        const metadata = safeObject(audit.metadataJson);
        const paperId = stringValue(metadata.paperId) ??
          (audit.resourceType === "paper_case" ? audit.resourceId : null);
        return {
          id: audit.id,
          type: audit.action,
          title: actionTitle(audit.action, metadata),
          detail: actionDetail(audit.action, metadata),
          paperId,
          paperTitle: paperId ? paperTitles.get(paperId) ?? null : null,
          resourceId: audit.resourceId,
          planId: stringValue(metadata.planId) ??
            (audit.resourceType === "study_plan" ? audit.resourceId : null),
          evidence: null,
          createdAt: audit.createdAt.toISOString(),
        };
      });
    const planCompletionRecords = completedPlanItems.map(({ item, plan }) => ({
      id: `plan-item:${item.id}`,
      type: "study_plan.item.complete",
      title: item.title,
      detail: "已提交完成证据",
      paperId: plan.paperId,
      paperTitle: paperTitles.get(plan.paperId) ?? null,
      resourceId: item.id,
      planId: plan.id,
      evidence: item.completionEvidenceText,
      createdAt: (item.completedAt ?? item.updatedAt).toISOString(),
    }));
    const practiceRecords = practiceAttempts.map((attempt) => ({
      id: attempt.id,
      type: "practice.attempt",
      title: "完成一次专项练习",
      detail: `${attempt.questionKey} · ${attempt.isCorrect === true ? "作答正确" : attempt.isCorrect === false ? "需要订正" : "等待判断"}`,
      paperId: null,
      paperTitle: null,
      resourceId: attempt.questionId,
      planId: null,
      evidence: attempt.reasoning,
      createdAt: attempt.createdAt.toISOString(),
    }));
    const records = [...auditRecords, ...planCompletionRecords, ...practiceRecords]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 100);
    const roundSummary = (round: typeof learningRounds.$inferSelect) => {
      const events = eventsByRound.get(round.id) ?? [];
      const summary = safeObject(round.summaryJson);
      return {
        id: round.id,
        roundNumber: round.roundNumber,
        kind: round.roundKind,
        title: round.title,
        status: round.status,
        grade: round.grade,
        track: round.track,
        subject: round.subject,
        region: round.region,
        paperRegime: round.paperRegime,
        gradingContextStatus: round.gradingContextStatus,
        paperId: round.paperId,
        paperTitle: round.paperId ? paperTitles.get(round.paperId) ?? null : null,
        score: numberValue(summary.score),
        correctRate: numberValue(summary.correctRate),
        eventCount: events.length,
        startedAt: round.startedAt.toISOString(),
        completedAt: round.completedAt?.toISOString() ?? null,
      };
    };
    const rounds = visibleRoundRows.map(roundSummary);
    const g1CandidateDetail = selected && isG1Round(selected.roundKind)
      ? await loadG1CandidateDetail(sessionContext.session.id, selected.id)
      : null;
    const paperLoopDetail = selected?.roundKind === "paper_loop"
      ? await loadPaperLoopDetail(
          sessionContext.session.id,
          selected.remediationCycleId,
        )
      : null;
    const specializationDetail = selected?.roundKind === "specialized_training"
      ? await loadSpecializationDetail(sessionContext.session.id, selected.id)
      : null;
    const selectedRound = selected
      ? {
          ...roundSummary(selected),
          summary: safeObject(selected.summaryJson),
          events: (eventsByRound.get(selected.id) ?? []).map((event) => ({
            id: event.id,
            order: event.eventOrder,
            type: event.eventType,
            resourceType: event.resourceType,
            resourceId: event.resourceId,
            detail: roundEventDetail(event.eventType, safeObject(event.payloadJson)),
            payload: safeObject(event.payloadJson),
            occurredAt: event.occurredAt.toISOString(),
          })),
          g1CandidateDetail,
          paperLoopDetail,
          specializationDetail,
        }
      : null;
    return jsonResponse(
      { rounds, nextRoundCursor, selectedRound, records },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function loadPaperLoopDetail(
  sessionId: string,
  remediationCycleId: string | null,
) {
  if (!remediationCycleId) {
    return {
      status: "unavailable",
      cycle: null,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      notice: "这个历史轮次没有关联到可核验的补弱循环，不能从当前内容反推历史详情。",
    };
  }
  const cycle = await loadRemediationCycleDetail(sessionId, remediationCycleId);
  return {
    status: "available",
    cycle,
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
    notice: "分层练习、综合测验与整卷均来自该轮冻结记录；未提交题目不展示答案或解析。",
  };
}

async function loadSpecializationDetail(sessionId: string, roundId: string) {
  const db = getDb();
  const program = await db.query.specializationPrograms.findFirst({
    where: and(
      eq(specializationPrograms.learningRoundId, roundId),
      eq(specializationPrograms.sessionId, sessionId),
      eq(specializationPrograms.selectedPath, "specialized_training"),
    ),
  });
  if (!program) {
    return {
      status: "unavailable",
      program: null,
      topics: [],
      assessments: [],
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      notice: "这个历史轮次没有关联到可核验的专项训练包，不能从当前内容反推历史详情。",
    };
  }
  const [topics, assessments] = await Promise.all([
    db.select().from(specializationProgramTopics)
      .where(eq(specializationProgramTopics.programId, program.id))
      .orderBy(asc(specializationProgramTopics.topicOrder)),
    db.select().from(specializationAssessments)
      .where(and(
        eq(specializationAssessments.programId, program.id),
        eq(specializationAssessments.sessionId, sessionId),
      ))
      .orderBy(asc(specializationAssessments.attemptNumber)),
  ]);
  const assessmentIds = assessments.map((assessment) => assessment.id);
  const items = assessmentIds.length
    ? await db.select().from(specializationAssessmentItems)
        .where(inArray(specializationAssessmentItems.assessmentId, assessmentIds))
        .orderBy(asc(specializationAssessmentItems.itemOrder))
    : [];
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const itemsByAssessment = new Map<string, typeof items>();
  for (const item of items) {
    itemsByAssessment.set(item.assessmentId, [
      ...(itemsByAssessment.get(item.assessmentId) ?? []),
      item,
    ]);
  }
  return {
    status: "available",
    program: {
      id: program.id,
      selectedPath: program.selectedPath,
      trainingMode: program.trainingMode,
      status: program.status,
      entryScore: program.entryScoreX100 / 100,
      entryThreshold: program.entryThresholdX100 / 100,
      exitThresholdBps: program.exitThresholdBps,
      exitRule: program.exitRule,
      thresholdPolicy: safeObject(program.thresholdPolicyJson),
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    },
    topics: topics.map((topic) => ({
      id: topic.id,
      order: topic.topicOrder,
      key: topic.topicKey,
      title: topic.topicTitle,
      selectionSource: topic.selectionSource,
      dataStatus: topic.dataStatus,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    })),
    assessments: assessments.map((assessment) => {
      const submitted = assessment.status === "submitted";
      const answersByItem = submitted
        ? specializationAnswers(assessment.submittedAnswersJson)
        : new Map<string, unknown>();
      const resultsByItem = submitted
        ? specializationResults(assessment.resultsJson)
        : new Map<string, Record<string, unknown>>();
      return {
        id: assessment.id,
        attemptNumber: assessment.attemptNumber,
        status: assessment.status,
        submitted,
        questionCount: assessment.questionCount,
        exitThresholdBps: assessment.exitThresholdBpsSnapshot,
        exitRule: "strictly_greater_than",
        items: (itemsByAssessment.get(assessment.id) ?? []).map((item) => {
          const base = {
            id: item.id,
            order: item.itemOrder,
            topicId: item.programTopicId,
            topicTitle: topicById.get(item.programTopicId)?.topicTitle ?? "专项主题",
            questionType: item.questionTypeSnapshot,
            maxScore: item.maxPointsX100Snapshot / 100,
            prompt: item.promptSnapshot,
            options: safeArray(item.optionsSnapshotJson),
            responseSchema: safeObject(item.responseSchemaSnapshotJson),
            academicReviewStatus: "pending_review",
            productEligible: false,
            formalMastery: false,
          };
          if (!submitted) return base;
          const result = resultsByItem.get(item.id) ?? {};
          return {
            ...base,
            studentAnswer: answersByItem.get(item.id) ?? safeAnswerValue(result.submittedAnswer),
            serverCorrect: typeof result.isCorrect === "boolean" ? result.isCorrect : null,
            candidateAnswer: item.expectedAnswerSnapshot,
            explanation: item.explanationSnapshot,
            earnedScore: scoreFromX100(result.earnedPointsX100),
          };
        }),
        score: submitted
          ? {
              correctCount: assessment.correctCount,
              totalCount: assessment.totalCount,
              accuracyBps: assessment.accuracyBps,
              thresholdBps: assessment.exitThresholdBpsSnapshot,
              passed: assessment.passed,
              evidenceStatus: assessment.evidenceStatus,
              formalMastery: false,
            }
          : null,
        contentStatus: "candidate_preview",
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
      };
    }),
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
    notice: "专项题目和门槛来自各次冻结快照；只有已提交检测才展示作答、候选答案与解析。",
  };
}

async function loadG1CandidateDetail(sessionId: string, roundId: string) {
  const db = getDb();
  const cycle = await db.query.g1MathPathCycles.findFirst({
    where: and(
      eq(g1MathPathCycles.learningRoundId, roundId),
      eq(g1MathPathCycles.sessionId, sessionId),
    ),
  });
  if (!cycle) return null;
  const [assessment, teachingRun] = await Promise.all([
    db.query.g1MathAssessmentSnapshots.findFirst({
      where: and(
        eq(g1MathAssessmentSnapshots.cycleId, cycle.id),
        eq(g1MathAssessmentSnapshots.programId, cycle.programId),
        eq(g1MathAssessmentSnapshots.sessionId, sessionId),
      ),
    }),
    db.query.g1MathAgentRuns.findFirst({
      where: and(
        eq(g1MathAgentRuns.programId, cycle.programId),
        eq(g1MathAgentRuns.cycleId, cycle.id),
        eq(g1MathAgentRuns.sessionId, sessionId),
        eq(g1MathAgentRuns.runType, "path_selection"),
        eq(g1MathAgentRuns.status, "succeeded"),
      ),
      orderBy: [desc(g1MathAgentRuns.createdAt)],
    }),
  ]);
  const teachingSnapshot = teachingRun
    ? g1TeachingSnapshot(teachingRun.resultJson)
    : unavailableG1TeachingSnapshot();
  if (!assessment) {
    return {
      cycleId: cycle.id,
      programId: cycle.programId,
      mode: cycle.mode,
      status: cycle.status,
      targetNodeIds: safeStringArray(cycle.targetNodesJson),
      teachingSnapshot,
      assessment: null,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      notice: "本轮没有可回看的冻结题目；内容仍处于待补充或待人工复核状态。",
    };
  }
  const submission = await db.query.g1MathAssessmentSubmissions.findFirst({
    where: and(
      eq(g1MathAssessmentSubmissions.assessmentId, assessment.id),
      eq(g1MathAssessmentSubmissions.cycleId, cycle.id),
      eq(g1MathAssessmentSubmissions.programId, cycle.programId),
      eq(g1MathAssessmentSubmissions.sessionId, sessionId),
    ),
  });
  const snapshotItems = frozenG1Items(assessment.itemsJson);
  if (!submission) {
    return {
      cycleId: cycle.id,
      programId: cycle.programId,
      mode: cycle.mode,
      status: cycle.status,
      targetNodeIds: safeStringArray(cycle.targetNodesJson),
      teachingSnapshot,
      assessment: {
        id: assessment.id,
        kind: assessment.assessmentKind,
        submitted: false,
        itemCount: assessment.itemCount,
        items: snapshotItems.map((item) => ({
          id: item.id,
          nodeId: item.nodeId,
          nodeTitle: item.nodeTitle,
          level: item.level,
          prompt: item.prompt,
          academicReviewStatus: "pending_academic_review",
          productEligible: false,
          formalMastery: false,
        })),
        score: null,
        guidance: [],
        gradingMode: assessment.gradingMode,
        contentStatus: "candidate_preview",
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
      },
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      notice: "本轮尚未提交，只展示冻结题目，不展示候选答案、解析或补讲指导。",
    };
  }
  const [answers, results, gradingRun] = await Promise.all([
    Promise.resolve(g1SubmittedAnswers(submission.answersJson)),
    Promise.resolve(g1ServerResults(submission.resultsJson)),
    db.query.g1MathAgentRuns.findFirst({
      where: and(
        eq(g1MathAgentRuns.programId, cycle.programId),
        eq(g1MathAgentRuns.cycleId, cycle.id),
        eq(g1MathAgentRuns.sessionId, sessionId),
        eq(g1MathAgentRuns.runType, "assessment_grading"),
        eq(g1MathAgentRuns.status, "succeeded"),
      ),
      orderBy: [desc(g1MathAgentRuns.createdAt)],
    }),
  ]);
  const answersByItem = new Map(answers.map((answer) => [answer.itemId, answer.answer]));
  const resultsByItem = new Map(results.map((result) => [result.itemId, result]));
  return {
    cycleId: cycle.id,
    programId: cycle.programId,
    mode: cycle.mode,
    status: cycle.status,
    targetNodeIds: safeStringArray(cycle.targetNodesJson),
    teachingSnapshot,
    assessment: {
      id: assessment.id,
      kind: assessment.assessmentKind,
      submitted: true,
      itemCount: assessment.itemCount,
      items: snapshotItems.map((item) => ({
        id: item.id,
        nodeId: item.nodeId,
        nodeTitle: item.nodeTitle,
        level: item.level,
        prompt: item.prompt,
        studentAnswer: answersByItem.get(item.id) ?? null,
        serverCorrect: resultsByItem.get(item.id)?.correct ?? null,
        candidateAnswer: item.expectedAnswer,
        solutionSteps: item.solutionSteps,
        academicReviewStatus: "pending_academic_review",
        productEligible: false,
        formalMastery: false,
      })),
      score: {
        correctCount: submission.correctCount,
        totalCount: submission.totalCount,
        accuracyBps: submission.accuracyBps,
        thresholdBps: submission.thresholdBps,
        passed: submission.passed,
        gradingMode: submission.gradingMode,
        formalMastery: false,
      },
      guidance: gradingRun ? g1Guidance(gradingRun.resultJson) : [],
      gradingMode: assessment.gradingMode,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    },
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
    notice: "候选答案、解析与补讲来自本轮冻结的服务端快照，仅供学习回看，不是正式掌握认定。",
  };
}

function isG1Round(kind: string) {
  return kind === "g1_new_learning" || kind === "g1_mastery_check";
}

function frozenG1Items(value: string) {
  return safeArray(value).flatMap((entry) => {
    const item = objectValue(entry);
    const solutionSteps = stringArrayValue(item.solutionSteps);
    if (
      !g1TextValue(item.id, 200) || !g1TextValue(item.nodeId, 200) ||
      !g1TextValue(item.nodeTitle, 200) || !g1TextValue(item.level, 80) ||
      !g1TextValue(item.prompt) || !g1TextValue(item.expectedAnswer) ||
      solutionSteps === null
    ) return [];
    return [{
      id: g1TextValue(item.id, 200)!,
      nodeId: g1TextValue(item.nodeId, 200)!,
      nodeTitle: g1TextValue(item.nodeTitle, 200)!,
      level: g1TextValue(item.level, 80)!,
      prompt: g1TextValue(item.prompt)!,
      expectedAnswer: g1TextValue(item.expectedAnswer)!,
      solutionSteps,
    }];
  });
}

function g1SubmittedAnswers(value: string) {
  return safeArray(value).flatMap((entry) => {
    const answer = objectValue(entry);
    const itemId = g1TextValue(answer.itemId, 200);
    const answerText = g1TextValue(answer.answer);
    return itemId && answerText !== null ? [{ itemId, answer: answerText }] : [];
  });
}

function g1ServerResults(value: string) {
  return safeArray(value).flatMap((entry) => {
    const result = objectValue(entry);
    const itemId = g1TextValue(result.itemId, 200);
    return itemId && typeof result.correct === "boolean"
      ? [{ itemId, correct: result.correct }]
      : [];
  });
}

function g1Guidance(value: string) {
  const result = safeObject(value);
  if (!Array.isArray(result.guidance)) return [];
  return result.guidance.flatMap((entry) => {
    const guidance = objectValue(entry);
    const nodeId = g1TextValue(guidance.nodeId, 200);
    const nodeTitle = g1TextValue(guidance.nodeTitle, 200);
    const explanation = stringArrayValue(guidance.explanation);
    const methodSteps = stringArrayValue(guidance.methodSteps);
    if (!nodeId || !nodeTitle || explanation === null || methodSteps === null) return [];
    const example = objectValue(guidance.example);
    return [{
      nodeId,
      nodeTitle,
      explanation,
      methodSteps,
      example: g1TextValue(example.prompt) && g1TextValue(example.answer)
        ? {
            prompt: g1TextValue(example.prompt),
            answer: g1TextValue(example.answer),
            solutionSteps: stringArrayValue(example.solutionSteps) ?? [],
          }
        : null,
      nextAction: g1TextValue(guidance.nextAction, 200),
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    }];
  });
}

function g1TeachingSnapshot(value: string) {
  const runResult = safeObject(value);
  const snapshot = objectValue(runResult.teachingSnapshot);
  if (snapshot.version !== "g1-teaching-snapshot-v1") {
    return unavailableG1TeachingSnapshot();
  }
  const targetNodeIds = Array.isArray(snapshot.targetNodeIds)
    ? snapshot.targetNodeIds.flatMap((entry) => {
        const nodeId = g1TextValue(entry, 200);
        return nodeId ? [nodeId] : [];
      })
    : [];
  if (!Array.isArray(snapshot.units)) return unavailableG1TeachingSnapshot();
  const units = snapshot.units.flatMap((entry) => {
    const unit = objectValue(entry);
    const nodeId = g1TextValue(unit.nodeId, 200);
    const nodeTitle = g1TextValue(unit.nodeTitle, 200);
    const learningObjectives = stringArrayValue(unit.learningObjectives);
    const methodSteps = stringArrayValue(unit.methodSteps);
    const example = objectValue(unit.originalExample);
    const prompt = g1TextValue(example.prompt);
    const solutionSteps = stringArrayValue(example.solutionSteps);
    const candidateAnswer = g1TextValue(example.candidateAnswer);
    if (
      !nodeId || !nodeTitle || learningObjectives === null || methodSteps === null ||
      !prompt || solutionSteps === null || !candidateAnswer
    ) return [];
    return [{
      nodeId,
      nodeTitle,
      learningObjectives,
      methodSteps,
      originalExample: {
        prompt,
        solutionSteps,
        candidateAnswer,
        academicReviewStatus: "pending_academic_review",
        productEligible: false,
        formalMastery: false,
      },
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    }];
  });
  if (!units.length || units.length !== snapshot.units.length) {
    return unavailableG1TeachingSnapshot();
  }
  return {
    status: "available",
    version: "g1-teaching-snapshot-v1",
    routeId: g1TextValue(snapshot.routeId, 200),
    routeDigest: g1TextValue(snapshot.routeDigest, 64),
    targetNodeIds,
    units,
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
    notice: "教学目标、方法与原创例题来自本轮不可变 Agent 运行快照。",
  };
}

function unavailableG1TeachingSnapshot() {
  return {
    status: "unavailable",
    version: null,
    routeId: null,
    routeDigest: null,
    targetNodeIds: [],
    units: [],
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
    notice: "旧轮次没有冻结教学快照，系统不会使用当前路线猜测历史内容。",
  };
}

function specializationAnswers(value: string | null) {
  const result = new Map<string, unknown>();
  for (const entry of safeArray(value)) {
    const answer = objectValue(entry);
    const itemId = g1TextValue(answer.itemId, 200);
    const answerValue = safeAnswerValue(answer.answer);
    if (itemId && answerValue !== null) result.set(itemId, answerValue);
  }
  return result;
}

function specializationResults(value: string | null) {
  const result = new Map<string, Record<string, unknown>>();
  for (const entry of safeArray(value)) {
    const record = objectValue(entry);
    const itemId = g1TextValue(record.itemId, 200);
    if (itemId) result.set(itemId, record);
  }
  return result;
}

function safeAnswerValue(value: unknown): unknown | null {
  if (typeof value === "string") return g1TextValue(value);
  if (Array.isArray(value)) {
    if (value.length > 20) return null;
    const items = value.map((entry) => g1TextValue(entry, 1_000));
    return items.every((entry) => entry !== null) ? items : null;
  }
  const record = objectValue(value);
  const entries = Object.entries(record);
  if (!entries.length || entries.length > 20) return null;
  const safeEntries = entries.map(([key, entry]) => [
    g1TextValue(key, 80),
    g1TextValue(entry, 4_000),
  ] as const);
  if (safeEntries.some(([key, entry]) => key === null || entry === null)) return null;
  return Object.fromEntries(safeEntries as Array<readonly [string, string]>);
}

function scoreFromX100(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value / 100 : null;
}

function roundEventDetail(type: string, payload: Record<string, unknown>) {
  if (type === "round.started") return "本轮学习已开始";
  if (type === "assessment.generated" || type === "g1.assessment.generated") {
    const count = numberValue(payload.itemCount);
    const threshold = numberValue(payload.exitThresholdBps);
    if (count !== null && threshold !== null) {
      return `已生成 ${count} 道候选检测题，通过线为严格高于 ${threshold / 100}%`;
    }
    return "已生成本轮候选检测题";
  }
  if (type === "content.pending" || type === "g1.content.pending") {
    return "本轮发现内容缺口，已停止自动推进并等待补充与人工复核";
  }
  if (type === "practice.submitted") {
    return payload.isCorrect === true ? "完成一道分层练习，作答正确" : "完成一道分层练习，需要订正";
  }
  if (type === "assessment.submitted" || type === "g1.assessment.submitted") {
    const correct = numberValue(payload.correctCount);
    const total = numberValue(payload.totalCount);
    if (numberValue(payload.thresholdBps) !== null || payload.candidateBridgeReady !== undefined) {
      const outcome = payload.passed === true ? "高于本轮候选通过线" : "尚未高于本轮候选通过线";
      return correct !== null && total !== null
        ? `完成高一候选检测：${correct} / ${total} 题正确，${outcome}`
        : `完成高一候选检测，${outcome}`;
    }
    const outcome = payload.passed === true
      ? "，已达到本轮候选要求"
      : payload.passed === false ? "，尚未达到本轮候选要求" : "";
    return correct !== null && total !== null
      ? `完成综合检测：${correct} / ${total} 题正确${outcome}`
      : `完成综合检测${outcome}`;
  }
  if (type === "full_exam.submitted") {
    const earned = numberValue(payload.earnedPointsX100);
    const maximum = numberValue(payload.maxPointsX100);
    return earned !== null && maximum !== null
      ? `完成整卷：${earned / 100} / ${maximum / 100} 分`
      : "完成整卷";
  }
  if (type === "specialization.assessed") {
    const correct = numberValue(payload.correctCount);
    const total = numberValue(payload.totalCount);
    const outcome = payload.passed === true
      ? "，已严格高于本轮候选通过线"
      : payload.passed === false ? "，尚未严格高于本轮候选通过线" : "";
    return correct !== null && total !== null
      ? `完成专项最终检测：${correct} / ${total} 题正确${outcome}`
      : `完成专项最终检测${outcome}`;
  }
  if (type === "g3.bridge.candidate" || type === "g1.bridge.candidate") {
    return "已形成进入高三循环的候选衔接记录，仍需人工审核且不代表正式掌握";
  }
  return "状态来自学习轮次数据库";
}

function actionTitle(action: string, metadata: Record<string, unknown>) {
  return {
    "paper.upload": "上传并保存试卷",
    "paper.extract": "完成试卷解析",
    "paper.parse.confirm": "确认人工校正版本",
    "paper.analyze": "生成证据诊断报告",
    "study_plan.create": "生成补弱计划草稿",
    "study_plan.activate": "启动补弱计划",
    "study_plan.item.complete": stringValue(metadata.title) ?? "完成计划任务",
    "study_plan.complete": "完成整份补弱计划",
  }[action] ?? "学习记录";
}

function actionDetail(action: string, metadata: Record<string, unknown>) {
  if (action === "paper.upload") {
    const count = numberValue(metadata.assetCount);
    return count ? `安全保存 ${count} 个文件` : "文件已进入私有存储";
  }
  if (action === "study_plan.create" || action === "study_plan.activate") {
    const count = numberValue(metadata.itemCount);
    return count ? `共 ${count} 个行动项` : "计划状态已更新";
  }
  if (action === "study_plan.item.complete") return "已提交完成证据";
  return "状态来自本地数据库";
}

function safeObject(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function safeArray(value: string | null) {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeStringArray(value: string) {
  return safeArray(value).flatMap((entry) => {
    const text = g1TextValue(entry, 200);
    return text ? [text] : [];
  });
}

function objectValue(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function stringArrayValue(value: unknown) {
  if (!Array.isArray(value)) return null;
  const items = value.flatMap((entry) => {
    const text = g1TextValue(entry);
    return text ? [text] : [];
  });
  return items.length === value.length ? items : null;
}

function g1TextValue(value: unknown, maxLength = 12_000) {
  return typeof value === "string" && value.length <= maxLength ? value : null;
}

function readBeforeRound(value: string | null) {
  if (value === null || value === "") return null;
  if (!/^[1-9]\d{0,8}$/.test(value)) {
    throw new RequestBodyError("学习轮次分页游标无效", 400);
  }
  const roundNumber = Number(value);
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1) {
    throw new RequestBodyError("学习轮次分页游标无效", 400);
  }
  return roundNumber;
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.length <= 2_000 ? value : null;
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
