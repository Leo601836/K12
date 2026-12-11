import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { paperRunLeaseMilliseconds } from "../lib/papers/run-lease.ts";

const projectRoot = new URL("../", import.meta.url);
const priorMigrationNames = [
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
const leaseSeconds = paperRunLeaseMilliseconds / 1_000;

test("paper lease migration preserves an old database and both model phases recover safely", async () => {
  const [priorMigrations, leaseMigration] = await Promise.all([
    Promise.all(
      priorMigrationNames.map((name) =>
        readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
      ),
    ),
    readFile(new URL("drizzle/0008_workable_unus.sql", projectRoot), "utf8"),
  ]);
  assert.doesNotMatch(leaseMigration, /DROP TABLE|DELETE FROM/i);

  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of priorMigrations) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('session-1', 'hash-1', unixepoch() + 3600);
      INSERT INTO paper_cases (
        id, session_id, title, grade, track, subject, region, status
      ) VALUES (
        'paper-1', 'session-1', 'lease test', '高三', 'gaokao', 'math', '全国卷',
        'extracting'
      );
    `);

    database.exec(leaseMigration);
    assert.deepEqual(
      {
        ...database
          .prepare(
            `SELECT id, status, active_run_id AS activeRunId,
                    lease_started_at AS leaseStartedAt
             FROM paper_cases WHERE id = 'paper-1'`,
          )
          .get(),
      },
      {
        id: "paper-1",
        status: "extracting",
        activeRunId: null,
        leaseStartedAt: null,
      },
    );
    const indexes = database
      .prepare("PRAGMA index_list('paper_cases')")
      .all()
      .map((row) => row.name);
    assert.ok(indexes.includes("paper_cases_active_run_idx"));
    assert.ok(indexes.includes("paper_cases_status_lease_idx"));

    exerciseInterruptedRun(database, {
      readyStatus: "uploaded",
      processingStatus: "extracting",
      successStatus: "extracted",
      failureStatus: "extraction_failed",
    });
    exerciseInterruptedRun(database, {
      readyStatus: "parse_confirmed",
      processingStatus: "analyzing",
      successStatus: "analyzed",
      failureStatus: "analysis_failed",
    });
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("paper extraction and analysis routes guard every terminal write by run ownership", async () => {
  const [schema, helper, extractRoute, analysisRoute] = await Promise.all([
    readFile(new URL("db/schema.ts", projectRoot), "utf8"),
    readFile(new URL("lib/papers/run-lease.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/extract/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/analysis/route.ts", projectRoot), "utf8"),
  ]);

  assert.match(schema, /activeRunId: text\("active_run_id"\)/);
  assert.match(schema, /leaseStartedAt: integer\("lease_started_at"/);
  assert.match(helper, /paperRunLeaseMilliseconds = 6 \* 60 \* 1_000/);
  for (const route of [extractRoute, analysisRoute]) {
    assert.match(route, /lte\(paperCases\.leaseStartedAt, expiredBefore\)/);
    assert.match(route, /eq\(paperCases\.activeRunId, runId\)/);
    assert.match(route, /activeRunId: null/);
    assert.match(route, /leaseStartedAt: null/);
    assert.match(route, /code: "run_superseded"/);
    assert.match(route, /paperRunOwnership\(/);
  }
  assert.match(extractRoute, /db\.insert\(paperItems\)\.select\(/);
  assert.match(analysisRoute, /eq\(paperAnalyses\.aiRunId, runId\)/);
  assert.match(analysisRoute, /eq\(paperAnalyses\.status, "pending"\)/);
});

function exerciseInterruptedRun(
  database,
  { readyStatus, processingStatus, successStatus, failureStatus },
) {
  const oldRunId = `${processingStatus}-old`;
  const newRunId = `${processingStatus}-new`;
  const startedAt = 10_000;
  database
    .prepare(
      `UPDATE paper_cases
       SET status = ?, active_run_id = NULL, lease_started_at = NULL
       WHERE id = 'paper-1'`,
    )
    .run(readyStatus);

  assert.equal(
    claimRun(database, {
      readyStatus,
      processingStatus,
      runId: oldRunId,
      now: startedAt,
    }).changes,
    1,
  );

  // The worker disappears here. A fresh lease must still reject another claim.
  assert.equal(
    claimRun(database, {
      readyStatus,
      processingStatus,
      runId: newRunId,
      now: startedAt + leaseSeconds - 1,
    }).changes,
    0,
  );

  // Once expired, a new worker atomically takes ownership.
  assert.equal(
    claimRun(database, {
      readyStatus,
      processingStatus,
      runId: newRunId,
      now: startedAt + leaseSeconds + 1,
    }).changes,
    1,
  );

  // Both late success and late failure from the interrupted worker are fenced out.
  assert.equal(
    finishRun(database, processingStatus, successStatus, oldRunId).changes,
    0,
  );
  assert.equal(
    finishRun(database, processingStatus, failureStatus, oldRunId).changes,
    0,
  );
  assert.deepEqual(readLease(database), {
    status: processingStatus,
    activeRunId: newRunId,
    hasLease: 1,
  });

  // Only the current owner may publish a terminal state, and it clears the lease.
  assert.equal(
    finishRun(database, processingStatus, successStatus, newRunId).changes,
    1,
  );
  assert.deepEqual(readLease(database), {
    status: successStatus,
    activeRunId: null,
    hasLease: 0,
  });
}

function claimRun(database, { readyStatus, processingStatus, runId, now }) {
  return database
    .prepare(
      `UPDATE paper_cases
       SET status = ?, active_run_id = ?, lease_started_at = ?
       WHERE id = 'paper-1' AND session_id = 'session-1'
         AND (
           status = ?
           OR (
             status = ?
             AND (
               active_run_id IS NULL
               OR lease_started_at IS NULL
               OR lease_started_at <= ?
             )
           )
         )`,
    )
    .run(
      processingStatus,
      runId,
      now,
      readyStatus,
      processingStatus,
      now - leaseSeconds,
    );
}

function finishRun(database, processingStatus, terminalStatus, runId) {
  return database
    .prepare(
      `UPDATE paper_cases
       SET status = ?, active_run_id = NULL, lease_started_at = NULL
       WHERE id = 'paper-1' AND session_id = 'session-1'
         AND status = ? AND active_run_id = ?`,
    )
    .run(terminalStatus, processingStatus, runId);
}

function readLease(database) {
  return {
    ...database
    .prepare(
      `SELECT status, active_run_id AS activeRunId,
              CASE WHEN lease_started_at IS NULL THEN 0 ELSE 1 END AS hasLease
       FROM paper_cases WHERE id = 'paper-1'`,
    )
    .get(),
  };
}
