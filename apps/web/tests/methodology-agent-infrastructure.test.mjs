import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

import {
  CANDIDATE_STATUS,
  createMetadataEvidencePackets,
  methodReadyEvidenceCount,
  stableHash16,
  validateCandidateBoundary,
  validateEvidencePacket,
} from "../../../scripts/methodology-agents/contracts.mjs";
import { buildMethodologyAgentWorkPlan } from "../../../scripts/methodology-agent-work-plan.mjs";

const webRoot = new URL("../", import.meta.url);

test("metadata evidence cannot be promoted into concrete method steps", () => {
  const packets = createMetadataEvidencePackets({
    inventoryEvent: {
      id: "inventory-1",
      subjects: ["math"],
      canonical_url: "https://example.test/video",
      title: "函数单调性专题",
      observed_at: "2026-07-24T00:00:00Z",
    },
    matches: [
      {
        node_id: "g3-math-function-properties",
        matcher_version: "matcher-v1",
        match_type: "title_keyword",
        confidence_bps: 7000,
      },
    ],
  });
  assert.equal(packets.length, 2);
  assert.equal(methodReadyEvidenceCount(packets), 0);
  assert.ok(packets.every((packet) => packet.supportsMethodSteps === false));
  for (const packet of packets) validateEvidencePacket(packet);
  assert.throws(
    () =>
      validateEvidencePacket({
        ...packets[0],
        supportsMethodSteps: true,
      }),
    /metadata-only evidence/,
  );
  assert.throws(
    () =>
      validateEvidencePacket({
        ...packets[0],
        evidenceClass: "authorized_transcript_segment",
        supportsMethodSteps: true,
        rightsClass: "link_only",
      }),
    /authorized_analysis rights/,
  );
});

test("work plan enumerates every teacher-video assignment and exposes evidence gaps", () => {
  const inventory = [
    {
      id: "inventory-1",
      platform: "bilibili",
      native_content_id: "BV1",
      supplied_names: ["赵礼显"],
      subjects: ["math"],
      published_at: "2025-01-01T00:00:00Z",
    },
    {
      id: "inventory-2",
      platform: "bilibili",
      native_content_id: "BV2",
      supplied_names: ["董腾"],
      subjects: ["chinese"],
      published_at: "2024-01-01T00:00:00Z",
    },
  ];
  const matches = [
    {
      inventory_event_id: "inventory-1",
      subject: "math",
      node_id: "g3-math-functions",
    },
    {
      inventory_event_id: "inventory-2",
      subject: "chinese",
      node_id: "g3-chinese-root",
    },
  ];
  const plan = buildMethodologyAgentWorkPlan({
    inventory,
    matches,
    generatedAt: "2026-07-24T00:00:00Z",
  });
  assert.equal(plan.inventory_events, 2);
  assert.equal(plan.subject_teacher_assignments, 2);
  assert.equal(plan.partitions.length, 2);
  assert.equal(plan.method_ready_inventory_events, 0);
  assert.equal(plan.metadata_only_inventory_events, 2);
  assert.match(plan.evidence_gap, /不能据此虚构/);
  assert.equal(plan.inventory_snapshot_hash.length, 16);
});

test("work plan rejects unauthorized or foreign method-ready evidence", () => {
  const inventory = [{
    id: "inventory-1", platform: "bilibili", native_content_id: "BV1",
    supplied_names: ["教师甲"], subjects: ["math"],
    published_at: "2025-01-01T00:00:00Z",
  }];
  const evidencePackets = [
    {
      id: "e1", inventoryEventId: "inventory-1",
      evidenceClass: "authorized_transcript_segment",
      supportsMethodSteps: true, authorized: true,
      rightsBasis: "user_provided_authorized", rightsClass: "link_only",
    },
    {
      id: "e2", inventoryEventId: "inventory-foreign",
      evidenceClass: "public_description", supportsMethodSteps: true,
    },
  ];
  const plan = buildMethodologyAgentWorkPlan({
    inventory, matches: [], evidencePackets,
    generatedAt: "2026-07-26T00:00:00Z",
  });
  assert.equal(plan.method_ready_inventory_events, 0);
});

test("candidate boundary rejects automatic approval", () => {
  assert.equal(
    validateCandidateBoundary({ status: CANDIDATE_STATUS }).status,
    CANDIDATE_STATUS,
  );
  assert.throws(
    () =>
      validateCandidateBoundary({
        status: CANDIDATE_STATUS,
        approved: true,
      }),
    /cannot auto-approve/,
  );
  assert.equal(stableHash16({ b: 2, a: 1 }), stableHash16({ a: 1, b: 2 }));
});

test("0043 persists three independent roles, discussions, and candidate-only resolutions", async () => {
  const migration = (
    await readFile(
      new URL("drizzle/0043_methodology_multi_agent_analysis.sql", webRoot),
      "utf8",
    )
  ).replaceAll("--> statement-breakpoint", "");
  const schema = await readFile(new URL("db/schema.ts", webRoot), "utf8");
  for (const symbol of [
    "methodologyAnalysisPipelines",
    "methodologyAnalysisAgentRuns",
    "methodologyAnalysisAgentStateEvents",
    "methodologyAnalysisAgentEvidenceLinks",
    "methodologyAnalysisAgentOutputEvents",
    "methodologyAnalysisAgentDiscussionEvents",
    "methodologyAnalysisAgentResolutionEvents",
  ]) {
    assert.match(schema, new RegExp(`export const ${symbol}`));
  }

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
      INSERT INTO knowledge_graph_releases VALUES ('release');
      INSERT INTO knowledge_graph_release_nodes VALUES ('release','node');
      INSERT INTO methodology_teacher_video_inventory_events VALUES ('inventory');
    `);
    database.exec(migration);
    database.exec(`
      INSERT INTO methodology_analysis_pipelines
      (id,pipeline_version,subject,knowledge_graph_release_id,teacher_scope_json,
       inventory_snapshot_hash,source_observed_through,window_start,window_end)
      VALUES ('pipeline','v1','math','release','["赵礼显"]',
       '1111111111111111',100,1,100);
      INSERT INTO methodology_analysis_agent_runs
      (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
       contract_version,model_provider,model_name,independence_key,input_hash)
      VALUES
      ('extractor','pipeline','extractor','赵礼显','v1','v1','v1',
       'test','model','primary','2222222222222222'),
      ('fusion','pipeline','fusion','math:node','v1','v1','v1',
       'test','model','primary','3333333333333333');
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_runs
          (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
           contract_version,model_provider,model_name,independence_key,input_hash)
          VALUES ('reviewer-bad','pipeline','reviewer','math:node','v1','v1','v1',
           'test','model','primary','4444444444444444');
        `),
      /reviewer independence_key/,
    );
    database.exec(`
      INSERT INTO methodology_analysis_agent_runs
      (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
       contract_version,model_provider,model_name,independence_key,input_hash)
      VALUES ('reviewer','pipeline','reviewer','math:node','v1','v1','v1',
       'test','model','independent','4444444444444444');
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_runs
          (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
           contract_version,model_provider,model_name,independence_key,input_hash)
          VALUES ('extractor-after-reviewer','pipeline','extractor','second-teacher',
           'v1','v1','v1','test','model','independent','4545454545454545');
        `),
      /extractor and fusion independence_key/,
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_digest,supports_method_steps,rights_class)
          VALUES ('bad-evidence','extractor','release','node','inventory',
           'public_title','5555555555555555',1,'link_only');
        `),
      /CHECK constraint failed/,
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_digest,supports_method_steps,rights_class)
          VALUES ('bad-restricted-evidence','extractor','release','node','inventory',
           'authorized_transcript_segment','5656565656565656',1,'link_only');
        `),
      /restricted method evidence requires authorized_analysis rights/,
    );
    database.exec(`
      INSERT INTO methodology_analysis_agent_evidence_links
      (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
       evidence_digest,supports_method_steps,rights_class)
      VALUES ('evidence','extractor','release','node','inventory',
       'public_title','5555555555555555',0,'link_only');
      INSERT INTO methodology_analysis_agent_output_events
      (id,agent_run_id,release_id,node_id,subject,teacher_name,output_kind,
       payload_json,evidence_link_ids_json,evidence_coverage_bps,confidence_bps,
       produced_at)
      VALUES ('output','extractor','release','node','math','赵礼显',
       'video_extraction','{}','["evidence"]',1000,1000,100);
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_resolution_events
          (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
           agreement_status,resolution_json,final_status)
          VALUES ('resolution-early','pipeline','reviewer','release','node','math',
           'resolved_after_discussion','{}','candidate_academic_review_required');
        `),
      /requires discussion evidence/,
    );
    database.exec(`
      INSERT INTO methodology_analysis_agent_discussion_events
      (id,pipeline_id,reviewer_run_id,discussion_round,speaker_role,target_role,
       disagreement_key,message_json)
      VALUES ('discussion','pipeline','reviewer',1,'reviewer','extractor',
       'steps','{}');
      INSERT INTO methodology_analysis_agent_resolution_events
      (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
       agreement_status,resolution_json,final_status)
      VALUES ('resolution','pipeline','reviewer','release','node','math',
       'resolved_after_discussion','{}','candidate_academic_review_required');
    `);
    assert.throws(
      () =>
        database.exec(
          "UPDATE methodology_analysis_agent_output_events SET payload_json='{\"x\":1}' WHERE id='output'",
        ),
      /append-only/,
    );
  } finally {
    database.close();
  }
});

test("0045 preserves v1 rows and separates v2 evidence and product gates", async () => {
  const [migration0043, migration0045, schema] = await Promise.all([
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
    readFile(new URL("db/schema.ts", webRoot), "utf8"),
  ]);
  const legacyMigration = migration0043.replaceAll(
    "--> statement-breakpoint",
    "",
  );
  const gateMigration = migration0045.replaceAll(
    "--> statement-breakpoint",
    "",
  );

  for (const field of [
    "evidenceSchemaVersion",
    "sourceObservedAt",
    "sourceTextSha256",
    "summarySha256",
    "observationSha256",
    "authorizationBasis",
    "evidenceGateStatus",
    "productGateStatus",
  ]) {
    assert.match(schema, new RegExp(`\\b${field}\\b`));
  }
  assert.match(schema, /public_non_personal_learning_content/);
  assert.match(gateMigration, /methodology_analysis_current_gate_statuses/);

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
      INSERT INTO knowledge_graph_releases VALUES ('release');
      INSERT INTO knowledge_graph_release_nodes VALUES ('release','node');
      INSERT INTO methodology_teacher_video_inventory_events VALUES ('inventory');
    `);
    database.exec(legacyMigration);
    database.exec(`
      INSERT INTO methodology_analysis_pipelines
      (id,pipeline_version,subject,knowledge_graph_release_id,teacher_scope_json,
       inventory_snapshot_hash,source_observed_through,window_start,window_end)
      VALUES ('pipeline','v1','math','release','["赵礼显"]',
       '1111111111111111',100,1,100);
      INSERT INTO methodology_analysis_agent_runs
      (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
       contract_version,model_provider,model_name,independence_key,input_hash)
      VALUES
      ('extractor','pipeline','extractor','赵礼显','v1','v1','v1',
       'test','model','primary','2222222222222222'),
      ('fusion','pipeline','fusion','math:node','v1','v1','v1',
       'test','model','primary','3333333333333333'),
      ('reviewer','pipeline','reviewer','math:node','v1','v1','v1',
       'test','model','independent','4444444444444444');
      INSERT INTO methodology_analysis_agent_evidence_links
      (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
       evidence_digest,supports_method_steps,rights_class,created_at)
      VALUES ('legacy-evidence','extractor','release','node','inventory',
       'public_title','5555555555555555',0,'link_only',10);
      INSERT INTO methodology_analysis_agent_resolution_events
      (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
       agreement_status,resolution_json,final_status,created_at)
      VALUES ('legacy-resolution','pipeline','reviewer','release','node','math',
       'consistent','{}','candidate_academic_review_required',10);
    `);

    database.exec(gateMigration);

    assert.deepEqual(
      { ...database.prepare(`
        SELECT evidence_schema_version,source_observed_at,observation_sha256,
               privacy_class
        FROM methodology_analysis_agent_evidence_links
        WHERE id='legacy-evidence'
      `).get() },
      {
        evidence_schema_version: "legacy_v1",
        source_observed_at: null,
        observation_sha256: null,
        privacy_class: "public_creator_metadata_only",
      },
    );
    assert.deepEqual(
      { ...database.prepare(`
        SELECT gate_schema_version,evidence_gate_status,product_gate_status,
               final_status
        FROM methodology_analysis_agent_resolution_events
        WHERE id='legacy-resolution'
      `).get() },
      {
        gate_schema_version: "legacy_v1",
        evidence_gate_status: "legacy_unverified",
        product_gate_status: "blocked",
        final_status: "candidate_academic_review_required",
      },
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_digest,supports_method_steps,rights_class,privacy_class)
          VALUES ('missing-v2-fields','extractor','release','node','inventory',
           'public_description','6666666666666666',1,'link_only',
           'public_non_personal_learning_content');
        `),
      /v2 evidence requires source receipt, observed_at, full sha256 digests, authorization, and basis/,
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_locator_json,evidence_digest,supports_method_steps,
           rights_class,privacy_class,source_observed_at,source_text_sha256,
           summary_sha256,observation_sha256,authorized,authorization_basis)
          VALUES ('bad-v2-rights','extractor','release','node','inventory',
           'public_description','{"source_url":"https://example.test/video","locator":{"kind":"description_field"},"snapshot_mode":"digest_receipt_only","raw_artifact_retained":false}',
           'dddddddddddddddd',1,'link_only',
           'public_non_personal_learning_content',100,
           '${"a".repeat(64)}','${"b".repeat(64)}','${"d".repeat(64)}',1,
           'explicit_authorization');
        `),
      /CHECK constraint failed/,
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_locator_json,evidence_digest,supports_method_steps,
           rights_class,privacy_class,source_observed_at,source_text_sha256,
           summary_sha256,observation_sha256,authorized,authorization_basis)
          VALUES ('bad-v2-retained-artifact','extractor','release','node',
           'inventory','public_description',
           '{"source_url":"https://example.test/video","locator":{"kind":"description_field"},"snapshot_mode":"digest_receipt_only","raw_artifact_retained":true}',
           'eeeeeeeeeeeeeeee',1,'link_only',
           'public_non_personal_learning_content',100,
           '${"a".repeat(64)}','${"b".repeat(64)}','${"e".repeat(64)}',0,
           'public_link_minimal_factual_abstraction');
        `),
      /v2 evidence requires source receipt/,
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_evidence_links
          (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
           evidence_locator_json,evidence_digest,supports_method_steps,
           rights_class,privacy_class,source_observed_at,source_text_sha256,
           summary_sha256,observation_sha256,authorized,authorization_basis)
          VALUES ('bad-v2-public-privacy','extractor','release','node',
           'inventory','public_description',
           '{"source_url":"https://example.test/video","locator":{"kind":"description_field"},"snapshot_mode":"digest_receipt_only","raw_artifact_retained":false}',
           'ffffffffffffffff',1,'link_only','public_creator_metadata_only',100,
           '${"a".repeat(64)}','${"b".repeat(64)}','${"f".repeat(64)}',0,
           'public_link_minimal_factual_abstraction');
        `),
      /CHECK constraint failed/,
    );

    database.exec(`
      INSERT INTO methodology_analysis_agent_evidence_links
      (id,agent_run_id,release_id,node_id,inventory_event_id,evidence_class,
       evidence_locator_json,evidence_digest,supports_method_steps,
       rights_class,privacy_class,source_observed_at,source_text_sha256,
       summary_sha256,observation_sha256,authorized,authorization_basis,
       created_at)
      VALUES ('evidence-v2','extractor','release','node','inventory',
       'public_description','{"source_url":"https://example.test/video","locator":{"kind":"description_field"},"snapshot_mode":"digest_receipt_only","raw_artifact_retained":false}',
       'cccccccccccccccc',1,'link_only',
       'public_non_personal_learning_content',100,
       '${"a".repeat(64)}','${"b".repeat(64)}','${"c".repeat(64)}',0,
       'public_link_minimal_factual_abstraction',20);
      INSERT INTO methodology_analysis_agent_output_events
      (id,agent_run_id,release_id,node_id,subject,teacher_name,output_kind,
       payload_json,evidence_link_ids_json,evidence_coverage_bps,confidence_bps,
       produced_at)
      VALUES ('output-v2','extractor','release','node','math','赵礼显',
       'video_extraction','{}','["evidence-v2"]',10000,6000,20);
      INSERT INTO methodology_analysis_agent_discussion_events
      (id,pipeline_id,reviewer_run_id,discussion_round,speaker_role,target_role,
       disagreement_key,message_json)
      VALUES ('discussion-v2','pipeline','reviewer',1,'reviewer','fusion',
       'evidence_gate','{}');
      INSERT INTO methodology_analysis_agent_resolution_events
      (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
       agreement_status,resolution_json,final_status,gate_schema_version,
       evidence_gate_status,product_gate_status,created_at)
      VALUES ('resolved-human','pipeline','reviewer','release','node','math',
       'resolved_after_discussion','{}','human_review_required','v2',
       'blocked','blocked',20);
    `);

    assert.deepEqual(
      { ...database.prepare(`
        SELECT agreement_status,final_status,evidence_gate_status,
               product_gate_status
        FROM methodology_analysis_agent_resolution_events
        WHERE id='resolved-human'
      `).get() },
      {
        agreement_status: "resolved_after_discussion",
        final_status: "human_review_required",
        evidence_gate_status: "blocked",
        product_gate_status: "blocked",
      },
    );

    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_resolution_events
          (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
           agreement_status,resolution_json,final_status,gate_schema_version,
           evidence_gate_status,product_gate_status,created_at)
          VALUES ('candidate-pending','pipeline','reviewer','release','node','math',
           'consistent','{}','candidate_academic_review_required','v2',
           'pending','blocked',30);
        `),
      /CHECK constraint failed/,
    );

    database.exec(`
      INSERT INTO methodology_analysis_agent_resolution_events
      (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
       agreement_status,resolution_json,final_status,gate_schema_version,
       evidence_gate_status,product_gate_status,created_at)
      VALUES ('candidate-ready','pipeline','reviewer','release','node','math',
       'consistent','{}','candidate_academic_review_required','v2',
       'ready','publication_review_ready',40);
    `);
    assert.equal(
      database.prepare(`
        SELECT id FROM methodology_analysis_current_gate_statuses
        WHERE pipeline_id='pipeline' AND release_id='release' AND node_id='node'
      `).get().id,
      "candidate-ready",
    );

    database.exec(`
      INSERT INTO methodology_analysis_pipelines
      (id,pipeline_version,subject,knowledge_graph_release_id,teacher_scope_json,
       inventory_snapshot_hash,source_observed_through,window_start,window_end)
      VALUES ('pipeline-empty','v2','math','release','["教师乙"]',
       '7777777777777777',100,1,100);
      INSERT INTO methodology_analysis_agent_runs
      (id,pipeline_id,agent_role,scope_key,agent_version,prompt_version,
       contract_version,model_provider,model_name,independence_key,input_hash)
      VALUES ('reviewer-empty','pipeline-empty','reviewer','math:node','v2','v2',
       'v2','test','model','independent-empty','8888888888888888');
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO methodology_analysis_agent_resolution_events
          (id,pipeline_id,reviewer_run_id,release_id,node_id,subject,
           agreement_status,resolution_json,final_status,gate_schema_version,
           evidence_gate_status,product_gate_status,created_at)
          VALUES ('candidate-without-evidence','pipeline-empty','reviewer-empty',
           'release','node','math','consistent','{}',
           'candidate_academic_review_required','v2','ready','blocked',50);
        `),
      /evidence-ready gate requires v2 method-supporting evidence/,
    );

    assert.throws(
      () =>
        database.exec(`
          UPDATE methodology_analysis_agent_evidence_links
          SET summary_sha256='${"e".repeat(64)}'
          WHERE id='evidence-v2';
        `),
      /append-only/,
    );
    assert.throws(
      () =>
        database.exec(`
          UPDATE methodology_analysis_agent_resolution_events
          SET product_gate_status='blocked'
          WHERE id='candidate-ready';
        `),
      /append-only/,
    );
  } finally {
    database.close();
  }
});
