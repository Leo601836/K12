import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  buildAuxiliaryMigrationRows,
  readPartitionMap,
  renderAuxiliaryMigrationInserts,
} from "../../../scripts/build-grading-auxiliary-migration.mjs";

const projectRoot = new URL("../", import.meta.url);
const repositoryRoot = new URL("../../../", import.meta.url);
const execFileAsync = promisify(execFile);

async function fixture() {
  const [inventorySource, partitionSql, migration] = await Promise.all([
    readFile(
      new URL(
        "data/foundation/sources/gaokao-grading-auxiliary-research.pending.json",
        repositoryRoot,
      ),
      "utf8",
    ),
    readFile(new URL("drizzle/0017_nifty_bucky.sql", projectRoot), "utf8"),
    readFile(
      new URL(
        "drizzle/0063_grading_auxiliary_reference_leads.sql",
        projectRoot,
      ),
      "utf8",
    ),
  ]);
  const inventory = JSON.parse(inventorySource);
  const rows = buildAuxiliaryMigrationRows(
    inventory,
    readPartitionMap(partitionSql),
  );
  return { inventory, partitionSql, migration, rows };
}

test("0063 seed is a deterministic copy of the reviewed auxiliary inventory", async () => {
  const { inventory, migration, rows } = await fixture();
  assert.equal(inventory.records.length, 49);
  assert.equal(inventory.existingInventoryReferences.length, 1);
  assert.equal(inventory.rejectedLeads.length, 9);
  assert.equal(rows.leads.length, 49);
  assert.equal(rows.regions.length, 52);
  assert.ok(migration.includes(renderAuxiliaryMigrationInserts(rows)));
  assert.doesNotMatch(migration, /^\+-- BEGIN GENERATED/mu);

  const tierCounts = Object.fromEntries(
    ["official_primary", "school_or_teaching_research", "commercial_question_bank", "community"].map(
      (tier) => [
        tier,
        rows.leads.filter((lead) => lead.sourceTier === tier).length,
      ],
    ),
  );
  assert.deepEqual(tierCounts, {
    official_primary: 19,
    school_or_teaching_research: 12,
    commercial_question_bank: 10,
    community: 8,
  });
  assert.ok(
    rows.leads.every(
      (lead) =>
        lead.reviewStatus === "pending_review" &&
        lead.productEligible === 0 &&
        lead.formalScoringAuthority === 0,
    ),
  );
});

test("0063 persists research-only leads and keeps aggregate platform claims national", async () => {
  const { partitionSql, migration } = await fixture();
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec(partitionSql);
    database.exec(migration);

    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS count FROM grading_auxiliary_reference_leads")
        .get().count,
      49,
    );
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM grading_auxiliary_reference_regions",
        )
        .get().count,
      52,
    );
    assert.deepEqual(
      database
        .prepare(
          `SELECT source_tier AS tier, COUNT(*) AS count
             FROM grading_auxiliary_reference_leads
            GROUP BY source_tier
            ORDER BY source_tier`,
        )
        .all()
        .map(({ tier, count }) => [tier, count]),
      [
        ["commercial_question_bank", 10],
        ["community", 8],
        ["official_primary", 19],
        ["school_or_teaching_research", 12],
      ],
    );
    assert.equal(
      database
        .prepare(
          `SELECT COUNT(DISTINCT region_code) AS count
             FROM grading_auxiliary_reference_regions
            WHERE coverage_basis IN ('direct_region_source','multi_region_summary')`,
        )
        .get().count,
      30,
    );
    assert.deepEqual(
      database
        .prepare(
          `SELECT DISTINCT region_code
             FROM grading_auxiliary_reference_regions
            WHERE coverage_basis='source_claimed_aggregate_mapping'`,
        )
        .all()
        .map(({ region_code }) => region_code),
      ["CN"],
    );
    assert.equal(
      database
        .prepare(
          `SELECT COUNT(*) AS count
             FROM grading_auxiliary_reference_leads
            WHERE review_status!='pending_review'
               OR product_eligible!=0
               OR formal_scoring_authority!=0
               OR rights_status!='metadata_link_only'`,
        )
        .get().count,
      0,
    );

    assert.throws(
      () =>
        database.exec(
          "UPDATE grading_auxiliary_reference_leads SET product_eligible=1 WHERE id=(SELECT id FROM grading_auxiliary_reference_leads LIMIT 1)",
        ),
      /append-only/u,
    );
    assert.throws(
      () =>
        database.exec(
          "DELETE FROM grading_auxiliary_reference_regions WHERE rowid=(SELECT rowid FROM grading_auxiliary_reference_regions LIMIT 1)",
        ),
      /append-only/u,
    );
  } finally {
    database.close();
  }
});

test("nationwide audit exposes auxiliary counts without opening product gates", async () => {
  const auditScript = new URL(
    "scripts/nationwide-personalization-gap-audit.mjs",
    repositoryRoot,
  );
  await execFileAsync(
    process.execPath,
    [fileURLToPath(auditScript), "--date", "2026-08-28", "--allow-blocked"],
    {
      cwd: fileURLToPath(repositoryRoot),
      windowsHide: true,
    },
  );

  const [reportSource, markdown] = await Promise.all([
    readFile(
      new URL(
        "reports/nationwide-personalization-gap-audit-2026-08-28.json",
        repositoryRoot,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "reports/nationwide-personalization-gap-audit-2026-08-28.md",
        repositoryRoot,
      ),
      "utf8",
    ),
  ]);
  const report = JSON.parse(reportSource);
  const auxiliary = report.checks.gradingAuxiliaryResearch;

  assert.equal(report.schemaVersion, "nationwide-personalization-gap-audit-v4");
  assert.deepEqual(
    {
      records: auxiliary.recordCount,
      directRegions: auxiliary.directOrMultiRegionCoverageCount,
      existingReferences: auxiliary.existingInventoryReferenceCount,
      combinedResearchRegions: auxiliary.combinedTransparentResearchRegionCount,
      productEligible: auxiliary.productEligibleRecordCount,
      formalScoring: auxiliary.formalScoringAuthorityRecordCount,
      approvedItemRubrics: auxiliary.publiclyApprovedItemLevelRubricCount,
    },
    {
      records: 202,
      directRegions: 31,
      existingReferences: 1,
      combinedResearchRegions: 31,
      productEligible: 0,
      formalScoring: 0,
      approvedItemRubrics: 0,
    },
  );
  assert.deepEqual(auxiliary.existingInventoryReferenceRegionCodes, ["CN-42"]);
  assert.equal(auxiliary.baseRecordCount, 49);
  assert.equal(auxiliary.expansionRecordCount, 153);
  assert.equal(auxiliary.baseDirectOrMultiRegionCoverageCount, 30);
  assert.equal(auxiliary.internalPreviewOwnerPolicyPresent, true);
  assert.equal(auxiliary.explicitlyStampedInternalPreviewApprovedRecordCount, 153);
  assert.equal(auxiliary.internalPreviewApprovedRecordCount, 202);
  assert.equal(auxiliary.duplicateReferenceCount, 2);
  assert.equal(auxiliary.expansionIntegrityPassed, true);
  assert.equal(auxiliary.frozenInventoryIntegrityPassed, true);
  assert.equal(auxiliary.allRecordsResearchOnly, true);
  assert.equal(auxiliary.informationalOnly, true);
  assert.equal(auxiliary.contributesToHardGate, false);
  assert.equal(auxiliary.mayAffectRegionalPersonalization, false);
  assert.equal(auxiliary.mayAffectPublicLaunch, false);
  assert.equal(
    auxiliary.sourceClaimedAggregateCoverageCountsAsDirectEvidence,
    false,
  );
  assert.equal(report.regionalPersonalization.status, "SAFE_FALLBACK_ONLY");
  assert.equal(report.publicLaunch.status, "BLOCKED");
  assert.ok(
    [...report.hardGates, ...report.regionalPersonalization.gates, ...report.publicLaunch.gates]
      .every((item) => !item.id.includes("auxiliary")),
  );
  assert.match(markdown, /累计 202 条唯一链接/u);
  assert.match(markdown, /本轮扩充 153/u);
  assert.match(markdown, /原库存湖北去重引用/u);
  assert.match(markdown, /透明统计，不启用产品/u);
});
