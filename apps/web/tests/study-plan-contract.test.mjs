import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const migrationNames = [
  "0000_faithful_juggernaut.sql",
  "0001_profile_subject.sql",
  "0001_track_content_units.sql",
  "0002_friendly_lizard.sql",
  "0003_dark_stingray.sql",
  "0004_slippery_maelstrom.sql",
  "0005_abandoned_ben_parker.sql",
  "0006_opposite_mystique.sql",
  "0007_quiet_nicolaos.sql",
];

test("study-plan migrations persist completion evidence and allow one plan per analysis", async () => {
  const migrations = await Promise.all(
    migrationNames.map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of migrations) database.exec(migration);

    const itemColumns = database
      .prepare("PRAGMA table_info(study_plan_items)")
      .all()
      .map((column) => column.name);
    assert.ok(itemColumns.includes("completion_evidence_text"));

    const planIndexes = database
      .prepare("PRAGMA index_list(study_plans)")
      .all()
      .map((index) => index.name);
    assert.ok(planIndexes.includes("study_plans_analysis_uq"));
    assert.ok(!planIndexes.includes("study_plans_analysis_version_uq"));

    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('session-1', 'hash-1', unixepoch() + 3600);
      INSERT INTO paper_cases (
        id, session_id, title, grade, track, subject, region,
        status, current_parse_version
      ) VALUES (
        'paper-1', 'session-1', '匿名试卷', '高三', 'gaokao', 'math', '河南',
        'analyzed', 1
      );
      INSERT INTO paper_analyses (
        id, paper_id, session_id, parse_version, status, prompt_version,
        provider, model
      ) VALUES (
        'analysis-1', 'paper-1', 'session-1', 1, 'succeeded',
        'paper-analysis-v1', 'provider', 'model'
      );
      INSERT INTO study_plans (
        id, session_id, paper_id, analysis_id, title, status, version
      ) VALUES (
        'plan-1', 'session-1', 'paper-1', 'analysis-1', '计划一', 'draft', 1
      );
      UPDATE study_plans SET version = 2 WHERE id = 'plan-1';
      INSERT INTO study_plan_items (
        id, plan_id, item_order, title, action_type, instructions,
        evidence_requirement, completion_evidence_text, status, completed_at
      ) VALUES (
        'plan-item-1', 'plan-1', 1, '复习任务', 'targeted_review', '完成复习',
        '写出完整过程', '已写出两道题的完整过程', 'completed', unixepoch()
      );
    `);
    assert.equal(
      database
        .prepare(
          "SELECT completion_evidence_text AS evidence FROM study_plan_items WHERE id = 'plan-item-1'",
        )
        .get().evidence,
      "已写出两道题的完整过程",
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO study_plans (
            id, session_id, paper_id, analysis_id, title, status, version
          ) VALUES (
            'plan-2', 'session-1', 'paper-1', 'analysis-1', '重复计划', 'draft', 1
          );
        `),
      /UNIQUE constraint failed: study_plans\.analysis_id/,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("study-plan APIs enforce ownership, source freshness, and terminal state transitions", async () => {
  const [collection, plan, completion, records] = await Promise.all([
    readFile(new URL("app/api/study-plans/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/study-plans/[id]/route.ts", projectRoot), "utf8"),
    readFile(
      new URL(
        "app/api/study-plans/[id]/items/[itemId]/complete/route.ts",
        projectRoot,
      ),
      "utf8",
    ),
    readFile(new URL("app/api/learning-records/route.ts", projectRoot), "utf8"),
  ]);

  assert.match(collection, /eq\(paperAnalyses\.sessionId, sessionContext\.session\.id\)/);
  assert.match(collection, /source\.analysis\.staleAt !== null/);
  assert.match(collection, /validatePaperAnalysis\(parsed, confirmedItems\)/);
  assert.match(collection, /selectedFindingKeys/);
  assert.match(collection, /verifiedAnalysis\.findings\.filter/);
  assert.match(collection, /JSON\.stringify\(\[finding\.key\]\)/);
  assert.match(collection, /remediationActionType\(finding\.type\)/);
  assert.match(collection, /source: "analysis_findings_v2"/);
  assert.match(collection, /findingKeysFromLegacySteps/);
  assert.match(collection, /function isPlanVersionConflict/);
  assert.match(collection, /UNIQUE constraint failed/);

  assert.match(plan, /eq\(studyPlans\.sessionId, sessionContext\.session\.id\)/);
  assert.match(plan, /owned\.analysis\.staleAt !== null/);
  assert.match(plan, /eq\(studyPlans\.status, "draft"\)/);
  assert.match(plan, /eq\(studyPlans\.version, expectedVersion\)/);
  assert.match(plan, /itemOrder: sql`\$\{studyPlanItems\.itemOrder\} \+ 1000`/);

  assert.match(completion, /owned\.plan\.status !== "active"/);
  assert.match(completion, /completionEvidenceText: evidence/);
  assert.match(completion, /eq\(studyPlanItems\.status, "pending"\)/);
  assert.match(completion, /eq\(studyPlans\.status, "active"\)/);
  assert.match(completion, /\.returning\(\{ id: studyPlanItems\.id \}\)/);

  assert.match(records, /eq\(studyPlans\.sessionId, sessionContext\.session\.id\)/);
  assert.match(records, /evidence: item\.completionEvidenceText/);
});
