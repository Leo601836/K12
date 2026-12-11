import { spawn } from "node:child_process";
import { once } from "node:events";
import { readdir } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const port = 9_700 + (process.pid % 200);
const baseUrl = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  LLM_API_KEY: "",
  OPENAI_API_KEY: "",
  LLM_MODEL: "",
  PAPER_VISION_API_KEY: "",
  PAPER_VISION_MODEL: "",
  LLM_RATE_LIMIT_SALT: "e2e-only-rate-limit-salt-32-characters-minimum",
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
  ZHIJING_TEST_RUNTIME_VARS: "1",
  WRANGLER_WRITE_LOGS: "false",
  WRANGLER_LOG_PATH: resolve(".wrangler/logs"),
  XDG_CONFIG_HOME: resolve(".wrangler/xdg-e2e-test"),
  MINIFLARE_REGISTRY_PATH: resolve(".wrangler/registry-e2e-test"),
};
const child = spawn(
  process.execPath,
  ["scripts/run-vinext.mjs", "start", "--port", String(port)],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);

let output = "";
const appendOutput = (chunk) => {
  output = `${output}${chunk.toString()}`.slice(-60_000);
};
child.stdout.on("data", appendOutput);
child.stderr.on("data", appendOutput);

try {
  await waitForHealth(child, `${baseUrl}/api/health`, 45_000);
  await runScenario();
  console.log("Full-stack D1 teacher/student/school E2E test passed.");
} catch (error) {
  if (output) console.error(output);
  throw error;
} finally {
  if (child.exitCode === null) child.kill();
  await Promise.race([once(child, "exit"), delay(3_000)]);
}

async function runScenario() {
  const teacher = { cookie: "" };
  const student = { cookie: "" };
  const suffix = `${Date.now()}-${process.pid}`;

  const health = await api("/api/health");
  assert(health.status === 200, "database health must be reachable");
  assert(health.data.database === "ready", "D1 must report ready");
  assert(health.data.storage === "configured", "private R2 storage must report configured");
  assert(health.data.llm === "not_configured", "LLM must fail closed in this test");
  assert(
    health.data.paperVision === "not_configured",
    "paper vision must fail closed in this test",
  );
  const gradingGate = await expectStatus(
    api(
      "/api/grading-context?region=" +
        encodeURIComponent("湖北") +
        "&subject=math&examYear=2026&gradeStage=g3",
    ),
    200,
    "approved-only grading context gate",
  );
  assert(
    gradingGate.data.context?.status === "insufficient_approved_profiles" &&
      gradingGate.data.context?.formalScoring === false &&
      !JSON.stringify(gradingGate.data).includes("grading-research-"),
    "staging-only national research candidates must never enter the product grading context",
  );
  const invalidGradingGrade = await api(
    "/api/grading-context?region=" +
      encodeURIComponent("湖北") +
      "&subject=math&examYear=2026&gradeStage=unknown",
  );
  assert(invalidGradingGrade.status === 400, "unknown grading stage must be rejected");

  await runPlatformScenario();

  const homepage = await fetch(`${baseUrl}/`);
  const homepageHtml = await homepage.text();
  assert(homepage.status === 200, "HTML entry must be reachable");
  assert(
    homepage.headers.get("content-security-policy")?.includes("default-src 'self'"),
    "HTML entry must include a Content-Security-Policy",
  );
  assert(homepage.headers.get("x-frame-options") === "DENY", "HTML entry must deny framing");
  assert(
    /<html[^>]+lang="zh-CN"/.test(homepageHtml),
    "HTML entry must render the Chinese application shell",
  );

  const teacherState = await api("/api/demo/state", { session: teacher });
  assert(teacherState.status === 200, "teacher session must be created");
  assert(teacherState.data.persistence === "d1", "session authority must be D1");
  await expectStatus(
    api("/api/demo/state", {
      method: "PATCH",
      session: teacher,
      body: {
        action: "profile",
        role: "teacher",
        onboardingCompleted: true,
      },
    }),
    200,
    "teacher profile",
  );

  const classResult = await expectStatus(
    api("/api/spaces", {
      method: "POST",
      session: teacher,
      body: { kind: "class", name: `E2E Function Class ${suffix}` },
    }),
    201,
    "class creation",
  );
  const classId = classResult.data.space?.id;
  assert(typeof classId === "string", "class id must be returned");

  const inviteResult = await expectStatus(
    api("/api/invites", {
      method: "POST",
      session: teacher,
      body: { spaceId: classId, maxUses: 2, expiresInHours: 2 },
    }),
    201,
    "invite creation",
  );
  const inviteCode = inviteResult.data.invite?.code;
  assert(typeof inviteCode === "string", "one-time invite code must be returned");

  await expectStatus(api("/api/demo/state", { session: student }), 200, "student session");
  const initialAnalysisQuota = await expectStatus(
    api("/api/ai/quota?action=ai.tutor", { session: student }),
    200,
    "initial analysis quota snapshot",
  );
  assert(
    initialAnalysisQuota.data.schemaVersion === "ai-local-quota-v1" &&
      initialAnalysisQuota.data.action === "paper.analysis" &&
      initialAnalysisQuota.data.scope === "anonymous_session" &&
      initialAnalysisQuota.data.unit === "local_attempt" &&
      initialAnalysisQuota.data.limitMode === "unlimited_local",
    "local quota endpoint must expose only the fixed unlimited paper.analysis test scope",
  );
  assert(
    initialAnalysisQuota.data.sessionDaily?.limit === null &&
      initialAnalysisQuota.data.sessionDaily?.used === null &&
      initialAnalysisQuota.data.sessionDaily?.remaining === null &&
      initialAnalysisQuota.data.sessionDaily?.resetAt === null &&
      initialAnalysisQuota.data.sessionDaily?.timezone === "Asia/Shanghai" &&
      initialAnalysisQuota.data.sessionMinute?.limit === null &&
      initialAnalysisQuota.data.sessionMinute?.used === null &&
      initialAnalysisQuota.data.sessionMinute?.remaining === null &&
      initialAnalysisQuota.data.sessionMinute?.resetAt === null &&
      initialAnalysisQuota.data.localEligibility?.eligibleAtSnapshot === true &&
      initialAnalysisQuota.data.localEligibility?.reason === "unlimited_local" &&
      initialAnalysisQuota.data.localEligibility?.retryAfterSeconds === null &&
      initialAnalysisQuota.data.sharedNetwork?.constrained === false,
    "loopback student sessions must expose an explicit unlimited-local snapshot",
  );
  assert(
    initialAnalysisQuota.data.provider?.remainingKnown === false &&
      !/subjectHash|tokenHash|ipHash|requestCount|rawCount/i.test(
        JSON.stringify(initialAnalysisQuota.data),
      ),
    "quota response must not claim provider balance or expose bucket identity/count internals",
  );
  assert(
    initialAnalysisQuota.headers.get("cache-control")?.includes("private") &&
      initialAnalysisQuota.headers.get("cache-control")?.includes("no-store") &&
      initialAnalysisQuota.headers.get("vary")?.toLowerCase().includes("cookie"),
    "session quota snapshot must be private, uncached, and vary by cookie",
  );
  const refreshedAnalysisQuota = await expectStatus(
    api("/api/ai/quota", { session: student }),
    200,
    "repeated read-only analysis quota snapshot",
  );
  assert(
    refreshedAnalysisQuota.data.limitMode === "unlimited_local" &&
      refreshedAnalysisQuota.data.sessionDaily?.used === null &&
      refreshedAnalysisQuota.data.sessionMinute?.used === null,
    "reading or refreshing an unlimited-local quota snapshot must not create usage",
  );
  const crossSiteQuota = await api("/api/ai/quota", {
    session: student,
    headers: { Origin: "https://attacker.example" },
  });
  assert(crossSiteQuota.status === 403, "cross-site quota reads must be rejected");
  await expectStatus(
    api("/api/demo/state", {
      method: "PATCH",
      session: student,
      body: {
        action: "profile",
        role: "student",
        onboardingCompleted: true,
      },
    }),
    200,
    "student profile",
  );
  await expectStatus(
    api("/api/demo/state", {
      method: "PATCH",
      session: student,
      body: { action: "profile", subject: "physics" },
    }),
    200,
    "student subject selection",
  );
  const subjectState = await expectStatus(
    api("/api/demo/state", { session: student }),
    200,
    "student subject readback",
  );
  assert(subjectState.data.state?.subject === "physics", "selected subject must persist in D1");
  const invalidSubject = await api("/api/demo/state", {
    method: "PATCH",
    session: student,
    body: { action: "profile", subject: "unknown-subject" },
  });
  assert(invalidSubject.status === 400, "unknown subjects must be rejected");
  await expectStatus(
    api("/api/demo/state", {
      method: "PATCH",
      session: student,
      body: { action: "profile", subject: "math" },
    }),
    200,
    "restore reviewed math subject",
  );

  const learningProgressPath =
    "/api/learning-paths/progress?grade=g1&track=gaokao&subject=math&region=" +
    encodeURIComponent("河南") +
    "&programStage=0";
  const initialLearningProgress = await expectStatus(
    api(learningProgressPath, { session: student }),
    200,
    "initial product learning progress",
  );
  assert(
    initialLearningProgress.data.progress?.stages?.[0]?.status === "available" &&
      initialLearningProgress.data.progress?.stages?.[1]?.status === "locked",
    "only the first product stage may be available initially",
  );
  const outOfOrderStage = await api("/api/learning-paths/progress", {
    method: "PATCH",
    session: student,
    body: {
      action: "complete_stage",
      grade: "g1",
      track: "gaokao",
      subject: "math",
      region: "河南",
      programStage: 0,
      stageId: "step-2",
      evidence: "尝试越级完成第二阶段，应当被服务端拒绝。",
    },
  });
  assert(outOfOrderStage.status === 409, "the server must reject stage skipping");
  const completedFirstStage = await expectStatus(
    api("/api/learning-paths/progress", {
      method: "PATCH",
      session: student,
      body: {
        action: "complete_stage",
        grade: "g1",
        track: "gaokao",
        subject: "math",
        region: "河南",
        programStage: 0,
        stageId: "step-1",
        evidence: "我完成了当前知识图谱检查，并记录了仍需补充的概念边界。",
      },
    }),
    200,
    "complete first product stage",
  );
  assert(
    completedFirstStage.data.progress?.stages?.[0]?.status === "completed" &&
      completedFirstStage.data.progress?.stages?.[1]?.status === "available" &&
      completedFirstStage.data.progress?.stages?.[2]?.status === "locked",
    "completing one stage must unlock exactly the next stage",
  );
  const persistedLearningProgress = await expectStatus(
    api(learningProgressPath, { session: student }),
    200,
    "persisted product learning progress",
  );
  assert(
    persistedLearningProgress.data.progress?.completedStageIds?.join(",") ===
      "step-1",
    "product stage progress must survive a fresh GET with the same session",
  );
  const isolatedLearningProgress = await expectStatus(
    api(learningProgressPath, { session: teacher }),
    200,
    "isolated product learning progress",
  );
  assert(
    isolatedLearningProgress.data.progress?.completedStageIds?.length === 0,
    "another anonymous session must not inherit product progress",
  );
  const duplicateCompletion = await expectStatus(
    api("/api/learning-paths/progress", {
      method: "PATCH",
      session: student,
      body: {
        action: "complete_stage",
        grade: "g1",
        track: "gaokao",
        subject: "math",
        region: "河南",
        programStage: 0,
        stageId: "step-1",
        evidence: "重复提交不应创建第二条阶段记录。",
      },
    }),
    200,
    "idempotent product stage completion",
  );
  assert(duplicateCompletion.data.idempotent === true, "duplicate completion must be idempotent");

  const paperForm = new FormData();
  paperForm.set("title", `E2E 匿名数学试卷 ${suffix}`);
  paperForm.set("grade", "高三");
  paperForm.set("track", "gaokao");
  paperForm.set("subject", "math");
  paperForm.set("region", "河南");
  paperForm.set("examYear", "2026");
  paperForm.set("paperType", "本地 E2E 测试材料");
  paperForm.set("totalScore", "150");
  paperForm.set("privacyAccepted", "true");
  paperForm.append(
    "files",
    new Blob(
      [
        Uint8Array.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
        ]),
      ],
      { type: "image/png" },
    ),
    "anonymous-paper.png",
  );
  const paperUpload = await expectStatus(
    formApi("/api/papers", paperForm, student),
    201,
    "private paper upload",
  );
  const paperId = paperUpload.data.paper?.id;
  assert(typeof paperId === "string", "paper upload must return an id");
  assert(paperUpload.data.paper?.status === "uploaded", "paper must be stored before analysis");
  const derivedProgressPath =
    "/api/learning-paths/progress?grade=g3&track=gaokao&subject=math&region=" +
    encodeURIComponent("河南") +
    "&programStage=2&paperId=" +
    encodeURIComponent(paperId);
  const paperDerivedProgress = await expectStatus(
    api(derivedProgressPath, { session: student }),
    200,
    "paper-derived product progress",
  );
  assert(
    paperDerivedProgress.data.progress?.completionPolicy === "derived_evidence" &&
      paperDerivedProgress.data.progress?.stages?.[0]?.status === "completed" &&
      paperDerivedProgress.data.progress?.stages?.[1]?.status === "available",
    "a real saved paper must complete only the paper stage and unlock analysis",
  );
  const forgedDerivedCompletion = await api("/api/learning-paths/progress", {
    method: "PATCH",
    session: student,
    body: {
      action: "complete_stage",
      grade: "g3",
      track: "gaokao",
      subject: "math",
      region: "河南",
      programStage: 2,
      stageId: "step-2",
      evidence: "不能用自述代替真实试卷分析证据。",
    },
  });
  assert(
    forgedDerivedCompletion.status === 409,
    "derived high-three stages must reject self-reported completion",
  );

  const paperList = await expectStatus(
    api("/api/papers", { session: student }),
    200,
    "paper list",
  );
  const uploadedPaper = paperList.data.papers?.find((paper) => paper.id === paperId);
  assert(uploadedPaper?.assets?.length === 1, "paper metadata must be persisted in D1");
  const paperAssetUrl = uploadedPaper.assets[0].url;
  const paperAsset = await fetch(`${baseUrl}${paperAssetUrl}`, {
    headers: { Cookie: student.cookie },
  });
  assert(paperAsset.status === 200, "private paper bytes must be readable by the owner");
  assert(
    paperAsset.headers.get("content-type") === "image/png",
    "paper bytes must preserve the verified content type",
  );
  assert((await paperAsset.arrayBuffer()).byteLength === 9, "paper bytes must round-trip through R2");

  const extractWithoutModel = await api(`/api/papers/${paperId}/extract`, {
    method: "POST",
    session: student,
  });
  assert(
    extractWithoutModel.status === 503,
    `paper extraction must fail closed without a real model: ${JSON.stringify(extractWithoutModel.data)}`,
  );
  assert(
    extractWithoutModel.data.code === "not_configured",
    `paper extraction must expose a stable missing-configuration code: ${JSON.stringify(extractWithoutModel.data)}`,
  );
  assert(
    !extractWithoutModel.data.items,
    "paper extraction must never fabricate items when the model is unavailable",
  );
  const extractionFailureState = await expectStatus(
    api(`/api/papers/${paperId}/extract`, { session: student }),
    200,
    "paper extraction failure readback",
  );
  assert(
    extractionFailureState.data.status === "extraction_failed" &&
      extractionFailureState.data.lastErrorCode === "not_configured",
    "paper extraction failures must remain visible and recoverable",
  );
  const analysisBeforeConfirmation = await api(`/api/papers/${paperId}/analysis`, {
    method: "POST",
    session: student,
  });
  assert(
    analysisBeforeConfirmation.status === 409 &&
      analysisBeforeConfirmation.data.code === "parse_not_confirmed",
    "analysis must require an explicitly confirmed parse",
  );

  const duplicatePaperForm = new FormData();
  duplicatePaperForm.set("title", `E2E 重复数学试卷 ${suffix}`);
  duplicatePaperForm.set("grade", "高三");
  duplicatePaperForm.set("track", "gaokao");
  duplicatePaperForm.set("subject", "math");
  duplicatePaperForm.set("region", "河南");
  duplicatePaperForm.set("examYear", "2026");
  duplicatePaperForm.set("paperType", "重复上传边界测试");
  duplicatePaperForm.set("totalScore", "150");
  duplicatePaperForm.set("privacyAccepted", "true");
  duplicatePaperForm.append(
    "files",
    new Blob(
      [
        Uint8Array.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
        ]),
      ],
      { type: "image/png" },
    ),
    "same-anonymous-paper.png",
  );
  const duplicateUpload = await formApi(
    "/api/papers",
    duplicatePaperForm,
    student,
  );
  assert(
    duplicateUpload.status === 409,
    `the same session must not upload identical bytes twice: ${JSON.stringify(duplicateUpload.data)}`,
  );

  const seededAnalysisId = await seedConfirmedPaperAnalysis(paperId);
  const planCreateBody = { paperId, analysisId: seededAnalysisId };
  const createdPlanResult = await expectStatus(
    api("/api/study-plans", {
      method: "POST",
      session: student,
      body: planCreateBody,
    }),
    201,
    "evidence-backed study plan creation",
  );
  const plan = createdPlanResult.data.plan;
  assert(typeof plan?.id === "string", "study plan must return an id");
  assert(plan.status === "draft" && plan.version === 1, "new study plan must be draft v1");
  assert(plan.items?.length === 2, "analysis next steps must persist as plan items");
  assert(
    plan.items.every((item) => item.sourceFindingKeys?.length === 1),
    "every plan item must retain its analysis finding source",
  );

  const duplicatePlan = await api("/api/study-plans", {
    method: "POST",
    session: student,
    body: planCreateBody,
  });
  assert(
    duplicatePlan.status === 409,
    `one analysis must not create duplicate plans: ${JSON.stringify(duplicatePlan.data)}`,
  );
  const foreignPlan = await api(`/api/study-plans/${plan.id}`, { session: teacher });
  assert(foreignPlan.status === 404, "another session must not read a student's plan");

  const reversedItems = [...plan.items].reverse().map((item) => ({
    id: item.id,
    title: item.title,
    instructions: `${item.instructions}\n完成后自行复核。`,
    evidenceRequirement: item.evidenceRequirement,
  }));
  const editedPlan = await expectStatus(
    api(`/api/study-plans/${plan.id}`, {
      method: "PATCH",
      session: student,
      body: {
        action: "update",
        expectedVersion: 1,
        title: "函数专题补弱计划",
        items: reversedItems,
      },
    }),
    200,
    "draft plan reorder and edit",
  );
  assert(editedPlan.data.plan?.version === 2, "draft edits must increment the version");
  assert(
    editedPlan.data.plan?.items?.[0]?.id === reversedItems[0].id,
    "reordering must survive the unique item-order constraint",
  );
  const stalePlanEdit = await api(`/api/study-plans/${plan.id}`, {
    method: "PATCH",
    session: student,
    body: {
      action: "update",
      expectedVersion: 1,
      title: "过期编辑",
      items: reversedItems,
    },
  });
  assert(stalePlanEdit.status === 409, "stale plan revisions must be rejected");

  const draftItems = editedPlan.data.plan.items;
  const directCompletionBeforeCycle = await api(
    `/api/study-plans/${plan.id}/items/${draftItems[0].id}/complete`,
    {
      method: "POST",
      session: student,
      body: { evidence: "不能用文字自述绕过逐点补弱练习。" },
    },
  );
  assert(
    directCompletionBeforeCycle.status === 409,
    "a draft remediation plan item must reject direct text-evidence completion",
  );

  const originalAnalysisResult = await installUnmatchedAnalysisFixture(
    paperId,
    seededAnalysisId,
  );
  try {
    const unmatchedCycle = await api("/api/remediation/cycles", {
      method: "POST",
      session: student,
      body: {
        paperId,
        analysisId: seededAnalysisId,
        studyPlanId: plan.id,
      },
    });
    assert(
      unmatchedCycle.status === 422,
      `unmatched Demo content must fail closed: ${JSON.stringify(unmatchedCycle.data)}`,
    );
    const rolledBack = await inspectRemediationPlanState(plan.id);
    assert(
      rolledBack.plan?.status === "draft" &&
        rolledBack.plan?.activatedAt === null &&
        rolledBack.plan?.version === 2 &&
        rolledBack.cycleCount === 0 &&
        rolledBack.targetCount === 0 &&
        rolledBack.activationAuditCount === 0 &&
        rolledBack.cycleAuditCount === 0,
      `a failed match must leave no activation or remediation half-state: ${JSON.stringify(rolledBack)}`,
    );
  } finally {
    await restoreAnalysisResult(seededAnalysisId, originalAnalysisResult);
  }

  const createdCycle = await expectStatus(
    api("/api/remediation/cycles", {
      method: "POST",
      session: student,
      body: {
        paperId,
        analysisId: seededAnalysisId,
        studyPlanId: plan.id,
      },
    }),
    201,
    "atomic draft activation and remediation cycle creation",
  );
  const activatedPlan = await expectStatus(
    api(`/api/study-plans/${plan.id}`, { session: student }),
    200,
    "atomically activated plan readback",
  );
  assert(
    activatedPlan.data.plan?.status === "active" &&
      activatedPlan.data.plan?.activatedAt &&
      activatedPlan.data.plan?.version === 2,
    "cycle creation must atomically transition the draft plan to active",
  );
  const committedCycleState = await inspectRemediationPlanState(plan.id);
  assert(
    committedCycleState.plan?.status === "active" &&
      committedCycleState.plan?.activatedAt !== null &&
      committedCycleState.plan?.version === 2 &&
      committedCycleState.cycleCount === 1 &&
      committedCycleState.targetCount === 2 &&
      committedCycleState.activationAuditCount === 1 &&
      committedCycleState.cycleAuditCount === 1,
    `draft activation, ordered targets, and both audits must commit together: ${JSON.stringify(committedCycleState)}`,
  );
  const activeItems = activatedPlan.data.plan.items;
  const editAfterActivation = await api(`/api/study-plans/${plan.id}`, {
    method: "PATCH",
    session: student,
    body: {
      action: "update",
      expectedVersion: 2,
      title: "不允许的编辑",
      items: reversedItems,
    },
  });
  assert(editAfterActivation.status === 409, "active plans must be immutable");
  const practiceBeforePlanCompletion = await api("/api/practice/attempts", {
    method: "POST",
    session: student,
    body: {
      questionId: "q-gaokao-monotonicity-v1",
      pathKey: "高三:gaokao:math",
      paperId,
      studyPlanId: plan.id,
      answer: "b",
      reasoning: "This attempt must not count before the plan is completed.",
      hintLevel: 0,
      durationSeconds: 30,
    },
  });
  assert(
    practiceBeforePlanCompletion.status === 409,
    "practice submitted before plan completion must not become progression evidence",
  );
  let remediationCycle = createdCycle.data.cycle;
  assert(
    remediationCycle?.mode === "demo" &&
      remediationCycle.masteryPolicy === "demo_attempt_completion" &&
      remediationCycle.status === "learning" &&
      remediationCycle.targetCount === 2 &&
      remediationCycle.currentTarget?.status === "current",
    "the active plan must create one ordered Demo remediation cycle from its two findings",
  );
  assert(
    remediationCycle.targets?.filter((target) => target.status === "current").length === 1 &&
      remediationCycle.targets?.filter((target) => target.status === "locked").length === 1,
    "only the first remediation target may be current",
  );

  const directCompletionAfterCycle = await api(
    `/api/study-plans/${plan.id}/items/${activeItems[1].id}/complete`,
    {
      method: "POST",
      session: student,
      body: { evidence: "建立补弱循环后也不能直接完成计划项。" },
    },
  );
  assert(
    directCompletionAfterCycle.status === 409,
    "creating a remediation cycle must not enable the legacy direct-complete shortcut",
  );
  const reusedCycle = await expectStatus(
    api("/api/remediation/cycles", {
      method: "POST",
      session: student,
      body: {
        paperId,
        analysisId: seededAnalysisId,
        studyPlanId: plan.id,
      },
    }),
    200,
    "idempotent remediation cycle creation",
  );
  assert(
    reusedCycle.data.created === false && reusedCycle.data.cycle?.id === remediationCycle.id,
    "a plan must reuse its existing remediation cycle",
  );

  remediationCycle = await completeRemediationTargets(student, remediationCycle, {
    verifyGuardrails: true,
  });
  assert(
    remediationCycle.status === "comprehensive_ready" &&
      remediationCycle.currentTarget === null &&
      remediationCycle.targets?.every(
        (target) => target.status === "demo_mastered" && target.formalMastery === false,
      ),
    "all targets must reach Demo-only mastery before comprehensive validation unlocks",
  );
  const progressAfterTargets = await expectStatus(
    api(derivedProgressPath, { session: student }),
    200,
    "derived progress after remediation targets",
  );
  assert(
    progressAfterTargets.data.progress?.completedStageIds?.length === 4 &&
      progressAfterTargets.data.progress?.nextStageId === "step-5",
    "sequential target completion must unlock only comprehensive validation",
  );

  const firstMockResult = await expectStatus(
    api(`/api/remediation/cycles/${remediationCycle.id}/mocks`, {
      method: "POST",
      session: student,
      body: { expectedCycleVersion: remediationCycle.version },
    }),
    201,
    "first independent comprehensive validation generation",
  );
  const firstMock = firstMockResult.data.mock;
  remediationCycle = firstMockResult.data.cycle;
  assert(
    firstMock?.officialPaper === false &&
      firstMock.itemCount === 2 &&
      firstMock.formatVersion === 2 &&
      firstMock.items?.some((item) => item.questionType !== "single_choice") &&
      firstMock.items?.every(
        (item) =>
          !("expectedAnswer" in item) &&
          !("explanation" in item) &&
          !("explanationSteps" in item),
      ),
    "the targeted assessment must include a non-choice item without leaking answers",
  );
  const firstMockAnswers = firstMock.items.map((item) => ({
    itemId: item.id,
    answer: remediationMockFixtureAnswer(item),
  }));
  const firstMockSubmission = await expectStatus(
    api(`/api/remediation/mocks/${firstMock.id}/submissions`, {
      method: "POST",
      session: student,
      body: {
        answers: firstMockAnswers,
        expectedCycleVersion: remediationCycle.version,
      },
    }),
    201,
    "targeted mixed assessment submission",
  );
  const firstFullExam = firstMockSubmission.data.fullExam;
  assert(
    firstMockSubmission.data.submission?.allCorrect === true &&
      firstMockSubmission.data.nextCycle === null &&
      firstMockSubmission.data.cycle?.status === "comprehensive_ready" &&
      firstMockSubmission.data.cycle?.assessmentStage === "full_generated" &&
      firstMockSubmission.data.submission?.results?.every(
        (result) => Array.isArray(result.explanationSteps) && result.explanationSteps.length >= 5,
      ) &&
      firstMockSubmission.data.planCompleted === false,
    "the targeted assessment must generate the full paper without completing the cycle",
  );
  assert(
    firstFullExam?.questionCount === 19 &&
      firstFullExam.totalScore === 150 &&
      countQuestionTypes(firstFullExam.items).single_choice === 8 &&
      countQuestionTypes(firstFullExam.items).multiple_choice === 3 &&
      countQuestionTypes(firstFullExam.items).fill_blank === 3 &&
      countQuestionTypes(firstFullExam.items).solution === 5 &&
      firstFullExam.items.every(
        (item) =>
          !("expectedAnswer" in item) &&
          !("explanation" in item) &&
          !("explanationSteps" in item),
      ),
    "the generated full paper must be a non-leaking 19-question 150-point mixed paper",
  );
  const progressAfterTargetedAssessment = await expectStatus(
    api(derivedProgressPath, { session: student }),
    200,
    "derived progress after targeted assessment",
  );
  assert(
    progressAfterTargetedAssessment.data.progress?.allCompleted === false,
    "the learning path must not complete before the full paper is submitted",
  );

  const firstFullSubmission = await expectStatus(
    api(`/api/remediation/full-exams/${firstFullExam.id}/submissions`, {
      method: "POST",
      session: student,
      body: {
        answers: firstFullExam.items.map((item) => ({
          itemId: item.id,
          answer:
            item.questionNumber === 15
              ? "未写出关键步骤"
              : remediationFullExamFixtureAnswer(item),
        })),
        expectedCycleVersion: firstMockSubmission.data.cycle.version,
      },
    }),
    201,
    "full paper submission with one weak content card",
  );
  assert(
    firstFullSubmission.data.submission?.allCorrect === false &&
      firstFullSubmission.data.submission?.correctCount === 18 &&
      firstFullSubmission.data.submission?.score === 137 &&
      firstFullSubmission.data.submission?.results?.every(
        (result) => Array.isArray(result.explanationSteps) && result.explanationSteps.length >= 5,
      ) &&
      firstFullSubmission.data.nextCycle?.targetCount === 1 &&
      firstFullSubmission.data.nextCycle?.cycleNumber === 2 &&
      firstFullSubmission.data.nextCycle?.targets?.[0]?.contentCardId ===
        "rem-card-solution-completeness-v1" &&
      firstFullSubmission.data.nextCycle?.targets?.[0]?.sourceType ===
        "full_exam_result" &&
      firstFullSubmission.data.planCompleted === false,
    "only the full paper may create a correction cycle from its non-full-score card",
  );

  let correctionCycle = await completeRemediationTargets(
    student,
    firstFullSubmission.data.nextCycle,
  );
  assert(
    correctionCycle.status === "comprehensive_ready" &&
      correctionCycle.targetCount === 1,
    "the correction cycle must independently repeat easy, medium, and gaokao attempts",
  );
  const correctionMockResult = await expectStatus(
    api(`/api/remediation/cycles/${correctionCycle.id}/mocks`, {
      method: "POST",
      session: student,
      body: { expectedCycleVersion: correctionCycle.version },
    }),
    201,
    "correction-cycle comprehensive validation generation",
  );
  const correctionMock = correctionMockResult.data.mock;
  correctionCycle = correctionMockResult.data.cycle;
  const correctionTargetedSubmission = await expectStatus(
    api(`/api/remediation/mocks/${correctionMock.id}/submissions`, {
      method: "POST",
      session: student,
      body: {
        answers: correctionMock.items.map((item) => ({
          itemId: item.id,
          answer: remediationMockFixtureAnswer(item),
        })),
        expectedCycleVersion: correctionCycle.version,
      },
    }),
    201,
    "all-correct correction-cycle targeted assessment",
  );
  assert(
    correctionTargetedSubmission.data.planCompleted === false &&
      correctionTargetedSubmission.data.nextCycle === null &&
      correctionTargetedSubmission.data.fullExam?.questionCount === 19,
    "a correction-cycle targeted assessment must still lead to a full paper",
  );
  const correctionFullExam = correctionTargetedSubmission.data.fullExam;
  const correctionSubmission = await expectStatus(
    api(`/api/remediation/full-exams/${correctionFullExam.id}/submissions`, {
      method: "POST",
      session: student,
      body: {
        answers: correctionFullExam.items.map((item) => ({
          itemId: item.id,
          answer: remediationFullExamFixtureAnswer(item),
        })),
        expectedCycleVersion: correctionTargetedSubmission.data.cycle.version,
      },
    }),
    201,
    "all-correct correction-cycle full paper",
  );
  assert(
    correctionSubmission.data.submission?.allCorrect === true &&
      correctionSubmission.data.submission?.nextCycleId === null &&
      correctionSubmission.data.nextCycle === null &&
      correctionSubmission.data.planCompleted === true &&
      correctionSubmission.data.cycle?.status === "completed",
    "only an all-correct latest full paper may finish the Demo loop",
  );

  const completedPlan = await expectStatus(
    api(`/api/study-plans/${plan.id}`, { session: student }),
    200,
    "Demo-completed plan readback",
  );
  assert(
    completedPlan.data.plan?.status === "demo_completed",
    "the new local flow must finish as demo_completed rather than formal completed",
  );
  assert(
    completedPlan.data.plan?.items?.every(
      (item) => item.status === "demo_completed" && item.completionEvidence,
    ),
    "server-generated Demo completion evidence must persist on every plan item",
  );
  const learningRecords = await expectStatus(
    api("/api/learning-records", { session: student }),
    200,
    "learning record readback",
  );
  assert(
    !learningRecords.data.records?.some(
      (record) => record.planId === plan.id && record.type === "study_plan.item.complete",
    ),
    "Demo remediation must not masquerade as legacy text-evidence item completion",
  );
  const progressAfterRemediation = await expectStatus(
    api(derivedProgressPath, { session: student }),
    200,
    "derived progress after the completed remediation loop",
  );
  assert(
    progressAfterRemediation.data.progress?.allCompleted === true &&
      progressAfterRemediation.data.progress?.completedStageIds?.length === 5,
    "the five-stage path may complete only after an all-correct latest full paper",
  );

  await expectStatus(
    api("/api/invites/redeem", {
      method: "POST",
      session: student,
      body: { code: inviteCode },
    }),
    201,
    "invite redemption",
  );

  const taskResult = await expectStatus(
    api("/api/tasks", {
      method: "POST",
      session: teacher,
      body: {
        spaceId: classId,
        title: "Monotonicity evidence",
        instructions: "Explain the definition and give one proof step.",
        evidenceTarget: "Definition plus a valid comparison step",
        audience: "student",
        status: "published",
        dueAt: null,
      },
    }),
    201,
    "published task",
  );
  const taskId = taskResult.data.task?.id;
  assert(typeof taskId === "string", "task id must be returned");

  const assignmentResult = await expectStatus(
    api("/api/student/assignments", { session: student }),
    200,
    "student assignments",
  );
  assert(
    assignmentResult.data.assignments?.some((item) => item.taskId === taskId),
    "published task must be assigned to the joined student",
  );
  const submissionResult = await expectStatus(
    api("/api/student/assignments", {
      method: "POST",
      session: student,
      body: {
        taskId,
        answer:
          "For any x1 less than x2 in the interval, compare the two function values.",
      },
    }),
    201,
    "student submission",
  );
  assert(
    submissionResult.data.submission?.status === "completed",
    "assignment must become completed",
  );

  const teacherOverview = await expectStatus(
    api("/api/teacher/overview", { session: teacher }),
    200,
    "teacher overview",
  );
  assert(teacherOverview.data.summary?.studentCount === 1, "teacher student count must come from D1");
  assert(teacherOverview.data.summary?.submissionCount === 1, "teacher submission count must come from D1");

  await expectStatus(
    api("/api/demo/state", {
      method: "PATCH",
      session: teacher,
      body: { action: "profile", role: "school" },
    }),
    200,
    "school experience role",
  );
  await expectStatus(
    api("/api/spaces", {
      method: "POST",
      session: teacher,
      body: { kind: "school", name: `E2E School Space ${suffix}` },
    }),
    201,
    "school space",
  );
  const schoolOverview = await expectStatus(
    api("/api/school/overview", { session: teacher }),
    200,
    "school overview",
  );
  assert(schoolOverview.data.summary?.schoolSpaceCount === 1, "school space count must come from D1");
  assert(schoolOverview.data.summary?.classCount === 1, "school preview class count must come from D1");
  assert(schoolOverview.data.summary?.submissionCount === 1, "school preview submission count must come from D1");

  const catalog = await expectStatus(
    api(`/api/catalog?grade=${encodeURIComponent("高三")}&track=gaokao&subject=math`, {
      session: student,
    }),
    200,
    "published catalog",
  );
  const serializedCatalog = JSON.stringify(catalog.data);
  assert(
    catalog.data.catalogVersion === "grade-specific-catalog-v1",
    "student catalog metadata must use a formal grade-specific version",
  );
  assert(catalog.data.coverage === "grade_specific", "reviewed content must match the requested grade exactly");
  const reviewedQuestionIds = new Set(
    catalog.data.questions?.map((item) => item.id) ?? [],
  );
  assert(
    reviewedQuestionIds.has("q-gaokao-monotonicity-v1") &&
      reviewedQuestionIds.has("q-gaokao-monotonicity-retest-v1"),
    "the reviewed Gaokao lesson and independent retest must both be available",
  );
  assert(!/answerRule|correctAnswer|rubric/i.test(serializedCatalog), "catalog must not expose server answer rules");
  const unavailableHighOneCatalog = await expectStatus(
    api(`/api/catalog?grade=${encodeURIComponent("高一")}&track=gaokao&subject=math`, {
      session: student,
    }),
    200,
    "unavailable exact-grade catalog",
  );
  assert(
    unavailableHighOneCatalog.data.coverage === "unavailable" &&
      unavailableHighOneCatalog.data.nodes?.length === 0 &&
      unavailableHighOneCatalog.data.questions?.length === 0,
    "the catalog must never leak a different grade's content as a shared fallback",
  );

  const question = catalog.data.questions.find(
    (item) => item.id === "q-gaokao-monotonicity-v1",
  );
  const retestQuestion = catalog.data.questions.find(
    (item) => item.id === "q-gaokao-monotonicity-retest-v1",
  );
  assert(question, "the reviewed Gaokao lesson question must be selectable");
  assert(retestQuestion, "the reviewed independent retest must be selectable");
  const crossSubjectPractice = await api("/api/practice/attempts", {
    method: "POST",
    session: student,
    body: {
      questionId: question.id,
      pathKey: "高一:gaokao:physics",
      answer: "a",
      hintLevel: 0,
    },
  });
  assert(crossSubjectPractice.status === 400, "a math question must be rejected in a physics path");
  const crossGradePractice = await api("/api/practice/attempts", {
    method: "POST",
    session: student,
    body: {
      questionId: question.id,
      pathKey: "高一:gaokao:math",
      answer: "b",
      hintLevel: 0,
    },
  });
  assert(crossGradePractice.status === 400, "a high-three question must be rejected in a high-one path");
  const legacyPracticeAfterDemoCompletion = await api("/api/practice/attempts", {
    method: "POST",
    session: student,
    body: {
      questionId: question.id,
      pathKey: "高三:gaokao:math",
      paperId,
      studyPlanId: plan.id,
      answer: "b",
      reasoning: "Demo completion must not be treated as formal legacy plan completion.",
      hintLevel: 0,
      durationSeconds: 30,
    },
  });
  assert(
    legacyPracticeAfterDemoCompletion.status === 409,
    "demo_completed must not satisfy the formal legacy completed-plan gate",
  );

  const strandedAnalysisId = await cloneConfirmedAnalysis(seededAnalysisId);
  const strandedPlanResult = await expectStatus(
    api("/api/study-plans", {
      method: "POST",
      session: student,
      body: { paperId, analysisId: strandedAnalysisId },
    }),
    201,
    "stranded active-plan recovery fixture",
  );
  const strandedPlan = strandedPlanResult.data.plan;
  await expectStatus(
    api(`/api/study-plans/${strandedPlan.id}`, {
      method: "PATCH",
      session: student,
      body: { action: "activate", expectedVersion: strandedPlan.version },
    }),
    200,
    "legacy active-without-cycle fixture",
  );
  const strandedBeforeRecovery = await inspectRemediationPlanState(strandedPlan.id);
  assert(
    strandedBeforeRecovery.plan?.status === "active" &&
      strandedBeforeRecovery.cycleCount === 0 &&
      strandedBeforeRecovery.activationAuditCount === 1,
    "the recovery fixture must begin as an active plan without a cycle",
  );
  await expectStatus(
    api("/api/remediation/cycles", {
      method: "POST",
      session: student,
      body: {
        paperId,
        analysisId: strandedAnalysisId,
        studyPlanId: strandedPlan.id,
      },
    }),
    201,
    "active-without-cycle recovery",
  );
  const strandedAfterRecovery = await inspectRemediationPlanState(strandedPlan.id);
  assert(
    strandedAfterRecovery.plan?.status === "active" &&
      strandedAfterRecovery.cycleCount === 1 &&
      strandedAfterRecovery.targetCount === 2 &&
      strandedAfterRecovery.activationAuditCount === 1 &&
      strandedAfterRecovery.cycleAuditCount === 1,
    `recovering an active plan must create its cycle without a duplicate activation audit: ${JSON.stringify(strandedAfterRecovery)}`,
  );

  const llmFailure = await api("/api/ai/tutor", {
    method: "POST",
    session: student,
    body: {
      message: "Why does the interval matter in the definition?",
      mode: "socratic",
      context: {
        grade: "高一",
        track: "gaokao",
        subject: "math",
        region: "全国通用",
        section: "learn",
        stageId: "definition",
      },
    },
  });
  assert(llmFailure.status === 503, "missing LLM configuration must return 503");
  assert(!llmFailure.data.feedback, "missing LLM configuration must not return fabricated feedback");
  const invalidTutorRegion = await api("/api/ai/tutor", {
    method: "POST",
    session: student,
    body: {
      message: "地区字段应该怎样填写？",
      mode: "socratic",
      context: {
        grade: "高一",
        track: "gaokao",
        subject: "math",
        region: "全国卷",
        section: "learn",
      },
    },
  });
  assert(invalidTutorRegion.status === 400, "paper family names must not masquerade as regions");

  const wrongType = await api("/api/spaces", {
    method: "POST",
    session: teacher,
    body: '{"kind":"class","name":"wrong type"}',
    contentType: "text/plain",
  });
  assert(wrongType.status === 415, "non-JSON writes must be rejected");
  let crossSite;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    crossSite = await rawHttp("/api/spaces", {
      method: "POST",
      body: JSON.stringify({ kind: "class", name: "cross site" }),
      headers: {
        Cookie: teacher.cookie,
        "Content-Type": "application/json",
        Origin: "https://attacker.invalid",
        "Sec-Fetch-Site": "cross-site",
      },
    });
    if (
      crossSite.status !== 503 ||
      !String(crossSite.data?.raw ?? "").includes("restarted mid-request")
    ) {
      break;
    }
    await delay(250);
  }
  assert(
    crossSite.status === 403,
    `cross-site writes must be rejected, received ${crossSite.status}: ${JSON.stringify(crossSite.data)}`,
  );

  await expectStatus(
    retryWorkerRestart(() =>
      api(`/api/papers/${paperId}`, {
        method: "DELETE",
        session: student,
      }),
    ),
    200,
    "paper deletion",
  );
  const papersAfterDelete = await expectStatus(
    api("/api/papers", { session: student }),
    200,
    "paper list after deletion",
  );
  assert(
    !papersAfterDelete.data.papers?.some((paper) => paper.id === paperId),
    "paper metadata must be removed after deleting R2 bytes",
  );
}

async function runPlatformScenario() {
  const platformUser = { cookie: "" };
  const otherUser = { cookie: "" };
  const allFilters =
    "q=&grade=all&track=all&subject=all&region=all&source=all&type=all&availability=all&sort=match";
  const catalog = await expectStatus(
    api(`/api/platform/catalog?${allFilters}`, { session: platformUser }),
    200,
    "platform catalog",
  );
  assert(catalog.data.meta?.total === 9, "platform must publish nine honest self-owned entries");
  assert(catalog.data.resources?.length === 9, "unfiltered platform catalog must return all entries");
  assert(
    !JSON.stringify(catalog.data).includes("platform-demo-v1"),
    "public platform metadata must expose the formal catalog version",
  );
  assert(
    catalog.data.sourceCounts?.self_owned === 9 &&
      catalog.data.sourceCounts?.institution === 0 &&
      catalog.data.sourceCounts?.creator === 0 &&
      catalog.data.sourceCounts?.course_company === 0,
    "external provider categories must remain honest empty states",
  );

  const invalidTrack = await api(
    "/api/platform/catalog?grade=all&track=invalid&subject=all&region=all",
    { session: platformUser },
  );
  assert(invalidTrack.status === 400, "invalid platform filters must be rejected");

  const primaryId = "resource-g3-gaokao-math";
  const previewId = "resource-g1-gaokao-math";
  const platformWrite = (body, options = {}) =>
    retryWorkerRestart(() =>
      api("/api/platform/actions", {
        method: "POST",
        session: platformUser,
        body,
        ...options,
      }),
    );
  const detail = await expectStatus(
    api(`/api/platform/resources/${primaryId}`, { session: platformUser }),
    200,
    "platform resource detail",
  );
  assert(detail.data.resource?.source?.type === "self_owned", "resource source must be explicit");
  assert(detail.data.viewer?.bookmarked === false, "new session must start without bookmarks");

  const crossSite = await platformWrite(
    { action: "bookmark.set", resourceId: primaryId, saved: true },
    {
    headers: { Origin: "https://attacker.invalid", "Sec-Fetch-Site": "cross-site" },
    },
  );
  assert(crossSite.status === 403, "platform writes must reject cross-site requests");
  const wrongMediaType = await platformWrite(
    JSON.stringify({ action: "bookmark.set", resourceId: primaryId, saved: true }),
    {
      contentType: "text/plain",
    },
  );
  assert(wrongMediaType.status === 415, "platform writes must require JSON");

  await expectStatus(
    platformWrite({ action: "bookmark.set", resourceId: primaryId, saved: true }),
    200,
    "platform bookmark",
  );
  for (const resourceId of [primaryId, primaryId]) {
    await expectStatus(
      platformWrite({ action: "learning_list.add", resourceId }),
      200,
      "platform learning-list add",
    );
  }
  const previewLearningList = await platformWrite({
    action: "learning_list.add",
    resourceId: previewId,
  });
  assert(
    previewLearningList.status === 409,
    "preview products must not enter an executable learning plan",
  );
  const opened = await expectStatus(
    platformWrite({ action: "progress.open", resourceId: primaryId }),
    200,
    "platform self-owned progress",
  );
  assert(
    String(opened.data.navigateTo).startsWith("/product/?grade=g3&track=gaokao"),
    "platform must return a safe internal self-owned product path",
  );

  const restored = await expectStatus(
    api(`/api/platform/catalog?${allFilters}`, { session: platformUser }),
    200,
    "platform state readback",
  );
  assert(restored.data.state?.bookmarkIds?.includes(primaryId), "bookmark must persist in D1");
  assert(restored.data.state?.learningList?.items?.length === 1, "learning list must deduplicate entries");
  assert(
    restored.data.state.learningList.items[0].resourceId === primaryId,
    "only the real fulfillment slice may persist in the executable learning list",
  );
  assert(
    restored.data.state?.progress?.some((entry) => entry.resourceId === primaryId),
    "opened self-owned resource must create real progress",
  );

  const contextualCatalog = await expectStatus(
    api(
      "/api/platform/catalog?q=&grade=g3&track=gaokao&subject=math&region=%E6%B2%B3%E5%8D%97&source=all&type=all&availability=all&sort=match",
      { session: platformUser },
    ),
    200,
    "contextual platform recommendations",
  );
  assert(
    contextualCatalog.data.recommendations?.every(
      (resource) =>
        resource.grade === "g3" &&
        resource.track === "gaokao" &&
        resource.subject === "math" &&
        (resource.region === "河南" || resource.region === "全国通用"),
    ),
    "recommendations must never claim a context that the resource does not match",
  );

  const need = await expectStatus(
    retryWorkerRestart(() =>
      api("/api/platform/needs", {
        method: "POST",
        session: platformUser,
        body: {
          requestType: "paper_diagnosis",
          grade: "g3",
          track: "gaokao",
          subject: "math",
          region: "河南",
          problemText: "I need a paper-based diagnosis before choosing a service.",
        },
      }),
    ),
    201,
    "platform learning need",
  );
  assert(need.data.need?.status === "matched", "the available slice must create a matched need");
  assert(need.data.match?.id === primaryId, "the need must match the exact available service");

  const activated = await expectStatus(
    retryWorkerRestart(() =>
      api("/api/platform/orders", {
        method: "POST",
        session: platformUser,
        body: { requestId: need.data.need.id },
      }),
    ),
    201,
    "platform service order",
  );
  assert(activated.data.order?.status === "active", "a service order must be persisted as active");
  assert(
    String(activated.data.navigateTo).startsWith("/product/?grade=g3&track=gaokao"),
    "service activation must return the safe fulfillment workspace path",
  );
  assert(
    String(activated.data.navigateTo).includes(
      `serviceOrder=${encodeURIComponent(activated.data.order.id)}`,
    ),
    "the fulfillment workspace must carry the explicit service-order binding",
  );

  const [needsReadback, ordersReadback] = await Promise.all([
    expectStatus(api("/api/platform/needs", { session: platformUser }), 200, "platform needs readback"),
    expectStatus(api("/api/platform/orders", { session: platformUser }), 200, "platform orders readback"),
  ]);
  assert(
    needsReadback.data.needs?.some(
      (entry) => entry.id === need.data.need.id && entry.status === "ordered",
    ),
    "activated needs must persist their ordered state",
  );
  assert(
    ordersReadback.data.orders?.some(
      (entry) => entry.requestId === need.data.need.id && entry.resource?.id === primaryId,
    ),
    "service orders must persist with the matched resource projection",
  );

  const evidenceMissing = await api("/api/platform/outcomes", {
    method: "POST",
    session: platformUser,
    body: { orderId: activated.data.order.id },
  });
  assert(
    evidenceMissing.status === 409,
    "an order without an explicitly bound paper must not claim unrelated evidence",
  );
  const crossSessionOutcome = await api("/api/platform/outcomes", {
    method: "POST",
    session: otherUser,
    body: { orderId: activated.data.order.id },
  });
  assert(crossSessionOutcome.status === 404, "outcome evaluation must be session isolated");

  const crossSessionUpload = await formApi(
    "/api/papers",
    platformPaperForm(activated.data.order.id, "高三", 0x31),
    otherUser,
  );
  assert(
    crossSessionUpload.status === 404,
    "another session must not bind a paper to this service order",
  );
  await setPlatformRequestGrade(activated.data.order.id, "g1");
  const wrongGradeUpload = await formApi(
    "/api/papers",
    platformPaperForm(activated.data.order.id, "高三", 0x32),
    platformUser,
  );
  assert(
    wrongGradeUpload.status === 409,
    "paper grade must match the service-order context before binding",
  );
  await setPlatformRequestGrade(activated.data.order.id, "g3");
  const boundUpload = await expectStatus(
    formApi(
      "/api/papers",
      platformPaperForm(activated.data.order.id, "高三", 0x33),
      platformUser,
    ),
    201,
    "paper upload explicitly bound to a platform service order",
  );
  assert(
    boundUpload.data.paper?.platformServiceOrderId === activated.data.order.id,
    "the real upload route must return the service-order binding",
  );

  const firstEvidence = await seedCompletedPlatformServiceEvidence(
    activated.data.order.id,
    boundUpload.data.paper.id,
  );
  await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-v1",
        pathKey: "高三:gaokao:math",
        paperId: firstEvidence.paperId,
        studyPlanId: firstEvidence.planId,
        answer: "b",
        reasoning: "E2E bound practice before the independent retest",
        hintLevel: 0,
        durationSeconds: 30,
        platformServiceOrderId: activated.data.order.id,
      },
    }),
    201,
    "service-order workflow practice",
  );
  const hintedRetest = await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-retest-v1",
        pathKey: "高三:gaokao:math",
        paperId: firstEvidence.paperId,
        studyPlanId: firstEvidence.planId,
        answer: "b",
        reasoning: "E2E linked independent retest",
        hintLevel: 3,
        durationSeconds: 30,
        platformServiceOrderId: activated.data.order.id,
      },
    }),
    201,
    "service-order linked independent retest",
  );
  assert(
    hintedRetest.data.result?.platformHintLevel === 0,
    "independent retest must record the server-known platform hint count",
  );
  const linkedRetest = await readLinkedPlatformRetest(
    activated.data.order.id,
    1,
  );
  assert(
    linkedRetest?.hint_level === 0 && linkedRetest?.attempt_id === hintedRetest.data.attemptId,
    "the persisted retest must remain linked to exactly one order cycle with zero platform hints",
  );

  await setPlatformEvidenceFreshness(firstEvidence, { stale: true, parseVersion: 1 });
  const staleAnalysis = await api("/api/platform/outcomes", {
    method: "POST",
    session: platformUser,
    body: { orderId: activated.data.order.id },
  });
  assert(staleAnalysis.status === 409, "stale analysis must not satisfy service outcome policy");
  await setPlatformEvidenceFreshness(firstEvidence, { stale: false, parseVersion: 2 });
  const parseMismatch = await api("/api/platform/outcomes", {
    method: "POST",
    session: platformUser,
    body: { orderId: activated.data.order.id },
  });
  assert(
    parseMismatch.status === 409,
    "analysis from an old paper parse version must not satisfy outcome policy",
  );
  await setPlatformEvidenceFreshness(firstEvidence, { stale: false, parseVersion: 1 });
  const evaluated = await expectStatus(
    api("/api/platform/outcomes", {
      method: "POST",
      session: platformUser,
      body: { orderId: activated.data.order.id },
    }),
    201,
    "platform service outcome evaluation",
  );
  assert(evaluated.data.outcome?.result === "met", "correct independent retest must meet policy");
  assert(
    evaluated.data.outcome?.status === "pending_acceptance" &&
      evaluated.data.outcome?.cycleNo === 1 &&
      evaluated.data.outcome?.policyVersion === "g3-paper-closed-loop-v1",
    "a met outcome must expose its cycle and versioned server policy",
  );
  const reusedOutcome = await expectStatus(
    api("/api/platform/outcomes", {
      method: "POST",
      session: platformUser,
      body: { orderId: activated.data.order.id },
    }),
    200,
    "idempotent platform service outcome readback",
  );
  assert(reusedOutcome.data.reused === true, "the same cycle must not overwrite its outcome");

  const accepted = await expectStatus(
    api("/api/platform/feedback", {
      method: "POST",
      session: platformUser,
      body: {
        orderId: activated.data.order.id,
        feedbackType: "accepted",
        rating: 5,
        comment: "本轮目标已完成。",
      },
    }),
    201,
    "platform result acceptance and review",
  );
  assert(accepted.data.orderStatus === "completed", "accepted service must become completed");
  const completedOrders = await expectStatus(
    api("/api/platform/orders", { session: platformUser }),
    200,
    "completed platform order readback",
  );
  const completedOrder = completedOrders.data.orders?.find(
    (entry) => entry.id === activated.data.order.id,
  );
  assert(
    completedOrder?.status === "completed" && completedOrder?.outcome?.status === "accepted",
    "accepted outcome and completed order must persist together",
  );
  assert(
    completedOrder?.outcomes?.length === 1 &&
      completedOrder?.feedback?.some(
        (entry) => entry.feedbackType === "accepted" && entry.rating === 5,
      ),
    "order projection must include outcome history and the persisted review",
  );
  const crossSessionFeedback = await api("/api/platform/feedback", {
    method: "POST",
    session: otherUser,
    body: {
      orderId: activated.data.order.id,
      feedbackType: "complaint",
      comment: "跨会话请求应被拒绝。",
    },
  });
  assert(crossSessionFeedback.status === 404, "feedback writes must be session isolated");
  const complaint = await expectStatus(
    api("/api/platform/feedback", {
      method: "POST",
      session: platformUser,
      body: {
        orderId: activated.data.order.id,
        feedbackType: "complaint",
        comment: "对已完成服务的结果说明提出复核申请。",
      },
    }),
    201,
    "owned platform complaint",
  );
  assert(complaint.data.orderStatus === "disputed", "an owned complaint must open a dispute");
  const disputedReadback = await expectStatus(
    api("/api/platform/orders", { session: platformUser }),
    200,
    "platform dispute readback",
  );
  const disputedOrder = disputedReadback.data.orders?.find(
    (entry) => entry.id === activated.data.order.id,
  );
  assert(
    disputedOrder?.status === "disputed" &&
      disputedOrder.feedback?.some((entry) => entry.feedbackType === "complaint"),
    "complaint status and feedback must persist on the owned service order",
  );

  const correctionNeed = await expectStatus(
    api("/api/platform/needs", {
      method: "POST",
      session: platformUser,
      body: {
        requestType: "paper_diagnosis",
        grade: "g3",
        track: "gaokao",
        subject: "math",
        region: "河南",
        problemText: "I need a second service to verify the correction cycle.",
      },
    }),
    201,
    "platform correction-cycle need",
  );
  const correctionOrder = await expectStatus(
    api("/api/platform/orders", {
      method: "POST",
      session: platformUser,
      body: { requestId: correctionNeed.data.need.id },
    }),
    201,
    "platform correction-cycle order",
  );
  const correctionEvidenceCycleOne = await seedCompletedPlatformServiceEvidence(
    correctionOrder.data.order.id,
  );
  const reusedAcrossOrders = await api("/api/platform/outcomes", {
    method: "POST",
    session: platformUser,
    body: { orderId: correctionOrder.data.order.id },
  });
  assert(
    reusedAcrossOrders.status === 409,
    "a retest linked to another order in the same session and path must not be reused",
  );
  await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-v1",
        pathKey: "高三:gaokao:math",
        paperId: correctionEvidenceCycleOne.paperId,
        studyPlanId: correctionEvidenceCycleOne.planId,
        answer: "b",
        reasoning: "E2E correction cycle one bound practice",
        hintLevel: 0,
        durationSeconds: 30,
        platformServiceOrderId: correctionOrder.data.order.id,
      },
    }),
    201,
    "correction-cycle bound practice",
  );
  await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-retest-v1",
        pathKey: "高三:gaokao:math",
        paperId: correctionEvidenceCycleOne.paperId,
        studyPlanId: correctionEvidenceCycleOne.planId,
        answer: "a",
        reasoning: "E2E failed independent retest",
        hintLevel: 0,
        durationSeconds: 30,
        platformServiceOrderId: correctionOrder.data.order.id,
      },
    }),
    201,
    "failed service-order linked retest",
  );
  const notMet = await expectStatus(
    api("/api/platform/outcomes", {
      method: "POST",
      session: platformUser,
      body: { orderId: correctionOrder.data.order.id },
    }),
    201,
    "not-met platform outcome",
  );
  assert(
    notMet.data.outcome?.result === "not_met" &&
      notMet.data.outcome?.status === "correction_required",
    "an incorrect latest independent retest must require correction",
  );
  const correctionStarted = await expectStatus(
    api("/api/platform/feedback", {
      method: "POST",
      session: platformUser,
      body: {
        orderId: correctionOrder.data.order.id,
        feedbackType: "correction_request",
        comment: "再测未通过，进入下一轮纠偏。",
      },
    }),
    201,
    "platform correction request",
  );
  assert(
    correctionStarted.data.orderStatus === "correcting" &&
      correctionStarted.data.currentCycle === 2,
    "correction must preserve cycle one and open cycle two",
  );
  await delay(1_100);
  const correctionEvidenceCycleTwo = await seedCompletedPlatformServiceEvidence(
    correctionOrder.data.order.id,
  );
  await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-v1",
        pathKey: "高三:gaokao:math",
        paperId: correctionEvidenceCycleTwo.paperId,
        studyPlanId: correctionEvidenceCycleTwo.planId,
        answer: "b",
        reasoning: "E2E correction cycle two bound practice",
        hintLevel: 0,
        durationSeconds: 30,
        platformServiceOrderId: correctionOrder.data.order.id,
      },
    }),
    201,
    "corrected-cycle bound practice",
  );
  await expectStatus(
    api("/api/practice/attempts", {
      method: "POST",
      session: platformUser,
      body: {
        questionId: "q-gaokao-monotonicity-retest-v1",
        pathKey: "高三:gaokao:math",
        paperId: correctionEvidenceCycleTwo.paperId,
        studyPlanId: correctionEvidenceCycleTwo.planId,
        answer: "b",
        reasoning: "E2E corrected independent retest",
        hintLevel: 0,
        durationSeconds: 30,
        platformServiceOrderId: correctionOrder.data.order.id,
      },
    }),
    201,
    "corrected service-order linked retest",
  );
  const corrected = await expectStatus(
    api("/api/platform/outcomes", {
      method: "POST",
      session: platformUser,
      body: { orderId: correctionOrder.data.order.id },
    }),
    201,
    "corrected platform outcome",
  );
  assert(
    corrected.data.outcome?.result === "met" && corrected.data.outcome?.cycleNo === 2,
    "corrected evidence must create a new met outcome without overwriting cycle one",
  );
  const correctionHistory = await expectStatus(
    api("/api/platform/orders", { session: platformUser }),
    200,
    "platform correction history",
  );
  const correctedOrder = correctionHistory.data.orders?.find(
    (entry) => entry.id === correctionOrder.data.order.id,
  );
  assert(
    correctedOrder?.outcomes?.length === 2 &&
      correctedOrder.outcomes.some(
        (outcome) => outcome.cycleNo === 1 && outcome.result === "not_met",
      ) &&
      correctedOrder.outcomes.some(
        (outcome) => outcome.cycleNo === 2 && outcome.result === "met",
      ),
    "multi-cycle outcome history must retain both the failed and corrected rounds",
  );

  const isolated = await expectStatus(
    api(`/api/platform/catalog?${allFilters}`, { session: otherUser }),
    200,
    "platform session isolation",
  );
  assert(isolated.data.state?.bookmarkIds?.length === 0, "bookmarks must be session isolated");
  assert(
    isolated.data.state?.learningList?.items?.length === 0,
    "learning lists must be session isolated",
  );
}

function platformPaperForm(orderId, grade, marker) {
  const form = new FormData();
  form.set("title", `Platform bound paper ${marker}`);
  form.set("grade", grade);
  form.set("track", "gaokao");
  form.set("subject", "math");
  form.set("region", grade === "高三" ? "河南" : "全国通用");
  form.set("examYear", "2026");
  form.set("paperType", "平台服务单绑定 E2E");
  form.set("totalScore", "150");
  form.set("privacyAccepted", "true");
  form.set("platformServiceOrderId", orderId);
  form.append(
    "files",
    new Blob(
      [
        Uint8Array.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, marker,
        ]),
      ],
      { type: "image/png" },
    ),
    "platform-bound-paper.png",
  );
  return form;
}

async function seedCompletedPlatformServiceEvidence(orderId, existingPaperId = null) {
  const directory = resolve(
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  const databaseFile = (await readdir(directory)).find(
    (name) => name.endsWith(".sqlite") && name !== "metadata.sqlite",
  );
  assert(databaseFile, "local D1 database file must exist for platform evidence seeding");
  const database = new DatabaseSync(resolve(directory, databaseFile));
  database.exec("PRAGMA busy_timeout = 5000");
  const owned = database
    .prepare(
      `SELECT o.session_id, o.request_id, o.current_cycle,
              r.track, r.subject, r.region
       FROM platform_service_orders o
       JOIN platform_service_requests r ON r.id = o.request_id
       WHERE o.id = ?`,
    )
    .get(orderId);
  assert(owned?.session_id, "seed platform order must exist in D1");

  const paperId = existingPaperId ?? crypto.randomUUID();
  const analysisId = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const planItemId = crypto.randomUUID();
  const cycleOffset = 0;
  try {
    database.exec("BEGIN IMMEDIATE");
    if (existingPaperId) {
      const paper = database
        .prepare(
          `SELECT session_id, grade, track, subject, region
           FROM paper_cases WHERE id = ?`,
        )
        .get(existingPaperId);
      assert(
        paper?.session_id === owned.session_id &&
          paper.grade === "高三" &&
          paper.track === owned.track &&
          paper.subject === owned.subject &&
          paper.region === owned.region,
        "bound paper must preserve the exact service-order context",
      );
      database
        .prepare(
          `UPDATE paper_cases
           SET status = 'analyzed', current_parse_version = 1,
               updated_at = unixepoch() + ?
           WHERE id = ? AND session_id = ?`,
        )
        .run(cycleOffset, paperId, owned.session_id);
    } else {
      database
        .prepare(
          `INSERT INTO paper_cases (
            id, session_id, title, grade, track, subject, region,
            status, current_parse_version, created_at, updated_at
          ) VALUES (?, ?, ?, '高三', ?, ?, ?, 'analyzed', 1,
            unixepoch() + ?, unixepoch() + ?)` ,
        )
        .run(
          paperId,
          owned.session_id,
          `Platform evidence cycle ${owned.current_cycle}`,
          owned.track,
          owned.subject,
          owned.region,
          cycleOffset,
          cycleOffset,
        );
    }
    database
      .prepare(
        `UPDATE platform_service_requests
         SET paper_id = ?, updated_at = unixepoch() + ?
         WHERE id = ? AND session_id = ?`,
      )
      .run(paperId, cycleOffset, owned.request_id, owned.session_id);
    database
      .prepare(
        `INSERT INTO paper_analyses (
          id, paper_id, session_id, parse_version, status, prompt_version,
          provider, model, result_json, completed_at, created_at
        ) VALUES (?, ?, ?, 1, 'succeeded', 'paper-analysis-v1',
          'e2e-seed', 'e2e-seed', '{}', unixepoch() + ?, unixepoch() + ?)`,
      )
      .run(analysisId, paperId, owned.session_id, cycleOffset, cycleOffset);
    database
      .prepare(
        `INSERT INTO study_plans (
          id, session_id, paper_id, analysis_id, title, status, version,
          activated_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'completed', 1,
          unixepoch() + ?, unixepoch() + ?, unixepoch() + ?, unixepoch() + ?)`,
      )
      .run(
        planId,
        owned.session_id,
        paperId,
        analysisId,
        `Platform plan cycle ${owned.current_cycle}`,
        cycleOffset,
        cycleOffset,
        cycleOffset,
        cycleOffset,
      );
    database
      .prepare(
        `INSERT INTO study_plan_items (
          id, plan_id, item_order, title, action_type, instructions,
          evidence_requirement, completion_evidence_text, status,
          completed_at, created_at, updated_at
        ) VALUES (?, ?, 1, 'Independent correction task', 'practice',
          'Complete the assigned correction task.', 'Submit process evidence.',
          'E2E process evidence', 'completed', unixepoch() + ?,
          unixepoch() + ?, unixepoch() + ?)`,
      )
      .run(planItemId, planId, cycleOffset, cycleOffset, cycleOffset);
    database.exec("COMMIT");
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Preserve the original seed failure.
    }
    throw error;
  } finally {
    database.close();
  }
  return { paperId, analysisId, planId };
}

async function readLinkedPlatformRetest(orderId, cycleNo) {
  const database = await openLocalD1ForE2E();
  try {
    return database
      .prepare(
        `SELECT l.attempt_id, a.hint_level, a.is_correct
         FROM platform_service_attempt_links l
         JOIN attempts a ON a.id = l.attempt_id
         WHERE l.order_id = ? AND l.cycle_no = ?
         ORDER BY a.created_at DESC LIMIT 1`,
      )
      .get(orderId, cycleNo);
  } finally {
    database.close();
  }
}

async function setPlatformEvidenceFreshness(
  evidence,
  { stale, parseVersion },
) {
  const database = await openLocalD1ForE2E();
  try {
    database.exec("BEGIN IMMEDIATE");
    database
      .prepare(
        `UPDATE paper_analyses
         SET stale_at = CASE WHEN ? = 1 THEN unixepoch() ELSE NULL END
         WHERE id = ?`,
      )
      .run(stale ? 1 : 0, evidence.analysisId);
    database
      .prepare(
        `UPDATE paper_cases SET current_parse_version = ?, updated_at = unixepoch()
         WHERE id = ?`,
      )
      .run(parseVersion, evidence.paperId);
    database.exec("COMMIT");
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Preserve the original mutation failure.
    }
    throw error;
  } finally {
    database.close();
  }
}

async function setPlatformRequestGrade(orderId, grade) {
  const database = await openLocalD1ForE2E();
  try {
    database
      .prepare(
        `UPDATE platform_service_requests
         SET grade = ?, updated_at = unixepoch()
         WHERE id = (
           SELECT request_id FROM platform_service_orders WHERE id = ?
         )`,
      )
      .run(grade, orderId);
  } finally {
    database.close();
  }
}

async function openLocalD1ForE2E() {
  const directory = resolve(
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  const databaseFile = (await readdir(directory)).find(
    (name) => name.endsWith(".sqlite") && name !== "metadata.sqlite",
  );
  assert(databaseFile, "local D1 database file must exist for E2E inspection");
  const database = new DatabaseSync(resolve(directory, databaseFile));
  database.exec("PRAGMA busy_timeout = 5000");
  return database;
}

async function installUnmatchedAnalysisFixture(paperId, analysisId) {
  const database = await openLocalD1ForE2E();
  const itemId = crypto.randomUUID();
  try {
    const stored = database
      .prepare(
        "SELECT result_json AS resultJson FROM paper_analyses WHERE id = ?",
      )
      .get(analysisId);
    assert(typeof stored?.resultJson === "string", "the rollback fixture needs an analysis");
    const result = JSON.parse(stored.resultJson);
    const teacherMark = "日期栏缺少月份，仅记录答题卡填写格式。";
    database.exec("BEGIN IMMEDIATE");
    database
      .prepare(
        `INSERT INTO paper_items (
           id, paper_id, parse_version, item_order, question_number,
           prompt_text, student_answer, teacher_mark, awarded_points_x100,
           max_points_x100, page_number, confidence_bps, review_status
         ) VALUES (?, ?, 1, 2, '2', ?, ?, ?, NULL, NULL, 1, 10000, 'confirmed')`,
      )
      .run(itemId, paperId, "请填写答题卡日期。", "2026", teacherMark);
    result.findings = result.findings.map((finding) => ({
      ...finding,
      title: "答题卡日期填写格式需要复核",
      explanation: "教师批注只指出日期栏月份缺失，不支持映射到任何数学知识点。",
      evidenceRefs: [
        {
          itemId,
          questionNumber: "2",
          field: "teacherMark",
          quote: teacherMark,
        },
      ],
      recommendedAction: "检查日期栏是否完整填写年月日。",
    }));
    database
      .prepare("UPDATE paper_analyses SET result_json = ? WHERE id = ?")
      .run(JSON.stringify(result), analysisId);
    database.exec("COMMIT");
    return stored.resultJson;
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Preserve the original fixture failure.
    }
    throw error;
  } finally {
    database.close();
  }
}

async function restoreAnalysisResult(analysisId, resultJson) {
  const database = await openLocalD1ForE2E();
  try {
    const restored = database
      .prepare("UPDATE paper_analyses SET result_json = ? WHERE id = ?")
      .run(resultJson, analysisId);
    assert(restored.changes === 1, "the rollback fixture must restore its analysis JSON");
  } finally {
    database.close();
  }
}

async function inspectRemediationPlanState(planId) {
  const database = await openLocalD1ForE2E();
  try {
    const plan = database
      .prepare(
        `SELECT status, activated_at AS activatedAt, version
         FROM study_plans
         WHERE id = ?`,
      )
      .get(planId);
    const cycleCount = Number(
      database
        .prepare("SELECT COUNT(*) AS count FROM remediation_cycles WHERE study_plan_id = ?")
        .get(planId)?.count ?? 0,
    );
    const targetCount = Number(
      database
        .prepare(
          `SELECT COUNT(*) AS count
           FROM remediation_targets t
           JOIN remediation_cycles c ON c.id = t.cycle_id
           WHERE c.study_plan_id = ?`,
        )
        .get(planId)?.count ?? 0,
    );
    const activationAuditCount = Number(
      database
        .prepare(
          `SELECT COUNT(*) AS count
           FROM audit_events
           WHERE action = 'study_plan.activate' AND resource_id = ?`,
        )
        .get(planId)?.count ?? 0,
    );
    const cycleAuditCount = Number(
      database
        .prepare(
          `SELECT COUNT(*) AS count
           FROM audit_events
           WHERE action = 'remediation.cycle.create' AND metadata_json LIKE ?`,
        )
        .get(`%${planId}%`)?.count ?? 0,
    );
    return {
      plan,
      cycleCount,
      targetCount,
      activationAuditCount,
      cycleAuditCount,
    };
  } finally {
    database.close();
  }
}

async function cloneConfirmedAnalysis(sourceAnalysisId) {
  const database = await openLocalD1ForE2E();
  const analysisId = crypto.randomUUID();
  try {
    const result = database
      .prepare(
        `INSERT INTO paper_analyses (
           id, paper_id, session_id, ai_run_id, parse_version, status,
           prompt_version, provider, model, result_json, error_code,
           stale_at, started_at, completed_at
         )
         SELECT ?, paper_id, session_id, ai_run_id, parse_version, status,
                prompt_version, provider, model, result_json, error_code,
                stale_at, started_at, completed_at
         FROM paper_analyses
         WHERE id = ?`,
      )
      .run(analysisId, sourceAnalysisId);
    assert(result.changes === 1, "the recovery fixture must clone one confirmed analysis");
    return analysisId;
  } finally {
    database.close();
  }
}

async function seedConfirmedPaperAnalysis(paperId) {
  const directory = resolve(
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  const databaseFile = (await readdir(directory)).find(
    (name) => name.endsWith(".sqlite") && name !== "metadata.sqlite",
  );
  assert(databaseFile, "local D1 database file must exist for the state-machine E2E seed");
  const database = new DatabaseSync(resolve(directory, databaseFile));
  database.exec("PRAGMA busy_timeout = 5000");
  const paper = database
    .prepare("SELECT session_id FROM paper_cases WHERE id = ?")
    .get(paperId);
  assert(paper?.session_id, "seed paper must exist in D1");

  const itemId = crypto.randomUUID();
  const analysisId = crypto.randomUUID();
  const promptText = "已知函数 f(x)=x²-2x，求其单调区间。";
  const studentAnswer = "f'(x)=2x-2，所以在 (-∞,1) 递减，在 (1,+∞) 递增。";
  const teacherMark = "区间端点书写需要复核。";
  const evidence = (field, quote) => ({
    itemId,
    questionNumber: "1",
    field,
    quote,
  });
  const result = {
    schemaVersion: "paper-analysis-v1",
    summary: {
      headline: "求导方法基本掌握，边界表达需要复核",
      overallAssessment: "已能通过导数判断单调性，但区间端点表达需要专项巩固。",
      totalAwardedScore: 8,
      totalMaxScore: 10,
      limitations: ["当前诊断仅基于一道人工确认题目。"],
    },
    strengths: [
      {
        key: "strength-derivative",
        title: "能够写出正确导数",
        evidenceRefs: [evidence("studentAnswer", "f'(x)=2x-2")],
      },
    ],
    findings: [
      {
        key: "finding-boundary",
        priority: "high",
        type: "format",
        title: "函数单调区间端点表达需要复核",
        explanation: "教师批注明确指出函数单调区间端点书写仍需复核。",
        evidenceRefs: [evidence("teacherMark", teacherMark)],
        recommendedAction: "整理函数单调、递增、递减与端点取舍规则并完成两道变式题。",
      },
      {
        key: "finding-method",
        priority: "medium",
        type: "method",
        title: "需要把求导步骤固化为检查流程",
        explanation: "现有作答包含求导结果，但需要形成可复查步骤。",
        evidenceRefs: [evidence("studentAnswer", "f'(x)=2x-2")],
        recommendedAction: "按求导、零点、符号、区间四步复核。",
      },
    ],
    nextSteps: [
      {
        key: "step-boundary",
        title: "端点表达专项复习",
        objective: "能够根据定义域和导数符号正确书写单调区间。",
        sourceFindingKeys: ["finding-boundary"],
        suggestedMinutes: 20,
        completionEvidence: "提交两道变式题并标注端点取舍理由。",
      },
      {
        key: "step-method",
        title: "建立四步检查清单",
        objective: "把求导判断单调性整理成可重复使用的检查流程。",
        sourceFindingKeys: ["finding-method"],
        suggestedMinutes: 15,
        completionEvidence: "写出四步清单并用原题完成一次复核。",
      },
    ],
    caution: null,
  };

  try {
    database.exec("BEGIN IMMEDIATE");
    database
      .prepare(
        `INSERT INTO paper_items (
          id, paper_id, parse_version, item_order, question_number,
          prompt_text, student_answer, teacher_mark, awarded_points_x100,
          max_points_x100, page_number, confidence_bps, review_status
        ) VALUES (?, ?, 1, 1, '1', ?, ?, ?, 800, 1000, 1, 10000, 'confirmed')`,
      )
      .run(itemId, paperId, promptText, studentAnswer, teacherMark);
    database
      .prepare(
        `INSERT INTO paper_analyses (
          id, paper_id, session_id, parse_version, status, prompt_version,
          provider, model, result_json, completed_at
        ) VALUES (?, ?, ?, 1, 'succeeded', 'paper-analysis-v1',
          'e2e-seed', 'e2e-seed', ?, unixepoch())`,
      )
      .run(analysisId, paperId, paper.session_id, JSON.stringify(result));
    database
      .prepare(
        `UPDATE paper_cases
         SET status = 'analyzed', current_parse_version = 1,
             last_error_code = NULL, updated_at = unixepoch()
         WHERE id = ? AND session_id = ?`,
      )
      .run(paperId, paper.session_id);
    database.exec("COMMIT");
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Preserve the original seed failure.
    }
    throw error;
  } finally {
    database.close();
  }
  return analysisId;
}

async function completeRemediationTargets(
  session,
  initialCycle,
  { verifyGuardrails = false } = {},
) {
  let cycle = initialCycle;
  const targetCount = cycle.targetCount;
  for (let targetIndex = 0; targetIndex < targetCount; targetIndex += 1) {
    const target = cycle.currentTarget;
    assert(
      target?.status === "current" && target.order === targetIndex + 1,
      "remediation must expose exactly the next ordered target",
    );
    assert(
      target.exercises?.length === 3 &&
        target.content?.methodSteps?.length >= 6 &&
        target.content?.workedExamples?.length >= 1 &&
        target.exercises.find((exercise) => exercise.tier === "easy")?.status ===
          "available" &&
        target.exercises
          .filter((exercise) => exercise.tier !== "easy")
          .every((exercise) => exercise.status === "locked"),
      "each current target must begin with only its easy exercise available",
    );

    if (verifyGuardrails && targetIndex === 0) {
      const earlyMastery = await api(
        `/api/remediation/targets/${target.id}/mastery`,
        {
          method: "POST",
          session,
          body: { expectedCycleVersion: cycle.version },
        },
      );
      assert(
        earlyMastery.status === 409,
        "Demo mastery must remain locked before all three tiers are attempted",
      );
      const medium = target.exercises.find((exercise) => exercise.tier === "medium");
      const outOfOrderAttempt = await api(
        `/api/remediation/targets/${target.id}/attempts`,
        {
          method: "POST",
          session,
          body: {
            exerciseId: medium.id,
            answer: "A",
            expectedCycleVersion: cycle.version,
          },
        },
      );
      assert(
        outOfOrderAttempt.status === 409,
        "medium remediation must not be accepted before easy",
      );
    }

    for (const tier of ["easy", "medium", "gaokao"]) {
      const latestTarget = cycle.targets.find((item) => item.id === target.id);
      const exercise = latestTarget.exercises.find((item) => item.tier === tier);
      assert(
        exercise?.status === "available",
        `${tier} remediation must unlock only after its prerequisite tier`,
      );
      const previousVersion = cycle.version;
      const attemptResult = await expectStatus(
        api(`/api/remediation/targets/${target.id}/attempts`, {
          method: "POST",
          session,
          body: {
            exerciseId: exercise.id,
            answer: "A",
            expectedCycleVersion: previousVersion,
          },
        }),
        201,
        `${tier} remediation attempt`,
      );
      assert(
        attemptResult.data.attempt?.tier === tier &&
          typeof attemptResult.data.attempt?.isCorrect === "boolean" &&
          attemptResult.data.attempt?.explanationSteps?.length >= 5 &&
          attemptResult.data.cycle?.version === previousVersion + 1,
        "a remediation attempt must be graded and advance the server-owned cycle version",
      );
      cycle = attemptResult.data.cycle;
    }

    const previousVersion = cycle.version;
    const masteryResult = await expectStatus(
      api(`/api/remediation/targets/${target.id}/mastery`, {
        method: "POST",
        session,
        body: { expectedCycleVersion: previousVersion },
      }),
      200,
      "Demo mastery after all remediation tiers",
    );
    assert(
      masteryResult.data.target?.status === "demo_mastered" &&
        masteryResult.data.target?.masteryStatus === "demo_mastered" &&
        masteryResult.data.target?.formalMastery === false &&
        masteryResult.data.cycle?.version === previousVersion + 1,
      "three attempted tiers may produce only Demo mastery",
    );
    cycle = masteryResult.data.cycle;
  }
  return cycle;
}

function remediationMockFixtureAnswer(item) {
  const prompt = item.prompt;
  if (prompt.includes("x²-4x+3")) return { p1: "(-∞,2]", p2: "-1" };
  if (prompt.includes("g(x)=x³-3x")) return { p1: "-1,1", p2: "(-2,2)" };
  if (prompt.includes("x²-2ax+1")) return { p1: "a≤1", p2: "a≤1" };
  const fixtures = [
    ["x+a/x", "B"],
    ["e^(-x)", "C"],
    ["ln x", "C"],
    ["三个不同实根", "B"],
    ["(1+i)²", "2i"],
    ["正确选项字母的完整集合", "AC"],
    ["下列命题正确", ["A", "C"]],
  ];
  const match = fixtures.find(([fragment]) => prompt.includes(fragment));
  assert(match, `unexpected remediation assessment fixture: ${prompt}`);
  return match[1];
}

function remediationFullExamFixtureAnswer(item) {
  const objective = {
    1: "A",
    2: "B",
    3: "B",
    4: "B",
    5: "B",
    6: "C",
    7: "A",
    8: "C",
    9: ["A", "B", "C"],
    10: ["A", "B", "C"],
    11: ["A", "B", "C"],
    12: "4/3",
    13: "20/21",
    14: "13/10",
  };
  if (objective[item.questionNumber]) return objective[item.questionNumber];
  const solutions = {
    15: "分子分母同乘1+i，(2+i)(1+i)/2=(1+3i)/2。复平面内是圆心w、半径1的圆，|w|=√10/2，故最小值为|w|-1=(√10-2)/2；最近点可取到。",
    16: "1/[(k+1)(k+2)]=1/(k+1)-1/(k+2)，相消得S_n=1/2-1/(n+2)=n/[2(n+2)]。由25n≥24(n+2)，得n≥48，所以最小为48，即n=48。",
    17: "由e=√3/2得b²=a²/4，代点得a²=5、b²=5/4，所以x²+4y²=5。联立直线得到(1+4k²)x²+16kx+11=0，相切时Δ=0，即k²=11/20，所以k=±√55/10。",
    18: "f'=3(x²-a)。a≤0时在R上严格递增；a>0时临界点为-√a、√a，在(-√a,√a)递减，其余递增，极值为2a^(3/2)、-2a^(3/2)。三个交点需2<2a^(3/2)，故a>1；a=1出现重根，边界不取。",
    19: "相邻次序期望分别为c_i+(1-p_i)c_j与c_j+(1-p_j)c_i，故按p_i/c_i即成功率/耗时降序。比值为0.4、0.3、0.25，顺序C→B→A。E=1+(3/5)*2+(3/5)*(2/5)*3=73/25=2.92分钟，即175.2秒，精确到整数秒为175秒。",
  };
  const answer = solutions[item.questionNumber];
  assert(answer, `unexpected full-exam question number: ${item.questionNumber}`);
  return answer;
}

function countQuestionTypes(items) {
  return items.reduce((counts, item) => {
    counts[item.questionType] = (counts[item.questionType] ?? 0) + 1;
    return counts;
  }, {});
}

function rawHttp(path, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolveRequest, rejectRequest) => {
    const request = httpRequest(
      `${baseUrl}${path}`,
      { method, headers },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          text += chunk;
        });
        response.on("end", () => {
          let data = {};
          if (text) {
            try {
              data = JSON.parse(text);
            } catch {
              data = { raw: text };
            }
          }
          resolveRequest({ status: response.statusCode ?? 0, data });
        });
      },
    );
    request.on("error", rejectRequest);
    if (body !== undefined) request.write(body);
    request.end();
  });
}

async function api(
  path,
  { method = "GET", session, body, headers = {}, contentType = "application/json" } = {},
) {
  const requestHeaders = new Headers(headers);
  if (session?.cookie) requestHeaders.set("Cookie", session.cookie);
  let requestBody;
  if (body !== undefined) {
    requestHeaders.set("Content-Type", contentType);
    requestBody = typeof body === "string" ? body : JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: requestBody,
  });
  const setCookie = response.headers.get("set-cookie");
  if (session && setCookie) session.cookie = setCookie.split(";", 1)[0];
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  return { status: response.status, data, headers: response.headers };
}

async function formApi(path, form, session) {
  const headers = new Headers();
  if (session?.cookie) headers.set("Cookie", session.cookie);
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: form,
  });
  const setCookie = response.headers.get("set-cookie");
  if (session && setCookie) session.cookie = setCookie.split(";", 1)[0];
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  return { status: response.status, data };
}

async function retryWorkerRestart(operation, attempts = 3) {
  let result;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    result = await operation();
    if (
      result.status !== 503 ||
      !String(result.data?.raw ?? "").includes("restarted mid-request")
    ) {
      return result;
    }
    await delay(250);
  }
  return result;
}

async function expectStatus(promise, expected, label) {
  const result = await promise;
  assert(
    result.status === expected,
    `${label} returned ${result.status}, expected ${expected}: ${JSON.stringify(result.data)}`,
  );
  return result;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForHealth(processHandle, url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (processHandle.exitCode !== null) {
      throw new Error(`E2E Worker exited with ${processHandle.exitCode}`);
    }
    try {
      const response = await fetch(url);
      if (response.status === 200 || response.status === 503) return;
    } catch {
      // The local Worker is still starting.
    }
    await delay(250);
  }
  throw new Error("Timed out waiting for the E2E Worker");
}

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}
