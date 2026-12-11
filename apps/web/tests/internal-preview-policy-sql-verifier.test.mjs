import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { verifyInternalPreviewApprovalSql } from "../../../scripts/internal-preview-policy-sql-verifier.mjs";

const migrationUrl = new URL(
  "../drizzle/0064_internal_preview_owner_approvals.sql",
  import.meta.url,
);

test("audit verifier executes the real current-view policy instead of trusting keywords", async () => {
  const sql = await readFile(migrationUrl, "utf8");
  const result = verifyInternalPreviewApprovalSql(sql);

  assert.equal(result.passed, true);
  assert.equal(result.rowCount, 1);
  assert.equal(result.decision, "owner_approved_for_internal_preview");
  assert.equal(result.allowedSurface, "protected_internal_preview");
  assert.equal(result.formalAndPublicFlagsClosed, true);
});

test("audit verifier fails closed when the current decision or safety defaults are corrupted", async () => {
  const sql = await readFile(migrationUrl, "utf8");
  const revoked = sql.replace(
    "'internal-preview-approval-grading-aux-v1','internal-preview-policy-grading-aux-v1','owner_approved_for_internal_preview'",
    "'internal-preview-approval-grading-aux-v1','internal-preview-policy-grading-aux-v1','revoked'",
  );
  const unsafeDefault = sql.replace(
    "`product_eligible` integer NOT NULL DEFAULT 0",
    "`product_eligible` integer NOT NULL DEFAULT 1",
  );

  assert.equal(verifyInternalPreviewApprovalSql(revoked).passed, false);
  assert.equal(verifyInternalPreviewApprovalSql(unsafeDefault).passed, false);
});
