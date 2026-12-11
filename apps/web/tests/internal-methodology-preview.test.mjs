import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import ts from "typescript";

const webRoot = new URL("../", import.meta.url);

async function loadAccessModule() {
  const source = await readFile(
    new URL("lib/internal-methodology-access.ts", webRoot),
    "utf8",
  );
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const commonJsModule = { exports: {} };
  vm.runInNewContext(transpiled, {
    module: commonJsModule,
    exports: commonJsModule.exports,
    crypto: globalThis.crypto,
    TextEncoder,
    Request,
    Set,
  });
  return commonJsModule.exports;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("internal methodology access fails closed and accepts only trusted identities", async () => {
  const { authorizeInternalMethodologyRequest } = await loadAccessModule();
  const request = (headers = {}) =>
    new Request("https://example.test/api/internal/methodology/analysis-candidates", {
      headers,
    });
  const strongToken =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";

  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(request(), {})),
    { ok: false, reason: "disabled", status: 404 },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(request(), { enabled: "1" })),
    { ok: false, reason: "misconfigured", status: 503 },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(request(), {
      enabled: "1",
      reviewerEmails: "reviewer@example.test",
    })),
    { ok: false, reason: "misconfigured", status: 503 },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(
      request({ "oai-authenticated-user-email": "reviewer@example.test" }),
      {
        enabled: "1",
        trustAuthHeaders: "1",
        reviewerEmails: "reviewer@example.test",
      },
    )),
    { ok: true, principal: "reviewer_email" },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(request(), {
      enabled: "1",
      reviewToken: strongToken,
    })),
    { ok: false, reason: "missing_credentials", status: 401 },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(
      request({ authorization: `Bearer ${strongToken}` }),
      { enabled: "1", reviewToken: strongToken },
    )),
    { ok: true, principal: "review_token" },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(
      request({ authorization: "Bearer definitely-wrong-but-long-enough-token-value-123456789" }),
      { enabled: "1", reviewToken: strongToken },
    )),
    { ok: false, reason: "forbidden", status: 403 },
  );
  assert.deepEqual(
    plain(await authorizeInternalMethodologyRequest(request(), {
      enabled: "1",
      reviewToken: "a".repeat(80),
    })),
    { ok: false, reason: "misconfigured", status: 503 },
  );
});

test("internal candidate route is isolated from every student-facing consumer", async () => {
  const [
    route,
    page,
    client,
    studentPage,
    studentClient,
    studentStyles,
    nextConfig,
    envExample,
    publicCatalog,
    tutor,
    studyPlans,
    product,
    productCore,
    platform,
    platformCatalog,
    learningProgress,
    practice,
  ] = await Promise.all([
    readFile(
      new URL(
        "app/api/internal/methodology/analysis-candidates/route.ts",
        webRoot,
      ),
      "utf8",
    ),
    readFile(new URL("app/internal/methodology-preview/page.tsx", webRoot), "utf8"),
    readFile(
      new URL(
        "app/internal/methodology-preview/methodology-preview-client.tsx",
        webRoot,
      ),
      "utf8",
    ),
    readFile(
      new URL("app/internal/methodology-student-preview/page.tsx", webRoot),
      "utf8",
    ),
    readFile(
      new URL(
        "app/internal/methodology-student-preview/methodology-student-preview-client.tsx",
        webRoot,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "app/internal/methodology-student-preview/methodology-student-preview.module.css",
        webRoot,
      ),
      "utf8",
    ),
    readFile(new URL("next.config.ts", webRoot), "utf8"),
    readFile(new URL(".env.example", webRoot), "utf8"),
    readFile(new URL("app/api/methodology/catalog/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/ai/tutor/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/study-plans/route.ts", webRoot), "utf8"),
    readFile(new URL("public/product/index.html", webRoot), "utf8"),
    readFile(new URL("public/product/product-learning-core.js", webRoot), "utf8"),
    readFile(new URL("public/platform/index.html", webRoot), "utf8"),
    readFile(new URL("app/api/platform/catalog/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/learning-paths/progress/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/practice/attempts/route.ts", webRoot), "utf8"),
  ]);

  assert.match(route, /authorizeInternalMethodologyRequest/);
  assert.match(route, /productGateStatus,[\s\S]*"internal_preview"/);
  assert.match(route, /methodology_analysis_current_gate_statuses/);
  assert.match(route, /item\.producedAt\.getTime\(\) <= resolution\.createdAt\.getTime\(\)/);
  assert.match(route, /item\.createdAt\.getTime\(\) <= resolution\.createdAt\.getTime\(\)/);
  assert.match(route, /item\.outputKind !== "video_extraction"/);
  assert.match(route, /fusionOutputs\[0\]\.outputKind !== "subject_fusion"/);
  assert.match(route, /reviewerOutputs\[0\]\.outputKind !== "independent_review"/);
  assert.match(route, /claimBoundaryViolationsFound/);
  assert.match(route, /extractorCoverageComplete/);
  assert.match(route, /reviewerOutputs\[0\]\.outputKind !== "independent_review"/);
  assert.match(route, /claimBoundaryViolationsFound/);
  assert.match(route, /extractorCoverageComplete/);
  assert.match(route, /recommendationStatus: "pending_review"/);
  assert.match(route, /studentFacingEligible: false/);
  assert.match(route, /publicationEligible: false/);
  assert.match(route, /presentation === "student"/);
  assert.match(route, /internal_student_interface_simulation_not_published/);
  assert.match(route, /studentPresentationCandidate/);
  assert.match(
    route,
    /internal_candidates_owner_approved_for_preview_not_formally_approved_or_recommended/,
  );
  assert.match(route, /jsonResponse/);
  assert.doesNotMatch(route, /searchParams\.get\(["'](?:enabled|token|preview)["']/);
  assert.match(page, /METHODOLOGY_INTERNAL_REVIEW_ENABLED/);
  assert.match(page, /notFound\(\)/);
  assert.match(client, /type="password"/);
  assert.match(client, /const reviewToken = token;\s+setToken\(""\);/);
  assert.match(client, /Authorization: `Bearer \$\{reviewToken\}`/);
  assert.match(client, /cache: "no-store"/);
  assert.doesNotMatch(client, /localStorage|sessionStorage/);
  assert.match(studentPage, /METHODOLOGY_INTERNAL_REVIEW_ENABLED/);
  assert.match(studentPage, /notFound\(\)/);
  assert.match(studentClient, /presentation: "student"/);
  assert.match(studentClient, /type="password"/);
  assert.match(
    studentClient,
    /const reviewToken = token;\s+setToken\(""\);/,
  );
  assert.match(studentClient, /Authorization: `Bearer \$\{reviewToken\}`/);
  assert.match(studentClient, /cache: "no-store"/);
  assert.doesNotMatch(studentClient, /localStorage|sessionStorage/);
  assert.match(studentClient, /data-review-boundary="internal-student-simulation"/);
  assert.match(studentClient, /内部审阅模拟学生界面/);
  assert.match(studentClient, /Agent 1 · Extractor/);
  assert.match(studentClient, /Agent 2 · Fusion/);
  assert.match(studentClient, /Agent 3 · Reviewer/);
  assert.match(studentClient, /试卷中心/);
  assert.match(studentClient, /再测验证/);
  assert.doesNotMatch(studentClient, /两条有证据边界/);
  assert.doesNotMatch(studentClient, /先完成四项人工门禁/);
  assert.match(studentClient, /Agent 1 · Extractor/);
  assert.match(studentClient, /Agent 2 · Fusion/);
  assert.match(studentClient, /Agent 3 · Reviewer/);
  assert.match(studentClient, /试卷中心/);
  assert.match(studentClient, /再测验证/);
  assert.doesNotMatch(studentClient, /两条有证据边界/);
  assert.doesNotMatch(studentClient, /先完成四项人工门禁/);
  assert.match(studentClient, /未向学生发布/);
  assert.match(studentClient, /待人工审核/);
  assert.match(studentClient, /不是正式推荐/);
  assert.match(studentClient, /agreementStatus/);
  assert.match(studentClient, /evidenceGateStatus/);
  assert.match(studentClient, /productGateStatus/);
  assert.match(studentClient, /finalStatus/);
  assert.doesNotMatch(
    studentClient,
    /<pre|JSON\.stringify|pipelineId|observationSha256|confidenceBps|evidenceCoverageBps|sourceUrl/,
  );
  assert.doesNotMatch(studentClient, /赵礼显|一数|加入学习计划|开始学习|推荐给学生/);
  assert.match(studentStyles, /--track: #4f46e5/);
  assert.match(studentStyles, /\.heroGrid/);
  assert.match(studentStyles, /\.branchGrid/);
  assert.match(studentStyles, /\.agentGrid/);
  assert.match(studentStyles, /\.agentGrid/);
  assert.ok(
    studentClient.indexOf("内部审阅模拟学生界面") <
      studentClient.indexOf("候选方法路径"),
  );
  assert.match(nextConfig, /private, no-store, max-age=0/);
  assert.match(nextConfig, /noindex, nofollow, noarchive/);
  assert.match(nextConfig, /\/internal\/methodology-student-preview/);
  assert.match(envExample, /METHODOLOGY_INTERNAL_REVIEW_ENABLED=0/);
  assert.match(envExample, /METHODOLOGY_INTERNAL_TRUST_AUTH_HEADERS=0/);
  assert.doesNotMatch(envExample, /(?:VITE_|NEXT_PUBLIC_)METHODOLOGY_INTERNAL/);

  for (const source of [
    publicCatalog,
    tutor,
    studyPlans,
    product,
    productCore,
    platform,
    platformCatalog,
    learningProgress,
    practice,
  ]) {
    assert.doesNotMatch(source, /analysis-candidates/);
    assert.doesNotMatch(source, /methodology_analysis_agent_resolution_events/);
    assert.doesNotMatch(source, /methodology-student-preview/);
  }
});
