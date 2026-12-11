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
  "0053_g3_specialization_programs.sql",
  "0055_specialization_topic_gap_agent.sql",
  "0057_privacy_erasure_append_only_cascade.sql",
  "0058_specialization_tenant_consistency.sql",
];

test("0053 freezes bounded personal thresholds and keeps both comparisons strict", async () => {
  const sql = await Promise.all(
    migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at)
      VALUES ('session-1','hash-1',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region)
      VALUES ('profile-1','session-1','高三','gaokao','math','湖北');
      INSERT INTO paper_cases (
        id,session_id,title,grade,track,subject,region,paper_type,status,current_parse_version
      ) VALUES (
        'paper-1','session-1','匿名试卷','高三','gaokao','math','湖北','全国一卷','analyzed',1
      );
      INSERT INTO paper_analyses (
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES ('analysis-1','paper-1','session-1',1,'succeeded','v1','test','test');
      INSERT INTO app_sessions (id,token_hash,expires_at)
      VALUES ('session-2','hash-2',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region)
      VALUES ('profile-2','session-2','高三','gaokao','math','广东');
      INSERT INTO paper_cases (
        id,session_id,title,grade,track,subject,region,paper_type,status,current_parse_version
      ) VALUES (
        'paper-2','session-2','另一份匿名试卷','高三','gaokao','math','广东','全国一卷','analyzed',1
      );
      INSERT INTO paper_analyses (
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES ('analysis-2','paper-2','session-2',1,'succeeded','v1','test','test');
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO specialization_programs (
            id,session_id,profile_id,source_paper_id,source_analysis_id,
            entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
            selected_path,topic_source,training_mode,entry_score_x100,status,
            threshold_policy_json,threshold_agent_version
          ) VALUES (
            'program-boundary','session-1','profile-1','paper-1','analysis-1',
            'paper_analysis','analysis-1',unixepoch(),
            'specialized_training','manual','single_topic',11000,'active',
            '{"mode":"default_insufficient_evidence"}','adaptive-learning-threshold-v1'
          );
        `),
      /CHECK constraint failed/,
    );
    database.exec(`
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,
        entry_threshold_x100,status,exit_threshold_bps,threshold_policy_json,
        threshold_agent_version,threshold_evidence_round_count
      ) VALUES (
        'program-adaptive-low','session-1','profile-1','paper-1','analysis-1',
        'paper_analysis','analysis-1',unixepoch(),
        'specialized_training','manual','single_topic',10600,10500,
        'pending_content',7500,'{"mode":"adaptive"}',
        'adaptive-learning-threshold-v1',3
      );
    `);
    assert.equal(
      database.prepare(`
        SELECT entry_threshold_x100 AS threshold
        FROM specialization_programs WHERE id='program-adaptive-low'
      `).get().threshold,
      10_500,
    );
    database.exec(`
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,status,
        threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-1','session-1','profile-1','paper-1','analysis-1',
        'paper_analysis','analysis-1',unixepoch(),
        'specialized_training','manual','single_topic',11100,'active',
        '{"mode":"default_insufficient_evidence"}','adaptive-learning-threshold-v1'
      );
      INSERT INTO specialization_program_topics (
        id,program_id,topic_order,topic_key,topic_title,selection_source,
        content_card_id,data_status
      ) VALUES (
        'program-topic-1','program-1',1,'derivative_parameter','导数参数讨论',
        'manual','rem-card-derivative-parameter-v1','ready'
      );
      INSERT INTO specialization_program_topics (
        id,program_id,topic_order,topic_title,selection_source,data_status
      ) VALUES (
        'program-topic-gap','program-1',2,'学生自定义陌生主题',
        'manual','pending_classification'
      );
      INSERT INTO specialization_topic_agent_runs (
        id,session_id,program_id,agent_version,input_json,output_json,status
      ) VALUES (
        'topic-agent-run-1','session-1','program-1',
        'g3-math-specialization-topic-gap-agent-v1',
        '["学生自定义陌生主题"]','{"gapCount":1}','needs_review'
      );
      INSERT INTO specialization_content_gaps (
        id,session_id,program_id,program_topic_id,agent_run_id,
        requested_topic,normalized_topic,classification_status,gap_type,details_json
      ) VALUES (
        'topic-gap-1','session-1','program-1','program-topic-gap','topic-agent-run-1',
        '学生自定义陌生主题','学生自定义陌生主题','pending_classification',
        'topic_pending_classification','{"requiredNextAction":"human_topic_classification"}'
      );
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,status,
        threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-2','session-2','profile-2','paper-2','analysis-2',
        'paper_analysis','analysis-2',unixepoch(),
        'specialized_training','manual','single_topic',11100,'active',
        '{"mode":"default_insufficient_evidence"}','adaptive-learning-threshold-v1'
      );
      INSERT INTO specialization_program_topics (
        id,program_id,topic_order,topic_key,topic_title,selection_source,
        content_card_id,data_status
      ) VALUES (
        'program-topic-2','program-2',1,'derivative_parameter','导数参数讨论',
        'manual','rem-card-derivative-parameter-v1','ready'
      );
      INSERT INTO specialization_topic_agent_runs (
        id,session_id,program_id,agent_version,input_json,output_json,status
      ) VALUES (
        'topic-agent-run-2','session-2','program-2',
        'g3-math-specialization-topic-gap-agent-v1',
        '["导数参数讨论"]','{"gapCount":0}','succeeded'
      );
      INSERT INTO specialization_assessments (
        id,program_id,session_id,attempt_number,status,question_count,
        exit_threshold_bps_snapshot,threshold_policy_json_snapshot
      ) VALUES ('assessment-1','program-1','session-1',1,'generated',5,8000,
        '{"mode":"default_insufficient_evidence"}');
      UPDATE specialization_assessments SET
        status='submitted',correct_count=4,total_count=5,accuracy_bps=8000,passed=0,
        submitted_answers_json='[]',results_json='[]',submitted_at=unixepoch()
      WHERE id='assessment-1';
    `);
    const boundary = database
      .prepare(`
        SELECT status, formal_mastery AS formalMastery
        FROM specialization_programs WHERE id='program-1'
      `)
      .get();
    assert.equal(boundary.status, "needs_more_practice");
    assert.equal(boundary.formalMastery, 0);
    assert.deepEqual(
      {
        ...database.prepare(`
          SELECT classification_status AS classificationStatus,
                 gap_type AS gapType,
                 review_status AS reviewStatus,
                 human_review_required AS humanReviewRequired
          FROM specialization_content_gaps WHERE id='topic-gap-1'
        `).get(),
      },
      {
        classificationStatus: "pending_classification",
        gapType: "topic_pending_classification",
        reviewStatus: "pending_review",
        humanReviewRequired: 1,
      },
    );
    assert.throws(
      () => database.exec(`
        UPDATE specialization_topic_agent_runs SET status='succeeded'
        WHERE id='topic-agent-run-1';
      `),
      /append-only/,
    );
    assert.throws(
      () => database.exec("DELETE FROM specialization_topic_agent_runs WHERE id='topic-agent-run-2'"),
      /append-only outside verified session erasure/,
    );
    assert.throws(
      () => database.exec(`
        INSERT INTO specialization_topic_agent_runs (
          id,session_id,program_id,agent_version,input_json,output_json,status
        ) VALUES (
          'cross-session-run','session-1','program-2',
          'g3-math-specialization-topic-gap-agent-v1','[]','{}','needs_review'
        );
      `),
      /ownership mismatch/,
    );
    assert.throws(
      () => database.exec(`
        INSERT INTO specialization_content_gaps (
          id,session_id,program_id,program_topic_id,agent_run_id,
          requested_topic,normalized_topic,classification_status,gap_type,details_json
        ) VALUES (
          'cross-program-gap','session-1','program-1','program-topic-1','topic-agent-run-2',
          '导数参数讨论','导数参数讨论','exact_title',
          'missing_training_content','{}'
        );
      `),
      /ownership mismatch/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE specialization_content_gaps
        SET session_id='session-2',program_id='program-2',
            program_topic_id='program-topic-2',agent_run_id='topic-agent-run-2'
        WHERE id='topic-gap-1';
      `),
      /ownership is immutable/,
    );
    assert.throws(
      () => database.exec(`
        INSERT INTO specialization_assessments (
          id,program_id,session_id,attempt_number,status,question_count,
          exit_threshold_bps_snapshot,threshold_policy_json_snapshot
        ) VALUES (
          'cross-session-assessment','program-2','session-1',1,'generated',1,
          8000,'{"mode":"default_insufficient_evidence"}'
        );
      `),
      /ownership mismatch/,
    );

    database.exec(`
      INSERT INTO specialization_assessments (
        id,program_id,session_id,attempt_number,status,question_count,
        exit_threshold_bps_snapshot,threshold_policy_json_snapshot
      ) VALUES ('assessment-2','program-1','session-1',2,'generated',5,8000,
        '{"mode":"default_insufficient_evidence"}');
      UPDATE specialization_assessments SET
        status='submitted',correct_count=5,total_count=5,accuracy_bps=10000,passed=1,
        submitted_answers_json='[]',results_json='[]',submitted_at=unixepoch()+1
      WHERE id='assessment-2';
    `);
    const completed = database
      .prepare(`
        SELECT program.status, round.status AS roundStatus,
               round.round_kind AS roundKind,
               json_extract(round.summary_json,'$.formalMastery') AS formalMastery
        FROM specialization_programs program
        JOIN learning_rounds round ON round.id=program.learning_round_id
        WHERE program.id='program-1'
      `)
      .get();
    assert.deepEqual({ ...completed }, {
      status: "passed",
      roundStatus: "completed",
      roundKind: "specialized_training",
      formalMastery: 0,
    });
    assert.throws(
      () =>
        database.exec(`
          UPDATE specialization_assessments SET accuracy_bps=9000
          WHERE id='assessment-2';
        `),
      /one generated-to-submitted transition/,
    );
    assert.throws(
      () => database.exec("DELETE FROM specialization_assessments WHERE id='assessment-2'"),
      /append-only outside verified session erasure/,
    );
    database.exec("DELETE FROM app_sessions WHERE id='session-1'");
    assert.deepEqual(
      {
        programs: database.prepare("SELECT COUNT(*) AS count FROM specialization_programs WHERE session_id='session-1'").get().count,
        runs: database.prepare("SELECT COUNT(*) AS count FROM specialization_topic_agent_runs WHERE session_id='session-1'").get().count,
        gaps: database.prepare("SELECT COUNT(*) AS count FROM specialization_content_gaps WHERE session_id='session-1'").get().count,
      },
      { programs: 0, runs: 0, gaps: 0 },
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});
