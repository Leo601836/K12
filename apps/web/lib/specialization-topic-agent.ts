export const SPECIALIZATION_TOPIC_GAP_AGENT_VERSION =
  "g3-math-specialization-topic-gap-agent-v1";

export interface SpecializationKnowledgeNode {
  id: string;
  title: string;
}

export interface SpecializationTopicClassification {
  requestedTitle: string;
  normalizedTitle: string;
  canonicalNodeId: string | null;
  canonicalNodeTitle: string | null;
  classificationStatus:
    | "exact_title"
    | "unique_contains"
    | "pending_classification";
  candidateNodeIds: string[];
  humanReviewRequired: true;
}

/**
 * Deterministic candidate classifier. It never creates teaching content or
 * marks a topic as academically approved. Ambiguous input is preserved for
 * review instead of being forced onto the nearest-looking knowledge node.
 */
export function classifySpecializationTopic(input: {
  requestedTitle: string;
  nodes: SpecializationKnowledgeNode[];
}): SpecializationTopicClassification {
  const normalizedTitle = normalizeSpecializationTopic(input.requestedTitle);
  const candidates = input.nodes.map((node) => ({
    ...node,
    normalizedTitle: normalizeSpecializationTopic(node.title),
  }));
  const exact = candidates.filter(
    (node) => node.normalizedTitle === normalizedTitle,
  );
  if (exact.length === 1) {
    return classified(input.requestedTitle, normalizedTitle, exact[0], "exact_title");
  }
  if (exact.length > 1 || normalizedTitle.length < 2) {
    return pending(
      input.requestedTitle,
      normalizedTitle,
      exact.map((node) => node.id),
    );
  }

  const contains = candidates.filter((node) => {
    const nodeTitle = node.normalizedTitle;
    return (
      nodeTitle.includes(normalizedTitle) ||
      (nodeTitle.length >= 4 && normalizedTitle.includes(nodeTitle))
    );
  });
  if (contains.length === 1) {
    return classified(
      input.requestedTitle,
      normalizedTitle,
      contains[0],
      "unique_contains",
    );
  }
  return pending(
    input.requestedTitle,
    normalizedTitle,
    contains.map((node) => node.id),
  );
}

export function normalizeSpecializationTopic(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .slice(0, 120);
}

function classified(
  requestedTitle: string,
  normalizedTitle: string,
  node: SpecializationKnowledgeNode,
  classificationStatus: "exact_title" | "unique_contains",
): SpecializationTopicClassification {
  return {
    requestedTitle,
    normalizedTitle,
    canonicalNodeId: node.id,
    canonicalNodeTitle: node.title,
    classificationStatus,
    candidateNodeIds: [node.id],
    humanReviewRequired: true,
  };
}

function pending(
  requestedTitle: string,
  normalizedTitle: string,
  candidateNodeIds: string[],
): SpecializationTopicClassification {
  return {
    requestedTitle,
    normalizedTitle,
    canonicalNodeId: null,
    canonicalNodeTitle: null,
    classificationStatus: "pending_classification",
    candidateNodeIds: [...new Set(candidateNodeIds)].sort(),
    humanReviewRequired: true,
  };
}
