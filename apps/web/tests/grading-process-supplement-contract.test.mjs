import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const packageUrl = new URL(
  "../../reports/official-source-research/live-d1-grading-review-minimum-package-2026-08-28.json",
  projectRoot,
);

test("pending grading-process supplement fits the digest-bound D1 source contract", async () => {
  const [migration0052, migration0059, migration0060, reviewPackage] = await Promise.all([
    readFile(new URL("drizzle/0052_nationwide_grading_standards.sql", projectRoot), "utf8"),
    readFile(new URL("drizzle/0059_grading_approval_integrity.sql", projectRoot), "utf8"),
    readFile(new URL("drizzle/0060_grading_content_digest_binding.sql", projectRoot), "utf8"),
    readFile(packageUrl, "utf8").then(JSON.parse),
  ]);
  assert.equal(reviewPackage.status, "pending_human_review");
  assert.equal(reviewPackage.productEligible, false);
  assert.equal(reviewPackage.formalScoringAuthority, false);
  assert.equal(reviewPackage.sourceTaskCount, 11);

  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    database.exec(`
      CREATE TABLE exam_data_partitions (
        id TEXT PRIMARY KEY NOT NULL,
        region_code TEXT NOT NULL,
        name TEXT NOT NULL
      );
      INSERT INTO exam_data_partitions (id,region_code,name) VALUES
        ('partition-national','CN','全国基础资料库'),
        ('partition-beijing','CN-11','北京市基础资料库'),
        ('partition-hebei','CN-13','河北省基础资料库'),
        ('partition-jiangsu','CN-32','江苏省基础资料库'),
        ('partition-shandong','CN-37','山东省基础资料库'),
        ('partition-hubei','CN-42','湖北省基础资料库'),
        ('partition-guangdong','CN-44','广东省基础资料库'),
        ('partition-guangxi','CN-45','广西壮族自治区基础资料库'),
        ('partition-hainan','CN-46','海南省基础资料库'),
        ('partition-sichuan','CN-51','四川省基础资料库'),
        ('partition-guizhou','CN-52','贵州省基础资料库'),
        ('partition-qinghai','CN-63','青海省基础资料库');
    `);
    database.exec(migration0052);
    database.exec(migration0059);
    database.exec(migration0060);

    const insert = database.prepare(`
      INSERT INTO grading_standard_sources (
        id,authority_code,partition_id,exam_year,title,source_url,source_kind,
        evidence_scope,published_at,observed_at,rights_status,
        content_capture_status,review_status,formal_scoring_authority,notes,
        content_digest
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    const bindDigest = database.prepare(`
      UPDATE grading_standard_sources SET content_digest=? WHERE id=?
    `);
    for (const task of reviewPackage.tasks) {
      const row = task.proposedSourceRow;
      assert.equal(row.review_status, "pending_review");
      assert.equal(row.formal_scoring_authority, 0);
      assert.equal(row.content_digest, "0".repeat(64));
      assert.equal(
        createHash("sha256")
          .update(JSON.stringify(task.digestBinding.canonicalPayload))
          .digest("hex"),
        task.digestBinding.sha256,
      );
      insert.run(
        row.id,
        row.authority_code,
        row.partition_id,
        row.exam_year,
        row.title,
        row.source_url,
        row.source_kind,
        row.evidence_scope,
        row.published_at,
        row.observed_at,
        row.rights_status,
        row.content_capture_status,
        row.review_status,
        row.formal_scoring_authority,
        row.notes,
        row.content_digest,
      );
      bindDigest.run(task.digestBinding.sha256, row.id);
    }

    const sourceSummary = database
      .prepare(`
        SELECT count(*) AS total,
               sum(review_status='pending_review') AS pending,
               sum(formal_scoring_authority) AS formal,
               count(DISTINCT source_url) AS uniqueUrls
        FROM grading_standard_sources
        WHERE id LIKE 'grading-source-%'
      `)
      .get();
    assert.deepEqual({ ...sourceSummary }, {
      total: 21,
      pending: 21,
      formal: 0,
      uniqueUrls: 21,
    });
    assert.equal(
      database
        .prepare(`
          SELECT count(*) AS count FROM grading_standard_sources
          WHERE id IN (${reviewPackage.tasks.map(() => "?").join(",")})
            AND content_digest<>'${"0".repeat(64)}'
            AND length(content_digest)=64
            AND content_digest NOT GLOB '*[^0-9a-f]*'
        `)
        .get(...reviewPackage.tasks.map((task) => task.proposedSourceRow.id)).count,
      11,
    );
    assert.throws(
      () =>
        database.exec(`
          UPDATE grading_standard_sources
          SET review_status='approved'
          WHERE id='grading-source-guizhou-2026-process';
        `),
      /latest matching digest event/,
    );
    assert.equal(
      database
        .prepare(`
          SELECT exam_year AS examYear,evidence_scope AS evidenceScope
          FROM grading_standard_sources
          WHERE id='grading-source-hubei-2024-math-process-history'
        `)
        .get().examYear,
      2024,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});
