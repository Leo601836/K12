import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

import {
  buildCodexAnalysisImportSql,
  validateCodexAnalysisRun,
  verifyImportedRun,
} from "../../../scripts/methodology-import-codex-analysis-run.mjs";

const workspaceRoot = new URL("../../../", import.meta.url);
const webRoot = new URL("../", import.meta.url);

async function fixture() {
  const [run, evidence, migration0043, migration0045] = await Promise.all([
    readFile(
      new URL(
        "data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json",
        workspaceRoot,
      ),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL(
        "data/methodology/evidence/2026-07-27/g3-math-sequences-public-evidence.json",
        workspaceRoot,
      ),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL("drizzle/0043_methodology_multi_agent_analysis.sql", webRoot),
      "utf8",
    ),
    readFile(
      new URL(
        "drizzle/0045_methodology_analysis_evidence_and_gate_status.sql",
        webRoot,
      ),
      "utf8",
    ),
  ]);
  return {
    run,
    evidence,
    migration0043: migration0043.replaceAll("--> statement-breakpoint", ""),
    migration0045: migration0045.replaceAll("--> statement-breakpoint", ""),
  };
}

test("Codex v2 run imports idempotently with evidence-ready internal-preview gates", async () => {
  const { run, evidence, migration0043, migration0045 } = await fixture();
  assert.deepEqual(validateCodexAnalysisRun(run, evidence), {
    packetCount: 2,
    agentRunCount: 3,
    evidenceLinkCount: 2,
    outputEventCount: 4,
    resolutionEventCount: 1,
  });

  const database = new DatabaseSync(":memory:");
  try {
    database.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE knowledge_graph_releases (id TEXT PRIMARY KEY);
      CREATE TABLE knowledge_graph_release_nodes (
        release_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        PRIMARY KEY (release_id,node_id)
      );
      CREATE TABLE methodology_teacher_video_inventory_events (
        id TEXT PRIMARY KEY
      );
      CREATE TABLE methodology_content_items (id TEXT PRIMARY KEY);
      INSERT INTO knowledge_graph_releases VALUES
        ('kg-release-g3-gaokao-math-v1');
      INSERT INTO knowledge_graph_release_nodes VALUES
        ('kg-release-g3-gaokao-math-v1','g3-math-sequences');
      INSERT INTO methodology_teacher_video_inventory_events VALUES
        ('methodology-teacher-video-inventory-b4b8e3390bb99db10fa2'),
        ('methodology-teacher-video-inventory-28ee682a3a781f0f8a71');
    `);
    database.exec(migration0043);
    database.exec(migration0045);
    const sql = buildCodexAnalysisImportSql(run);
    database.exec(sql);
    database.exec(sql);

    assert.deepEqual(verifyImportedRun(database, run), {
      pipelineId:
        "methodology-analysis-pipeline-codex-g3-math-sequences-20260727",
      agentRuns: 3,
      stateEvents: 3,
      evidenceLinks: 2,
      outputEvents: 4,
      discussionEvents: 1,
      resolutionEvents: 1,
    });
    const counts = Object.fromEntries(
      [
        "methodology_analysis_pipelines",
        "methodology_analysis_agent_runs",
        "methodology_analysis_agent_state_events",
        "methodology_analysis_agent_evidence_links",
        "methodology_analysis_agent_output_events",
        "methodology_analysis_agent_discussion_events",
        "methodology_analysis_agent_resolution_events",
      ].map((table) => [
        table,
        database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count,
      ]),
    );
    assert.deepEqual(counts, {
      methodology_analysis_pipelines: 1,
      methodology_analysis_agent_runs: 3,
      methodology_analysis_agent_state_events: 3,
      methodology_analysis_agent_evidence_links: 2,
      methodology_analysis_agent_output_events: 4,
      methodology_analysis_agent_discussion_events: 1,
      methodology_analysis_agent_resolution_events: 1,
    });
    assert.deepEqual(
      {
        ...database
          .prepare(`
            SELECT agreement_status,final_status,evidence_gate_status,
                   product_gate_status
            FROM methodology_analysis_current_gate_statuses
          `)
          .get(),
      },
      {
        agreement_status: "resolved_after_discussion",
        final_status: "human_review_required",
        evidence_gate_status: "ready",
        product_gate_status: "internal_preview",
      },
    );
  } finally {
    database.close();
  }
});

test("Codex importer refuses publication promotion and evidence drift", async () => {
  const { run, evidence } = await fixture();
  const publication = structuredClone(run);
  publication.d1Import.resolutionEvents[0].productGateStatus =
    "publication_review_ready";
  assert.throws(
    () => validateCodexAnalysisRun(publication, evidence),
    /cannot mark publication_review_ready/,
  );

  const drift = structuredClone(run);
  drift.d1Import.evidenceLinks[0].summarySha256 = "a".repeat(64);
  assert.throws(
    () => validateCodexAnalysisRun(drift, evidence),
    /summarySha256 differs from packet/,
  );
});
