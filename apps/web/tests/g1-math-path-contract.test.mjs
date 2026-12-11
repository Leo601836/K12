import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const migrations = [
  "0000_faithful_juggernaut.sql",
  "0001_profile_subject.sql",
  "0001_track_content_units.sql",
  "0002_friendly_lizard.sql",
  "0003_dark_stingray.sql",
  "0004_slippery_maelstrom.sql",
  "0005_abandoned_ben_parker.sql",
  "0006_opposite_mystique.sql",
  "0007_quiet_nicolaos.sql",
  "0046_stage_0_5_remediation_loop.sql",
  "0047_independent_remediation_assessment.sql",
  "0048_preserve_legacy_plan_status.sql",
  "0049_two_stage_remediation_assessment.sql",
  "0050_detailed_remediation_methodology_and_explanations.sql",
  "0051_learning_rounds_and_growth.sql",
  "0062_g1_math_candidate_path.sql",
];

test("0062 enforces candidate-only governance, tenant ownership, immutable evidence and erasure cascade", async () => {
  const sql = await Promise.all(migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")));
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-1','hash-1',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-1','session-1','高一','gaokao','math','湖北');
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-2','hash-2',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-2','session-2','高一','gaokao','math','广东');
      INSERT INTO g1_math_programs (
        id,session_id,profile_id,route_id,route_digest,region,exam_year,status,
        threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-1','session-1','profile-1','route-1',lower(hex(randomblob(32))),'湖北',2026,'assessment_ready',
        '{"mode":"default_insufficient_evidence","exitAccuracyBps":8000,"comparator":"strictly_greater_than","formalMastery":false}',
        'g1-math-path-agent-v1'
      );
      INSERT INTO learning_rounds (
        id,session_id,profile_id,round_number,round_kind,grade,track,subject,region,title,status,summary_json
      ) VALUES (
        'round-1','session-1','profile-1',1,'g1_new_learning','高一','gaokao','math','湖北','高一候选第1轮','assessment_ready',
        '{"formalMastery":false,"productEligible":false}'
      );
      INSERT INTO g1_math_path_cycles (
        id,program_id,session_id,learning_round_id,cycle_number,mode,assessment_kind,
        target_nodes_json,status,exit_threshold_bps,threshold_policy_json
      ) VALUES (
        'cycle-1','program-1','session-1','round-1',1,'continue_new','layered_practice',
        '["node-1"]','assessment_ready',8000,
        '{"mode":"default_insufficient_evidence","exitAccuracyBps":8000,"comparator":"strictly_greater_than","formalMastery":false}'
      );
      INSERT INTO g1_math_assessment_snapshots (
        id,program_id,cycle_id,session_id,route_digest,assessment_kind,items_json,item_count,
        exit_threshold_bps,snapshot_digest
      ) VALUES (
        'assessment-1','program-1','cycle-1','session-1',lower(hex(randomblob(32))),'layered_practice',
        '[{"id":"item-1"}]',1,8000,lower(hex(randomblob(32)))
      );
      INSERT INTO g1_math_assessment_submissions (
        id,assessment_id,program_id,cycle_id,session_id,answers_json,results_json,
        correct_count,total_count,accuracy_bps,threshold_bps,passed
      ) VALUES (
        'submission-1','assessment-1','program-1','cycle-1','session-1','[]','[]',4,5,8000,8000,0
      );
      INSERT INTO g1_math_agent_runs (
        id,program_id,cycle_id,session_id,run_type,agent_version,status,input_digest,input_json,result_json
      ) VALUES (
        'run-1','program-1','cycle-1','session-1','assessment_grading','g1-math-path-agent-v1','succeeded',
        lower(hex(randomblob(32))),'{}','{"formalMastery":false}'
      );
    `);
    const gate = database.prepare(`
      SELECT content_status AS contentStatus,human_review_required AS humanReviewRequired,
             product_eligible AS productEligible,formal_mastery AS formalMastery
      FROM g1_math_programs WHERE id='program-1'
    `).get();
    assert.deepEqual({ ...gate }, { contentStatus: "candidate_preview", humanReviewRequired: 1, productEligible: 0, formalMastery: 0 });
    assert.throws(() => database.exec("UPDATE g1_math_assessment_snapshots SET item_count=2 WHERE id='assessment-1'"), /append-only/);
    assert.throws(() => database.exec("UPDATE g1_math_assessment_submissions SET passed=1 WHERE id='submission-1'"), /append-only/);
    assert.throws(() => database.exec(`
      INSERT INTO g1_math_programs (
        id,session_id,profile_id,route_id,route_digest,region,exam_year,threshold_policy_json,threshold_agent_version,product_eligible
      ) VALUES ('bad-gate','session-1','profile-1','route-1',lower(hex(randomblob(32))),'湖北',2026,'{}','v1',1)
    `), /CHECK constraint failed/);
    assert.throws(() => database.exec(`
      INSERT INTO learning_rounds (id,session_id,profile_id,round_number,round_kind,grade,track,subject,title,status)
      VALUES ('round-cross','session-2','profile-2',1,'g1_new_learning','高一','gaokao','math','跨租户轮次','assessment_ready');
      INSERT INTO g1_math_path_cycles (
        id,program_id,session_id,learning_round_id,cycle_number,mode,assessment_kind,target_nodes_json,status,exit_threshold_bps,threshold_policy_json
      ) VALUES ('cycle-cross','program-1','session-1','round-cross',2,'continue_new','layered_practice','["node-1"]','assessment_ready',8000,'{}');
    `), /ownership mismatch/);
    database.exec("DELETE FROM app_sessions WHERE id='session-1'");
    assert.equal(database.prepare("SELECT count(*) AS count FROM g1_math_programs WHERE session_id='session-1'").get().count, 0);
    assert.equal(database.prepare("SELECT count(*) AS count FROM g1_math_assessment_snapshots WHERE session_id='session-1'").get().count, 0);
    assert.equal(database.prepare("SELECT count(*) AS count FROM g1_math_assessment_submissions WHERE session_id='session-1'").get().count, 0);
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("G1 API keeps the stable envelope, hides answer keys before submit, rejects client scores, and scopes ownership", async () => {
  const route = await readFile(new URL("app/api/g1-math/path/route.ts", projectRoot), "utf8");
  for (const action of ["save_inventory", "choose_path", "submit_assessment", "continue_to_g3"]) {
    assert.match(route, new RegExp(`case \\"${action}\\"`));
  }
  for (const key of ["route", "program", "inventory", "currentCycle", "notices"]) {
    assert.match(route, new RegExp(`${key}:`));
  }
  assert.match(route, /\bcontext,/);
  assert.match(route, /items: items\.map\(\(item\) => \(\{/);
  assert.doesNotMatch(route, /items: items\.map\([^\n]*expectedAnswer/);
  assert.match(route, /results = submission \? readResults/);
  assert.match(route, /rejectClientGradingClaims\(payload\)/);
  assert.match(route, /"accuracy", "accuracyBps", "correctCount", "totalCount", "passed", "score"/);
  assert.match(route, /verifySameOrigin\(request\)/);
  assert.match(route, /status: 403/);
  assert.match(route, /eq\(g1MathPrograms\.sessionId, sessionId\)/);
  assert.match(route, /throw new RequestBodyError\("学习计划不存在。", 404\)/);
  assert.match(route, /gradingMode: "server_snapshot_exact_v1"/);
  assert.match(route, /code = "route_snapshot_mismatch"/);
  assert.match(route, /assertCurrentRouteDigest\(existingProgram\)/);
  assert.match(route, /assertCurrentRouteDigest\(program\)/);
  assert.match(route, /program\.routeDigest !== G1_ROUTE_DIGEST/);
  assert.match(route, /loadProductGradingContext\(\{/);
  assert.match(route, /gradeStage: "g1"/);
  assert.match(route, /formalScoring: false/);
});
