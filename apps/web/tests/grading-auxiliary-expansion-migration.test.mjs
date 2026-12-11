import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  buildExpansionMigration,
} from "../../../scripts/build-grading-auxiliary-expansion-migration.mjs";
import { readPartitionMap } from "../../../scripts/build-grading-auxiliary-migration.mjs";

const projectRoot = new URL("../", import.meta.url);
const repositoryRoot = new URL("../../../", import.meta.url);

async function fixture() {
  const [inventorySource, partitionSql, baseSql, approvalSql, expansionSql] =
    await Promise.all([
      readFile(
        new URL(
          "data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-08-28.pending.json",
          repositoryRoot,
        ),
        "utf8",
      ),
      readFile(new URL("drizzle/0017_nifty_bucky.sql", projectRoot), "utf8"),
      readFile(
        new URL("drizzle/0063_grading_auxiliary_reference_leads.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0064_internal_preview_owner_approvals.sql", projectRoot),
        "utf8",
      ),
      readFile(
        new URL("drizzle/0065_grading_auxiliary_expansion.sql", projectRoot),
        "utf8",
      ),
    ]);
  const inventory = JSON.parse(inventorySource);
  const built = buildExpansionMigration(
    inventory,
    readPartitionMap(partitionSql),
  );
  return {
    inventory,
    partitionSql,
    baseSql,
    approvalSql,
    expansionSql,
    built,
  };
}

test("0065 is a deterministic uncapped delta of all contract-valid unique candidates", async () => {
  const { inventory, expansionSql, built } = await fixture();

  assert.equal(inventory.scope.acquisitionLimit, null);
  assert.equal(inventory.records.length, 153);
  assert.equal(inventory.duplicateReferences.length, 2);
  assert.equal(inventory.rejectedLeads.length, 19);
  assert.equal(built.rows.leads.length, 153);
  assert.equal(built.rows.regions.length, 158);
  assert.equal(expansionSql.trim(), built.sql.trim());
  const executableStatements = expansionSql
    .split(/--> statement-breakpoint/gu)
    .map((statement) => statement.trim())
    .filter(Boolean);
  assert.ok(executableStatements.length > 2);
  assert.ok(
    executableStatements.every(
      (statement) => Buffer.byteLength(statement, "utf8") < 100_000,
    ),
  );
  assert.ok(
    inventory.records.every(
      (row) =>
        row.internalPreviewApproved === true &&
        row.internalPreviewApprovalStatus ===
          "owner_approved_for_internal_preview" &&
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        row.mayAffectFormalScoring === false,
    ),
  );
  assert.ok(
    [...inventory.duplicateReferences, ...inventory.rejectedLeads].every(
      (row) => row.internalPreviewApproved === false,
    ),
  );
});

test("0066 appends the 2026-09-09 delta while every formal and public gate stays closed", async () => {
  const [inventorySource, migrationSql, partitionSql, baseSql, approvalSql, firstExpansionSql] =
    await Promise.all([
      readFile(new URL("data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-09-09.pending.json", repositoryRoot), "utf8"),
      readFile(new URL("drizzle/0066_grading_auxiliary_expansion_2026_09_09.sql", projectRoot), "utf8"),
      readFile(new URL("drizzle/0017_nifty_bucky.sql", projectRoot), "utf8"),
      readFile(new URL("drizzle/0063_grading_auxiliary_reference_leads.sql", projectRoot), "utf8"),
      readFile(new URL("drizzle/0064_internal_preview_owner_approvals.sql", projectRoot), "utf8"),
      readFile(new URL("drizzle/0065_grading_auxiliary_expansion.sql", projectRoot), "utf8"),
    ]);
  const inventory = JSON.parse(inventorySource);
  const built = buildExpansionMigration(inventory, readPartitionMap(partitionSql));
  assert.equal(inventory.records.length, 10);
  assert.equal(inventory.duplicateReferences.length, 1);
  assert.equal(inventory.rejectedLeads.length, 2);
  assert.equal(built.sql, migrationSql);

  const database = new DatabaseSync(":memory:");
  try {
    database.exec(`${partitionSql}\n${baseSql}\n${approvalSql}\n${firstExpansionSql}\n${migrationSql}`);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM grading_auxiliary_reference_leads").get().count, 212);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM grading_auxiliary_reference_leads WHERE product_eligible!=0 OR formal_scoring_authority!=0").get().count, 0);
  } finally {
    database.close();
  }
});

test("an uncapped pass with zero new URLs produces a valid no-op instead of invalid INSERT SQL", () => {
  const emptyInventory = {
    schemaVersion: "gaokao-grading-auxiliary-expansion-v1",
    scope: { acquisitionLimit: null },
    summary: { recordCount: 0 },
    records: [],
    duplicateReferences: [],
    rejectedLeads: [],
  };
  const migration = buildExpansionMigration(emptyInventory, new Map());

  assert.equal(migration.rows.leads.length, 0);
  assert.equal(migration.rows.regions.length, 0);
  assert.doesNotMatch(migration.sql, /INSERT INTO/u);
  const database = new DatabaseSync(":memory:");
  try {
    assert.doesNotThrow(() => database.exec(migration.sql));
  } finally {
    database.close();
  }
});

test("0063-0065 persist 202 research links while every formal and public gate stays closed", async () => {
  const {
    inventory,
    partitionSql,
    baseSql,
    approvalSql,
    expansionSql,
  } = await fixture();
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec(partitionSql);
    database.exec(baseSql);
    database.exec(approvalSql);
    database.exec(expansionSql);

    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS count FROM grading_auxiliary_reference_leads")
        .get().count,
      202,
    );
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM grading_auxiliary_reference_regions",
        )
        .get().count,
      210,
    );
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(DISTINCT source_url) AS count FROM grading_auxiliary_reference_leads",
        )
        .get().count,
      202,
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
        ["commercial_question_bank", 42],
        ["community", 30],
        ["official_primary", 68],
        ["school_or_teaching_research", 62],
      ],
    );
    assert.equal(
      database
        .prepare(
          `SELECT COUNT(DISTINCT region_code) AS count
             FROM grading_auxiliary_reference_regions
            WHERE coverage_basis IN ('direct_region_source','multi_region_summary')
              AND region_code!='CN'`,
        )
        .get().count,
      31,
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
    assert.deepEqual(
      {
        ...database
          .prepare(
            `SELECT COUNT(*) AS scopes,
                    sum(decision='owner_approved_for_internal_preview') AS approved,
                    sum(product_eligible) AS product,
                    sum(formal_scoring) AS formal_scoring,
                    sum(public_launch_approved) AS public_launch
               FROM internal_preview_current_owner_approvals`,
          )
          .get(),
      },
      { scopes: 9, approved: 9, product: 0, formal_scoring: 0, public_launch: 0 },
    );

    const excludedIds = [
      ...inventory.duplicateReferences.map((row) => row.id),
      ...inventory.rejectedLeads.map((row) => row.id),
    ];
    const findId = database.prepare(
      "SELECT COUNT(*) AS count FROM grading_auxiliary_reference_leads WHERE id=?",
    );
    assert.ok(excludedIds.every((id) => findId.get(id).count === 0));

    assert.throws(
      () =>
        database.exec(
          "UPDATE grading_auxiliary_reference_leads SET product_eligible=1 WHERE id=(SELECT id FROM grading_auxiliary_reference_leads WHERE input_path LIKE '%expansion%' LIMIT 1)",
        ),
      /append-only/u,
    );
  } finally {
    database.close();
  }
});
