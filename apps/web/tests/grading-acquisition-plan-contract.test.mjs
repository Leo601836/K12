import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildPlan,
  parseRegions,
} from "../../../scripts/build-grading-acquisition-plan.mjs";

const repositoryRoot = new URL("../../../", import.meta.url);

test("unbounded grading acquisition plan covers 32 scopes, ten years and eight artifact types", async () => {
  const migration = await readFile(
    new URL("apps/web/drizzle/0017_nifty_bucky.sql", repositoryRoot),
    "utf8",
  );
  const regions = parseRegions(migration);
  const plan = buildPlan(migration);

  assert.equal(regions.length, 32);
  assert.equal(plan.scope.yearFrom, 2017);
  assert.equal(plan.scope.yearTo, 2026);
  assert.equal(plan.scope.artifactTypeCount, 8);
  assert.equal(plan.summary.targetCount, 32 * 10 * 8);
  assert.equal(plan.targets.length, 2560);
  assert.equal(plan.policy.recordLimit, null);
  assert.ok(plan.targets.every((target) => target.recordLimit === null));
  assert.equal(new Set(plan.targets.map((target) => target.id)).size, 2560);
  assert.equal(
    new Set(plan.targets.map((target) => target.query)).size,
    2560,
  );
  assert.equal(plan.policy.appendOnly, true);
  assert.equal(plan.policy.rejectedAndQuarantinedNeverAutoApproved, true);
  assert.equal(
    plan.policy.internalPreviewApprovalDoesNotGrantAcademicRightsOrProductApproval,
    true,
  );
});
