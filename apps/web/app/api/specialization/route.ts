import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  auditEvents,
  knowledgeNodes,
  learningRounds,
  paperAnalyses,
  paperCases,
  profiles,
  remediationAssessmentItems,
  remediationContentCards,
  remediationCycles,
  remediationFullExams,
  remediationFullExamSubmissions,
  specializationAssessmentItems,
  specializationAssessments,
  specializationContentCandidateQueue,
  specializationContentCandidateQueueEvents,
  specializationContentGaps,
  specializationPrograms,
  specializationProgramTopics,
  specializationTopicAgentRuns,
} from "../../../db/schema";
import {
  deriveAdaptiveThresholdPolicy,
  passesAdaptiveEntry,
  passesAdaptiveExit,
  type AdaptiveThresholdPolicy,
} from "../../../lib/growth/adaptive-thresholds";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../lib/http";
import {
  gradeMockSubmission,
  matchFindingToContentCard,
  type MockSubmittedAnswer,
  type RemediationAnswerValue,
  type RemediationFindingLike,
} from "../../../lib/remediation/contracts";
import { readSpecializationTopics } from "../../../lib/specialization";
import {
  classifySpecializationTopic,
  SPECIALIZATION_TOPIC_GAP_AGENT_VERSION,
  type SpecializationTopicClassification,
} from "../../../lib/specialization-topic-agent";
import {
  buildSpecializationContentCandidateBrief,
  isStage05SpecializationDemoContext,
  SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION,
  type SpecializationPaperContext,
} from "../../../lib/specialization-taxonomy-coverage";
import { getOrCreateDemoSession } from "../../../lib/session";

type ContentCard = typeof remediationContentCards.$inferSelect;
type AssessmentSourceItem = typeof remediationAssessmentItems.$inferSelect;
type ProgramTopic = typeof specializationProgramTopics.$inferSelect;

interface AnalysisFinding extends RemediationFindingLike {
  priority: string;
}

interface OwnedAnalysis {
  id: string;
  paperId: string;
  score: number;
  maxScore: number | null;
  findings: AnalysisFinding[];
  suggestions: string[];
  createdAt: Date;
  paperContext: SpecializationPaperContext;
}

interface EntryScoreEvidence {
  sourceType: "paper_analysis" | "remediation_full_exam_submission";
  sourceId: string;
  paperId: string;
  analysisId: string;
  scoreX100: number;
  maxScoreX100: 15_000;
  occurredAt: Date;
  formalMastery: false;
}

interface PreparedTopic {
  id: string;
  programId: string;
  topicOrder: number;
  topicKey: string | null;
  topicTitle: string;
  selectionSource: "manual" | "ai_suggested";
  contentCardId: string | null;
  dataStatus: "ready" | "pending_content" | "pending_classification";
  createdAt: Date;
}

interface AssessmentDraft {
  assessment: typeof specializationAssessments.$inferInsert;
  items: Array<typeof specializationAssessmentItems.$inferInsert>;
}

interface PreparedTopicClassification {
  topicId: string;
  classification: SpecializationTopicClassification;
}

interface TopicAgentRecords {
  run: typeof specializationTopicAgentRuns.$inferInsert;
  gaps: Array<typeof specializationContentGaps.$inferInsert>;
  candidates: Array<typeof specializationContentCandidateQueue.$inferInsert>;
  candidateEvents: Array<
    typeof specializationContentCandidateQueueEvents.$inferInsert
  >;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const paperId = readOptionalId(url.searchParams.get("paperId"));
    const analysisId = readOptionalId(url.searchParams.get("analysisId"));
    const sessionContext = await getOrCreateDemoSession(request);
    const sessionId = sessionContext.session.id;
    const [thresholdPolicy, programs, analysis, latestEvidence] = await Promise.all([
      loadThresholdPolicy(sessionId),
      loadProgramDtos(sessionId, paperId, analysisId),
      paperId
        ? loadOwnedAnalysis(sessionId, paperId, analysisId, false)
        : Promise.resolve(null),
      loadLatestEntryScoreEvidence(sessionId),
    ]);
    const isLatestFullPaper = Boolean(
      analysis && latestEvidence && analysis.id === latestEvidence.analysisId &&
        analysis.paperId === latestEvidence.paperId,
    );
    const eligible = Boolean(
      analysis && isLatestFullPaper &&
        latestEvidence && passesAdaptiveEntry(latestEvidence.scoreX100, thresholdPolicy),
    );
    const latestProgram = programs[0] ?? null;
    return jsonResponse(
      {
        programs,
        latestProgram,
        latestPackage: latestProgram,
        eligibleScore: isLatestFullPaper ? latestEvidence!.scoreX100 / 100 : analysis?.score ?? null,
        entryEvidence: isLatestFullPaper ? entryEvidenceDto(latestEvidence!) : null,
        eligible,
        eligibilityReason: eligibilityReason(
          analysis,
          isLatestFullPaper,
          isLatestFullPaper ? latestEvidence : null,
          thresholdPolicy,
        ),
        suggestions: analysis?.suggestions ?? [],
        thresholdPolicy,
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }
  try {
    const payload = await readJsonObject(request);
    const sessionContext = await getOrCreateDemoSession(request);
    const result = payload.action === "select_path"
      ? await selectPath(sessionContext.session.id, payload)
      : payload.action === "submit_assessment"
        ? await submitAssessment(sessionContext.session.id, payload)
        : null;
    if (!result) throw new RequestBodyError("未知专项训练操作。", 400);
    return jsonResponse(result, {
      status: 201,
      cookie: sessionContext.setCookie,
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

async function selectPath(sessionId: string, payload: Record<string, unknown>) {
  const paperId = readRequiredId(payload.paperId, "试卷");
  const analysisId = readRequiredId(payload.analysisId, "分析");
  const selectedPath = payload.path;
  if (selectedPath !== "paper_loop" && selectedPath !== "specialized_training") {
    throw new RequestBodyError("高分路径无效。", 400);
  }
  const [analysis, latestEvidence, thresholdPolicy] = await Promise.all([
    loadOwnedAnalysis(sessionId, paperId, analysisId, true),
    loadLatestEntryScoreEvidence(sessionId),
    loadThresholdPolicy(sessionId),
  ]);
  if (!analysis) {
    throw new RequestBodyError("当前试卷没有可用于高分分流的有效分析。", 404);
  }
  if (!latestEvidence || latestEvidence.analysisId !== analysis.id || latestEvidence.paperId !== analysis.paperId) {
    throw new RequestBodyError("高分分流必须使用最近一次可评分的 150 分完整试卷。", 409);
  }
  const entryScoreX100 = latestEvidence.scoreX100;
  if (!passesAdaptiveEntry(entryScoreX100, thresholdPolicy)) {
    throw new RequestBodyError(
      `当前分数需要严格高于个性化门槛 ${thresholdPolicy.entryScoreX100 / 100} 分才开放高分分流。`,
      409,
    );
  }
  const frozenThresholdPolicy = {
    ...thresholdPolicy,
    entryEvidence: entryEvidenceDto(latestEvidence),
  };

  const db = getDb();
  const now = new Date();
  const programId = crypto.randomUUID();
  const selectionSource = payload.topicSource === "ai_suggested" ? "ai_suggested" : "manual";
  let topics: PreparedTopic[] = [];
  let topicClassifications: PreparedTopicClassification[] = [];
  let topicAgentRecords: TopicAgentRecords | null = null;
  let assessmentDraft: AssessmentDraft | null = null;
  if (selectedPath === "specialized_training") {
    const demoContentEligible = isStage05SpecializationDemoContext(analysis.paperContext);
    const requestedTopics = readSpecializationTopics(
      Array.isArray(payload.topics) && payload.topics.length ? payload.topics : analysis.suggestions,
    );
    const preparation = await prepareTopics({
      programId,
      requestedTopics,
      selectionSource,
      findings: analysis.findings,
      createdAt: now,
      demoContentEligible,
    });
    topics = preparation.topics;
    topicClassifications = preparation.classifications;
    const pool = await loadAssessmentPool(
      topics.flatMap((topic) => topic.dataStatus === "ready" && topic.contentCardId ? [topic.contentCardId] : []),
    );
    const poolByCard = groupBy(pool, (item) => item.contentCardId);
    topics = topics.map((topic) =>
      topic.dataStatus === "ready" && topic.contentCardId &&
      (poolByCard.get(topic.contentCardId)?.length ?? 0) > 0
        ? topic
        : topic.dataStatus === "ready"
          ? { ...topic, dataStatus: "pending_content" as const }
          : topic,
    );
    topicAgentRecords = buildTopicAgentRecords({
      sessionId,
      programId,
      topics,
      classifications: topicClassifications,
      createdAt: now,
      demoContentEligible,
      paperContext: analysis.paperContext,
    });
    if (topics.every((topic) => topic.dataStatus === "ready")) {
      assessmentDraft = buildAssessmentDraft({
        programId,
        sessionId,
        attemptNumber: 1,
        topics,
        poolByCard,
        thresholdPolicy: frozenThresholdPolicy,
        createdAt: now,
      });
    }
  }

  const [studentProfile, sourceRound] = await Promise.all([
    db.query.profiles.findFirst({ where: eq(profiles.sessionId, sessionId) }),
    db.query.learningRounds.findFirst({
      where: and(eq(learningRounds.sessionId, sessionId), eq(learningRounds.analysisId, analysisId)),
      orderBy: [desc(learningRounds.roundNumber)],
    }),
  ]);
  const status = selectedPath === "paper_loop"
    ? "paper_loop_selected"
    : assessmentDraft ? "assessment_ready" : "pending_content";
  const topicSource = selectedPath === "paper_loop" ? "manual" : selectionSource;
  const trainingMode = selectedPath === "paper_loop"
    ? "paper_loop"
    : topics.length > 1 ? "multi_topic_integrated" : "single_topic";
  const statements = [
    db.insert(specializationPrograms).values({
      id: programId,
      sessionId,
      profileId: studentProfile?.id ?? null,
      sourcePaperId: paperId,
      sourceAnalysisId: analysisId,
      sourceRoundId: sourceRound?.id ?? null,
      entryEvidenceType: latestEvidence.sourceType,
      entryEvidenceId: latestEvidence.sourceId,
      entryEvidenceObservedAt: latestEvidence.occurredAt,
      selectedPath,
      topicSource,
      trainingMode,
      entryScoreX100,
      entryThresholdX100: thresholdPolicy.entryScoreX100,
      status,
      exitThresholdBps: thresholdPolicy.exitAccuracyBps,
      exitRule: thresholdPolicy.comparator,
      thresholdPolicyJson: JSON.stringify(frozenThresholdPolicy),
      thresholdAgentVersion: thresholdPolicy.agentVersion,
      thresholdEvidenceRoundCount: thresholdPolicy.evidenceRoundCount,
      formalMastery: false,
      version: 1,
      createdAt: now,
      updatedAt: now,
    }),
    ...topics.map((topic) => db.insert(specializationProgramTopics).values(topic)),
    ...(topicAgentRecords
      ? [
          db.insert(specializationTopicAgentRuns).values(topicAgentRecords.run),
          ...topicAgentRecords.gaps.map((gap) =>
            db.insert(specializationContentGaps).values(gap),
          ),
          ...topicAgentRecords.candidates.map((candidate) =>
            db.insert(specializationContentCandidateQueue).values(candidate),
          ),
          ...topicAgentRecords.candidateEvents.map((event) =>
            db.insert(specializationContentCandidateQueueEvents).values(event),
          ),
        ]
      : []),
    ...(assessmentDraft
      ? [
          db.insert(specializationAssessments).values(assessmentDraft.assessment),
          ...assessmentDraft.items.map((item) => db.insert(specializationAssessmentItems).values(item)),
        ]
      : []),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "specialization.path.select",
      resourceType: "specialization_program",
      resourceId: programId,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        programId,
        paperId,
        analysisId,
        selectedPath,
        topicSource,
        topicCount: topics.length,
        readyTopicCount: topics.filter((topic) => topic.dataStatus === "ready").length,
        contentGapCount: topicAgentRecords?.gaps.length ?? 0,
        candidateBriefCount: topicAgentRecords?.candidates.length ?? 0,
        topicAgentVersion: topicAgentRecords?.run.agentVersion ?? null,
        entryScoreX100,
        thresholdPolicy: frozenThresholdPolicy,
        entryEvidence: entryEvidenceDto(latestEvidence),
        formalMastery: false,
        primaryStorage: "specialization_programs",
      }),
      createdAt: now,
    }),
  ] as const;
  await db.batch(statements);
  const [program] = await loadProgramDtos(sessionId, paperId, analysisId, programId);
  return { program, package: program };
}

async function submitAssessment(sessionId: string, payload: Record<string, unknown>) {
  const programId = readRequiredId(payload.programId ?? payload.packageId, "专项训练包");
  const assessmentId = readRequiredId(payload.assessmentId, "专项检测");
  const db = getDb();
  const [owned] = await db
    .select({ program: specializationPrograms, assessment: specializationAssessments })
    .from(specializationAssessments)
    .innerJoin(specializationPrograms, eq(specializationPrograms.id, specializationAssessments.programId))
    .where(and(
      eq(specializationPrograms.id, programId),
      eq(specializationPrograms.sessionId, sessionId),
      eq(specializationPrograms.selectedPath, "specialized_training"),
      eq(specializationAssessments.id, assessmentId),
      eq(specializationAssessments.sessionId, sessionId),
      eq(specializationAssessments.status, "generated"),
    ))
    .limit(1);
  if (!owned) throw new RequestBodyError("专项检测不存在、已提交或不属于当前会话。", 404);
  const itemRows = await db
    .select()
    .from(specializationAssessmentItems)
    .where(eq(specializationAssessmentItems.assessmentId, assessmentId))
    .orderBy(asc(specializationAssessmentItems.itemOrder));
  if (itemRows.length === 0 || itemRows.length !== owned.assessment.questionCount) {
    throw new RequestBodyError("专项检测缺少完整的服务端题目快照。", 409);
  }
  const answers = readAssessmentAnswers(payload.answers, itemRows.map((item) => item.id));
  const grade = gradeMockSubmission(
    itemRows.map((item) => ({
      itemId: item.id,
      targetId: item.programTopicId,
      expectedAnswer: item.expectedAnswerSnapshot,
      explanation: item.explanationSnapshot,
      questionType: readQuestionType(item.questionTypeSnapshot),
      maxPointsX100: item.maxPointsX100Snapshot,
      gradingSpecJson: item.gradingSpecSnapshotJson,
    })),
    answers,
  );
  const thresholdPolicy = readFrozenThresholdPolicy(owned.assessment.thresholdPolicyJsonSnapshot);
  if (thresholdPolicy.exitAccuracyBps !== owned.assessment.exitThresholdBpsSnapshot ||
      thresholdPolicy.exitAccuracyBps !== owned.program.exitThresholdBps) {
    throw new RequestBodyError("专项检测的冻结门槛与训练包不一致。", 409);
  }
  const accuracyBps = Math.round((grade.correctCount * 10_000) / grade.totalCount);
  const passed = passesAdaptiveExit(grade.correctCount, grade.totalCount, thresholdPolicy);
  const now = new Date();
  let nextDraft: AssessmentDraft | null = null;
  if (!passed) {
    const topics = await db.select().from(specializationProgramTopics)
      .where(eq(specializationProgramTopics.programId, programId))
      .orderBy(asc(specializationProgramTopics.topicOrder));
    const pool = await loadAssessmentPool(topics.flatMap((topic) => topic.contentCardId ? [topic.contentCardId] : []));
    nextDraft = buildAssessmentDraft({
      programId,
      sessionId,
      attemptNumber: owned.assessment.attemptNumber + 1,
      topics,
      poolByCard: groupBy(pool, (item) => item.contentCardId),
      thresholdPolicy,
      createdAt: now,
    });
  }
  const statements = [
    db.update(specializationAssessments).set({
      status: "submitted",
      correctCount: grade.correctCount,
      totalCount: grade.totalCount,
      accuracyBps,
      passed,
      submittedAnswersJson: JSON.stringify(answers),
      resultsJson: JSON.stringify(grade.results),
      evidenceStatus: "server_item_grading",
      formalMastery: false,
      submittedAt: now,
    }).where(and(
      eq(specializationAssessments.id, assessmentId),
      eq(specializationAssessments.programId, programId),
      eq(specializationAssessments.sessionId, sessionId),
      eq(specializationAssessments.status, "generated"),
    )),
    ...(nextDraft
      ? [
          db.insert(specializationAssessments).values(nextDraft.assessment),
          ...nextDraft.items.map((item) => db.insert(specializationAssessmentItems).values(item)),
        ]
      : []),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "specialization.assessment.submit",
      resourceType: "specialization_program",
      resourceId: programId,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        programId,
        assessmentId,
        attemptNumber: owned.assessment.attemptNumber,
        correctCount: grade.correctCount,
        totalCount: grade.totalCount,
        accuracyBps,
        passed,
        exitThresholdBps: owned.assessment.exitThresholdBpsSnapshot,
        exitRule: "strictly_greater_than",
        evidenceStatus: "server_item_grading",
        nextAssessmentId: nextDraft?.assessment.id ?? null,
        formalMastery: false,
        primaryStorage: "specialization_assessments",
      }),
      createdAt: now,
    }),
  ] as const;
  await db.batch(statements);
  const [program] = await loadProgramDtos(
    sessionId,
    owned.program.sourcePaperId,
    owned.program.sourceAnalysisId,
    programId,
  );
  const assessment = program?.assessments.find((item: { id: string }) => item.id === assessmentId) ?? null;
  return { assessment, program, package: program };
}

async function prepareTopics(input: {
  programId: string;
  requestedTopics: string[];
  selectionSource: "manual" | "ai_suggested";
  findings: AnalysisFinding[];
  createdAt: Date;
  demoContentEligible: boolean;
}) {
  const [cards, nodes] = await Promise.all([
    input.demoContentEligible ? loadContentCards() : Promise.resolve([]),
    loadSpecializationKnowledgeNodes(),
  ]);
  const classifications: PreparedTopicClassification[] = [];
  const rows: PreparedTopic[] = input.requestedTopics.map((topicTitle, index) => {
    const classification = classifySpecializationTopic({
      requestedTitle: topicTitle,
      nodes,
    });
    let card: ContentCard | null = null;
    let topicKey: string | null = null;
    if (input.selectionSource === "ai_suggested") {
      const matchingFindings = input.findings.filter((finding) => normalizeTopic(finding.title) === normalizeTopic(topicTitle));
      if (matchingFindings.length !== 1) {
        throw new RequestBodyError(`AI 建议主题“${topicTitle}”没有唯一对应到本次分析发现。`, 400);
      }
      const finding = matchingFindings[0];
      card = matchFindingToContentCard(finding, cards);
      topicKey = finding.key;
    } else {
      card = matchManualTopic(topicTitle, cards);
      topicKey = card?.topicKey ?? classification.canonicalNodeId;
    }
    const id = crypto.randomUUID();
    classifications.push({ topicId: id, classification });
    return {
      id,
      programId: input.programId,
      topicOrder: index + 1,
      topicKey,
      topicTitle,
      selectionSource: input.selectionSource,
      contentCardId: card?.id ?? null,
      dataStatus: card && classification.canonicalNodeId
        ? "ready"
        : classification.canonicalNodeId
          ? "pending_content"
          : "pending_classification",
      createdAt: input.createdAt,
    };
  });
  const cardCounts = new Map<string, number>();
  for (const row of rows) {
    if (row.contentCardId) cardCounts.set(row.contentCardId, (cardCounts.get(row.contentCardId) ?? 0) + 1);
  }
  return {
    topics: rows.map((row) =>
    row.contentCardId && (cardCounts.get(row.contentCardId) ?? 0) > 1
      ? { ...row, dataStatus: "pending_classification" as const }
      : row,
    ),
    classifications,
  };
}

function buildTopicAgentRecords(input: {
  sessionId: string;
  programId: string;
  topics: PreparedTopic[];
  classifications: PreparedTopicClassification[];
  createdAt: Date;
  demoContentEligible: boolean;
  paperContext: SpecializationPaperContext;
}): TopicAgentRecords {
  const runId = crypto.randomUUID();
  const classificationByTopic = new Map(
    input.classifications.map((item) => [item.topicId, item.classification]),
  );
  const outputTopics = input.topics.map((topic) => ({
    topicId: topic.id,
    topicTitle: topic.topicTitle,
    dataStatus: topic.dataStatus,
    contentCardId: topic.contentCardId,
    classification: classificationByTopic.get(topic.id) ?? null,
  }));
  const gaps: Array<typeof specializationContentGaps.$inferInsert> = [];
  const candidates: Array<
    typeof specializationContentCandidateQueue.$inferInsert
  > = [];
  const candidateEvents: Array<
    typeof specializationContentCandidateQueueEvents.$inferInsert
  > = [];
  for (const topic of input.topics) {
    if (topic.dataStatus === "ready") continue;
    const classification = classificationByTopic.get(topic.id);
    if (!classification) {
      throw new Error("specialization topic classification missing");
    }
    const gapType = topic.dataStatus === "pending_classification"
      ? "topic_pending_classification"
      : topic.contentCardId
        ? "missing_assessment_items"
        : "missing_training_content";
    const gapId = crypto.randomUUID();
    gaps.push({
      id: gapId,
      sessionId: input.sessionId,
      programId: input.programId,
      programTopicId: topic.id,
      agentRunId: runId,
      requestedTopic: classification.requestedTitle,
      normalizedTopic: classification.normalizedTitle,
      canonicalNodeId: classification.canonicalNodeId,
      classificationStatus: classification.classificationStatus,
      gapType,
      status: "open",
      reviewStatus: "pending_review",
      humanReviewRequired: true,
      detailsJson: JSON.stringify({
        canonicalNodeTitle: classification.canonicalNodeTitle,
        candidateNodeIds: classification.candidateNodeIds,
        contentCardId: topic.contentCardId,
        topicDataStatus: topic.dataStatus,
        requiredNextAction:
          gapType === "topic_pending_classification"
            ? "human_topic_classification"
            : gapType === "missing_assessment_items"
              ? "create_and_review_assessment_items"
              : "create_and_review_methodology_and_assessment_items",
        formalMastery: false,
        contentScope: {
          demoContentEligible: input.demoContentEligible,
          paperContext: input.paperContext,
          fallbackAllowed: false,
        },
      }),
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
    });
    const candidateId = crypto.randomUUID();
    const candidateBrief = buildSpecializationContentCandidateBrief({
      classification,
      gapType,
      contentScope: {
        demoContentEligible: input.demoContentEligible,
        paperContext: input.paperContext,
      },
    });
    candidates.push({
      id: candidateId,
      sessionId: input.sessionId,
      programId: input.programId,
      programTopicId: topic.id,
      gapId,
      canonicalNodeId: classification.canonicalNodeId,
      requestedTopic: classification.requestedTitle,
      normalizedTopic: classification.normalizedTitle,
      candidateKind: candidateBrief.candidateKind,
      candidatePayloadJson: JSON.stringify(candidateBrief),
      workflowStatus: "candidate_brief_generated",
      reviewStatus: "pending_review",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      agentVersion: SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION,
      createdAt: input.createdAt,
    });
    candidateEvents.push({
      id: crypto.randomUUID(),
      candidateId,
      sessionId: input.sessionId,
      eventType: "queued",
      actorKind: "agent",
      reviewerRef: null,
      evidenceJson: JSON.stringify({
        gapId,
        agentVersion: SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION,
        candidateOnly: true,
        productEligible: false,
      }),
      createdAt: input.createdAt,
    });
  }
  return {
    run: {
      id: runId,
      sessionId: input.sessionId,
      programId: input.programId,
      agentVersion: SPECIALIZATION_TOPIC_GAP_AGENT_VERSION,
      inputJson: JSON.stringify(input.topics.map((topic) => topic.topicTitle)),
      outputJson: JSON.stringify({
        topics: outputTopics,
        readyCount: input.topics.filter((topic) => topic.dataStatus === "ready").length,
        gapCount: gaps.length,
        formalMastery: false,
        contentScope: {
          demoContentEligible: input.demoContentEligible,
          paperContext: input.paperContext,
          fallbackAllowed: false,
        },
      }),
      status: gaps.length > 0 ? "needs_review" : "succeeded",
      humanReviewRequired: true,
      createdAt: input.createdAt,
    },
    gaps,
    candidates,
    candidateEvents,
  };
}

async function loadSpecializationKnowledgeNodes() {
  return getDb()
    .select({ id: knowledgeNodes.id, title: knowledgeNodes.title })
    .from(knowledgeNodes)
    .where(
      and(
        eq(knowledgeNodes.grade, "g3"),
        eq(knowledgeNodes.track, "gaokao"),
        eq(knowledgeNodes.subject, "math"),
      ),
    );
}

async function loadContentCards() {
  const rows = await getDb().select().from(remediationContentCards).where(and(
    eq(remediationContentCards.grade, "高三"),
    eq(remediationContentCards.track, "gaokao"),
    eq(remediationContentCards.subject, "math"),
    eq(remediationContentCards.releaseStatus, "demo_only"),
    eq(remediationContentCards.sourceKind, "platform_synthesis_draft"),
    eq(remediationContentCards.usageScope, "remediation_demo"),
  ));
  const latestByTopic = new Map<string, ContentCard>();
  for (const row of rows) {
    const current = latestByTopic.get(row.topicKey);
    if (!current || row.version > current.version) latestByTopic.set(row.topicKey, row);
  }
  return [...latestByTopic.values()];
}

function matchManualTopic(topicTitle: string, cards: ContentCard[]) {
  const needle = normalizeTopic(topicTitle);
  const candidates = cards.map((card) => ({
    card,
    keys: [card.title, card.topicKey, card.slug].map(normalizeTopic),
  }));
  const exact = candidates.filter((entry) => entry.keys.includes(needle));
  if (exact.length === 1) return exact[0].card;
  if (exact.length > 1 || needle.length < 2) return null;
  const contains = candidates.filter((entry) =>
    entry.keys.some((key) => key.includes(needle) || (key.length >= 4 && needle.includes(key))),
  );
  return contains.length === 1 ? contains[0].card : null;
}

async function loadAssessmentPool(contentCardIds: string[]) {
  const uniqueIds = [...new Set(contentCardIds)];
  if (uniqueIds.length === 0) return [];
  return getDb().select().from(remediationAssessmentItems).where(and(
    inArray(remediationAssessmentItems.contentCardId, uniqueIds),
    eq(remediationAssessmentItems.purpose, "independent_comprehensive"),
    eq(remediationAssessmentItems.difficulty, "gaokao"),
    eq(remediationAssessmentItems.releaseStatus, "demo_only"),
    eq(remediationAssessmentItems.sourceKind, "platform_synthesis_draft"),
  )).orderBy(asc(remediationAssessmentItems.id));
}

function buildAssessmentDraft(input: {
  programId: string;
  sessionId: string;
  attemptNumber: number;
  topics: Array<PreparedTopic | ProgramTopic>;
  poolByCard: Map<string, AssessmentSourceItem[]>;
  thresholdPolicy: AdaptiveThresholdPolicy;
  createdAt: Date;
}): AssessmentDraft | null {
  if (input.topics.length === 0 || input.topics.some((topic) => topic.dataStatus !== "ready" || !topic.contentCardId)) return null;
  const usedSourceIds = new Set<string>();
  const selected: Array<{ topic: PreparedTopic | ProgramTopic; source: AssessmentSourceItem }> = [];
  for (const topic of input.topics) {
    const candidates = input.poolByCard.get(topic.contentCardId!) ?? [];
    if (candidates.length === 0) return null;
    const offset = (input.attemptNumber - 1) % candidates.length;
    let source: AssessmentSourceItem | undefined;
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[(offset + index) % candidates.length];
      if (!usedSourceIds.has(candidate.id)) {
        source = candidate;
        break;
      }
    }
    if (!source) return null;
    usedSourceIds.add(source.id);
    selected.push({ topic, source });
  }
  const assessmentId = crypto.randomUUID();
  return {
    assessment: {
      id: assessmentId,
      programId: input.programId,
      sessionId: input.sessionId,
      attemptNumber: input.attemptNumber,
      status: "generated",
      questionCount: selected.length,
      exitThresholdBpsSnapshot: input.thresholdPolicy.exitAccuracyBps,
      thresholdPolicyJsonSnapshot: JSON.stringify(input.thresholdPolicy),
      evidenceStatus: "server_item_grading",
      formalMastery: false,
      createdAt: input.createdAt,
    },
    items: selected.map(({ topic, source }, index) => ({
      id: crypto.randomUUID(),
      assessmentId,
      programTopicId: topic.id,
      assessmentItemId: source.id,
      itemOrder: index + 1,
      questionTypeSnapshot: source.questionType,
      maxPointsX100Snapshot: source.maxPointsX100,
      promptSnapshot: source.promptText,
      optionsSnapshotJson: validJsonArrayString(source.optionsJson),
      responseSchemaSnapshotJson: validJsonObjectString(source.responseSchemaJson),
      gradingSpecSnapshotJson: validJsonObjectString(source.gradingSpecJson),
      expectedAnswerSnapshot: source.expectedAnswer,
      explanationSnapshot: source.explanation,
      createdAt: input.createdAt,
    })),
  };
}

async function loadProgramDtos(
  sessionId: string,
  paperId: string | null = null,
  analysisId: string | null = null,
  programId: string | null = null,
) {
  const db = getDb();
  const conditions = [eq(specializationPrograms.sessionId, sessionId)];
  if (paperId) conditions.push(eq(specializationPrograms.sourcePaperId, paperId));
  if (analysisId) conditions.push(eq(specializationPrograms.sourceAnalysisId, analysisId));
  if (programId) conditions.push(eq(specializationPrograms.id, programId));
  const programs = await db.select().from(specializationPrograms)
    .where(and(...conditions)).orderBy(desc(specializationPrograms.createdAt)).limit(100);
  if (programs.length === 0) return [];
  const programIds = programs.map((program) => program.id);
  const topics = await db.select().from(specializationProgramTopics)
    .where(inArray(specializationProgramTopics.programId, programIds))
    .orderBy(asc(specializationProgramTopics.topicOrder));
  const assessments = await db.select().from(specializationAssessments)
    .where(inArray(specializationAssessments.programId, programIds))
    .orderBy(asc(specializationAssessments.attemptNumber));
  const itemRows = assessments.length
    ? await db.select().from(specializationAssessmentItems)
        .where(inArray(specializationAssessmentItems.assessmentId, assessments.map((assessment) => assessment.id)))
        .orderBy(asc(specializationAssessmentItems.itemOrder))
    : [];
  const gapRows = await db
    .select()
    .from(specializationContentGaps)
    .where(inArray(specializationContentGaps.programId, programIds));
  const topicsByProgram = groupBy(topics, (topic) => topic.programId);
  const assessmentsByProgram = groupBy(assessments, (assessment) => assessment.programId);
  const itemsByAssessment = groupBy(itemRows, (item) => item.assessmentId);
  const gapsByProgram = groupBy(gapRows, (gap) => gap.programId);
  const gapByTopicId = new Map(gapRows.map((gap) => [gap.programTopicId, gap]));
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  return programs.map((program) => {
    const programTopics = topicsByProgram.get(program.id) ?? [];
    const programAssessments = (assessmentsByProgram.get(program.id) ?? []).map((assessment) => ({
      id: assessment.id,
      attemptNumber: assessment.attemptNumber,
      status: assessment.status,
      questionCount: assessment.questionCount,
      exitThresholdBps: assessment.exitThresholdBpsSnapshot,
      correctCount: assessment.correctCount,
      totalCount: assessment.totalCount,
      accuracyBps: assessment.accuracyBps,
      passed: assessment.passed,
      evidenceStatus: assessment.evidenceStatus,
      formalMastery: false,
      submittedAnswers: parseJsonArray(assessment.submittedAnswersJson),
      results: parseJsonArray(assessment.resultsJson),
      items: (itemsByAssessment.get(assessment.id) ?? []).map((item) => ({
        id: item.id,
        topicId: item.programTopicId,
        topicTitle: topicById.get(item.programTopicId)?.topicTitle ?? "专项主题",
        questionNumber: item.itemOrder,
        questionType: item.questionTypeSnapshot,
        maxPointsX100: item.maxPointsX100Snapshot,
        maxScore: item.maxPointsX100Snapshot / 100,
        prompt: item.promptSnapshot,
        options: parseJsonArray(item.optionsSnapshotJson) ?? [],
        responseSchema: safeObject(item.responseSchemaSnapshotJson),
      })),
      createdAt: assessment.createdAt.toISOString(),
      submittedAt: assessment.submittedAt?.toISOString() ?? null,
    }));
    const latestAssessment = programAssessments.at(-1) ?? null;
    const lastSubmission = [...programAssessments].reverse().find((assessment) => assessment.status === "submitted") ?? null;
    return {
      id: program.id,
      packageId: program.id,
      paperId: program.sourcePaperId,
      analysisId: program.sourceAnalysisId,
      sourceRoundId: program.sourceRoundId,
      learningRoundId: program.learningRoundId,
      selectedPath: program.selectedPath,
      path: program.selectedPath,
      topicSource: program.topicSource,
      trainingMode: program.trainingMode,
      entryScoreX100: program.entryScoreX100,
      entryScore: program.entryScoreX100 / 100,
      entryEvidence: {
        sourceType: program.entryEvidenceType,
        sourceId: program.entryEvidenceId,
        occurredAt: program.entryEvidenceObservedAt.toISOString(),
        scoreX100: program.entryScoreX100,
        score: program.entryScoreX100 / 100,
        formalMastery: false,
      },
      entryThresholdX100: program.entryThresholdX100,
      status: program.status,
      exitThresholdBps: program.exitThresholdBps,
      exitRule: program.exitRule,
      thresholdPolicy: safeObject(program.thresholdPolicyJson),
      topics: programTopics.map((topic) => {
        const gap = gapByTopicId.get(topic.id);
        return {
          id: topic.id,
          topicOrder: topic.topicOrder,
          topicKey: topic.topicKey,
          topicTitle: topic.topicTitle,
          selectionSource: topic.selectionSource,
          contentCardId: topic.contentCardId,
          dataStatus: topic.dataStatus,
          contentGap: gap
            ? {
                id: gap.id,
                canonicalNodeId: gap.canonicalNodeId,
                classificationStatus: gap.classificationStatus,
                gapType: gap.gapType,
                status: gap.status,
                reviewStatus: gap.reviewStatus,
                humanReviewRequired: true,
                details: safeObject(gap.detailsJson),
              }
            : null,
        };
      }),
      contentGapCount: (gapsByProgram.get(program.id) ?? []).filter(
        (gap) => gap.status === "open",
      ).length,
      assessments: programAssessments,
      latestAssessment,
      lastSubmission,
      formalMastery: false,
      version: program.version,
      createdAt: program.createdAt.toISOString(),
      updatedAt: program.updatedAt.toISOString(),
    };
  });
}

async function loadOwnedAnalysis(
  sessionId: string,
  paperId: string,
  analysisId: string | null,
  requireAnalysis: boolean,
) {
  const conditions = [
    eq(paperCases.id, paperId),
    eq(paperCases.sessionId, sessionId),
    eq(paperAnalyses.paperId, paperId),
    eq(paperAnalyses.sessionId, sessionId),
    eq(paperAnalyses.status, "succeeded"),
  ];
  if (analysisId) conditions.push(eq(paperAnalyses.id, analysisId));
  const [row] = await getDb().select({
    analysis: paperAnalyses,
    currentParseVersion: paperCases.currentParseVersion,
    paperRegion: paperCases.region,
    paperExamYear: paperCases.examYear,
    paperType: paperCases.paperType,
  }).from(paperAnalyses).innerJoin(paperCases, eq(paperCases.id, paperAnalyses.paperId))
    .where(and(...conditions)).orderBy(desc(paperAnalyses.createdAt)).limit(1);
  if (!row || row.analysis.parseVersion !== row.currentParseVersion) {
    if (!requireAnalysis) return null;
    throw new RequestBodyError("当前试卷没有可用于高分分流的有效分析。", 404);
  }
  return analysisFromRow(row.analysis, {
    region: row.paperRegion,
    examYear: row.paperExamYear,
    paperType: row.paperType,
  });
}

async function loadLatestFullPaperAnalysis(sessionId: string) {
  const rows = await getDb().select({
    analysis: paperAnalyses,
    currentParseVersion: paperCases.currentParseVersion,
    paperRegion: paperCases.region,
    paperExamYear: paperCases.examYear,
    paperType: paperCases.paperType,
  }).from(paperAnalyses).innerJoin(paperCases, eq(paperCases.id, paperAnalyses.paperId))
    .where(and(
      eq(paperAnalyses.sessionId, sessionId),
      eq(paperCases.sessionId, sessionId),
      eq(paperAnalyses.status, "succeeded"),
    )).orderBy(desc(paperAnalyses.createdAt)).limit(100);
  for (const row of rows) {
    if (row.analysis.parseVersion !== row.currentParseVersion) continue;
    const analysis = analysisFromRow(row.analysis, {
      region: row.paperRegion,
      examYear: row.paperExamYear,
      paperType: row.paperType,
    });
    if (analysis.maxScore === 150) return analysis;
  }
  return null;
}

async function loadLatestEntryScoreEvidence(
  sessionId: string,
): Promise<EntryScoreEvidence | null> {
  const db = getDb();
  const [paperAnalysis, fullExamRows] = await Promise.all([
    loadLatestFullPaperAnalysis(sessionId),
    db
      .select({
        submission: remediationFullExamSubmissions,
        paperId: remediationCycles.paperId,
        analysisId: remediationCycles.analysisId,
      })
      .from(remediationFullExamSubmissions)
      .innerJoin(
        remediationFullExams,
        eq(remediationFullExams.id, remediationFullExamSubmissions.fullExamId),
      )
      .innerJoin(
        remediationCycles,
        eq(remediationCycles.id, remediationFullExams.cycleId),
      )
      .where(
        and(
          eq(remediationFullExamSubmissions.sessionId, sessionId),
          eq(remediationFullExams.sessionId, sessionId),
          eq(remediationCycles.sessionId, sessionId),
          eq(remediationFullExamSubmissions.maxPointsX100, 15_000),
          eq(remediationFullExams.totalPointsX100, 15_000),
        ),
      )
      .orderBy(desc(remediationFullExamSubmissions.createdAt))
      .limit(1),
  ]);
  const paperEvidence: EntryScoreEvidence | null = paperAnalysis
    ? {
        sourceType: "paper_analysis",
        sourceId: paperAnalysis.id,
        paperId: paperAnalysis.paperId,
        analysisId: paperAnalysis.id,
        scoreX100: Math.round(paperAnalysis.score * 100),
        maxScoreX100: 15_000,
        occurredAt: paperAnalysis.createdAt,
        formalMastery: false,
      }
    : null;
  const fullExam = fullExamRows[0];
  const fullExamEvidence: EntryScoreEvidence | null = fullExam
    ? {
        sourceType: "remediation_full_exam_submission",
        sourceId: fullExam.submission.id,
        paperId: fullExam.paperId,
        analysisId: fullExam.analysisId,
        scoreX100: fullExam.submission.earnedPointsX100,
        maxScoreX100: 15_000,
        occurredAt: fullExam.submission.createdAt,
        formalMastery: false,
      }
    : null;
  if (!paperEvidence) return fullExamEvidence;
  if (!fullExamEvidence) return paperEvidence;
  return fullExamEvidence.occurredAt.getTime() >= paperEvidence.occurredAt.getTime()
    ? fullExamEvidence
    : paperEvidence;
}

function analysisFromRow(
  analysis: typeof paperAnalyses.$inferSelect,
  paperContext: SpecializationPaperContext,
): OwnedAnalysis {
  const result = safeObject(analysis.resultJson);
  const summary = safeObject(result.summary);
  const findings = Array.isArray(result.findings)
    ? result.findings.flatMap((value) => {
        const finding = safeObject(value);
        if (typeof finding.key !== "string" || typeof finding.title !== "string" ||
            typeof finding.type !== "string" || typeof finding.explanation !== "string" ||
            typeof finding.recommendedAction !== "string") return [];
        return [{
          key: finding.key,
          priority: typeof finding.priority === "string" ? finding.priority : "unknown",
          type: finding.type,
          title: finding.title.trim().slice(0, 80),
          explanation: finding.explanation,
          recommendedAction: finding.recommendedAction,
        }];
      })
    : [];
  return {
    id: analysis.id,
    paperId: analysis.paperId,
    score: finiteNumber(summary.totalAwardedScore) ?? 0,
    maxScore: finiteNumber(summary.totalMaxScore),
    findings,
    suggestions: [...new Set(findings.map((finding) => finding.title))].slice(0, 5),
    createdAt: analysis.completedAt ?? analysis.createdAt,
    paperContext,
  };
}

async function loadThresholdPolicy(sessionId: string) {
  const rows = await getDb().select({ id: learningRounds.id, summaryJson: learningRounds.summaryJson })
    .from(learningRounds).where(eq(learningRounds.sessionId, sessionId))
    .orderBy(asc(learningRounds.roundNumber));
  return deriveAdaptiveThresholdPolicy(rows.map((round) => {
    const summary = safeObject(round.summaryJson);
    return {
      roundId: round.id,
      score: finiteNumber(summary.score) ?? finiteNumber(summary.entryScore),
      correctRate: finiteNumber(summary.correctRate),
    };
  }));
}

function readFrozenThresholdPolicy(value: unknown): AdaptiveThresholdPolicy {
  const record = safeObject(value);
  const entryScoreX100 = finiteNumber(record.entryScoreX100);
  const exitAccuracyBps = finiteNumber(record.exitAccuracyBps);
  if (entryScoreX100 === null || exitAccuracyBps === null ||
      !Number.isSafeInteger(entryScoreX100) || !Number.isSafeInteger(exitAccuracyBps) ||
      entryScoreX100 < 10_500 || entryScoreX100 > 12_000 ||
      exitAccuracyBps < 7_500 || exitAccuracyBps > 8_800 ||
      record.comparator !== "strictly_greater_than" || record.formalMastery !== false) {
    throw new RequestBodyError("专项训练的个性化阈值快照无效。", 409);
  }
  return record as unknown as AdaptiveThresholdPolicy;
}

function eligibilityReason(
  analysis: OwnedAnalysis | null,
  latest: boolean,
  evidence: EntryScoreEvidence | null,
  policy: AdaptiveThresholdPolicy,
) {
  if (!analysis) return "当前没有可评分的试卷分析。";
  if (analysis.maxScore !== 150) return "当前分析不是总分 150 分的完整试卷。";
  if (!latest) return "只能依据最近一次可评分的 150 分完整试卷分流。";
  if (!evidence || !passesAdaptiveEntry(evidence.scoreX100, policy)) {
    return `当前分数未严格高于个人门槛 ${policy.entryScoreX100 / 100} 分。`;
  }
  return "当前分数严格高于个人门槛，可选择下一轮路径。";
}

function entryEvidenceDto(evidence: EntryScoreEvidence) {
  return {
    sourceType: evidence.sourceType,
    sourceId: evidence.sourceId,
    paperId: evidence.paperId,
    analysisId: evidence.analysisId,
    scoreX100: evidence.scoreX100,
    score: evidence.scoreX100 / 100,
    maxScoreX100: evidence.maxScoreX100,
    maxScore: evidence.maxScoreX100 / 100,
    occurredAt: evidence.occurredAt.toISOString(),
    formalMastery: false as const,
  };
}

function readAssessmentAnswers(value: unknown, expectedItemIds: string[]) {
  if (!Array.isArray(value) || value.length !== expectedItemIds.length) {
    throw new RequestBodyError("必须一次提交专项检测的全部答案。", 400);
  }
  const expected = new Set(expectedItemIds);
  const seen = new Set<string>();
  return value.map((item) => {
    const record = safeObject(item);
    const itemId = typeof record.itemId === "string" ? record.itemId : "";
    if (!expected.has(itemId) || seen.has(itemId)) {
      throw new RequestBodyError("专项检测题号无效、遗漏或重复。", 400);
    }
    seen.add(itemId);
    return { itemId, answer: readAssessmentAnswer(record.answer) } satisfies MockSubmittedAnswer;
  });
}

function readAssessmentAnswer(value: unknown): RemediationAnswerValue {
  if (typeof value === "string") {
    const answer = value.trim();
    if (!answer || answer.length > 12_000) throw new RequestBodyError("测验答案不能为空且不能超过 12000 个字符。", 400);
    return answer;
  }
  if (Array.isArray(value)) {
    if (value.length < 1 || value.length > 4) throw new RequestBodyError("多选答案必须包含 1 至 4 个选项。", 400);
    const answers = value.map((item) => {
      if (typeof item !== "string" || !/^[A-Da-d]$/.test(item.trim())) throw new RequestBodyError("多选答案只能包含 A、B、C、D。", 400);
      return item.trim().toUpperCase();
    });
    if (new Set(answers).size !== answers.length) throw new RequestBodyError("多选答案不能包含重复选项。", 400);
    return answers;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length < 1 || entries.length > 12) throw new RequestBodyError("解答题分问数量无效。", 400);
    let totalLength = 0;
    const parts: Record<string, string> = {};
    for (const [key, raw] of entries) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(key) || typeof raw !== "string") throw new RequestBodyError("解答题分问答案格式无效。", 400);
      const answer = raw.trim();
      totalLength += answer.length;
      if (!answer || answer.length > 4_000 || totalLength > 12_000) throw new RequestBodyError("解答题分问不能为空且总长度不能超过 12000 字符。", 400);
      parts[key] = answer;
    }
    return parts;
  }
  throw new RequestBodyError("测验答案必须是文本、选项数组或分问对象。", 400);
}

function readQuestionType(value: string) {
  if (value === "single_choice" || value === "multiple_choice" || value === "fill_blank" || value === "solution") return value;
  throw new RequestBodyError("服务端题目快照的题型无效。", 409);
}

function validJsonArrayString(value: string | null) {
  if (!value) return null;
  const parsed = parseJsonArray(value);
  return parsed ? JSON.stringify(parsed) : null;
}

function validJsonObjectString(value: string | null) {
  return JSON.stringify(safeObject(value));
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

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function safeObject(value: unknown) {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function normalizeTopic(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s·，。、“”‘’：:；;（）()\[\]【】_-]+/g, "");
}

function groupBy<T, K>(rows: T[], key: (row: T) => K) {
  const result = new Map<K, T[]>();
  for (const row of rows) {
    const value = key(row);
    result.set(value, [...(result.get(value) ?? []), row]);
  }
  return result;
}

function readOptionalId(value: string | null) {
  if (!value) return null;
  if (!/^[A-Za-z0-9:-]{8,160}$/.test(value)) throw new RequestBodyError("资源标识无效。", 400);
  return value;
}

function readRequiredId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9:-]{8,160}$/.test(value)) throw new RequestBodyError(`${label}标识无效。`, 400);
  return value;
}
