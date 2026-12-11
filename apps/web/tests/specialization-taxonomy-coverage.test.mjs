import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildSpecializationContentCandidateBrief,
  isStage05SpecializationDemoContext,
  SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION,
} from "../lib/specialization-taxonomy-coverage.ts";

const projectRoot = new URL("../", import.meta.url);
const repositoryRoot = new URL("../../../", import.meta.url);

test("candidate brief remains empty, blocked and human-review-only", () => {
  const brief = buildSpecializationContentCandidateBrief({
    classification: {
      requestedTitle: "导数参数",
      normalizedTitle: "导数参数",
      canonicalNodeId: "g3-math-derivative-parameter",
      canonicalNodeTitle: "含参分类讨论",
      classificationStatus: "unique_contains",
      candidateNodeIds: ["g3-math-derivative-parameter"],
      humanReviewRequired: true,
    },
    gapType: "missing_training_content",
  });
  assert.equal(
    SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION,
    "g3-math-specialization-content-candidate-agent-v1",
  );
  assert.equal(brief.candidateOnly, true);
  assert.equal(brief.teachingContentGenerated, false);
  assert.equal(brief.productEligible, false);
  assert.equal(brief.formalMastery, false);
  assert.equal(brief.humanReviewRequired, true);
  assert.deepEqual(brief.evidenceRefs, []);
  assert.deepEqual(brief.generatedClaims, []);
  assert.deepEqual(brief.generatedQuestions, []);
  assert.match(brief.boundary, /no_teaching_content/u);
});

test("stage-0.5 specialization Demo cards require the exact Henan 2026 national-paper-I context", () => {
  assert.equal(isStage05SpecializationDemoContext({
    region: "河南",
    examYear: "2026",
    paperType: "全国一卷",
  }), true);
  assert.equal(isStage05SpecializationDemoContext({
    region: "江苏",
    examYear: "2026",
    paperType: "全国一卷",
  }), false);
  assert.equal(isStage05SpecializationDemoContext({
    region: "河南",
    examYear: null,
    paperType: "全国一卷",
  }), false);
  assert.equal(isStage05SpecializationDemoContext({
    region: "河南",
    examYear: "2026",
    paperType: "全国二卷",
  }), false);
});

test("checked-in G3 math taxonomy has an explicit fail-closed state for all 79 nodes", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "zhijing-taxonomy-coverage-"));
  try {
    const output = execFileSync(
      process.execPath,
      [
        fileURLToPath(
          new URL("scripts/build-specialization-taxonomy-coverage.mjs", repositoryRoot),
        ),
        `--output-dir=${outputDirectory}`,
      ],
      { cwd: new URL(".", repositoryRoot), encoding: "utf8", timeout: 30_000 },
    );
    assert.equal(JSON.parse(output).status, "passed");
    const report = JSON.parse(
      await readFile(join(outputDirectory, "g3-math-taxonomy-coverage.json"), "utf8"),
    );
    assert.equal(report.schemaVersion, "specialization-taxonomy-coverage-v1");
    assert.equal(report.taxonomyNodeCount, 79);
    assert.equal(report.explicitStateCount, 79);
    assert.equal(report.trainableNodeCount, 66);
    assert.equal(report.allNodesHaveExplicitState, true);
    assert.equal(report.allUnapprovedTrainableNodesBlocked, true);
    assert.equal(report.engineeringCoverageReady, true);
    assert.equal(report.approvedProductReadyCount, 0);
    assert.equal(report.publicationReady, false);
    assert.match(report.sourceDigest, /^[0-9a-f]{64}$/u);
    assert.equal(report.rows.length, 79);
    for (const row of report.rows) {
      assert.equal(row.productEligible, false);
      assert.ok(row.taxonomyReviewStatus);
      assert.ok(row.trainingContentStatus);
      assert.ok(row.assessmentStatus);
      assert.ok(row.productStatus);
    }
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("0061 queue and coverage evidence are immutable and erase with the owning session", async () => {
  const database = await createFullyMigratedDatabase();
  try {
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at)
      VALUES ('session-0061','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',unixepoch()+3600);
      INSERT INTO profiles (id,session_id,grade,track,subject,region)
      VALUES ('profile-0061','session-0061','高三','gaokao','math','全国通用');
      INSERT INTO paper_cases
        (id,session_id,title,grade,track,subject,region,paper_type,status,current_parse_version)
      VALUES ('paper-0061','session-0061','0061测试','高三','gaokao','math','全国通用','全国一卷','analyzed',1);
      INSERT INTO paper_analyses
        (id,paper_id,session_id,parse_version,status,prompt_version,provider,model)
      VALUES ('analysis-0061','paper-0061','session-0061',1,'succeeded','v1','test','test');
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,status,
        threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-0061','session-0061','profile-0061','paper-0061','analysis-0061',
        'paper_analysis','analysis-0061',unixepoch(),
        'specialized_training','manual','single_topic',12100,'pending_content',
        '{"mode":"test"}','test-threshold-v1'
      );
      INSERT INTO specialization_program_topics
        (id,program_id,topic_order,topic_key,topic_title,selection_source,data_status)
      VALUES ('topic-0061','program-0061',1,NULL,'学生自创主题','manual','pending_classification');
      INSERT INTO specialization_topic_agent_runs
        (id,session_id,program_id,agent_version,input_json,output_json,status)
      VALUES ('run-0061','session-0061','program-0061','test-agent-v1','["学生自创主题"]','{}','needs_review');
      INSERT INTO specialization_content_gaps (
        id,session_id,program_id,program_topic_id,agent_run_id,requested_topic,
        normalized_topic,canonical_node_id,classification_status,gap_type,
        status,review_status,details_json
      ) VALUES (
        'gap-0061','session-0061','program-0061','topic-0061','run-0061','学生自创主题',
        '学生自创主题',NULL,'pending_classification','topic_pending_classification',
        'open','pending_review','{}'
      );
      INSERT INTO specialization_content_candidate_queue (
        id,session_id,program_id,program_topic_id,gap_id,canonical_node_id,
        requested_topic,normalized_topic,candidate_kind,candidate_payload_json,
        agent_version
      ) VALUES (
        'candidate-0061','session-0061','program-0061','topic-0061','gap-0061',NULL,
        '学生自创主题','学生自创主题','taxonomy_classification_brief',
        '{"candidateOnly":true,"teachingContentGenerated":false,"productEligible":false}',
        'candidate-agent-v1'
      );
      INSERT INTO specialization_content_candidate_queue_events
        (id,candidate_id,session_id,event_type,actor_kind,evidence_json)
      VALUES ('candidate-event-0061','candidate-0061','session-0061','queued','agent','{}');
    `);
    assert.throws(
      () => database.exec(`UPDATE specialization_content_candidate_queue SET requested_topic='改写' WHERE id='candidate-0061'`),
      /append-only/u,
    );
    assert.throws(
      () => database.exec(`DELETE FROM specialization_content_candidate_queue WHERE id='candidate-0061'`),
      /append-only outside verified session erasure/u,
    );
    assert.throws(
      () => database.exec(`
        INSERT INTO specialization_content_candidate_queue_events
          (id,candidate_id,session_id,event_type,actor_kind,evidence_json)
        VALUES ('bad-approval','candidate-0061','session-0061','approved_for_content_integration','agent','{}');
      `),
      /CHECK constraint failed/u,
    );
    database.exec(`DELETE FROM app_sessions WHERE id='session-0061'`);
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM specialization_content_candidate_queue WHERE id='candidate-0061'").get().count,
      0,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM specialization_content_candidate_queue_events WHERE id='candidate-event-0061'").get().count,
      0,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("specialization route and protected review API persist candidate briefs", async () => {
  const [route, internalRoute, migration, schema] = await Promise.all([
    readFile(new URL("app/api/specialization/route.ts", projectRoot), "utf8"),
    readFile(
      new URL("app/api/internal/specialization/content-candidates/route.ts", projectRoot),
      "utf8",
    ),
    readFile(
      new URL(
        "drizzle/0061_specialization_taxonomy_coverage_and_candidate_queue.sql",
        projectRoot,
      ),
      "utf8",
    ),
    readFile(new URL("db/schema.ts", projectRoot), "utf8"),
  ]);
  assert.match(route, /buildSpecializationContentCandidateBrief/u);
  assert.match(route, /input\.demoContentEligible \? loadContentCards\(\) : Promise\.resolve\(\[\]\)/u);
  assert.match(route, /fallbackAllowed: false/u);
  assert.match(route, /db\.insert\(specializationContentCandidateQueue\)/u);
  assert.match(route, /db\.insert\(specializationContentCandidateQueueEvents\)/u);
  assert.match(internalRoute, /authorizeInternalMethodologyRequest/u);
  assert.match(
    internalRoute,
    /internal_candidate_briefs_only_not_student_facing_or_product_eligible/u,
  );
  assert.match(migration, /CREATE VIEW `specialization_taxonomy_coverage_current`/u);
  assert.match(migration, /product_eligible`=0/u);
  assert.match(schema, /export const specializationTaxonomyCoverageSnapshots/u);
  assert.match(schema, /export const specializationContentCandidateQueueEvents/u);
});

async function createFullyMigratedDatabase() {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys=ON");
  const migrationNames = (await readdir(new URL("drizzle/", projectRoot)))
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  for (const migrationName of migrationNames) {
    database.exec(await readFile(new URL(`drizzle/${migrationName}`, projectRoot), "utf8"));
  }
  return database;
}
