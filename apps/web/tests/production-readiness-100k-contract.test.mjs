import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = new URL("../", import.meta.url);
const repositoryRoot = new URL("../../../", import.meta.url);

test("0054 backfills anonymous sessions and enforces immutable subject ownership", async () => {
  const migrationNames = (await readdir(new URL("drizzle/", projectRoot)))
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  const before0054 = migrationNames.filter(
    (name) => name.localeCompare("0054_production_subjects_and_erasure.sql") < 0,
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migrationName of before0054) {
      database.exec(await readFile(new URL(`drizzle/${migrationName}`, projectRoot), "utf8"));
    }
    database.exec(`
      INSERT INTO app_sessions (id,token_hash,expires_at)
      VALUES ('legacy-session','0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',unixepoch()+3600);
    `);
    database.exec(
      await readFile(
        new URL("drizzle/0054_production_subjects_and_erasure.sql", projectRoot),
        "utf8",
      ),
    );

    assert.deepEqual(
      {
        ...database.prepare(`
          SELECT subject.identity_kind AS identityKind,
                 subject.retention_class AS retentionClass,
                 link.session_id AS sessionId
          FROM production_subjects subject
          JOIN production_subject_sessions link ON link.subject_id=subject.id
        `).get(),
      },
      {
        identityKind: "anonymous",
        retentionClass: "anonymous_24h",
        sessionId: "legacy-session",
      },
    );
    assert.throws(
      () => database.exec(`
        UPDATE production_subject_sessions
        SET subject_id='another-subject' WHERE session_id='legacy-session';
      `),
      /ownership is immutable/u,
    );
    assert.throws(
      () => database.exec(`
        DELETE FROM production_subject_lifecycle_events;
      `),
      /append-only/u,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("subject-requested deletion cascades learning data and retains only minimized lifecycle evidence", async () => {
  const database = await createFullyMigratedDatabase();
  try {
    database.exec(`
      INSERT INTO production_subjects
        (id,identity_kind,provider_key,provider_subject_hash,retention_class)
      VALUES (
        'subject-a','external','test-provider',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        'account_managed'
      );
      INSERT INTO app_sessions (id,token_hash,expires_at)
      VALUES (
        'session-a',
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        unixepoch()+3600
      );
      INSERT INTO production_subject_sessions (session_id,subject_id)
      VALUES ('session-a','subject-a');
      INSERT INTO profiles (id,session_id,grade,track,subject,region)
      VALUES ('profile-a','session-a','高三','gaokao','math','全国通用');
      INSERT INTO learning_rounds
        (id,session_id,profile_id,round_number,round_kind,grade,track,subject,title,status)
      VALUES (
        'round-a','session-a','profile-a',1,'paper_loop','高三','gaokao','math','测试轮次','completed'
      );
      INSERT INTO paper_cases (
        id,session_id,title,grade,track,subject,region,paper_type,status,current_parse_version
      ) VALUES (
        'paper-a','session-a','匿名删除试卷','高三','gaokao','math','全国通用','全国一卷','analyzed',1
      );
      INSERT INTO paper_analyses (
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES ('analysis-a','paper-a','session-a',1,'succeeded','v1','test','test');
      INSERT INTO learner_growth_profiles (
        id,session_id,profile_id,agent_version,analyzed_round_count,latest_round_id,
        disclaimer
      ) VALUES (
        'growth-a','session-a','profile-a','growth-agent-test',1,'round-a','仅作测试'
      );
      INSERT INTO learner_growth_analysis_runs (
        id,session_id,growth_profile_id,input_through_round_id,input_round_count,
        input_digest,agent_version,status,result_json
      ) VALUES (
        'growth-run-a','session-a','growth-a','round-a',1,
        'digest-a','growth-agent-test','succeeded','{}'
      );
      INSERT INTO specialization_programs (
        id,session_id,profile_id,source_paper_id,source_analysis_id,
        entry_evidence_type,entry_evidence_id,entry_evidence_observed_at,
        selected_path,topic_source,training_mode,entry_score_x100,status,
        threshold_policy_json,threshold_agent_version
      ) VALUES (
        'program-a','session-a','profile-a','paper-a','analysis-a',
        'paper_analysis','analysis-a',unixepoch(),
        'specialized_training','manual','single_topic',11100,'active',
        '{"mode":"default_insufficient_evidence"}','adaptive-learning-threshold-v1'
      );
      INSERT INTO specialization_assessments (
        id,program_id,session_id,attempt_number,status,question_count,
        exit_threshold_bps_snapshot,threshold_policy_json_snapshot
      ) VALUES (
        'specialization-assessment-a','program-a','session-a',1,'generated',1,
        8000,'{"mode":"default_insufficient_evidence"}'
      );
      INSERT INTO audit_events
        (id,session_id,action,resource_type,outcome,metadata_json)
      VALUES ('audit-a','session-a','personal.event','profile','success','{"private":true}');
      INSERT INTO production_subject_lifecycle_events
        (id,subject_id,event_type,actor_type,session_count,evidence_json)
      VALUES (
        'request-a','subject-a','deletion_requested','subject',1,
        '{"requestSource":"contract-test"}'
      );
    `);
    assert.throws(
      () => database.exec("DELETE FROM learner_growth_analysis_runs WHERE id='growth-run-a'"),
      /append-only outside verified session erasure/u,
    );
    assert.throws(
      () => database.exec("DELETE FROM specialization_assessments WHERE id='specialization-assessment-a'"),
      /append-only outside verified session erasure/u,
    );
    database.exec(`
      UPDATE production_subjects
      SET status='deletion_requested',deletion_requested_at=unixepoch(),updated_at=unixepoch()
      WHERE id='subject-a';
      DELETE FROM audit_events WHERE session_id='session-a';
      DELETE FROM app_sessions WHERE id='session-a';
    `);

    const deletedSubject = database
      .prepare(`
        SELECT status,provider_key AS providerKey,
               provider_subject_hash AS providerSubjectHash
        FROM production_subjects WHERE id='subject-a'
      `)
      .get();
    assert.equal(deletedSubject?.status, "deleted");
    assert.equal(deletedSubject?.providerKey, "deleted-tombstone-v1");
    assert.equal(String(deletedSubject?.providerSubjectHash).length, 64);
    assert.notEqual(
      deletedSubject?.providerSubjectHash,
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    );
    assert.throws(
      () => database.exec(`
        UPDATE production_subjects
        SET provider_subject_hash='cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc'
        WHERE id='subject-a';
      `),
      /identity is immutable/u,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM learning_rounds WHERE session_id='session-a'").get()?.count,
      0,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM audit_events WHERE id='audit-a'").get()?.count,
      0,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM learner_growth_analysis_runs WHERE id='growth-run-a'").get()?.count,
      0,
    );
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM specialization_assessments WHERE id='specialization-assessment-a'").get()?.count,
      0,
    );
    assert.equal(
      database.prepare(`
        SELECT count(*) AS count FROM production_subject_lifecycle_events
        WHERE subject_id='subject-a' AND event_type='deletion_completed'
      `).get()?.count,
      1,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("runtime creates hashed anonymous subjects and exposes an owned data-erasure endpoint", async () => {
  const [sessionSource, erasureSource] = await Promise.all([
    readFile(new URL("lib/session.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/data-rights/erase/route.ts", projectRoot), "utf8"),
  ]);
  assert.match(sessionSource, /db\.insert\(productionSubjects\)/u);
  assert.match(sessionSource, /providerSubjectHash: tokenHash/u);
  assert.match(sessionSource, /db\.insert\(productionSubjectSessions\)/u);
  assert.match(sessionSource, /session-id:\$\{await sha256\(session\.id\)\}/u);
  assert.match(sessionSource, /db\.delete\(auditEvents\)/u);
  assert.match(sessionSource, /\.limit\(250\)/u);
  assert.doesNotMatch(sessionSource, /providerSubject(?:Id|Name|Email)/u);
  assert.match(erasureSource, /verifySameOrigin\(request\)/u);
  assert.match(
    erasureSource,
    /eq\(productionSubjectSessions\.sessionId, context\.session\.id\)/u,
  );
  assert.match(erasureSource, /deletePaperObjects/u);
  assert.match(erasureSource, /eventType: "deletion_requested"/u);
  assert.match(erasureSource, /session-id:\$\{await sha256\(link\.sessionId\)\}/u);
  assert.match(erasureSource, /db\.delete\(appSessions\)/u);
});

test("capacity verifier is reproducible on a small isolated fixture", async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "zhijing-readiness-contract-"));
  try {
    const output = execFileSync(
      process.execPath,
      [
        "--experimental-sqlite",
        fileURLToPath(new URL("scripts/production-readiness-100k.mjs", repositoryRoot)),
        "--subjects=128",
        "--batch-size=64",
        "--query-samples=64",
        "--isolation-samples=32",
        "--deletion-samples=8",
        `--output-dir=${outputDirectory}`,
      ],
      { cwd: new URL(".", repositoryRoot), encoding: "utf8", timeout: 60_000 },
    );
    const result = JSON.parse(output);
    assert.equal(result.status, "passed");
    assert.equal(result.targetDistinctUsers, 128);
    assert.equal(result.isolationPassed, true);
    assert.equal(result.deletionPassed, true);
    assert.equal(result.recoveryPassed, true);

    const loadReport = JSON.parse(
      await readFile(join(outputDirectory, "100k-load-test.json"), "utf8"),
    );
    assert.equal(loadReport.status, "passed");
    assert.equal(loadReport.integrity.foreignKeyViolationCount, 0);
    assert.equal(loadReport.productionDeploymentStatus, "pending_external_environment_acceptance");
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

test("checked-in evidence represents 100,000 distinct local synthetic subjects only", async () => {
  const reportDirectory = new URL("reports/production-readiness/", repositoryRoot);
  const [capacity, isolation, deletion, load] = await Promise.all(
    [
      "100k-capacity-plan.json",
      "multi-user-isolation-acceptance.json",
      "retention-deletion-acceptance.json",
      "100k-load-test.json",
    ].map(async (name) => JSON.parse(await readFile(new URL(name, reportDirectory), "utf8"))),
  );
  assert.equal(capacity.status, "accepted");
  assert.equal(isolation.status, "passed");
  assert.equal(deletion.status, "passed");
  assert.equal(load.status, "passed");
  assert.equal(load.targetDistinctUsers, 100_000);
  assert.equal(load.countsBeforeDeletion.productionSubjects, 100_000);
  assert.equal(load.countsBeforeDeletion.distinctProviderHashes, 100_000);
  for (const report of [capacity, isolation, deletion, load]) {
    assert.equal(report.evidenceScope, "local_synthetic_single_process_sqlite");
    assert.equal(
      report.productionDeploymentStatus,
      "pending_external_environment_acceptance",
    );
    assert.match(report.disclaimer, /不代表 Cloudflare D1/u);
  }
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
