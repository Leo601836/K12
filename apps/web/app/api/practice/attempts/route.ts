import { and, eq, gte, isNotNull, ne } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  attempts,
  auditEvents,
  knowledgeNodes,
  paperAnalyses,
  paperCases,
  platformServiceAttemptLinks,
  platformServiceOrders,
  platformServiceRequests,
  productAttemptContexts,
  questions,
  studyPlans,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { getOrCreateDemoSession } from "../../../../lib/session";
import { containsObviousPersonalData } from "../../../../lib/privacy";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request, 12_000);
    const context = await getOrCreateDemoSession(request);
    const questionId = typeof payload.questionId === "string" ? payload.questionId : "";
    const pathKey = typeof payload.pathKey === "string" ? payload.pathKey : "";
    const selectedPath = parsePathKey(pathKey);
    const answer = typeof payload.answer === "string" ? payload.answer.trim() : "";
    const reasoning =
      typeof payload.reasoning === "string" ? payload.reasoning.trim() : "";
    const platformServiceOrderId = readPlatformServiceOrderId(
      payload.platformServiceOrderId,
    );
    const paperId = readLearningResourceId(payload.paperId, "试卷标识");
    const studyPlanId = readLearningResourceId(payload.studyPlanId, "学习计划标识");
    const hintLevel =
      typeof payload.hintLevel === "number" && Number.isInteger(payload.hintLevel)
        ? Math.max(0, Math.min(3, payload.hintLevel))
        : 0;
    const durationSeconds =
      typeof payload.durationSeconds === "number" &&
      Number.isInteger(payload.durationSeconds)
        ? Math.max(0, Math.min(7_200, payload.durationSeconds))
        : null;

    if (!questionId || questionId.length > 160 || !selectedPath) {
      return jsonResponse({ error: "题目或学习路径无效" }, { status: 400 });
    }
    if (!answer || answer.length > 80 || reasoning.length > 1_200) {
      return jsonResponse({ error: "答案为空或长度超出限制" }, { status: 400 });
    }
    if (reasoning && containsObviousPersonalData(reasoning)) {
      return jsonResponse(
        { error: "请删除姓名、电话、账号、学校或住址等个人信息后再提交。" },
        { status: 422 },
      );
    }

    const db = getDb();
    const [published] = await db
      .select({
        question: questions,
        grade: knowledgeNodes.grade,
        track: knowledgeNodes.track,
        subject: knowledgeNodes.subject,
      })
      .from(questions)
      .innerJoin(knowledgeNodes, eq(questions.nodeId, knowledgeNodes.id))
      .where(
        and(
          eq(questions.id, questionId),
          eq(questions.reviewStatus, "published"),
          eq(knowledgeNodes.status, "published"),
        ),
      )
      .limit(1);
    if (!published) {
      return jsonResponse({ error: "题目未发布或已下线" }, { status: 404 });
    }
    if (
      selectedPath.grade !== published.grade ||
      selectedPath.track !== published.track ||
      selectedPath.subject !== published.subject
    ) {
      return jsonResponse(
        { error: "题目与所选年级、赛道或学科不匹配" },
        { status: 400 },
      );
    }
    const question = published.question;
    const requiresPaperWorkflow =
      selectedPath.grade === "高三" &&
      selectedPath.track === "gaokao" &&
      selectedPath.subject === "math";
    if (requiresPaperWorkflow && (!paperId || !studyPlanId)) {
      throw new RequestBodyError(
        "高三试卷闭环作答必须绑定当前试卷和已完成学习计划",
        400,
      );
    }
    const [learningContext] = requiresPaperWorkflow
      ? await db
          .select({
            paperId: paperCases.id,
            analysisId: paperAnalyses.id,
            studyPlanId: studyPlans.id,
            planCompletedAt: studyPlans.completedAt,
            region: paperCases.region,
          })
          .from(studyPlans)
          .innerJoin(paperCases, eq(paperCases.id, studyPlans.paperId))
          .innerJoin(paperAnalyses, eq(paperAnalyses.id, studyPlans.analysisId))
          .where(
            and(
              eq(studyPlans.id, studyPlanId!),
              eq(studyPlans.sessionId, context.session.id),
              eq(studyPlans.paperId, paperId!),
              eq(studyPlans.status, "completed"),
              isNotNull(studyPlans.completedAt),
              eq(paperCases.sessionId, context.session.id),
              eq(paperCases.grade, selectedPath.grade),
              eq(paperCases.track, selectedPath.track),
              eq(paperCases.subject, selectedPath.subject),
              eq(paperAnalyses.sessionId, context.session.id),
              eq(paperAnalyses.paperId, paperCases.id),
              eq(paperAnalyses.status, "succeeded"),
              isNotNull(paperAnalyses.completedAt),
              eq(paperAnalyses.parseVersion, paperCases.currentParseVersion),
            ),
          )
          .limit(1)
      : [null];
    if (requiresPaperWorkflow && !learningContext) {
      throw new RequestBodyError(
        "当前试卷、有效分析或已完成计划不匹配，不能写入本轮学习证据",
        409,
      );
    }
    const [priorPractice] =
      learningContext && question.evidenceType === "independent_retest"
        ? await db
            .select({ id: attempts.id, createdAt: attempts.createdAt })
            .from(productAttemptContexts)
            .innerJoin(attempts, eq(attempts.id, productAttemptContexts.attemptId))
            .innerJoin(questions, eq(questions.id, attempts.questionId))
            .where(
              and(
                eq(productAttemptContexts.sessionId, context.session.id),
                eq(productAttemptContexts.paperId, learningContext.paperId),
                eq(productAttemptContexts.analysisId, learningContext.analysisId),
                eq(productAttemptContexts.studyPlanId, learningContext.studyPlanId),
                eq(productAttemptContexts.pathKey, pathKey),
                eq(attempts.isCorrect, true),
                ne(questions.evidenceType, "independent_retest"),
                gte(attempts.createdAt, learningContext.planCompletedAt!),
              ),
            )
            .limit(1)
        : [null];
    if (
      learningContext &&
      question.evidenceType === "independent_retest" &&
      !priorPractice
    ) {
      throw new RequestBodyError(
        "请先在当前试卷和计划下正确完成专项练习，再进入独立再测",
        409,
      );
    }
    // Independent retest questions do not expose a platform hint flow. Record
    // the platform-provided hint count on the server instead of trusting a
    // client-supplied value. This does not claim the learner used no external help.
    const recordedHintLevel =
      question.evidenceType === "independent_retest" ? 0 : hintLevel;
    const [serviceBinding] =
      question.evidenceType === "independent_retest" && platformServiceOrderId
        ? await db
            .select({
              order: platformServiceOrders,
              serviceRequest: platformServiceRequests,
            })
            .from(platformServiceOrders)
            .innerJoin(
              platformServiceRequests,
              eq(platformServiceRequests.id, platformServiceOrders.requestId),
            )
            .where(
              and(
                eq(platformServiceOrders.id, platformServiceOrderId),
                eq(platformServiceOrders.sessionId, context.session.id),
              ),
            )
            .limit(1)
        : [null];
    if (
      question.evidenceType === "independent_retest" &&
      platformServiceOrderId &&
      !serviceBinding
    ) {
      throw new RequestBodyError(
        "学习服务单不存在或不属于当前会话，当前再测不会被错误计入其他服务",
        404,
      );
    }
    if (
      serviceBinding &&
      !["active", "correcting"].includes(serviceBinding.order.status)
    ) {
      throw new RequestBodyError("当前服务单状态不能绑定新的独立再测", 409);
    }
    if (
      serviceBinding &&
      (serviceBinding.serviceRequest.grade !== "g3" ||
        serviceBinding.serviceRequest.track !== selectedPath.track ||
        serviceBinding.serviceRequest.subject !== selectedPath.subject ||
        serviceBinding.serviceRequest.paperId !== learningContext?.paperId ||
        serviceBinding.serviceRequest.region !== learningContext?.region)
    ) {
      throw new RequestBodyError("再测题目与学习服务单上下文不一致", 409);
    }

    const answerRule = parseAnswerRule(question.answerRuleJson);
    const isCorrect = answerRule.type === "exact" && answer === answerRule.answer;
    const attemptId = crypto.randomUUID();
    const completionMode = isCorrect
      ? recordedHintLevel === 0
        ? "independent"
        : "hinted"
      : "incorrect";
    const result = {
      isCorrect,
      completionMode,
      evidenceType: question.evidenceType,
      platformHintLevel: recordedHintLevel,
      explanation: question.explanation,
      nextAction: isCorrect
        ? recordedHintLevel === 0
          ? "已记录独立完成证据，下一步进入不同表征迁移。"
          : "已记录提示后完成，稍后需要一次不使用提示的复测。"
        : "先检查当前方法和边界，再提交一次新的作答。",
    };

    await db.batch([
      db.insert(attempts).values({
        id: attemptId,
        sessionId: context.session.id,
        questionId,
        questionKey: question.version,
        pathKey,
        answer,
        reasoning: reasoning || null,
        isCorrect,
        hintLevel: recordedHintLevel,
        durationSeconds,
        resultJson: JSON.stringify(result),
      }),
      ...(learningContext
        ? [
            db.insert(productAttemptContexts).values({
              attemptId,
              sessionId: context.session.id,
              paperId: learningContext.paperId,
              analysisId: learningContext.analysisId,
              studyPlanId: learningContext.studyPlanId,
              pathKey,
            }),
          ]
        : []),
      ...(serviceBinding
        ? [
            db.insert(platformServiceAttemptLinks).values({
              attemptId,
              sessionId: context.session.id,
              orderId: serviceBinding.order.id,
              cycleNo: serviceBinding.order.currentCycle,
            }),
          ]
        : []),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: context.session.id,
        action: "practice.submit",
        resourceType: "attempt",
        resourceId: attemptId,
        outcome: "success",
        metadataJson: JSON.stringify({
          questionId,
          pathKey,
          isCorrect,
          hintLevel: recordedHintLevel,
          platformServiceOrderId: serviceBinding?.order.id ?? null,
          serviceCycleNo: serviceBinding?.order.currentCycle ?? null,
          paperId: learningContext?.paperId ?? null,
          analysisId: learningContext?.analysisId ?? null,
          studyPlanId: learningContext?.studyPlanId ?? null,
        }),
      }),
    ]);

    return jsonResponse(
      { attemptId, result },
      { status: 201, cookie: context.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function parseAnswerRule(raw: string) {
  const parsed: unknown = JSON.parse(raw);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    (parsed as { type?: unknown }).type !== "exact" ||
    typeof (parsed as { answer?: unknown }).answer !== "string"
  ) {
    throw new Error("Invalid answer rule");
  }
  return parsed as { type: "exact"; answer: string };
}

function parsePathKey(value: string) {
  const [grade, track, subject, ...rest] = value.split(":");
  const grades = ["高一", "高二", "高三"];
  const tracks = ["gaokao", "qiangji", "competition"];
  const subjects = [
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
  ];
  if (
    rest.length !== 0 ||
    !grades.includes(grade) ||
    !tracks.includes(track) ||
    !subjects.includes(subject)
  ) {
    return null;
  }
  return { grade, track, subject };
}

function readLearningResourceId(value: unknown, label: string) {
  if (value == null || value === "") return null;
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new RequestBodyError(`${label}无效`, 400);
  }
  return value;
}

function readPlatformServiceOrderId(value: unknown) {
  if (value == null || value === "") return null;
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new RequestBodyError("学习服务单标识无效", 400);
  }
  return value;
}
