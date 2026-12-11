import { createHash } from "node:crypto";

export const METHODOLOGY_AGENT_PIPELINE_VERSION =
  "methodology-multi-agent-pipeline-v1";
export const METHODOLOGY_AGENT_CONTRACT_VERSION =
  "methodology-agent-contract-v1";
export const CANDIDATE_STATUS = "candidate_academic_review_required";
export const HUMAN_REVIEW_STATUS = "human_review_required";
export const STYLE_POLICY =
  "method_structure_without_identity_or_voice_imitation";

export const SUBJECTS = Object.freeze([
  "chinese",
  "math",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
]);

export const METHOD_STEP_EVIDENCE_CLASSES = new Set([
  "authorized_transcript_segment",
  "public_chapter",
  "public_description",
  "human_annotation",
]);

export const EVIDENCE_CLASSES = new Set([
  ...METHOD_STEP_EVIDENCE_CLASSES,
  "public_title",
  "public_metadata",
  "existing_topic_match",
]);

export function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonicalJson(value[key])}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function stableHash16(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex").slice(0, 16);
}

export function stableId(namespace, ...parts) {
  return `${namespace}-${stableHash16(parts)}`;
}

export function assertRecord(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  return value;
}

export function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

export function assertArray(value, label) {
  if (!Array.isArray(value)) {
    throw new TypeError(`${label} must be an array`);
  }
  return value;
}

export function validateEvidencePacket(packet, label = "evidence packet") {
  assertRecord(packet, label);
  assertNonEmptyString(packet.id, `${label}.id`);
  assertNonEmptyString(packet.inventoryEventId, `${label}.inventoryEventId`);
  assertNonEmptyString(packet.nodeId, `${label}.nodeId`);
  if (!EVIDENCE_CLASSES.has(packet.evidenceClass)) {
    throw new TypeError(`${label}.evidenceClass is not supported`);
  }
  if (
    packet.supportsMethodSteps === true
    && !METHOD_STEP_EVIDENCE_CLASSES.has(packet.evidenceClass)
  ) {
    throw new TypeError(
      `${label} cannot support method steps from metadata-only evidence`,
    );
  }
  if (
    packet.supportsMethodSteps === true
    && ["authorized_transcript_segment", "human_annotation"].includes(
      packet.evidenceClass,
    )
    && packet.rightsClass !== "authorized_analysis"
  ) {
    throw new TypeError(
      `${label} requires authorized_analysis rights for restricted evidence`,
    );
  }
  if (
    packet.rightsClass !== "link_only"
    && packet.rightsClass !== "authorized_analysis"
  ) {
    throw new TypeError(`${label}.rightsClass is not supported`);
  }
  return packet;
}

export function validateCandidateBoundary(output, label = "agent output") {
  assertRecord(output, label);
  if (output.status !== CANDIDATE_STATUS) {
    throw new TypeError(`${label}.status must remain ${CANDIDATE_STATUS}`);
  }
  if (
    output.stylePolicy !== undefined
    && output.stylePolicy !== STYLE_POLICY
  ) {
    throw new TypeError(`${label}.stylePolicy is not allowed`);
  }
  for (const forbidden of ["approved", "recommended", "publication_ready"]) {
    if (output[forbidden] === true) {
      throw new TypeError(`${label} cannot auto-approve methodology`);
    }
  }
  return output;
}

export function createMetadataEvidencePackets({
  inventoryEvent,
  matches,
}) {
  const base = {
    inventoryEventId: inventoryEvent.id,
    sourceUrl: inventoryEvent.canonical_url,
    rightsClass: "link_only",
    privacyClass: "public_creator_metadata_only",
    supportsMethodSteps: false,
  };
  const packets = [];
  for (const match of matches.length > 0
    ? matches
    : [{ node_id: `${inventoryEvent.subjects?.[0] ?? "unknown"}-root` }]) {
    packets.push({
      ...base,
      id: stableId(
        "methodology-agent-evidence",
        inventoryEvent.id,
        match.node_id,
        "public_title",
      ),
      nodeId: match.node_id,
      evidenceClass: "public_title",
      locator: {
        field: "title",
        title: inventoryEvent.title,
        observedAt: inventoryEvent.observed_at,
      },
      digest: stableHash16({
        title: inventoryEvent.title,
        url: inventoryEvent.canonical_url,
      }),
    });
    packets.push({
      ...base,
      id: stableId(
        "methodology-agent-evidence",
        inventoryEvent.id,
        match.node_id,
        "existing_topic_match",
      ),
      nodeId: match.node_id,
      evidenceClass: "existing_topic_match",
      locator: {
        matcherVersion: match.matcher_version ?? null,
        matchType: match.match_type ?? null,
        confidenceBps: match.confidence_bps ?? 0,
        evidence: match.match_evidence ?? null,
      },
      digest: stableHash16(match),
    });
  }
  return packets;
}

export function methodReadyEvidenceCount(packets) {
  return packets.filter(
    (packet) =>
      packet.supportsMethodSteps === true
      && METHOD_STEP_EVIDENCE_CLASSES.has(packet.evidenceClass),
  ).length;
}
