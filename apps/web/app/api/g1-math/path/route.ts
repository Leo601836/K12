import { and, asc, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  g1MathAgentRuns,
  g1MathAssessmentSnapshots,
  g1MathAssessmentSubmissions,
  g1MathContentGaps,
  g1MathInventorySnapshots,
  g1MathNodeProgress,
  g1MathPathCycles,
  g1MathPrograms,
  learningRoundEvents,
  learningRounds,
  profiles,
} from "../../../../db/schema";
import {
  allNodesBridgeReady,
  buildG1Assessment,
  buildG1Guidance,
  deriveG1AccuracyThresholdPolicy,
  digestJson,
  G1_MATH_PATH_AGENT_VERSION,
  G1_NODE_COUNT,
  G1_ROUTE_DIGEST,
  G1_ROUTE_ID,
  g1RoutePublicDto,
  gradeG1Assessment,
  initialProgressStatus,
  planG1Cycle,
  readCompleteInventory,
  validateCandidateRoute,
  type G1AssessmentItemSnapshot,
  type G1PathMode,
  type G1ProgressLike,
  type G1ProgressStatus,
  type G1SelfReportedState,
} from "../../../../lib/g1-math-path-agent";
import {
  GAOKAO_REGIONS,
  resolveExamContext,
  type GaokaoRegionName,
} from "../../../../lib/exam-context";
import {
  gradingContextForAi,
  loadProductGradingContext,
} from "../../../../lib/grading-context";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { getOrCreateDemoSession } from "../../../../lib/session";

const candidateNotices = [
  "当前高一路线、讲解、例题与练习均为待教师审核的候选预览，不是正式课程。",
  "已学/未学属于学生自报；练习通过也只形成候选进度，不形成正式掌握结论。",
  "地区仅用于保留上下文；缺少已核验的本地资料时，系统使用全国通用候选练习标准。",
] as const;

class RouteSnapshotMismatchError extends RequestBodyError {
  readonly code = "route_snapshot_mismatch";

  constructor() {
    super("高一数学候选路线版本已更新，旧盘点与旧轮次已保留为只读证据；请按新路线重新开始盘点。", 409);
  }
}

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const url = new URL(request.url);
    const region = readRegion(url.searchParams.get("region") ?? "全国通用");
    const examYear = readExamYear(url.searchParams.get("examYear") ?? "2026");
    const result = await loadG1State(sessionContext.session.id, region, examYear);
    return jsonResponse(result, { cookie: sessionContext.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({
      error: failure.message,
      ...(error instanceof RouteSnapshotMismatchError ? { code: error.code } : {}),
    }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }
  try {
    const payload = await readJsonObject(request, 96_000);
    const sessionContext = await getOrCreateDemoSession(request);
    const sessionId = sessionContext.session.id;
    let result;
    switch (payload.action) {
      case "save_inventory":
        result = await saveInventory(sessionId, payload);
        break;
      case "choose_path":
        result = await choosePath(sessionId, payload);
        break;
      case "submit_assessment":
        result = await submitAssessment(sessionId, payload);
        break;
      case "continue_to_g3":
        result = await continueToG3(sessionId, payload);
        break;
      default:
        throw new RequestBodyError("未知的高一数学路径操作。", 400);
    }
    return jsonResponse(result, { status: 201, cookie: sessionContext.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({
      error: failure.message,
      ...(error instanceof RouteSnapshotMismatchError ? { code: error.code } : {}),
    }, { status: failure.status });
  }
}

async function saveInventory(sessionId: string, payload: Record<string, unknown>) {
  const region = readRegion(payload.region);
  const examYear = readExamYear(payload.examYear);
  const states = readInventory(payload.states);
  const routeCheck = validateCandidateRoute();
  const db = getDb();
  const now = new Date();
  const [studentProfile, existingProgram, thresholdPolicy] = await Promise.all([
    db.query.profiles.findFirst({ where: eq(profiles.sessionId, sessionId) }),
    db.query.g1MathPrograms.findFirst({
      where: and(
        eq(g1MathPrograms.sessionId, sessionId),
        eq(g1MathPrograms.routeId, G1_ROUTE_ID),
        eq(g1MathPrograms.region, region),
        eq(g1MathPrograms.examYear, examYear),
      ),
    }),
    loadThresholdPolicy(sessionId),
  ]);
  if (!studentProfile) throw new RequestBodyError("学习档案不存在。", 404);
  if (existingProgram) assertCurrentRouteDigest(existingProgram);
  const programId = existingProgram?.id ?? crypto.randomUUID();
  const [latestInventory, currentProgress] = await Promise.all([
    existingProgram
      ? db.query.g1MathInventorySnapshots.findFirst({
          where: and(
            eq(g1MathInventorySnapshots.programId, programId),
            eq(g1MathInventorySnapshots.sessionId, sessionId),
          ),
          orderBy: [desc(g1MathInventorySnapshots.snapshotVersion)],
        })
      : Promise.resolve(null),
    existingProgram
      ? db.query.g1MathNodeProgress.findMany({
          where: and(eq(g1MathNodeProgress.programId, programId), eq(g1MathNodeProgress.sessionId, sessionId)),
        })
      : Promise.resolve([]),
  ]);
  const currentByNode = new Map(currentProgress.map((row) => [row.nodeId, row]));
  const route = g1RoutePublicDto();
  const snapshotVersion = (latestInventory?.snapshotVersion ?? 0) + 1;
  const learnedCount = states.filter((item) => item.state === "learned").length;
  const statesDigest = await digestJson({ routeId: G1_ROUTE_ID, routeDigest: G1_ROUTE_DIGEST, states });
  const agentRunId = crypto.randomUUID();
  const status = routeCheck.ready ? "path_choice_ready" : "pending_content";
  const statements = [
    ...(existingProgram
      ? [db.update(g1MathPrograms).set({
          status,
          exitThresholdBps: thresholdPolicy.exitAccuracyBps,
          thresholdPolicyJson: JSON.stringify(thresholdPolicy),
          thresholdAgentVersion: thresholdPolicy.agentVersion,
          thresholdEvidenceRoundCount: thresholdPolicy.evidenceRoundCount,
          version: existingProgram.version + 1,
          updatedAt: now,
        }).where(and(eq(g1MathPrograms.id, programId), eq(g1MathPrograms.sessionId, sessionId)))]
      : [db.insert(g1MathPrograms).values({
          id: programId,
          sessionId,
          profileId: studentProfile.id,
          routeId: G1_ROUTE_ID,
          routeDigest: G1_ROUTE_DIGEST,
          region,
          examYear,
          status,
          exitThresholdBps: thresholdPolicy.exitAccuracyBps,
          thresholdPolicyJson: JSON.stringify(thresholdPolicy),
          thresholdAgentVersion: thresholdPolicy.agentVersion,
          thresholdEvidenceRoundCount: thresholdPolicy.evidenceRoundCount,
          contentStatus: "candidate_preview",
          reviewStatus: "pending_review",
          humanReviewRequired: true,
          productEligible: false,
          formalMastery: false,
          createdAt: now,
          updatedAt: now,
        })]),
    db.insert(g1MathInventorySnapshots).values({
      id: crypto.randomUUID(),
      programId,
      sessionId,
      snapshotVersion,
      statesJson: JSON.stringify(states),
      learnedCount,
      notLearnedCount: G1_NODE_COUNT - learnedCount,
      inputDigest: statesDigest,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      createdAt: now,
    }),
    ...states.map((state) => {
      const unit = route.units.find((candidate) => candidate.id === state.nodeId)!;
      const current = currentByNode.get(state.nodeId);
      const progressStatus = preservedProgressStatus(state.state, current?.selfReportedState, current?.progressStatus);
      return db.insert(g1MathNodeProgress).values({
        id: current?.id ?? crypto.randomUUID(),
        programId,
        sessionId,
        nodeId: unit.id,
        nodeOrder: unit.order,
        nodeTitle: unit.title,
        selfReportedState: state.state,
        progressStatus,
        lastCycleId: current?.lastCycleId ?? null,
        lastAccuracyBps: current?.lastAccuracyBps ?? null,
        contentStatus: "candidate_preview",
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: [g1MathNodeProgress.programId, g1MathNodeProgress.nodeId],
        set: {
          selfReportedState: state.state,
          progressStatus,
          lastCycleId: state.state === "not_learned" ? null : current?.lastCycleId ?? null,
          lastAccuracyBps: state.state === "not_learned" ? null : current?.lastAccuracyBps ?? null,
          updatedAt: now,
        },
      });
    }),
    db.insert(g1MathAgentRuns).values({
      id: agentRunId,
      programId,
      sessionId,
      runType: "inventory_analysis",
      agentVersion: G1_MATH_PATH_AGENT_VERSION,
      status: routeCheck.ready ? "succeeded" : "pending_content",
      inputDigest: statesDigest,
      inputJson: JSON.stringify({ region, examYear, states, routeDigest: G1_ROUTE_DIGEST }),
      resultJson: JSON.stringify({ learnedCount, notLearnedCount: G1_NODE_COUNT - learnedCount, gaps: routeCheck.gaps, formalMastery: false }),
      contentStatus: "candidate_preview",
      reviewStatus: "pending_review",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      completedAt: now,
      createdAt: now,
    }),
    ...routeCheck.gaps.map((gap) => db.insert(g1MathContentGaps).values({
      id: crypto.randomUUID(),
      programId,
      agentRunId,
      sessionId,
      nodeId: gap.nodeId,
      gapType: gap.gapType,
      status: "open",
      detailJson: JSON.stringify(gap.detail),
      reviewStatus: "pending_review",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      createdAt: now,
    })),
    db.update(profiles).set({ grade: "高一", track: "gaokao", subject: "math", region, updatedAt: now })
      .where(and(eq(profiles.id, studentProfile.id), eq(profiles.sessionId, sessionId))),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId,
      action: "g1_math.inventory.save",
      resourceType: "g1_math_program",
      resourceId: programId,
      outcome: routeCheck.ready ? "succeeded" : "pending_content",
      metadataJson: JSON.stringify({ snapshotVersion, learnedCount, notLearnedCount: G1_NODE_COUNT - learnedCount, formalMastery: false, productEligible: false }),
      createdAt: now,
    }),
  ];
  await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
  return loadG1State(sessionId, region, examYear);
}

async function choosePath(sessionId: string, payload: Record<string, unknown>) {
  const programId = readId(payload.programId, "学习计划");
  const mode = readMode(payload.mode);
  const db = getDb();
  const program = await loadOwnedProgram(sessionId, programId);
  const progress = await db.query.g1MathNodeProgress.findMany({
    where: and(eq(g1MathNodeProgress.programId, programId), eq(g1MathNodeProgress.sessionId, sessionId)),
    orderBy: [asc(g1MathNodeProgress.nodeOrder)],
  });
  if (progress.length !== G1_NODE_COUNT) throw new RequestBodyError("请先完成全部 14 个知识点盘点。", 409);
  const routeCheck = validateCandidateRoute();
  const plan = planG1Cycle(mode, progress as G1ProgressLike[]);
  if (!routeCheck.ready) {
    return createCycle(sessionId, program, mode, progress, routeCheck.gaps);
  }
  if (!plan.ready) {
    const reason = String(plan.gap.detail.reason ?? "");
    if (reason === "no_new_node_remaining" && allNodesBridgeReady(progress as G1ProgressLike[])) {
      throw new RequestBodyError("14 个候选节点均已完成练习，可选择进入高三衔接候选。", 409);
    }
    if (reason === "no_new_node_remaining") throw new RequestBodyError("当前没有待学习的新节点，请先检验已学内容。", 409);
    if (reason === "no_self_reported_learned_node") throw new RequestBodyError("还没有自报已学节点，请先选择继续新知识。", 409);
    return createCycle(sessionId, program, mode, progress, [plan.gap]);
  }
  return createCycle(sessionId, program, mode, progress, [], plan.targetNodes.map((node) => node.id));
}

async function createCycle(
  sessionId: string,
  program: typeof g1MathPrograms.$inferSelect,
  mode: G1PathMode,
  progress: Array<typeof g1MathNodeProgress.$inferSelect>,
  gaps: ReturnType<typeof validateCandidateRoute>["gaps"],
  requestedTargetIds: string[] = [],
) {
  const db = getDb();
  const now = new Date();
  const [latestCycle, latestRound, thresholdPolicy, gradingContext] = await Promise.all([
    db.query.g1MathPathCycles.findFirst({
      where: and(eq(g1MathPathCycles.programId, program.id), eq(g1MathPathCycles.sessionId, sessionId)),
      orderBy: [desc(g1MathPathCycles.cycleNumber)],
    }),
    db.query.learningRounds.findFirst({
      where: eq(learningRounds.sessionId, sessionId),
      orderBy: [desc(learningRounds.roundNumber)],
    }),
    loadThresholdPolicy(sessionId),
    loadProductGradingContext({
      region: program.region as GaokaoRegionName,
      subject: "math",
      examYear: program.examYear,
      gradeStage: "g1",
    }),
  ]);
  const cycleId = crypto.randomUUID();
  const roundId = crypto.randomUUID();
  const routeSnapshot = g1RoutePublicDto();
  const targetIds = requestedTargetIds.length
    ? requestedTargetIds
    : gaps.flatMap((gap) => gap.nodeId ? [gap.nodeId] : []).slice(0, 1).concat(
        gaps.some((gap) => gap.nodeId === null) ? [routeSnapshot.units[0].id] : [],
      );
  const uniqueTargetIds = [...new Set(targetIds)];
  const teachingSnapshot = {
    version: "g1-teaching-snapshot-v1",
    routeId: G1_ROUTE_ID,
    routeDigest: G1_ROUTE_DIGEST,
    targetNodeIds: uniqueTargetIds,
    units: uniqueTargetIds.flatMap((nodeId) => {
      const unit = routeSnapshot.units.find((candidate) => candidate.id === nodeId);
      if (!unit) return [];
      return [{
        nodeId: unit.id,
        nodeTitle: unit.title,
        learningObjectives: unit.learningObjectives,
        methodSteps: unit.methodSteps,
        originalExample: {
          prompt: unit.originalExample.prompt,
          solutionSteps: unit.originalExample.solutionSteps,
          candidateAnswer: unit.originalExample.answer,
          academicReviewStatus: "pending_academic_review",
          productEligible: false,
          formalMastery: false,
        },
        contentStatus: "candidate_preview",
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
      }];
    }),
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
  };
  const assessment = gaps.length ? { ready: false as const, gaps } : buildG1Assessment(cycleId, mode, uniqueTargetIds);
  const effectiveGaps = assessment.ready ? [] : assessment.gaps;
  const pendingContent = effectiveGaps.length > 0;
  const cycleNumber = (latestCycle?.cycleNumber ?? 0) + 1;
  const roundNumber = (latestRound?.roundNumber ?? 0) + 1;
  const assessmentKind = mode === "continue_new" ? "layered_practice" : "diagnostic_check";
  const pathRunId = crypto.randomUUID();
  const generationRunId = crypto.randomUUID();
  const input = { mode, targetNodeIds: uniqueTargetIds, routeDigest: G1_ROUTE_DIGEST, thresholdPolicy };
  const inputDigest = await digestJson(input);
  const snapshotDigest = assessment.ready ? await digestJson({ input, items: assessment.items }) : null;
  const title = mode === "continue_new"
    ? `高一新知识候选学习 · 第 ${cycleNumber} 轮`
    : `高一旧知识候选检验 · 第 ${cycleNumber} 轮`;
  const statements = [
    db.insert(learningRounds).values({
      id: roundId,
      sessionId,
      profileId: program.profileId,
      roundNumber,
      roundKind: mode === "continue_new" ? "g1_new_learning" : "g1_mastery_check",
      grade: "高一",
      track: "gaokao",
      subject: "math",
      region: program.region,
      paperRegime: gradingContext.paperRegime ?? "g1_candidate_route",
      gradingContextStatus: gradingContext.status,
      title,
      status: pendingContent ? "follow_up_ready" : "assessment_ready",
      summaryJson: JSON.stringify({
        source: "g1_math_candidate_path",
        programId: program.id,
        cycleId,
        mode,
        gradingContext: gradingContextForAi(gradingContext),
        contentStatus: "candidate_preview",
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
      }),
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(g1MathPathCycles).values({
      id: cycleId,
      programId: program.id,
      sessionId,
      learningRoundId: roundId,
      cycleNumber,
      mode,
      assessmentKind,
      targetNodesJson: JSON.stringify(uniqueTargetIds),
      status: pendingContent ? "pending_content" : "assessment_ready",
      exitThresholdBps: thresholdPolicy.exitAccuracyBps,
      thresholdPolicyJson: JSON.stringify(thresholdPolicy),
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      createdAt: now,
      updatedAt: now,
    }),
    db.update(g1MathPrograms).set({
      currentMode: mode,
      status: pendingContent ? "pending_content" : "assessment_ready",
      exitThresholdBps: thresholdPolicy.exitAccuracyBps,
      thresholdPolicyJson: JSON.stringify(thresholdPolicy),
      thresholdAgentVersion: thresholdPolicy.agentVersion,
      thresholdEvidenceRoundCount: thresholdPolicy.evidenceRoundCount,
      version: program.version + 1,
      updatedAt: now,
    }).where(and(eq(g1MathPrograms.id, program.id), eq(g1MathPrograms.sessionId, sessionId))),
    db.insert(learningRoundEvents).values({
      id: crypto.randomUUID(), roundId, sessionId, eventOrder: 1, eventType: "round.started", resourceType: "g1_math_cycle", resourceId: cycleId,
      payloadJson: JSON.stringify({
        programId: program.id,
        mode,
        targetNodeIds: uniqueTargetIds,
        paperRegime: gradingContext.paperRegime,
        gradingContextStatus: gradingContext.status,
        regionalStyleAvailable: gradingContext.regionalStyleAvailable,
        candidatePreview: true,
        formalScoring: false,
        formalMastery: false,
      }), occurredAt: now, createdAt: now,
    }),
    db.insert(learningRoundEvents).values({
      id: crypto.randomUUID(), roundId, sessionId, eventOrder: 2, eventType: pendingContent ? "content.pending" : "assessment.generated", resourceType: pendingContent ? "g1_math_content_gap" : "g1_math_assessment", resourceId: pendingContent ? generationRunId : cycleId,
      payloadJson: JSON.stringify({ itemCount: assessment.ready ? assessment.items.length : 0, exitThresholdBps: thresholdPolicy.exitAccuracyBps, humanReviewRequired: true, productEligible: false, formalMastery: false }), occurredAt: now, createdAt: now,
    }),
    db.insert(g1MathAgentRuns).values({
      id: pathRunId, programId: program.id, cycleId, sessionId, runType: "path_selection", agentVersion: G1_MATH_PATH_AGENT_VERSION, status: "succeeded", inputDigest,
      inputJson: JSON.stringify(input), resultJson: JSON.stringify({ assessmentKind, targetNodeIds: uniqueTargetIds, teachingSnapshot, formalMastery: false }), contentStatus: "candidate_preview", reviewStatus: "pending_review", humanReviewRequired: true, productEligible: false, formalMastery: false, completedAt: now, createdAt: now,
    }),
    db.insert(g1MathAgentRuns).values({
      id: generationRunId, programId: program.id, cycleId, sessionId, runType: "assessment_generation", agentVersion: G1_MATH_PATH_AGENT_VERSION, status: pendingContent ? "pending_content" : "succeeded", inputDigest,
      inputJson: JSON.stringify(input), resultJson: JSON.stringify({ itemCount: assessment.ready ? assessment.items.length : 0, gaps: effectiveGaps, snapshotDigest, formalMastery: false }), contentStatus: "candidate_preview", reviewStatus: "pending_review", humanReviewRequired: true, productEligible: false, formalMastery: false, completedAt: now, createdAt: now,
    }),
    ...(assessment.ready && snapshotDigest
      ? [db.insert(g1MathAssessmentSnapshots).values({
          id: crypto.randomUUID(), programId: program.id, cycleId, sessionId, routeDigest: G1_ROUTE_DIGEST, assessmentKind, itemsJson: JSON.stringify(assessment.items), itemCount: assessment.items.length, exitThresholdBps: thresholdPolicy.exitAccuracyBps, snapshotDigest,
          gradingMode: "server_snapshot_exact_v1", contentStatus: "candidate_preview", humanReviewRequired: true, productEligible: false, formalMastery: false, createdAt: now,
        })]
      : []),
    ...effectiveGaps.map((gap) => db.insert(g1MathContentGaps).values({
      id: crypto.randomUUID(), programId: program.id, cycleId, agentRunId: generationRunId, sessionId, nodeId: gap.nodeId, gapType: gap.gapType, status: "open", detailJson: JSON.stringify(gap.detail), reviewStatus: "pending_review", humanReviewRequired: true, productEligible: false, formalMastery: false, createdAt: now,
    })),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(), sessionId, action: "g1_math.path.choose", resourceType: "g1_math_cycle", resourceId: cycleId, outcome: pendingContent ? "pending_content" : "succeeded",
      metadataJson: JSON.stringify({ programId: program.id, mode, targetNodeIds: uniqueTargetIds, itemCount: assessment.ready ? assessment.items.length : 0, formalMastery: false, productEligible: false }), createdAt: now,
    }),
  ];
  await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
  return loadG1State(sessionId, program.region as GaokaoRegionName, program.examYear);
}

async function submitAssessment(sessionId: string, payload: Record<string, unknown>) {
  rejectClientGradingClaims(payload);
  const programId = readId(payload.programId, "学习计划");
  const cycleId = readId(payload.cycleId, "学习轮次");
  const db = getDb();
  const program = await loadOwnedProgram(sessionId, programId);
  const cycle = await db.query.g1MathPathCycles.findFirst({
    where: and(
      eq(g1MathPathCycles.id, cycleId),
      eq(g1MathPathCycles.programId, programId),
      eq(g1MathPathCycles.sessionId, sessionId),
    ),
  });
  if (!cycle) throw new RequestBodyError("学习轮次不存在。", 404);
  if (cycle.status !== "assessment_ready") throw new RequestBodyError("本轮当前不可提交或已经提交。", 409);
  const [assessment, existingSubmission, progress] = await Promise.all([
    db.query.g1MathAssessmentSnapshots.findFirst({
      where: and(eq(g1MathAssessmentSnapshots.cycleId, cycleId), eq(g1MathAssessmentSnapshots.programId, programId), eq(g1MathAssessmentSnapshots.sessionId, sessionId)),
    }),
    db.query.g1MathAssessmentSubmissions.findFirst({
      where: and(eq(g1MathAssessmentSubmissions.cycleId, cycleId), eq(g1MathAssessmentSubmissions.sessionId, sessionId)),
    }),
    db.query.g1MathNodeProgress.findMany({
      where: and(eq(g1MathNodeProgress.programId, programId), eq(g1MathNodeProgress.sessionId, sessionId)),
      orderBy: [asc(g1MathNodeProgress.nodeOrder)],
    }),
  ]);
  if (!assessment) throw new RequestBodyError("服务端题目快照不存在，已停止判分。", 409);
  if (existingSubmission) throw new RequestBodyError("本轮已经提交，不能覆盖历史结果。", 409);
  const items = readAssessmentSnapshot(assessment.itemsJson);
  const policy = readThresholdPolicy(cycle.thresholdPolicyJson);
  let graded;
  try {
    graded = gradeG1Assessment(items, payload.answers, policy);
  } catch (error) {
    throw new RequestBodyError(error instanceof Error ? error.message : "答案格式无效。", 400);
  }
  const now = new Date();
  const submissionId = crypto.randomUUID();
  const agentRunId = crypto.randomUUID();
  const targetNodeIds = readStringArray(cycle.targetNodesJson);
  const resultsByNode = new Map<string, typeof graded.results>();
  for (const result of graded.results) resultsByNode.set(result.nodeId, [...(resultsByNode.get(result.nodeId) ?? []), result]);
  const projected = progress.map((row) => {
    if (!targetNodeIds.includes(row.nodeId)) return row as typeof row & { nextStatus?: G1ProgressStatus };
    const nodeResults = resultsByNode.get(row.nodeId) ?? [];
    const correct = nodeResults.length > 0 && nodeResults.every((result) => result.correct);
    const nextStatus: G1ProgressStatus = correct
      ? cycle.mode === "continue_new" ? "candidate_practiced" : "candidate_checked"
      : "needs_explanation";
    return { ...row, progressStatus: nextStatus, nextStatus };
  });
  const bridgeReady = allNodesBridgeReady(projected as G1ProgressLike[]);
  const cycleStatus = bridgeReady ? "bridge_ready_candidate" : graded.passed ? "submitted_passed" : "needs_explanation";
  const guidance = buildG1Guidance(graded.results);
  const statements = [
    db.insert(g1MathAssessmentSubmissions).values({
      id: submissionId, assessmentId: assessment.id, programId, cycleId, sessionId,
      answersJson: JSON.stringify(graded.answers), resultsJson: JSON.stringify(graded.results), correctCount: graded.correctCount, totalCount: graded.totalCount,
      accuracyBps: graded.accuracyBps, thresholdBps: graded.thresholdBps, passed: graded.passed, gradingMode: graded.gradingMode,
      contentStatus: "candidate_preview", humanReviewRequired: true, productEligible: false, formalMastery: false, createdAt: now,
    }),
    ...projected.flatMap((row) => row.nextStatus
      ? [db.update(g1MathNodeProgress).set({
          progressStatus: row.nextStatus,
          lastCycleId: cycleId,
          lastAccuracyBps: Math.round((resultsByNode.get(row.nodeId)?.filter((result) => result.correct).length ?? 0) * 10_000 / (resultsByNode.get(row.nodeId)?.length ?? 1)),
          updatedAt: now,
        }).where(and(eq(g1MathNodeProgress.id, row.id), eq(g1MathNodeProgress.programId, programId), eq(g1MathNodeProgress.sessionId, sessionId)))]
      : []),
    db.update(g1MathPathCycles).set({ status: cycleStatus, completedAt: now, updatedAt: now })
      .where(and(eq(g1MathPathCycles.id, cycleId), eq(g1MathPathCycles.programId, programId), eq(g1MathPathCycles.sessionId, sessionId))),
    db.update(g1MathPrograms).set({
      status: bridgeReady ? "bridge_ready_candidate" : "path_choice_ready",
      version: program.version + 1,
      updatedAt: now,
    }).where(and(eq(g1MathPrograms.id, programId), eq(g1MathPrograms.sessionId, sessionId))),
    db.update(learningRounds).set({
      status: graded.passed ? "completed" : "follow_up_ready",
      completedAt: now,
      summaryJson: JSON.stringify({ source: "g1_math_assessment_submission", programId, cycleId, mode: cycle.mode, correctRate: graded.accuracyBps / 100, correctCount: graded.correctCount, totalCount: graded.totalCount, passed: graded.passed, candidateBridgeReady: bridgeReady, humanReviewRequired: true, productEligible: false, formalMastery: false }),
      updatedAt: now,
    }).where(and(eq(learningRounds.id, cycle.learningRoundId), eq(learningRounds.sessionId, sessionId))),
    db.insert(learningRoundEvents).values({
      id: crypto.randomUUID(), roundId: cycle.learningRoundId, sessionId, eventOrder: 3, eventType: "assessment.submitted", resourceType: "g1_math_assessment_submission", resourceId: submissionId,
      payloadJson: JSON.stringify({ correctCount: graded.correctCount, totalCount: graded.totalCount, accuracyBps: graded.accuracyBps, thresholdBps: graded.thresholdBps, passed: graded.passed, candidateBridgeReady: bridgeReady, formalMastery: false }), occurredAt: now, createdAt: now,
    }),
    db.insert(g1MathAgentRuns).values({
      id: agentRunId, programId, cycleId, sessionId, runType: "assessment_grading", agentVersion: G1_MATH_PATH_AGENT_VERSION, status: "succeeded",
      inputDigest: await digestJson({ assessmentId: assessment.id, snapshotDigest: assessment.snapshotDigest, answers: graded.answers }),
      inputJson: JSON.stringify({ assessmentId: assessment.id, snapshotDigest: assessment.snapshotDigest, answerCount: graded.answers.length }),
      resultJson: JSON.stringify({ correctCount: graded.correctCount, totalCount: graded.totalCount, accuracyBps: graded.accuracyBps, thresholdBps: graded.thresholdBps, passed: graded.passed, guidance, candidateBridgeReady: bridgeReady, formalMastery: false }),
      contentStatus: "candidate_preview", reviewStatus: "pending_review", humanReviewRequired: true, productEligible: false, formalMastery: false, completedAt: now, createdAt: now,
    }),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(), sessionId, action: "g1_math.assessment.submit", resourceType: "g1_math_assessment_submission", resourceId: submissionId, outcome: "succeeded",
      metadataJson: JSON.stringify({ programId, cycleId, correctCount: graded.correctCount, totalCount: graded.totalCount, accuracyBps: graded.accuracyBps, thresholdBps: graded.thresholdBps, passed: graded.passed, gradingMode: graded.gradingMode, formalMastery: false, productEligible: false }), createdAt: now,
    }),
  ];
  await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
  return loadG1State(sessionId, program.region as GaokaoRegionName, program.examYear);
}

async function continueToG3(sessionId: string, payload: Record<string, unknown>) {
  const programId = readId(payload.programId, "学习计划");
  const db = getDb();
  const program = await loadOwnedProgram(sessionId, programId);
  if (program.status === "g3_bridge_candidate") return loadG1State(sessionId, program.region as GaokaoRegionName, program.examYear);
  const [progress, latestCycle] = await Promise.all([
    db.query.g1MathNodeProgress.findMany({
      where: and(eq(g1MathNodeProgress.programId, programId), eq(g1MathNodeProgress.sessionId, sessionId)),
      orderBy: [asc(g1MathNodeProgress.nodeOrder)],
    }),
    db.query.g1MathPathCycles.findFirst({
      where: and(eq(g1MathPathCycles.programId, programId), eq(g1MathPathCycles.sessionId, sessionId)),
      orderBy: [desc(g1MathPathCycles.cycleNumber)],
    }),
  ]);
  if (!allNodesBridgeReady(progress as G1ProgressLike[])) {
    throw new RequestBodyError("14 个节点尚未全部形成候选练习证据，不能进入高三衔接。", 409);
  }
  const now = new Date();
  const input = { programId, routeId: G1_ROUTE_ID, routeDigest: G1_ROUTE_DIGEST, candidateReadyNodeIds: progress.map((row) => row.nodeId) };
  const statements = [
    db.update(g1MathPrograms).set({ status: "g3_bridge_candidate", version: program.version + 1, updatedAt: now })
      .where(and(eq(g1MathPrograms.id, programId), eq(g1MathPrograms.sessionId, sessionId))),
    db.insert(g1MathAgentRuns).values({
      id: crypto.randomUUID(), programId, cycleId: latestCycle?.id ?? null, sessionId, runType: "g3_bridge", agentVersion: G1_MATH_PATH_AGENT_VERSION, status: "succeeded",
      inputDigest: await digestJson(input), inputJson: JSON.stringify(input), resultJson: JSON.stringify({ bridgeStatus: "g3_bridge_candidate", formalAdmission: false, humanReviewRequired: true, productEligible: false, formalMastery: false }),
      contentStatus: "candidate_preview", reviewStatus: "pending_review", humanReviewRequired: true, productEligible: false, formalMastery: false, completedAt: now, createdAt: now,
    }),
    ...(latestCycle ? [db.insert(learningRoundEvents).values({
      id: crypto.randomUUID(), roundId: latestCycle.learningRoundId, sessionId, eventOrder: 4, eventType: "g3.bridge.candidate", resourceType: "g1_math_program", resourceId: programId,
      payloadJson: JSON.stringify({ bridgeStatus: "g3_bridge_candidate", formalAdmission: false, humanReviewRequired: true, productEligible: false, formalMastery: false }), occurredAt: now, createdAt: now,
    })] : []),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(), sessionId, action: "g1_math.g3_bridge.create", resourceType: "g1_math_program", resourceId: programId, outcome: "succeeded",
      metadataJson: JSON.stringify({ bridgeStatus: "g3_bridge_candidate", candidateReadyNodeCount: progress.length, formalAdmission: false, formalMastery: false, productEligible: false }), createdAt: now,
    }),
  ];
  await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
  return loadG1State(sessionId, program.region as GaokaoRegionName, program.examYear);
}

async function loadG1State(sessionId: string, region: GaokaoRegionName, examYear: number) {
  const db = getDb();
  const program = await db.query.g1MathPrograms.findFirst({
    where: and(eq(g1MathPrograms.sessionId, sessionId), eq(g1MathPrograms.routeId, G1_ROUTE_ID), eq(g1MathPrograms.region, region), eq(g1MathPrograms.examYear, examYear)),
    orderBy: [desc(g1MathPrograms.updatedAt)],
  });
  const context = resolveExamContext({ region, subject: "math", examYear });
  const gradingContext = await loadProductGradingContext({
    region,
    subject: "math",
    examYear,
    gradeStage: "g1",
  });
  if (!program) {
    return {
      route: g1RoutePublicDto(),
      program: null,
      inventory: null,
      currentCycle: null,
      context,
      gradingContext: gradingContextForAi(gradingContext),
      notices: [...candidateNotices, context.notice, gradingContext.notice],
    };
  }
  assertCurrentRouteDigest(program);
  const [snapshot, progress, cycle, openGaps] = await Promise.all([
    db.query.g1MathInventorySnapshots.findFirst({
      where: and(eq(g1MathInventorySnapshots.programId, program.id), eq(g1MathInventorySnapshots.sessionId, sessionId)),
      orderBy: [desc(g1MathInventorySnapshots.snapshotVersion)],
    }),
    db.query.g1MathNodeProgress.findMany({
      where: and(eq(g1MathNodeProgress.programId, program.id), eq(g1MathNodeProgress.sessionId, sessionId)),
      orderBy: [asc(g1MathNodeProgress.nodeOrder)],
    }),
    db.query.g1MathPathCycles.findFirst({
      where: and(eq(g1MathPathCycles.programId, program.id), eq(g1MathPathCycles.sessionId, sessionId)),
      orderBy: [desc(g1MathPathCycles.cycleNumber)],
    }),
    db.query.g1MathContentGaps.findMany({
      where: and(eq(g1MathContentGaps.programId, program.id), eq(g1MathContentGaps.sessionId, sessionId), eq(g1MathContentGaps.status, "open")),
      orderBy: [desc(g1MathContentGaps.createdAt)],
    }),
  ]);
  const currentCycle = cycle ? await cycleDto(sessionId, cycle) : null;
  const thresholdPolicy = safeObject(program.thresholdPolicyJson);
  return {
    route: g1RoutePublicDto(),
    program: {
      id: program.id,
      status: program.status,
      currentMode: program.currentMode,
      region: program.region,
      examYear: program.examYear,
      thresholdPolicy,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
      g3Bridge: program.status === "g3_bridge_candidate" ? { status: "candidate_only", formalAdmission: false } : null,
      updatedAt: program.updatedAt.toISOString(),
    },
    inventory: snapshot ? {
      snapshotId: snapshot.id,
      version: snapshot.snapshotVersion,
      states: progress.map((row) => ({
        nodeId: row.nodeId,
        nodeTitle: row.nodeTitle,
        nodeOrder: row.nodeOrder,
        state: row.selfReportedState,
        progressStatus: row.progressStatus,
        lastAccuracyBps: row.lastAccuracyBps,
        formalMastery: false,
      })),
      learnedCount: snapshot.learnedCount,
      notLearnedCount: snapshot.notLearnedCount,
      candidateReadyCount: progress.filter((row) => row.progressStatus === "candidate_practiced" || row.progressStatus === "candidate_checked").length,
      formalMastery: false,
    } : null,
    currentCycle,
    context,
    gradingContext: gradingContextForAi(gradingContext),
    notices: [...candidateNotices, context.notice, gradingContext.notice, ...(openGaps.length ? [`检测到 ${openGaps.length} 条内容缺口，当前流程已停止在 pending_content，等待补充与人工复核。`] : [])],
  };
}

async function cycleDto(sessionId: string, cycle: typeof g1MathPathCycles.$inferSelect) {
  const db = getDb();
  const [assessment, submission] = await Promise.all([
    db.query.g1MathAssessmentSnapshots.findFirst({
      where: and(eq(g1MathAssessmentSnapshots.cycleId, cycle.id), eq(g1MathAssessmentSnapshots.programId, cycle.programId), eq(g1MathAssessmentSnapshots.sessionId, sessionId)),
    }),
    db.query.g1MathAssessmentSubmissions.findFirst({
      where: and(eq(g1MathAssessmentSubmissions.cycleId, cycle.id), eq(g1MathAssessmentSubmissions.programId, cycle.programId), eq(g1MathAssessmentSubmissions.sessionId, sessionId)),
    }),
  ]);
  const items = assessment ? readAssessmentSnapshot(assessment.itemsJson) : [];
  const results = submission ? readResults(submission.resultsJson) : null;
  return {
    id: cycle.id,
    learningRoundId: cycle.learningRoundId,
    cycleNumber: cycle.cycleNumber,
    mode: cycle.mode,
    status: cycle.status,
    targetNodes: readStringArray(cycle.targetNodesJson),
    thresholdBps: cycle.exitThresholdBps,
    assessment: assessment ? {
      id: assessment.id,
      kind: assessment.assessmentKind,
      itemCount: assessment.itemCount,
      gradingMode: assessment.gradingMode,
      items: items.map((item) => ({
        id: item.id,
        nodeId: item.nodeId,
        nodeTitle: item.nodeTitle,
        level: item.level,
        prompt: item.prompt,
        academicReviewStatus: item.academicReviewStatus,
        productEligible: false as const,
        formalMastery: false as const,
      })),
      submitted: Boolean(submission),
      results,
      guidance: results ? buildG1Guidance(results) : [],
      score: submission ? {
        correctCount: submission.correctCount,
        totalCount: submission.totalCount,
        accuracyBps: submission.accuracyBps,
        thresholdBps: submission.thresholdBps,
        passed: submission.passed,
        formalMastery: false,
      } : null,
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    } : null,
    contentStatus: "candidate_preview",
    humanReviewRequired: true,
    productEligible: false,
    formalMastery: false,
  };
}

async function loadOwnedProgram(sessionId: string, programId: string) {
  const program = await getDb().query.g1MathPrograms.findFirst({
    where: and(eq(g1MathPrograms.id, programId), eq(g1MathPrograms.sessionId, sessionId)),
  });
  if (!program) throw new RequestBodyError("学习计划不存在。", 404);
  assertCurrentRouteDigest(program);
  return program;
}

function assertCurrentRouteDigest(program: Pick<typeof g1MathPrograms.$inferSelect, "routeDigest">) {
  if (program.routeDigest !== G1_ROUTE_DIGEST) throw new RouteSnapshotMismatchError();
}

async function loadThresholdPolicy(sessionId: string) {
  const rows = await getDb().select({ id: learningRounds.id, summaryJson: learningRounds.summaryJson })
    .from(learningRounds).where(eq(learningRounds.sessionId, sessionId)).orderBy(asc(learningRounds.roundNumber));
  return deriveG1AccuracyThresholdPolicy(rows.map((row) => {
    const summary = safeObject(row.summaryJson);
    return { roundId: row.id, score: finiteNumber(summary.score), correctRate: finiteNumber(summary.correctRate) };
  }));
}

function readRegion(value: unknown): GaokaoRegionName {
  const raw = typeof value === "string" ? value.trim() : "";
  const match = GAOKAO_REGIONS.find((item) => item.name === raw || item.code === raw);
  if (!match) throw new RequestBodyError("地区无效，请从全国或 31 个省级地区中选择。", 400);
  return match.name;
}

function readExamYear(value: unknown) {
  const year = typeof value === "number" ? value : typeof value === "string" && /^\d{4}$/.test(value) ? Number(value) : NaN;
  if (year !== 2026) throw new RequestBodyError("当前候选路线仅绑定 2026 上下文。", 400);
  return year;
}

function readInventory(value: unknown) {
  try {
    return readCompleteInventory(value);
  } catch (error) {
    throw new RequestBodyError(error instanceof Error ? error.message.trim() : "知识点盘点无效。", 400);
  }
}

function readMode(value: unknown): G1PathMode {
  if (value !== "continue_new" && value !== "check_old") throw new RequestBodyError("路径只能选择继续新知识或检验旧知识。", 400);
  return value;
}

function readId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9:-]{8,180}$/.test(value)) throw new RequestBodyError(`${label}标识无效。`, 400);
  return value;
}

function preservedProgressStatus(
  nextSelfReport: G1SelfReportedState,
  previousSelfReport: string | undefined,
  previousStatus: string | undefined,
): G1ProgressStatus {
  if (nextSelfReport === "not_learned") return "needs_learning";
  if (previousSelfReport === "learned" && (
    previousStatus === "candidate_practiced" || previousStatus === "candidate_checked" || previousStatus === "needs_explanation"
  )) return previousStatus;
  return initialProgressStatus(nextSelfReport);
}

function rejectClientGradingClaims(payload: Record<string, unknown>) {
  const forbidden = ["accuracy", "accuracyBps", "correctCount", "totalCount", "passed", "score"];
  if (forbidden.some((key) => key in payload)) throw new RequestBodyError("正确率、通过状态和得分只能由服务端题目快照计算。", 400);
  if (Array.isArray(payload.answers) && payload.answers.some((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    return forbidden.some((key) => key in (item as Record<string, unknown>));
  })) throw new RequestBodyError("答案中不能携带客户端判分字段。", 400);
}

function readAssessmentSnapshot(value: string): G1AssessmentItemSnapshot[] {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new RequestBodyError("服务端题目快照损坏，已停止判分。", 409); }
  if (!Array.isArray(parsed) || !parsed.length) throw new RequestBodyError("服务端题目快照为空，已停止判分。", 409);
  const rows: G1AssessmentItemSnapshot[] = [];
  for (const item of parsed) {
    const row = safeObject(item);
    if (
      typeof row.id !== "string" || typeof row.nodeId !== "string" || typeof row.nodeTitle !== "string" ||
      (row.level !== "easy" && row.level !== "medium" && row.level !== "gaokao_candidate") ||
      typeof row.prompt !== "string" || typeof row.expectedAnswer !== "string" ||
      !Array.isArray(row.solutionSteps) || !row.solutionSteps.every((step) => typeof step === "string") ||
      row.productEligible !== false || row.formalMastery !== false
    ) throw new RequestBodyError("服务端题目快照字段无效，已停止判分。", 409);
    rows.push(row as unknown as G1AssessmentItemSnapshot);
  }
  return rows;
}

function readResults(value: string) {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((item) => {
    const row = safeObject(item);
    if (
      typeof row.itemId !== "string" || typeof row.nodeId !== "string" || typeof row.answer !== "string" ||
      typeof row.expectedAnswer !== "string" || typeof row.correct !== "boolean" ||
      !Array.isArray(row.solutionSteps) || !row.solutionSteps.every((step) => typeof step === "string")
    ) return [];
    return [row as unknown as ReturnType<typeof gradeG1Assessment>["results"][number]];
  });
}

function readThresholdPolicy(value: string) {
  const policy = safeObject(value);
  if (
    typeof policy.exitAccuracyBps !== "number" || !Number.isSafeInteger(policy.exitAccuracyBps) ||
    policy.exitAccuracyBps < 7_500 || policy.exitAccuracyBps > 8_800 ||
    policy.comparator !== "strictly_greater_than" || policy.formalMastery !== false
  ) throw new RequestBodyError("本轮自适应阈值快照无效，已停止判分。", 409);
  return policy as unknown as ReturnType<typeof deriveG1AccuracyThresholdPolicy>;
}

function readStringArray(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : [];
  } catch { return []; }
}

function safeObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch { return {}; }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
