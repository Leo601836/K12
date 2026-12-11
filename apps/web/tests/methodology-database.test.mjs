import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(webRoot, "../..");
const migrationPath = path.join(webRoot, "drizzle", "0034_methodology_database.sql");
const reviewEventsMigrationPath = path.join(webRoot, "drizzle", "0035_methodology_review_events.sql");
const priorityTargetingMigrationPath = path.join(
  webRoot,
  "drizzle",
  "0036_methodology_user_priority_targeting.sql",
);
const detailedLabelsMigrationPath = path.join(
  webRoot,
  "drizzle",
  "0037_methodology_detailed_labels.sql",
);
const teacherVideoInventoryMigrationPath = path.join(
  webRoot,
  "drizzle",
  "0038_methodology_teacher_video_inventory.sql",
);
const schemaPath = path.join(webRoot, "db", "schema.ts");
const matrixScript = path.join(workspaceRoot, "scripts", "methodology-build-matrix.mjs");
const importerScript = path.join(workspaceRoot, "scripts", "methodology-import.mjs");
const priorityImporterScript = path.join(workspaceRoot, "scripts", "methodology-priority-import.mjs");
const statsScript = path.join(workspaceRoot, "scripts", "methodology-stats.mjs");
const methodologyLibrary = path.join(webRoot, "lib", "methodology.ts");
const methodologyManifests = path.join(workspaceRoot, "data", "methodology", "manifests");
const methodologyMatrix = path.join(workspaceRoot, "data", "methodology", "matrix");

const alwaysImmutableTables = [
  "methodology_content_observations",
  "methodology_metric_snapshots",
  "methodology_quality_assessments",
  "methodology_query_executions",
];

const reviewEventTables = [
  "methodology_content_check_events",
  "methodology_topic_link_review_events",
  "methodology_method_link_review_events",
];

const priorityEventTables = [
  "methodology_teacher_priority_events",
  "methodology_teacher_identity_events",
  "methodology_content_targeting_events",
];

const teacherVideoEventTables = [
  "methodology_teacher_video_scope_events",
  "methodology_teacher_video_collection_runs",
  "methodology_teacher_video_inventory_events",
  "methodology_topic_recency_priority_events",
];

test("0034 creates exactly 13 methodology tables and guards immutable evidence", () => {
  assertFile(migrationPath);
  const migration = fs.readFileSync(migrationPath, "utf8");
  const database = migrateDatabase({ through: "0034_methodology_database.sql" });
  const tables = methodologyTables(database);

  assert.equal(tables.length, 13, `expected 13 methodology_* tables, found ${tables.length}: ${tables.join(", ")}`);
  for (const table of alwaysImmutableTables) assert.ok(tables.includes(table), `missing ${table}`);

  const optionalEvidenceOrLinkTables = tables.filter(
    (table) => /(?:evidence|(?:^|_)links?$)/i.test(table),
  );
  for (const table of [...alwaysImmutableTables, ...optionalEvidenceOrLinkTables]) {
    assertNoMutationTriggers(database, table);
  }

  assert.doesNotMatch(migration, /DROP\s+TABLE\s+methodology_/i);
  database.close();
});

test("schema.ts exports one Drizzle constant for every methodology table", () => {
  assertFile(schemaPath);
  const schema = fs.readFileSync(schemaPath, "utf8");
  const migrationDatabase = migrateDatabase();
  const migrationTables = methodologyTables(migrationDatabase);
  migrationDatabase.close();

  const exportedTables = new Map();
  const expression = /export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*sqliteTable\(\s*["'`](methodology_[A-Za-z0-9_]+)["'`]/gs;
  for (const match of schema.matchAll(expression)) exportedTables.set(match[2], match[1]);

  assert.equal(exportedTables.size, 30, `expected 30 exported methodology tables, found ${exportedTables.size}`);
  assert.deepEqual([...exportedTables.keys()].sort(), migrationTables);
  for (const [table, constant] of exportedTables) {
    assert.match(constant, /^methodology[A-Z]/, `${table} should use an exported methodology* constant`);
  }
});

test("0035 adds immutable daily checks and append-only tag review progression", () => {
  assertFile(reviewEventsMigrationPath);
  const migration = fs.readFileSync(reviewEventsMigrationPath, "utf8");
  const database = migrateDatabase({ through: "0035_methodology_review_events.sql" });
  const tables = methodologyTables(database);

  assert.equal(tables.length, 16, `expected 16 methodology_* tables after 0035, found ${tables.length}`);
  for (const table of reviewEventTables) {
    assert.ok(tables.includes(table), `0035 is missing ${table}`);
    assertNoMutationTriggers(database, table);
  }
  assert.doesNotMatch(migration, /DROP\s+TABLE\s+methodology_/i);

  seedReviewEventFixture(database);
  const checkEvents = database.prepare(`
    SELECT availability_status, checked_at
    FROM methodology_content_check_events
    ORDER BY checked_at
  `).all();
  assert.deepEqual(checkEvents.map((event) => event.availability_status), ["available", "available"]);
  assert.ok(checkEvents[1].checked_at > checkEvents[0].checked_at, "a later daily still-online check must append a second event");

  const topicDecisions = database.prepare(`
    SELECT decision FROM methodology_topic_link_review_events ORDER BY decided_at
  `).all().map((event) => event.decision);
  const methodDecisions = database.prepare(`
    SELECT decision FROM methodology_method_link_review_events ORDER BY decided_at
  `).all().map((event) => event.decision);
  assert.deepEqual(topicDecisions, ["candidate", "approved"]);
  assert.deepEqual(methodDecisions, ["candidate", "approved"]);

  assert.throws(() => database.exec(`
    INSERT INTO methodology_topic_link_review_events
      (id,observation_id,topic_id,relation_type,decision,reviewer_type,rationale_json,decided_at)
    VALUES
      ('topic-review-invalid','review-observation','review-topic','teaches','promoted','teacher','{}',1784851200)
  `), "topic decisions outside candidate/approved/rejected must be rejected");
  assert.throws(() => database.exec(`
    INSERT INTO methodology_content_check_events
      (id,content_id,ingestion_run_id,checked_at,availability_status,source_surface,evidence_json)
    VALUES
      ('check-invalid','review-content','review-run',1784851200,'online','public_page','{}')
  `), "availability values outside the controlled vocabulary must be rejected");

  assertImmutableRows(database, reviewEventTables);
  database.close();
});

test("0036 preserves user priorities, identity decisions, and Gaokao stage tags as immutable events", () => {
  assertFile(priorityTargetingMigrationPath);
  const migration = fs.readFileSync(priorityTargetingMigrationPath, "utf8");
  const database = migrateDatabase({ through: "0036_methodology_user_priority_targeting.sql" });
  const tables = methodologyTables(database);

  assert.equal(tables.length, 19, `expected 19 methodology_* tables after 0036, found ${tables.length}`);
  for (const table of priorityEventTables) {
    assert.ok(tables.includes(table), `0036 is missing ${table}`);
    assertNoMutationTriggers(database, table);
  }
  assert.doesNotMatch(migration, /DROP\s+TABLE\s+methodology_/i);

  seedReviewEventFixture(database);
  database.exec(`
    INSERT INTO methodology_teacher_priority_events
      (id,subject,supplied_name,track,priority_level,priority_source,instruction_scope_json,instructed_at)
    VALUES
      ('priority-math-teacher','math','指定教师','gaokao','highest','user_direct_test','{"quality_floor":"medium","approval_bypass":false}',1784814600);

    INSERT INTO methodology_teacher_identity_events
      (id,teacher_priority_event_id,source_registry_id,platform,external_creator_id,resolved_display_name,profile_url,decision,confidence_bps,evidence_json,checked_at)
    VALUES
      ('identity-math-teacher','priority-math-teacher','methodology-source-bilibili','bilibili','123456','指定教师账号','https://space.bilibili.com/123456','resolved',9200,'{"signals":["public_uid","subject_match"]}',1784814600);

    INSERT INTO methodology_content_targeting_events
      (id,content_id,teacher_priority_event_id,track,grade_stages_json,revision_rounds_json,content_roles_json,label_evidence_json,priority_level,priority_source,decision,tagger_type,tagged_at)
    VALUES
      ('target-review-content','review-content','priority-math-teacher','gaokao','["g3"]','["first_round"]','["method_strategy","problem_solving"]','["公开标题明确写明高三一轮复习"]','highest','user_direct_test','candidate','model',1784814600);
  `);

  const priority = database.prepare(`
    SELECT subject, supplied_name, priority_level
    FROM methodology_teacher_priority_events
  `).get();
  assert.deepEqual({ ...priority }, {
    subject: "math",
    supplied_name: "指定教师",
    priority_level: "highest",
  });
  const targeting = database.prepare(`
    SELECT track, grade_stages_json, revision_rounds_json, content_roles_json, decision
    FROM methodology_content_targeting_events
  `).get();
  assert.equal(targeting.track, "gaokao");
  assert.deepEqual(JSON.parse(targeting.grade_stages_json), ["g3"]);
  assert.deepEqual(JSON.parse(targeting.revision_rounds_json), ["first_round"]);
  assert.deepEqual(JSON.parse(targeting.content_roles_json), ["method_strategy", "problem_solving"]);
  assert.equal(targeting.decision, "candidate");

  assert.throws(() => database.exec(`
    INSERT INTO methodology_content_targeting_events
      (id,content_id,teacher_priority_event_id,track,grade_stages_json,revision_rounds_json,content_roles_json,label_evidence_json,priority_level,priority_source,decision,tagger_type,tagged_at)
    VALUES
      ('target-invalid-json','review-content','priority-math-teacher','gaokao','"g3"','["first_round"]','["method_strategy"]','[]','highest','user_direct_test','candidate','model',1784814601)
  `), "grade stages must be a non-empty JSON array");
  assert.throws(() => database.exec(`
    INSERT INTO methodology_teacher_identity_events
      (id,teacher_priority_event_id,platform,decision,confidence_bps,evidence_json,checked_at)
    VALUES
      ('identity-invalid','priority-math-teacher','short_video','resolved',10001,'{}',1784814601)
  `), "identity platform and confidence vocabularies must be enforced");

  assertImmutableRows(database, priorityEventTables);
  database.close();
});

test("0037 adds a queryable detailed-label array without weakening immutable targeting events", () => {
  assertFile(detailedLabelsMigrationPath);
  const migration = fs.readFileSync(detailedLabelsMigrationPath, "utf8");
  assert.doesNotMatch(migration, /DROP\s+TABLE\s+methodology_/i);
  const database = migrateDatabase({
    through: "0037_methodology_detailed_labels.sql",
  });
  const columns = database.prepare(
    "PRAGMA table_info('methodology_content_targeting_events')",
  ).all().map((column) => column.name);
  assert.ok(columns.includes("detailed_labels_json"));
  assertNoMutationTriggers(database, "methodology_content_targeting_events");

  seedReviewEventFixture(database);
  database.exec(`
    INSERT INTO methodology_teacher_priority_events
      (id,subject,supplied_name,track,priority_level,priority_source,instruction_scope_json,instructed_at)
    VALUES
      ('priority-detail-test','chinese','指定语文教师','gaokao','highest','user_direct_test','{}',1784814600);
    INSERT INTO methodology_content_targeting_events
      (id,content_id,teacher_priority_event_id,track,grade_stages_json,revision_rounds_json,content_roles_json,detailed_labels_json,label_evidence_json,priority_level,priority_source,decision,tagger_type,tagged_at)
    VALUES
      ('target-detail-test','review-content','priority-detail-test','gaokao','["g3"]','["sprint"]','["writing_framework"]','["writing_structure","time_management"]','["公开标题支持"]','highest','user_direct_test','candidate','model',1784814600);
  `);
  const detailJson = database.prepare(
    "SELECT detailed_labels_json FROM methodology_content_targeting_events",
  ).get().detailed_labels_json;
  assert.deepEqual(JSON.parse(detailJson), ["writing_structure", "time_management"]);
  assert.throws(() => database.exec(`
    INSERT INTO methodology_content_targeting_events
      (id,content_id,teacher_priority_event_id,track,grade_stages_json,revision_rounds_json,content_roles_json,detailed_labels_json,label_evidence_json,priority_level,priority_source,decision,tagger_type,tagged_at)
    VALUES
      ('target-detail-invalid','review-content','priority-detail-test','gaokao','["g3"]','["sprint"]','["writing_framework"]','"writing_structure"','[]','highest','user_direct_test','candidate','model',1784814601)
  `), "detailed labels must be a JSON array");
  database.close();
});

test("0038 stores no-grade ten-year teacher inventories and topic recency as immutable events", () => {
  assertFile(teacherVideoInventoryMigrationPath);
  const migration = fs.readFileSync(teacherVideoInventoryMigrationPath, "utf8");
  assert.doesNotMatch(migration, /DROP\s+TABLE\s+methodology_/i);
  const database = migrateDatabase({
    through: "0038_methodology_teacher_video_inventory.sql",
  });
  const tables = methodologyTables(database);
  assert.equal(tables.length, 23);
  for (const table of teacherVideoEventTables) {
    assert.ok(tables.includes(table), `0038 is missing ${table}`);
    assertNoMutationTriggers(database, table);
  }

  database.exec(`
    INSERT INTO methodology_teacher_video_scope_events
      (id,teacher_priority_event_ids_json,supplied_names_json,subjects_json,platform,
       external_creator_id,resolved_display_name,window_start,window_end,instruction_source,instructed_at)
    VALUES
      ('teacher-video-scope-test','["priority-test"]','["指定教师"]','["math"]',
       'bilibili','123456','指定教师账号',
       unixepoch('2016-07-24T00:00:00+08:00'),
       unixepoch('2026-07-24T23:59:59.999+08:00'),
       'user_direct_test',unixepoch('2026-07-24T10:00:00+08:00'));

    INSERT INTO methodology_teacher_video_collection_runs
      (id,scope_event_id,collector_version,started_at,completed_at,
       reported_public_upload_total,pages_examined,uploads_examined,window_inventory_rows,
       classification_counts_json,ten_year_boundary_reached,pagination_complete,coverage_status)
    VALUES
      ('teacher-video-run-test','teacher-video-scope-test','collector-v1',
       unixepoch('2026-07-24T10:01:00+08:00'),unixepoch('2026-07-24T10:02:00+08:00'),
       1,1,1,1,'{"high_school_teaching":1}',1,1,'public_window_complete');

    INSERT INTO methodology_teacher_video_inventory_events
      (id,scope_event_id,collection_run_id,teacher_priority_event_ids_json,
       supplied_names_json,subjects_json,platform,external_creator_id,resolved_display_name,
       native_content_id,canonical_url,title,published_at,published_year,public_metrics_json,
       classification,classification_evidence_json,grade_stages_json,revision_rounds_json,
       topic_mappings_json,source_page,source_item_id,observed_at)
    VALUES
      ('teacher-video-item-test','teacher-video-scope-test','teacher-video-run-test',
       '["priority-test"]','["指定教师"]','["math"]','bilibili','123456','指定教师账号',
       'BV1test','https://www.bilibili.com/video/BV1test','导数专题',
       unixepoch('2026-07-23T08:00:00+08:00'),2026,'{"view_count":100}',
       'high_school_teaching','["公开标题命中导数"]','["g3"]','["first_round"]',
       '[{"topic_key":"math|导数"}]',1,1,unixepoch('2026-07-24T10:01:00+08:00'));

    INSERT INTO methodology_topic_recency_priority_events
      (id,inventory_event_id,topic_key,published_at,published_year,recency_rank,
       recency_score_bps,newest_year_for_topic,computed_at)
    VALUES
      ('teacher-video-recency-test','teacher-video-item-test','math|导数',
       unixepoch('2026-07-23T08:00:00+08:00'),2026,1,10000,2026,
       unixepoch('2026-07-24T10:02:00+08:00'));
  `);

  const item = database.prepare(`
    SELECT acquisition_priority, grading_mode, recommendation_status
    FROM methodology_teacher_video_inventory_events
  `).get();
  assert.deepEqual({ ...item }, {
    acquisition_priority: "highest",
    grading_mode: "none",
    recommendation_status: "pending_review",
  });
  assert.throws(() => database.exec(`
    INSERT INTO methodology_topic_recency_priority_events
      (id,inventory_event_id,topic_key,published_at,published_year,recency_rank,
       recency_score_bps,newest_year_for_topic,computed_at)
    VALUES
      ('teacher-video-recency-invalid','teacher-video-item-test','math|导数',
       unixepoch('2026-07-23T08:00:00+08:00'),2026,0,10000,2026,
       unixepoch('2026-07-24T10:03:00+08:00'))
  `), "recency rank zero must be rejected");
  assertImmutableRows(database, teacherVideoEventTables);
  database.close();
});

test("matrix builder emits the fixed three-year, 10-subject, 302-by-3 query matrix", (t) => {
  assertFile(matrixScript);
  const temporaryRoot = makeTemporaryRoot(t, "methodology-matrix-");
  const outputDirectory = path.join(temporaryRoot, "generated");
  const generated = runNode(matrixScript, ["--as-of", "2026-07-22", "--output-dir", outputDirectory], {
    METHODOLOGY_OUTPUT_DIR: outputDirectory,
  });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  assert.ok(fs.existsSync(outputDirectory), "matrix builder did not create its isolated output directory");

  const records = readStructuredRecords(outputDirectory);
  assert.ok(records.length > 0, "matrix builder emitted no JSON/JSONL records");
  const points = records.filter((record) => pointLevel(record));
  const majors = points.filter((record) => pointLevel(record) === "major");
  const leaves = points.filter((record) => pointLevel(record) === "leaf");
  const queryCells = records.filter(isQueryCell);

  assert.equal(majors.length, 302);
  assert.equal(leaves.length, 906);
  assert.equal(queryCells.length, 8_154);

  const subjects = new Set(majors.map(subjectOf).filter(Boolean));
  assert.equal(subjects.size, 10, `expected 10 subjects, found: ${[...subjects].join(", ")}`);
  assert.ok(majors.every((record) => subjectOf(record)), "every major point must name its subject");

  const majorIds = new Set(majors.map(recordId));
  assert.equal(majorIds.size, 302, "major point IDs must be unique");
  const leavesByParent = new Map([...majorIds].map((id) => [id, []]));
  for (const leaf of leaves) {
    const parent = parentId(leaf);
    assert.ok(majorIds.has(parent), `leaf ${recordId(leaf)} references unknown major ${parent}`);
    leavesByParent.get(parent).push(leaf);
  }
  for (const [major, children] of leavesByParent) {
    assert.equal(children.length, 3, `major ${major} must contain exactly three small points`);
  }

  const sources = new Set(queryCells.map(sourceOf));
  const intents = new Set(queryCells.map(intentOf));
  assert.equal(sources.size, 3);
  assert.equal(intents.size, 3);
  assert.ok([...sources].some((value) => /bili/i.test(value)), "query sources must include Bilibili");
  assert.ok([...sources].some((value) => /douyin/i.test(value)), "query sources must include Douyin");
  assert.ok([...sources].some((value) => /web|post|article/i.test(value)), "query sources must include public web posts");

  const leafIds = new Set(leaves.map(recordId));
  const cellKeys = new Set();
  for (const cell of queryCells) {
    const leaf = queryPointId(cell);
    assert.ok(leafIds.has(leaf), `query cell references unknown leaf ${leaf}`);
    assert.equal(windowStart(cell), "2023-07-22");
    assert.equal(windowEnd(cell), "2026-07-22");
    cellKeys.add(`${leaf}\u001f${sourceOf(cell)}\u001f${intentOf(cell)}`);
  }
  assert.equal(cellKeys.size, 8_154, "every leaf/source/intent query cell must be unique");
  for (const leaf of leafIds) {
    assert.equal(
      [...cellKeys].filter((key) => key.startsWith(`${leaf}\u001f`)).length,
      9,
      `leaf ${leaf} must have 3 sources x 3 intents`,
    );
  }
});

test("methodology importer is non-destructive, preserves NULL metrics, and replays idempotently", (t) => {
  assertFile(importerScript);
  assert.ok(fs.statSync(methodologyManifests).isDirectory(), "missing data/methodology/manifests");
  const manifestFiles = listFiles(methodologyManifests).filter((file) => /\.jsonl?$/.test(file));
  assert.ok(manifestFiles.length > 0, "methodology manifests are empty");

  const temporaryRoot = makeTemporaryRoot(t, "methodology-import-");
  const sqlPath = path.join(temporaryRoot, "methodology-import.sql");
  const generated = runNode(importerScript, [
    "--manifest-dir", methodologyManifests,
    "--output", sqlPath,
  ], {
    METHODOLOGY_MANIFEST_DIR: methodologyManifests,
    METHODOLOGY_IMPORT_SQL_PATH: sqlPath,
  });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  assertFile(sqlPath);

  const sql = fs.readFileSync(sqlPath, "utf8");
  assert.ok(sql.trim(), "methodology importer generated empty SQL");
  assert.doesNotMatch(sql, /^\s*DELETE\s+FROM\b/im);
  assert.doesNotMatch(sql, /^\s*(?:DROP|TRUNCATE)\b/im);
  assert.doesNotMatch(sql, /\bREPLACE\s+INTO\b/i);

  const database = migrateDatabase();
  database.exec(sql);
  const tables = methodologyTables(database);
  const firstCounts = tableCounts(database, tables);
  assert.ok(Object.values(firstCounts).some((count) => count > 0), "import inserted no methodology data");
  for (const table of alwaysImmutableTables) {
    assert.ok(firstCounts[table] > 0, `first-batch import left ${table} empty`);
  }

  const dump = dumpTables(database, tables);
  const contentItems = database.prepare("SELECT platform, canonical_url FROM methodology_content_items").all();
  const contentUrls = contentItems.map((item) => item.canonical_url);
  assert.ok(contentUrls.some((url) => /(?:www\.)?bilibili\.com\/video\//i.test(url)), "missing first-batch Bilibili link");
  assert.ok(contentUrls.some((url) => /(?:jingxuan\.)?douyin\.com\//i.test(url)), "missing first-batch Douyin link");
  assert.ok(
    contentUrls.some((url) => /^https?:\/\//i.test(url) && !/(?:bilibili|douyin)\.com/i.test(url)),
    "missing first-batch public teaching-post link",
  );
  assert.ok(extractUrls(dump).length >= contentUrls.length, "methodology dump lost canonical URLs");

  assertNullDouyinMetrics(database);
  assertImmutableRows(database, [...alwaysImmutableTables, ...tables.filter((table) => /(?:evidence|(?:^|_)links?$)/i.test(table))]);

  database.exec(sql);
  const replayCounts = tableCounts(database, tables);
  assert.deepEqual(replayCounts, firstCounts, "replaying identical manifests must be idempotent");
  assertNullDouyinMetrics(database);
  database.close();
});

test("priority importer validates resolved identities and replays immutable targeting events idempotently", (t) => {
  assertFile(priorityImporterScript);
  const temporaryRoot = makeTemporaryRoot(t, "methodology-priority-");
  const priorityDirectory = path.join(temporaryRoot, "priority");
  fs.mkdirSync(priorityDirectory, { recursive: true });
  const timestamp = "2026-07-23T13:50:00Z";
  const teacher = {
    id: "methodology-priority-user-test-math-teacher",
    subject: "math",
    supplied_name: "指定教师",
    track: "gaokao",
    priority_level: "highest",
    priority_source: "user_direct_test",
    instruction_scope: {
      policy_version: "user-priority-teacher-policy-v1",
      quality_floor: "medium",
      approval_bypass: false,
    },
    instructed_at: timestamp,
  };
  const identity = {
    id: "methodology-identity-user-test-math-teacher",
    teacher_priority_event_id: teacher.id,
    source_registry_id: "methodology-source-bilibili",
    creator_id: null,
    platform: "bilibili",
    external_creator_id: "123456",
    resolved_display_name: "指定教师账号",
    profile_url: "https://space.bilibili.com/123456",
    decision: "resolved",
    confidence_bps: 9200,
    evidence: {
      signals: ["public_uid", "subject_match"],
      selection_policy: "highest_public_follower_count_among_subject_compatible_candidates",
      candidate_comparisons: [
        {
          external_creator_id: "123456",
          display_name: "指定教师账号",
          profile_url: "https://space.bilibili.com/123456",
          follower_count: 1000,
          follower_count_status: "observed",
          observed_at: timestamp,
          source_surface: "bili_cli_user_search",
          subject_stage_compatible: true,
          selection_outcome: "selected",
          reason: "姓名、学科和高中教学内容一致，且为相容候选中粉丝数最高账号。",
        },
        {
          external_creator_id: "654321",
          display_name: "指定教师初中账号",
          profile_url: "https://space.bilibili.com/654321",
          follower_count: 2000,
          follower_count_status: "observed",
          observed_at: timestamp,
          source_surface: "bili_cli_user_search",
          subject_stage_compatible: false,
          selection_outcome: "excluded",
          reason: "公开简介和投稿均为初中学段，与本项目高中范围冲突。",
        },
      ],
    },
    checked_at: timestamp,
  };
  const tag = {
    id: "methodology-target-user-test-review-content",
    content_id: "review-content",
    teacher_priority_event_id: teacher.id,
    track: "gaokao",
    grade_stages: ["g3"],
    revision_rounds: ["first_round"],
    content_roles: ["method_strategy", "problem_solving"],
    detailed_labels: ["worked_examples", "error_analysis"],
    label_evidence: ["公开标题明确写明高三一轮复习"],
    priority_level: "highest",
    priority_source: "user_direct_test",
    decision: "candidate",
    tagger_type: "model",
    tagged_at: timestamp,
  };
  fs.writeFileSync(path.join(priorityDirectory, "teachers.jsonl"), `${JSON.stringify(teacher)}\n`, "utf8");
  fs.writeFileSync(path.join(priorityDirectory, "identities.jsonl"), `${JSON.stringify(identity)}\n`, "utf8");
  fs.writeFileSync(path.join(priorityDirectory, "content-tags.jsonl"), `${JSON.stringify(tag)}\n`, "utf8");

  const sqlPath = path.join(temporaryRoot, "priority-import.sql");
  const generated = runNode(priorityImporterScript, [
    "--priority-dir", priorityDirectory,
    "--output", sqlPath,
    "--as-of", timestamp,
  ]);
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert.doesNotMatch(sql, /^\s*DELETE\s+FROM\b/im);
  assert.doesNotMatch(sql, /^\s*(?:DROP|TRUNCATE)\b/im);

  const database = migrateDatabase();
  seedReviewEventFixture(database);
  database.exec(sql);
  const firstCounts = tableCounts(database, priorityEventTables);
  assert.deepEqual(firstCounts, {
    methodology_teacher_priority_events: 1,
    methodology_teacher_identity_events: 1,
    methodology_content_targeting_events: 1,
  });
  database.exec(sql);
  assert.deepEqual(tableCounts(database, priorityEventTables), firstCounts);

  const correctedTag = {
    ...tag,
    id: "methodology-target-user-test-review-content-correction",
    content_roles: ["method_strategy"],
    detailed_labels: ["modeling"],
    label_evidence: ["后续复核把溯源状态移出教学标签，只保留建模方法"],
    tagged_at: "2026-07-23T13:50:01Z",
  };
  fs.writeFileSync(
    path.join(priorityDirectory, "content-tags.jsonl"),
    `${JSON.stringify(tag)}\n${JSON.stringify(correctedTag)}\n`,
    "utf8",
  );
  const correctedSqlPath = path.join(temporaryRoot, "priority-import-corrected.sql");
  const correctedRun = runNode(priorityImporterScript, [
    "--priority-dir", priorityDirectory,
    "--output", correctedSqlPath,
    "--as-of", correctedTag.tagged_at,
  ]);
  assert.equal(correctedRun.status, 0, correctedRun.stderr || correctedRun.stdout);
  const correctedSummary = JSON.parse(correctedRun.stdout);
  assert.equal(correctedSummary.content_targeting_events, 2);
  assert.equal(correctedSummary.current_content_targeting_mappings, 1);
  assert.deepEqual(correctedSummary.by_detailed_label, { modeling: 1 });
  database.exec(fs.readFileSync(correctedSqlPath, "utf8"));
  assert.equal(
    tableCounts(database, priorityEventTables).methodology_content_targeting_events,
    2,
    "a corrected targeting event must append history instead of replacing the earlier event",
  );
  assertImmutableRows(database, priorityEventTables);
  database.close();

  const invalidFollowerWinner = {
    ...identity,
    evidence: {
      ...identity.evidence,
      candidate_comparisons: identity.evidence.candidate_comparisons.map((candidate) =>
        candidate.external_creator_id === "654321"
          ? { ...candidate, subject_stage_compatible: true, reason: "测试：设为相容候选。" }
          : candidate),
    },
  };
  fs.writeFileSync(
    path.join(priorityDirectory, "identities.jsonl"),
    `${JSON.stringify(invalidFollowerWinner)}\n`,
    "utf8",
  );
  const invalidFollowerRun = runNode(priorityImporterScript, [
    "--priority-dir", priorityDirectory,
    "--output", path.join(temporaryRoot, "invalid-follower-winner.sql"),
    "--as-of", timestamp,
  ]);
  assert.notEqual(
    invalidFollowerRun.status,
    0,
    "follower identity evidence must select the largest subject/stage-compatible account",
  );

  fs.writeFileSync(
    path.join(priorityDirectory, "identities.jsonl"),
    `${JSON.stringify({ ...identity, decision: "ambiguous", confidence_bps: 5000 })}\n`,
    "utf8",
  );
  const unresolvedRun = runNode(priorityImporterScript, [
    "--priority-dir", priorityDirectory,
    "--output", path.join(temporaryRoot, "invalid.sql"),
    "--as-of", timestamp,
  ]);
  assert.notEqual(unresolvedRun.status, 0, "content tags must not bind an unresolved teacher identity");
});

test("screening is strictly validated, retained as candidate evidence, and never auto-approves", (t) => {
  assertFile(statsScript);
  const temporaryRoot = makeTemporaryRoot(t, "methodology-screening-");
  const manifestDirectory = path.join(temporaryRoot, "manifests");
  fs.mkdirSync(manifestDirectory, { recursive: true });
  const sourceRecords = listFiles(methodologyManifests)
    .filter((file) => file.endsWith(".jsonl"))
    .flatMap((file) => fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse));
  const baseRecord = sourceRecords.find((record) => record.platform === "bilibili"
    && (record.metrics?.view_count ?? 0) >= 100_000
    && (record.metrics?.favorite_count ?? 0) >= 1_500);
  assert.ok(baseRecord, "screening test needs one Bilibili record that meets the strict high gate");
  const screening = {
    version: "methodology-screening-v1",
    candidate_band: "high",
    source_authority: "platform_creator",
    metric_gate: "passed",
    method_specificity: "explicit_steps",
    quality_evidence: [
      "bili video 与公开 view API 双重核验",
      "标题与公开短摘要给出了清晰且可复核的分步方法。",
    ],
    exclusion_checks: {
      marketing: false,
      reupload: false,
      title_only: false,
      raw_comments_used: false,
    },
    screened_at: "2026-07-22T04:30:00Z",
  };
  const screenedRecord = { ...baseRecord, screening };
  const manifestPath = path.join(manifestDirectory, "screened.jsonl");
  fs.writeFileSync(manifestPath, `${JSON.stringify(screenedRecord)}\n`, "utf8");

  const sqlPath = path.join(temporaryRoot, "screened.sql");
  const generated = runNode(importerScript, [
    "--manifest-dir", manifestDirectory,
    "--matrix-dir", methodologyMatrix,
    "--output", sqlPath,
    "--as-of", "2026-07-22",
    "--invocation-id", "screening-contract-test",
  ]);
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);

  const database = migrateDatabase();
  database.exec(fs.readFileSync(sqlPath, "utf8"));
  const observation = database.prepare(
    "SELECT snapshot_json FROM methodology_content_observations WHERE content_id=?",
  ).get(screenedRecord.id);
  const assessment = database.prepare(
    "SELECT review_status, rating_tier, rationale_json FROM methodology_quality_assessments WHERE content_id=?",
  ).get(screenedRecord.id);
  const content = database.prepare(
    "SELECT recommendation_status FROM methodology_content_items WHERE id=?",
  ).get(screenedRecord.id);
  assert.deepEqual(JSON.parse(observation.snapshot_json).screening, screening);
  const rationale = JSON.parse(assessment.rationale_json);
  assert.deepEqual(rationale.screening, screening);
  assert.equal(rationale.screening_is_candidate_only, true);
  assert.equal(rationale.automatic_approval_blocked, true);
  assert.equal(assessment.review_status, "pending_review");
  assert.equal(assessment.rating_tier, "pending_review");
  assert.equal(content.recommendation_status, "pending_review");
  database.close();

  const statsPath = path.join(temporaryRoot, "stats.json");
  const statsRun = runNode(statsScript, [
    "--manifest-dir", manifestDirectory,
    "--matrix-dir", methodologyMatrix,
    "--output", statsPath,
  ]);
  assert.equal(statsRun.status, 0, statsRun.stderr || statsRun.stdout);
  const stats = JSON.parse(fs.readFileSync(statsPath, "utf8"));
  assert.equal(stats.screening.screened_total, 1);
  assert.equal(stats.screening.unscreened_total, 0);
  assert.deepEqual(stats.screening.by_candidate_band, { medium: 0, high: 1 });
  assert.equal(stats.screening.by_source_authority.platform_creator, 1);
  assert.equal(stats.screening.by_subject[baseRecord.topic_refs[0].subject], 1);
  assert.equal(stats.screening.by_platform[baseRecord.platform], 1);
  assert.equal(stats.screening.changes_review_status, false);
  assert.equal(stats.review.publishable_recommendations, 0);
  assert.equal(stats.review.pending_review, 1);

  const invalidCases = [
    ["extra screening property", (value) => { value.unexpected = true; }],
    ["candidate band outside vocabulary", (value) => { value.candidate_band = "low"; }],
    ["Bilibili topic-only method", (value) => { value.method_specificity = "topic_specific"; }],
    ["empty quality evidence", (value) => { value.quality_evidence = []; }],
    ["missing dual platform verification", (value) => {
      value.quality_evidence = ["标题给出了方法名称，但没有记录双重公开元数据核验。"];
    }],
    ["positive exclusion flag", (value) => { value.exclusion_checks.marketing = true; }],
    ["screened_at without timezone", (value) => { value.screened_at = "2026-07-22T04:30:00"; }],
  ];
  for (const [caseIndex, [label, mutate]] of invalidCases.entries()) {
    const invalidScreening = JSON.parse(JSON.stringify(screening));
    mutate(invalidScreening);
    fs.writeFileSync(
      manifestPath,
      `${JSON.stringify({ ...baseRecord, screening: invalidScreening })}\n`,
      "utf8",
    );
    const invalidRun = runNode(importerScript, [
      "--manifest-dir", manifestDirectory,
      "--matrix-dir", methodologyMatrix,
      "--output", path.join(temporaryRoot, `invalid-${caseIndex}.sql`),
      "--as-of", "2026-07-22",
      "--invocation-id", `invalid-${label.replaceAll(" ", "-")}`,
    ]);
    assert.notEqual(invalidRun.status, 0, `${label} must be rejected`);
  }

  const belowHighGate = JSON.parse(JSON.stringify({ ...baseRecord, screening }));
  belowHighGate.metrics.view_count = 99_999;
  fs.writeFileSync(manifestPath, `${JSON.stringify(belowHighGate)}\n`, "utf8");
  const belowHighGateRun = runNode(importerScript, [
    "--manifest-dir", manifestDirectory,
    "--matrix-dir", methodologyMatrix,
    "--output", path.join(temporaryRoot, "invalid-high-gate.sql"),
    "--as-of", "2026-07-22",
    "--invocation-id", "invalid-high-gate",
  ]);
  assert.notEqual(belowHighGateRun.status, 0, "strict Bilibili high gate must be enforced");
});

test("unreviewed methodology content remains pending_review", async () => {
  assertFile(methodologyLibrary);
  const source = fs.readFileSync(methodologyLibrary, "utf8");
  assert.match(source, /pending_review/);
  assert.match(source, /export\s+(?:function|const)\s+[A-Za-z_$][\w$]*(?:Review|review)[A-Za-z_$\w]*/);

  let methodology;
  try {
    methodology = await import(`${pathToFileURL(methodologyLibrary).href}?contract=${Date.now()}`);
  } catch (error) {
    assert.fail(`lib/methodology.ts must be directly importable for its review contract: ${error.message}`);
  }
  const resolvers = Object.entries(methodology).filter(
    ([name, value]) => typeof value === "function" && /review|status/i.test(name),
  );
  assert.ok(resolvers.length > 0, "methodology library must export a review-status resolver");

  const attempts = [
    [],
    [{}],
    [{ teacherReviewed: false }],
    [{ teacher_reviewed: false }],
    [{ reviewStatus: null }],
  ];
  let resolved = false;
  for (const [, resolver] of resolvers) {
    for (const argumentsList of attempts) {
      try {
        if (await resolver(...argumentsList) === "pending_review") resolved = true;
      } catch {
        // Try the next conventional unreviewed input shape.
      }
    }
  }
  assert.equal(resolved, true, "an absent/false teaching review must resolve to pending_review");
});

function migrateDatabase({ through } = {}) {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys=ON");
  const migrations = fs.readdirSync(path.join(webRoot, "drizzle"))
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .filter((file) => !through || file <= through)
    .sort();
  for (const migration of migrations) {
    database.exec(fs.readFileSync(path.join(webRoot, "drizzle", migration), "utf8"));
  }
  return database;
}

function seedReviewEventFixture(database) {
  database.exec(`
    INSERT INTO methodology_ingestion_runs
      (id,job_name,window_start,window_end,matrix_version,source_registry_version,manifest_digest,status,started_at,completed_at)
    VALUES
      ('review-run','methodology-review-test',1690000000,1784764800,'test-v1','test-v1','review-digest','completed',1784764800,1784764801);

    INSERT INTO methodology_content_items
      (id,source_registry_id,platform,native_content_id,content_type,canonical_url,title,summary,published_at,date_precision,rights_class,rights_permissions_json,privacy_class,access_status,metadata_review_status,content_review_status,recommendation_status,current_metadata_hash,first_seen_at,last_seen_at)
    VALUES
      ('review-content','methodology-source-web','web','review-content-native','post','https://example.edu/review-content','Review content','Review fixture',1784000000,'second','link_only','["link"]','no_personal_data','public_page','metadata_verified','not_reviewed','pending_review','review-content-hash',1784764800,1784764800);

    INSERT INTO methodology_content_observations
      (id,content_id,ingestion_run_id,metadata_hash,availability_status,rights_class,snapshot_json,observed_at)
    VALUES
      ('review-observation','review-content','review-run','review-observation-hash','available','link_only','{}',1784764800);

    INSERT INTO methodology_topics
      (id,subject,grade,track,title,topic_level,version)
    VALUES
      ('review-topic','math','g3','gaokao','Review topic','leaf','test-v1');

    INSERT INTO methodology_methods
      (id,method_key,category,subject,name,summary,version)
    VALUES
      ('review-method','review-method-key','problem_solving','math','Review method','Review fixture method','test-v1');

    INSERT INTO methodology_content_topic_links
      (observation_id,topic_id,relation_type,confidence_bps,mapping_source,evidence_summary,review_status)
    VALUES
      ('review-observation','review-topic','teaches',7000,'test','Candidate topic tag','candidate');

    INSERT INTO methodology_content_method_links
      (observation_id,method_id,confidence_bps,evidence_summary,review_status)
    VALUES
      ('review-observation','review-method',7000,'Candidate method tag','candidate');

    INSERT INTO methodology_content_check_events
      (id,content_id,ingestion_run_id,checked_at,availability_status,source_surface,evidence_json)
    VALUES
      ('check-review-content-20260722','review-content','review-run',1784764800,'available','public_page','{"http_status":200}'),
      ('check-review-content-20260723','review-content','review-run',1784851200,'available','public_page','{"http_status":200}');

    INSERT INTO methodology_topic_link_review_events
      (id,observation_id,topic_id,relation_type,decision,reviewer_type,rationale_json,decided_at)
    VALUES
      ('topic-review-candidate','review-observation','review-topic','teaches','candidate','model','{"confidence_bps":7000}',1784764800),
      ('topic-review-approved','review-observation','review-topic','teaches','approved','teacher','{"reviewed":true}',1784851200);

    INSERT INTO methodology_method_link_review_events
      (id,observation_id,method_id,decision,reviewer_type,rationale_json,decided_at)
    VALUES
      ('method-review-candidate','review-observation','review-method','candidate','model','{"confidence_bps":7000}',1784764800),
      ('method-review-approved','review-observation','review-method','approved','academic_reviewer','{"reviewed":true}',1784851200);
  `);
}

function methodologyTables(database) {
  return database.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type='table' AND name LIKE 'methodology_%'
    ORDER BY name
  `).all().map((row) => row.name);
}

function assertNoMutationTriggers(database, table) {
  assert.match(table, /^methodology_[a-z0-9_]+$/);
  const triggers = database.prepare(
    "SELECT name, sql FROM sqlite_master WHERE type='trigger' AND tbl_name=? ORDER BY name",
  ).all(table);
  const source = triggers.map((trigger) => `${trigger.name}\n${trigger.sql ?? ""}`).join("\n");
  assert.match(source, new RegExp("BEFORE\\s+UPDATE\\s+ON\\s+[\"'`]?" + table + "[\"'`]?", "i"), `${table} lacks no_update trigger`);
  assert.match(source, new RegExp("BEFORE\\s+DELETE\\s+ON\\s+[\"'`]?" + table + "[\"'`]?", "i"), `${table} lacks no_delete trigger`);
}

function assertImmutableRows(database, tables) {
  for (const table of new Set(tables)) {
    assertNoMutationTriggers(database, table);
    const count = database.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n;
    if (count === 0) continue;
    const primaryKeys = database.prepare(`PRAGMA table_info("${table}")`).all()
      .filter((column) => column.pk > 0)
      .sort((left, right) => left.pk - right.pk);
    assert.ok(primaryKeys.length > 0, `${table} needs a primary key for immutable snapshots`);
    const row = database.prepare(`SELECT * FROM "${table}" LIMIT 1`).get();
    const predicate = primaryKeys.map((column) => `"${column.name}"=?`).join(" AND ");
    const values = primaryKeys.map((column) => row[column.name]);
    assert.throws(() => database.prepare(
      `UPDATE "${table}" SET "${primaryKeys[0].name}"="${primaryKeys[0].name}" WHERE ${predicate}`,
    ).run(...values), `${table} allowed UPDATE`);
    assert.throws(() => database.prepare(`DELETE FROM "${table}" WHERE ${predicate}`).run(...values), `${table} allowed DELETE`);
  }
}

function assertNullDouyinMetrics(database) {
  const observations = database.prepare("SELECT * FROM methodology_content_observations").all();
  const douyinObservations = observations.filter((row) => /douyin/i.test(JSON.stringify(row)));
  assert.ok(douyinObservations.length > 0, "import contains no Douyin content observation");
  const observationIds = new Set(douyinObservations.flatMap((row) =>
    Object.entries(row).filter(([key]) => /(?:^|_)id$/.test(key)).map(([, value]) => value),
  ));
  const metricColumns = database.prepare("PRAGMA table_info('methodology_metric_snapshots')").all()
    .map((column) => column.name)
    .filter((name) => /(?:play|view|like|favorite|collect|comment|reply|share).*count|^(?:play|view|like|favorite|collect|comment|reply|share)s?$/i.test(name));
  assert.ok(metricColumns.length >= 4, "metric snapshots must expose nullable interaction-count columns");

  const snapshots = database.prepare("SELECT * FROM methodology_metric_snapshots").all();
  const related = snapshots.filter((row) =>
    Object.values(row).some((value) => observationIds.has(value)) || /douyin/i.test(JSON.stringify(row)),
  );
  assert.ok(related.length > 0, "Douyin observations need an explicit metric snapshot with NULL values");
  for (const snapshot of related) {
    for (const column of metricColumns) {
      assert.equal(snapshot[column], null, `Douyin missing metric ${column} must remain NULL, not zero`);
    }
  }
}

function tableCounts(database, tables) {
  return Object.fromEntries(tables.map((table) => [
    table,
    database.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n,
  ]));
}

function dumpTables(database, tables) {
  return Object.fromEntries(tables.map((table) => [
    table,
    database.prepare(`SELECT * FROM "${table}"`).all(),
  ]));
}

function extractUrls(value) {
  const urls = [];
  const visit = (current) => {
    if (typeof current === "string") {
      urls.push(...(current.match(/https?:\/\/[^\s"'<>\\]+/g) ?? []));
    } else if (Array.isArray(current)) {
      for (const item of current) visit(item);
    } else if (current && typeof current === "object") {
      for (const item of Object.values(current)) visit(item);
    }
  };
  visit(value);
  return [...new Set(urls)];
}

function readStructuredRecords(directory) {
  const records = [];
  for (const file of listFiles(directory)) {
    if (file.endsWith(".jsonl")) {
      for (const [index, line] of fs.readFileSync(file, "utf8").split(/\r?\n/).entries()) {
        if (!line.trim()) continue;
        try {
          records.push(JSON.parse(line));
        } catch (error) {
          assert.fail(`${file}:${index + 1} is invalid JSON: ${error.message}`);
        }
      }
    } else if (file.endsWith(".json")) {
      collectObjects(JSON.parse(fs.readFileSync(file, "utf8")), records);
    }
  }
  return records;
}

function collectObjects(value, records) {
  if (Array.isArray(value)) {
    for (const item of value) collectObjects(item, records);
    return;
  }
  if (!value || typeof value !== "object") return;
  records.push(value);
  for (const child of Object.values(value)) {
    if (Array.isArray(child)) collectObjects(child, records);
  }
}

function pointLevel(record) {
  const value = String(first(record, ["level", "node_level", "point_level", "topic_level", "node_type", "kind"]) ?? "").toLowerCase();
  if (["major", "big", "topic", "major_point"].includes(value)) return "major";
  if (["leaf", "small", "minor", "small_point", "knowledge_leaf"].includes(value)) return "leaf";
  return null;
}

function isQueryCell(record) {
  return Boolean(queryPointId(record) && sourceOf(record) && intentOf(record));
}

function recordId(record) {
  return first(record, ["id", "node_id", "point_id", "knowledge_node_id"]);
}

function parentId(record) {
  return first(record, ["parent_id", "parent_node_id", "major_id", "major_point_id"]);
}

function subjectOf(record) {
  return first(record, ["subject", "subject_code", "subject_id"]);
}

function queryPointId(record) {
  return first(record, ["knowledge_node_id", "knowledge_point_id", "topic_id", "leaf_id", "point_id", "node_id"]);
}

function sourceOf(record) {
  return String(first(record, ["source_type", "source", "platform", "source_platform"]) ?? "");
}

function intentOf(record) {
  return String(first(record, ["query_intent", "intent", "intent_type"]) ?? "");
}

function windowStart(record) {
  return first(record, ["window_from", "window_start", "date_from", "start_date", "published_from"]);
}

function windowEnd(record) {
  return first(record, ["window_to", "window_end", "date_to", "end_date", "published_to"]);
}

function first(record, names) {
  for (const name of names) {
    if (record[name] !== undefined && record[name] !== null && record[name] !== "") return record[name];
  }
  return null;
}

function listFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const resolved = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(resolved));
    else if (entry.isFile()) files.push(resolved);
  }
  return files.sort();
}

function makeTemporaryRoot(t, prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function runNode(script, argumentsList, environment = {}) {
  return spawnSync(process.execPath, [script, ...argumentsList], {
    cwd: workspaceRoot,
    encoding: "utf8",
    env: { ...process.env, ...environment },
    timeout: 120_000,
  });
}

function assertFile(filePath) {
  assert.ok(fs.existsSync(filePath), `missing ${path.relative(workspaceRoot, filePath)}`);
  assert.ok(fs.statSync(filePath).isFile(), `${filePath} is not a file`);
}
