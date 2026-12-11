import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { Script } from "node:vm";

const projectRoot = new URL("../", import.meta.url);
const distRoot = new URL("../dist/", import.meta.url);

test("the platform root exposes nationwide context selection with honest fallbacks", async () => {
  const [productSource, rootPageSource, workerSource, henanContextSource] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("app/page.tsx", projectRoot), "utf8"),
    readFile(new URL("worker/index.ts", projectRoot), "utf8"),
    readFile(new URL("../../data/foundation/mappings/henan-gaokao-exam-contexts.json", projectRoot), "utf8"),
  ]);
  const henanContext = JSON.parse(henanContextSource).current_context;

  assert.match(rootPageSource, /href="\/platform\/"/);
  assert.doesNotMatch(rootPageSource, /"use client"|useEffect|window\.location\.replace/);
  assert.match(workerSource, /url\.pathname === "\/"/);
  assert.match(workerSource, /headers: \{ Location: "\/platform\/" \}/);
  assert.match(productSource, /connect-src 'self'/);
  assert.match(productSource, /阶段 0\.5 高三数学(?:专项)?验证/);
  assert.match(productSource, /STAGE_0_5_FOCUS=\{grade:"g3",track:"gaokao",subject:"数学"\}/);
  assert.match(productSource, /可选择全国省级地区/);
  assert.match(productSource, /证据不足时回退到全国通用候选标准/);
  assert.equal(henanContext.exam_year, 2026);
  assert.equal(henanContext.subject, "mathematics");
  assert.equal(henanContext.exam_category, "national_unified_exam");
  assert.equal(henanContext.paper_family, "national_paper_i");
  assert.equal(henanContext.verification_status, "verified_multi_source");
  assert.match(productSource, /syncSelectOptions\(\$\("subjectSelect"\),\["数学"\]/);
  assert.match(productSource, /syncSelectOptions\(\$\("regionSelect"\),REGIONS,state\.region/);
  assert.match(productSource, /\$\("regionSelect"\)\.disabled=false/);
  assert.match(productSource, /当前为扩展界面原型/);
  assert.match(productSource, /\bfetch\s*\(/);
  assert.match(productSource, /id="paperUploadForm"/);
  assert.match(productSource, /\/api\/papers/);
  assert.match(productSource, /\/extract/);
  assert.match(productSource, /\/analysis/);
  assert.match(productSource, /\/api\/study-plans/);
  assert.match(productSource, /\/api\/learning-records/);
  assert.match(productSource, /\/api\/learning-paths\/progress/);
  assert.match(productSource, /product-learning-core\.js/);
  assert.match(productSource, /class="remediationAttemptForm"/);
  assert.match(productSource, /id="remediationMockForm"/);
  assert.doesNotMatch(productSource, /class="practiceForm"/);
  assert.match(productSource, /模型尚未配置/);
  assert.match(productSource, /function renderSubjectPlaceholder/);
  assert.match(productSource, /function trackWorkbench/);
  assert.match(productSource, /function renderArchive/);
  assert.match(productSource, /primaryLabel:"考试年份"/);
  assert.match(productSource, /secondaryLabel:"卷型"/);
  assert.doesNotMatch(productSource, /document\.body\.dataset\.(?:grade|track)/);
  assert.match(productSource, /closest\("#gradeSelector button\[data-grade\]"\)/);
  assert.match(productSource, /closest\("#trackSelector button\[data-track\]"\)/);
  assert.match(productSource, /if\(state\[field\]===value\) return/);
  assert.doesNotMatch(productSource, /scroll-behavior:smooth/);
  assert.doesNotMatch(productSource, /backdrop-filter:blur\(14px\)/);

  for (const grade of ["g1", "g2", "g3"]) {
    for (const track of ["gaokao", "qiangji", "competition"]) {
      assert.match(
        productSource,
        new RegExp(`"${grade}:${track}"\\s*:`),
        `missing ${grade}:${track} experience`,
      );
    }
  }

  for (const removedPath of ["src", "app/prototype", "public/archive-base"]) {
    await assert.rejects(
      stat(new URL(removedPath, projectRoot)),
      (error) => error?.code === "ENOENT",
      `${removedPath} should remain deleted`,
    );
  }
});

test("the static product inline scripts remain syntactically executable", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const scripts = source
    .split("<script>")
    .slice(1)
    .map((section) => section.split("</script>")[0]);

  assert.equal(scripts.length, 2);
  scripts.forEach((script, index) => {
    assert.doesNotThrow(
      () => new Script(script, { filename: `product-inline-${index + 1}.js` }),
      `inline product script ${index + 1} must parse`,
    );
  });
});

test("analysis cooldown survives a refresh without shortening provider Retry-After", async () => {
  const helperSource = await readFile(
    new URL("public/product/analysis-cooldown.js", projectRoot),
    "utf8",
  );
  const context = {};
  context.globalThis = context;
  new Script(helperSource, { filename: "analysis-cooldown.js" }).runInNewContext(context);

  let now = Date.parse("2026-08-10T06:00:00Z");
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const store = context.ZhijingAnalysisCooldown.createStore(storage, {
    now: () => now,
  });
  const retryUntil = now + 90_000;
  assert.equal(store.write("paper-1", retryUntil, "provider_overloaded"), true);
  assert.equal(store.write("paper-2", retryUntil, "provider_account_rate_limit"), true);
  assert.equal(store.write("paper-3", retryUntil, "provider_rate_limit"), true);
  now += 5_000;
  assert.equal(store.read("paper-1").until - now, 85_000);
  assert.equal(store.read("paper-2").code, "provider_account_rate_limit");
  assert.equal(store.read("paper-3").code, "provider_rate_limit");
  assert.equal(store.read("paper-4"), null, "cooldowns must stay isolated by paper id");
  now += 85_000;
  assert.equal(store.read("paper-1"), null);
  assert.equal(context.ZhijingAnalysisCooldown.safeRetryAfterSeconds(86_400), 86_400);
  for (const invalid of [-1, 1.5, 86_401, "1.5", "student answer"]) {
    assert.equal(context.ZhijingAnalysisCooldown.safeRetryAfterSeconds(invalid), null);
  }
});

test("paper diagnosis keeps failures visible and reveals a successful report", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const refreshSection = sourceSection(
    source,
    "async function refreshRuntime",
    "async function selectPaper",
  );
  const actionSection = sourceSection(
    source,
    "async function runPaperAction",
    'document.addEventListener("click"',
  );
  const diagnosisSection = sourceSection(
    source,
    "function latestAnalysis",
    "function renderPlanWorkspace",
  );

  assert.match(source, /actionError:null/);
  assert.doesNotMatch(refreshSection, /actionError\s*=/);
  assert.match(source, /const error=remediationFailure\|\|runtime\.actionError\|\|runtime\.error/);
  assert.match(actionSection, /catch\(error\)[^]*runtime\.actionError=/);
  assert.ok(
    actionSection.indexOf("await refreshRuntime()") <
      actionSection.indexOf("revealAnalysisReport()"),
    "the report may only be revealed after refreshed state has rendered",
  );
  assert.match(source, /data-refresh-runtime[^]*runtime\.actionError=null/);
  assert.match(source, /runtime\.selectedPaperId=id[^]*runtime\.actionError=null/);
  assert.match(diagnosisSection, /data-analysis-failure/);
  assert.match(diagnosisSection, /runtime\.busy==="analysis"[^]*正在生成真实诊断报告/);
  assert.match(diagnosisSection, /ANALYSIS_OVERLOAD_COOLDOWN_MS=60_000/);
  assert.match(diagnosisSection, /data-analysis-retry/);
  assert.match(diagnosisSection, /analysisCooldownSeconds/);
  assert.match(diagnosisSection, /function analysisCooldownScope\(paper=runtime\.paper\)\{return paper\?\.id\|\|null\}/);
  assert.match(diagnosisSection, /analysisCooldownStore\.read\(scope\)/);
  assert.match(diagnosisSection, /analysisCooldownStore\.write\(scope,until,reason\)/);
  assert.doesNotMatch(diagnosisSection, /ANALYSIS_COOLDOWN_SCOPE="paper-analysis"/);
  assert.match(diagnosisSection, /querySelectorAll\("\[data-analyze-paper\]"\)/);
  assert.doesNotMatch(
    sourceSection(source, "function analysisCooldownState", "function analysisFailureMessage"),
    /apiRequest|fetch\(/,
    "the cooldown timer must never trigger a model request",
  );
  assert.ok(
    diagnosisSection.indexOf("${renderAnalysisFailure(paper)}<article") >= 0,
    "the persistent failure card must render before the long parse form",
  );
  assert.match(diagnosisSection, /paper\.status==="analysis_failed"/);
  assert.match(diagnosisSection, /attempt\?\.errorCode\|\|paper\.lastErrorCode/);
  assert.match(diagnosisSection, /data-analysis-report tabindex="-1"/);
  assert.match(source, /<span>原文件页码<\/span><input name="pageNumber" type="number"/);
  assert.match(diagnosisSection, /scrollIntoView\(\{behavior:"auto",block:"start"\}\)/);
  assert.match(diagnosisSection, /focus\(\{preventScroll:true\}\)/);
  assert.match(source, /extraction_failed:"试卷解析失败"/);
  assert.match(source, /analysis_failed:"诊断生成失败"/);
  assert.match(source, />刷新状态<\/button>/);
  assert.match(source, /error\.retryAfterSeconds=safeRetryAfterSeconds/);
  assert.match(actionSection, /error\.status===429\|\|error\.code==="provider_overloaded"/);
  assert.match(source, /if\(runtime\.busy\)return/);
});

test("remediation cycle failures keep one explicit POST retry instead of a read-only refresh", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const workspaceSection = sourceSection(
    source,
    "function renderPlanWorkspace",
    "function remediationTargets",
  );
  const actionSection = sourceSection(
    source,
    "async function runRemediationAction",
    'document.addEventListener("click"',
  );
  const clickSection = sourceSection(
    source,
    'document.addEventListener("click"',
    'document.addEventListener("keydown"',
  );

  assert.match(workspaceSection, /role="alert" data-remediation-failure/);
  assert.match(workspaceSection, /重新建立逐点补弱周期/);
  assert.match(workspaceSection, /data-create-remediation-cycle/);
  assert.match(workspaceSection, /runtime\.busy\?"disabled"/);
  assert.match(workspaceSection, /data-refresh-remediation>刷新补弱状态/);
  assert.match(actionSection, /runtime\.remediationActionError=error\.message/);
  assert.doesNotMatch(actionSection, /runtime\.actionError=runtime\.remediationError/);
  assert.equal(
    (clickSection.match(/const createCycle=target\.closest\("\[data-create-remediation-cycle\]"\)/g) || []).length,
    1,
    "one retry click must enter exactly one cycle-create handler",
  );
  assert.equal(
    (
      sourceSection(
        clickSection,
        'const createCycle=target.closest("[data-create-remediation-cycle]")',
        'if(target.closest("[data-refresh-remediation]"))',
      ).match(/runRemediationAction\("remediation-cycle",\(\)=>apiRequest\("\/api\/remediation\/cycles"/g) || []
    ).length,
    1,
    "the explicit retry must issue at most one cycle POST",
  );
  const activateHandler = sourceSection(
    clickSection,
    'const activatePlan=target.closest("[data-activate-plan]")',
    'const createCycle=target.closest("[data-create-remediation-cycle]")',
  );
  assert.equal(
    (activateHandler.match(/apiRequest\("\/api\/remediation\/cycles"/g) || []).length,
    1,
    "draft activation and cycle creation must use one server action",
  );
  assert.doesNotMatch(
    activateHandler,
    /method:"PATCH"|action:"activate"/,
    "the browser must not leave an active plan behind before cycle creation",
  );
  assert.match(clickSection, /data-refresh-remediation[^]*refreshRemediation\(\)/);
});

test("paper OCR failures stay visible and retry only after an explicit cooldown-safe action", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const diagnosisSection = sourceSection(
    source,
    "function latestAnalysis",
    "function renderPlanWorkspace",
  );
  const actionSection = sourceSection(
    source,
    "async function runPaperAction",
    'document.addEventListener("submit"',
  );
  const extractionHandler = sourceSection(
    actionSection,
    'const extract=target.closest("[data-extract-paper]")',
    'const analyze=target.closest("[data-analyze-paper]")',
  );
  const extractionCooldownSection = sourceSection(
    source,
    "function extractionCooldownState",
    "function extractionFailureMessage",
  );

  assert.match(diagnosisSection, /EXTRACTION_OVERLOAD_COOLDOWN_MS=60_000/);
  assert.match(diagnosisSection, /function extractionCooldownSeconds/);
  assert.match(diagnosisSection, /function extractionSubmissionBlocked/);
  assert.match(diagnosisSection, /querySelectorAll\("\[data-extract-paper\]"\)/);
  assert.match(extractionCooldownSection, /provider_overloaded/);
  assert.match(extractionCooldownSection, /provider_account_rate_limit/);
  assert.match(extractionCooldownSection, /provider_rate_limit/);
  assert.doesNotMatch(
    extractionCooldownSection,
    /apiRequest|fetch\(/,
    "the extraction cooldown timer must never retry OCR automatically",
  );

  assert.match(diagnosisSection, /data-extraction-failure/);
  assert.match(diagnosisSection, /paper\.status==="extraction_failed"/);
  assert.match(diagnosisSection, /paper\.lastErrorCode/);
  assert.match(
    diagnosisSection,
    /data-extraction-retry data-extract-paper="\$\{esc\(paper\.id\)\}"/,
  );
  assert.ok(
    diagnosisSection.indexOf(
      "${renderExtractionFailure(paper)}${renderAnalysisFailure(paper)}<article",
    ) >= 0,
    "the persistent OCR failure card must render before the long parse form",
  );

  assert.match(actionSection, /kind==="extract"[^]*startExtractionCooldown/);
  assert.match(extractionHandler, /const cooldown=extractionCooldownSeconds\(\)/);
  assert.match(extractionHandler, /if\(cooldown>0\)[^]*ensureExtractionCooldownTimer\(\)/);
  assert.ok(
    extractionHandler.indexOf("extractionCooldownSeconds()") <
      extractionHandler.indexOf("/extract`"),
    "the click handler must check cooldown before issuing the explicit OCR request",
  );
  assert.equal(
    (extractionHandler.match(/runPaperAction\("extract"/g) || []).length,
    1,
    "one click must issue at most one OCR action",
  );
});

test("paper OCR failure copy distinguishes provider overload from connectivity failure", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const messageSection = sourceSection(
    source,
    "function extractionFailureMessage",
    "function renderExtractionFailure",
  );
  const context = {};
  context.globalThis = context;
  new Script(
    `${messageSection}\nglobalThis.readExtractionFailureMessage=extractionFailureMessage;`,
    { filename: "product-extraction-failure-message.js" },
  ).runInNewContext(context);

  const overloaded = context.readExtractionFailureMessage("provider_overloaded");
  const unavailable = context.readExtractionFailureMessage("provider_unavailable");
  assert.match(overloaded, /智谱|平台|过载|繁忙/);
  assert.match(unavailable, /连接|网络|出站/);
  assert.notEqual(overloaded, unavailable);
  assert.ok(context.readExtractionFailureMessage("unknown").length > 0);
});

test("apiRequest preserves the server runId on OCR failures", async () => {
  const source = await readFile(new URL("public/product/index.html", projectRoot), "utf8");
  const apiSection = sourceSection(
    source,
    "async function apiRequest",
    "function clearRemediationRuntime",
  );
  const context = {
    fetch: async () => ({
      ok: false,
      status: 429,
      headers: { get: () => "60" },
      text: async () =>
        JSON.stringify({
          error: "provider overloaded",
          code: "provider_overloaded",
          retryAfterSeconds: 60,
          runId: "run-ocr-acceptance-1",
        }),
    }),
    safeRetryAfterSeconds: (value) => {
      const parsed = Number(value);
      return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
    },
  };
  context.globalThis = context;
  new Script(`${apiSection}\nglobalThis.requestForTest=apiRequest;`, {
    filename: "product-api-request.js",
  }).runInNewContext(context);

  await assert.rejects(
    context.requestForTest("/api/papers/paper-1/extract", { method: "POST" }),
    (error) => {
      assert.equal(error.status, 429);
      assert.equal(error.code, "provider_overloaded");
      assert.equal(error.retryAfterSeconds, 60);
      assert.equal(error.runId, "run-ocr-acceptance-1");
      return true;
    },
  );
});

test("the local production preview runs from an immutable build snapshot", async () => {
  const runnerSource = await readFile(
    new URL("scripts/run-vinext.mjs", projectRoot),
    "utf8",
  );
  assert.match(runnerSource, /preparePreviewSnapshot/);
  assert.match(runnerSource, /resolve\("\.wrangler", "previews"\)/);
  assert.match(runnerSource, /resolve\(previewDirectory, "server\/wrangler\.json"\)/);
  assert.match(runnerSource, /server\/__vite_rsc_assets_manifest\.js/);
  assert.match(runnerSource, /sourceAfterCopy\?\.version === stable\.version/);
  assert.match(runnerSource, /declarePreviewRuntimeSecrets\(destinationDirectory, env\)/);
  assert.match(runnerSource, /config\.secrets\s*=\s*\{/);
  assert.match(runnerSource, /CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV/);
  assert.match(runnerSource, /const localRuntimeKeys = \[/);
  assert.doesNotMatch(runnerSource, /"server", "\.dev\.vars"/);
  assert.doesNotMatch(
    await readFile(new URL("server/wrangler.json", distRoot), "utf8"),
    /LLM_API_KEY|PAPER_VISION_API_KEY/,
    "the immutable build must never contain local model credentials",
  );
});

test("vinext build emits a deployable full-stack Worker with D1 metadata", async () => {
  const [
    serverInfo,
    clientManifest,
    workerConfig,
    hostingConfig,
    packagedMigration,
    sourceMigration,
    packagedContentMigration,
    sourceContentMigration,
    packagedSubjectMigration,
    sourceSubjectMigration,
    packagedPaperMigration,
    sourcePaperMigration,
    packagedPaperOwnershipMigration,
    sourcePaperOwnershipMigration,
    packagedPaperDedupMigration,
    sourcePaperDedupMigration,
    clientHeaders,
  ] =
    await Promise.all([
      stat(new URL("server/index.js", distRoot)),
      readJson(new URL("client/.vite/manifest.json", distRoot)),
      readJson(new URL("server/wrangler.json", distRoot)),
      readJson(new URL(".openai/hosting.json", distRoot)),
      readFile(
        new URL(".openai/drizzle/0000_faithful_juggernaut.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0000_faithful_juggernaut.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL(".openai/drizzle/0001_track_content_units.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0001_track_content_units.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL(".openai/drizzle/0001_profile_subject.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0001_profile_subject.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL(".openai/drizzle/0002_friendly_lizard.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0002_friendly_lizard.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL(".openai/drizzle/0003_dark_stingray.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0003_dark_stingray.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL(".openai/drizzle/0004_slippery_maelstrom.sql", distRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0004_slippery_maelstrom.sql", projectRoot),
        "utf8",
      ),
      readFile(new URL("client/_headers", distRoot), "utf8"),
    ]);

  assert.ok(serverInfo.isFile() && serverInfo.size > 100_000);
  assert.equal(hostingConfig.d1, "DB");
  assert.equal(workerConfig.main, "index.js");
  assert.equal(workerConfig.assets?.directory, "../client");
  assert.ok(
    workerConfig.d1_databases?.some((database) => database.binding === "DB"),
    "the production Worker must declare the DB binding",
  );
  assert.equal(hostingConfig.r2, "PAPER_FILES");
  assert.ok(
    workerConfig.r2_buckets?.some((bucket) => bucket.binding === "PAPER_FILES"),
    "the production Worker must declare the private paper-file R2 binding",
  );
  assert.ok(
    workerConfig.triggers?.crons?.includes("17 * * * *"),
    "the production Worker must schedule anonymous-data cleanup",
  );
  assert.ok(Object.keys(clientManifest).length > 0, "client manifest is empty");
  assert.match(packagedMigration, /CREATE TABLE `app_sessions`/);
  assert.equal(packagedMigration, sourceMigration);
  assert.match(packagedContentMigration, /unit-h3-qiangji-monotonicity-v1/);
  assert.equal(packagedContentMigration, sourceContentMigration);
  assert.match(packagedSubjectMigration, /ALTER TABLE `profiles` ADD `subject`/);
  assert.equal(packagedSubjectMigration, sourceSubjectMigration);
  assert.match(packagedPaperMigration, /CREATE TABLE `paper_cases`/);
  assert.match(packagedPaperMigration, /CREATE TABLE `paper_analyses`/);
  assert.match(packagedPaperMigration, /CREATE TABLE `study_plans`/);
  assert.equal(packagedPaperMigration, sourcePaperMigration);
  assert.match(packagedPaperOwnershipMigration, /paper_assets_session_insert_required/);
  assert.equal(packagedPaperOwnershipMigration, sourcePaperOwnershipMigration);
  assert.match(packagedPaperDedupMigration, /paper_assets_dedup_key_uq/);
  assert.match(packagedPaperDedupMigration, /SELECT MIN\(`existing`\.`id`\)/);
  assert.equal(packagedPaperDedupMigration, sourcePaperDedupMigration);
  assert.match(clientHeaders, /\/product\/\*/);
  assert.match(clientHeaders, /Content-Security-Policy: default-src 'self'/);
  assert.match(clientHeaders, /X-Frame-Options: DENY/);

  const [serverBundle, workerSource] = await Promise.all([
    readFile(new URL("server/index.js", distRoot), "utf8"),
    readFile(new URL("worker/index.ts", projectRoot), "utf8"),
  ]);
  for (const route of [
    "/api/ai/tutor",
    "/api/catalog",
    "/api/demo/state",
    "/api/health",
    "/api/invites",
    "/api/invites/redeem",
    "/api/learning-paths/progress",
    "/api/practice/attempts",
    "/api/papers",
    "/api/school/overview",
    "/api/spaces",
    "/api/student/assignments",
    "/api/tasks",
    "/api/teacher/overview",
  ]) {
    assert.ok(serverBundle.includes(route), `missing full-stack route ${route}`);
  }
  assert.match(serverBundle, /DELETE FROM app_sessions WHERE expires_at <= \?/);
  let cleanupOrder = -1;
  for (const table of [
    "platform_service_attempt_links",
    "platform_service_feedback",
    "platform_service_outcomes",
    "platform_service_orders",
    "platform_service_requests",
  ]) {
    const tablePosition = workerSource.indexOf(`"${table}"`, cleanupOrder + 1);
    assert.ok(
      tablePosition > cleanupOrder,
      `scheduled cleanup must order expired ${table} before its parent`,
    );
    cleanupOrder = tablePosition;
  }
  assert.ok(
    workerSource.indexOf(
      'prepare("DELETE FROM app_sessions WHERE expires_at <= ?")',
    ) > cleanupOrder,
    "scheduled cleanup must delete app_sessions after restricted service rows",
  );
  assert.match(serverBundle, /DELETE FROM rate_limit_buckets WHERE updated_at < \?/);
  assert.match(serverBundle, /SELECT paper_assets\.object_key/);
});

test("vinext build packages every SQL migration byte-for-byte", async () => {
  const sourceNames = await sqlMigrationNames(new URL("drizzle/", projectRoot));
  const packagedDirectory = new URL(".openai/drizzle/", distRoot);
  const packagedNames = await sqlMigrationNames(packagedDirectory);

  assert.deepEqual(
    packagedNames,
    sourceNames,
    "the deployable artifact must include the complete ordered migration chain",
  );
  for (const name of sourceNames) {
    const [source, packaged] = await Promise.all([
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
      readFile(new URL(name, packagedDirectory), "utf8"),
    ]);
    assert.equal(packaged, source, `${name} changed while being packaged`);
  }
});

test("the build publishes only the current product HTML and drops old static UI", async () => {
  const productSource = await readFile(
    new URL("client/product/index.html", distRoot),
    "utf8",
  );
  assert.match(productSource, /阶段 0\.5 高三数学(?:专项)?验证/);
  assert.match(productSource, /当前为扩展界面原型/);
  assert.match(productSource, /id="paperUploadForm"/);
  assert.match(productSource, /function renderSubjectPlaceholder/);
  await assert.rejects(
    stat(new URL("client/archive-base", distRoot)),
    (error) => error?.code === "ENOENT",
    "old archive-base build output should not exist",
  );
});

test("the complete Drizzle migrations and reviewed seed execute in SQLite", async () => {
  const migrationNames = await sqlMigrationNames(
    new URL("drizzle/", projectRoot),
  );
  const migrations = await Promise.all(
    migrationNames.map(
      (name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of migrations) database.exec(migration);

    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);

    const expectedTables = [
      "ai_runs",
      "app_sessions",
      "attempts",
      "audit_events",
      "content_units",
      "invites",
      "knowledge_nodes",
      "paper_analyses",
      "paper_assets",
      "paper_cases",
      "paper_items",
      "profiles",
      "progress_claims",
      "questions",
      "rate_limit_buckets",
      "space_members",
      "spaces",
      "stage_progress",
      "study_plan_items",
      "study_plans",
      "task_assignments",
      "task_progress",
      "tasks",
    ];
    const actualTables = new Set(
      database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name),
    );
    for (const table of expectedTables) {
      assert.ok(actualTables.has(table), `migration did not create ${table}`);
    }

    assert.equal(selectCount(database, "knowledge_nodes"), 3);
    assert.equal(selectCount(database, "content_units"), 3);
    assert.equal(selectCount(database, "questions"), 4);
    const subjectColumn = database
      .prepare("PRAGMA table_info(profiles)")
      .all()
      .find((column) => column.name === "subject");
    assert.ok(subjectColumn, "profiles.subject must be migrated");
    assert.equal(subjectColumn.dflt_value, "'math'");
    const paperAssetSessionColumn = database
      .prepare("PRAGMA table_info(paper_assets)")
      .all()
      .find((column) => column.name === "session_id");
    assert.ok(paperAssetSessionColumn, "paper assets must retain their owning session");
    const paperAssetIndexes = database
      .prepare("PRAGMA index_list(paper_assets)")
      .all()
      .map((index) => index.name);
    assert.ok(
      paperAssetIndexes.includes("paper_assets_dedup_key_uq"),
      "paper assets must reject duplicate bytes within a session",
    );

    const seededQuestions = database
      .prepare(
        "SELECT id, options_json, answer_rule_json, hints_json, review_status FROM questions ORDER BY id",
      )
      .all();
    for (const question of seededQuestions) {
      assert.equal(question.review_status, "published");
      assert.ok(Array.isArray(JSON.parse(question.options_json)));
      assert.ok(Array.isArray(JSON.parse(question.hints_json)));
      const answerRule = JSON.parse(question.answer_rule_json);
      assert.equal(answerRule.type, "exact");
      assert.match(answerRule.answer, /^[a-d]$/);
    }
  } finally {
    database.close();
  }
});

test("paper dedup migration preserves valid legacy duplicates and reserves one key", async () => {
  const migrationNames = await sqlMigrationNames(
    new URL("drizzle/", projectRoot),
  );
  const legacyMigrationNames = migrationNames.filter(
    (name) => name.localeCompare("0002_friendly_lizard.sql") <= 0,
  );
  const upgradeMigrationNames = migrationNames.filter(
    (name) => name.localeCompare("0002_friendly_lizard.sql") > 0,
  );
  const legacyMigrations = await Promise.all(
    legacyMigrationNames.map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const upgradeMigrations = await Promise.all(
    upgradeMigrationNames.map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of legacyMigrations) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('legacy-session', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 4102444800);
      INSERT INTO paper_cases (id, session_id, title, grade, track, subject, region)
      VALUES
        ('legacy-paper-a', 'legacy-session', '旧试卷 A', '高三', 'gaokao', 'math', '河南'),
        ('legacy-paper-b', 'legacy-session', '旧试卷 B', '高三', 'gaokao', 'math', '河南');
      INSERT INTO paper_assets
        (id, paper_id, object_key, display_name, content_type, byte_size, sha256, asset_order)
      VALUES
        ('legacy-asset-a', 'legacy-paper-a', 'legacy/a.png', 'A.png', 'image/png', 9, 'same-hash', 1),
        ('legacy-asset-b', 'legacy-paper-b', 'legacy/b.png', 'B.png', 'image/png', 9, 'same-hash', 1);
    `);

    for (const migration of upgradeMigrations) database.exec(migration);

    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);

    const legacyAssets = database
      .prepare(
        "SELECT id, paper_id, object_key, sha256, session_id, dedup_key FROM paper_assets ORDER BY id",
      )
      .all()
      .map((asset) => ({ ...asset }));
    assert.deepEqual(
      legacyAssets,
      [
        {
          id: "legacy-asset-a",
          paper_id: "legacy-paper-a",
          object_key: "legacy/a.png",
          sha256: "same-hash",
          session_id: "legacy-session",
          dedup_key: "legacy-session:same-hash",
        },
        {
          id: "legacy-asset-b",
          paper_id: "legacy-paper-b",
          object_key: "legacy/b.png",
          sha256: "same-hash",
          session_id: "legacy-session",
          dedup_key: null,
        },
      ],
      "the complete 0003-0005 upgrade must preserve both legal 0002 assets",
    );
    assert.equal(
      legacyAssets.filter((asset) => asset.dedup_key !== null).length,
      1,
      "one canonical legacy asset must reserve the session hash",
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO paper_assets
            (id, session_id, paper_id, object_key, display_name, content_type, byte_size, sha256, dedup_key, asset_order)
          VALUES
            ('new-duplicate', 'legacy-session', 'legacy-paper-a', 'new/duplicate.png', 'duplicate.png', 'image/png', 9, 'same-hash', 'legacy-session:same-hash', 2);
        `),
      /UNIQUE constraint failed/,
    );
    assert.equal(
      selectCount(database, "paper_assets"),
      2,
      "a rejected duplicate must not leave partial metadata",
    );

    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('other-session', 'other-token', 4102444800);
      INSERT INTO paper_cases (id, session_id, title, grade, track, subject, region)
      VALUES ('other-paper', 'other-session', 'Other paper', 'g3', 'gaokao', 'math', 'henan');
      INSERT INTO paper_assets
        (id, session_id, paper_id, object_key, display_name, content_type, byte_size, sha256, dedup_key, asset_order)
      VALUES
        ('other-asset', 'other-session', 'other-paper', 'other/a.png', 'A.png', 'image/png', 9, 'same-hash', 'other-session:same-hash', 1);
    `);
    assert.equal(
      selectCount(database, "paper_assets"),
      3,
      "deduplication must remain scoped to one session",
    );
  } finally {
    database.close();
  }
});

test("catalog API projects out every server-only answer field", async () => {
  const source = await readFile(
    new URL("app/api/catalog/route.ts", projectRoot),
    "utf8",
  );

  const unitFields = projectionFields(source, "unit");
  const questionFields = projectionFields(source, "question");
  assert.deepEqual(unitFields, [
    "id",
    "nodeId",
    "title",
    "unitType",
    "contentJson",
    "reviewStatus",
    "version",
    "createdAt",
    "updatedAt",
  ]);
  assert.deepEqual(questionFields, [
    "id",
    "nodeId",
    "contentUnitId",
    "kind",
    "prompt",
    "optionsJson",
    "hintsJson",
    "evidenceType",
    "reviewStatus",
    "version",
    "createdAt",
    "updatedAt",
  ]);
  for (const secretField of ["answerRuleJson", "explanation", "rubricJson"]) {
    assert.ok(!unitFields.includes(secretField));
    assert.ok(!questionFields.includes(secretField));
  }
  assert.doesNotMatch(source, /\.\.\.(?:unit|question)/);
});

test("missing LLM credentials fail closed instead of returning fabricated feedback", async () => {
  const [clientSource, routeSource] = await Promise.all([
    readFile(new URL("lib/llm/client.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/ai/tutor/route.ts", projectRoot), "utf8"),
  ]);

  const guardStart = clientSource.indexOf("if (!apiKey)");
  const modelLookup = clientSource.indexOf("const model", guardStart);
  assert.ok(guardStart >= 0 && modelLookup > guardStart, "missing API-key guard");
  const missingKeyGuard = clientSource.slice(guardStart, modelLookup);
  assert.match(missingKeyGuard, /throw new LlmServiceError\(/);
  assert.match(missingKeyGuard, /"not_configured"/);
  assert.match(missingKeyGuard, /503/);
  assert.doesNotMatch(missingKeyGuard, /\breturn\b/);

  const baseUrlLookup = clientSource.indexOf("const baseUrl", modelLookup);
  assert.ok(baseUrlLookup > modelLookup, "missing explicit model guard");
  const missingModelGuard = clientSource.slice(modelLookup, baseUrlLookup);
  assert.match(missingModelGuard, /getRuntimeValue\("LLM_MODEL"\)\?\.trim\(\)/);
  assert.match(missingModelGuard, /if \(!model\)/);
  assert.match(missingModelGuard, /"invalid_configuration"/);
  assert.match(missingModelGuard, /503/);
  assert.doesNotMatch(missingModelGuard, /LLM_MODEL"\)\s*\?\?/);

  const providerCall = routeSource.indexOf("await requestTutorFeedback(");
  const successfulFeedback = routeSource.indexOf("feedback: result.feedback");
  assert.ok(
    providerCall >= 0 && successfulFeedback > providerCall,
    "feedback may only be returned after the real provider call succeeds",
  );
});

test("local vinext runner enables Cloudflare D1 and applies migrations first", async () => {
  const [runnerSource, packageJson] = await Promise.all([
    readFile(new URL("scripts/run-vinext.mjs", projectRoot), "utf8"),
    readJson(new URL("package.json", projectRoot)),
  ]);

  assert.match(runnerSource, /SITES_LOCAL_PREVIEW:\s*"0"/);
  assert.match(runnerSource, /readLocalEnvironment\(resolve\("\.env\.local"\)\)/);
  assert.match(runnerSource, /\.\.\.localEnv,\s*\n\s*\.\.\.process\.env/);
  assert.match(runnerSource, /"migrations",\s*\n\s*"apply"/);
  assert.match(runnerSource, /command === "dev" \|\| command === "start"/);
  assert.match(runnerSource, /command === "start"[\s\S]*wrangler\/bin\/wrangler\.js/);
  assert.match(
    runnerSource,
    /resolve\(previewDirectory, "server\/wrangler\.json"\)/,
  );
  assert.equal(packageJson.scripts.start, "node scripts/run-vinext.mjs start");
  assert.equal(
    packageJson.scripts["db:migrate:local"],
    "node scripts/run-vinext.mjs migrate",
  );
});

async function sqlMigrationNames(directory) {
  return (await readdir(directory))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort((left, right) => left.localeCompare(right));
}

function selectCount(database, table) {
  return database.prepare(`SELECT count(*) AS count FROM ${table}`).get().count;
}

async function readJson(url) {
  return JSON.parse(await readFile(url, "utf8"));
}

function projectionFields(source, variable) {
  const projection = source.match(
    new RegExp(
      `\\.map\\(\\(${variable}\\)\\s*=>\\s*\\(\\{([\\s\\S]*?)\\}\\)\\)`,
    ),
  )?.[1];
  assert.ok(projection, `missing explicit ${variable} catalog projection`);
  return Array.from(
    projection.matchAll(
      new RegExp(`\\b([A-Za-z][A-Za-z0-9]*):\\s*${variable}\\.\\1\\b`, "g"),
    ),
    (match) => match[1],
  );
}

function sourceSection(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `missing source section ${startMarker}`);
  return source.slice(start, end);
}
