import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  AcceptanceError,
  assertManagedStateFile,
  buildReviewDocument,
  buildSafeFileEvidence,
  cleanupCompletedRun,
  finalisePassingReport,
  findReusableWorkflow,
  parseCliArgs,
  resolveManagedRunPaths,
  safeReportContainsPrivateContent,
  validateLocalFileBatch,
  validateHealthPayload,
  validateExistingReport,
  validateLearningRecords,
  validateReviewDocument,
  validateTutor,
} from "../scripts/live-provider-acceptance.mjs";

test("a passing acceptance report removes stale failure metadata", () => {
  const report = {
    outcome: "NO_GO",
    failure: { code: "old_failure", status: 502, message: "old failure" },
    nextAction: { status: "human_review_required" },
  };
  const summary = { paperId: "paper-0001" };

  assert.equal(
    finalisePassingReport(report, summary, "2026-07-19T00:00:00.000Z"),
    report,
  );
  assert.deepEqual(report, {
    outcome: "PASS",
    finishedAt: "2026-07-19T00:00:00.000Z",
    summary,
  });
});

test("private completion cleanup removes review before state and stops on review failure", async () => {
  const removed = [];
  await cleanupCompletedRun(
    { reviewPath: "review.json", statePath: "state.json" },
    async (path) => removed.push(path),
  );
  assert.deepEqual(removed, ["review.json", "state.json"]);

  const failed = [];
  await assert.rejects(
    cleanupCompletedRun(
      { reviewPath: "review.json", statePath: "state.json" },
      async (path) => {
        failed.push(path);
        throw new Error("simulated review cleanup failure");
      },
    ),
  );
  assert.deepEqual(failed, ["review.json"]);
});

test("tutor provenance accepts the application run id from the top-level response", () => {
  const expected = {
    paperId: "paper-0001",
    analysisId: "analysis-0001",
    planId: "plan-0001",
  };
  const result = validateTutor(
    {
      runId: "tutor-run-0001",
      feedback: { verdict: "partial" },
      provenance: {
        aiGenerated: true,
        provider: "real-provider",
        model: "real-model",
        promptVersion: "prompt-v3",
        sourceRefs: [
          { type: "paper", id: expected.paperId },
          { type: "analysis", id: expected.analysisId },
          { type: "plan", id: expected.planId },
        ],
      },
    },
    expected,
  );

  assert.equal(result.runId, "tutor-run-0001");
  assert.equal(result.provenance.runId, "tutor-run-0001");
  assert.deepEqual(result.sourceTypes, ["analysis", "paper", "plan"]);
});

test("live acceptance resumes only from a fully archived safe checkpoint", () => {
  const report = {
    steps: [
      {
        name: "paper_analysis",
        httpStatus: 201,
        evidence: {
          analysisId: "analysis-0001",
          provenance: { provider: "real", model: "real-model" },
        },
      },
      {
        name: "study_plan_activate",
        httpStatus: 200,
        evidence: { planId: "plan-0001" },
      },
      {
        name: "practice",
        httpStatus: 201,
        evidence: { attemptId: "attempt-practice-0001" },
      },
      {
        name: "study_plan_item_complete",
        httpStatus: 200,
        evidence: { planId: "plan-0001", planItemId: "plan-item-0001" },
      },
      {
        name: "retest",
        httpStatus: 201,
        evidence: { attemptId: "attempt-retest-0001" },
      },
      {
        name: "learning_archive",
        httpStatus: 200,
        evidence: { status: "persisted" },
      },
    ],
  };

  assert.deepEqual(findReusableWorkflow(report), {
    analysis: {
      id: "analysis-0001",
      provenance: { provider: "real", model: "real-model" },
    },
    activePlan: { id: "plan-0001" },
    completedPlanItemId: "plan-item-0001",
    practice: { attemptId: "attempt-practice-0001" },
    retest: { attemptId: "attempt-retest-0001" },
  });
  assert.equal(findReusableWorkflow({ steps: [] }), null);
  assert.throws(
    () => findReusableWorkflow({ steps: report.steps.slice(0, -1) }),
    (error) =>
      error instanceof AcceptanceError && error.code === "workflow_checkpoint_invalid",
  );
  assert.throws(
    () =>
      findReusableWorkflow({
        steps: report.steps.map((step) =>
          step.name === "practice" ? { ...step, httpStatus: 500 } : step,
        ),
      }),
    (error) =>
      error instanceof AcceptanceError && error.code === "workflow_checkpoint_invalid",
  );
});

test("continue validates the existing safe report identity instead of rebuilding it", () => {
  const state = {
    runId: "run-managed-12345678",
    baseUrl: "http://127.0.0.1:8788",
    paperId: "paper-managed-12345678",
    parseVersion: 1,
    itemIds: ["item-managed-12345678"],
    files: [{ assetOrder: 1, sha256: "a".repeat(64) }],
    extractionProvenance: {
      provider: "real-provider",
      model: "real-model",
      runId: "extract-run-12345678",
    },
  };
  const report = {
    schemaVersion: "live-provider-acceptance-v1",
    runId: state.runId,
    phase: "prepare",
    outcome: "NEEDS_HUMAN_CONFIRMATION",
    nextAction: { status: "human_review_required" },
    target: { baseUrl: state.baseUrl },
    files: state.files,
    steps: [
      { name: "health", httpStatus: 200, evidence: { status: "ready" } },
      { name: "student_session", httpStatus: 200, evidence: { status: "ready" } },
      {
        name: "catalog",
        httpStatus: 200,
        evidence: {
          status: "ready",
          selectedQuestionIds: ["question-1", "question-2"],
        },
      },
      {
        name: "paper_upload",
        httpStatus: 201,
        evidence: { paperId: state.paperId, assetCount: 1 },
      },
      {
        name: "paper_extract",
        httpStatus: 200,
        evidence: {
          paperId: state.paperId,
          parseVersion: state.parseVersion,
          itemCount: state.itemIds.length,
          provenance: state.extractionProvenance,
        },
      },
    ],
    assertions: [
      { name: "real_provider_configured", passed: true },
      {
        name: "accepted_files_are_supported",
        passed: true,
        evidence: { assetCount: 1 },
      },
      {
        name: "real_extraction_succeeded",
        passed: true,
        evidence: {
          provider: state.extractionProvenance.provider,
          model: state.extractionProvenance.model,
          requestId: state.extractionProvenance.runId,
        },
      },
      {
        name: "extraction_returned_items",
        passed: true,
        evidence: { itemCount: state.itemIds.length },
      },
      { name: "safe_report_excludes_paper_content", passed: true },
    ],
  };
  assert.equal(validateExistingReport(report, state), report);
  assert.throws(
    () => validateExistingReport({ ...report, runId: "run-other-12345678" }, state),
    (error) => error instanceof AcceptanceError && error.code === "report_invalid",
  );
  assert.throws(
    () => validateExistingReport({ ...report, authorization: "Bearer secret" }, state),
    (error) => error instanceof AcceptanceError && error.code === "report_invalid",
  );
  assert.throws(
    () => validateExistingReport({ ...report, steps: [], assertions: [] }, state),
    (error) => error instanceof AcceptanceError && error.code === "report_invalid",
  );
  assert.throws(
    () =>
      validateExistingReport(
        {
          ...report,
          steps: report.steps.map((step) =>
            step.name === "paper_extract"
              ? {
                  ...step,
                  evidence: { ...step.evidence, paperId: "paper-other-12345678" },
                }
              : step,
          ),
        },
        state,
      ),
    (error) => error instanceof AcceptanceError && error.code === "report_invalid",
  );
});

test("live acceptance CLI accepts multiple local paper files", () => {
  const options = parseCliArgs([
    "prepare",
    "--base-url",
    "http://127.0.0.1:8788",
    "--file",
    "anonymous-1.png",
    "--file",
    "anonymous-2.pdf",
    "--privacy-accepted",
  ]);

  assert.equal(options.command, "prepare");
  assert.equal(options.baseUrl, "http://127.0.0.1:8788");
  assert.deepEqual(options.files, ["anonymous-1.png", "anonymous-2.pdf"]);
  assert.equal(options.privacyAccepted, true);
});

test("health validation is NO-GO when the real provider is not configured", () => {
  assert.throws(
    () =>
      validateHealthPayload({
        status: "degraded",
        database: "ready",
        storage: "configured",
        llm: "not_configured",
        paperVision: "not_configured",
      }),
    (error) => {
      assert(error instanceof AcceptanceError);
      assert.equal(error.code, "provider_not_configured");
      assert.equal(error.outcome, "NO_GO");
      return true;
    },
  );
});

test("safe file evidence never retains paths, names, or bytes", () => {
  const evidence = buildSafeFileEvidence([
    {
      originalPath: "D:/private/student-name-paper.pdf",
      originalName: "student-name-paper.pdf",
      bytes: Buffer.from("private paper text"),
      sha256: "a".repeat(64),
      byteSize: 18,
      contentType: "application/pdf",
    },
  ]);

  assert.deepEqual(evidence, [
    {
      assetOrder: 1,
      sha256: "a".repeat(64),
    },
  ]);
  assert.doesNotMatch(JSON.stringify(evidence), /student-name|private paper text|originalPath/);
});

test("prepare review payload requires explicit human confirmation and real attempts", () => {
  const review = buildReviewDocument({
    runId: "run-acceptance-1234",
    paperId: "paper-acceptance-1234",
    parseVersion: 1,
    items: [
      {
        id: "item-acceptance-1234",
        questionNumber: "1",
        promptText: "temporary extracted question",
        studentAnswer: "temporary answer",
        teacherMark: null,
        awardedScore: 4,
        maxScore: 5,
        pageNumber: 1,
        confidence: 0.72,
      },
    ],
    practiceQuestion: {
      id: "question-practice-1234",
      prompt: "practice prompt",
      options: [{ id: "a", text: "A" }],
      version: "practice-v1",
    },
    retestQuestion: {
      id: "question-retest-1234",
      prompt: "retest prompt",
      options: [{ id: "b", text: "B" }],
      version: "retest-v1",
    },
  });
  const state = {
    runId: review.runId,
    paperId: review.paperId,
    parseVersion: review.parseVersion,
    itemIds: ["item-acceptance-1234"],
  };

  assert.equal(review.items[0].needsExtraAttention, true);
  assert.equal(review.humanConfirmation.reviewedAllItems, false);
  assert.equal(review.practice.answer, "");
  assert.throws(
    () => validateReviewDocument(review, state),
    (error) => {
      assert.equal(error.code, "human_confirmation_required");
      assert.equal(error.outcome, "NEEDS_HUMAN_CONFIRMATION");
      return true;
    },
  );
});

test("audit report privacy guard rejects OCR content and session credentials", () => {
  const safe = {
    runId: "run-12345678",
    files: [{ assetOrder: 1, sha256: "b".repeat(64) }],
    steps: [{ name: "extract", evidence: { itemCount: 3, provider: "zhipu" } }],
  };
  assert.equal(safeReportContainsPrivateContent(safe), false);
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, promptText: "private OCR content" }),
    true,
  );
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, sessionCookie: "demo_session=secret" }),
    true,
  );
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, originalName: "student-paper.pdf" }),
    true,
  );
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, Authorization: "Bearer secret" }),
    true,
  );
  assert.equal(safeReportContainsPrivateContent({ ...safe, apiKey: "secret" }), true);
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, OPENAI_API_KEY: "secret" }),
    true,
  );
  assert.equal(safeReportContainsPrivateContent({ ...safe, ocrMarkdown: "private" }), true);
  assert.equal(
    safeReportContainsPrivateContent({ ...safe, studentResponse: "private" }),
    true,
  );
  assert.equal(safeReportContainsPrivateContent({ ...safe, teacherNote: "private" }), true);
});

test("learning archive evidence binds every record to this workflow identity", () => {
  const expected = {
    paperId: "paper-current-0001",
    analysisId: "analysis-current-0001",
    planId: "plan-current-0001",
    planItemId: "plan-item-current-0001",
    practiceAttemptId: "attempt-practice-current-0001",
    retestAttemptId: "attempt-retest-current-0001",
    practiceQuestionId: "question-practice-current-0001",
    retestQuestionId: "question-retest-current-0001",
  };
  const records = [
    { type: "paper.upload", paperId: expected.paperId, resourceId: expected.paperId },
    { type: "paper.extract", paperId: expected.paperId, resourceId: expected.paperId },
    {
      type: "paper.parse.confirm",
      paperId: expected.paperId,
      resourceId: expected.paperId,
    },
    {
      type: "paper.analyze",
      paperId: expected.paperId,
      resourceId: expected.analysisId,
    },
    {
      type: "study_plan.create",
      paperId: expected.paperId,
      resourceId: expected.planId,
    },
    {
      type: "study_plan.activate",
      paperId: expected.paperId,
      resourceId: expected.planId,
    },
    {
      type: "study_plan.item.complete",
      paperId: expected.paperId,
      planId: expected.planId,
      resourceId: expected.planItemId,
    },
    {
      id: expected.practiceAttemptId,
      type: "practice.attempt",
      resourceId: expected.practiceQuestionId,
    },
    {
      id: expected.retestAttemptId,
      type: "practice.attempt",
      resourceId: expected.retestQuestionId,
    },
  ];

  assert.equal(validateLearningRecords(records, expected).requiredRecordCount, 9);
  assert.throws(
    () =>
      validateLearningRecords(
        records.map((record) =>
          record.id === expected.practiceAttemptId
            ? { ...record, id: "attempt-old-practice-0001" }
            : record,
        ),
        expected,
      ),
    (error) => error instanceof AcceptanceError && error.code === "learning_archive_incomplete",
  );
  assert.throws(
    () =>
      validateLearningRecords(
        records.map((record) =>
          record.type === "study_plan.item.complete"
            ? { ...record, planId: "plan-old-0001" }
            : record,
        ),
        expected,
      ),
    (error) => error instanceof AcceptanceError && error.code === "learning_archive_incomplete",
  );
});

test("continue locks report and review files to its managed run directory", () => {
  const runId = "run-managed-12345678";
  const managedStatePath = fileURLToPath(
    new URL(`../outputs/live-acceptance/${runId}/state.json`, import.meta.url),
  );
  const managedState = {
    runId,
    paths: {
      report: fileURLToPath(
        new URL(`../outputs/live-acceptance/${runId}/report.json`, import.meta.url),
      ),
      review: fileURLToPath(
        new URL(`../outputs/live-acceptance/${runId}/review.json`, import.meta.url),
      ),
    },
  };

  const result = resolveManagedRunPaths(managedStatePath, managedState);
  assert.match(result.reportPath, /outputs[\\/]live-acceptance[\\/]run-managed-12345678[\\/]report\.json$/);
  assert.throws(
    () =>
      resolveManagedRunPaths(managedStatePath, {
        ...managedState,
        paths: { ...managedState.paths, review: "D:/unrelated/victim.json" },
      }),
    (error) => {
      assert(error instanceof AcceptanceError);
      assert.equal(error.code, "state_paths_mismatch");
      return true;
    },
  );
  assert.throws(
    () => resolveManagedRunPaths("D:/unrelated/state.json", managedState),
    (error) => {
      assert(error instanceof AcceptanceError);
      assert.equal(error.code, "state_path_unmanaged");
      return true;
    },
  );
});

test("managed state loading rejects a symbolic-link state file", async (context) => {
  const suffix = randomUUID();
  const runId = `run-link-${suffix}`;
  const runDirectory = fileURLToPath(
    new URL(`../outputs/live-acceptance/${runId}/`, import.meta.url),
  );
  const statePath = fileURLToPath(
    new URL(`../outputs/live-acceptance/${runId}/state.json`, import.meta.url),
  );
  const targetPath = fileURLToPath(
    new URL(`../outputs/${runId}-outside-state.json`, import.meta.url),
  );
  await mkdir(runDirectory, { recursive: true });
  await writeFile(targetPath, "{}", "utf8");
  try {
    try {
      await symlink(targetPath, statePath, "file");
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error?.code)) {
        context.skip("当前 Windows 环境不允许创建测试用文件软链接");
        return;
      }
      throw error;
    }
    await assert.rejects(
      assertManagedStateFile(statePath),
      (error) => error instanceof AcceptanceError && error.code === "state_file_unsafe",
    );
  } finally {
    await rm(runDirectory, { recursive: true, force: true });
    await rm(targetPath, { force: true });
  }
});

test("local paper files are bounded before their bytes are read", () => {
  assert.deepEqual(
    validateLocalFileBatch([{ byteSize: 2 * 1024 * 1024 }, { byteSize: 3 * 1024 * 1024 }]),
    { fileCount: 2, totalBytes: 5 * 1024 * 1024 },
  );
  assert.throws(
    () => validateLocalFileBatch([{ byteSize: 10 * 1024 * 1024 + 1 }]),
    (error) => error instanceof AcceptanceError && error.code === "file_too_large",
  );
  assert.throws(
    () => validateLocalFileBatch(Array.from({ length: 9 }, () => ({ byteSize: 1 }))),
    (error) => error instanceof AcceptanceError && error.code === "too_many_files",
  );
});
