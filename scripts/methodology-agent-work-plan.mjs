import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  METHOD_STEP_EVIDENCE_CLASSES,
  METHODOLOGY_AGENT_PIPELINE_VERSION,
  SUBJECTS,
  canonicalJson,
  stableHash16,
} from "./methodology-agents/contracts.mjs";

const workspaceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const inventoryRoot = path.join(
  workspaceRoot,
  "data",
  "methodology",
  "teacher-videos",
  "runs",
);
const currentMatchesPath = path.join(
  workspaceRoot,
  "data",
  "knowledge-graph",
  "generated",
  "g3-all-subjects-methodology-matches.jsonl",
);

async function walkInventoryFiles(root = inventoryRoot) {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(entryPath);
      else if (
        entry.isFile()
        && entry.name === "bilibili-inventory.jsonl"
      ) {
        files.push(entryPath);
      }
    }
  }
  await walk(root);
  return files.sort();
}

async function readJsonl(filePath) {
  return (await readFile(filePath, "utf8"))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(
          `${filePath}:${index + 1} is not valid JSON: ${error.message}`,
        );
      }
    });
}

export async function loadMethodologyAgentInventory() {
  const byId = new Map();
  for (const filePath of await walkInventoryFiles()) {
    for (const row of await readJsonl(filePath)) {
      const previous = byId.get(row.id);
      if (previous && canonicalJson(previous) !== canonicalJson(row)) {
        throw new Error(`inventory event ${row.id} has conflicting payloads`);
      }
      byId.set(row.id, row);
    }
  }
  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
}

export async function loadCurrentMethodologyMatches() {
  return readJsonl(currentMatchesPath);
}

function authorizedEvidenceIndex(evidencePackets = []) {
  const index = new Map();
  for (const packet of evidencePackets) {
    const evidenceClass = packet.evidenceClass ?? packet.evidence_class ?? packet.type;
    const inventoryEventId = packet.inventoryEventId ?? packet.inventory_event_id;
    const authorizationRequired = new Set([
      "authorized_transcript",
      "authorized_transcript_segment",
      "human_annotation",
    ]);
    const allowedRightsBases = new Set([
      "creator_authorized",
      "licensed",
      "platform_public_authorized",
      "user_provided_authorized",
    ]);
    const authorized = !authorizationRequired.has(evidenceClass)
      || (packet.authorized === true
        && allowedRightsBases.has(packet.rightsBasis ?? packet.rights_basis)
        && (packet.rightsClass ?? packet.rights_class) === "authorized_analysis");
    if (
      (packet.supportsMethodSteps ?? packet.supports_method_steps) !== true
      || !METHOD_STEP_EVIDENCE_CLASSES.has(evidenceClass)
      || !inventoryEventId
      || !authorized
    ) {
      continue;
    }
    const eventId = inventoryEventId;
    const existing = index.get(eventId) ?? [];
    existing.push(packet);
    index.set(eventId, existing);
  }
  return index;
}

function range(values) {
  const sorted = values.filter(Boolean).sort();
  return {
    oldest: sorted[0] ?? null,
    newest: sorted.at(-1) ?? null,
  };
}

export function buildMethodologyAgentWorkPlan({
  inventory,
  matches,
  evidencePackets = [],
  generatedAt = new Date().toISOString(),
}) {
  const inventoryIds = new Set(inventory.map((row) => row.id));
  const matchesByInventorySubject = new Map();
  for (const match of matches) {
    if (!inventoryIds.has(match.inventory_event_id)) continue;
    const key = `${match.inventory_event_id}\0${match.subject}`;
    const rows = matchesByInventorySubject.get(key) ?? [];
    rows.push(match);
    matchesByInventorySubject.set(key, rows);
  }
  const methodEvidence = authorizedEvidenceIndex(evidencePackets);
  for (const eventId of methodEvidence.keys()) {
    if (!inventoryIds.has(eventId)) methodEvidence.delete(eventId);
  }
  const partitions = new Map();
  for (const row of inventory) {
    for (const subject of row.subjects ?? []) {
      if (!SUBJECTS.includes(subject)) continue;
      const suppliedNames =
        row.supplied_names?.length > 0
          ? row.supplied_names
          : [row.supplied_name ?? row.resolved_display_name];
      for (const teacher of suppliedNames.filter(Boolean)) {
        const key = `${subject}\0${teacher}`;
        const partition =
          partitions.get(key)
          ?? {
            subject,
            teacher,
            inventoryEventIds: new Set(),
            nativeContentIds: new Set(),
            currentMatchEvents: 0,
            matchedNodeIds: new Set(),
            methodReadyInventoryEventIds: new Set(),
            publishedAt: [],
          };
        partition.inventoryEventIds.add(row.id);
        partition.nativeContentIds.add(row.native_content_id);
        const currentMatches =
          matchesByInventorySubject.get(`${row.id}\0${subject}`) ?? [];
        partition.currentMatchEvents += currentMatches.length;
        for (const match of currentMatches) {
          partition.matchedNodeIds.add(match.node_id);
        }
        if (methodEvidence.has(row.id)) {
          partition.methodReadyInventoryEventIds.add(row.id);
        }
        partition.publishedAt.push(row.published_at);
        partitions.set(key, partition);
      }
    }
  }

  const rows = [...partitions.values()]
    .map((partition) => {
      const dates = range(partition.publishedAt);
      return {
        subject: partition.subject,
        teacher: partition.teacher,
        inventory_events: partition.inventoryEventIds.size,
        unique_native_content_ids: partition.nativeContentIds.size,
        current_match_events: partition.currentMatchEvents,
        matched_nodes: partition.matchedNodeIds.size,
        method_ready_inventory_events:
          partition.methodReadyInventoryEventIds.size,
        metadata_only_inventory_events:
          partition.inventoryEventIds.size
          - partition.methodReadyInventoryEventIds.size,
        oldest_published_at: dates.oldest,
        newest_published_at: dates.newest,
        output_status: "candidate_academic_review_required",
      };
    })
    .sort(
      (left, right) =>
        SUBJECTS.indexOf(left.subject) - SUBJECTS.indexOf(right.subject)
        || left.teacher.localeCompare(right.teacher, "zh-CN"),
    );

  const subjectAssignments = rows.reduce(
    (sum, partition) => sum + partition.inventory_events,
    0,
  );
  const methodReadyEventIds = new Set(methodEvidence.keys());
  const published = range(inventory.map((row) => row.published_at));
  const planCore = {
    pipeline_version: METHODOLOGY_AGENT_PIPELINE_VERSION,
    inventory_events: inventory.length,
    subject_teacher_assignments: subjectAssignments,
    unique_native_content_ids: new Set(
      inventory.map((row) => `${row.platform}\0${row.native_content_id}`),
    ).size,
    current_match_events: matches.filter((match) =>
      inventoryIds.has(match.inventory_event_id)
    ).length,
    teachers: new Set(
      inventory.flatMap(
        (row) =>
          row.supplied_names
          ?? [row.supplied_name ?? row.resolved_display_name],
      ),
    ).size,
    subjects: new Set(inventory.flatMap((row) => row.subjects ?? [])).size,
    method_ready_inventory_events: methodReadyEventIds.size,
    metadata_only_inventory_events:
      inventory.length
      - [...inventoryIds].filter((id) => methodReadyEventIds.has(id)).length,
    oldest_published_at: published.oldest,
    newest_published_at: published.newest,
    partitions: rows,
  };
  return {
    ...planCore,
    inventory_snapshot_hash: stableHash16(planCore),
    generated_at: generatedAt,
    execution_policy: {
      extractor: "per_subject_per_teacher_per_video",
      fusion: "per_subject_per_knowledge_node",
      reviewer: "independent_raw_evidence_then_compare",
      disagreement:
        "bounded_discussion_then_human_review_if_unresolved",
      recommendation_gate: "academic_rights_privacy_review_required",
      style_policy:
        "method_structure_without_identity_or_voice_imitation",
    },
    evidence_gap:
      methodReadyEventIds.size === 0
        ? "当前正式教师视频清单只有公开元数据与知识点候选匹配，不能据此虚构具体讲法或方法步骤；需另行提供获授权字幕、公开分P/简介或人工教研标注。"
        : null,
  };
}

function parseArgs(argv) {
  const args = { output: null, evidenceFile: null };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--output") args.output = argv[++index];
    else if (argv[index] === "--evidence-file") args.evidenceFile = argv[++index];
    else throw new Error(`unknown argument: ${argv[index]}`);
  }
  return args;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const [inventory, matches, evidencePackets] = await Promise.all([
    loadMethodologyAgentInventory(),
    loadCurrentMethodologyMatches(),
    args.evidenceFile ? readJsonl(path.resolve(args.evidenceFile)) : [],
  ]);
  const plan = buildMethodologyAgentWorkPlan({
    inventory,
    matches,
    evidencePackets,
  });
  const serialized = `${JSON.stringify(plan, null, 2)}\n`;
  if (args.output) {
    await writeFile(path.resolve(args.output), serialized, "utf8");
  } else {
    process.stdout.write(serialized);
  }
  return plan;
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  await main();
}
