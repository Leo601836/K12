export const GRADING_AUXILIARY_REFERENCE_AGENT_VERSION =
  "grading-auxiliary-reference-research-v1";

export type GradingAuxiliarySourceTier =
  | "official_primary"
  | "school_or_teaching_research"
  | "commercial_question_bank"
  | "community";

export type GradingAuxiliaryArtifactType =
  | "step_scoring_example"
  | "answer_analysis"
  | "marking_commentary"
  | "answering_guidance"
  | "regional_paper_archive"
  | "platform_capability";

export type GradingAuxiliaryRegionClaimStrength =
  | "explicit_region_and_exam"
  | "paper_label_only"
  | "platform_filter_only"
  | "national_or_unspecified";

export type GradingAuxiliaryVerificationStatus =
  | "content_excerpt_verified"
  | "metadata_verified"
  | "unverified_claim"
  | "rejected_misattribution";

export interface GradingAuxiliaryReferenceLead {
  id: string;
  regionCode: string;
  examYear: number;
  subject: string;
  sourceTier: GradingAuxiliarySourceTier;
  publisher: string;
  artifactType: GradingAuxiliaryArtifactType;
  regionClaimStrength: GradingAuxiliaryRegionClaimStrength;
  verificationStatus: GradingAuxiliaryVerificationStatus;
  candidateSignals: string[];
}

export interface GradingAuxiliarySignalObservation {
  signal: string;
  sourceIds: string[];
  publisherCount: number;
  sourceTiers: GradingAuxiliarySourceTier[];
  currentYearSourceCount: number;
  explicitRegionSourceCount: number;
  hypothesisEligible: boolean;
}

export interface GradingAuxiliaryResearchResult {
  agentVersion: typeof GRADING_AUXILIARY_REFERENCE_AGENT_VERSION;
  status: "candidate_hypothesis" | "insufficient_cross_source_evidence";
  decisionStatus: "research_only";
  regionCode: string;
  examYear: number;
  subject: string;
  humanReviewRequired: true;
  requiresOfficialCorroboration: true;
  productEligible: false;
  formalScoringAuthority: false;
  mayAffectFormalScoring: false;
  observations: GradingAuxiliarySignalObservation[];
  candidateRegionalHypotheses: string[];
  evidenceSourceIds: string[];
  excludedSourceIds: string[];
  warnings: string[];
}

const tokenPattern = /^[a-z][a-z0-9_]{1,95}$/u;
const regionPattern = /^(?:CN|CN-\d{2})$/u;

/**
 * Creates research hypotheses from public secondary material. The output is
 * intentionally isolated from grading-context.ts and can never score work or
 * enable regional product behaviour without separate official corroboration
 * and human review.
 */
export function analyzeAuxiliaryGradingReferences(input: {
  regionCode: string;
  examYear: number;
  subject: string;
  leads: GradingAuxiliaryReferenceLead[];
}): GradingAuxiliaryResearchResult {
  if (!regionPattern.test(input.regionCode)) {
    throw new Error("invalid auxiliary grading region code");
  }
  if (!Number.isInteger(input.examYear) || input.examYear < 2000 || input.examYear > 2100) {
    throw new Error("invalid auxiliary grading exam year");
  }
  if (input.subject !== "math") {
    throw new Error("auxiliary grading research currently supports math only");
  }

  const usable = input.leads.filter((lead) => {
    validateLead(lead);
    return (
      lead.regionCode === input.regionCode &&
      lead.subject === input.subject &&
      lead.examYear <= input.examYear &&
      lead.examYear >= input.examYear - 3 &&
      (lead.verificationStatus === "content_excerpt_verified" ||
        lead.verificationStatus === "metadata_verified")
    );
  });
  const excludedSourceIds = uniqueSorted(
    input.leads
      .filter((lead) => !usable.some((candidate) => candidate.id === lead.id))
      .map((lead) => lead.id),
  );

  const bySignal = new Map<string, GradingAuxiliaryReferenceLead[]>();
  for (const lead of usable) {
    for (const signal of lead.candidateSignals) {
      const current = bySignal.get(signal) ?? [];
      current.push(lead);
      bySignal.set(signal, current);
    }
  }

  const observations = [...bySignal.entries()]
    .map(([signal, sources]) => {
      const publisherCount = new Set(
        sources.map((source) => source.publisher.trim().toLocaleLowerCase("zh-CN")),
      ).size;
      const sourceTiers = uniqueSorted(
        sources.map((source) => source.sourceTier),
      ) as GradingAuxiliarySourceTier[];
      const currentYearSourceCount = sources.filter(
        (source) => source.examYear === input.examYear,
      ).length;
      const explicitRegionSourceCount = sources.filter(
        (source) => source.regionClaimStrength === "explicit_region_and_exam",
      ).length;
      const hasNonCommunityEvidence = sources.some(
        (source) => source.sourceTier !== "community",
      );
      return {
        signal,
        sourceIds: uniqueSorted(sources.map((source) => source.id)),
        publisherCount,
        sourceTiers,
        currentYearSourceCount,
        explicitRegionSourceCount,
        hypothesisEligible:
          publisherCount >= 2 &&
          currentYearSourceCount >= 1 &&
          explicitRegionSourceCount >= 1 &&
          hasNonCommunityEvidence,
      };
    })
    .sort((left, right) => left.signal.localeCompare(right.signal));
  const candidateRegionalHypotheses = observations
    .filter((observation) => observation.hypothesisEligible)
    .map((observation) => observation.signal);

  return {
    agentVersion: GRADING_AUXILIARY_REFERENCE_AGENT_VERSION,
    status:
      candidateRegionalHypotheses.length > 0
        ? "candidate_hypothesis"
        : "insufficient_cross_source_evidence",
    decisionStatus: "research_only",
    regionCode: input.regionCode,
    examYear: input.examYear,
    subject: input.subject,
    humanReviewRequired: true,
    requiresOfficialCorroboration: true,
    productEligible: false,
    formalScoringAuthority: false,
    mayAffectFormalScoring: false,
    observations,
    candidateRegionalHypotheses,
    evidenceSourceIds: uniqueSorted(usable.map((lead) => lead.id)),
    excludedSourceIds,
    warnings: [
      "secondary_material_is_not_formal_scoring_authority",
      "question_bank_labels_do_not_prove_regional_marking_style",
      "official_corroboration_and_human_review_required_before_product_use",
    ],
  };
}

function validateLead(lead: GradingAuxiliaryReferenceLead) {
  if (!lead.id.trim() || !regionPattern.test(lead.regionCode)) {
    throw new Error("invalid auxiliary grading lead identity");
  }
  if (!Number.isInteger(lead.examYear) || lead.examYear < 2000 || lead.examYear > 2100) {
    throw new Error("invalid auxiliary grading lead year");
  }
  if (lead.subject !== "math" || !lead.publisher.trim()) {
    throw new Error("invalid auxiliary grading lead scope");
  }
  for (const signal of lead.candidateSignals) {
    if (!tokenPattern.test(signal)) {
      throw new Error("invalid auxiliary grading signal");
    }
  }
}

function uniqueSorted<T extends string>(values: T[]) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
