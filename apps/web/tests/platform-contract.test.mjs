import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const distRoot = new URL("../dist/", import.meta.url);

test("the formal API key writer remains Windows PowerShell 5.1 parse-safe", async () => {
  const secureWriterBytes = await readFile(
    new URL("../../scripts/set-zhipu-api-key.ps1", projectRoot),
  );

  assertPowerShell51Encoding(secureWriterBytes, "the secure API key writer");

  const writerSource = decodePowerShell(secureWriterBytes);
  assert.match(writerSource, /\.\.\\apps\\web\\\.env\.local/);
  assert.match(writerSource, /\[Security\.SecureString\]\$ApiKey/);
  assert.match(writerSource, /\[LocalAtomicFile\]::Replace/);
  assert.doesNotMatch(writerSource, /Write-Output[^\r\n]*\$plainTextKey/);
  assert.doesNotMatch(
    writerSource,
    /^\s*\.\w+\s*\(/m,
    "Windows PowerShell 5.1 treats a newline-leading fluent method call as a command invocation",
  );
});

test(
  "the formal API key writer executes end-to-end in Windows PowerShell 5.1",
  { skip: process.platform !== "win32" },
  async () => {
    const temporaryRoot = await mkdtemp(join(tmpdir(), "zhijing-key-contract-"));
    const formalDirectory = join(temporaryRoot, "apps", "web");
    const rootScriptsDirectory = join(temporaryRoot, "scripts");
    const writerPath = join(rootScriptsDirectory, "set-zhipu-api-key.ps1");
    const envPath = join(formalDirectory, ".env.local");
    const dummyKey = `test-${randomUUID().replaceAll("-", "")}`;

    try {
      await Promise.all([
        mkdir(formalDirectory, { recursive: true }),
        mkdir(rootScriptsDirectory, { recursive: true }),
      ]);
      await Promise.all([
        copyFile(
          new URL("../../scripts/set-zhipu-api-key.ps1", projectRoot),
          writerPath,
        ),
        copyFile(new URL(".env.example", projectRoot), envPath),
      ]);

      const command = [
        `$apiKey = ConvertTo-SecureString '${dummyKey}' -AsPlainText -Force`,
        `& '${escapePowerShellLiteral(writerPath)}' -EnvFile '${escapePowerShellLiteral(envPath)}' -ApiKey $apiKey`,
      ].join("; ");
      const result = await runProcess(
        "powershell.exe",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-EncodedCommand",
          Buffer.from(command, "utf16le").toString("base64"),
        ],
        formalDirectory,
        windowsPowerShell51Environment(),
      );

      assert.equal(result.exitCode, 0, result.stderr || result.stdout);
      assert.equal(result.stdout.includes(dummyKey), false);
      assert.equal(result.stderr.includes(dummyKey), false);

      const environment = await readFile(envPath, "utf8");
      const keyLines = environment.match(/^LLM_API_KEY=.*$/gm) ?? [];
      const salt = environment.match(/^LLM_RATE_LIMIT_SALT=(?<value>[^\r\n]+)$/m);
      assert.deepEqual(keyLines, [`LLM_API_KEY=${dummyKey}`]);
      assert.ok((salt?.groups?.value.length ?? 0) >= 32);

      const testFiles = await readdir(temporaryRoot, { recursive: true });
      assert.equal(
        testFiles.some((name) => /(?:\.tmp|\.bak|backup)$/i.test(name)),
        false,
      );
    } finally {
      await rm(temporaryRoot, { recursive: true, force: true });
    }
  },
);

test("the formal platform entry keeps production identity and excludes test configuration", async () => {
  const [
    packageJson,
    viteSource,
    runnerSource,
    cronConfig,
    sessionSource,
    workerSource,
    rootPageSource,
    gitignore,
    platformHtml,
    platformClient,
  ] = await Promise.all([
    readJson(new URL("package.json", projectRoot)),
    readFile(new URL("vite.config.ts", projectRoot), "utf8"),
    readFile(new URL("scripts/run-vinext.mjs", projectRoot), "utf8"),
    readJson(new URL("wrangler.cron-test.json", projectRoot)),
    readFile(new URL("lib/session.ts", projectRoot), "utf8"),
    readFile(new URL("worker/index.ts", projectRoot), "utf8"),
    readFile(new URL("app/page.tsx", projectRoot), "utf8"),
    readFile(new URL(".gitignore", projectRoot), "utf8"),
    readFile(new URL("public/platform/index.html", projectRoot), "utf8"),
    readFile(new URL("public/platform/platform.js", projectRoot), "utf8"),
  ]);

  assert.equal(packageJson.name, "zhijing-education-demo");

  for (const source of [viteSource, runnerSource, JSON.stringify(cronConfig)]) {
    assert.match(source, /site-creator-d1/);
    assert.doesNotMatch(source, /zhijing-platform-test-d1/);
  }
  for (const source of [viteSource, JSON.stringify(cronConfig)]) {
    assert.match(source, /site-creator-r2/);
    assert.doesNotMatch(source, /zhijing-platform-test-r2/);
  }
  assert.match(runnerSource, /zhijing-education-demo-local/);
  assert.match(runnerSource, /resolve\("\.wrangler(?:\/state|",\s*"state)"\)/);
  assert.match(runnerSource, /readLocalEnvironment\(resolve\("\.env\.local"\)\)/);
  assert.doesNotMatch(runnerSource, /\.\.[\\/].*\.env\.local/i);

  assert.match(sessionSource, /["']zhijing_demo_session["']/);
  assert.doesNotMatch(sessionSource, /zhijing_platform_test_session/);
  assert.match(workerSource, /url\.pathname === "\/"/);
  assert.match(workerSource, /headers:\s*\{\s*Location:\s*"\/platform\/"\s*\}/);
  assert.match(rootPageSource, /href="\/platform\/"/);
  assert.match(platformHtml, /智胜高中 AI · 教育服务平台<\/span>/);
  assert.doesNotMatch(platformHtml, /测试入口/);
  assert.match(platformClient, /zhijing\.platform\.context\.v2/);
  assert.doesNotMatch(platformClient, /zhijing\.platform\.test\.context/);

  assert.match(gitignore, /^\.env\*/m);
  assert.match(gitignore, /^\/dist\//m);
  assert.match(gitignore, /^\/\.wrangler\//m);
  assert.match(gitignore, /^\/outputs\//m);
  assert.match(gitignore, /^\/work\//m);
});

test("the platform migrations create an honest self-owned catalog and service lifecycle", async () => {
  const {
    database,
    platformMigrationName,
    serviceMarketplaceMigrationName,
    serviceOutcomeMigrationNames,
  } = await migratedDatabase();
  try {
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
    assert.match(platformMigrationName, /^0009_.+\.sql$/);
    assert.match(serviceMarketplaceMigrationName, /^0010_.+\.sql$/);
    assert.match(serviceOutcomeMigrationNames.base, /^0011_.+\.sql$/);
    assert.match(serviceOutcomeMigrationNames.retest, /^0012_.+\.sql$/);
    assert.match(serviceOutcomeMigrationNames.cycles, /^0013_.+\.sql$/);
    assert.match(serviceOutcomeMigrationNames.attemptLinks, /^0014_.+\.sql$/);

    const expectedTables = [
      "platform_publishers",
      "platform_resources",
      "platform_bookmarks",
      "platform_learning_lists",
      "platform_learning_list_items",
      "platform_resource_progress",
      "platform_service_requests",
      "platform_service_orders",
      "platform_service_attempt_links",
      "platform_service_outcomes",
      "platform_service_feedback",
    ];
    const actualTables = new Set(
      database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name),
    );
    for (const table of expectedTables) {
      assert.ok(actualTables.has(table), `${platformMigrationName} did not create ${table}`);
    }

    const publishers = database
      .prepare(
        `SELECT id, publisher_type, relationship_status, status
         FROM platform_publishers
         ORDER BY id`,
      )
      .all();
    assert.equal(publishers.length, 1, "the demo must not seed invented partners");
    assert.deepEqual(
      publishers.map((publisher) => ({ ...publisher })),
      [
        {
          id: "publisher-zhijing-self",
          publisher_type: "self_owned",
          relationship_status: "self_owned",
          status: "active",
        },
      ],
    );
    assert.equal(
      database
        .prepare(
          `SELECT count(*) AS count
           FROM platform_publishers
           WHERE publisher_type <> 'self_owned'
              OR relationship_status <> 'self_owned'`,
        )
        .get().count,
      0,
      "external institutions, creators, and course companies must stay empty until real onboarding",
    );

    const resources = database
      .prepare(
        `SELECT grade, track, subject, publisher_id, review_status, access_path
         FROM platform_resources
         ORDER BY grade, track`,
      )
      .all();
    assert.equal(resources.length, 9);
    const expectedSlices = new Set(
      ["g1", "g2", "g3"].flatMap((grade) =>
        ["gaokao", "qiangji", "competition"].map(
          (track) => `${grade}:${track}:math`,
        ),
      ),
    );
    assert.deepEqual(
      new Set(resources.map((row) => `${row.grade}:${row.track}:${row.subject}`)),
      expectedSlices,
    );
    for (const resource of resources) {
      assert.equal(resource.publisher_id, "publisher-zhijing-self");
      assert.equal(resource.review_status, "published");
      assert.match(resource.access_path, /^\/product\//);
    }
    const availableResources = database
      .prepare(
        `SELECT id
         FROM platform_resources
         WHERE availability = 'available'
         ORDER BY id`,
      )
      .all();
    assert.deepEqual(
      availableResources.map((resource) => resource.id),
      ["resource-g3-gaokao-math"],
      "only the fully implemented G3 Gaokao slice may be activated as a real service",
    );

    assertForeignKey(database, "platform_resources", "publisher_id", "platform_publishers", "id", "RESTRICT");
    assertForeignKey(database, "platform_bookmarks", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_bookmarks", "resource_id", "platform_resources", "id", "CASCADE");
    assertForeignKey(database, "platform_learning_lists", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_learning_list_items", "list_id", "platform_learning_lists", "id", "CASCADE");
    assertForeignKey(database, "platform_learning_list_items", "resource_id", "platform_resources", "id", "CASCADE");
    assertForeignKey(database, "platform_resource_progress", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_resource_progress", "resource_id", "platform_resources", "id", "CASCADE");
    assertForeignKey(database, "platform_service_requests", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_service_requests", "matched_resource_id", "platform_resources", "id", "SET NULL");
    assertForeignKey(database, "platform_service_requests", "paper_id", "paper_cases", "id", "SET NULL");
    assertForeignKey(database, "platform_service_orders", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_service_orders", "request_id", "platform_service_requests", "id", "RESTRICT");
    assertForeignKey(database, "platform_service_orders", "resource_id", "platform_resources", "id", "RESTRICT");
    assertForeignKey(database, "platform_service_attempt_links", "attempt_id", "attempts", "id", "CASCADE");
    assertForeignKey(database, "platform_service_attempt_links", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_service_attempt_links", "order_id", "platform_service_orders", "id", "RESTRICT");
    assertForeignKey(database, "platform_service_outcomes", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_service_outcomes", "order_id", "platform_service_orders", "id", "RESTRICT");
    assertForeignKey(database, "platform_service_outcomes", "paper_id", "paper_cases", "id", "SET NULL");
    assertForeignKey(database, "platform_service_outcomes", "analysis_id", "paper_analyses", "id", "SET NULL");
    assertForeignKey(database, "platform_service_outcomes", "study_plan_id", "study_plans", "id", "SET NULL");
    assertForeignKey(database, "platform_service_outcomes", "retest_attempt_id", "attempts", "id", "SET NULL");
    assertForeignKey(database, "platform_service_feedback", "session_id", "app_sessions", "id", "CASCADE");
    assertForeignKey(database, "platform_service_feedback", "order_id", "platform_service_orders", "id", "RESTRICT");
    assertForeignKey(database, "platform_service_feedback", "outcome_id", "platform_service_outcomes", "id", "SET NULL");

    assertIntegerColumn(database, "platform_service_orders", "version", {
      notNull: true,
      defaultValue: 1,
    });
    assertIntegerColumn(database, "platform_service_orders", "current_cycle", {
      notNull: true,
      defaultValue: 1,
    });
    assertIntegerColumn(database, "platform_service_outcomes", "cycle_no", {
      notNull: true,
    });
    assertRequiredTextColumn(database, "platform_service_outcomes", "policy_version");
    assertRequiredTextColumn(database, "platform_service_outcomes", "result");
    assertUniqueIndex(
      database,
      "platform_service_outcomes",
      "platform_service_outcomes_order_cycle_uq",
      ["order_id", "cycle_no"],
    );
  } finally {
    database.close();
  }
});

test("bookmarks and learning-list membership cannot be duplicated", async () => {
  const { database } = await migratedDatabase();
  try {
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('platform-session', 'platform-token', 4102444800);
      INSERT INTO platform_bookmarks (session_id, resource_id)
      VALUES ('platform-session', 'resource-g3-gaokao-math');
      INSERT INTO platform_learning_lists (id, session_id, name, is_default)
      VALUES ('platform-list', 'platform-session', 'default-list', 1);
      INSERT INTO platform_learning_list_items (list_id, resource_id, position)
      VALUES ('platform-list', 'resource-g3-gaokao-math', 1);
    `);

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO platform_bookmarks (session_id, resource_id)
          VALUES ('platform-session', 'resource-g3-gaokao-math');
        `),
      /UNIQUE constraint failed/,
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO platform_learning_lists (id, session_id, name, is_default)
          VALUES ('duplicate-list', 'platform-session', 'default-list', 0);
        `),
      /UNIQUE constraint failed/,
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO platform_learning_list_items (list_id, resource_id, position)
          VALUES ('platform-list', 'resource-g3-gaokao-math', 2);
        `),
      /UNIQUE constraint failed/,
    );
  } finally {
    database.close();
  }
});

test("one learning need can activate at most one service order", async () => {
  const { database } = await migratedDatabase();
  try {
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('service-session', 'service-token', 4102444800);
      INSERT INTO platform_service_requests (
        id, session_id, request_type, grade, track, subject, region,
        target_outcome, status, matched_resource_id
      ) VALUES (
        'service-request', 'service-session', 'paper_diagnosis', 'g3',
        'gaokao', 'math', '河南', '定位失分并形成下一步训练', 'matched',
        'resource-g3-gaokao-math'
      );
      INSERT INTO platform_service_orders (
        id, session_id, request_id, resource_id, service_mode, status
      ) VALUES (
        'service-order', 'service-session', 'service-request',
        'resource-g3-gaokao-math', 'self_guided', 'active'
      );
    `);

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO platform_service_orders (
            id, session_id, request_id, resource_id, service_mode, status
          ) VALUES (
            'duplicate-service-order', 'service-session', 'service-request',
            'resource-g3-gaokao-math', 'self_guided', 'active'
          );
        `),
      /UNIQUE constraint failed/,
      "a learning need must not create duplicate fulfillment orders",
    );

    assert.throws(
      () =>
        database.exec(
          "DELETE FROM platform_service_requests WHERE id = 'service-request'",
        ),
      /FOREIGN KEY constraint failed/,
      "an active fulfillment order must retain its originating learning need",
    );
  } finally {
    database.close();
  }
});

test("service outcomes preserve per-cycle evidence and feedback history", async () => {
  const { database } = await migratedDatabase();
  try {
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('outcome-session', 'outcome-token', 4102444800);
      INSERT INTO platform_service_requests (
        id, session_id, request_type, grade, track, subject, region,
        target_outcome, status, matched_resource_id
      ) VALUES (
        'outcome-request', 'outcome-session', 'paper_diagnosis', 'g3',
        'gaokao', 'math', '河南', '定位失分并完成闭环', 'active',
        'resource-g3-gaokao-math'
      );
      INSERT INTO platform_service_orders (
        id, session_id, request_id, resource_id, service_mode, status
      ) VALUES (
        'outcome-order', 'outcome-session', 'outcome-request',
        'resource-g3-gaokao-math', 'self_guided', 'active'
      );
      INSERT INTO platform_service_outcomes (
        id, session_id, order_id, cycle_no, policy_version,
        plan_item_total, plan_item_completed, result, summary, status
      ) VALUES (
        'outcome-cycle-1', 'outcome-session', 'outcome-order', 1,
        'g3-paper-closed-loop-v1', 3, 3, 'not_met', '第一轮未达标',
        'correction_requested'
      );
      INSERT INTO platform_service_outcomes (
        id, session_id, order_id, cycle_no, policy_version,
        plan_item_total, plan_item_completed, result, summary, status
      ) VALUES (
        'outcome-cycle-2', 'outcome-session', 'outcome-order', 2,
        'g3-paper-closed-loop-v1', 2, 2, 'met', '第二轮达到目标',
        'pending_acceptance'
      );
      INSERT INTO platform_service_feedback (
        id, session_id, order_id, outcome_id, feedback_type, rating, status
      ) VALUES (
        'outcome-feedback', 'outcome-session', 'outcome-order',
        'outcome-cycle-2', 'accepted', 5, 'recorded'
      );
    `);

    const orderDefaults = database
      .prepare(
        `SELECT version, current_cycle
         FROM platform_service_orders
         WHERE id = 'outcome-order'`,
      )
      .get();
    assert.deepEqual({ ...orderDefaults }, { version: 1, current_cycle: 1 });
    assert.equal(
      database
        .prepare(
          `SELECT count(*) AS count
           FROM platform_service_outcomes
           WHERE order_id = 'outcome-order'`,
        )
        .get().count,
      2,
      "a correction cycle must append an outcome instead of overwriting history",
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO platform_service_outcomes (
            id, session_id, order_id, cycle_no, policy_version,
            plan_item_total, plan_item_completed, result, summary, status
          ) VALUES (
            'duplicate-outcome-cycle', 'outcome-session', 'outcome-order', 2,
            'g3-paper-closed-loop-v1', 1, 1, 'met', '重复轮次',
            'pending_acceptance'
          );
        `),
      /UNIQUE constraint failed/,
      "one service order must have at most one immutable result per cycle",
    );
    assert.throws(
      () => database.exec("DELETE FROM platform_service_orders WHERE id = 'outcome-order'"),
      /FOREIGN KEY constraint failed/,
      "service results and feedback must retain their originating order",
    );
  } finally {
    database.close();
  }
});

test("the platform page exposes the need-to-service loop and all supporting APIs", async () => {
  const [
    html,
    css,
    client,
    catalogRoute,
    resourceRoute,
    actionsRoute,
    needsRoute,
    ordersRoute,
    outcomesRoute,
    feedbackRoute,
  ] =
    await Promise.all([
      readFile(new URL("public/platform/index.html", projectRoot), "utf8"),
      readFile(new URL("public/platform/platform.css", projectRoot), "utf8"),
      readFile(new URL("public/platform/platform.js", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/catalog/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/resources/[id]/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/actions/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/needs/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/orders/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/outcomes/route.ts", projectRoot), "utf8"),
      readFile(new URL("app/api/platform/feedback/route.ts", projectRoot), "utf8"),
    ]);

  assert.match(html, /\/platform\/platform\.css/);
  assert.match(html, /\/platform\/platform\.js/);
  assert.match(`${html}\n${client}`, /机构|博主|网课公司/);
  assert.match(`${html}\n${client}`, /尚未入驻|暂未入驻|待入驻/);
  assert.match(html, /id="homeSearchForm"/);
  assert.match(html, /data-need-type="paper_diagnosis"/);
  assert.match(html, /提出需求[\s\S]*诊断匹配[\s\S]*开始服务[\s\S]*结果验收/);
  assert.match(html, /id="serviceOrders"/);
  assert.match(html, /id="needList"/);
  assert.match(html, /学习服务单/);
  assert.ok(css.length > 1_000, "the platform stylesheet is unexpectedly empty");

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, "platform views must not duplicate DOM ids");

  const navStart = html.indexOf('<nav class="main-nav"');
  const navEnd = html.indexOf("</nav>", navStart);
  const mainNav = html.slice(navStart, navEnd);
  assert.ok(navStart >= 0 && navEnd > navStart, "missing main platform navigation");
  assert.ok(
    mainNav.indexOf('data-view="home"') <
      mainNav.indexOf('data-view="discover"') &&
      mainNav.indexOf('data-view="discover"') <
        mainNav.indexOf('data-view="products"') &&
      mainNav.indexOf('data-view="products"') <
        mainNav.indexOf('data-view="mine"'),
    "navigation must lead with promotional home, then services, self-owned products, and learning",
  );

  const homeStart = html.indexOf('id="view-home"');
  const discoverStart = html.indexOf('id="view-discover"');
  const productsStart = html.indexOf('id="view-products"');
  const mineStart = html.indexOf('id="view-mine"');
  assert.ok(
    homeStart >= 0 && homeStart < discoverStart &&
      discoverStart < productsStart && productsStart < mineStart,
    "platform views must be split into promotional, service, self-owned, and learning pages",
  );
  const homeView = html.slice(homeStart, discoverStart);
  const discoverView = html.slice(discoverStart, productsStart);
  const productsView = html.slice(productsStart, mineStart);
  assert.match(homeView, /面向中国高中学习的结果型教育平台/);
  assert.match(homeView, /data-go-view="discover"/);
  for (const id of [
    "homeSearchForm",
    "recommendationGrid",
    "sourceGrid",
    "discoverSearchForm",
    "discoverResults",
    "selfOwnedGrid",
    "trackShowcase",
  ]) {
    assert.doesNotMatch(homeView, new RegExp(`id="${id}"`), `${id} must not remain on the promotional home page`);
  }
  for (const id of ["homeSearchForm", "recommendationGrid", "sourceGrid", "discoverSearchForm", "discoverResults"]) {
    assert.match(discoverView, new RegExp(`id="${id}"`), `${id} must live on the service page`);
  }
  assert.ok(
    discoverView.indexOf('id="homeSearchForm"') <
      discoverView.indexOf('id="recommendationGrid"') &&
      discoverView.indexOf('id="recommendationGrid"') <
        discoverView.indexOf('id="discoverResults"'),
    "service page must start with the need action, then self-owned recommendations, then the full market",
  );
  assert.match(discoverView, /优先推荐[^<]*·[^<]*平台官方|平台自营服务优先展示/);
  assert.match(productsView, /id="selfOwnedGrid"/);
  assert.match(productsView, /id="trackShowcase"/);
  for (const grade of ["g1", "g2", "g3"]) {
    assert.match(productsView, new RegExp(`data-self-owned-grade="${grade}"`));
  }

  assert.match(client, /const SELF_OWNED_GRADE_ORDER\s*=\s*\["g1",\s*"g2",\s*"g3"\]/);
  assert.match(client, /const SELF_OWNED_TRACK_ORDER\s*=\s*\["gaokao",\s*"qiangji",\s*"competition"\]/);
  const selfOwnedStart = client.indexOf("function renderSelfOwned");
  const selfOwnedEnd = client.indexOf("function renderSources", selfOwnedStart);
  const selfOwnedRenderer = client.slice(selfOwnedStart, selfOwnedEnd);
  assert.match(selfOwnedRenderer, /SELF_OWNED_TRACK_ORDER\.map/);
  assert.match(selfOwnedRenderer, /resource\.grade === selectedGrade/);
  assert.match(selfOwnedRenderer, /data-self-owned-track=/);

  const prefillStart = client.indexOf("function prefillNeedFromResource");
  const focusStart = client.indexOf("function focusNeedComposer", prefillStart);
  const trackStart = client.indexOf("function selectTrack", focusStart);
  const needTypeStart = client.indexOf("function setNeedType", trackStart);
  assert.match(client.slice(prefillStart, focusStart), /setView\("discover"\)/);
  assert.match(client.slice(focusStart, trackStart), /setView\("discover"\)/);
  assert.match(client.slice(trackStart, needTypeStart), /setView\("products"\)/);
  assert.match(client, /\["home",\s*"discover",\s*"products",\s*"mine"\]/);

  for (const filter of [
    "grade",
    "track",
    "subject",
    "region",
    "source",
    "type",
    "homeSearch",
  ]) {
    assert.match(client, new RegExp(filter, "i"), `missing platform filter ${filter}`);
  }
  assert.match(client, /\/api\/platform\/catalog/);
  assert.match(client, /\/api\/platform\/resources\//);
  assert.match(client, /\/api\/platform\/actions/);
  assert.match(client, /\/api\/platform\/needs/);
  assert.match(client, /\/api\/platform\/orders/);
  assert.match(client, /\/api\/platform\/outcomes/);
  assert.match(client, /\/api\/platform\/feedback/);
  assert.match(client, /async function createNeed/);
  assert.match(client, /postJson\(API\.needs/);
  assert.match(client, /async function activateNeed/);
  assert.match(client, /postJson\(API\.orders/);
  assert.match(client, /function renderNeeds/);
  assert.match(client, /function renderServiceOrders/);
  assert.match(client, /async function syncOrderOutcome/);
  assert.match(client, /postJson\(API\.outcomes/);
  assert.match(client, /async function submitOrderFeedback/);
  assert.match(client, /postJson\(API\.feedback/);
  assert.match(client, /data-sync-order/);
  assert.match(client, /data-order-feedback/);
  for (const feedbackType of ["accepted", "correction_request", "complaint"]) {
    assert.match(client, new RegExp(feedbackType));
  }
  assert.match(client, /rating/i);
  assert.match(client, /comment/i);
  assert.match(client, /同步|判定本轮结果/);
  assert.match(client, /确认达标/);
  assert.match(client, /纠偏/);
  assert.match(client, /申诉/);
  assert.match(client, /<select[\s\S]*rating/i);
  assert.match(client, /<textarea[\s\S]*comment/i);
  assert.match(client, /bookmark/i);
  assert.match(client, /learning[_-]?list|learningList/i);
  assert.match(client, /progress/i);
  assert.match(client, /selfOwnedRecommendations/);

  assert.match(catalogRoute, /resource\.source\.type === "self_owned"/);
  assert.match(catalogRoute, /const selfOwnedRecommendations/);
  assert.match(catalogRoute, /selfOwnedRecommendations,/);
  assert.match(
    catalogRoute,
    /source === "all" \|\| resource\.source\.type === source/,
    "an explicit external-source filter must not receive self-owned recommendations",
  );

  assert.match(catalogRoute, /export async function GET/);
  assert.match(resourceRoute, /export async function GET/);
  assert.match(actionsRoute, /export async function (?:POST|PATCH|PUT|DELETE)/);
  for (const route of [needsRoute, ordersRoute]) {
    assert.match(route, /export async function GET/);
    assert.match(route, /export async function POST/);
  }
  for (const route of [outcomesRoute, feedbackRoute]) {
    assert.match(route, /export async function POST/);
  }
  assert.match(needsRoute, /platformServiceRequests/);
  assert.match(needsRoute, /matchedResourceId/);
  assert.match(ordersRoute, /platformServiceOrders/);
  assert.match(ordersRoute, /publisherType !== "self_owned"/);
  assert.match(ordersRoute, /availability !== "available"/);
  assert.match(ordersRoute, /safeInternalProductPath/);
  assert.match(ordersRoute, /platformServiceOutcomes/);
  assert.match(ordersRoute, /platformServiceFeedback/);
  assert.match(ordersRoute, /currentCycle/);
  assert.match(ordersRoute, /cycleNo/);
  assert.match(`${catalogRoute}\n${resourceRoute}`, /platformResourceView/);
});

test("service-result APIs bind owned evidence, evaluate a versioned cycle, and enforce feedback states", async () => {
  const [outcomesRoute, feedbackRoute, ordersRoute, attemptsRoute] = await Promise.all([
    readFile(new URL("app/api/platform/outcomes/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/platform/feedback/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/platform/orders/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/practice/attempts/route.ts", projectRoot), "utf8"),
  ]);

  assert.match(outcomesRoute, /OUTCOME_POLICY_VERSION\s*=\s*"g3-paper-closed-loop-v1"/);
  assert.match(outcomesRoute, /owned\.serviceRequest\.paperId/);
  assert.match(outcomesRoute, /eq\(paperCases\.id,\s*owned\.serviceRequest\.paperId\)/);
  assert.match(outcomesRoute, /eq\(platformServiceOutcomes\.cycleNo,\s*owned\.order\.currentCycle\)/);
  assert.match(outcomesRoute, /cycleNo:\s*owned\.order\.currentCycle/);
  assert.match(outcomesRoute, /policyVersion:\s*OUTCOME_POLICY_VERSION/);
  assert.match(outcomesRoute, /isNull\(paperAnalyses\.staleAt\)/);
  assert.match(
    outcomesRoute,
    /eq\(paperAnalyses\.parseVersion,\s*paperCases\.currentParseVersion\)/,
  );
  assert.match(outcomesRoute, /eq\(studyPlans\.status,\s*"completed"\)/);
  assert.match(outcomesRoute, /eq\(questions\.evidenceType,\s*"independent_retest"\)/);
  assert.match(outcomesRoute, /platformServiceAttemptLinks/);
  assert.match(outcomesRoute, /eq\(platformServiceAttemptLinks\.orderId,\s*orderId\)/);
  assert.match(
    outcomesRoute,
    /eq\(\s*platformServiceAttemptLinks\.cycleNo,\s*owned\.order\.currentCycle/,
  );
  assert.match(outcomesRoute, /gte\(attempts\.createdAt,\s*evidence\.plan\.completedAt\)/);
  assert.match(outcomesRoute, /retest\.isCorrect\s*&&\s*retest\.hintLevel\s*===\s*0/);
  assert.match(outcomesRoute, /met\s*\?\s*"met"\s*:\s*"not_met"/);
  assert.match(outcomesRoute, /met\s*\?\s*"pending_acceptance"\s*:\s*"correction_required"/);
  assert.match(outcomesRoute, /insert\(platformServiceOutcomes\)/);
  assert.doesNotMatch(
    outcomesRoute,
    /insert\(platformServiceOutcomes\)[\s\S]*?onConflictDoUpdate/,
    "a later cycle must append evidence rather than overwrite an earlier outcome",
  );
  assert.match(outcomesRoute, /eq\(platformServiceOrders\.sessionId,\s*sessionContext\.session\.id\)/);
  assert.match(outcomesRoute, /version:\s*sql`\$\{platformServiceOrders\.version\}\s*\+\s*1`/);

  assert.match(
    attemptsRoute,
    /const recordedHintLevel\s*=\s*question\.evidenceType\s*===\s*"independent_retest"\s*\?\s*0\s*:\s*hintLevel/,
  );
  assert.match(attemptsRoute, /hintLevel:\s*recordedHintLevel/);
  assert.match(attemptsRoute, /platformHintLevel:\s*recordedHintLevel/);
  assert.match(attemptsRoute, /readPlatformServiceOrderId/);
  assert.match(attemptsRoute, /insert\(platformServiceAttemptLinks\)/);
  assert.match(attemptsRoute, /orderId:\s*serviceBinding\.order\.id/);
  assert.match(attemptsRoute, /cycleNo:\s*serviceBinding\.order\.currentCycle/);

  assert.match(feedbackRoute, /FEEDBACK_TYPES[\s\S]*"accepted"[\s\S]*"correction_request"[\s\S]*"complaint"/);
  assert.match(feedbackRoute, /eq\(platformServiceOrders\.sessionId,\s*sessionContext\.session\.id\)/);
  assert.match(
    feedbackRoute,
    /eq\(platformServiceOutcomes\.cycleNo,\s*owned\.order\.currentCycle\)/,
  );
  assert.match(feedbackRoute, /directIdentifierError/);
  assert.match(feedbackRoute, /value\s*<\s*1\s*\|\|\s*value\s*>\s*5/);
  assert.match(feedbackRoute, /comment\.length\s*<\s*minimum\s*\|\|\s*comment\.length\s*>\s*500/);
  assert.match(feedbackRoute, /outcome\.status\s*!==\s*"pending_acceptance"/);
  assert.match(feedbackRoute, /outcome\.result\s*!==\s*"met"/);
  assert.match(feedbackRoute, /pending_acceptance/);
  assert.match(feedbackRoute, /correction_required/);
  assert.match(feedbackRoute, /const nextCycle\s*=\s*owned\.order\.currentCycle\s*\+\s*1/);
  assert.match(feedbackRoute, /currentCycle:\s*nextCycle/);
  assert.match(feedbackRoute, /version:\s*sql`\$\{platformServiceOrders\.version\}\s*\+\s*1`/);
  assert.match(feedbackRoute, /status:\s*"correcting"/);
  assert.match(feedbackRoute, /status:\s*"completed"/);
  assert.match(feedbackRoute, /status:\s*"disputed"/);
  assert.match(feedbackRoute, /insert\(platformServiceFeedback\)/);
  assert.match(feedbackRoute, /insert\(auditEvents\)/);

  assert.match(ordersRoute, /currentCycle:\s*order\.currentCycle/);
  assert.match(ordersRoute, /version:\s*order\.version/);
  assert.match(ordersRoute, /outcomes:/);
  assert.match(ordersRoute, /feedback:/);
});

test("a platform service order is carried into upload and bound without guessing", async () => {
  const [productClient, paperRoute, ordersRoute] = await Promise.all([
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/platform/orders/route.ts", projectRoot), "utf8"),
  ]);

  assert.match(productClient, /new URLSearchParams\(location\.search\)\.get\("serviceOrder"\)/);
  assert.match(productClient, /data\.set\("platformServiceOrderId",\s*platformServiceOrderId\)/);
  assert.match(productClient, /if\(platformServiceOrderId\)data\.set\("platformServiceOrderId",platformServiceOrderId\)/);
  assert.match(ordersRoute, /serviceOrder=\$\{encodeURIComponent\(orderId\)\}/);

  assert.match(paperRoute, /readPlatformServiceOrderId\(/);
  assert.match(paperRoute, /form\.get\("platformServiceOrderId"\)/);
  assert.match(paperRoute, /eq\(platformServiceOrders\.id,\s*platformServiceOrderId\)/);
  assert.match(paperRoute, /eq\(platformServiceOrders\.sessionId,\s*sessionContext\.session\.id\)/);
  assert.match(paperRoute, /\["active",\s*"correcting"\]\.includes\(serviceBinding\.order\.status\)/);
  assert.match(
    paperRoute,
    /metadata\.grade\s*!==\s*paperGrade\(serviceBinding\.serviceRequest\.grade\)/,
  );
  assert.match(paperRoute, /serviceBinding\.serviceRequest\.track\s*!==\s*metadata\.track/);
  assert.match(paperRoute, /serviceBinding\.serviceRequest\.subject\s*!==\s*metadata\.subject/);
  assert.match(paperRoute, /serviceBinding\.serviceRequest\.region\s*!==\s*metadata\.region/);
  assert.match(paperRoute, /update\(platformServiceRequests\)/);
  assert.match(paperRoute, /\.set\(\{\s*paperId,/);
  assert.match(paperRoute, /eq\(platformServiceRequests\.id,\s*serviceBinding\.serviceRequest\.id\)/);
  assert.match(paperRoute, /platformServiceOrderId,/);
  assert.doesNotMatch(
    paperRoute,
    /orderBy\(desc\(platformServiceOrders\./,
    "upload binding must use the explicit order id rather than the latest service order",
  );
});

test("platform recommendations cannot cross the active grade, track, subject, or region", async () => {
  const catalogRoute = await readFile(
    new URL("app/api/platform/catalog/route.ts", projectRoot),
    "utf8",
  );
  const recommendationStart = catalogRoute.indexOf(
    "const recommendations = allResources",
  );
  const recommendationEnd = catalogRoute.indexOf(
    "return jsonResponse(",
    recommendationStart,
  );
  assert.ok(
    recommendationStart >= 0 && recommendationEnd > recommendationStart,
    "missing recommendation pipeline",
  );
  const recommendationPipeline = catalogRoute.slice(
    recommendationStart,
    recommendationEnd,
  );
  assert.match(
    recommendationPipeline,
    /matchesRecommendationContext\(resource, context\)/,
  );
  assert.match(
    recommendationPipeline,
    /source === "all" \|\| resource\.source\.type === source/,
  );
  assert.ok(
    recommendationPipeline.indexOf("matchesRecommendationContext") <
      recommendationPipeline.indexOf(".slice(0, 3)"),
    "context matching must happen before recommendation truncation",
  );

  const matcherStart = catalogRoute.indexOf(
    "function matchesRecommendationContext",
  );
  const matcherEnd = catalogRoute.indexOf(
    "function recommendationReason",
    matcherStart,
  );
  assert.ok(matcherStart >= 0 && matcherEnd > matcherStart, "missing context matcher");
  const matcher = catalogRoute.slice(matcherStart, matcherEnd);
  assert.match(matcher, /resource\.grade !== context\.grade/);
  assert.match(matcher, /resource\.track !== context\.track/);
  assert.match(matcher, /resource\.subject !== context\.subject/);
  assert.match(
    matcher,
    /resource\.region !== context\.region[\s\S]*resource\.region !== "全国通用"/,
  );

  const reasonStart = matcherEnd;
  const reasonEnd = catalogRoute.indexOf("class PlatformQueryError", reasonStart);
  const reason = catalogRoute.slice(reasonStart, reasonEnd);
  assert.match(reason, /gradeLabel\(resource\.grade\)/);
  assert.match(reason, /trackLabel\(resource\.track\)/);
  assert.match(reason, /subjectLabel\(resource\.subject\)/);
  assert.match(reason, /resource\.region/);
  assert.match(reason, /当前未限定具体学习场景/);
  assert.match(reason, /不据此推断适合度或薄弱点/);
});

test("every platform write route enforces same-origin JSON requests", async () => {
  const routeUrls = await filesNamed(
    new URL("app/api/platform/", projectRoot),
    "route.ts",
  );
  assert.ok(routeUrls.length >= 3, "platform API routes are incomplete");

  let writeRouteCount = 0;
  for (const routeUrl of routeUrls) {
    const source = await readFile(routeUrl, "utf8");
    if (!/export async function (?:POST|PATCH|PUT|DELETE)/.test(source)) continue;
    writeRouteCount += 1;
    assert.match(source, /verifySameOrigin\(request\)/, `${routeUrl.pathname} lacks same-origin protection`);
    assert.match(source, /readJsonObject\(request/, `${routeUrl.pathname} does not require a JSON object body`);
  }
  assert.ok(writeRouteCount > 0, "the platform exposes no persistent write route");
});

test("platform API responses use an explicit public projection and no runtime secrets", async () => {
  const [viewSource, ...routeSources] = await Promise.all([
    readFile(new URL("lib/platform.ts", projectRoot), "utf8"),
    ...(await filesNamed(new URL("app/api/platform/", projectRoot), "route.ts")).map(
      (url) => readFile(url, "utf8"),
    ),
  ]);
  const routes = routeSources.join("\n");
  const viewStart = viewSource.indexOf("export function platformResourceView");
  const viewEnd = viewSource.indexOf("export function safeInternalProductPath", viewStart);
  assert.ok(viewStart >= 0 && viewEnd > viewStart, "missing public resource projection");
  const projection = viewSource.slice(viewStart, viewEnd);

  assert.match(projection, /return\s*\{[\s\S]*id:\s*resource\.id/);
  assert.match(projection, /source:\s*\{/);
  assert.doesNotMatch(projection, /\.\.\.(?:resource|publisher)/);
  assert.doesNotMatch(projection, /resource\.(?:reviewStatus|sortOrder|createdAt|updatedAt)/);
  assert.doesNotMatch(projection, /publisher\.(?:status|createdAt|updatedAt)/);
  assert.doesNotMatch(routes, /LLM_API_KEY|PAPER_VISION_API_KEY|OPENAI_API_KEY/);
  assert.doesNotMatch(routes, /process\.env|getRuntimeValue\(/);
  assert.doesNotMatch(routes, /SELECT\s+\*/i);
  assert.match(routes, /jsonResponse\(/);
});

test("the production build packages the platform UI and migration without secrets", async () => {
  const sourceAssets = [
    "platform/index.html",
    "platform/platform.css",
    "platform/platform.js",
  ];
  for (const path of sourceAssets) {
    const [source, packaged] = await Promise.all([
      readFile(new URL(`public/${path}`, projectRoot), "utf8"),
      readFile(new URL(`client/${path}`, distRoot), "utf8"),
    ]);
    assert.equal(packaged, source, `${path} changed while being packaged`);
  }

  const [platformMigrationName, serviceMarketplaceMigrationName] =
    await Promise.all([
      findPlatformMigrationName(),
      findServiceMarketplaceMigrationName(),
    ]);
  const serviceOutcomeMigrationNames = await findServiceOutcomeMigrationNames();
  const [
    sourceMigration,
    packagedMigration,
    sourceServiceMarketplaceMigration,
    packagedServiceMarketplaceMigration,
    headers,
    serverBundle,
  ] =
    await Promise.all([
      readFile(new URL(`drizzle/${platformMigrationName}`, projectRoot), "utf8"),
      readFile(new URL(`.openai/drizzle/${platformMigrationName}`, distRoot), "utf8"),
      readFile(
        new URL(`drizzle/${serviceMarketplaceMigrationName}`, projectRoot),
        "utf8",
      ),
      readFile(
        new URL(`.openai/drizzle/${serviceMarketplaceMigrationName}`, distRoot),
        "utf8",
      ),
      readFile(new URL("client/_headers", distRoot), "utf8"),
      readFile(new URL("server/index.js", distRoot), "utf8"),
    ]);
  assert.equal(packagedMigration, sourceMigration);
  assert.equal(
    packagedServiceMarketplaceMigration,
    sourceServiceMarketplaceMigration,
  );
  for (const migrationName of Object.values(serviceOutcomeMigrationNames)) {
    const [source, packaged] = await Promise.all([
      readFile(new URL(`drizzle/${migrationName}`, projectRoot), "utf8"),
      readFile(new URL(`.openai/drizzle/${migrationName}`, distRoot), "utf8"),
    ]);
    assert.equal(packaged, source, `${migrationName} changed while being packaged`);
  }
  assert.match(headers, /\/platform\/\*/);
  assert.match(headers, /Content-Security-Policy: default-src 'self'/);
  for (const route of [
    "/api/platform/catalog",
    "/api/platform/resources/[id]",
    "/api/platform/actions",
    "/api/platform/needs",
    "/api/platform/orders",
    "/api/platform/outcomes",
    "/api/platform/feedback",
  ]) {
    assert.ok(serverBundle.includes(route), `missing packaged platform route ${route}`);
  }

  const packagedPaths = await relativeFilePaths(distRoot);
  for (const path of packagedPaths) {
    assert.doesNotMatch(path, /(?:^|\/)\.env(?:\.|$)/i);
    assert.doesNotMatch(path, /(?:^|\/)\.dev\.vars(?:\/|$)/i);
    assert.doesNotMatch(path, /(?:^|\/)(?:outputs|work|\.runtime)(?:\/|$)/i);
  }
  const packagedText = (
    await Promise.all(
      packagedPaths
        .filter((path) => /\.(?:css|html|js|json|sql|txt)$/i.test(path))
        .map((path) => readFile(new URL(path, distRoot), "utf8")),
    )
  ).join("\n");
  await assertLocalSecretValuesAreAbsentFromBuild(packagedText);
});

async function migratedDatabase() {
  const migrationNames = await sqlMigrationNames(new URL("drizzle/", projectRoot));
  const platformMigrationName = await findPlatformMigrationName(migrationNames);
  const serviceMarketplaceMigrationName =
    await findServiceMarketplaceMigrationName(migrationNames);
  const serviceOutcomeMigrationNames =
    await findServiceOutcomeMigrationNames(migrationNames);
  const migrations = await Promise.all(
    migrationNames.map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  try {
    for (const migration of migrations) database.exec(migration);
  } catch (error) {
    database.close();
    throw error;
  }
  return {
    database,
    platformMigrationName,
    serviceMarketplaceMigrationName,
    serviceOutcomeMigrationNames,
  };
}

async function findPlatformMigrationName(migrationNames) {
  migrationNames ??= await sqlMigrationNames(new URL("drizzle/", projectRoot));
  const candidates = [];
  for (const name of migrationNames) {
    const source = await readFile(new URL(`drizzle/${name}`, projectRoot), "utf8");
    if (source.includes("CREATE TABLE `platform_resources`")) candidates.push(name);
  }
  assert.equal(candidates.length, 1, "expected exactly one platform catalog migration");
  assert.match(candidates[0], /^0009_.+\.sql$/);
  return candidates[0];
}

async function findServiceMarketplaceMigrationName(migrationNames) {
  migrationNames ??= await sqlMigrationNames(new URL("drizzle/", projectRoot));
  const candidates = [];
  for (const name of migrationNames) {
    const source = await readFile(new URL(`drizzle/${name}`, projectRoot), "utf8");
    if (
      source.includes("CREATE TABLE `platform_service_requests`") &&
      source.includes("CREATE TABLE `platform_service_orders`")
    ) {
      candidates.push(name);
    }
  }
  assert.equal(
    candidates.length,
    1,
    "expected exactly one platform service marketplace migration",
  );
  assert.match(candidates[0], /^0010_.+\.sql$/);
  return candidates[0];
}

async function findServiceOutcomeMigrationNames(migrationNames) {
  migrationNames ??= await sqlMigrationNames(new URL("drizzle/", projectRoot));
  const matches = { base: [], retest: [], cycles: [], attemptLinks: [] };
  for (const name of migrationNames) {
    const source = await readFile(new URL(`drizzle/${name}`, projectRoot), "utf8");
    if (
      source.includes("CREATE TABLE `platform_service_outcomes`") &&
      source.includes("CREATE TABLE `platform_service_feedback`")
    ) {
      matches.base.push(name);
    }
    if (
      source.includes("ALTER TABLE `platform_service_outcomes` ADD `retest_attempt_id`")
    ) {
      matches.retest.push(name);
    }
    if (
      source.includes("platform_service_outcomes_order_cycle_uq") &&
      source.includes("ALTER TABLE `platform_service_orders` ADD `current_cycle`") &&
      source.includes("ALTER TABLE `platform_service_orders` ADD `version`")
    ) {
      matches.cycles.push(name);
    }
    if (source.includes("CREATE TABLE `platform_service_attempt_links`")) {
      matches.attemptLinks.push(name);
    }
  }
  for (const [kind, candidates] of Object.entries(matches)) {
    assert.equal(
      candidates.length,
      1,
      `expected exactly one platform service outcome ${kind} migration`,
    );
  }
  return {
    base: matches.base[0],
    retest: matches.retest[0],
    cycles: matches.cycles[0],
    attemptLinks: matches.attemptLinks[0],
  };
}

function assertForeignKey(database, table, from, targetTable, targetColumn, onDelete) {
  const key = database
    .prepare(`PRAGMA foreign_key_list(${table})`)
    .all()
    .find(
      (candidate) =>
        candidate.from === from &&
        candidate.table === targetTable &&
        candidate.to === targetColumn,
    );
  assert.ok(key, `${table}.${from} must reference ${targetTable}.${targetColumn}`);
  assert.equal(key.on_delete, onDelete);
}

function assertIntegerColumn(database, table, name, options = {}) {
  const column = database
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .find((candidate) => candidate.name === name);
  assert.ok(column, `${table}.${name} is missing`);
  assert.equal(column.type, "INTEGER");
  if (options.notNull) assert.equal(column.notnull, 1, `${table}.${name} must be NOT NULL`);
  if (options.defaultValue !== undefined) {
    assert.equal(Number(column.dflt_value), options.defaultValue);
  }
}

function assertRequiredTextColumn(database, table, name) {
  const column = database
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .find((candidate) => candidate.name === name);
  assert.ok(column, `${table}.${name} is missing`);
  assert.equal(column.type, "TEXT");
  assert.equal(column.notnull, 1, `${table}.${name} must be NOT NULL`);
}

function assertUniqueIndex(database, table, indexName, expectedColumns) {
  const index = database
    .prepare(`PRAGMA index_list(${table})`)
    .all()
    .find((candidate) => candidate.name === indexName);
  assert.ok(index, `${table} is missing ${indexName}`);
  assert.equal(index.unique, 1, `${indexName} must be unique`);
  const columns = database
    .prepare(`PRAGMA index_info(${indexName})`)
    .all()
    .sort((left, right) => left.seqno - right.seqno)
    .map((column) => column.name);
  assert.deepEqual(columns, expectedColumns);
}

async function sqlMigrationNames(directory) {
  return (await readdir(directory))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort((left, right) => left.localeCompare(right));
}

async function filesNamed(directory, targetName) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const url = new URL(`${entry.name}${entry.isDirectory() ? "/" : ""}`, directory);
    if (entry.isDirectory()) files.push(...(await filesNamed(url, targetName)));
    if (entry.isFile() && entry.name === targetName) files.push(url);
  }
  return files.sort((left, right) => left.pathname.localeCompare(right.pathname));
}

async function relativeFilePaths(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      paths.push(...(await relativeFilePaths(new URL(`${entry.name}/`, directory), relative)));
    } else if (entry.isFile()) {
      paths.push(relative);
    }
  }
  return paths;
}

async function assertLocalSecretValuesAreAbsentFromBuild(serverBundle) {
  let localEnvironment;
  try {
    localEnvironment = await readFile(new URL(".env.local", projectRoot), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  for (const line of localEnvironment.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (!/(?:KEY|SECRET|TOKEN|PASSWORD)/i.test(key) || value.length < 12) continue;
    assert.equal(
      serverBundle.includes(value),
      false,
      `the value of ${key} must not be embedded in the production bundle`,
    );
  }
}

function assertPowerShell51Encoding(bytes, label) {
  const hasUtf8Bom =
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf;
  const isAscii = bytes.every((byte) => byte < 0x80);
  assert.ok(
    hasUtf8Bom || isAscii,
    `${label} must be ASCII or UTF-8 with BOM so Windows PowerShell 5.1 parses it correctly`,
  );
}

function decodePowerShell(bytes) {
  const offset =
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
      ? 3
      : 0;
  return bytes.subarray(offset).toString("utf8");
}

function escapePowerShellLiteral(value) {
  return value.replaceAll("'", "''");
}

function runProcess(command, args, cwd, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error(`${command} timed out after 30 seconds`));
    }, 30_000);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    child.on("exit", (exitCode, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve({ exitCode, signal, stdout, stderr });
    });
  });
}

function windowsPowerShell51Environment() {
  const windowsRoot = process.env.SystemRoot ?? "C:\\Windows";
  const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
  return {
    ...process.env,
    PSModulePath: [
      join(programFiles, "WindowsPowerShell", "Modules"),
      join(windowsRoot, "system32", "WindowsPowerShell", "v1.0", "Modules"),
    ].join(";"),
  };
}

async function readJson(url) {
  return JSON.parse(await readFile(url, "utf8"));
}
