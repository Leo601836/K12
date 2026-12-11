export const GRADING_COMPARISON_AGENT_VERSION =
  "national-local-public-process-comparator-v1";

export interface PublicGradingProfilePayload {
  publicProcessFeatures: string[];
  unavailableEvidence: string[];
  claimScope: "public_process_only";
}

export interface GradingProfileEvidence {
  id: string;
  reviewStatus: string;
  evidenceScope: string;
}

export interface GradingComparisonProfile {
  id: string;
  scopeType: "national" | "regional";
  regionCode: string;
  examYear: number;
  subject: string;
  paperRegime: string;
  reviewStatus: string;
  productEligible: boolean;
  formalScoringEligible: boolean;
  profileJson: string | unknown;
  sources: GradingProfileEvidence[];
}

export interface GradingComparisonResult {
  agentVersion: typeof GRADING_COMPARISON_AGENT_VERSION;
  status: "candidate" | "insufficient_approved_evidence";
  decisionStatus: "candidate";
  humanReviewRequired: true;
  formalScoringEligible: false;
  comparisonScope: "public_process_evidence_only";
  nationalProfileId: string;
  regionalProfileId: string;
  sharedPublicEvidence: string[];
  nationalOnlyPublicEvidence: string[];
  regionalOnlyPublicEvidence: string[];
  unavailableEvidence: string[];
  evidenceSourceIds: string[];
  warnings: string[];
}

const tokenPattern = /^[a-z][a-z0-9_]{1,95}$/;

export function parsePublicGradingProfile(
  value: string | unknown,
): PublicGradingProfilePayload {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  if (!isRecord(parsed) || parsed.claimScope !== "public_process_only") {
    throw new Error("grading profile must be public_process_only");
  }
  return {
    publicProcessFeatures: readTokens(parsed.publicProcessFeatures),
    unavailableEvidence: readTokens(parsed.unavailableEvidence),
    claimScope: "public_process_only",
  };
}

export function profileMayEnterProduct(profile: GradingComparisonProfile) {
  if (
    profile.reviewStatus !== "approved" ||
    !profile.productEligible ||
    profile.formalScoringEligible ||
    profile.sources.length === 0 ||
    profile.sources.some((source) => source.reviewStatus !== "approved")
  ) {
    return false;
  }
  try {
    const payload = parsePublicGradingProfile(profile.profileJson);
    return payload.publicProcessFeatures.length > 0;
  } catch {
    return false;
  }
}

export function comparePublicGradingProfiles(input: {
  national: GradingComparisonProfile;
  regional: GradingComparisonProfile;
}): GradingComparisonResult {
  const base: Pick<
    GradingComparisonResult,
    | "agentVersion"
    | "decisionStatus"
    | "humanReviewRequired"
    | "formalScoringEligible"
    | "comparisonScope"
    | "nationalProfileId"
    | "regionalProfileId"
  > = {
    agentVersion: GRADING_COMPARISON_AGENT_VERSION,
    decisionStatus: "candidate" as const,
    humanReviewRequired: true as const,
    formalScoringEligible: false as const,
    comparisonScope: "public_process_evidence_only" as const,
    nationalProfileId: input.national.id,
    regionalProfileId: input.regional.id,
  };
  const warnings: string[] = [];
  if (input.national.scopeType !== "national") {
    warnings.push("national_profile_scope_invalid");
  }
  if (input.regional.scopeType !== "regional") {
    warnings.push("regional_profile_scope_invalid");
  }
  if (input.national.examYear !== input.regional.examYear) {
    warnings.push("exam_year_mismatch");
  }
  if (
    input.national.subject !== "all" &&
    input.regional.subject !== "all" &&
    input.national.subject !== input.regional.subject
  ) {
    warnings.push("subject_scope_mismatch");
  }
  if (!profileMayEnterProduct(input.national)) {
    warnings.push("national_profile_not_product_eligible");
  }
  if (!profileMayEnterProduct(input.regional)) {
    warnings.push("regional_profile_not_product_eligible");
  }

  let national: PublicGradingProfilePayload | null = null;
  let regional: PublicGradingProfilePayload | null = null;
  try {
    national = parsePublicGradingProfile(input.national.profileJson);
  } catch {
    warnings.push("national_profile_payload_invalid");
  }
  try {
    regional = parsePublicGradingProfile(input.regional.profileJson);
  } catch {
    warnings.push("regional_profile_payload_invalid");
  }

  const evidenceSourceIds = uniqueSorted([
    ...input.national.sources
      .filter((source) => source.reviewStatus === "approved")
      .map((source) => source.id),
    ...input.regional.sources
      .filter((source) => source.reviewStatus === "approved")
      .map((source) => source.id),
  ]);
  if (warnings.length > 0 || !national || !regional) {
    return {
      ...base,
      status: "insufficient_approved_evidence",
      sharedPublicEvidence: [],
      nationalOnlyPublicEvidence: [],
      regionalOnlyPublicEvidence: [],
      unavailableEvidence: uniqueSorted([
        ...(national?.unavailableEvidence ?? []),
        ...(regional?.unavailableEvidence ?? []),
      ]),
      evidenceSourceIds,
      warnings: uniqueSorted(warnings),
    };
  }

  const nationalFeatures = new Set(national.publicProcessFeatures);
  const regionalFeatures = new Set(regional.publicProcessFeatures);
  return {
    ...base,
    status: "candidate",
    sharedPublicEvidence: uniqueSorted(
      [...nationalFeatures].filter((feature) => regionalFeatures.has(feature)),
    ),
    nationalOnlyPublicEvidence: uniqueSorted(
      [...nationalFeatures].filter((feature) => !regionalFeatures.has(feature)),
    ),
    regionalOnlyPublicEvidence: uniqueSorted(
      [...regionalFeatures].filter((feature) => !nationalFeatures.has(feature)),
    ),
    unavailableEvidence: uniqueSorted([
      ...national.unavailableEvidence,
      ...regional.unavailableEvidence,
    ]),
    evidenceSourceIds,
    warnings: [
      "candidate_requires_human_review",
      "public_process_evidence_cannot_drive_formal_scoring",
    ],
  };
}

function readTokens(value: unknown) {
  if (!Array.isArray(value)) throw new Error("grading profile tokens must be an array");
  const tokens = value.map((item) => {
    if (typeof item !== "string" || !tokenPattern.test(item)) {
      throw new Error("invalid grading profile token");
    }
    return item;
  });
  return uniqueSorted(tokens);
}

function uniqueSorted(values: string[]) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
