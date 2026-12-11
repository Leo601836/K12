import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  allInternalPreviewApprovalPresentations,
  evaluateInternalPreviewApproval,
  INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
  INTERNAL_PREVIEW_BLOCKED_STATUSES,
  INTERNAL_PREVIEW_SCOPE_DEFINITIONS,
} from "../lib/internal-preview-approval.ts";
import {
  INTERNAL_PREVIEW_POLICY_VERSION as GRADING_EXPANSION_INTERNAL_PREVIEW_POLICY_VERSION,
} from "../../../scripts/build-grading-auxiliary-expansion.mjs";

const webRoot = new URL("../", import.meta.url);

test("owner approval covers every current and future contract-valid candidate without a count cap", () => {
  assert.equal(
    GRADING_EXPANSION_INTERNAL_PREVIEW_POLICY_VERSION,
    INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
  );
  assert.equal(INTERNAL_PREVIEW_SCOPE_DEFINITIONS.length, 9);
  for (const scope of INTERNAL_PREVIEW_SCOPE_DEFINITIONS) {
    const decision = evaluateInternalPreviewApproval({
      scopeKey: scope.key,
      candidateStatus: "pending_review",
      contractValid: true,
    });
    assert.equal(decision.decision, "owner_approved_for_internal_preview");
    assert.equal(decision.allowedSurface, "protected_internal_preview");
    assert.equal(decision.policyVersion, INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION);
    assert.equal(decision.coverageMode, "continuous_candidate_scope");
    assert.equal(decision.automaticForFutureContractValidCandidates, true);
    assert.equal(decision.ownerApprovalOnly, true);
    assert.equal(decision.humanReviewRequired, true);
    assert.equal(decision.academicReviewSatisfied, false);
    assert.equal(decision.rightsApproved, false);
    assert.equal(decision.productEligible, false);
    assert.equal(decision.formalCourse, false);
    assert.equal(decision.formalMastery, false);
    assert.equal(decision.formalScoring, false);
    assert.equal(decision.publicCatalogEligible, false);
    assert.equal(decision.publicLaunchApproved, false);
  }
});

test("rejected, quarantined, blocked and invalid records never inherit internal approval", () => {
  for (const candidateStatus of INTERNAL_PREVIEW_BLOCKED_STATUSES) {
    const decision = evaluateInternalPreviewApproval({
      scopeKey: "grading_auxiliary_research_candidates",
      candidateStatus,
      contractValid: true,
      rejected: candidateStatus.startsWith("rejected"),
      quarantined: candidateStatus === "quarantined",
    });
    assert.equal(decision.decision, "blocked_from_internal_preview");
    assert.equal(decision.allowedSurface, "none");
  }
  assert.equal(evaluateInternalPreviewApproval({
    scopeKey: "g1_math_candidate_path",
    candidateStatus: "candidate_preview",
    contractValid: false,
  }).decision, "blocked_from_internal_preview");
  assert.equal(evaluateInternalPreviewApproval({
    scopeKey: "unknown",
    candidateStatus: "pending_review",
    contractValid: true,
  }).decision, "blocked_from_internal_preview");
});

test("internal approval rejects any attempted formal or public escalation", () => {
  for (const field of [
    "productEligible",
    "formalCourse",
    "formalMastery",
    "formalScoring",
    "publicCatalogEligible",
    "publicLaunchApproved",
  ]) {
    const decision = evaluateInternalPreviewApproval({
      scopeKey: "methodology_analysis_candidates",
      candidateStatus: "internal_preview",
      contractValid: true,
      [field]: true,
    });
    assert.equal(decision.decision, "blocked_from_internal_preview");
    assert.ok(decision.reasonCodes.includes("formal_or_public_gate_requested"));
  }
});

test("0064 stores nine append-only owner approvals with every formal gate false", async () => {
  const [migration, schema] = await Promise.all([
    readFile(
      new URL("drizzle/0064_internal_preview_owner_approvals.sql", webRoot),
      "utf8",
    ),
    readFile(new URL("db/schema.ts", webRoot), "utf8"),
  ]);
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    database.exec(migration);
    assert.deepEqual({ ...database.prepare(`
      SELECT count(*) AS total,
             sum(decision='owner_approved_for_internal_preview') AS approved,
             sum(human_review_required) AS humanReview,
             sum(product_eligible) AS productEligible,
             sum(formal_course) AS formalCourse,
             sum(formal_mastery) AS formalMastery,
             sum(formal_scoring) AS formalScoring,
             sum(public_catalog_eligible) AS publicCatalog,
             sum(public_launch_approved) AS publicLaunch
      FROM internal_preview_current_owner_approvals
    `).get() }, {
      total: 9,
      approved: 9,
      humanReview: 9,
      productEligible: 0,
      formalCourse: 0,
      formalMastery: 0,
      formalScoring: 0,
      publicCatalog: 0,
      publicLaunch: 0,
    });
    assert.throws(
      () => database.exec(`
        UPDATE internal_preview_approval_policies
        SET product_eligible=1
        WHERE scope_key='g1_math_candidate_path';
      `),
      /append-only/u,
    );
    assert.throws(
      () => database.exec(`
        DELETE FROM internal_preview_approval_events
        WHERE id='internal-preview-approval-g1-math-v1';
      `),
      /append-only/u,
    );
    assert.throws(
      () => database.exec(`
        INSERT INTO internal_preview_approval_policies (
          id,policy_version,scope_key,scope_title,selector_json,
          eligible_statuses_json,blocked_statuses_json,product_eligible,effective_at
        ) VALUES (
          'unsafe','unsafe-v1','g1_math_candidate_path','unsafe','{}',
          '["pending_review"]','["rejected"]',1,1787846500
        );
      `),
      /CHECK constraint failed/u,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
  assert.match(schema, /export const internalPreviewApprovalPolicies/);
  assert.match(schema, /export const internalPreviewApprovalEvents/);
});

test("protected internal surfaces show owner approval while public consumers remain disconnected", async () => {
  const [
    approvalApi,
    analysisRoute,
    auditPage,
    auditClient,
    studentPage,
    studentClient,
    completePage,
    publicCatalog,
    platformCatalog,
    tutor,
    studyPlans,
  ] = await Promise.all([
    readFile(new URL("app/api/internal/preview-approvals/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/internal/methodology/analysis-candidates/route.ts", webRoot), "utf8"),
    readFile(new URL("app/internal/methodology-preview/page.tsx", webRoot), "utf8"),
    readFile(new URL("app/internal/methodology-preview/methodology-preview-client.tsx", webRoot), "utf8"),
    readFile(new URL("app/internal/methodology-student-preview/page.tsx", webRoot), "utf8"),
    readFile(new URL("app/internal/methodology-student-preview/methodology-student-preview-client.tsx", webRoot), "utf8"),
    readFile(new URL("app/internal/g3-math-complete-preview/page.tsx", webRoot), "utf8"),
    readFile(new URL("app/api/methodology/catalog/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/platform/catalog/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/ai/tutor/route.ts", webRoot), "utf8"),
    readFile(new URL("app/api/study-plans/route.ts", webRoot), "utf8"),
  ]);
  assert.match(approvalApi, /authorizeInternalMethodologyRequest/);
  assert.match(approvalApi, /allInternalPreviewApprovalPresentations/);
  assert.match(analysisRoute, /ownerApproval/);
  assert.match(analysisRoute, /owner_approved_for_preview_not_formally_approved/);
  for (const source of [auditPage, studentPage, completePage]) {
    assert.match(source, /internalPreviewApprovalPresentation/);
  }
  assert.match(auditClient, /内部批准不等于教研、权利、正式推荐或发布批准/);
  assert.match(studentClient, /已获所有者内部预览批准/);
  assert.match(completePage, /ownerApproval\.statusLabel/);
  for (const source of [publicCatalog, platformCatalog, tutor, studyPlans]) {
    assert.doesNotMatch(source, /internal_preview_current_owner_approvals/);
    assert.doesNotMatch(source, /internalPreviewApprovalPresentation/);
    assert.doesNotMatch(source, /preview-approvals/);
  }

  const presentations = allInternalPreviewApprovalPresentations();
  assert.equal(presentations.length, 9);
  assert.ok(presentations.every((item) => item.publicLaunchApproved === false));
});
