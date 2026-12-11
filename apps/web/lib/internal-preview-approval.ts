export const INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION =
  "owner-internal-preview-continuous-v1" as const;

export const INTERNAL_PREVIEW_ELIGIBLE_STATUSES = [
  "candidate_academic_review_required",
  "human_review_required",
  "pending_review",
  "candidate_preview",
  "internal_preview",
  "candidate_pending_review",
  "demo_only",
  "platform_synthesis_draft",
] as const;

export const INTERNAL_PREVIEW_BLOCKED_STATUSES = [
  "rejected",
  "rejected_lead",
  "quarantined",
  "blocked",
  "rights_denied",
  "privacy_blocked",
  "removed",
  "missing",
  "not_publicly_available",
  "unavailable",
] as const;

export const INTERNAL_PREVIEW_SCOPE_DEFINITIONS = [
  {
    key: "g1_math_candidate_path",
    title: "高一数学候选学习路线",
    selector: { domain: "g1_math", artifactKinds: ["route", "unit", "original_practice"] },
  },
  {
    key: "g3_math_complete_candidate",
    title: "高三数学完整效果候选",
    selector: { domain: "g3_math", artifactKinds: ["knowledge_point", "paper_structure", "method_card"] },
  },
  {
    key: "methodology_analysis_candidates",
    title: "方法论三 Agent 分析候选",
    selector: { domain: "methodology_analysis", artifactKinds: ["agent_output", "resolution", "student_projection"] },
  },
  {
    key: "methodology_teacher_inventory_candidates",
    title: "教师方法论资料清单候选",
    selector: { domain: "methodology_teacher_inventory", artifactKinds: ["inventory_event", "candidate_match"] },
  },
  {
    key: "g3_nine_subject_knowledge_graph_candidates",
    title: "高三九科知识图谱候选",
    selector: { domain: "g3_knowledge_graph", artifactKinds: ["node", "edge", "methodology_match"] },
  },
  {
    key: "g3_math_remediation_demo_candidates",
    title: "高三数学补弱演示候选",
    selector: { domain: "g3_math_remediation", artifactKinds: ["method_card", "practice", "assessment"] },
  },
  {
    key: "specialization_content_candidates",
    title: "专项训练内容缺口候选",
    selector: { domain: "specialization", artifactKinds: ["candidate_brief", "content_gap"] },
  },
  {
    key: "nationwide_grading_research_candidates",
    title: "全国评卷研究库存候选",
    selector: { domain: "grading_research", artifactKinds: ["source_slot", "research_candidate"] },
  },
  {
    key: "grading_auxiliary_research_candidates",
    title: "地方评卷辅助资料候选",
    selector: { domain: "grading_auxiliary", artifactKinds: ["reference_lead", "regional_hypothesis"] },
  },
] as const;

export type InternalPreviewScopeKey =
  (typeof INTERNAL_PREVIEW_SCOPE_DEFINITIONS)[number]["key"];

export type InternalPreviewCandidate = {
  scopeKey: string;
  candidateStatus: string;
  contractValid: boolean;
  rejected?: boolean;
  quarantined?: boolean;
  productEligible?: boolean;
  formalCourse?: boolean;
  formalMastery?: boolean;
  formalScoring?: boolean;
  publicCatalogEligible?: boolean;
  publicLaunchApproved?: boolean;
};

export type InternalPreviewApprovalDecision = {
  decision:
    | "owner_approved_for_internal_preview"
    | "blocked_from_internal_preview";
  allowedSurface: "protected_internal_preview" | "none";
  policyVersion: typeof INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION;
  scopeKey: string;
  reasonCodes: string[];
  coverageMode: "continuous_candidate_scope";
  automaticForFutureContractValidCandidates: true;
  ownerApprovalOnly: true;
  academicReviewSatisfied: false;
  rightsApproved: false;
  humanReviewRequired: true;
  productEligible: false;
  formalCourse: false;
  formalMastery: false;
  formalScoring: false;
  publicCatalogEligible: false;
  publicLaunchApproved: false;
};

const scopeKeys = new Set<string>(
  INTERNAL_PREVIEW_SCOPE_DEFINITIONS.map((scope) => scope.key),
);
const eligibleStatuses = new Set<string>(INTERNAL_PREVIEW_ELIGIBLE_STATUSES);
const blockedStatuses = new Set<string>(INTERNAL_PREVIEW_BLOCKED_STATUSES);

/**
 * Applies the product owner's continuous internal-preview approval policy.
 *
 * This is intentionally a separate approval plane. It may make a valid
 * candidate visible on a protected internal surface, but can never satisfy an
 * academic, rights, scoring, catalog, mastery or public-launch gate.
 */
export function evaluateInternalPreviewApproval(
  candidate: InternalPreviewCandidate,
): InternalPreviewApprovalDecision {
  const reasonCodes: string[] = [];
  if (!scopeKeys.has(candidate.scopeKey)) reasonCodes.push("unknown_scope");
  if (!candidate.contractValid) reasonCodes.push("contract_invalid");
  if (
    blockedStatuses.has(candidate.candidateStatus)
    || candidate.rejected === true
  ) {
    reasonCodes.push("rejected_or_blocked");
  }
  if (candidate.quarantined === true) reasonCodes.push("quarantined");
  if (!eligibleStatuses.has(candidate.candidateStatus)) {
    reasonCodes.push("status_not_internal_candidate");
  }
  if (
    candidate.productEligible === true
    || candidate.formalCourse === true
    || candidate.formalMastery === true
    || candidate.formalScoring === true
    || candidate.publicCatalogEligible === true
    || candidate.publicLaunchApproved === true
  ) {
    reasonCodes.push("formal_or_public_gate_requested");
  }

  const approved = reasonCodes.length === 0;
  return {
    decision: approved
      ? "owner_approved_for_internal_preview"
      : "blocked_from_internal_preview",
    allowedSurface: approved ? "protected_internal_preview" : "none",
    policyVersion: INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
    scopeKey: candidate.scopeKey,
    reasonCodes,
    coverageMode: "continuous_candidate_scope",
    automaticForFutureContractValidCandidates: true,
    ownerApprovalOnly: true,
    academicReviewSatisfied: false,
    rightsApproved: false,
    humanReviewRequired: true,
    productEligible: false,
    formalCourse: false,
    formalMastery: false,
    formalScoring: false,
    publicCatalogEligible: false,
    publicLaunchApproved: false,
  };
}

export function internalPreviewApprovalPresentation(
  scopeKey: InternalPreviewScopeKey,
) {
  const scope = INTERNAL_PREVIEW_SCOPE_DEFINITIONS.find(
    (item) => item.key === scopeKey,
  );
  if (!scope) throw new Error(`unknown internal preview scope: ${scopeKey}`);
  return {
    scopeKey,
    scopeTitle: scope.title,
    decision: "owner_approved_for_internal_preview" as const,
    statusLabel: "内部所有者已批准预览",
    policyVersion: INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
    coverageMode: "continuous_candidate_scope" as const,
    automaticForFutureContractValidCandidates: true,
    boundary:
      "仅批准在受保护内部版本中预览；仍待教研与权利审核，不是正式课程、正式掌握、正式评分、公开目录或公网上线批准。",
    humanReviewRequired: true,
    productEligible: false,
    formalCourse: false,
    formalMastery: false,
    formalScoring: false,
    publicCatalogEligible: false,
    publicLaunchApproved: false,
  };
}

export function allInternalPreviewApprovalPresentations() {
  return INTERNAL_PREVIEW_SCOPE_DEFINITIONS.map((scope) =>
    internalPreviewApprovalPresentation(scope.key),
  );
}
