import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  allInternalPreviewApprovalPresentations,
  evaluateInternalPreviewApproval,
  INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
  INTERNAL_PREVIEW_BLOCKED_STATUSES,
  INTERNAL_PREVIEW_SCOPE_DEFINITIONS,
} from "../apps/web/lib/internal-preview-approval.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = async (relativePath) =>
  JSON.parse(await readFile(path.join(root, relativePath), "utf8"));

const [
  g1,
  g3Complete,
  methodology,
  g3Graph,
  remediation,
  gradingNational,
  gradingAuxiliary,
  gradingAuxiliaryExpansion,
  gradingAuxiliaryExpansionLatest,
  migration,
] = await Promise.all([
  readJson("data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json"),
  readJson("data/methodology/analysis-runs/g3-math-complete-preview-20260809.json"),
  readJson("data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json"),
  readJson("data/knowledge-graph/generated/g3-all-subjects-methodology-review-data.json"),
  readJson("data/remediation/g3-math-stage-0.5-detailed-methodology.json"),
  readJson("data/foundation/sources/gaokao-2026-grading-research-inventory.json"),
  readJson("data/foundation/sources/gaokao-grading-auxiliary-research.pending.json"),
  readJson(
    "data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-08-28.pending.json",
  ),
  readJson(
    "data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-09-09.pending.json",
  ),
  readFile(
    path.join(
      root,
      "apps/web/drizzle/0064_internal_preview_owner_approvals.sql",
    ),
    "utf8",
  ),
]);

const observations = [
  observation(
    "g1_math_candidate_path",
    g1.units.length,
    g1.governance?.contentStatus ?? "candidate_preview",
    "data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json",
  ),
  observation(
    "g3_math_complete_candidate",
    g3Complete.coverage.knowledgePoints,
    g3Complete.status.content,
    "data/methodology/analysis-runs/g3-math-complete-preview-20260809.json",
  ),
  observation(
    "methodology_analysis_candidates",
    methodology.studentProjection.methods.length,
    methodology.resolution.contentStatus,
    "data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json",
  ),
  observation(
    "methodology_teacher_inventory_candidates",
    Object.values(g3Graph.subjects).reduce(
      (sum, subject) => sum + subject.stats.inventoryEvents,
      0,
    ),
    "pending_review",
    "data/knowledge-graph/generated/g3-all-subjects-methodology-review-data.json",
  ),
  observation(
    "g3_nine_subject_knowledge_graph_candidates",
    Object.values(g3Graph.subjects).reduce(
      (sum, subject) => sum + subject.nodes.length,
      0,
    ),
    g3Graph.status,
    "data/knowledge-graph/generated/g3-all-subjects-methodology-review-data.json",
  ),
  observation(
    "g3_math_remediation_demo_candidates",
    remediation.cards.length,
    remediation.releaseStatus,
    "data/remediation/g3-math-stage-0.5-detailed-methodology.json",
  ),
  observation(
    "specialization_content_candidates",
    0,
    "pending_review",
    "runtime append-only queue; no checked-in candidate seed",
  ),
  observation(
    "nationwide_grading_research_candidates",
    gradingNational.records.filter(
      (record) => record.collectionStatus === "candidate_pending_review",
    ).length,
    "candidate_pending_review",
    "data/foundation/sources/gaokao-2026-grading-research-inventory.json",
    {
      excludedMissingOrRejected: gradingNational.records.filter(
        (record) => record.collectionStatus !== "candidate_pending_review",
      ).length,
    },
  ),
  observation(
    "grading_auxiliary_research_candidates",
    gradingAuxiliary.records.length + gradingAuxiliaryExpansion.records.length + gradingAuxiliaryExpansionLatest.records.length,
    gradingAuxiliary.governance.reviewStatus,
    "base auxiliary ledger + 2026-08-28 expansion + 2026-09-09 expansion",
    {
      baseCount: gradingAuxiliary.records.length,
      expansionCount: gradingAuxiliaryExpansion.records.length + gradingAuxiliaryExpansionLatest.records.length,
      excludedRejectedOrDuplicate:
        gradingAuxiliary.rejectedLeads.length
        + gradingAuxiliaryExpansion.rejectedLeads.length
        + gradingAuxiliaryExpansion.duplicateReferences.length
        + gradingAuxiliaryExpansionLatest.rejectedLeads.length
        + gradingAuxiliaryExpansionLatest.duplicateReferences.length,
    },
  ),
];

assert(
  [...gradingAuxiliaryExpansion.records, ...gradingAuxiliaryExpansionLatest.records].every(
    (record) =>
      record.internalPreviewApproved === true
      && record.internalPreviewApprovalStatus ===
        "owner_approved_for_internal_preview"
      && record.reviewStatus === "pending_review"
      && record.productEligible === false
      && record.formalCourse === false
      && record.formalMastery === false
      && record.formalScoring === false
      && record.formalScoringAuthority === false
      && record.publicCatalogEligible === false
      && record.publicLaunchApproved === false,
  ),
  "every expansion row must preserve owner-only internal approval",
);
assert(
  [
    ...gradingAuxiliaryExpansion.rejectedLeads,
    ...gradingAuxiliaryExpansion.duplicateReferences,
  ].every(
    (record) =>
      record.internalPreviewApproved === false
      && record.productEligible === false
      && record.formalScoringAuthority === false
      && record.publicLaunchApproved === false,
  ),
  "rejected and duplicate expansion rows must remain outside internal preview",
);

assert(
  observations.length === INTERNAL_PREVIEW_SCOPE_DEFINITIONS.length,
  "every internal-preview scope must have an audit observation",
);
assert(
  new Set(observations.map((item) => item.scopeKey)).size ===
    INTERNAL_PREVIEW_SCOPE_DEFINITIONS.length,
  "internal-preview scope observations must be unique",
);

for (const item of observations) {
  const decision = evaluateInternalPreviewApproval({
    scopeKey: item.scopeKey,
    candidateStatus: item.candidateStatus,
    contractValid: true,
  });
  assert(
    decision.decision === "owner_approved_for_internal_preview",
    `${item.scopeKey} must be internally approved: ${decision.reasonCodes.join(",")}`,
  );
  Object.assign(item, {
    decision: decision.decision,
    policyVersion: decision.policyVersion,
    publicLaunchApproved: decision.publicLaunchApproved,
    productEligible: decision.productEligible,
    formalCourse: decision.formalCourse,
    formalMastery: decision.formalMastery,
    formalScoring: decision.formalScoring,
  });
}

for (const blockedStatus of INTERNAL_PREVIEW_BLOCKED_STATUSES) {
  const decision = evaluateInternalPreviewApproval({
    scopeKey: "grading_auxiliary_research_candidates",
    candidateStatus: blockedStatus,
    contractValid: true,
    rejected: blockedStatus.startsWith("rejected"),
    quarantined: blockedStatus === "quarantined",
  });
  assert(
    decision.decision === "blocked_from_internal_preview",
    `${blockedStatus} must never be auto-approved`,
  );
}

const database = new DatabaseSync(":memory:");
try {
  database.exec("PRAGMA foreign_keys=ON");
  database.exec(migration);
  const dbSummary = database.prepare(`
    SELECT count(*) AS scopeCount,
           sum(decision='owner_approved_for_internal_preview') AS approved,
           sum(human_review_required) AS humanReviewRequired,
           sum(product_eligible) AS productEligible,
           sum(formal_course) AS formalCourse,
           sum(formal_mastery) AS formalMastery,
           sum(formal_scoring) AS formalScoring,
           sum(public_catalog_eligible) AS publicCatalogEligible,
           sum(public_launch_approved) AS publicLaunchApproved
    FROM internal_preview_current_owner_approvals
  `).get();
  assert(dbSummary.scopeCount === 9, "0064 must seed nine continuous scopes");
  assert(dbSummary.approved === 9, "all nine scopes must have current owner approval");
  assert(dbSummary.humanReviewRequired === 9, "human review must remain required");
  for (const key of [
    "productEligible",
    "formalCourse",
    "formalMastery",
    "formalScoring",
    "publicCatalogEligible",
    "publicLaunchApproved",
  ]) {
    assert(dbSummary[key] === 0, `${key} must remain false for every scope`);
  }
  assertThrows(
    () => database.exec(`
      UPDATE internal_preview_approval_policies
      SET public_launch_approved=1
      WHERE scope_key='g1_math_candidate_path';
    `),
    "append-only policy update",
  );
  assertThrows(
    () => database.exec(`
      DELETE FROM internal_preview_approval_events
      WHERE id='internal-preview-approval-g1-math-v1';
    `),
    "append-only event delete",
  );
} finally {
  database.close();
}

const presentations = allInternalPreviewApprovalPresentations();
assert(
  presentations.every(
    (item) =>
      item.decision === "owner_approved_for_internal_preview"
      && item.coverageMode === "continuous_candidate_scope"
      && item.automaticForFutureContractValidCandidates
      && item.humanReviewRequired
      && !item.productEligible
      && !item.formalCourse
      && !item.formalMastery
      && !item.formalScoring
      && !item.publicCatalogEligible
      && !item.publicLaunchApproved,
  ),
  "all presentation projections must preserve the internal-only boundary",
);

console.log(JSON.stringify({
  ok: true,
  policyVersion: INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
  coverageMode: "continuous_candidate_scope",
  scopeCount: observations.length,
  currentOwnerApprovedScopeCount: observations.length,
  automaticForFutureContractValidCandidates: true,
  rejectedOrQuarantinedAutoApproval: false,
  observations,
  note: "Scope counts overlap and must not be added into a unique-artifact total.",
}, null, 2));

function observation(scopeKey, observedCount, candidateStatus, source, extra = {}) {
  return {
    scopeKey,
    observedCount,
    candidateStatus,
    source,
    sourceReferenceDigest: createHash("sha256").update(source).digest("hex"),
    ...extra,
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertThrows(run, label) {
  let threw = false;
  try {
    run();
  } catch {
    threw = true;
  }
  assert(threw, `${label} must fail closed`);
}
