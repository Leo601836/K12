import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  comparePublicGradingProfiles,
  parsePublicGradingProfile,
  profileMayEnterProduct,
} from "../lib/grading-comparison/agent.ts";
import { assignmentCoversSubject } from "../lib/exam-context.ts";

const projectRoot = new URL("../", import.meta.url);

test("0052 registers bounded public evidence and keeps every seeded profile pending", async () => {
  const [migration, registry] = await Promise.all([
    readFile(
      new URL("drizzle/0052_nationwide_grading_standards.sql", projectRoot),
      "utf8",
    ),
    readFile(
      new URL(
        "../../data/foundation/sources/gaokao-2026-public-grading-process.official.json",
        projectRoot,
      ),
      "utf8",
    ).then(JSON.parse),
  ]);
  const database = gradingDatabase(migration);
  try {
    const sourceSummary = database
      .prepare(`
        SELECT count(*) AS total,
               sum(review_status='pending_review') AS pending,
               sum(formal_scoring_authority) AS formalScoringSources,
               count(DISTINCT source_url) AS uniqueUrls
        FROM grading_standard_sources
      `)
      .get();
    assert.deepEqual({ ...sourceSummary }, {
      total: 10,
      pending: 10,
      formalScoringSources: 0,
      uniqueUrls: 10,
    });
    const profileSummary = database
      .prepare(`
        SELECT count(*) AS total,
               sum(review_status='pending_review') AS pending,
               sum(product_eligible) AS productEligible,
               sum(formal_scoring_eligible) AS formalScoringProfiles
        FROM grading_standard_profiles
      `)
      .get();
    assert.deepEqual({ ...profileSummary }, {
      total: 6,
      pending: 6,
      productEligible: 0,
      formalScoringProfiles: 0,
    });
    assert.equal(
      database.prepare("SELECT count(*) AS total FROM grading_standard_gap_ledger").get()
        .total,
      6,
    );
    assert.equal(registry.schemaVersion, "gaokao-public-grading-process-v1");
    assert.equal(registry.scope.coverage, "initial_authoritative_source_set_not_exhaustive");
    assert.equal(registry.governance.sourceKind, "official_public_process");
    assert.equal(registry.governance.rightsStatus, "metadata_link_only");
    assert.equal(registry.governance.reviewStatus, "pending_review");
    assert.equal(registry.governance.formalScoringAuthority, false);
    assert.equal(registry.sources.length, 10);
    assert.ok(registry.sources.every((source) => source.status === "pending_review"));
    const databaseUrls = database
      .prepare("SELECT source_url AS url FROM grading_standard_sources ORDER BY source_url")
      .all()
      .map((row) => row.url);
    assert.deepEqual(
      databaseUrls,
      registry.sources.map((source) => source.url).sort(),
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("profile approval requires all linked source evidence to be approved", async () => {
  const migration = await readFile(
    new URL("drizzle/0052_nationwide_grading_standards.sql", projectRoot),
    "utf8",
  );
  const database = gradingDatabase(migration);
  try {
    assert.throws(
      () =>
        database.exec(`
          UPDATE grading_standard_profiles
          SET review_status='approved', product_eligible=1
          WHERE id='grading-profile-cn-2026-public-process-v1';
        `),
      /requires approved public evidence|all linked grading evidence must be approved/,
    );
    approveProfile(database, "grading-profile-cn-2026-public-process-v1");
    approveProfile(database, "grading-profile-beijing-2026-public-process-v1");
    const approved = database
      .prepare(`
        SELECT review_status AS reviewStatus,
               product_eligible AS productEligible,
               formal_scoring_eligible AS formalScoringEligible
        FROM grading_standard_profiles
        WHERE id='grading-profile-beijing-2026-public-process-v1'
      `)
      .get();
    assert.deepEqual({ ...approved }, {
      reviewStatus: "approved",
      productEligible: 1,
      formalScoringEligible: 0,
    });

    database.exec(`
      INSERT INTO grading_comparison_agent_runs (
        id,national_profile_id,regional_profile_id,partition_id,exam_year,
        subject,input_digest,agent_version,status
      ) VALUES (
        'grading-run-1','grading-profile-cn-2026-public-process-v1',
        'grading-profile-beijing-2026-public-process-v1','partition-beijing',
        2026,'math','digest-1','national-local-public-process-comparator-v1','succeeded'
      );
      INSERT INTO grading_comparison_agent_outputs (
        id,run_id,output_json,evidence_json
      ) VALUES (
        'grading-output-1','grading-run-1',
        '{"status":"candidate","formalScoringEligible":false}',
        '["grading-source-moe-2026-marking","grading-source-beijing-2026-marking"]'
      );
    `);
    const output = database
      .prepare(`
        SELECT decision_status AS decisionStatus,
               human_review_required AS humanReviewRequired,
               formal_scoring_eligible AS formalScoringEligible
        FROM grading_comparison_agent_outputs
      `)
      .get();
    assert.deepEqual({ ...output }, {
      decisionStatus: "candidate",
      humanReviewRequired: 1,
      formalScoringEligible: 0,
    });
    assert.throws(
      () => database.exec("UPDATE grading_comparison_agent_outputs SET output_json='{}'"),
      /append-only/,
    );
  } finally {
    database.close();
  }
});

test("0059 and 0060 bind approvals to immutable content digests and latest review events", async () => {
  const [gradingMigration, integrityMigration, digestMigration] = await Promise.all([
    readFile(
      new URL("drizzle/0052_nationwide_grading_standards.sql", projectRoot),
      "utf8",
    ),
    readFile(
      new URL("drizzle/0059_grading_approval_integrity.sql", projectRoot),
      "utf8",
    ),
    readFile(
      new URL("drizzle/0060_grading_content_digest_binding.sql", projectRoot),
      "utf8",
    ),
  ]);
  const database = gradingDatabase(gradingMigration);
  try {
    database.exec(integrityMigration);
    database.exec(digestMigration);
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_sources SET review_status='approved'
        WHERE id='grading-source-moe-2026-design';
      `),
      /latest matching digest event/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_sources
        SET content_digest='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
        WHERE id='grading-source-moe-2026-design';
      `),
      /lowercase sha256/,
    );
    database.exec(`
      UPDATE grading_standard_sources
      SET content_digest='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      WHERE id IN (
        SELECT source_id FROM grading_standard_profile_sources
        WHERE profile_id='grading-profile-cn-2026-public-process-v1'
      );
      UPDATE grading_standard_profile_sources
      SET content_digest='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
      WHERE profile_id='grading-profile-cn-2026-public-process-v1';
      UPDATE grading_standard_profiles
      SET content_digest='cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc'
      WHERE id='grading-profile-cn-2026-public-process-v1';
      INSERT INTO grading_standard_review_events (
        id,entity_type,entity_key,entity_version,decision,content_digest,
        reviewer_ref,reason
      )
      SELECT 'review-source-wrong-digest','source',id,
             coalesce(CAST(exam_year AS text),'undated') || ':' || CAST(observed_at AS text),
             'approved','dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
             'reviewer:test','故意使用不匹配摘要验证门禁'
      FROM grading_standard_sources
      WHERE id='grading-source-moe-2026-design';
    `);
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_sources SET review_status='approved'
        WHERE id='grading-source-moe-2026-design';
      `),
      /latest matching digest event/,
    );
    database.exec(`
      INSERT INTO grading_standard_review_events (
        id,entity_type,entity_key,entity_version,decision,content_digest,
        reviewer_ref,reason
      )
      SELECT 'review-source-' || id,'source',id,
             coalesce(CAST(exam_year AS text),'undated') || ':' || CAST(observed_at AS text),
             'approved','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
             'reviewer:test','公开流程元数据人工复核通过'
      FROM grading_standard_sources
      WHERE id IN (
        SELECT source_id FROM grading_standard_profile_sources
        WHERE profile_id='grading-profile-cn-2026-public-process-v1'
      );
      UPDATE grading_standard_sources SET review_status='approved'
      WHERE id IN (
        SELECT source_id FROM grading_standard_profile_sources
        WHERE profile_id='grading-profile-cn-2026-public-process-v1'
      );
      INSERT INTO grading_standard_review_events (
        id,entity_type,entity_key,entity_version,decision,content_digest,
        reviewer_ref,reason
      )
      SELECT 'review-link-' || source_id,'profile_source',
             profile_id || '|' || source_id || '|' || evidence_role,
             'locator-v1','approved',
             'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
             'reviewer:test','来源与档案关联人工复核通过'
      FROM grading_standard_profile_sources
      WHERE profile_id='grading-profile-cn-2026-public-process-v1';
      UPDATE grading_standard_profile_sources SET review_status='approved'
      WHERE profile_id='grading-profile-cn-2026-public-process-v1';
      INSERT INTO grading_standard_review_events VALUES
        ('review-profile-approved','profile','grading-profile-cn-2026-public-process-v1',
         'public-process-v1','approved',
         'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
         'reviewer:test','档案内容人工复核通过',unixepoch()),
        ('review-profile-product','profile','grading-profile-cn-2026-public-process-v1',
         'public-process-v1','product_eligible',
         'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
         'reviewer:test','仅批准教学流程背景用途',unixepoch());
      UPDATE grading_standard_profiles
      SET review_status='approved',product_eligible=1
      WHERE id='grading-profile-cn-2026-public-process-v1';
    `);
    assert.equal(
      database.prepare(`
        SELECT product_eligible AS eligible FROM grading_standard_profiles
        WHERE id='grading-profile-cn-2026-public-process-v1'
      `).get().eligible,
      1,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_profiles
        SET content_digest='dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd'
        WHERE id='grading-profile-cn-2026-public-process-v1';
      `),
      /may be bound once/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_profiles SET profile_json='{}'
        WHERE id='grading-profile-cn-2026-public-process-v1';
      `),
      /content is immutable/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_sources SET source_url='https://example.invalid'
        WHERE id='grading-source-moe-2026-design';
      `),
      /content is immutable/,
    );
    assert.throws(
      () => database.exec("DELETE FROM grading_standard_review_events"),
      /append-only/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_review_events SET reason='不可改写'
        WHERE id='review-profile-approved';
      `),
      /append-only/,
    );
    database.exec(`
      INSERT INTO grading_standard_review_events (
        id,entity_type,entity_key,entity_version,decision,content_digest,
        reviewer_ref,reason,created_at
      ) VALUES (
        'review-source-returned','source','grading-source-moe-2026-design',
        (SELECT coalesce(CAST(exam_year AS text),'undated') || ':' || CAST(observed_at AS text)
         FROM grading_standard_sources WHERE id='grading-source-moe-2026-design'),
        'returned_to_review',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        'reviewer:test','复核发现需退回',unixepoch()
      );
      UPDATE grading_standard_sources SET review_status='pending_review'
      WHERE id='grading-source-moe-2026-design';
    `);
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_sources SET review_status='approved'
        WHERE id='grading-source-moe-2026-design';
      `),
      /latest matching digest event/,
    );
  } finally {
    database.close();
  }
});

test("pure comparison agent compares public evidence only and never emits formal scoring", () => {
  const pending = profile({ scopeType: "national", approved: false });
  assert.equal(profileMayEnterProduct(pending), false);
  const blocked = comparePublicGradingProfiles({
    national: pending,
    regional: profile({ scopeType: "regional", approved: true }),
  });
  assert.equal(blocked.status, "insufficient_approved_evidence");
  assert.equal(blocked.decisionStatus, "candidate");
  assert.equal(blocked.humanReviewRequired, true);
  assert.equal(blocked.formalScoringEligible, false);

  const national = profile({
    scopeType: "national",
    approved: true,
    features: ["public_marking_process_report_available", "public_test_analysis_available"],
  });
  const regional = profile({
    scopeType: "regional",
    approved: true,
    features: ["public_marking_process_report_available", "public_admission_rules_available"],
  });
  const compared = comparePublicGradingProfiles({ national, regional });
  assert.equal(compared.status, "candidate");
  assert.deepEqual(compared.sharedPublicEvidence, [
    "public_marking_process_report_available",
  ]);
  assert.deepEqual(compared.nationalOnlyPublicEvidence, [
    "public_test_analysis_available",
  ]);
  assert.deepEqual(compared.regionalOnlyPublicEvidence, [
    "public_admission_rules_available",
  ]);
  assert.equal(compared.humanReviewRequired, true);
  assert.equal(compared.formalScoringEligible, false);
  assert.ok(compared.unavailableEvidence.includes("complete_item_level_scoring_rubric"));
  assert.deepEqual(parsePublicGradingProfile(national.profileJson).claimScope, "public_process_only");
});

test("shared grading context gate admits approved product profiles only", async () => {
  const [route, gate, schema, product, paperAnalysis, paperAi, tutor] = await Promise.all([
    readFile(new URL("app/api/grading-context/route.ts", projectRoot), "utf8"),
    readFile(new URL("lib/grading-context.ts", projectRoot), "utf8"),
    readFile(new URL("db/schema.ts", projectRoot), "utf8"),
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("app/api/papers/[id]/analysis/route.ts", projectRoot), "utf8"),
    readFile(new URL("lib/papers/ai.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/ai/tutor/route.ts", projectRoot), "utf8"),
  ]);
  assert.match(route, /export async function GET/);
  assert.match(route, /searchParams\.get\("region"\) \?\? "全国通用"/);
  assert.match(route, /loadProductGradingContext/);
  assert.match(gate, /status: "national_only_fallback"/);
  assert.match(gate, /eq\(gradingStandardProfiles\.reviewStatus, "approved"\)/);
  assert.match(gate, /eq\(gradingStandardProfiles\.productEligible, true\)/);
  assert.match(gate, /eq\(gradingStandardProfiles\.gradeStage, input\.gradeStage\)/);
  assert.match(gate, /verificationStatus === "verified_official_source"/);
  assert.match(gate, /eq\(gradingStandardProfiles\.paperRegime, verifiedPaperRegime\)/);
  assert.match(gate, /grading-context-content-v2/);
  assert.match(gate, /formalScoring: false/);
  assert.match(gate, /comparePublicGradingProfiles/);
  assert.match(gate, /profileMayEnterProduct/);
  assert.match(gate, /GRADING_CONTEXT_PRODUCT_USE = "teaching_context_only"/);
  assert.doesNotMatch(`${route}\n${gate}`, /\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(`${route}\n${gate}\n${paperAnalysis}\n${tutor}`, /gradingStandardResearchCandidates/);
  assert.match(product, /\/api\/grading-context\?/);
  assert.match(product, /function gradingContextNoticeHtml/);
  assert.match(product, /不修改教师给分，不生成正式地方评分/);
  assert.match(paperAnalysis, /loadProductGradingContext/);
  assert.match(paperAnalysis, /approvedGradingContext/);
  assert.match(paperAi, /regionalStyleAvailable 不是 true 时/);
  assert.match(paperAi, /不得据此修改教师已给分/);
  assert.match(tutor, /approved\.gradingContext = gradingContextForAi/);
  assert.match(tutor, /type: "grading_context"/);
  assert.match(schema, /export const gradingStandardSources/);
  assert.match(schema, /export const gradingStandardProfiles/);
  assert.match(schema, /export const gradingStandardReviewEvents/);
  assert.match(schema, /export const gradingComparisonAgentRuns/);
  assert.match(schema, /export const gradingComparisonAgentOutputs/);
  assert.match(schema, /export const gradingStandardGapLedger/);
});

test("0056 stores all 31-region research slots outside the approved product gate", async () => {
  const [inventory, assignmentAudit, migration, schema, generator] = await Promise.all([
    readFile(
      new URL(
        "../../data/foundation/sources/gaokao-2026-grading-research-inventory.json",
        projectRoot,
      ),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL(
        "../../data/foundation/sources/gaokao-2026-math-paper-official-primary-audit.json",
        projectRoot,
      ),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL("drizzle/0056_nationwide_grading_research_inventory.sql", projectRoot),
      "utf8",
    ),
    readFile(new URL("db/schema.ts", projectRoot), "utf8"),
    readFile(
      new URL(
        "../../scripts/build-nationwide-grading-research-inventory.mjs",
        projectRoot,
      ),
      "utf8",
    ),
  ]);
  assert.equal(inventory.summary.coveredProvinceLevelRegions, 31);
  assert.equal(inventory.summary.recordCount, 96);
  assert.deepEqual(inventory.summary.recordsByArtifact, {
    math_paper_assignment: 31,
    marking_process: 31,
    scoring_reference: 31,
    answering_guidance: 3,
  });
  assert.deepEqual(inventory.summary.exact2026MathAssignmentRegions, [
    "CN-11",
    "CN-12",
    "CN-33",
  ]);
  assert.equal(inventory.summary.exact2026MathAssignmentRegionCount, 3);
  assert.deepEqual(inventory.summary.newExact2026MathAssignmentRegionsThisPass, []);
  assert.equal(inventory.summary.unresolvedExact2026MathAssignmentRegions.length, 28);
  assert.deepEqual(assignmentAudit.summary.exactRegionCodes, [
    "CN-11",
    "CN-12",
    "CN-33",
  ]);
  assert.equal(assignmentAudit.summary.unresolvedRegionCount, 28);
  assert.equal(assignmentAudit.perRegion.length, 31);
  assert.equal(new Set(assignmentAudit.perRegion.map((row) => row.regionCode)).size, 31);
  assert.ok(
    assignmentAudit.perRegion.every(
      (row) => row.reviewStatus === "pending_review" && row.productEligible === false,
    ),
  );
  assert.ok(
    [
      ...assignmentAudit.nationalOfficialSources,
      ...assignmentAudit.officialCrossSubjectClues,
    ].every(
      (source) =>
        source.mathAssignmentExactForRegion === false &&
        source.status.endsWith("pending_review"),
    ),
  );
  assert.deepEqual(
    inventory.summary.publiclyUsableItemLevelScoringRubricRegions,
    [],
  );
  assert.ok(
    inventory.records.every(
      (row) =>
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false,
    ),
  );

  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    database.exec(`
      CREATE TABLE exam_data_partitions (id TEXT PRIMARY KEY NOT NULL);
      ${[...new Set(inventory.records.map((row) => row.partitionId))]
        .map((id) => `INSERT INTO exam_data_partitions (id) VALUES ('${id}');`)
        .join("\n")}
    `);
    database.exec(migration);
    assert.equal(
      database.prepare(
        "SELECT count(*) AS total FROM grading_standard_research_candidates",
      ).get().total,
      96,
    );
    assert.deepEqual(
      {
        ...database.prepare(`
          SELECT sum(product_eligible) AS productEligible,
                 sum(formal_scoring_authority) AS formalScoring,
                 sum(review_status='pending_review') AS pendingReview
          FROM grading_standard_research_candidates
        `).get(),
      },
      { productEligible: 0, formalScoring: 0, pendingReview: 96 },
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_research_candidates
        SET product_eligible=1
        WHERE id=(SELECT id FROM grading_standard_research_candidates LIMIT 1);
      `),
      /CHECK constraint failed/,
    );
    assert.throws(
      () => database.exec(`
        UPDATE grading_standard_research_candidates
        SET formal_scoring_authority=1
        WHERE id=(SELECT id FROM grading_standard_research_candidates LIMIT 1);
      `),
      /CHECK constraint failed/,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
  assert.match(schema, /export const gradingStandardResearchCandidates/);
  assert.match(generator, /expected 31 province-level regions/);
  assert.doesNotMatch(migration, /INSERT INTO `grading_standard_sources`/);
});

test("real database grading gate falls back until grade, official paper regime, and approvals all match", async () => {
  const database = await fullyMigratedGradingDatabase();
  const input = {
    regionCode: "CN-11",
    examYear: 2026,
    gradeStage: "g3",
    subject: "math",
  };
  try {
    assert.equal(
      database.prepare(
        "SELECT count(*) AS total FROM grading_standard_research_candidates",
      ).get().total,
      96,
    );
    let context = databaseProductGradingContext(database, input);
    assert.deepEqual(context.approvedProfiles, { national: false, regional: false });
    assert.equal(context.status, "insufficient_approved_profiles");
    assert.equal(context.formalScoring, false);
    assert.doesNotMatch(JSON.stringify(context), /grading-research-/);

    approveDatabaseProfile(
      database,
      "grading-profile-cn-2026-public-process-v1",
    );
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.deepEqual(context.approvedProfiles, { national: true, regional: false });
    assert.equal(context.paperRegime, null);

    insertRegionalProfile(database, {
      id: "grading-profile-beijing-wrong-year",
      examYear: 2025,
      gradeStage: "g3",
      paperRegime: "family-beijing-independent",
      profileVersion: "test-wrong-year-v1",
    });
    insertRegionalProfile(database, {
      id: "grading-profile-beijing-wrong-grade",
      examYear: 2026,
      gradeStage: "g1",
      paperRegime: "family-beijing-independent",
      profileVersion: "test-wrong-grade-v1",
    });
    insertRegionalProfile(database, {
      id: "grading-profile-beijing-wrong-regime",
      examYear: 2026,
      gradeStage: "g3",
      paperRegime: "family-new-curriculum-i",
      profileVersion: "test-wrong-regime-v1",
    });
    for (const profileId of [
      "grading-profile-beijing-wrong-year",
      "grading-profile-beijing-wrong-grade",
      "grading-profile-beijing-wrong-regime",
    ]) {
      approveDatabaseProfile(database, profileId);
    }
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.equal(context.regionalStyleAvailable, false);

    database.exec(`
      INSERT INTO exam_paper_assignments (
        family_id,partition_id,exam_year,subject,verification_status
      ) VALUES (
        'family-beijing-independent','partition-beijing',2026,'math','discovered'
      );
    `);
    database.exec(`
      UPDATE exam_paper_assignments
      SET verification_status='verified_official_source'
      WHERE family_id='family-beijing-independent'
        AND partition_id='partition-beijing'
        AND exam_year=2026
        AND subject='math';
    `);
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.equal(context.paperRegime, "family-beijing-independent");
    database.exec(`
      UPDATE exam_paper_assignments
      SET verification_status='discovered'
      WHERE family_id='family-beijing-independent'
        AND partition_id='partition-beijing'
        AND exam_year=2026
        AND subject='math';
    `);
    insertRegionalProfile(database, {
      id: "grading-profile-beijing-exact",
      examYear: 2026,
      gradeStage: "g3",
      paperRegime: "family-beijing-independent",
      profileVersion: "test-exact-v1",
    });
    approveDatabaseProfile(database, "grading-profile-beijing-exact");
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.equal(context.paperRegime, null);

    database.exec(`
      UPDATE exam_paper_assignments
      SET verification_status='verified_official_source'
      WHERE family_id='family-beijing-independent'
        AND partition_id='partition-beijing'
        AND exam_year=2026
        AND subject='math';
    `);
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "candidate");
    assert.equal(context.regionalStyleAvailable, true);
    assert.equal(context.paperRegime, "family-beijing-independent");
    assert.deepEqual(context.approvedProfiles, { national: true, regional: true });
    assert.equal(context.profiles.regional, "grading-profile-beijing-exact");
    assert.equal(context.formalScoring, false);

    const regionalSourceId = "grading-source-beijing-2026-marking";
    transitionSourceReview(database, regionalSourceId, "pending_review");
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.deepEqual(context.approvedProfiles, { national: true, regional: false });
    transitionSourceReview(database, regionalSourceId, "approved");
    assert.equal(databaseProductGradingContext(database, input).status, "candidate");

    transitionProfileSourceReview(
      database,
      "grading-profile-beijing-exact",
      regionalSourceId,
      "regional_public_context",
      "pending_review",
    );
    context = databaseProductGradingContext(database, input);
    assert.equal(context.status, "national_only_fallback");
    assert.deepEqual(context.approvedProfiles, { national: true, regional: false });
    transitionProfileSourceReview(
      database,
      "grading-profile-beijing-exact",
      regionalSourceId,
      "regional_public_context",
      "approved",
    );
    assert.equal(databaseProductGradingContext(database, input).status, "candidate");
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

async function fullyMigratedGradingDatabase() {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys=ON");
  const migrations = (await readdir(new URL("drizzle/", projectRoot)))
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  for (const migration of migrations) {
    database.exec(
      await readFile(new URL(`drizzle/${migration}`, projectRoot), "utf8"),
    );
  }
  return database;
}

function databaseProductGradingContext(database, input) {
  const partition = database.prepare(`
    SELECT id FROM exam_data_partitions
    WHERE region_code=? AND status='active'
    LIMIT 1
  `).get(input.regionCode);
  const assignments = partition
    ? database.prepare(`
        SELECT family_id AS familyId,subject AS subjectScope,
               verification_status AS verificationStatus
        FROM exam_paper_assignments
        WHERE partition_id=? AND exam_year=?
      `).all(partition.id, input.examYear)
    : [];
  const officialAssignments = assignments.filter(
    (assignment) =>
      assignment.verificationStatus === "verified_official_source" &&
      assignmentCoversSubject(assignment.subjectScope, input.subject),
  );
  const paperRegime = officialAssignments.length === 1
    ? officialAssignments[0].familyId
    : null;
  const national = selectDatabaseProductProfile(database, {
    ...input,
    scopeType: "national",
    regionCode: "CN",
    paperRegime: null,
  });
  if (!national || !profileMayEnterProduct(national.agentProfile)) {
    return {
      status: "insufficient_approved_profiles",
      approvedProfiles: { national: false, regional: false },
      regionalStyleAvailable: false,
      paperRegime,
      formalScoring: false,
    };
  }
  const regional = partition && paperRegime
    ? selectDatabaseProductProfile(database, {
        ...input,
        scopeType: "regional",
        regionCode: input.regionCode,
        partitionId: partition.id,
        paperRegime,
      })
    : null;
  if (!regional || !profileMayEnterProduct(regional.agentProfile)) {
    return {
      status: "national_only_fallback",
      approvedProfiles: { national: true, regional: false },
      regionalStyleAvailable: false,
      profiles: { national: national.id },
      paperRegime,
      formalScoring: false,
    };
  }
  const comparison = comparePublicGradingProfiles({
    national: national.agentProfile,
    regional: regional.agentProfile,
  });
  return {
    status: comparison.status,
    approvedProfiles: { national: true, regional: true },
    regionalStyleAvailable: comparison.status === "candidate",
    profiles: { national: national.id, regional: regional.id },
    paperRegime,
    formalScoring: false,
  };
}

function selectDatabaseProductProfile(database, input) {
  const parameters = [
    input.examYear,
    input.gradeStage,
    input.subject,
    input.subject,
    input.gradeStage,
  ];
  const regionalScope = input.scopeType === "regional"
    ? "AND profile.partition_id=? AND profile.paper_regime=?"
    : "AND partition.region_code='CN'";
  if (input.scopeType === "regional") {
    parameters.splice(0, 0, input.partitionId, input.paperRegime);
  }
  const row = database.prepare(`
    SELECT profile.*,partition.region_code AS region_code
    FROM grading_standard_profiles profile
    JOIN exam_data_partitions partition ON partition.id=profile.partition_id
    WHERE profile.scope_type='${input.scopeType}'
      ${regionalScope}
      AND profile.exam_year=?
      AND profile.grade_stage IN (?,'all')
      AND profile.track='gaokao'
      AND profile.review_status='approved'
      AND profile.product_eligible=1
      AND profile.subject IN (?,'all')
    ORDER BY CASE WHEN profile.subject=? THEN 0 ELSE 1 END,
             CASE WHEN profile.grade_stage=? THEN 0 ELSE 1 END
    LIMIT 1
  `).get(...parameters);
  if (!row) return null;
  const sources = database.prepare(`
    SELECT source.id,source.evidence_scope AS evidenceScope,
           source.review_status AS sourceReviewStatus,
           link.review_status AS linkReviewStatus
    FROM grading_standard_profile_sources link
    JOIN grading_standard_sources source ON source.id=link.source_id
    WHERE link.profile_id=?
  `).all(row.id);
  return {
    id: row.id,
    agentProfile: {
      id: row.id,
      scopeType: row.scope_type,
      regionCode: row.region_code,
      examYear: row.exam_year,
      subject: row.subject,
      paperRegime: row.paper_regime,
      reviewStatus: row.review_status,
      productEligible: Boolean(row.product_eligible),
      formalScoringEligible: Boolean(row.formal_scoring_eligible),
      profileJson: row.profile_json,
      sources: sources.map((source) => ({
        id: source.id,
        evidenceScope: source.evidenceScope,
        reviewStatus:
          source.sourceReviewStatus === "approved" &&
          source.linkReviewStatus === "approved"
            ? "approved"
            : "pending_review",
      })),
    },
  };
}

function insertRegionalProfile(database, input) {
  database.prepare(`
    INSERT INTO grading_standard_profiles (
      id,partition_id,scope_type,exam_year,grade_stage,track,subject,
      paper_regime,title,profile_version,profile_json,disclaimer
    ) VALUES (?, 'partition-beijing','regional',?,?,'gaokao','math',?,?,?,?,'测试档案仅验证门禁')
  `).run(
    input.id,
    input.examYear,
    input.gradeStage,
    input.paperRegime,
    input.id,
    input.profileVersion,
    JSON.stringify({
      publicProcessFeatures: ["public_marking_process_report_available"],
      unavailableEvidence: ["complete_item_level_scoring_rubric"],
      claimScope: "public_process_only",
    }),
  );
  database.prepare(`
    INSERT INTO grading_standard_profile_sources (
      profile_id,source_id,evidence_role,evidence_locator_json
    ) VALUES (?, 'grading-source-beijing-2026-marking','regional_public_context','{}')
  `).run(input.id);
}

let reviewEventSequence = 0;

function approveDatabaseProfile(database, profileId) {
  const links = database.prepare(`
    SELECT source_id AS sourceId,evidence_role AS evidenceRole
    FROM grading_standard_profile_sources WHERE profile_id=?
  `).all(profileId);
  for (const link of links) {
    const source = database.prepare(`
      SELECT review_status AS reviewStatus FROM grading_standard_sources WHERE id=?
    `).get(link.sourceId);
    if (source.reviewStatus !== "approved") {
      transitionSourceReview(database, link.sourceId, "approved");
    }
    transitionProfileSourceReview(
      database,
      profileId,
      link.sourceId,
      link.evidenceRole,
      "approved",
    );
  }
  const profile = database.prepare(`
    SELECT profile_version AS profileVersion,content_digest AS contentDigest,
           review_status AS reviewStatus,product_eligible AS productEligible
    FROM grading_standard_profiles WHERE id=?
  `).get(profileId);
  const digest = bindDigest(
    database,
    "grading_standard_profiles",
    "id",
    profileId,
    profile.contentDigest,
    `profile:${profileId}:${profile.profileVersion}`,
  );
  if (profile.reviewStatus !== "approved") {
    insertReviewEvent(database, {
      entityType: "profile",
      entityKey: profileId,
      entityVersion: profile.profileVersion,
      decision: "approved",
      digest,
    });
  }
  if (!profile.productEligible) {
    insertReviewEvent(database, {
      entityType: "profile",
      entityKey: profileId,
      entityVersion: profile.profileVersion,
      decision: "product_eligible",
      digest,
    });
  }
  database.prepare(`
    UPDATE grading_standard_profiles
    SET review_status='approved',product_eligible=1
    WHERE id=?
  `).run(profileId);
}

function transitionSourceReview(database, sourceId, nextStatus) {
  const source = database.prepare(`
    SELECT exam_year AS examYear,observed_at AS observedAt,
           content_digest AS contentDigest,review_status AS reviewStatus
    FROM grading_standard_sources WHERE id=?
  `).get(sourceId);
  if (source.reviewStatus === nextStatus) return;
  const digest = bindDigest(
    database,
    "grading_standard_sources",
    "id",
    sourceId,
    source.contentDigest,
    `source:${sourceId}:${source.examYear ?? "undated"}:${source.observedAt}`,
  );
  insertReviewEvent(database, {
    entityType: "source",
    entityKey: sourceId,
    entityVersion: `${source.examYear ?? "undated"}:${source.observedAt}`,
    decision: nextStatus === "approved" ? "approved" : "returned_to_review",
    digest,
  });
  database.prepare(
    "UPDATE grading_standard_sources SET review_status=? WHERE id=?",
  ).run(nextStatus, sourceId);
}

function transitionProfileSourceReview(
  database,
  profileId,
  sourceId,
  evidenceRole,
  nextStatus,
) {
  const link = database.prepare(`
    SELECT content_digest AS contentDigest,review_status AS reviewStatus
    FROM grading_standard_profile_sources
    WHERE profile_id=? AND source_id=? AND evidence_role=?
  `).get(profileId, sourceId, evidenceRole);
  if (link.reviewStatus === nextStatus) return;
  const key = `${profileId}|${sourceId}|${evidenceRole}`;
  const digest = bindProfileSourceDigest(
    database,
    profileId,
    sourceId,
    evidenceRole,
    link.contentDigest,
    key,
  );
  insertReviewEvent(database, {
    entityType: "profile_source",
    entityKey: key,
    entityVersion: "locator-v1",
    decision: nextStatus === "approved" ? "approved" : "returned_to_review",
    digest,
  });
  database.prepare(`
    UPDATE grading_standard_profile_sources SET review_status=?
    WHERE profile_id=? AND source_id=? AND evidence_role=?
  `).run(nextStatus, profileId, sourceId, evidenceRole);
}

function bindDigest(database, table, keyColumn, key, currentDigest, seed) {
  if (!/^0{64}$/u.test(currentDigest)) return currentDigest;
  const digest = sha256(seed);
  database.prepare(
    `UPDATE ${table} SET content_digest=? WHERE ${keyColumn}=?`,
  ).run(digest, key);
  return digest;
}

function bindProfileSourceDigest(
  database,
  profileId,
  sourceId,
  evidenceRole,
  currentDigest,
  seed,
) {
  if (!/^0{64}$/u.test(currentDigest)) return currentDigest;
  const digest = sha256(seed);
  database.prepare(`
    UPDATE grading_standard_profile_sources SET content_digest=?
    WHERE profile_id=? AND source_id=? AND evidence_role=?
  `).run(digest, profileId, sourceId, evidenceRole);
  return digest;
}

function insertReviewEvent(database, input) {
  reviewEventSequence += 1;
  database.prepare(`
    INSERT INTO grading_standard_review_events (
      id,entity_type,entity_key,entity_version,decision,content_digest,
      reviewer_ref,reason,created_at
    ) VALUES (?,?,?,?,?,?,?, ?,?)
  `).run(
    `grading-contract-review-${reviewEventSequence}`,
    input.entityType,
    input.entityKey,
    input.entityVersion,
    input.decision,
    input.digest,
    "reviewer:grading-contract",
    "可执行数据库门禁回归",
    1_800_000_000 + reviewEventSequence,
  );
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function gradingDatabase(migration) {
  const database = new DatabaseSync(":memory:");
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
      ('partition-jiangsu','CN-32','江苏省基础资料库'),
      ('partition-shandong','CN-37','山东省基础资料库'),
      ('partition-hubei','CN-42','湖北省基础资料库'),
      ('partition-sichuan','CN-51','四川省基础资料库');
  `);
  database.exec(migration);
  return database;
}

function approveProfile(database, profileId) {
  database
    .prepare(`
      UPDATE grading_standard_sources
      SET review_status='approved'
      WHERE id IN (
        SELECT source_id FROM grading_standard_profile_sources WHERE profile_id=?
      )
    `)
    .run(profileId);
  database
    .prepare(`
      UPDATE grading_standard_profile_sources
      SET review_status='approved'
      WHERE profile_id=?
    `)
    .run(profileId);
  database
    .prepare(`
      UPDATE grading_standard_profiles
      SET review_status='approved', product_eligible=1
      WHERE id=?
    `)
    .run(profileId);
}

function profile({
  scopeType,
  approved,
  features = ["public_marking_process_report_available"],
}) {
  return {
    id: `${scopeType}-profile`,
    scopeType,
    regionCode: scopeType === "national" ? "CN" : "CN-11",
    examYear: 2026,
    subject: "all",
    paperRegime: "public_process",
    reviewStatus: approved ? "approved" : "pending_review",
    productEligible: approved,
    formalScoringEligible: false,
    profileJson: JSON.stringify({
      publicProcessFeatures: features,
      unavailableEvidence: [
        "complete_item_level_scoring_rubric",
        "confidential_detailed_marking_rules",
      ],
      claimScope: "public_process_only",
    }),
    sources: [
      {
        id: `${scopeType}-source`,
        reviewStatus: approved ? "approved" : "pending_review",
        evidenceScope: "public_marking_process",
      },
    ],
  };
}
