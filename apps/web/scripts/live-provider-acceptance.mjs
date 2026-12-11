import { createHash, randomUUID } from "node:crypto";
import {
  chmod,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultOutputRoot = resolve(projectRoot, "outputs", "live-acceptance");
const schemaVersion = "live-provider-acceptance-v1";
const allowedExtensions = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".pdf", "application/pdf"],
]);
const maxAcceptedFiles = 8;
const maxAcceptedFileBytes = 10 * 1024 * 1024;
const maxAcceptedTotalBytes = 40 * 1024 * 1024;

export class AcceptanceError extends Error {
  constructor(code, message, { status = null, outcome = "NO_GO" } = {}) {
    super(message);
    this.name = "AcceptanceError";
    this.code = code;
    this.status = status;
    this.outcome = outcome;
  }
}

export function parseCliArgs(argv) {
  const values = [...argv];
  const command = values.shift();
  if (!command || !["prepare", "continue", "help"].includes(command)) {
    throw new AcceptanceError(
      "invalid_command",
      "第一个参数必须是 prepare、continue 或 help。",
      { outcome: "INVALID_INPUT" },
    );
  }
  const options = { command, files: [] };
  while (values.length) {
    const token = values.shift();
    if (!token?.startsWith("--")) {
      throw new AcceptanceError("invalid_argument", `无法识别参数：${safeText(token)}`, {
        outcome: "INVALID_INPUT",
      });
    }
    const key = token.slice(2);
    if (["privacy-accepted", "keep-review"].includes(key)) {
      options[toCamel(key)] = true;
      continue;
    }
    const value = values.shift();
    if (value === undefined || value.startsWith("--")) {
      throw new AcceptanceError("missing_argument_value", `参数 --${key} 缺少值。`, {
        outcome: "INVALID_INPUT",
      });
    }
    if (key === "file") options.files.push(value);
    else options[toCamel(key)] = value;
  }
  return options;
}

export function validateHealthPayload(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AcceptanceError("health_invalid", "健康接口没有返回有效 JSON。", {
      outcome: "NO_GO",
    });
  }
  const required = {
    database: "ready",
    storage: "configured",
    llm: "configured",
    paperVision: "configured",
  };
  const missing = Object.entries(required)
    .filter(([key, expected]) => value[key] !== expected)
    .map(([key, expected]) => `${key}=${safeText(value[key])}（需要 ${expected}）`);
  if (missing.length) {
    throw new AcceptanceError(
      "provider_not_configured",
      `真实模型纵向验收未就绪：${missing.join("，")}。`,
      { outcome: "NO_GO" },
    );
  }
  return {
    status: value.status === "ready" ? "ready" : "configured",
    database: "ready",
    storage: "configured",
    llm: "configured",
    paperVision: "configured",
  };
}

export function buildSafeFileEvidence(files) {
  return files.map((file, index) => ({
    assetOrder: index + 1,
    sha256: file.sha256,
  }));
}

export function buildReviewDocument({
  runId,
  paperId,
  parseVersion,
  items,
  practiceQuestion,
  retestQuestion,
}) {
  return {
    schemaVersion,
    runId,
    paperId,
    parseVersion,
    privacyNotice:
      "仅本机临时人工核对文件，包含模型提取的试卷文字。请勿提交到 Git、聊天或网盘；验收成功后工具会默认删除本文件。",
    instructions: [
      "逐题对照原试卷核对题号、题干、作答、批注、得分、满分和页码；错误内容直接修改。",
      "确认试卷与本文件均不含姓名、学校、班级、学号、二维码、电话、地址等身份信息。",
      "完成核对后把 humanConfirmation 下两项改为 true。",
      "亲自完成专项练习和再测，在对应 answer/reasoning/durationSeconds 中填写真实作答。",
    ],
    humanConfirmation: {
      reviewedAllItems: false,
      confirmedDeidentified: false,
    },
    items: items.map((item) => ({
      id: item.id,
      questionNumber: item.questionNumber,
      promptText: item.promptText,
      studentAnswer: item.studentAnswer,
      teacherMark: item.teacherMark,
      awardedScore: item.awardedScore,
      maxScore: item.maxScore,
      pageNumber: item.pageNumber,
      confidence: item.confidence,
      needsExtraAttention:
        typeof item.confidence !== "number" || item.confidence < 0.8,
    })),
    practice: editableAttempt(practiceQuestion),
    retest: editableAttempt(retestQuestion),
    tutor: {
      message: "请基于这份已经人工确认的试卷、诊断和补弱计划，向我提出一个用于复盘薄弱点的苏格拉底式问题。",
    },
  };
}

export function validateReviewDocument(review, state) {
  if (!review || typeof review !== "object" || Array.isArray(review)) {
    throw invalidReview("人工核对文件不是有效 JSON 对象。");
  }
  if (
    review.schemaVersion !== schemaVersion ||
    review.runId !== state.runId ||
    review.paperId !== state.paperId ||
    review.parseVersion !== state.parseVersion
  ) {
    throw invalidReview("人工核对文件与当前验收状态不匹配。");
  }
  if (
    review.humanConfirmation?.reviewedAllItems !== true ||
    review.humanConfirmation?.confirmedDeidentified !== true
  ) {
    throw new AcceptanceError(
      "human_confirmation_required",
      "请先逐题核对、确认材料已去标识化，并把 humanConfirmation 下两项改为 true。",
      { outcome: "NEEDS_HUMAN_CONFIRMATION" },
    );
  }
  if (!Array.isArray(review.items) || review.items.length === 0) {
    throw invalidReview("人工核对文件中没有可确认的题目。");
  }
  const expectedIds = new Set(state.itemIds);
  const seen = new Set();
  const items = review.items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw invalidReview("题目核对项格式无效。");
    }
    if (!expectedIds.has(item.id) || seen.has(item.id)) {
      throw invalidReview("题目 ID 缺失、重复或不属于本次真实解析。");
    }
    seen.add(item.id);
    const questionNumber = requiredText(item.questionNumber, 80, "questionNumber");
    const promptText = requiredText(item.promptText, 16_000, "promptText");
    return {
      id: item.id,
      questionNumber,
      promptText,
      studentAnswer: nullableText(item.studentAnswer, 12_000, "studentAnswer"),
      teacherMark: nullableText(item.teacherMark, 4_000, "teacherMark"),
      awardedScore: nullableScore(item.awardedScore, "awardedScore"),
      maxScore: nullableScore(item.maxScore, "maxScore"),
      pageNumber: nullableInteger(item.pageNumber, 1, 2_000, "pageNumber"),
    };
  });
  if (seen.size !== expectedIds.size) {
    throw invalidReview("必须保留并核对真实解析返回的每一道题。");
  }
  for (const item of items) {
    if (
      item.awardedScore !== null &&
      item.maxScore !== null &&
      item.awardedScore > item.maxScore
    ) {
      throw invalidReview(`第 ${item.questionNumber} 题得分不能高于满分。`);
    }
  }
  const practice = validatedAttempt(review.practice, "专项练习");
  const retest = validatedAttempt(review.retest, "再测");
  if (practice.questionId === retest.questionId) {
    throw invalidReview("专项练习和再测必须使用两道不同的已审核题目。");
  }
  const tutorMessage = requiredText(review.tutor?.message, 1_200, "tutor.message");
  const possibleIdentifier = [
    ...items.flatMap((item) => [
      item.promptText,
      item.studentAnswer ?? "",
      item.teacherMark ?? "",
    ]),
    practice.reasoning,
    retest.reasoning,
    tutorMessage,
  ].find(containsObviousDirectIdentifier);
  if (possibleIdentifier) {
    throw invalidReview(
      "核对内容疑似仍含手机号、身份证号或邮箱等直接身份信息，请删除后再继续。",
    );
  }
  return { items, practice, retest, tutorMessage };
}

export function safeReportContainsPrivateContent(report) {
  const forbiddenKeys = new Set([
    "prompttext",
    "ocrcontent",
    "ocrmarkdown",
    "ocrtext",
    "studentanswer",
    "studentresponse",
    "annotation",
    "annotations",
    "teachermark",
    "teachernote",
    "teacherannotation",
    "answer",
    "reasoning",
    "quote",
    "feedback",
    "originalpath",
    "originalname",
    "filename",
    "displayname",
    "statepath",
    "reviewpath",
    "cookie",
    "sessioncookie",
  ]);
  const queue = [report];
  while (queue.length) {
    const value = queue.pop();
    if (!value || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      queue.push(...value);
      continue;
    }
    for (const [key, nested] of Object.entries(value)) {
      const normalizedKey = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
      if (
        forbiddenKeys.has(normalizedKey) ||
        normalizedKey.includes("authorization") ||
        normalizedKey.includes("apikey") ||
        normalizedKey.endsWith("credential") ||
        normalizedKey.endsWith("credentials") ||
        normalizedKey.endsWith("password") ||
        ["accesstoken", "authtoken", "bearertoken", "idtoken", "refreshtoken"].includes(
          normalizedKey,
        )
      ) {
        return true;
      }
      queue.push(nested);
    }
  }
  return false;
}

async function main() {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
    if (options.command === "help") {
      printHelp();
      return;
    }
    if (options.command === "prepare") await prepare(options);
    else await continueAcceptance(options);
  } catch (error) {
    const failure = normalizeFailure(error);
    console.error(`[${failure.outcome}] ${failure.code}: ${failure.message}`);
    process.exitCode = failure.outcome === "NEEDS_HUMAN_CONFIRMATION" ? 2 : 1;
  }
}

async function prepare(options) {
  if (!options.privacyAccepted) {
    throw new AcceptanceError(
      "privacy_confirmation_required",
      "只有确认所有试卷文件已经去除身份信息后，才能添加 --privacy-accepted。",
      { outcome: "INVALID_INPUT" },
    );
  }
  if (!options.files?.length) {
    throw new AcceptanceError("file_required", "至少需要一个 --file JPG、PNG 或 PDF 路径。", {
      outcome: "INVALID_INPUT",
    });
  }
  const baseUrl = validateBaseUrl(options.baseUrl ?? "http://127.0.0.1:8788");
  const runId = options.runId ? validateRunId(options.runId) : createRunId();
  const runDirectory = resolve(defaultOutputRoot, runId);
  const reportPath = resolve(runDirectory, "report.json");
  const report = newReport(runId, baseUrl, "prepare");
  await createPrivateRunDirectory(runDirectory, runId);

  try {
    const client = new ApiClient(baseUrl, numberOption(options.timeoutMs, 240_000));
    const healthStep = await timedStep("health", () => client.json("/api/health"));
    expectHttp(healthStep.value, 200, "health_unreachable", "健康接口不可用");
    const health = validateHealthPayload(healthStep.value.data);
    addStep(report, healthStep, { status: health.status, components: health });
    addAssertion(report, "real_provider_configured", true);

    const files = await loadLocalFiles(options.files);
    const fileEvidence = buildSafeFileEvidence(files);
    report.files = fileEvidence;
    addAssertion(report, "accepted_files_are_supported", files.length > 0, {
      assetCount: files.length,
    });

    const profileStep = await timedStep("student_session", () =>
      client.json("/api/demo/state", {
        method: "PATCH",
        body: { action: "profile", role: "student", onboardingCompleted: true },
      }),
    );
    expectHttp(profileStep.value, 200, "student_session_failed", "学生会话初始化失败");
    addStep(report, profileStep, { status: "ready" });

    const catalogStep = await timedStep("catalog", () =>
      client.json(
        `/api/catalog?grade=${encodeURIComponent("高三")}&track=gaokao&subject=math`,
      ),
    );
    expectHttp(catalogStep.value, 200, "catalog_failed", "审核题库读取失败");
    const questions = selectPracticeQuestions(catalogStep.value.data?.questions);
    addStep(report, catalogStep, {
      status: "ready",
      publishedQuestionCount: Array.isArray(catalogStep.value.data?.questions)
        ? catalogStep.value.data.questions.length
        : 0,
      selectedQuestionIds: questions.map((question) => question.id),
    });

    const uploadStep = await timedStep("paper_upload", async () => {
      const form = new FormData();
      form.set("title", options.title ?? `匿名数学试卷-${runId.slice(-8)}`);
      form.set("grade", "高三");
      form.set("track", "gaokao");
      form.set("subject", "math");
      form.set("region", "河南");
      form.set("examYear", options.examYear ?? "2026");
      form.set("paperType", options.paperType ?? "真实模型纵向验收材料");
      form.set("totalScore", options.totalScore ?? "150");
      if (options.examDate) form.set("examDate", options.examDate);
      form.set("privacyAccepted", "true");
      files.forEach((file, index) => {
        form.append(
          "files",
          new Blob([file.bytes], { type: file.contentType }),
          `paper-${index + 1}${file.extension === ".jpeg" ? ".jpg" : file.extension}`,
        );
      });
      return client.form("/api/papers", form);
    });
    expectHttp(uploadStep.value, 201, "paper_upload_failed", "私有试卷上传失败");
    const paperId = internalId(uploadStep.value.data?.paper?.id, "paperId");
    addStep(report, uploadStep, {
      status: uploadStep.value.data?.paper?.status,
      paperId,
      assetCount: files.length,
    });

    const extractStep = await timedStep("paper_extract", () =>
      client.json(`/api/papers/${encodeURIComponent(paperId)}/extract`, {
        method: "POST",
      }),
    );
    expectHttp(extractStep.value, 200, "paper_extract_failed", "真实试卷解析失败");
    const extraction = validateExtraction(extractStep.value.data, paperId);
    addStep(report, extractStep, {
      status: extraction.status,
      paperId,
      parseVersion: extraction.parseVersion,
      itemCount: extraction.items.length,
      lowConfidenceItemCount: extraction.items.filter(
        (item) => typeof item.confidence !== "number" || item.confidence < 0.8,
      ).length,
      provenance: extraction.provenance,
    });
    addAssertion(report, "real_extraction_succeeded", true, {
      provider: extraction.provenance.provider,
      model: extraction.provenance.model,
      requestId: extraction.provenance.runId,
      requestIdKind: "application_run_id",
    });
    addAssertion(report, "extraction_returned_items", extraction.items.length > 0, {
      itemCount: extraction.items.length,
    });

    const statePath = resolve(runDirectory, "state.json");
    const reviewPath = resolve(runDirectory, "review.json");
    const state = {
      schemaVersion,
      runId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: "awaiting_human_confirmation",
      baseUrl,
      sessionCookie: client.cookie,
      paperId,
      parseVersion: extraction.parseVersion,
      itemIds: extraction.items.map((item) => item.id),
      files: fileEvidence,
      extractionProvenance: extraction.provenance,
      paths: {
        review: reviewPath,
        report: reportPath,
      },
    };
    const review = buildReviewDocument({
      runId,
      paperId,
      parseVersion: extraction.parseVersion,
      items: extraction.items,
      practiceQuestion: questions[0],
      retestQuestion: questions[1],
    });
    await writePrivateJson(statePath, state);
    await writePrivateJson(reviewPath, review);
    report.outcome = "NEEDS_HUMAN_CONFIRMATION";
    report.finishedAt = new Date().toISOString();
    report.nextAction = { status: "human_review_required" };
    addAssertion(report, "safe_report_excludes_paper_content", true);
    await writeSafeReport(reportPath, report);

    console.log("[NEEDS_HUMAN_CONFIRMATION] 真实上传与真实解析已完成。");
    console.log(`人工核对文件：${reviewPath}`);
    console.log(`状态文件：${statePath}`);
    console.log("逐题核对并填写真实练习/再测作答后，运行：");
    console.log(`npm run accept:live -- continue --state "${statePath}"`);
  } catch (error) {
    await recordFailure(reportPath, report, error);
    throw error;
  }
}

async function continueAcceptance(options) {
  if (!options.state) {
    throw new AcceptanceError("state_required", "continue 必须提供 --state 状态文件路径。", {
      outcome: "INVALID_INPUT",
    });
  }
  const statePath = resolve(options.state);
  await assertManagedStateFile(statePath);
  const state = JSON.parse(await readFile(statePath, "utf8"));
  validateState(state);
  const { runDirectory, reportPath, reviewPath } = resolveManagedRunPaths(statePath, state);
  await assertManagedRunArtifacts({ runDirectory, reportPath, reviewPath, statePath }, state.runId);
  const report = await readExistingReport(reportPath, state);
  report.phase = "continue";
  report.outcome = "RUNNING";
  delete report.nextAction;

  try {
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    const confirmed = validateReviewDocument(review, state);
    addAssertion(report, "human_review_explicitly_confirmed", true, {
      itemCount: confirmed.items.length,
    });
    const client = new ApiClient(state.baseUrl, numberOption(options.timeoutMs, 240_000));
    client.cookie = state.sessionCookie;

    const healthStep = await timedStep("health_recheck", () => client.json("/api/health"));
    expectHttp(healthStep.value, 200, "health_unreachable", "健康接口不可用");
    const health = validateHealthPayload(healthStep.value.data);
    addStep(report, healthStep, { status: health.status, components: health });

    const confirmStep = await timedStep("paper_parse_confirm", () =>
      client.json(`/api/papers/${encodeURIComponent(state.paperId)}/extract`, {
        method: "PATCH",
        body: {
          action: "confirm",
          parseVersion: state.parseVersion,
          items: confirmed.items,
        },
      }),
    );
    expectHttp(confirmStep.value, 200, "paper_confirm_failed", "人工核对版本确认失败");
    if (
      confirmStep.value.data?.status !== "parse_confirmed" ||
      confirmStep.value.data?.parse?.reviewStatus !== "confirmed"
    ) {
      throw new AcceptanceError("paper_confirm_invalid", "服务端没有保存已确认解析版本。", {
        outcome: "NO_GO",
      });
    }
    addStep(report, confirmStep, {
      status: "parse_confirmed",
      paperId: state.paperId,
      parseVersion: state.parseVersion,
      itemCount: confirmed.items.length,
    });

    let analysis;
    let activePlan;
    let practice;
    let completedPlanItemId;
    let retest;
    const reusableWorkflow = findReusableWorkflow(report);
    if (reusableWorkflow) {
      const resumeStep = await timedStep("workflow_resume_check", async () => {
        const [parse, analyses, persistedPlan, records] = await Promise.all([
          client.json(`/api/papers/${encodeURIComponent(state.paperId)}/extract`),
          client.json(`/api/papers/${encodeURIComponent(state.paperId)}/analysis`),
          client.json(
            `/api/study-plans/${encodeURIComponent(reusableWorkflow.activePlan.id)}`,
          ),
          client.json("/api/learning-records"),
        ]);
        return { parse, analyses, persistedPlan, records };
      });
      validateReadback(resumeStep.value, {
        paperId: state.paperId,
        parseVersion: state.parseVersion,
        analysisId: reusableWorkflow.analysis.id,
        planId: reusableWorkflow.activePlan.id,
        planItemId: reusableWorkflow.completedPlanItemId,
      });
      expectHttp(
        resumeStep.value.records,
        200,
        "learning_archive_failed",
        "学习档案读取失败",
      );
      validateLearningRecords(resumeStep.value.records.data?.records, {
        paperId: state.paperId,
        analysisId: reusableWorkflow.analysis.id,
        planId: reusableWorkflow.activePlan.id,
        practiceAttemptId: reusableWorkflow.practice.attemptId,
        retestAttemptId: reusableWorkflow.retest.attemptId,
        practiceQuestionId: confirmed.practice.questionId,
        retestQuestionId: confirmed.retest.questionId,
        planItemId: reusableWorkflow.completedPlanItemId,
      });
      ({ analysis, activePlan, practice, completedPlanItemId, retest } =
        reusableWorkflow);
      addStep(report, resumeStep, {
        status: "persisted",
        reusedFromSafeReport: true,
        analysisId: analysis.id,
        planId: activePlan.id,
        planItemId: completedPlanItemId,
        practiceAttemptId: practice.attemptId,
        retestAttemptId: retest.attemptId,
      });
    } else {
    const analysisStep = await timedStep("paper_analysis", () =>
      client.json(`/api/papers/${encodeURIComponent(state.paperId)}/analysis`, {
        method: "POST",
      }),
    );
    expectHttp(analysisStep.value, 201, "paper_analysis_failed", "真实 LLM 证据分析失败");
    analysis = validateAnalysis(analysisStep.value.data, state.paperId);
    addStep(report, analysisStep, {
      status: analysis.status,
      analysisId: analysis.id,
      findingCount: analysis.findingCount,
      evidenceBackedFindingCount: analysis.evidenceBackedFindingCount,
      nextStepCount: analysis.nextStepCount,
      linkedNextStepCount: analysis.linkedNextStepCount,
      provenance: analysis.provenance,
    });
    addAssertion(report, "real_analysis_succeeded", true, {
      provider: analysis.provenance.provider,
      model: analysis.provenance.model,
      requestId: analysis.provenance.runId,
      requestIdKind: "application_run_id",
    });

    const planCreateStep = await timedStep("study_plan_create", () =>
      client.json("/api/study-plans", {
        method: "POST",
        body: { paperId: state.paperId, analysisId: analysis.id },
      }),
    );
    expectHttp(planCreateStep.value, 201, "study_plan_failed", "补弱计划创建失败");
    const plan = validatePlan(planCreateStep.value.data?.plan, "draft");
    addStep(report, planCreateStep, {
      status: plan.status,
      planId: plan.id,
      version: plan.version,
      itemCount: plan.items.length,
    });

    const planActivateStep = await timedStep("study_plan_activate", () =>
      client.json(`/api/study-plans/${encodeURIComponent(plan.id)}`, {
        method: "PATCH",
        body: { action: "activate", expectedVersion: plan.version },
      }),
    );
    expectHttp(planActivateStep.value, 200, "study_plan_activate_failed", "补弱计划启动失败");
    activePlan = validatePlan(planActivateStep.value.data?.plan, "active");
    addStep(report, planActivateStep, {
      status: activePlan.status,
      planId: activePlan.id,
      version: activePlan.version,
      itemCount: activePlan.items.length,
    });

    practice = await submitAttempt(client, "practice", confirmed.practice, report);
    completedPlanItemId = internalId(activePlan.items[0]?.id, "planItemId");
    const planItemCompleteStep = await timedStep("study_plan_item_complete", () =>
      client.json(
        `/api/study-plans/${encodeURIComponent(activePlan.id)}/items/${encodeURIComponent(completedPlanItemId)}/complete`,
        {
          method: "POST",
          body: {
            evidence: "本次专项练习已提交，作答和用时已写入本次学习记录。",
          },
        },
      ),
    );
    expectHttp(
      planItemCompleteStep.value,
      200,
      "study_plan_item_complete_failed",
      "计划任务完成记录写入失败",
    );
    if (planItemCompleteStep.value.data?.completed !== true) {
      throw new AcceptanceError(
        "study_plan_item_complete_invalid",
        "计划任务接口没有返回真实完成状态。",
        { outcome: "NO_GO" },
      );
    }
    addStep(report, planItemCompleteStep, {
      status: "completed",
      planId: activePlan.id,
      planItemId: completedPlanItemId,
      planCompleted: planItemCompleteStep.value.data?.planCompleted === true,
    });
    retest = await submitAttempt(client, "retest", confirmed.retest, report);
    addAssertion(report, "practice_and_retest_persisted", true, {
      practiceAttemptId: practice.attemptId,
      retestAttemptId: retest.attemptId,
      completedPlanItemId,
      distinctQuestions: confirmed.practice.questionId !== confirmed.retest.questionId,
    });

    const recordsStep = await timedStep("learning_archive", () =>
      client.json("/api/learning-records"),
    );
    expectHttp(recordsStep.value, 200, "learning_archive_failed", "学习档案读取失败");
    const recordEvidence = validateLearningRecords(recordsStep.value.data?.records, {
      paperId: state.paperId,
      analysisId: analysis.id,
      planId: activePlan.id,
      practiceAttemptId: practice.attemptId,
      retestAttemptId: retest.attemptId,
      practiceQuestionId: confirmed.practice.questionId,
      retestQuestionId: confirmed.retest.questionId,
      planItemId: completedPlanItemId,
    });
    addStep(report, recordsStep, {
      status: "persisted",
      recordCount: recordEvidence.recordCount,
      observedTypes: recordEvidence.observedTypes,
      requiredRecordCount: recordEvidence.requiredRecordCount,
    });
    }

    const tutorStep = await timedStep("contextual_ai_tutor", () =>
      client.json("/api/ai/tutor", {
        method: "POST",
        body: {
          message: confirmed.tutorMessage,
          mode: "socratic",
          context: {
            grade: "高三",
            track: "gaokao",
            subject: "math",
            region: "河南",
            section: "ai",
            paperId: state.paperId,
            analysisId: analysis.id,
            planId: activePlan.id,
          },
        },
      }),
    );
    expectHttp(tutorStep.value, 200, "contextual_tutor_failed", "上下文 AI 助教调用失败");
    const tutor = validateTutor(tutorStep.value.data, {
      paperId: state.paperId,
      analysisId: analysis.id,
      planId: activePlan.id,
      planItemId: completedPlanItemId,
    });
    addStep(report, tutorStep, {
      status: "succeeded",
      runId: tutor.runId,
      feedbackShape: tutor.feedbackShape,
      provenance: tutor.provenance,
    });
    addAssertion(report, "contextual_tutor_used_paper_analysis_plan", true, {
      sourceTypes: tutor.sourceTypes,
      provider: tutor.provenance.provider,
      model: tutor.provenance.model,
      requestId: tutor.runId,
      requestIdKind: "application_run_id",
    });

    const readbackStep = await timedStep("persistent_readback", async () => {
      const [parse, analyses, persistedPlan] = await Promise.all([
        client.json(`/api/papers/${encodeURIComponent(state.paperId)}/extract`),
        client.json(`/api/papers/${encodeURIComponent(state.paperId)}/analysis`),
        client.json(`/api/study-plans/${encodeURIComponent(activePlan.id)}`),
      ]);
      return { parse, analyses, persistedPlan };
    });
    validateReadback(readbackStep.value, {
      paperId: state.paperId,
      parseVersion: state.parseVersion,
      analysisId: analysis.id,
      planId: activePlan.id,
      planItemId: completedPlanItemId,
    });
    addStep(report, readbackStep, {
      status: "persisted",
      paperId: state.paperId,
      parseVersion: state.parseVersion,
      analysisId: analysis.id,
      planId: activePlan.id,
    });
    addAssertion(report, "single_owner_session_workflow", true, {
      paperId: state.paperId,
      analysisId: analysis.id,
      planId: activePlan.id,
      completedPlanItemId,
      practiceAttemptId: practice.attemptId,
      retestAttemptId: retest.attemptId,
      tutorRunId: tutor.runId,
    });

    state.status = "complete";
    state.updatedAt = new Date().toISOString();
    state.sessionCookie = client.cookie;
    state.analysisId = analysis.id;
    state.planId = activePlan.id;
    state.completedPlanItemId = completedPlanItemId;
    state.practiceAttemptId = practice.attemptId;
    state.retestAttemptId = retest.attemptId;
    await writePrivateJson(statePath, state);

    const passingSummary = {
      paperId: state.paperId,
      parseVersion: state.parseVersion,
      analysisId: analysis.id,
      planId: activePlan.id,
      completedPlanItemId,
      practiceAttemptId: practice.attemptId,
      retestAttemptId: retest.attemptId,
      tutorRunId: tutor.runId,
      providerModels: uniqueProviderModels(report.steps),
    };
    addAssertion(report, "safe_report_excludes_paper_content", true);
    await cleanupCompletedRun({
      reviewPath,
      statePath,
      keepReview: options.keepReview,
    });
    finalisePassingReport(report, passingSummary);
    await writeSafeReport(reportPath, report);

    console.log("[PASS] 真实 provider 纵向验收已完成。");
    console.log(`可审计安全报告：${reportPath}`);
    console.log("包含本地会话凭据的临时状态文件已删除。");
    console.log(
      options.keepReview
        ? `人工核对文件按 --keep-review 保留：${reviewPath}`
        : "包含试卷文字的临时人工核对文件已删除。",
    );
  } catch (error) {
    await recordFailure(reportPath, report, error);
    throw error;
  }
}

class ApiClient {
  constructor(baseUrl, timeoutMs) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.cookie = "";
  }

  async json(path, { method = "GET", body } = {}) {
    const headers = new Headers({ Accept: "application/json" });
    if (this.cookie) headers.set("Cookie", this.cookie);
    let requestBody;
    if (body !== undefined) {
      headers.set("Content-Type", "application/json");
      requestBody = JSON.stringify(body);
    }
    return this.request(path, { method, headers, body: requestBody });
  }

  async form(path, form) {
    const headers = new Headers({ Accept: "application/json" });
    if (this.cookie) headers.set("Cookie", this.cookie);
    return this.request(path, { method: "POST", headers, body: form });
  }

  async request(path, init) {
    let response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const code = error?.name === "TimeoutError" ? "request_timeout" : "service_unreachable";
      throw new AcceptanceError(code, "无法完成本地服务请求，请确认网站仍在运行。", {
        outcome: "NO_GO",
      });
    }
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) this.cookie = setCookie.split(";", 1)[0];
    const raw = await response.text();
    let data = {};
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = { invalidJson: true };
      }
    }
    return { status: response.status, data };
  }
}

async function submitAttempt(client, label, attempt, report) {
  const step = await timedStep(label, () =>
    client.json("/api/practice/attempts", {
      method: "POST",
      body: {
        questionId: attempt.questionId,
        pathKey: "高三:gaokao:math",
        answer: attempt.answer,
        reasoning: attempt.reasoning,
        hintLevel: attempt.hintLevel,
        durationSeconds: attempt.durationSeconds,
      },
    }),
  );
  expectHttp(step.value, 201, `${label}_failed`, `${label === "retest" ? "再测" : "专项练习"}写入失败`);
  const attemptId = internalId(step.value.data?.attemptId, `${label}AttemptId`);
  if (typeof step.value.data?.result?.isCorrect !== "boolean") {
    throw new AcceptanceError(`${label}_result_invalid`, "练习接口没有返回真实判定结果。", {
      outcome: "NO_GO",
    });
  }
  addStep(report, step, {
    status: "persisted",
    attemptId,
    questionId: attempt.questionId,
    isCorrect: step.value.data.result.isCorrect,
    completionMode: step.value.data.result.completionMode,
    hintLevel: attempt.hintLevel,
    durationSeconds: attempt.durationSeconds,
  });
  return { attemptId, isCorrect: step.value.data.result.isCorrect };
}

function validateExtraction(data, paperId) {
  if (
    data?.paperId !== paperId ||
    data?.status !== "extracted" ||
    !Number.isInteger(data?.parseVersion) ||
    data.parseVersion < 1 ||
    !Array.isArray(data?.items) ||
    data.items.length === 0
  ) {
    throw new AcceptanceError("extraction_contract_invalid", "解析接口返回结构无效或没有题目。", {
      outcome: "NO_GO",
    });
  }
  const provenance = provenanceEvidence(data.provenance, "extraction");
  const items = data.items.map((item) => {
    internalId(item?.id, "itemId");
    requiredText(item?.questionNumber, 80, "questionNumber");
    requiredText(item?.promptText, 16_000, "promptText");
    return item;
  });
  return { ...data, items, provenance };
}

function validateAnalysis(data, paperId) {
  const analysis = data?.analysis;
  if (
    analysis?.paperId !== paperId ||
    analysis?.status !== "succeeded" ||
    !analysis?.result ||
    typeof analysis.result !== "object" ||
    !Array.isArray(analysis.result.findings) ||
    !Array.isArray(analysis.result.nextSteps)
  ) {
    throw new AcceptanceError("analysis_contract_invalid", "分析接口没有返回有效的结构化证据报告。", {
      outcome: "NO_GO",
    });
  }
  const id = internalId(analysis.id, "analysisId");
  const provenance = provenanceEvidence(analysis.provenance, "analysis");
  if (analysis.result.findings.length === 0 || analysis.result.nextSteps.length === 0) {
    throw new AcceptanceError(
      "analysis_evidence_missing",
      "真实分析没有返回可追踪诊断或下一步行动。",
      { outcome: "NO_GO" },
    );
  }
  const findingKeys = new Set();
  for (const finding of analysis.result.findings) {
    if (
      !finding ||
      typeof finding !== "object" ||
      typeof finding.key !== "string" ||
      !finding.key ||
      findingKeys.has(finding.key) ||
      !Array.isArray(finding.evidenceRefs) ||
      finding.evidenceRefs.length === 0 ||
      finding.evidenceRefs.some(
        (reference) =>
          !reference ||
          typeof reference !== "object" ||
          typeof reference.itemId !== "string" ||
          !reference.itemId ||
          typeof reference.questionNumber !== "string" ||
          !reference.questionNumber ||
          typeof reference.field !== "string" ||
          !reference.field ||
          typeof reference.quote !== "string" ||
          !reference.quote,
      )
    ) {
      throw new AcceptanceError(
        "analysis_evidence_invalid",
        "真实分析存在没有题目证据引用的诊断项。",
        { outcome: "NO_GO" },
      );
    }
    findingKeys.add(finding.key);
  }
  for (const nextStep of analysis.result.nextSteps) {
    if (
      !nextStep ||
      typeof nextStep !== "object" ||
      !Array.isArray(nextStep.sourceFindingKeys) ||
      nextStep.sourceFindingKeys.length === 0 ||
      nextStep.sourceFindingKeys.some((key) => !findingKeys.has(key))
    ) {
      throw new AcceptanceError(
        "analysis_next_step_unlinked",
        "分析下一步行动没有完整关联到诊断证据。",
        { outcome: "NO_GO" },
      );
    }
  }
  return {
    id,
    status: analysis.status,
    findingCount: analysis.result.findings.length,
    evidenceBackedFindingCount: analysis.result.findings.length,
    nextStepCount: analysis.result.nextSteps.length,
    linkedNextStepCount: analysis.result.nextSteps.length,
    provenance,
  };
}

function validatePlan(plan, expectedStatus) {
  if (
    !plan ||
    plan.status !== expectedStatus ||
    !Number.isInteger(plan.version) ||
    !Array.isArray(plan.items) ||
    plan.items.length === 0
  ) {
    throw new AcceptanceError("study_plan_contract_invalid", "补弱计划状态或结构无效。", {
      outcome: "NO_GO",
    });
  }
  if (
    plan.items.some(
      (item) => !Array.isArray(item?.sourceFindingKeys) || item.sourceFindingKeys.length === 0,
    )
  ) {
    throw new AcceptanceError(
      "study_plan_evidence_missing",
      "补弱计划存在没有关联诊断来源的任务。",
      { outcome: "NO_GO" },
    );
  }
  return { ...plan, id: internalId(plan.id, "planId") };
}

export function validateLearningRecords(records, expected) {
  if (!Array.isArray(records)) {
    throw new AcceptanceError("learning_archive_contract_invalid", "学习档案返回结构无效。", {
      outcome: "NO_GO",
    });
  }
  const requiredRecords = [
    ["paper.upload", expected.paperId, expected.paperId],
    ["paper.extract", expected.paperId, expected.paperId],
    ["paper.parse.confirm", expected.paperId, expected.paperId],
    ["paper.analyze", expected.paperId, expected.analysisId],
    ["study_plan.create", expected.paperId, expected.planId],
    ["study_plan.activate", expected.paperId, expected.planId],
  ];
  const missingRecords = requiredRecords.filter(
    ([type, paperId, resourceId]) =>
      !records.some(
        (record) =>
          record?.type === type &&
          record?.paperId === paperId &&
          record?.resourceId === resourceId,
      ),
  );
  const completedPlanItem = records.some(
    (record) =>
      record?.type === "study_plan.item.complete" &&
      record?.paperId === expected.paperId &&
      record?.planId === expected.planId &&
      record?.resourceId === expected.planItemId,
  );
  const practiceAttempt = records.some(
    (record) =>
      record?.type === "practice.attempt" &&
      record?.id === expected.practiceAttemptId &&
      record?.resourceId === expected.practiceQuestionId,
  );
  const retestAttempt = records.some(
    (record) =>
      record?.type === "practice.attempt" &&
      record?.id === expected.retestAttemptId &&
      record?.resourceId === expected.retestQuestionId,
  );
  if (
    missingRecords.length ||
    !completedPlanItem ||
    !practiceAttempt ||
    !retestAttempt
  ) {
    throw new AcceptanceError("learning_archive_incomplete", "学习档案缺少本次真实工作流记录。", {
      outcome: "NO_GO",
    });
  }
  return {
    recordCount: records.length,
    requiredRecordCount: requiredRecords.length + 3,
    observedTypes: [...new Set(records.map((record) => record?.type).filter(Boolean))].sort(),
  };
}

export function validateTutor(data, expected) {
  const feedback = data?.feedback;
  const sourceRefs = data?.provenance?.sourceRefs;
  if (!feedback || typeof feedback !== "object" || Array.isArray(feedback)) {
    throw new AcceptanceError("tutor_contract_invalid", "AI 助教没有返回结构化反馈。", {
      outcome: "NO_GO",
    });
  }
  if (!Array.isArray(sourceRefs)) {
    throw new AcceptanceError("tutor_sources_missing", "AI 助教没有返回受控上下文来源。", {
      outcome: "NO_GO",
    });
  }
  const expectedSources = [
    ["paper", expected.paperId],
    ["analysis", expected.analysisId],
    ["plan", expected.planId],
  ];
  for (const [type, id] of expectedSources) {
    if (!sourceRefs.some((source) => source?.type === type && source?.id === id)) {
      throw new AcceptanceError("tutor_sources_incomplete", `AI 助教缺少 ${type} 上下文。`, {
        outcome: "NO_GO",
      });
    }
  }
  const runId = internalId(data.runId, "tutorRunId");
  return {
    runId,
    feedbackShape: Object.keys(feedback).sort(),
    sourceTypes: sourceRefs.map((source) => source.type).sort(),
    provenance: provenanceEvidence({ ...data.provenance, runId }, "tutor"),
  };
}

function validateReadback(value, expected) {
  expectHttp(value.parse, 200, "parse_readback_failed", "确认版本读取失败");
  expectHttp(value.analyses, 200, "analysis_readback_failed", "分析报告读取失败");
  expectHttp(value.persistedPlan, 200, "plan_readback_failed", "补弱计划读取失败");
  if (
    value.parse.data?.paperId !== expected.paperId ||
    value.parse.data?.currentParseVersion !== expected.parseVersion ||
    value.parse.data?.parse?.reviewStatus !== "confirmed" ||
    !value.analyses.data?.analyses?.some(
      (analysis) => analysis?.id === expected.analysisId && analysis?.status === "succeeded",
    ) ||
    value.persistedPlan.data?.plan?.id !== expected.planId ||
    !["active", "completed"].includes(value.persistedPlan.data?.plan?.status) ||
    !value.persistedPlan.data?.plan?.items?.some(
      (item) => item?.id === expected.planItemId && item?.status === "completed",
    )
  ) {
    throw new AcceptanceError("persistent_readback_invalid", "纵向结果没有从数据库完整读回。", {
      outcome: "NO_GO",
    });
  }
}

export function findReusableWorkflow(report) {
  const steps = Array.isArray(report?.steps) ? report.steps : [];
  const requiredSequence = [
    ["paper_analysis", 201],
    ["study_plan_activate", 200],
    ["practice", 201],
    ["study_plan_item_complete", 200],
    ["retest", 201],
    ["learning_archive", 200],
  ];
  const workflowStepNames = new Set(requiredSequence.map(([name]) => name));
  const archiveIndex = steps.findLastIndex((step) => step?.name === "learning_archive");
  if (archiveIndex < 0) {
    if (steps.some((step) => workflowStepNames.has(step?.name))) {
      throw invalidWorkflowCheckpoint();
    }
    return null;
  }
  if (
    steps
      .slice(archiveIndex + 1)
      .some((step) => workflowStepNames.has(step?.name))
  ) {
    throw invalidWorkflowCheckpoint();
  }

  const matched = new Map();
  let cursor = archiveIndex + 1;
  for (let requirementIndex = requiredSequence.length - 1; requirementIndex >= 0; requirementIndex -= 1) {
    const [name, expectedStatus] = requiredSequence[requirementIndex];
    let index = cursor - 1;
    while (index >= 0 && steps[index]?.name !== name) index -= 1;
    const step = index >= 0 ? steps[index] : null;
    if (
      !step ||
      step.httpStatus !== expectedStatus ||
      !step.evidence ||
      typeof step.evidence !== "object"
    ) {
      throw invalidWorkflowCheckpoint();
    }
    matched.set(name, step.evidence);
    cursor = index;
  }

  const analysisEvidence = matched.get("paper_analysis");
  const planEvidence = matched.get("study_plan_activate");
  const planItemEvidence = matched.get("study_plan_item_complete");
  const practiceEvidence = matched.get("practice");
  const retestEvidence = matched.get("retest");
  const archiveEvidence = matched.get("learning_archive");
  let analysisId;
  let planId;
  let planItemId;
  let practiceAttemptId;
  let retestAttemptId;
  try {
    analysisId = internalId(analysisEvidence.analysisId, "analysisId");
    planId = internalId(planEvidence.planId, "planId");
    planItemId = internalId(planItemEvidence.planItemId, "planItemId");
    practiceAttemptId = internalId(practiceEvidence.attemptId, "practiceAttemptId");
    retestAttemptId = internalId(retestEvidence.attemptId, "retestAttemptId");
  } catch {
    throw invalidWorkflowCheckpoint();
  }
  if (
    archiveEvidence.status !== "persisted" ||
    planItemEvidence.planId !== planId ||
    practiceAttemptId === retestAttemptId ||
    !analysisEvidence.provenance?.provider ||
    !analysisEvidence.provenance?.model
  ) {
    throw invalidWorkflowCheckpoint();
  }
  return {
    analysis: {
      id: analysisId,
      provenance: analysisEvidence.provenance,
    },
    activePlan: {
      id: planId,
    },
    completedPlanItemId: planItemId,
    practice: {
      attemptId: practiceAttemptId,
    },
    retest: {
      attemptId: retestAttemptId,
    },
  };
}

function invalidWorkflowCheckpoint() {
  return new AcceptanceError(
    "workflow_checkpoint_invalid",
    "已有纵向工作流检查点不完整或身份不一致；为避免重复写入，工具拒绝自动重放。",
    { outcome: "NO_GO" },
  );
}

function selectPracticeQuestions(questions) {
  if (!Array.isArray(questions)) {
    throw new AcceptanceError("catalog_contract_invalid", "审核题库没有返回题目列表。", {
      outcome: "NO_GO",
    });
  }
  const usable = questions.filter(
    (question) =>
      question &&
      typeof question.id === "string" &&
      typeof question.prompt === "string" &&
      typeof question.optionsJson === "string",
  );
  if (usable.length < 2) {
    throw new AcceptanceError("practice_content_missing", "至少需要两道不同的已审核数学题完成练习与再测。", {
      outcome: "NO_GO",
    });
  }
  const retest = usable.find((question) => /retest/i.test(question.id)) ?? usable[1];
  const practice = usable.find((question) => question.id !== retest.id) ?? usable[0];
  return [practice, retest].map((question) => ({
    id: question.id,
    prompt: question.prompt,
    options: safeJsonArray(question.optionsJson),
    version: question.version,
  }));
}

function editableAttempt(question) {
  return {
    questionId: question.id,
    contentVersion: question.version,
    prompt: question.prompt,
    options: question.options,
    answer: "",
    reasoning: "",
    hintLevel: 0,
    durationSeconds: 0,
  };
}

function validatedAttempt(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalidReview(`${label}格式无效。`);
  }
  return {
    questionId: internalId(value.questionId, `${label} questionId`),
    answer: requiredText(value.answer, 80, `${label} answer`),
    reasoning: requiredText(value.reasoning, 1_200, `${label} reasoning`, 3),
    hintLevel: integer(value.hintLevel, 0, 3, `${label} hintLevel`),
    durationSeconds: integer(value.durationSeconds, 1, 7_200, `${label} durationSeconds`),
  };
}

async function loadLocalFiles(paths) {
  const files = await Promise.all(
    paths.map(async (inputPath) => {
      const absolutePath = resolve(inputPath);
      const extension = extname(absolutePath).toLowerCase();
      const contentType = allowedExtensions.get(extension);
      if (!contentType) {
        throw new AcceptanceError(
          "unsupported_file",
          "存在不支持的文件类型；只接受 JPG、PNG、PDF。",
          { outcome: "INVALID_INPUT" },
        );
      }
      const metadata = await stat(absolutePath);
      if (!metadata.isFile() || metadata.size === 0) {
        throw new AcceptanceError("invalid_file", "试卷路径不是非空文件。", {
          outcome: "INVALID_INPUT",
        });
      }
      return {
        absolutePath,
        extension,
        contentType,
        byteSize: metadata.size,
      };
    }),
  );
  validateLocalFileBatch(files);
  return Promise.all(
    files.map(async (file) => {
      const bytes = await readFile(file.absolutePath);
      return {
        extension: file.extension,
        contentType: file.contentType,
        byteSize: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        bytes,
      };
    }),
  );
}

export function validateLocalFileBatch(files) {
  if (!Array.isArray(files) || files.length === 0 || files.length > maxAcceptedFiles) {
    throw new AcceptanceError(
      "too_many_files",
      `一次必须提供 1 到 ${maxAcceptedFiles} 个试卷文件。`,
      { outcome: "INVALID_INPUT" },
    );
  }
  let totalBytes = 0;
  for (const file of files) {
    if (
      !Number.isSafeInteger(file?.byteSize) ||
      file.byteSize <= 0 ||
      file.byteSize > maxAcceptedFileBytes
    ) {
      throw new AcceptanceError(
        "file_too_large",
        "单个试卷文件必须为非空且不超过 10 MB。",
        { outcome: "INVALID_INPUT" },
      );
    }
    totalBytes += file.byteSize;
  }
  if (totalBytes > maxAcceptedTotalBytes) {
    throw new AcceptanceError(
      "files_too_large",
      "本次试卷文件总量不能超过 40 MB。",
      { outcome: "INVALID_INPUT" },
    );
  }
  return { fileCount: files.length, totalBytes };
}

function provenanceEvidence(value, label) {
  if (
    !value ||
    value.aiGenerated !== true ||
    typeof value.provider !== "string" ||
    !value.provider ||
    typeof value.model !== "string" ||
    !value.model ||
    typeof value.promptVersion !== "string" ||
    !value.promptVersion ||
    typeof value.runId !== "string" ||
    !value.runId
  ) {
    throw new AcceptanceError(`${label}_provenance_invalid`, `${label} 缺少真实模型来源信息。`, {
      outcome: "NO_GO",
    });
  }
  return {
    aiGenerated: true,
    provider: value.provider,
    model: value.model,
    promptVersion: value.promptVersion,
    runId: value.runId,
  };
}

function validateState(state) {
  if (
    !state ||
    state.schemaVersion !== schemaVersion ||
    typeof state.runId !== "string" ||
    typeof state.baseUrl !== "string" ||
    typeof state.sessionCookie !== "string" ||
    !state.sessionCookie ||
    typeof state.paperId !== "string" ||
    !Number.isInteger(state.parseVersion) ||
    !Array.isArray(state.itemIds) ||
    state.itemIds.length === 0
  ) {
    throw new AcceptanceError("state_invalid", "状态文件无效或不完整。", {
      outcome: "INVALID_INPUT",
    });
  }
  validateBaseUrl(state.baseUrl);
  validateRunId(state.runId);
}

export function resolveManagedRunPaths(statePath, state) {
  const { runDirectory, runId } = resolveManagedStateLocation(statePath);
  const expectedRunId = validateRunId(state?.runId ?? "");
  if (runId !== expectedRunId) {
    throw new AcceptanceError(
      "state_path_unmanaged",
      "状态文件必须位于本工具创建的 outputs/live-acceptance/<run-id>/state.json。",
      { outcome: "INVALID_INPUT" },
    );
  }

  const reportPath = resolve(runDirectory, "report.json");
  const reviewPath = resolve(runDirectory, "review.json");
  const recordedReportPath = state.paths?.report;
  const recordedReviewPath = state.paths?.review;
  if (
    (recordedReportPath && resolve(recordedReportPath) !== reportPath) ||
    (recordedReviewPath && resolve(recordedReviewPath) !== reviewPath)
  ) {
    throw new AcceptanceError(
      "state_paths_mismatch",
      "状态文件中的报告或人工核对路径已被修改；工具拒绝读写受管目录之外的文件。",
      { outcome: "INVALID_INPUT" },
    );
  }
  return { runDirectory, reportPath, reviewPath };
}

function resolveManagedStateLocation(statePath) {
  const absoluteStatePath = resolve(statePath);
  const runDirectory = dirname(absoluteStatePath);
  const runRelativePath = relative(defaultOutputRoot, runDirectory);
  const pathSegments = runRelativePath.split(sep).filter(Boolean);
  const isDirectManagedRun =
    basename(absoluteStatePath) === "state.json" &&
    pathSegments.length === 1 &&
    !runRelativePath.startsWith(`..${sep}`) &&
    runRelativePath !== "..";
  if (!isDirectManagedRun) {
    throw new AcceptanceError(
      "state_path_unmanaged",
      "状态文件必须位于本工具创建的 outputs/live-acceptance/<run-id>/state.json。",
      { outcome: "INVALID_INPUT" },
    );
  }
  return {
    absoluteStatePath,
    runDirectory,
    runId: validateRunId(pathSegments[0]),
  };
}

export async function assertManagedStateFile(statePath) {
  const location = resolveManagedStateLocation(statePath);
  await assertManagedRunDirectory(location.runDirectory, location.runId);
  await assertManagedRegularFile(location.absoluteStatePath, "state_file_unsafe");
  return location;
}

async function createPrivateRunDirectory(runDirectory, runId) {
  await mkdir(defaultOutputRoot, { recursive: true, mode: 0o700 });
  await assertManagedOutputRoot();
  try {
    await mkdir(runDirectory, { recursive: false, mode: 0o700 });
  } catch (error) {
    if (error?.code === "EEXIST") {
      throw new AcceptanceError(
        "run_directory_exists",
        "验收运行目录已经存在；工具拒绝复用，避免覆盖或跟随目录联接。",
        { outcome: "INVALID_INPUT" },
      );
    }
    throw error;
  }
  await assertManagedRunDirectory(runDirectory, runId);
}

async function assertManagedOutputRoot() {
  for (const directory of [dirname(defaultOutputRoot), defaultOutputRoot]) {
    const metadata = await lstat(directory);
    if (!metadata.isDirectory() || metadata.isSymbolicLink()) {
      throw unsafeManagedPath("run_directory_unsafe");
    }
  }
}

async function assertManagedRunDirectory(runDirectory, runId) {
  await assertManagedOutputRoot();
  const metadata = await lstat(runDirectory);
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) {
    throw unsafeManagedPath("run_directory_unsafe");
  }
  const [rootRealPath, runRealPath] = await Promise.all([
    realpath(defaultOutputRoot),
    realpath(runDirectory),
  ]);
  if (
    comparablePath(dirname(runRealPath)) !== comparablePath(rootRealPath) ||
    basename(runRealPath) !== runId
  ) {
    throw unsafeManagedPath("run_directory_unsafe");
  }
}

async function assertManagedRunArtifacts(paths, runId) {
  await assertManagedRunDirectory(paths.runDirectory, runId);
  await Promise.all([
    assertManagedRegularFile(paths.statePath, "state_file_unsafe"),
    assertManagedRegularFile(paths.reviewPath, "review_file_unsafe"),
    assertManagedRegularFile(paths.reportPath, "report_file_unsafe"),
  ]);
}

async function assertManagedRegularFile(path, code, { optional = false } = {}) {
  let metadata;
  try {
    metadata = await lstat(path);
  } catch (error) {
    if (optional && error?.code === "ENOENT") return;
    throw unsafeManagedPath(code);
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw unsafeManagedPath(code);
}

function unsafeManagedPath(code) {
  return new AcceptanceError(
    code,
    "验收私有文件路径缺失、不是普通文件，或经过软链接/目录联接；工具已拒绝访问。",
    { outcome: "NO_GO" },
  );
}

function comparablePath(path) {
  const resolvedPath = resolve(path);
  return process.platform === "win32" ? resolvedPath.toLowerCase() : resolvedPath;
}

function validateBaseUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new AcceptanceError("base_url_invalid", "--base-url 必须是有效的 HTTP(S) 地址。", {
      outcome: "INVALID_INPUT",
    });
  }
  if (url.username || url.password || !["http:", "https:"].includes(url.protocol)) {
    throw new AcceptanceError("base_url_invalid", "base URL 不得包含账号密码，且只能使用 HTTP(S)。", {
      outcome: "INVALID_INPUT",
    });
  }
  const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
  if (url.protocol !== "https:" && !localHosts.has(url.hostname)) {
    throw new AcceptanceError("insecure_base_url", "非本机地址必须使用 HTTPS。", {
      outcome: "INVALID_INPUT",
    });
  }
  url.pathname = url.pathname.replace(/\/$/, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

function validateRunId(value) {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(value)) {
    throw new AcceptanceError("run_id_invalid", "--run-id 格式无效。", {
      outcome: "INVALID_INPUT",
    });
  }
  return value;
}

function createRunId() {
  return `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
}

function newReport(runId, baseUrl, phase) {
  return {
    schemaVersion,
    runId,
    phase,
    outcome: "RUNNING",
    startedAt: new Date().toISOString(),
    target: { baseUrl },
    files: [],
    steps: [],
    assertions: [],
  };
}

async function readExistingReport(reportPath, state) {
  let raw;
  try {
    raw = await readFile(reportPath, "utf8");
  } catch {
    throw new AcceptanceError(
      "report_unavailable",
      "已有验收状态缺少对应安全报告；为避免重复业务写入，工具拒绝继续。",
      { outcome: "NO_GO" },
    );
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new AcceptanceError(
      "report_invalid",
      "已有安全报告不是有效 JSON；为避免重复业务写入，工具拒绝继续。",
      { outcome: "NO_GO" },
    );
  }
  return validateExistingReport(value, state);
}

export function validateExistingReport(value, state) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    value.schemaVersion !== schemaVersion ||
    value.runId !== state.runId ||
    value.target?.baseUrl !== state.baseUrl ||
    !Array.isArray(value.steps) ||
    !Array.isArray(value.assertions) ||
    safeReportContainsPrivateContent(value) ||
    !hasValidPersistedReportState(value) ||
    !hasTrustedPreparePrefix(value, state)
  ) {
    throw new AcceptanceError(
      "report_invalid",
      "已有安全报告损坏、身份不匹配或含禁止内容；为避免重复业务写入，工具拒绝继续。",
      { outcome: "NO_GO" },
    );
  }
  return value;
}

function hasValidPersistedReportState(report) {
  if (report.phase === "prepare") {
    return (
      report.outcome === "NEEDS_HUMAN_CONFIRMATION" &&
      report.nextAction?.status === "human_review_required" &&
      !Object.hasOwn(report, "failure")
    );
  }
  return (
    report.phase === "continue" &&
    ["INVALID_INPUT", "NEEDS_HUMAN_CONFIRMATION", "NO_GO"].includes(report.outcome) &&
    typeof report.failure?.code === "string" &&
    typeof report.failure?.message === "string"
  );
}

function hasTrustedPreparePrefix(report, state) {
  if (
    !Array.isArray(state.itemIds) ||
    state.itemIds.length === 0 ||
    !Array.isArray(state.files) ||
    state.files.length === 0 ||
    JSON.stringify(report.files) !== JSON.stringify(state.files)
  ) {
    return false;
  }
  const requirements = [
    ["health", 200],
    ["student_session", 200],
    ["catalog", 200],
    ["paper_upload", 201],
    ["paper_extract", 200],
  ];
  const matched = new Map();
  let cursor = 0;
  for (const [name, status] of requirements) {
    const relativeIndex = report.steps
      .slice(cursor)
      .findIndex((step) => step?.name === name);
    if (relativeIndex < 0) return false;
    const step = report.steps[cursor + relativeIndex];
    if (step.httpStatus !== status || !step.evidence || typeof step.evidence !== "object") {
      return false;
    }
    matched.set(name, step.evidence);
    cursor += relativeIndex + 1;
  }
  const health = matched.get("health");
  const studentSession = matched.get("student_session");
  const catalog = matched.get("catalog");
  const upload = matched.get("paper_upload");
  const extraction = matched.get("paper_extract");
  const extractionProvenance = state.extractionProvenance;
  if (
    health.status !== "ready" &&
    health.status !== "configured"
  ) {
    return false;
  }
  if (
    studentSession.status !== "ready" ||
    catalog.status !== "ready" ||
    !Array.isArray(catalog.selectedQuestionIds) ||
    catalog.selectedQuestionIds.length < 2 ||
    upload.paperId !== state.paperId ||
    upload.assetCount !== state.files.length ||
    extraction.paperId !== state.paperId ||
    extraction.parseVersion !== state.parseVersion ||
    extraction.itemCount !== state.itemIds.length ||
    !sameProvenance(extraction.provenance, extractionProvenance)
  ) {
    return false;
  }
  const assertion = (name, predicate = () => true) =>
    report.assertions.some(
      (item) => item?.name === name && item?.passed === true && predicate(item.evidence ?? {}),
    );
  return (
    assertion("real_provider_configured") &&
    assertion(
      "accepted_files_are_supported",
      (evidence) => evidence.assetCount === state.files.length,
    ) &&
    assertion("real_extraction_succeeded", (evidence) =>
      sameProvenance(
        {
          provider: evidence.provider,
          model: evidence.model,
          runId: evidence.requestId,
        },
        extractionProvenance,
      ),
    ) &&
    assertion(
      "extraction_returned_items",
      (evidence) => evidence.itemCount === state.itemIds.length,
    ) &&
    assertion("safe_report_excludes_paper_content")
  );
}

function sameProvenance(left, right) {
  return (
    left &&
    right &&
    typeof left.provider === "string" &&
    left.provider === right.provider &&
    typeof left.model === "string" &&
    left.model === right.model &&
    typeof left.runId === "string" &&
    left.runId === right.runId
  );
}

async function timedStep(name, operation) {
  const startedAt = new Date();
  const started = Date.now();
  const value = await operation();
  return {
    name,
    startedAt: startedAt.toISOString(),
    completedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    value,
  };
}

function addStep(report, step, evidence) {
  report.steps.push({
    name: step.name,
    startedAt: step.startedAt,
    completedAt: step.completedAt,
    durationMs: step.durationMs,
    httpStatus: step.value?.status ?? null,
    evidence,
  });
}

function addAssertion(report, name, passed, evidence = undefined) {
  report.assertions.push({ name, passed: Boolean(passed), ...(evidence ? { evidence } : {}) });
  if (!passed) {
    throw new AcceptanceError("assertion_failed", `验收断言失败：${name}`, {
      outcome: "NO_GO",
    });
  }
}

async function recordFailure(reportPath, report, error) {
  const failure = normalizeFailure(error);
  report.outcome = failure.outcome;
  report.finishedAt = new Date().toISOString();
  report.failure = {
    code: failure.code,
    status: failure.status,
    message: failure.message,
  };
  try {
    addAssertion(report, "safe_report_excludes_paper_content", true);
    await writeSafeReport(reportPath, report);
  } catch {
    // Preserve the original acceptance failure.
  }
}

export function finalisePassingReport(
  report,
  summary,
  finishedAt = new Date().toISOString(),
) {
  report.outcome = "PASS";
  report.finishedAt = finishedAt;
  report.summary = summary;
  delete report.failure;
  delete report.nextAction;
  return report;
}

export async function cleanupCompletedRun(
  { reviewPath, statePath, keepReview = false },
  removeFile = removeManagedPrivateFile,
) {
  if (!keepReview) await removeFile(reviewPath);
  await removeFile(statePath);
}

async function writeSafeReport(path, report) {
  if (safeReportContainsPrivateContent(report)) {
    throw new AcceptanceError(
      "unsafe_report",
      "安全报告包含禁止持久化的试卷文字、会话凭据或密钥字段。",
      { outcome: "NO_GO" },
    );
  }
  await writePrivateJson(path, report);
}

async function writePrivateJson(path, value) {
  const absolutePath = resolve(path);
  const runDirectory = dirname(absolutePath);
  const runId = validateRunId(basename(runDirectory));
  if (!["report.json", "review.json", "state.json"].includes(basename(absolutePath))) {
    throw unsafeManagedPath("private_file_path_unsafe");
  }
  await assertManagedRunDirectory(runDirectory, runId);
  await assertManagedRegularFile(absolutePath, "private_file_path_unsafe", { optional: true });
  const temporary = resolve(
    runDirectory,
    `.${basename(absolutePath)}.${process.pid}.${randomUUID()}.tmp`,
  );
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    await assertManagedRunDirectory(runDirectory, runId);
    await assertManagedRegularFile(absolutePath, "private_file_path_unsafe", {
      optional: true,
    });
    await rename(temporary, absolutePath);
  } finally {
    await rm(temporary, { force: true });
  }
  try {
    await chmod(absolutePath, 0o600);
  } catch {
    // Windows does not implement POSIX modes; the ignored local directory remains private.
  }
}

async function removeManagedPrivateFile(path) {
  const absolutePath = resolve(path);
  const runDirectory = dirname(absolutePath);
  const runId = validateRunId(basename(runDirectory));
  await assertManagedRunDirectory(runDirectory, runId);
  await assertManagedRegularFile(absolutePath, "private_file_path_unsafe", { optional: true });
  await rm(absolutePath, { force: true });
}

function expectHttp(result, expected, code, label) {
  if (result?.status !== expected) {
    const upstreamCode =
      typeof result?.data?.code === "string" ? `（${safeText(result.data.code)}）` : "";
    throw new AcceptanceError(
      code,
      `${label}：HTTP ${safeText(result?.status)}${upstreamCode}。`,
      { status: result?.status ?? null, outcome: "NO_GO" },
    );
  }
}

function normalizeFailure(error) {
  if (error instanceof AcceptanceError) return error;
  if (error instanceof SyntaxError) {
    return new AcceptanceError("json_invalid", "本地状态或核对文件不是有效 JSON。", {
      outcome: "INVALID_INPUT",
    });
  }
  return new AcceptanceError("unexpected_failure", "真实纵向验收遇到未预期错误。", {
    outcome: "NO_GO",
  });
}

function internalId(value, label) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{8,160}$/.test(value)) {
    throw new AcceptanceError("contract_id_invalid", `${label} 缺失或格式无效。`, {
      outcome: "NO_GO",
    });
  }
  return value;
}

function requiredText(value, maximum, label, minimum = 1) {
  if (typeof value !== "string") throw invalidReview(`${label} 必须是字符串。`);
  const text = value.trim();
  if (text.length < minimum || text.length > maximum) {
    throw invalidReview(`${label} 长度无效。`);
  }
  return text;
}

function nullableText(value, maximum, label) {
  if (value === null) return null;
  return requiredText(value, maximum, label);
}

function nullableScore(value, label) {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1_000 ||
    Math.round(value * 100) !== value * 100
  ) {
    throw invalidReview(`${label} 必须是最多两位小数的有效分数或 null。`);
  }
  return value;
}

function nullableInteger(value, minimum, maximum, label) {
  if (value === null) return null;
  return integer(value, minimum, maximum, label);
}

function integer(value, minimum, maximum, label) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw invalidReview(`${label} 必须是 ${minimum}-${maximum} 的整数。`);
  }
  return value;
}

function invalidReview(message) {
  return new AcceptanceError("review_invalid", message, { outcome: "INVALID_INPUT" });
}

function numberOption(value, fallback) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1_000 || parsed > 600_000) {
    throw new AcceptanceError("timeout_invalid", "--timeout-ms 必须是 1000-600000 的整数。", {
      outcome: "INVALID_INPUT",
    });
  }
  return parsed;
}

function uniqueProviderModels(steps) {
  const values = steps
    .map((step) => step?.evidence?.provenance)
    .filter((value) => value?.provider && value?.model)
    .map((value) => `${value.provider}:${value.model}`);
  return [...new Set(values)].sort();
}

function safeJsonArray(value) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeText(value) {
  return String(value ?? "unknown")
    .replace(/(?:Bearer\s+)?[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{8,}/gi, "[REDACTED]")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 200);
}

function containsObviousDirectIdentifier(value) {
  return (
    /(?:^|\D)1[3-9]\d{9}(?:\D|$)/.test(value) ||
    /(?:^|\D)\d{17}[\dXx](?:\D|$)/.test(value) ||
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value)
  );
}

function toCamel(value) {
  return value.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function printHelp() {
  console.log(`真实 provider 两阶段纵向验收

准备阶段（真实上传与真实解析）：
  npm run accept:live -- prepare --base-url http://127.0.0.1:8788 --file "D:\\试卷\\匿名试卷.pdf" --privacy-accepted

人工核对 review.json、填写真实练习和再测作答后：
  npm run accept:live -- continue --state "outputs\\live-acceptance\\<run-id>\\state.json"

可选：prepare 支持多次 --file，以及 --title、--exam-year、--paper-type、--total-score、--exam-date。
continue 成功后默认删除包含试卷文字的 review.json；仅调试时可添加 --keep-review。
真实密钥缺失或模型未配置时会安全 NO-GO，不上传文件、不生成模拟结果。`);
}

const isMain =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) await main();
