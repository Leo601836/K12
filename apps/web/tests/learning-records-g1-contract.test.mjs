import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const routeUrl = new URL("app/api/learning-records/route.ts", projectRoot);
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
  "0053_g3_specialization_programs.sql",
  "0055_specialization_topic_gap_agent.sql",
  "0057_privacy_erasure_append_only_cascade.sql",
  "0058_specialization_tenant_consistency.sql",
  "0062_g1_math_candidate_path.sql",
];

test("round detail lookup is tenant-scoped and independent from the newest-100 list", async () => {
  const route = await readFile(routeUrl, "utf8");
  assert.match(route, /const beforeRound = readBeforeRound/);
  assert.match(route, /lt\(learningRounds\.roundNumber, beforeRound\)/);
  assert.match(route, /\.from\(learningRounds\)[\s\S]*?\.orderBy\(desc\(learningRounds\.roundNumber\)\)[\s\S]*?\.limit\(101\)/);
  assert.match(route, /const visibleRoundRows = roundRows\.slice\(0, 100\)/);
  assert.match(route, /const nextRoundCursor = hasMoreRounds/);
  assert.match(route, /\{ rounds, nextRoundCursor, selectedRound, records \}/);
  assert.match(
    route,
    /db\.query\.learningRounds\.findFirst\(\{[\s\S]*?eq\(learningRounds\.id, requestedRoundId\)[\s\S]*?eq\(learningRounds\.sessionId, sessionContext\.session\.id\)/,
  );
  assert.doesNotMatch(route, /requestedRoundId[\s\S]{0,100}!roundRows\.some/);

  const sql = await Promise.all(migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")));
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-1','hash-1',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-1','session-1','高一','gaokao','math','全国通用');
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-2','hash-2',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-2','session-2','高一','gaokao','math','全国通用');
    `);
    const insert = database.prepare(`
      INSERT INTO learning_rounds (
        id,session_id,profile_id,round_number,round_kind,grade,track,subject,title,status,started_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `);
    for (let number = 1; number <= 101; number += 1) {
      insert.run(
        `round-${number}`,
        "session-1",
        "profile-1",
        number,
        "g1_new_learning",
        "高一",
        "gaokao",
        "math",
        `第 ${number} 轮`,
        "completed",
        number,
      );
    }
    database.prepare(`
      INSERT INTO learning_rounds (
        id,session_id,profile_id,round_number,round_kind,grade,track,subject,title,status,started_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run("round-other", "session-2", "profile-2", 1, "g1_new_learning", "高一", "gaokao", "math", "他人轮次", "completed", 1);

    const newest100 = database.prepare(`
      SELECT id FROM learning_rounds WHERE session_id=? ORDER BY round_number DESC LIMIT 100
    `).all("session-1");
    assert.equal(newest100.some((row) => row.id === "round-1"), false);
    const selectedOld = database.prepare(`
      SELECT id,title FROM learning_rounds WHERE id=? AND session_id=? LIMIT 1
    `).get("round-1", "session-1");
    assert.deepEqual({ ...selectedOld }, { id: "round-1", title: "第 1 轮" });
    assert.equal(
      database.prepare("SELECT id FROM learning_rounds WHERE id=? AND session_id=? LIMIT 1").get("round-other", "session-1"),
      undefined,
    );
    const firstWindow = database.prepare(`
      SELECT id,round_number AS roundNumber FROM learning_rounds
      WHERE session_id=? ORDER BY round_number DESC LIMIT 101
    `).all("session-1");
    const page = firstWindow.slice(0, 100);
    const nextRoundCursor = firstWindow.length > 100 ? String(page.at(-1).roundNumber) : null;
    assert.equal(page.length, 100);
    assert.equal(nextRoundCursor, "2");
    const secondPage = database.prepare(`
      SELECT id,round_number AS roundNumber FROM learning_rounds
      WHERE session_id=? AND round_number<? ORDER BY round_number DESC LIMIT 101
    `).all("session-1", Number(nextRoundCursor)).slice(0, 100);
    assert.deepEqual(secondPage.map((row) => row.id), ["round-1"]);
  } finally {
    database.close();
  }
});

test("unsubmitted G1 archive hides keys while submitted archive returns frozen review evidence", async () => {
  const route = await readFile(routeUrl, "utf8");
  const unsubmittedStart = route.indexOf("if (!submission)");
  const submittedStart = route.indexOf("const [answers, results, gradingRun]");
  assert.ok(unsubmittedStart >= 0 && submittedStart > unsubmittedStart);
  const unsubmittedBranch = route.slice(unsubmittedStart, submittedStart);
  assert.match(unsubmittedBranch, /submitted: false/);
  assert.match(unsubmittedBranch, /prompt: item\.prompt/);
  assert.match(unsubmittedBranch, /guidance: \[\]/);
  assert.doesNotMatch(unsubmittedBranch, /candidateAnswer|studentAnswer|serverCorrect|expectedAnswer:|solutionSteps:/);

  const submittedBranch = route.slice(submittedStart, route.indexOf("function isG1Round"));
  assert.match(submittedBranch, /submitted: true/);
  assert.match(submittedBranch, /studentAnswer: answersByItem\.get/);
  assert.match(submittedBranch, /serverCorrect: resultsByItem\.get/);
  assert.match(submittedBranch, /candidateAnswer: item\.expectedAnswer/);
  assert.match(submittedBranch, /solutionSteps: item\.solutionSteps/);
  assert.match(submittedBranch, /guidance: gradingRun \? g1Guidance/);
  assert.match(submittedBranch, /contentStatus: "candidate_preview"/);
  assert.match(submittedBranch, /humanReviewRequired: true/);
  assert.match(submittedBranch, /productEligible: false/);
  assert.match(submittedBranch, /formalMastery: false/);

  assert.match(route, /eq\(g1MathPathCycles\.sessionId, sessionId\)/);
  assert.match(route, /eq\(g1MathAssessmentSnapshots\.sessionId, sessionId\)/);
  assert.match(route, /eq\(g1MathAssessmentSubmissions\.sessionId, sessionId\)/);
  assert.match(route, /eq\(g1MathAgentRuns\.sessionId, sessionId\)/);
});

test("G1 learning-round events have understandable generated, submitted, gap and bridge details", async () => {
  const route = await readFile(routeUrl, "utf8");
  assert.match(route, /assessment\.generated/);
  assert.match(route, /已生成.*候选检测题/);
  assert.match(route, /content\.pending/);
  assert.match(route, /内容缺口.*人工复核/);
  assert.match(route, /完成高一候选检测/);
  assert.match(route, /尚未达到本轮候选要求/);
  assert.match(route, /尚未严格高于本轮候选通过线/);
  assert.match(route, /g3\.bridge\.candidate/);
  assert.match(route, /候选衔接记录.*不代表正式掌握/);
  assert.match(route, /specialization\.assessed/);
  assert.match(route, /full_exam\.submitted/);
});

test("paper-loop and specialization archives use owned frozen rows and gate answer disclosure", async () => {
  const [route, remediationService] = await Promise.all([
    readFile(routeUrl, "utf8"),
    readFile(new URL("lib/remediation/service.ts", projectRoot), "utf8"),
  ]);
  assert.match(route, /loadRemediationCycleDetail\(sessionId, remediationCycleId\)/);
  assert.match(route, /selected\.remediationCycleId/);
  assert.match(remediationService, /eq\(remediationCycles\.sessionId, sessionId\)/);
  assert.match(remediationService, /expectedAnswer: attempt\.expectedAnswerSnapshot/);
  assert.match(remediationService, /submission: submission[\s\S]*?results: parseScoredResults/);
  assert.match(remediationService, /prompt: item\.promptSnapshot/);

  assert.match(route, /eq\(specializationPrograms\.learningRoundId, roundId\)/);
  assert.match(route, /eq\(specializationPrograms\.sessionId, sessionId\)/);
  assert.match(route, /eq\(specializationAssessments\.sessionId, sessionId\)/);
  const specializationMap = route.slice(
    route.indexOf("assessments: assessments.map"),
    route.indexOf("async function loadG1CandidateDetail"),
  );
  const preSubmit = specializationMap.slice(
    specializationMap.indexOf("const base ="),
    specializationMap.indexOf("if (!submitted) return base"),
  );
  assert.match(preSubmit, /prompt: item\.promptSnapshot/);
  assert.doesNotMatch(preSubmit, /candidateAnswer|studentAnswer|serverCorrect|expectedAnswerSnapshot|explanationSnapshot/);
  assert.match(specializationMap, /studentAnswer: answersByItem\.get/);
  assert.match(specializationMap, /serverCorrect:/);
  assert.match(specializationMap, /candidateAnswer: item\.expectedAnswerSnapshot/);
  assert.match(specializationMap, /explanation: item\.explanationSnapshot/);
  assert.match(specializationMap, /thresholdBps: assessment\.exitThresholdBpsSnapshot/);

  const sql = await Promise.all(migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")));
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-1','hash-1',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-1','session-1','高三','gaokao','math','湖北');
      INSERT INTO app_sessions (id,token_hash,expires_at) VALUES ('session-2','hash-2',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region) VALUES ('profile-2','session-2','高三','gaokao','math','广东');
      INSERT INTO paper_cases (id,session_id,title,grade,track,subject,region,paper_type,status,current_parse_version)
      VALUES ('paper-1','session-1','匿名试卷','高三','gaokao','math','湖北','全国一卷','analyzed',1);
      INSERT INTO paper_analyses (id,paper_id,session_id,parse_version,status,prompt_version,provider,model)
      VALUES ('analysis-1','paper-1','session-1',1,'succeeded','v1','test','test');
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,entry_threshold_x100,
        status,exit_threshold_bps,threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-1','session-1','profile-1','paper-1','analysis-1',
        'paper_analysis','analysis-1',unixepoch(),
        'specialized_training','manual','single_topic',12000,11000,
        'assessment_ready',8000,'{"mode":"default_insufficient_evidence"}','adaptive-learning-threshold-v1'
      );
    `);
    const sourceItem = database.prepare(`
      SELECT id,content_card_id AS contentCardId,question_type AS questionType,
             max_points_x100 AS maxPointsX100,prompt_text AS prompt,
             expected_answer AS expectedAnswer,explanation,response_schema_json AS responseSchema,
             grading_spec_json AS gradingSpec
      FROM remediation_assessment_items ORDER BY id LIMIT 1
    `).get();
    assert.ok(sourceItem);
    database.prepare(`
      INSERT INTO specialization_program_topics (
        id,program_id,topic_order,topic_key,topic_title,selection_source,content_card_id,data_status
      ) VALUES ('topic-1','program-1',1,'topic','候选专项','manual',?,'ready')
    `).run(sourceItem.contentCardId);
    database.exec(`
      INSERT INTO specialization_assessments (
        id,program_id,session_id,attempt_number,status,question_count,
        exit_threshold_bps_snapshot,threshold_policy_json_snapshot
      ) VALUES ('assessment-1','program-1','session-1',1,'generated',1,8000,'{"mode":"default_insufficient_evidence"}');
    `);
    database.prepare(`
      INSERT INTO specialization_assessment_items (
        id,assessment_id,program_topic_id,assessment_item_id,item_order,
        question_type_snapshot,max_points_x100_snapshot,prompt_snapshot,
        response_schema_snapshot_json,grading_spec_snapshot_json,
        expected_answer_snapshot,explanation_snapshot
      ) VALUES ('item-1','assessment-1','topic-1',?,1,?,?,?,?,?,?,?)
    `).run(
      sourceItem.id,
      sourceItem.questionType,
      sourceItem.maxPointsX100,
      sourceItem.prompt,
      sourceItem.responseSchema,
      sourceItem.gradingSpec,
      sourceItem.expectedAnswer,
      sourceItem.explanation,
    );
    const ownedGenerated = database.prepare(`
      SELECT assessment.status,assessment.submitted_answers_json AS answers,
             item.prompt_snapshot AS prompt,item.expected_answer_snapshot AS frozenAnswer
      FROM specialization_programs program
      JOIN specialization_assessments assessment ON assessment.program_id=program.id AND assessment.session_id=program.session_id
      JOIN specialization_assessment_items item ON item.assessment_id=assessment.id
      WHERE program.learning_round_id=? AND program.session_id=?
    `).get("round:specialization:program-1", "session-1");
    assert.equal(ownedGenerated.status, "generated");
    assert.equal(ownedGenerated.answers, null);
    assert.ok(ownedGenerated.prompt);
    assert.ok(ownedGenerated.frozenAnswer);
    assert.equal(database.prepare(`
      SELECT program.id FROM specialization_programs program
      WHERE program.learning_round_id=? AND program.session_id=?
    `).get("round:specialization:program-1", "session-2"), undefined);
    database.prepare(`
      UPDATE specialization_assessments SET status='submitted',correct_count=1,total_count=1,
        accuracy_bps=10000,passed=1,submitted_answers_json=?,results_json=?,submitted_at=unixepoch()
      WHERE id='assessment-1'
    `).run(
      JSON.stringify([{ itemId: "item-1", answer: sourceItem.expectedAnswer }]),
      JSON.stringify([{ itemId: "item-1", submittedAnswer: sourceItem.expectedAnswer, expectedAnswer: sourceItem.expectedAnswer, isCorrect: true, explanation: sourceItem.explanation }]),
    );
    const submitted = database.prepare(`
      SELECT status,correct_count AS correctCount,accuracy_bps AS accuracyBps,
             exit_threshold_bps_snapshot AS thresholdBps,submitted_answers_json AS answers,results_json AS results
      FROM specialization_assessments WHERE id='assessment-1' AND session_id='session-1'
    `).get();
    assert.deepEqual(
      { status: submitted.status, correctCount: submitted.correctCount, accuracyBps: submitted.accuracyBps, thresholdBps: submitted.thresholdBps },
      { status: "submitted", correctCount: 1, accuracyBps: 10_000, thresholdBps: 8_000 },
    );
    assert.equal(JSON.parse(submitted.answers)[0].answer, sourceItem.expectedAnswer);
    assert.equal(JSON.parse(submitted.results)[0].isCorrect, true);
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("new G1 cycles freeze teaching content in immutable runs and archives never guess old snapshots", async () => {
  const [records, g1Route, migration] = await Promise.all([
    readFile(routeUrl, "utf8"),
    readFile(new URL("app/api/g1-math/path/route.ts", projectRoot), "utf8"),
    readFile(new URL("drizzle/0062_g1_math_candidate_path.sql", projectRoot), "utf8"),
  ]);
  assert.match(g1Route, /version: "g1-teaching-snapshot-v1"/);
  assert.match(g1Route, /learningObjectives: unit\.learningObjectives/);
  assert.match(g1Route, /methodSteps: unit\.methodSteps/);
  assert.match(g1Route, /originalExample:/);
  assert.match(g1Route, /resultJson: JSON\.stringify\(\{ assessmentKind, targetNodeIds: uniqueTargetIds, teachingSnapshot/);
  assert.match(records, /eq\(g1MathAgentRuns\.runType, "path_selection"\)/);
  assert.match(records, /g1TeachingSnapshot\(teachingRun\.resultJson\)/);
  assert.match(records, /旧轮次没有冻结教学快照，系统不会使用当前路线猜测历史内容/);
  assert.doesNotMatch(records, /g1RoutePublicDto|G1_ROUTE_ID|candidateRoute/);
  assert.match(records, /teachingSnapshot,/);
  assert.match(migration, /g1_math_agent_runs_no_update/);
  assert.match(migration, /g1 math agent runs are append-only/);
});
