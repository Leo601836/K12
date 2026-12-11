import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("foundation corpus is partitioned, fifteen-year, and append-only", async () => {
  const [schema, migration, institutions, coverage, historyWindows, appendOnlyMigration, importer] = await Promise.all([
    readFile(new URL("db/schema.ts", root), "utf8"),
    readFile(new URL("drizzle/0017_nifty_bucky.sql", root), "utf8"),
    readFile(new URL("drizzle/0019_fresh_speedball.sql", root), "utf8"),
    readFile(new URL("drizzle/0022_fresh_nightmare.sql", root), "utf8"),
    readFile(new URL("drizzle/0032_wide_archive.sql", root), "utf8"),
    readFile(new URL("drizzle/0033_append_only_archive.sql", root), "utf8"),
    readFile(new URL("../../scripts/foundation-import.mjs", root), "utf8"),
  ]);
  assert.match(schema, /examDataPartitions/);
  assert.match(schema, /examSourceDocuments/);
  assert.match(schema, /examSourceAssets/);
  assert.match(schema, /examDocumentRegions/);
  assert.match(schema, /examDocumentCycles/);
  assert.match(schema, /examDocumentRelations/);
  assert.match(schema, /examExpectedArtifacts/);
  assert.match(schema, /examAcquisitionRecords/);
  assert.match(schema, /examAcquisitionRecordVersions/);
  assert.match(schema, /examIngestionJobRuns/);
  assert.match(schema, /examAcquisitionRecordAssets/);
  assert.match(schema, /examPaperAssignments/);
  assert.match(schema, /examInstitutionProvinceStandards/);
  assert.match(schema, /provenanceLevel/);
  assert.match(schema, /rightsStatus/);
  assert.match(schema, /sha256/);
  assert.match(schema, /objectKey/);
  assert.equal((migration.match(/'province','CN-/g) ?? []).length, 31);
  assert.match(migration, /'national','CN','全国基础资料库'/);
  assert.match(migration, /2017, 2026/);
  assert.match(migration, /2022, 2026/);
  assert.match(historyWindows, /VALUES\(2012\)/);
  assert.match(historyWindows, /VALUES\(2020\)/);
  assert.match(historyWindows, /marking_process/);
  assert.match(historyWindows, /province_admission_standard/);
  assert.match(appendOnlyMigration, /SET `year_from`=2012/);
  assert.match(appendOnlyMigration, /WHERE `track` IN \('gaokao','qiangji','competition'\)/);
  assert.match(appendOnlyMigration, /program_not_established_before_2020/);
  assert.match(appendOnlyMigration, /institution_not_in_pilot_cohort/);
  assert.match(appendOnlyMigration, /exam_acquisition_record_versions_no_delete/);
  assert.match(appendOnlyMigration, /exam_acquisition_record_versions_no_update/);
  assert.match(importer, /INSERT OR IGNORE INTO exam_acquisition_record_versions/);
  assert.match(importer, /new_record_versions/);
  assert.match(importer, /Asia\/Shanghai/);
  assert.doesNotMatch(importer, /DELETE FROM exam_/i);
  assert.equal((institutions.match(/^\('institution-/gm) ?? []).length, 39);
  assert.match(coverage, /annual_syllabus_cancelled/);
  assert.match(coverage, /not_found_on_official_site_initial_review/);
});

test("foundation source API exposes only explicit public metadata", async () => {
  const route = await readFile(new URL("app/api/foundation/sources/route.ts", root), "utf8");
  assert.match(route, /partitionPolicy/);
  assert.match(route, /scopeWindows/);
  assert.match(route, /archiveStartYear = 2012/);
  assert.match(route, /archiveCurrentYear = new Date\(\)\.getFullYear\(\)/);
  assert.match(route, /gaokao: \[archiveStartYear, archiveCurrentYear\]/);
  assert.match(route, /qiangji: \[archiveStartYear, archiveCurrentYear\]/);
  assert.match(route, /competition: \[archiveStartYear, archiveCurrentYear\]/);
  assert.match(route, /provenanceLevel/);
  assert.match(route, /rightsStatus/);
  assert.match(route, /availabilityStatus/);
  assert.match(route, /entityFiles/);
  assert.match(route, /acquisitionEvidence/);
  assert.match(route, /paperAssignments/);
  assert.match(route, /qiangjiProvinceStandards/);
  assert.match(route, /qiangjiProvinceValues/);
  assert.match(route, /applicableYears/);
  assert.match(route, /exam_document_cycles/);
  assert.match(route, /searchParams\.has\("year"\)/);
  assert.doesNotMatch(route, /objectKey:\s*document\.objectKey/);
  assert.doesNotMatch(route, /sha256:\s*document\.sha256/);
  assert.doesNotMatch(route, /sourceAssetPath:/);
  assert.doesNotMatch(route, /sourceSha256:/);
});

test("foundation acquisition distinguishes links from verified entity files", async () => {
  const [schema, audit, collector, competitionExpectations] = await Promise.all([
    readFile(new URL("../../data/foundation/manifest.schema.json", root), "utf8"),
    readFile(new URL("../../scripts/foundation-audit.mjs", root), "utf8"),
    readFile(new URL("../../scripts/foundation-collect.mjs", root), "utf8"),
    readFile(new URL("../../data/foundation/expectations/competition.jsonl", root), "utf8"),
  ]);
  assert.match(schema, /"downloaded"/);
  assert.match(schema, /"verified_link"/);
  assert.match(schema, /"unavailable"/);
  assert.match(schema, /"download_failed"/);
  assert.match(audit, /SHA-256/);
  assert.match(audit, /gaokao-paper-assignments\.jsonl/);
  assert.match(audit, /auditCompetitionExpectations/);
  assert.match(schema, /"minimum": 2012/);
  assert.equal(competitionExpectations.split(/\r?\n/).filter(Boolean).length, 377);
  assert.match(audit, /文件为零字节/);
  assert.match(collector, /private-archive/);
  assert.match(collector, /下载地址未返回受支持实体文件/);
});
