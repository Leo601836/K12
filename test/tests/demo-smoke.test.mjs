import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const distRoot = new URL("../dist/", import.meta.url);

test("the platform root preserves the real MVP slice and honest student contexts", async () => {
  const [productSource, rootPageSource, workerSource] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("app/page.tsx", projectRoot), "utf8"),
    readFile(new URL("worker/index.ts", projectRoot), "utf8"),
  ]);

  assert.match(rootPageSource, /href="\/platform\/"/);
  assert.doesNotMatch(rootPageSource, /"use client"|useEffect|window\.location\.replace/);
  assert.match(workerSource, /url\.pathname === "\/"/);
  assert.match(workerSource, /headers: \{ Location: "\/platform\/" \}/);
  assert.match(productSource, /connect-src 'self'/);
  assert.match(productSource, /阶段 0\.5 实施中/);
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
  assert.match(productSource, /class="practiceForm"/);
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
  assert.match(productSource, /阶段 0\.5 实施中/);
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
      VALUES ('legacy-session', 'legacy-token', 4102444800);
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
