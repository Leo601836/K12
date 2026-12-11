import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { analyzeLearnerGrowth } from "../lib/growth/agent.ts";
import {
  deriveAdaptiveThresholdPolicy,
  passesAdaptiveEntry,
  passesAdaptiveExit,
} from "../lib/growth/adaptive-thresholds.ts";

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
];

test("0051 packages each remediation cycle as a durable learning round", async () => {
  const sql = await Promise.all(
    migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('session-1','hash-1',unixepoch()+3600);
      INSERT INTO profiles (id, session_id, grade, track, subject, region)
      VALUES ('profile-1','session-1','高三','gaokao','math','江苏');
      INSERT INTO paper_cases (
        id, session_id, title, grade, track, subject, region, paper_type,
        status, current_parse_version
      ) VALUES (
        'paper-1','session-1','匿名试卷','高三','gaokao','math','江苏','全国一卷',
        'analyzed',1
      );
      INSERT INTO paper_analyses (
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES (
        'analysis-1','paper-1','session-1',1,'succeeded','v1','test','test'
      );
      INSERT INTO study_plans (
        id,session_id,paper_id,analysis_id,title,status,version
      ) VALUES (
        'plan-1','session-1','paper-1','analysis-1','补弱计划','active',1
      );
      INSERT INTO remediation_cycles (
        id,session_id,paper_id,analysis_id,study_plan_id,origin_plan_status,
        cycle_number,status,assessment_stage,mode,mastery_policy,disclaimer,version
      ) VALUES (
        'cycle-1','session-1','paper-1','analysis-1','plan-1','active',
        1,'learning','not_ready','demo','demo_attempt_completion','仅作演示',1
      );
    `);
    const round = database
      .prepare(`
        SELECT id, round_number AS roundNumber, round_kind AS roundKind,
               region, paper_regime AS paperRegime,
               grading_context_status AS gradingContextStatus
        FROM learning_rounds
      `)
      .get();
    assert.deepEqual({ ...round }, {
      id: "round:cycle-1",
      roundNumber: 1,
      roundKind: "paper_loop",
      region: "江苏",
      paperRegime: "全国一卷",
      gradingContextStatus: "local_context_pending_review",
    });
    const start = database
      .prepare("SELECT event_type AS eventType FROM learning_round_events")
      .get();
    assert.equal(start.eventType, "round.started");
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO learning_rounds (
            id,session_id,round_number,round_kind,grade,track,subject,title,status
          ) VALUES ('invalid','session-1',2,'unknown','高三','gaokao','math','错误','active');
        `),
      /CHECK constraint failed/,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("growth agent applies the current personal entry and exit thresholds strictly", () => {
  const paperResult = analyzeLearnerGrowth([
    round({ kind: "paper_loop", score: 111, correctRate: 70 }),
  ]);
  assert.deepEqual(
    paperResult.nextSteps.map((step) => step.key),
    ["choose_specialization", "continue_paper_loop"],
  );
  assert.equal(paperResult.formalMastery, false);

  const boundary = analyzeLearnerGrowth([
    round({ kind: "paper_loop", score: 110, correctRate: 70 }),
  ]);
  assert.deepEqual(boundary.nextSteps.map((step) => step.key), ["continue_paper_loop"]);

  const notPassed = analyzeLearnerGrowth([
    round({ kind: "specialized_training", score: null, correctRate: 80 }),
  ]);
  assert.deepEqual(notPassed.nextSteps.map((step) => step.key), ["continue_specialization"]);

  const passed = analyzeLearnerGrowth([
    round({ kind: "specialized_training", score: null, correctRate: 81 }),
  ]);
  assert.deepEqual(
    passed.nextSteps.map((step) => step.key),
    ["reselect_specialization", "return_paper_loop"],
  );
});

test("adaptive threshold agent stays bounded, explainable, and uses strict comparison", () => {
  const insufficient = deriveAdaptiveThresholdPolicy([
    { roundId: "r1", score: 118, correctRate: 82 },
    { roundId: "r2", score: 121, correctRate: 84 },
  ]);
  assert.equal(insufficient.mode, "default_insufficient_evidence");
  assert.equal(insufficient.entryScoreX100, 11_000);
  assert.equal(insufficient.exitAccuracyBps, 8_000);

  const strong = deriveAdaptiveThresholdPolicy([
    { roundId: "r1", score: 125, correctRate: 88 },
    { roundId: "r2", score: 130, correctRate: 91 },
    { roundId: "r3", score: 135, correctRate: 93 },
  ]);
  assert.equal(strong.mode, "adaptive");
  assert.equal(strong.entryScoreX100, 12_000);
  assert.ok(strong.exitAccuracyBps > 8_000);
  assert.equal(passesAdaptiveEntry(strong.entryScoreX100, strong), false);
  assert.equal(passesAdaptiveEntry(strong.entryScoreX100 + 1, strong), true);
  assert.equal(
    passesAdaptiveExit(strong.exitAccuracyBps / 100, 100, strong),
    false,
  );

  const developing = deriveAdaptiveThresholdPolicy([
    { roundId: "r1", score: 95, correctRate: 72 },
    { roundId: "r2", score: 100, correctRate: 75 },
    { roundId: "r3", score: 105, correctRate: 78 },
  ]);
  assert.equal(developing.entryScoreX100, 10_500);
  assert.ok(developing.exitAccuracyBps >= 7_500);
  assert.ok(developing.reason.length >= 2);
  assert.deepEqual(developing.evidenceRoundIds, ["r1", "r2", "r3"]);
  assert.equal(developing.formalMastery, false);
});

test("learning history and growth APIs enforce session ownership and evidence boundaries", async () => {
  const [records, growth] = await Promise.all([
    readFile(new URL("app/api/learning-records/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/growth/profile/route.ts", projectRoot), "utf8"),
  ]);
  assert.match(records, /eq\(learningRounds\.sessionId, sessionContext\.session\.id\)/);
  assert.match(records, /requestedRoundId/);
  assert.match(records, /selectedRound/);
  assert.match(records, /events: \(eventsByRound\.get/);
  assert.match(growth, /verifySameOrigin\(request\)/);
  assert.match(growth, /eq\(learningRounds\.sessionId, sessionContext\.session\.id\)/);
  assert.match(growth, /formalMastery: false/);
  assert.match(growth, /learnerGrowthAnalysisRuns/);
  assert.match(growth, /demo_candidate/);
});

function round({ kind, score, correctRate }) {
  return {
    id: "round-1",
    roundNumber: 1,
    roundKind: kind,
    title: "第一轮",
    status: "completed",
    startedAt: "2026-08-27T00:00:00.000Z",
    summary: { score, correctRate },
    events: [],
  };
}
