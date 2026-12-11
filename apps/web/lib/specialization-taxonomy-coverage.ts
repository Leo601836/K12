import type { SpecializationTopicClassification } from "./specialization-topic-agent";

export const SPECIALIZATION_TAXONOMY_COVERAGE_VERSION =
  "g3-math-specialization-taxonomy-coverage-v1";
export const SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION =
  "g3-math-specialization-content-candidate-agent-v1";

export const STAGE05_SPECIALIZATION_DEMO_SCOPE = {
  region: "河南",
  examYear: "2026",
  paperType: "全国一卷",
} as const;

export interface SpecializationPaperContext {
  region: string;
  examYear: string | null;
  paperType: string | null;
}

/**
 * The currently checked-in training cards are a fixed stage-0.5 Demo slice.
 * An exact, fail-closed match prevents another province, year or paper type
 * from silently inheriting Henan Demo material.
 */
export function isStage05SpecializationDemoContext(
  input: SpecializationPaperContext,
) {
  return input.region.trim() === STAGE05_SPECIALIZATION_DEMO_SCOPE.region &&
    input.examYear?.trim() === STAGE05_SPECIALIZATION_DEMO_SCOPE.examYear &&
    input.paperType?.trim() === STAGE05_SPECIALIZATION_DEMO_SCOPE.paperType;
}

export type SpecializationCandidateKind =
  | "taxonomy_classification_brief"
  | "training_and_assessment_bundle_brief";

/**
 * Creates an authoring brief, not teaching content. The empty evidence and
 * content fields are deliberate: an Agent may later draft a candidate only
 * after evidence collection, and a human review is still mandatory before a
 * separate product-content package can be integrated.
 */
export function buildSpecializationContentCandidateBrief(input: {
  classification: SpecializationTopicClassification;
  gapType:
    | "missing_training_content"
    | "missing_assessment_items"
    | "topic_pending_classification";
  contentScope?: {
    demoContentEligible: boolean;
    paperContext: SpecializationPaperContext;
  };
}) {
  const candidateKind: SpecializationCandidateKind =
    input.classification.classificationStatus === "pending_classification"
      ? "taxonomy_classification_brief"
      : "training_and_assessment_bundle_brief";
  const requiredArtifacts = candidateKind === "taxonomy_classification_brief"
    ? ["canonical_topic_decision", "decision_evidence"]
    : input.gapType === "missing_assessment_items"
      ? ["layered_exercises", "independent_final_assessment", "grading_spec"]
      : [
          "knowledge_explanation",
          "method_steps",
          "worked_examples",
          "layered_exercises",
          "independent_final_assessment",
          "grading_spec",
        ];

  return {
    schemaVersion: "specialization-content-candidate-brief-v1",
    coverageVersion: SPECIALIZATION_TAXONOMY_COVERAGE_VERSION,
    candidateKind,
    candidateOnly: true,
    teachingContentGenerated: false,
    productEligible: false,
    formalMastery: false,
    humanReviewRequired: true,
    requestedTopic: input.classification.requestedTitle,
    normalizedTopic: input.classification.normalizedTitle,
    canonicalNodeId: input.classification.canonicalNodeId,
    canonicalNodeTitle: input.classification.canonicalNodeTitle,
    classificationStatus: input.classification.classificationStatus,
    candidateNodeIds: input.classification.candidateNodeIds,
    gapType: input.gapType,
    contentScope: input.contentScope
      ? {
          ...input.contentScope,
          fixedDemoScope: STAGE05_SPECIALIZATION_DEMO_SCOPE,
          fallbackAllowed: false,
        }
      : null,
    evidenceRefs: [],
    generatedClaims: [],
    generatedQuestions: [],
    requiredArtifacts,
    requiredReviews: [
      "taxonomy_review",
      "subject_academic_review",
      "assessment_and_grading_review",
      "rights_and_privacy_review",
      "product_release_review",
    ],
    nextAction:
      candidateKind === "taxonomy_classification_brief"
        ? "human_classification_before_authoring"
        : "collect_evidence_then_generate_candidate_for_human_review",
    boundary:
      "candidate_brief_only_no_teaching_content_no_assessment_no_student_release",
  } as const;
}
