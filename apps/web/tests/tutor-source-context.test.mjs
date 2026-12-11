import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildTutorInput,
  canonicaliseTutorFeedback,
  LlmOutputError,
  validateTutorFeedback,
} from "../lib/llm/prompt.ts";
import {
  reconcileTutorSourceLinks,
  TutorSourceLinkConflictError,
} from "../lib/llm/tutor-source-links.ts";

const projectRoot = new URL("../", import.meta.url);

test("AI tutor context is loaded server-side from owner-scoped resources", async () => {
  const [route, client, prompt] = await Promise.all([
    readFile(new URL("app/api/ai/tutor/route.ts", projectRoot), "utf8"),
    readFile(new URL("lib/llm/client.ts", projectRoot), "utf8"),
    readFile(new URL("lib/llm/prompt.ts", projectRoot), "utf8"),
  ]);

  assert.match(route, /loadTutorSourceContext\(sessionId, context\)/);
  assert.match(
    route,
    /eq\(paperCases\.sessionId, sessionId\)/,
    "paper source must be scoped to the current session",
  );
  assert.match(
    route,
    /eq\(paperAnalyses\.sessionId, sessionId\)/,
    "analysis source must be scoped to the current session",
  );
  assert.match(
    route,
    /eq\(studyPlans\.sessionId, sessionId\)/,
    "plan source must be scoped to the current session",
  );
  assert.match(route, /eq\(remediationCycles\.sessionId, sessionId\)/);
  assert.match(route, /eq\(remediationContentCards\.releaseStatus, "demo_only"\)/);
  assert.match(route, /remediation\.target\.status === "locked"/);
  assert.match(route, /formalMastery: false/);
  assert.match(route, /eq\(questions\.reviewStatus, "published"\)/);
  assert.match(route, /approvedSourceContext: sourceContext\.serialized/);
  assert.match(route, /sourceRefs: sourceContext\.sourceRefs/);
  const sourceLoader = route.slice(
    route.indexOf("async function loadTutorSourceContext"),
    route.indexOf("async function resolveOwnedTutorSourceLinks"),
  );
  assert.ok(
    sourceLoader.indexOf("await resolveOwnedTutorSourceLinks") <
      sourceLoader.indexOf("if (paperId)"),
    "downstream ids must resolve their owner-scoped paper before paper context is loaded",
  );
  assert.match(sourceLoader, /const analysisId = resolvedSources\.analysisId/);
  assert.match(sourceLoader, /const planId = resolvedSources\.planId/);
  assert.match(sourceLoader, /const cycleId = resolvedSources\.cycleId/);
  assert.match(sourceLoader, /paper\.grade !== context\.grade/);
  assert.match(sourceLoader, /paper\.track !== context\.track/);
  assert.match(sourceLoader, /paper\.subject !== context\.subject/);
  assert.match(sourceLoader, /effectiveContext = \{ \.\.\.context, region: gradingRegion \}/);
  assert.match(route, /eq\(remediationCycles\.id, context\.cycleId\)/);
  assert.match(route, /eq\(remediationTargets\.id, context\.targetId\)/);
  assert.doesNotMatch(
    route,
    /studyPlans\.title|title:\s*limited\(plan\.title/,
    "the tutor source loader must never select or serialize the study plan title",
  );

  const validationStart = route.indexOf("function validateContext");
  const loaderStart = route.indexOf("async function loadTutorSourceContext");
  const validation = route.slice(validationStart, loaderStart);
  assert.match(validation, /optionalId\(context\.paperId/);
  assert.match(validation, /optionalId\(context\.analysisId/);
  assert.match(validation, /optionalId\(context\.planId/);
  assert.match(validation, /optionalId\(context\.cycleId/);
  assert.match(validation, /optionalId\(context\.targetId/);
  assert.doesNotMatch(
    validation,
    /approvedSourceContext|reportJson|planJson/,
    "the browser must not be allowed to inject trusted source text",
  );

  assert.match(client, /approvedSourceContext: sourceContext\.serialized|approvedSourceContext\?: string/);
  assert.match(client, /const input = buildTutorInput\(/);
  assert.match(client, /content: args\.input/);
  assert.match(prompt, /SERVER_VERIFIED_SOURCE_CONTEXT/);
  assert.match(prompt, /只能作为知识、方法与学习证据/);
  assert.match(prompt, /demo_only/);
  assert.doesNotMatch(prompt, /主题：函数单调性/);
});

test("downstream tutor ids resolve one canonical paper and linked chain", () => {
  assert.deepEqual(
    reconcileTutorSourceLinks(
      { analysisId: "analysis-1" },
      [
        {
          kind: "analysis",
          sourceId: "analysis-1",
          paperId: "paper-henan",
        },
      ],
    ),
    { analysisId: "analysis-1", paperId: "paper-henan" },
  );

  assert.deepEqual(
    reconcileTutorSourceLinks(
      { planId: "plan-1" },
      [
        {
          kind: "plan",
          sourceId: "plan-1",
          paperId: "paper-zhejiang",
          analysisId: "analysis-zhejiang",
        },
      ],
    ),
    {
      planId: "plan-1",
      paperId: "paper-zhejiang",
      analysisId: "analysis-zhejiang",
    },
  );

  const targetChain = reconcileTutorSourceLinks(
    {},
    [
      {
        kind: "target",
        sourceId: "target-1",
        paperId: "paper-beijing",
        analysisId: "analysis-beijing",
        planId: "plan-beijing",
        cycleId: "cycle-beijing",
      },
    ],
  );
  assert.deepEqual(targetChain, {
    paperId: "paper-beijing",
    analysisId: "analysis-beijing",
    planId: "plan-beijing",
    cycleId: "cycle-beijing",
  });

  assert.throws(
    () =>
      reconcileTutorSourceLinks(
        { paperId: "paper-client" },
        [
          {
            kind: "cycle",
            sourceId: "cycle-1",
            paperId: "paper-owned",
            analysisId: "analysis-owned",
            planId: "plan-owned",
          },
        ],
      ),
    TutorSourceLinkConflictError,
  );
});

test("AI tutor request context strips the study plan title before provider egress", () => {
  const sensitiveTitle = "SENSITIVE_PLAN_TITLE_7F2A9C_DO_NOT_SEND";
  const input = buildTutorInput(
    "我下一步应该做什么？",
    "socratic",
    {
      grade: "高三",
      track: "gaokao",
      subject: "math",
      region: "河南",
      section: "report",
      planId: "plan-safe-1",
    },
    JSON.stringify({
      plan: {
        id: "plan-safe-1",
        title: sensitiveTitle,
        status: "active",
        version: 3,
        items: [
          {
            title: "导数步骤复盘",
            instructions: "重做一道同类题。",
            evidenceRequirement: "提交完整过程。",
            status: "pending",
          },
        ],
      },
    }),
  );

  assert.equal(input.includes(sensitiveTitle), false);
  assert.match(input, /"id":"plan-safe-1"/);
  assert.match(input, /导数步骤复盘/);
});

test("AI tutor response validator rejects extra root, gap, and nextAction fields", () => {
  const validFeedback = {
    verdict: "partial",
    strengths: ["已识别函数的对称轴。"],
    gaps: [
      {
        code: "boundary_check",
        evidence: "尚未检查 a=1。",
        explanation: "临界值决定结论是否完整。",
      },
    ],
    nextAction: {
      kind: "socratic_question",
      text: "当 a=1 时，区间端点会发生什么？",
    },
    caution: null,
  };

  assert.equal(validateTutorFeedback(validFeedback).verdict, "partial");
  assert.throws(
    () => validateTutorFeedback({ ...validFeedback, hiddenRoot: "drop-me" }),
    LlmOutputError,
  );
  assert.throws(
    () =>
      validateTutorFeedback({
        ...validFeedback,
        gaps: [{ ...validFeedback.gaps[0], hiddenGap: "drop-me" }],
      }),
    LlmOutputError,
  );
  assert.throws(
    () =>
      validateTutorFeedback({
        ...validFeedback,
        nextAction: { ...validFeedback.nextAction, hiddenAction: "drop-me" },
      }),
    LlmOutputError,
  );
  const projectedFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    verdict: "部分掌握",
    hiddenRoot: "drop-me",
    gaps: [{ ...validFeedback.gaps[0], hiddenGap: "drop-me" }],
    nextAction: {
      ...validFeedback.nextAction,
      kind: "苏格拉底式提问",
      hiddenAction: "drop-me",
    },
  });
  assert.deepEqual(validateTutorFeedback(projectedFeedback), validFeedback);

  const singletonFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    strengths: validFeedback.strengths[0],
    gaps: validFeedback.gaps[0],
    caution: undefined,
  });
  assert.deepEqual(validateTutorFeedback(singletonFeedback), validFeedback);

  const objectStrengthFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    strengths: [{ title: validFeedback.strengths[0], ignored: "drop-me" }],
  });
  assert.deepEqual(validateTutorFeedback(objectStrengthFeedback), validFeedback);

  const invalidOptionalFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    strengths: [{ unknown: true }],
    gaps: [{ code: "incomplete" }],
  });
  assert.deepEqual(validateTutorFeedback(invalidOptionalFeedback), {
    ...validFeedback,
    strengths: [],
    gaps: [],
  });

  const alternateActionFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    nextAction: {
      type: "ask_question",
      question: validFeedback.nextAction.text,
    },
  });
  assert.deepEqual(validateTutorFeedback(alternateActionFeedback), validFeedback);

  const nestedActionFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    nextAction: {
      type: "ask_question",
      payload: [{ 下一问: validFeedback.nextAction.text }],
    },
  });
  assert.deepEqual(validateTutorFeedback(nestedActionFeedback), validFeedback);

  const unknownVerdictFeedback = canonicaliseTutorFeedback({
    ...validFeedback,
    verdict: "provider-specific-label",
  });
  assert.equal(validateTutorFeedback(unknownVerdictFeedback).verdict, "cannot_assess");
});
