import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HUMAN_REVIEW_STATUS,
  METHODOLOGY_AGENT_CONTRACT_VERSION,
  METHODOLOGY_AGENT_PIPELINE_VERSION,
  STYLE_POLICY,
  SUBJECTS,
  stableHash16,
  stableId,
} from "./methodology-agents/contracts.mjs";
import {
  EXTRACTOR_AGENT_VERSION,
  runExtractorAgent,
  validateExtractorResult,
} from "./methodology-agents/extractor-agent.mjs";
import {
  FUSION_AGENT_VERSION,
  runFusionAgent,
  validateFusionResult,
} from "./methodology-agents/fusion-agent.mjs";
import {
  REVIEWER_AGENT_VERSION,
  runReviewerAgent,
} from "./methodology-agents/reviewer-agent.mjs";
import {
  createMethodologyAgentGenerator,
  methodologyAgentProviderConfig,
} from "./methodology-agents/model-adapter.mjs";

export const METHODOLOGY_PIPELINE_INPUT_VERSION =
  "methodology-agent-pipeline-input-v1";

const METHOD_SUPPORTING_TYPES = new Set([
  "authorized_transcript",
  "authorized_transcript_segment",
  "human_annotation",
  "public_chapter",
  "public_description",
  "public_part",
  "public_part_metadata",
]);
const AUTHORIZED_TRANSCRIPT_TYPES = new Set([
  "authorized_transcript",
  "authorized_transcript_segment",
]);
const AUTHORIZATION_REQUIRED_TYPES = new Set([
  ...AUTHORIZED_TRANSCRIPT_TYPES,
  "human_annotation",
]);
const AUTHORIZED_TRANSCRIPT_RIGHTS = new Set([
  "creator_authorized",
  "licensed",
  "platform_public_authorized",
  "user_provided_authorized",
]);

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function suppliedTeacherName(teacher) {
  if (typeof teacher === "string") return teacher.trim();
  if (!isRecord(teacher)) return "";
  return String(
    teacher.suppliedName
    ?? teacher.supplied_name
    ?? teacher.name
    ?? "",
  ).trim();
}

function evidenceType(packet) {
  return String(packet.type ?? packet.evidenceClass ?? "").trim();
}

function evidenceInventoryId(packet) {
  return String(
    packet.inventory_event_id
    ?? packet.inventoryEventId
    ?? "",
  ).trim();
}

function evidenceText(packet) {
  if (typeof packet.text === "string" && packet.text.trim()) return packet.text;
  if (typeof packet.summary === "string" && packet.summary.trim()) {
    return packet.summary;
  }
  const locator = packet.locator ?? packet.evidenceLocator;
  if (!isRecord(locator)) return "";
  for (const field of ["text", "summary", "title", "chapter", "annotation"]) {
    if (typeof locator[field] === "string" && locator[field].trim()) {
      return locator[field];
    }
  }
  return "";
}

export function supportsMethodSteps(packet) {
  if (!isRecord(packet)) return false;
  const supportFlag =
    packet.supports_method_steps === true
    || packet.supportsMethodSteps === true;
  const type = evidenceType(packet);
  if (!supportFlag || !METHOD_SUPPORTING_TYPES.has(type)) return false;
  if (!AUTHORIZATION_REQUIRED_TYPES.has(type)) return true;
  return packet.authorized === true
    && AUTHORIZED_TRANSCRIPT_RIGHTS.has(
      packet.rights_basis ?? packet.rightsBasis,
    )
    && (packet.rights_class ?? packet.rightsClass) === "authorized_analysis";
}

function normalizeEvidencePacket(packet) {
  const type = evidenceType(packet);
  return {
    ...structuredClone(packet),
    id: nonEmptyString(packet.id, "evidence packet id"),
    inventory_event_id: nonEmptyString(
      evidenceInventoryId(packet),
      "evidence packet inventory event id",
    ),
    type,
    text: evidenceText(packet),
    source_url: packet.source_url ?? packet.sourceUrl ?? null,
    supports_method_steps: supportsMethodSteps(packet),
    authorized: packet.authorized === true,
    rights_basis: packet.rights_basis ?? packet.rightsBasis ?? null,
    rights_class: packet.rights_class ?? packet.rightsClass ?? null,
  };
}

function uniqueKnowledgeNodes(input) {
  const nodes = [
    input.knowledgeNode,
    ...(Array.isArray(input.knowledgeNodes) ? input.knowledgeNodes : []),
  ];
  const byId = new Map();
  for (const node of nodes) {
    if (!isRecord(node)) throw new TypeError("knowledge nodes must be objects");
    const id = nonEmptyString(
      node.id ?? node.node_id,
      "knowledge node id",
    );
    const normalized = {
      ...structuredClone(node),
      id,
      title: nonEmptyString(
        node.title ?? node.name,
        `knowledge node ${id} title`,
      ),
    };
    const previous = byId.get(id);
    if (
      previous
      && stableHash16(previous) !== stableHash16(normalized)
    ) {
      throw new TypeError(`knowledge node ${id} has conflicting payloads`);
    }
    byId.set(id, normalized);
  }
  return [...byId.values()];
}

export function normalizeMethodologyPipelineInput(input) {
  if (!isRecord(input)) throw new TypeError("pipeline input must be an object");
  const subject = nonEmptyString(input.subject, "input.subject");
  if (!SUBJECTS.includes(subject)) {
    throw new TypeError(`input.subject is not supported: ${subject}`);
  }
  if (!isRecord(input.knowledgeNode)) {
    throw new TypeError("input.knowledgeNode must be an object");
  }
  if (!Array.isArray(input.teachers) || input.teachers.length === 0) {
    throw new TypeError("input.teachers must contain at least one teacher batch");
  }
  const knowledgeNodes = uniqueKnowledgeNodes(input);
  const knowledgeNode = knowledgeNodes.find(
    (node) =>
      node.id === (input.knowledgeNode.id ?? input.knowledgeNode.node_id),
  );
  const teacherNames = new Set();
  const teachers = input.teachers.map((batch, batchIndex) => {
    if (!isRecord(batch)) {
      throw new TypeError(`input.teachers[${batchIndex}] must be an object`);
    }
    const teacher = batch.teacher ?? batch.suppliedName ?? batch.supplied_name;
    const name = nonEmptyString(
      suppliedTeacherName(teacher),
      `input.teachers[${batchIndex}].teacher supplied name`,
    );
    if (teacherNames.has(name)) {
      throw new TypeError(`duplicate teacher batch: ${name}`);
    }
    teacherNames.add(name);
    if (
      !Array.isArray(batch.inventoryEvents)
      || batch.inventoryEvents.length === 0
    ) {
      throw new TypeError(`${name} must contain at least one inventory event`);
    }
    const inventoryIds = new Set();
    const inventoryEvents = batch.inventoryEvents.map((event, eventIndex) => {
      if (!isRecord(event)) {
        throw new TypeError(
          `${name}.inventoryEvents[${eventIndex}] must be an object`,
        );
      }
      const id = nonEmptyString(
        event.id ?? event.inventory_event_id,
        `${name}.inventoryEvents[${eventIndex}].id`,
      );
      if (inventoryIds.has(id)) {
        throw new TypeError(`${name} has duplicate inventory event ${id}`);
      }
      inventoryIds.add(id);
      const eventSubjects =
        event.subjects
        ?? (typeof event.subject === "string" ? [event.subject] : []);
      if (!eventSubjects.includes(subject)) {
        throw new TypeError(`${id} does not belong to ${subject}`);
      }
      return { ...structuredClone(event), id };
    });
    const evidencePackets = (
      Array.isArray(batch.evidencePackets) ? batch.evidencePackets : []
    ).map(normalizeEvidencePacket);
    for (const packet of evidencePackets) {
      if (!inventoryIds.has(packet.inventory_event_id)) {
        throw new TypeError(
          `${packet.id} references an event outside teacher batch ${name}`,
        );
      }
      if (!packet.type || !packet.text) {
        throw new TypeError(`${packet.id} must include evidence type and text`);
      }
    }
    return {
      teacher:
        isRecord(teacher)
          ? structuredClone(teacher)
          : { suppliedName: name },
      suppliedName: name,
      inventoryEvents,
      evidencePackets,
    };
  });

  const normalizedCore = {
    inputVersion:
      input.inputVersion
      ?? input.input_version
      ?? METHODOLOGY_PIPELINE_INPUT_VERSION,
    subject,
    track: "gaokao",
    knowledgeNode,
    knowledgeNodes,
    teachers,
    knownConflicts:
      Array.isArray(input.knownConflicts) ? structuredClone(input.knownConflicts)
        : [],
    knowledgeGraphReleaseId:
      input.knowledgeGraphReleaseId
      ?? input.knowledge_graph_release_id
      ?? null,
  };
  return {
    ...normalizedCore,
    pipelineId:
      input.pipelineId
      ?? input.pipeline_id
      ?? stableId("methodology-analysis-pipeline", normalizedCore),
  };
}

export function inspectMethodologyPipelineReadiness(input) {
  const normalized = normalizeMethodologyPipelineInput(input);
  const teachers = normalized.teachers.map((batch) => {
    const methodReadyEventIds = new Set(
      batch.evidencePackets
        .filter(supportsMethodSteps)
        .map(evidenceInventoryId),
    );
    return {
      teacher: batch.suppliedName,
      inventoryEvents: batch.inventoryEvents.length,
      evidencePackets: batch.evidencePackets.length,
      methodReadyInventoryEvents: methodReadyEventIds.size,
      metadataOnlyInventoryEvents:
        batch.inventoryEvents.length - methodReadyEventIds.size,
    };
  });
  const inventoryEvents = teachers.reduce(
    (total, teacher) => total + teacher.inventoryEvents,
    0,
  );
  const methodReadyInventoryEvents = teachers.reduce(
    (total, teacher) => total + teacher.methodReadyInventoryEvents,
    0,
  );
  return {
    pipelineId: normalized.pipelineId,
    subject: normalized.subject,
    knowledgeNodeId: normalized.knowledgeNode.id,
    teachers,
    totals: {
      teachers: teachers.length,
      inventoryEvents,
      evidencePackets: teachers.reduce(
        (total, teacher) => total + teacher.evidencePackets,
        0,
      ),
      methodReadyInventoryEvents,
      metadataOnlyInventoryEvents:
        inventoryEvents - methodReadyInventoryEvents,
    },
    canExecuteMethodAnalysis: methodReadyInventoryEvents > 0,
    gaps:
      methodReadyInventoryEvents > 0
        ? []
        : [
            {
              code: "no_method_supporting_evidence",
              message:
                "Titles, public metrics, and topic matches cannot support concrete methodology steps. Add authorized transcript segments, public descriptions or chapters, or human academic annotations.",
            },
          ],
  };
}

function pipelineHeader(normalized, readiness, generatedAt) {
  return {
    pipelineVersion: METHODOLOGY_AGENT_PIPELINE_VERSION,
    contractVersion: METHODOLOGY_AGENT_CONTRACT_VERSION,
    inputVersion: normalized.inputVersion,
    pipelineId: normalized.pipelineId,
    subject: normalized.subject,
    knowledgeNode: normalized.knowledgeNode,
    knowledgeGraphReleaseId: normalized.knowledgeGraphReleaseId,
    stylePolicy: STYLE_POLICY,
    generatedAt,
    readiness,
    agents: {
      extractor: EXTRACTOR_AGENT_VERSION,
      fusion: FUSION_AGENT_VERSION,
      reviewer: REVIEWER_AGENT_VERSION,
    },
  };
}

export function buildMethodologyPipelinePlan(
  input,
  { generatedAt = new Date().toISOString() } = {},
) {
  const normalized = normalizeMethodologyPipelineInput(input);
  const readiness = inspectMethodologyPipelineReadiness(normalized);
  return {
    ...pipelineHeader(normalized, readiness, generatedAt),
    status:
      readiness.canExecuteMethodAnalysis
        ? "ready_for_model_execution"
        : HUMAN_REVIEW_STATUS,
    execution: "planned_not_run",
    persistence: "not_applied",
    gaps: readiness.gaps,
  };
}

function extractorInput(normalized, batch) {
  return {
    subject: normalized.subject,
    track: "gaokao",
    teacher: batch.teacher,
    inventoryEvents: batch.inventoryEvents,
    knowledgeNodes: normalized.knowledgeNodes,
    evidencePackets: batch.evidencePackets,
  };
}

function publicRawEvidence(normalized) {
  return normalized.teachers.flatMap((batch) =>
    batch.evidencePackets.map((packet) => ({
      evidenceId: packet.id,
      inventoryEventId: packet.inventory_event_id,
      teacherSuppliedName: batch.suppliedName,
      type: packet.type,
      text: packet.text,
      sourceUrl: packet.source_url,
      supportsMethodSteps: packet.supports_method_steps,
      authorized: packet.authorized,
      rightsBasis: packet.rights_basis,
      rightsClass: packet.rights_class,
    }))
  );
}

function validateDiscussionExtractorOutputs(normalized, outputs) {
  const errors = [];
  if (!Array.isArray(outputs)) {
    return {
      ok: false,
      errors: ["discussion extractor output must be an array"],
    };
  }
  const batchByName = new Map(
    normalized.teachers.map((batch) => [batch.suppliedName, batch]),
  );
  const returnedNames = outputs.map(
    (output) => output?.teacher_supplied_name,
  );
  if (
    outputs.length !== normalized.teachers.length
    || new Set(returnedNames).size !== returnedNames.length
    || returnedNames.some((name) => !batchByName.has(name))
  ) {
    errors.push(
      "discussion extractor output must preserve every teacher batch exactly once",
    );
  }
  for (const output of outputs) {
    const batch = batchByName.get(output?.teacher_supplied_name);
    if (!batch) continue;
    const validation = validateExtractorResult(
      output,
      extractorInput(normalized, batch),
    );
    if (!validation.ok) {
      errors.push(
        ...validation.errors.map(
          (error) => `${batch.suppliedName}: ${error}`,
        ),
      );
    }
  }
  return { ok: errors.length === 0, errors };
}

function validateDiscussionFusionOutput(
  fusionInput,
  output,
  extractorOutputs,
) {
  return validateFusionResult(output, {
    ...fusionInput,
    extractionResults: extractorOutputs,
  });
}

function safeFailure(error) {
  return {
    name: String(error?.name ?? "Error"),
    message: String(error?.message ?? "methodology agent failed"),
  };
}

/**
 * Run the three stages in order:
 * 1. teacher/video extraction (teacher batches may execute concurrently);
 * 2. per-subject/per-node fusion;
 * 3. context-isolated independent review, then bounded disagreement discussion.
 */
export async function runMethodologyAnalysisPipeline({
  input,
  generate,
  maxDiscussionRounds = 2,
  generatedAt = new Date().toISOString(),
  agents = {},
} = {}) {
  const normalized = normalizeMethodologyPipelineInput(input);
  const readiness = inspectMethodologyPipelineReadiness(normalized);
  const header = pipelineHeader(normalized, readiness, generatedAt);
  if (!readiness.canExecuteMethodAnalysis) {
    return {
      ...header,
      status: HUMAN_REVIEW_STATUS,
      execution: "stopped_before_model_call",
      persistence: "not_applied",
      extractorOutputs: [],
      fusionOutput: null,
      reviewerOutput: null,
      gaps: readiness.gaps,
    };
  }
  if (typeof generate !== "function") {
    throw new TypeError("runMethodologyAnalysisPipeline requires generate");
  }

  const executeExtractor = agents.extractor ?? runExtractorAgent;
  const executeFusion = agents.fusion ?? runFusionAgent;
  const executeReviewer = agents.reviewer ?? runReviewerAgent;
  const extractionSettled = await Promise.allSettled(
    normalized.teachers.map((batch) =>
      executeExtractor({
        input: extractorInput(normalized, batch),
        generate,
      })
    ),
  );
  const extractorOutputs = extractionSettled
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
  const extractorFailures = extractionSettled.flatMap((result, index) =>
    result.status === "rejected"
      ? [
          {
            teacher: normalized.teachers[index].suppliedName,
            ...safeFailure(result.reason),
          },
        ]
      : []
  );
  if (extractorFailures.length > 0) {
    return {
      ...header,
      status: HUMAN_REVIEW_STATUS,
      execution: "extractor_failed_closed",
      persistence: "not_applied",
      extractorOutputs,
      fusionOutput: null,
      reviewerOutput: null,
      gaps: [
        {
          code: "extractor_failure",
          message: "At least one teacher batch failed; fusion was not started.",
          failures: extractorFailures,
        },
      ],
    };
  }

  const fusionInput = {
    runId: normalized.pipelineId,
    subject: normalized.subject,
    knowledgeNode: normalized.knowledgeNode,
    extractionResults: extractorOutputs,
    knownConflicts: normalized.knownConflicts,
  };
  const fusionOutput = await executeFusion({
    input: fusionInput,
    generate,
  });
  const reviewerInput = {
    taskId: normalized.pipelineId,
    subject: normalized.subject,
    track: "gaokao",
    rawEvidence: publicRawEvidence(normalized),
    knowledgeNodes: normalized.knowledgeNodes,
    extractorOutputs,
    fusionOutput,
  };
  const reviewerOutput = await executeReviewer({
    input: reviewerInput,
    generateIndependent: generate,
    consultExtractor: generate,
    consultFusion: generate,
    validateExtractorOutputs: (outputs) =>
      validateDiscussionExtractorOutputs(normalized, outputs),
    validateFusionOutput: (output, context) =>
      validateDiscussionFusionOutput(
        fusionInput,
        output,
        context.extractorOutputs,
      ),
    maxDiscussionRounds,
  });
  return {
    ...header,
    status: reviewerOutput.status ?? HUMAN_REVIEW_STATUS,
    execution: "three_agent_pipeline_completed",
    persistence: "analysis_output_not_applied",
    extractorOutputs,
    fusionOutput,
    reviewerOutput,
    gaps:
      reviewerOutput.human_review_required === true
        ? [
            {
              code: "reviewer_requires_human_resolution",
              message:
                "The independent reviewer did not converge within the bounded discussion.",
            },
          ]
        : [],
  };
}

function parseArguments(argv) {
  const args = {
    input: null,
    output: null,
    execute: false,
    maxDiscussionRounds: 2,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--input") args.input = argv[++index];
    else if (argument === "--output") args.output = argv[++index];
    else if (argument === "--execute") args.execute = true;
    else if (argument === "--max-discussion-rounds") {
      args.maxDiscussionRounds = Number(argv[++index]);
    } else {
      throw new Error(`unknown argument: ${argument}`);
    }
  }
  if (!args.input) throw new Error("--input is required");
  if (
    !Number.isInteger(args.maxDiscussionRounds)
    || args.maxDiscussionRounds < 1
    || args.maxDiscussionRounds > 10
  ) {
    throw new Error("--max-discussion-rounds must be an integer from 1 to 10");
  }
  return args;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArguments(argv);
  const inputPath = path.resolve(args.input);
  const input = JSON.parse(await readFile(inputPath, "utf8"));
  let result;
  if (args.execute) {
    const readiness = inspectMethodologyPipelineReadiness(input);
    if (readiness.canExecuteMethodAnalysis) {
      const config = methodologyAgentProviderConfig();
      const generate = createMethodologyAgentGenerator({ config });
      result = await runMethodologyAnalysisPipeline({
        input,
        generate,
        maxDiscussionRounds: args.maxDiscussionRounds,
      });
      result.model = {
        provider: config.provider,
        model: config.model,
        apiMode: config.mode,
      };
    } else {
      result = await runMethodologyAnalysisPipeline({
        input,
        generate: () => {
          throw new Error("model must not be called for evidence-gap plans");
        },
        maxDiscussionRounds: args.maxDiscussionRounds,
      });
    }
  } else {
    result = buildMethodologyPipelinePlan(input);
  }
  const serialized = `${JSON.stringify(result, null, 2)}\n`;
  if (args.output) {
    await writeFile(path.resolve(args.output), serialized, "utf8");
  } else {
    process.stdout.write(serialized);
  }
  return result;
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  await main();
}
