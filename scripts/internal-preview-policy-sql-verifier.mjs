import { DatabaseSync } from "node:sqlite";

export function verifyInternalPreviewApprovalSql(
  sql,
  scopeKey = "grading_auxiliary_research_candidates",
) {
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec(sql);
    const rows = database
      .prepare(
        `SELECT policy_version, scope_key, coverage_mode, decision,
                human_review_required, product_eligible, formal_course,
                formal_mastery, formal_scoring, public_catalog_eligible,
                public_launch_approved
           FROM internal_preview_current_owner_approvals
          WHERE scope_key=?`,
      )
      .all(scopeKey);
    const row = rows[0];
    const passed =
      rows.length === 1 &&
      row.policy_version === "owner-internal-preview-continuous-v1" &&
      row.scope_key === scopeKey &&
      row.coverage_mode === "continuous_candidate_scope" &&
      row.decision === "owner_approved_for_internal_preview" &&
      row.human_review_required === 1 &&
      row.product_eligible === 0 &&
      row.formal_course === 0 &&
      row.formal_mastery === 0 &&
      row.formal_scoring === 0 &&
      row.public_catalog_eligible === 0 &&
      row.public_launch_approved === 0;
    return {
      passed,
      rowCount: rows.length,
      scopeKey,
      decision: row?.decision ?? null,
      allowedSurface: passed ? "protected_internal_preview" : "none",
      policyVersion: row?.policy_version ?? null,
      formalAndPublicFlagsClosed:
        passed &&
        row.product_eligible === 0 &&
        row.formal_course === 0 &&
        row.formal_mastery === 0 &&
        row.formal_scoring === 0 &&
        row.public_catalog_eligible === 0 &&
        row.public_launch_approved === 0,
      error: null,
    };
  } catch (error) {
    return {
      passed: false,
      rowCount: 0,
      scopeKey,
      decision: null,
      allowedSurface: "none",
      policyVersion: null,
      formalAndPublicFlagsClosed: false,
      error: error instanceof Error ? error.message : "unknown_sql_error",
    };
  } finally {
    database.close();
  }
}
