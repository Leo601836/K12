import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { validateEvidenceDocument } from "./methodology-evidence-integrity.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const workspaceRoot = path.resolve(path.dirname(scriptPath), "..");
const webRoot = path.join(workspaceRoot, "apps", "web");
const defaultRunPath = path.join(
  workspaceRoot,
  "data",
  "methodology",
  "analysis-runs",
  "codex-g3-math-sequences-20260727.json",
);

export function validateCodexAnalysisRun(run, evidenceDocument) {
  assertPlainObject(run, "run");
  if (run.runVersion !== "codex-three-agent-analysis-run-v2") {
    throw new Error("runVersion must be codex-three-agent-analysis-run-v2");
  }
  if (run.executionMode?.orchestrator !== "codex_desktop_subagents") {
    throw new Error("run must identify the Codex desktop subagent orchestrator");
  }
  if (run.executionMode?.externalLlmApiUsed !== false) {
    throw new Error("this importer only accepts the audited no-external-LLM Codex run");
  }
  if (run.scope?.coverageBoundary !== "one_node_canary_not_all_g3_math") {
    throw new Error("run must preserve its one-node coverage boundary");
  }

  const evidenceValidation = validateEvidenceDocument(evidenceDocument);
  if (!evidenceValidation.ok) {
    throw new Error(`evidence integrity failed: ${evidenceValidation.errors.join("; ")}`);
  }
  const packets = evidenceDocument.packets ?? evidenceDocument.evidencePackets;
  const packetById = new Map(packets.map((packet) => [packet.id, packet]));
  const data = run.d1Import;
  assertPlainObject(data, "run.d1Import");
  assertPlainObject(data.pipeline, "run.d1Import.pipeline");
  assertArray(data.agentRuns, "run.d1Import.agentRuns");
  assertArray(data.stateEvents, "run.d1Import.stateEvents");
  assertArray(data.evidenceLinks, "run.d1Import.evidenceLinks");
  assertArray(data.outputEvents, "run.d1Import.outputEvents");
  assertArray(data.discussionEvents, "run.d1Import.discussionEvents");
  assertArray(data.resolutionEvents, "run.d1Import.resolutionEvents");

  if (data.pipeline.decisionStatus !== "candidate_academic_review_required") {
    throw new Error("pipeline decision must remain candidate_academic_review_required");
  }
  assertDigest16(data.pipeline.inventorySnapshotHash, "pipeline.inventorySnapshotHash");
  assertTimestamp(data.pipeline.sourceObservedThrough, "pipeline.sourceObservedThrough");
  assertTimestamp(data.pipeline.windowStart, "pipeline.windowStart");
  assertTimestamp(data.pipeline.windowEnd, "pipeline.windowEnd");

  const roles = new Set(data.agentRuns.map((item) => item.agentRole));
  if (data.agentRuns.length !== 3 || roles.size !== 3) {
    throw new Error("exactly one extractor, fusion, and reviewer run is required");
  }
  for (const role of ["extractor", "fusion", "reviewer"]) {
    if (!roles.has(role)) throw new Error(`missing ${role} run`);
  }
  const reviewer = data.agentRuns.find((item) => item.agentRole === "reviewer");
  const primaryKeys = data.agentRuns
    .filter((item) => item.agentRole !== "reviewer")
    .map((item) => item.independenceKey);
  if (primaryKeys.includes(reviewer.independenceKey)) {
    throw new Error("reviewer independenceKey must differ from upstream agents");
  }
  const runIds = new Set();
  for (const item of data.agentRuns) {
    assertUniqueIdentifier(item.id, runIds, "agent run");
    assertDigest16(item.inputHash, `${item.id}.inputHash`);
    if (!item.modelProvider || !item.modelName) {
      throw new Error(`${item.id} must record model provider and name`);
    }
  }

  const evidenceIds = new Set();
  for (const link of data.evidenceLinks) {
    assertUniqueIdentifier(link.id, evidenceIds, "evidence link");
    const packet = packetById.get(link.packetId);
    if (!packet) throw new Error(`${link.id} references unknown packet ${link.packetId}`);
    if (link.observationSha256 !== packet.observationSha256) {
      throw new Error(`${link.id} observationSha256 differs from packet`);
    }
    if (link.evidenceDigest !== packet.observationSha256.slice(0, 16)) {
      throw new Error(`${link.id} evidenceDigest must be observationSha256 prefix`);
    }
    for (const field of [
      "inventoryEventId",
      "releaseId",
      "nodeId",
      "evidenceClass",
      "sourceTextSha256",
      "summarySha256",
      "rightsClass",
      "privacyClass",
      "authorizationBasis",
    ]) {
      if (link[field] !== packet[field]) {
        throw new Error(`${link.id}.${field} differs from packet`);
      }
    }
    if (link.authorized !== packet.authorized) {
      throw new Error(`${link.id}.authorized differs from packet`);
    }
    if (link.supportsMethodSteps !== packet.supportsMethodSteps) {
      throw new Error(`${link.id}.supportsMethodSteps differs from packet`);
    }
    assertTimestamp(link.sourceObservedAt, `${link.id}.sourceObservedAt`);
  }

  const outputIds = new Set();
  for (const output of data.outputEvents) {
    assertUniqueIdentifier(output.id, outputIds, "output event");
    if (output.decisionStatus !== "candidate_academic_review_required") {
      throw new Error(`${output.id} exceeds the candidate decision boundary`);
    }
    if (output.stylePolicy !== "method_structure_without_identity_or_voice_imitation") {
      throw new Error(`${output.id} has an invalid style policy`);
    }
    if (!output.evidenceLinkIds?.length) {
      throw new Error(`${output.id} must cite evidence`);
    }
    for (const evidenceId of output.evidenceLinkIds) {
      if (!evidenceIds.has(evidenceId)) {
        throw new Error(`${output.id} cites unknown evidence link ${evidenceId}`);
      }
    }
    assertTimestamp(output.producedAt, `${output.id}.producedAt`);
    assertBasisPoints(output.evidenceCoverageBps, `${output.id}.evidenceCoverageBps`);
    assertBasisPoints(output.confidenceBps, `${output.id}.confidenceBps`);
  }

  if (data.resolutionEvents.length !== 1) {
    throw new Error("exactly one final resolution event is required");
  }
  const resolution = data.resolutionEvents[0];
  if (!['consistent', 'resolved_after_discussion', 'unresolved'].includes(resolution.agreementStatus)) {
    throw new Error("invalid agreementStatus");
  }
  if (!['candidate_academic_review_required', 'human_review_required'].includes(resolution.finalStatus)) {
    throw new Error("invalid finalStatus");
  }
  if (resolution.productGateStatus === "publication_review_ready") {
    throw new Error("this Codex canary importer cannot mark publication_review_ready");
  }
  if (resolution.productGateStatus === "internal_preview" && resolution.evidenceGateStatus !== "ready") {
    throw new Error("internal preview requires an evidence-ready resolution");
  }
  if (resolution.finalStatus === "human_review_required" && resolution.productGateStatus !== "internal_preview") {
    throw new Error("this run must either remain blocked or explicitly use internal_preview");
  }
  if (resolution.agreementStatus === "resolved_after_discussion" && data.discussionEvents.length === 0) {
    throw new Error("resolved_after_discussion requires a recorded discussion");
  }
  assertTimestamp(resolution.createdAt, `${resolution.id}.createdAt`);

  return {
    packetCount: packetById.size,
    agentRunCount: data.agentRuns.length,
    evidenceLinkCount: data.evidenceLinks.length,
    outputEventCount: data.outputEvents.length,
    resolutionEventCount: data.resolutionEvents.length,
  };
}

export function buildCodexAnalysisImportSql(run) {
  const data = run.d1Import;
  const statements = [
    "-- Generated by scripts/methodology-import-codex-analysis-run.mjs.",
    "PRAGMA foreign_keys=ON;",
    "BEGIN IMMEDIATE;",
  ];
  const pipeline = data.pipeline;
  statements.push(
    insert("methodology_analysis_pipelines", [
      ["id", pipeline.id],
      ["pipeline_version", pipeline.pipelineVersion],
      ["subject", pipeline.subject],
      ["knowledge_graph_release_id", pipeline.knowledgeGraphReleaseId],
      ["teacher_scope_json", JSON.stringify(pipeline.teacherScope)],
      ["inventory_snapshot_hash", pipeline.inventorySnapshotHash],
      ["source_observed_through", epoch(pipeline.sourceObservedThrough)],
      ["window_start", epoch(pipeline.windowStart)],
      ["window_end", epoch(pipeline.windowEnd)],
      ["decision_status", pipeline.decisionStatus],
      ["created_at", epoch(pipeline.createdAt)],
    ]),
  );

  for (const item of data.agentRuns) {
    statements.push(
      insert("methodology_analysis_agent_runs", [
        ["id", item.id],
        ["pipeline_id", item.pipelineId],
        ["agent_role", item.agentRole],
        ["scope_key", item.scopeKey],
        ["agent_version", item.agentVersion],
        ["prompt_version", item.promptVersion],
        ["contract_version", item.contractVersion],
        ["model_provider", item.modelProvider],
        ["model_name", item.modelName],
        ["independence_key", item.independenceKey],
        ["input_hash", item.inputHash],
        ["temperature_milli", item.temperatureMilli],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  for (const item of data.stateEvents) {
    statements.push(
      insert("methodology_analysis_agent_state_events", [
        ["id", item.id],
        ["agent_run_id", item.agentRunId],
        ["state", item.state],
        ["detail_json", JSON.stringify(item.detail)],
        ["occurred_at", epoch(item.occurredAt)],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  for (const item of data.evidenceLinks) {
    const locatorReceipt = {
      source_url: item.sourceUrl,
      locator: item.sourceLocator,
      snapshot_mode: "digest_receipt_only",
      raw_artifact_retained: false,
      source_text_length: item.sourceTextLength,
      support_boundary: item.supportBoundary,
    };
    statements.push(
      insert("methodology_analysis_agent_evidence_links", [
        ["id", item.id],
        ["agent_run_id", item.agentRunId],
        ["release_id", item.releaseId],
        ["node_id", item.nodeId],
        ["inventory_event_id", item.inventoryEventId],
        ["content_id", null],
        ["evidence_class", item.evidenceClass],
        ["evidence_locator_json", JSON.stringify(locatorReceipt)],
        ["evidence_digest", item.evidenceDigest],
        ["supports_method_steps", item.supportsMethodSteps ? 1 : 0],
        ["rights_class", item.rightsClass],
        ["privacy_class", item.privacyClass],
        ["evidence_schema_version", "v2"],
        ["source_observed_at", epoch(item.sourceObservedAt)],
        ["source_text_sha256", item.sourceTextSha256],
        ["summary_sha256", item.summarySha256],
        ["observation_sha256", item.observationSha256],
        ["authorized", item.authorized ? 1 : 0],
        ["authorization_basis", item.authorizationBasis],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  for (const item of data.outputEvents) {
    statements.push(
      insert("methodology_analysis_agent_output_events", [
        ["id", item.id],
        ["agent_run_id", item.agentRunId],
        ["release_id", item.releaseId],
        ["node_id", item.nodeId],
        ["subject", item.subject],
        ["teacher_name", item.teacherName],
        ["output_kind", item.outputKind],
        ["payload_json", JSON.stringify(item.payload)],
        ["evidence_link_ids_json", JSON.stringify(item.evidenceLinkIds)],
        ["evidence_coverage_bps", item.evidenceCoverageBps],
        ["confidence_bps", item.confidenceBps],
        ["decision_status", item.decisionStatus],
        ["style_policy", item.stylePolicy],
        ["produced_at", epoch(item.producedAt)],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  for (const item of data.discussionEvents) {
    statements.push(
      insert("methodology_analysis_agent_discussion_events", [
        ["id", item.id],
        ["pipeline_id", item.pipelineId],
        ["reviewer_run_id", item.reviewerRunId],
        ["discussion_round", item.discussionRound],
        ["speaker_role", item.speakerRole],
        ["target_role", item.targetRole],
        ["disagreement_key", item.disagreementKey],
        ["message_json", JSON.stringify(item.message)],
        ["evidence_link_ids_json", JSON.stringify(item.evidenceLinkIds)],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  for (const item of data.resolutionEvents) {
    statements.push(
      insert("methodology_analysis_agent_resolution_events", [
        ["id", item.id],
        ["pipeline_id", item.pipelineId],
        ["reviewer_run_id", item.reviewerRunId],
        ["release_id", item.releaseId],
        ["node_id", item.nodeId],
        ["subject", item.subject],
        ["agreement_status", item.agreementStatus],
        ["resolution_json", JSON.stringify(item.resolution)],
        ["final_status", item.finalStatus],
        ["gate_schema_version", "v2"],
        ["evidence_gate_status", item.evidenceGateStatus],
        ["product_gate_status", item.productGateStatus],
        ["created_at", epoch(item.createdAt)],
      ]),
    );
  }
  statements.push("COMMIT;");
  return `${statements.join("\n")}\n`;
}

export function verifyImportedRun(database, run) {
  const data = run.d1Import;
  const pipeline = database
    .prepare(
      "SELECT inventory_snapshot_hash,decision_status FROM methodology_analysis_pipelines WHERE id=?",
    )
    .get(data.pipeline.id);
  if (
    pipeline?.inventory_snapshot_hash !== data.pipeline.inventorySnapshotHash
    || pipeline?.decision_status !== "candidate_academic_review_required"
  ) {
    throw new Error("imported pipeline does not match the run manifest");
  }
  for (const item of data.evidenceLinks) {
    const row = database
      .prepare(
        "SELECT observation_sha256,evidence_digest,evidence_schema_version FROM methodology_analysis_agent_evidence_links WHERE id=?",
      )
      .get(item.id);
    if (
      row?.observation_sha256 !== item.observationSha256
      || row?.evidence_digest !== item.evidenceDigest
      || row?.evidence_schema_version !== "v2"
    ) {
      throw new Error(`imported evidence mismatch: ${item.id}`);
    }
  }
  for (const item of data.resolutionEvents) {
    const row = database
      .prepare(
        "SELECT final_status,evidence_gate_status,product_gate_status FROM methodology_analysis_agent_resolution_events WHERE id=?",
      )
      .get(item.id);
    if (
      row?.final_status !== item.finalStatus
      || row?.evidence_gate_status !== item.evidenceGateStatus
      || row?.product_gate_status !== item.productGateStatus
    ) {
      throw new Error(`imported resolution mismatch: ${item.id}`);
    }
  }
  const violations = database.prepare("PRAGMA foreign_key_check").all();
  if (violations.length > 0) {
    throw new Error(`foreign key violations after import: ${violations.length}`);
  }
  return {
    pipelineId: data.pipeline.id,
    agentRuns: data.agentRuns.length,
    stateEvents: data.stateEvents.length,
    evidenceLinks: data.evidenceLinks.length,
    outputEvents: data.outputEvents.length,
    discussionEvents: data.discussionEvents.length,
    resolutionEvents: data.resolutionEvents.length,
  };
}

export async function main(argv = process.argv.slice(2)) {
  const inputPath = path.resolve(argumentValue(argv, "--input") ?? defaultRunPath);
  const outputPath = path.resolve(
    argumentValue(argv, "--output")
      ?? path.join(workspaceRoot, "tmp", "methodology-codex-analysis-import.sql"),
  );
  const shouldApply = argv.includes("--apply");
  for (const forbidden of ["--replace", "--delete", "--prune"] ) {
    if (argv.includes(forbidden)) throw new Error("analysis import is append-only");
  }
  const run = readJson(inputPath);
  const evidencePath = path.resolve(workspaceRoot, run.evidencePacketFile);
  const evidenceDocument = readJson(evidencePath);
  const validation = validateCodexAnalysisRun(run, evidenceDocument);
  const generatedSql = buildCodexAnalysisImportSql(run);
  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, generatedSql, "utf8");

  const result = {
    mode: "append-only",
    input: inputPath,
    evidence: evidencePath,
    output: outputPath,
    validation,
    applied: false,
  };
  if (!shouldApply) {
    console.log(JSON.stringify(result, null, 2));
    return result;
  }

  const before = findLocalD1Files();
  let backup = null;
  if (before.length === 1) {
    const backupDirectory = path.join(webRoot, "work", "backups");
    mkdirSync(backupDirectory, { recursive: true });
    backup = path.join(
      backupDirectory,
      `pre-methodology-analysis-${new Date().toISOString().replaceAll(":", "-")}.sqlite`,
    );
    copyFileSync(before[0], backup);
  }
  migrateLocalD1();
  const databaseFiles = findLocalD1Files();
  if (databaseFiles.length !== 1) {
    throw new Error(`cannot uniquely identify local D1 database: ${databaseFiles.length}`);
  }
  const database = new DatabaseSync(databaseFiles[0]);
  let verification;
  try {
    database.exec("PRAGMA busy_timeout=30000; PRAGMA foreign_keys=ON;");
    database.exec(generatedSql);
    verification = verifyImportedRun(database, run);
  } finally {
    database.close();
  }
  const applied = {
    ...result,
    applied: true,
    target: "local_d1",
    database: databaseFiles[0],
    backup,
    verification,
  };
  console.log(JSON.stringify(applied, null, 2));
  return applied;
}

function insert(table, fields) {
  const names = fields.map(([name]) => `\`${name}\``).join(",");
  const values = fields.map(([, value]) => sqlValue(value)).join(",");
  return `INSERT INTO \`${table}\` (${names}) VALUES (${values}) ON CONFLICT(id) DO NOTHING;`;
}

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`unsafe SQL integer: ${value}`);
    return String(value);
  }
  if (typeof value !== "string") throw new Error("SQL values must be strings, integers, or null");
  if (value.includes("\0")) throw new Error("SQL text value contains NUL");
  return `'${value.replaceAll("'", "''")}'`;
}

function epoch(value) {
  assertTimestamp(value, "timestamp");
  return Math.floor(new Date(value).getTime() / 1000);
}

function readJson(filePath) {
  if (!existsSync(filePath)) throw new Error(`missing JSON: ${filePath}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function argumentValue(argv, name) {
  const index = argv.indexOf(name);
  if (index < 0) return null;
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function assertArray(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
}

function assertTimestamp(value, label) {
  if (typeof value !== "string" || !Number.isFinite(new Date(value).getTime())) {
    throw new Error(`${label} must be an ISO timestamp`);
  }
}

function assertDigest16(value, label) {
  if (typeof value !== "string" || !/^[a-f0-9]{16}$/.test(value)) {
    throw new Error(`${label} must be a 16-character lowercase hex digest`);
  }
}

function assertBasisPoints(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 10000) {
    throw new Error(`${label} must be integer basis points`);
  }
}

function assertUniqueIdentifier(value, seen, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} id is required`);
  if (seen.has(value)) throw new Error(`duplicate ${label} id: ${value}`);
  seen.add(value);
}

function findLocalD1Files() {
  const directory = path.join(
    webRoot,
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")
    .map((name) => path.join(directory, name));
}

function migrateLocalD1() {
  const result = spawnSync(process.execPath, ["scripts/run-vinext.mjs", "migrate"], {
    cwd: webRoot,
    env: {
      ...process.env,
      WRANGLER_LOG_PATH:
        process.env.WRANGLER_LOG_PATH ?? path.join(webRoot, "work", "wrangler-logs"),
    },
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (path.resolve(process.argv[1] ?? "") === scriptPath) {
  main().catch((error) => {
    process.stderr.write(`${JSON.stringify({ ok: false, error: error.message })}\n`);
    process.exitCode = 1;
  });
}
