import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const drizzleRoot = new URL("../drizzle/", import.meta.url);
const detailMigration = "0050_detailed_remediation_methodology_and_explanations.sql";

let migrationBundlePromise;

function loadMigrationBundle() {
  migrationBundlePromise ??= (async () => {
    const names = (await readdir(drizzleRoot))
      .filter((name) => /^\d+.*\.sql$/.test(name))
      .sort();
    assert.ok(
      names.includes(detailMigration),
      "the full migration chain must retain the 0050 detail-sidecar migration",
    );
    const sql = await Promise.all(
      names.map((name) => readFile(new URL(name, drizzleRoot), "utf8")),
    );
    return names.map((name, index) => ({ name, sql: sql[index] }));
  })();
  return migrationBundlePromise;
}

async function createFullyMigratedDatabase() {
  const migrations = await loadMigrationBundle();
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys=ON");
  try {
    for (const migration of migrations) {
      try {
        database.exec(migration.sql);
      } catch (error) {
        throw new Error(
          `migration ${migration.name} failed: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
    }
    return { database, migrations };
  } catch (error) {
    database.close();
    throw error;
  }
}

function assertJsonArray(database, raw, label, minimumLength) {
  assert.equal(typeof raw, "string", `${label} must be stored as JSON text`);
  const jsonShape = database
    .prepare("SELECT json_valid(?) AS isValid, json_type(?) AS jsonType")
    .get(raw, raw);
  assert.equal(jsonShape.isValid, 1, `${label} must be valid SQLite JSON`);
  assert.equal(jsonShape.jsonType, "array", `${label} must be a JSON array`);
  const parsed = JSON.parse(raw);
  assert.ok(Array.isArray(parsed), `${label} must parse as an array`);
  assert.ok(
    parsed.length >= minimumLength,
    `${label} must contain at least ${minimumLength} entries`,
  );
  return parsed;
}

function assertDemoBoundary(row, label) {
  assert.equal(
    row.sourceKind,
    "platform_synthesis_draft",
    `${label} must remain platform_synthesis_draft`,
  );
  assert.equal(row.releaseStatus, "demo_only", `${label} must remain demo_only`);
}

function assertExactCoverage(actual, expected, label) {
  assert.equal(new Set(actual).size, actual.length, `${label} child IDs must be unique`);
  assert.deepEqual(
    [...actual].sort(),
    [...expected].sort(),
    `${label} must cover every parent exactly once`,
  );
}

test("0050 applies inside the full migration chain and installs append-only detail sidecars", async () => {
  const { database, migrations } = await createFullyMigratedDatabase();
  try {
    assert.ok(migrations.some((migration) => migration.name === detailMigration));

    const cardParents = database
      .prepare("SELECT id,version FROM remediation_content_cards ORDER BY id")
      .all();
    const cardDetails = database
      .prepare(`
        SELECT id,content_card_id AS contentCardId,
               content_card_version AS contentCardVersion,
               knowledge_explanation AS knowledgeExplanation,
               method_steps_json AS methodStepsJson,
               worked_examples_json AS workedExamplesJson,
               source_kind AS sourceKind,release_status AS releaseStatus,
               usage_scope AS usageScope,disclaimer,detail_version AS detailVersion
        FROM remediation_content_card_details
        ORDER BY content_card_id
      `)
      .all();
    assert.equal(cardParents.length, 10, "the fixed slice must still contain 10 parent cards");
    assert.equal(cardDetails.length, 10, "the sidecar must contain 10 card details");
    assertExactCoverage(
      cardDetails.map((row) => row.contentCardId),
      cardParents.map((row) => row.id),
      "content-card details",
    );
    const parentVersions = new Map(cardParents.map((row) => [row.id, row.version]));
    for (const detail of cardDetails) {
      const label = `content-card detail ${detail.id}`;
      assert.equal(detail.contentCardVersion, parentVersions.get(detail.contentCardId));
      assert.equal(detail.detailVersion, 1, `${label} must be detail version 1`);
      assert.equal(detail.usageScope, "remediation_demo", `${label} scope must stay demo-only`);
      assert.ok(detail.knowledgeExplanation.trim().length > 0, `${label} needs knowledge text`);
      assert.ok(detail.disclaimer.trim().length > 0, `${label} needs a disclaimer`);
      const methodSteps = assertJsonArray(
        database,
        detail.methodStepsJson,
        `${label}.method_steps_json`,
        6,
      );
      methodSteps.forEach((step, index) => {
        assert.equal(typeof step, "string", `${label} method step ${index} must be text`);
        assert.ok(step.trim().length > 0, `${label} method step ${index} must not be empty`);
      });
      const examples = assertJsonArray(
        database,
        detail.workedExamplesJson,
        `${label}.worked_examples_json`,
        1,
      );
      examples.forEach((example, index) => {
        assert.ok(
          example && typeof example === "object" && !Array.isArray(example),
          `${label} worked example ${index} must be an object`,
        );
      });
      assertDemoBoundary(detail, label);
    }

    const explanationDetails = database
      .prepare(`
        SELECT id,exercise_id AS exerciseId,
               assessment_item_id AS assessmentItemId,
               full_exam_bank_item_id AS fullExamBankItemId,
               explanation_steps_json AS explanationStepsJson,
               source_kind AS sourceKind,release_status AS releaseStatus,
               detail_version AS detailVersion
        FROM remediation_explanation_details
        ORDER BY id
      `)
      .all();
    assert.equal(explanationDetails.length, 80, "the explanation sidecar must contain 80 rows");
    for (const detail of explanationDetails) {
      const parentIds = [detail.exerciseId, detail.assessmentItemId, detail.fullExamBankItemId];
      assert.equal(
        parentIds.filter((value) => value !== null).length,
        1,
        `explanation detail ${detail.id} must reference exactly one parent kind`,
      );
      assert.equal(detail.detailVersion, 1, `explanation detail ${detail.id} must be version 1`);
      const steps = assertJsonArray(
        database,
        detail.explanationStepsJson,
        `explanation detail ${detail.id}.explanation_steps_json`,
        5,
      );
      steps.forEach((step, index) => {
        assert.equal(typeof step, "string", `explanation detail ${detail.id} step ${index} must be text`);
        assert.ok(step.trim().length > 0, `explanation detail ${detail.id} step ${index} must not be empty`);
      });
      assertDemoBoundary(detail, `explanation detail ${detail.id}`);
    }

    const parentGroups = [
      {
        label: "exercise explanations",
        expectedCount: 30,
        parentTable: "remediation_exercises",
        detailKey: "exerciseId",
      },
      {
        label: "assessment explanations",
        expectedCount: 31,
        parentTable: "remediation_assessment_items",
        detailKey: "assessmentItemId",
      },
      {
        label: "full-exam explanations",
        expectedCount: 19,
        parentTable: "remediation_full_exam_bank_items",
        detailKey: "fullExamBankItemId",
      },
    ];
    for (const group of parentGroups) {
      const parentIds = database
        .prepare(`SELECT id FROM ${group.parentTable} ORDER BY id`)
        .all()
        .map((row) => row.id);
      const detailIds = explanationDetails
        .map((row) => row[group.detailKey])
        .filter((value) => value !== null);
      assert.equal(parentIds.length, group.expectedCount, `${group.label} parent count must be exact`);
      assert.equal(detailIds.length, group.expectedCount, `${group.label} detail count must be exact`);
      assertExactCoverage(detailIds, parentIds, group.label);
    }

    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("detail sidecars reject update and delete operations", async () => {
  const { database } = await createFullyMigratedDatabase();
  let transactionOpen = false;
  try {
    database.exec("BEGIN");
    transactionOpen = true;
    const cases = [
      {
        label: "content-card detail update",
        sql: "UPDATE remediation_content_card_details SET knowledge_explanation='changed' WHERE id=(SELECT id FROM remediation_content_card_details LIMIT 1)",
      },
      {
        label: "content-card detail delete",
        sql: "DELETE FROM remediation_content_card_details WHERE id=(SELECT id FROM remediation_content_card_details LIMIT 1)",
      },
      {
        label: "explanation detail update",
        sql: "UPDATE remediation_explanation_details SET detail_version=2 WHERE id=(SELECT id FROM remediation_explanation_details LIMIT 1)",
      },
      {
        label: "explanation detail delete",
        sql: "DELETE FROM remediation_explanation_details WHERE id=(SELECT id FROM remediation_explanation_details LIMIT 1)",
      },
    ];
    for (const operation of cases) {
      assert.throws(
        () => database.exec(operation.sql),
        /append-only/,
        `${operation.label} must be blocked by an append-only trigger`,
      );
    }
    database.exec("ROLLBACK");
    transactionOpen = false;
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM remediation_content_card_details").get().count,
      10,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM remediation_explanation_details").get().count,
      80,
    );
  } finally {
    if (transactionOpen) database.exec("ROLLBACK");
    database.close();
  }
});

test("all three 0050 snapshot columns reject valid non-array JSON in an isolated transaction", async () => {
  const { database } = await createFullyMigratedDatabase();
  let transactionOpen = false;
  try {
    database.exec("BEGIN");
    transactionOpen = true;
    database.exec(`
      INSERT INTO app_sessions(id,token_hash,expires_at)
      VALUES('check-session','check-session-hash',unixepoch()+3600);
      INSERT INTO paper_cases(
        id,session_id,title,grade,track,subject,region,status,current_parse_version
      ) VALUES(
        'check-paper','check-session','CHECK fixture','高三','gaokao','math',
        '河南','analyzed',1
      );
      INSERT INTO paper_analyses(
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES(
        'check-analysis','check-paper','check-session',1,'succeeded',
        'check-prompt','check-provider','check-model'
      );
      INSERT INTO study_plans(
        id,session_id,paper_id,analysis_id,title,status,version,activated_at
      ) VALUES(
        'check-plan','check-session','check-paper','check-analysis',
        'CHECK fixture','active',1,unixepoch()
      );
      INSERT INTO remediation_cycles(
        id,session_id,paper_id,analysis_id,study_plan_id,origin_plan_status,
        cycle_number,status,disclaimer,version
      ) VALUES(
        'check-cycle','check-session','check-paper','check-analysis','check-plan',
        'active',1,'learning','demo only',1
      );
      INSERT INTO remediation_targets(
        id,cycle_id,content_card_id,content_card_version,target_order,
        source_finding_key,target_kind,priority,title,finding_explanation,
        recommended_action,status,mastery_status,version
      ) VALUES(
        'check-target','check-cycle','rem-card-complex-v1',1,1,'check-finding',
        'knowledge','high','CHECK fixture','CHECK fixture','CHECK fixture',
        'current','not_mastered',1
      );
      INSERT INTO remediation_mock_exams(
        id,session_id,cycle_id,mock_number,title,disclaimer,random_seed,status,version
      ) VALUES(
        'check-mock','check-session','check-cycle',1,'CHECK fixture','demo only',
        'check-seed','generated',1
      );
      INSERT INTO remediation_full_exams(
        id,session_id,cycle_id,source_mock_exam_id,template_id,template_version,
        title,disclaimer,random_seed,duration_minutes,total_points_x100,
        question_count,status,version
      ) VALUES(
        'check-full-exam','check-session','check-cycle','check-mock',
        'full-template-g3-math-henan-2026-v1',1,'CHECK fixture','demo only',
        'check-full-seed',120,15000,19,'generated',1
      );
    `);

    const invalidSnapshotStatements = [
      {
        label: "remediation_target_attempts.explanation_steps_snapshot_json",
        sql: `
          INSERT INTO remediation_target_attempts(
            id,session_id,cycle_id,target_id,exercise_id,tier,attempt_order,
            submitted_answer,normalized_answer,expected_answer_snapshot,
            is_correct,mastery_policy,explanation_steps_snapshot_json
          ) VALUES(
            'invalid-attempt','check-session','check-cycle','check-target',
            'rem-ex-complex-easy-v1','easy',1,'A','A','A',1,
            'demo_attempt_completion','{}'
          )
        `,
      },
      {
        label: "remediation_mock_items.explanation_steps_snapshot_json",
        sql: `
          INSERT INTO remediation_mock_items(
            id,mock_exam_id,target_id,exercise_id,item_order,prompt_snapshot,
            options_snapshot_json,expected_answer_snapshot,explanation_snapshot,
            answer_normalization_snapshot,explanation_steps_snapshot_json
          ) VALUES(
            'invalid-mock-item','check-mock','check-target',
            'rem-ex-complex-easy-v1',1,'invalid','["A"]','A','invalid',
            'choice_uppercase','{}'
          )
        `,
      },
      {
        label: "remediation_full_exam_items.explanation_steps_snapshot_json",
        sql: `
          INSERT INTO remediation_full_exam_items(
            id,full_exam_id,bank_item_id,bank_item_version,content_card_id,
            content_card_version,item_order,question_number,section_key,
            question_type,module,max_points_x100,prompt_snapshot,
            options_snapshot_json,response_schema_snapshot_json,
            grading_spec_snapshot_json,expected_answer_snapshot,
            explanation_snapshot,explanation_steps_snapshot_json
          )
          SELECT
            'invalid-full-item','check-full-exam',id,version,content_card_id,
            content_card_version,1,1,section_key,question_type,module,
            max_points_x100,prompt_text,options_json,response_schema_json,
            grading_spec_json,expected_answer,explanation,'{}'
          FROM remediation_full_exam_bank_items
          WHERE id='full-demo-q01-v1'
        `,
      },
    ];
    for (const invalidCase of invalidSnapshotStatements) {
      assert.throws(
        () => database.exec(invalidCase.sql),
        /CHECK constraint failed/,
        `${invalidCase.label} must reject a valid JSON object because it is not an array`,
      );
    }

    database.exec("ROLLBACK");
    transactionOpen = false;
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM app_sessions WHERE id='check-session'").get().count,
      0,
      "the negative contract transaction must not pollute the migrated fixture",
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    if (transactionOpen) database.exec("ROLLBACK");
    database.close();
  }
});
