import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(webRoot, "../..");

test("foundation importer is append-only, versioned, referentially valid, and idempotent", () => {
  const generated = spawnSync(process.execPath, [path.join(workspaceRoot, "scripts", "foundation-import.mjs")], {
    cwd: workspaceRoot,
    encoding: "utf8",
  });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);

  const database = new DatabaseSync(":memory:");
  for (const migration of fs.readdirSync(path.join(webRoot, "drizzle")).filter((file) => /^\d+.*\.sql$/.test(file)).sort()) {
    database.exec(fs.readFileSync(path.join(webRoot, "drizzle", migration), "utf8"));
  }
  const importSql = fs.readFileSync(path.join(workspaceRoot, "tmp", "foundation-import.sql"), "utf8");
  assert.doesNotMatch(importSql, /\bDELETE\s+FROM\s+exam_/i);

  const manifestRecordObjects = fs.readdirSync(path.join(workspaceRoot, "data", "foundation", "manifests"))
    .filter((file) => file.endsWith(".jsonl"))
    .flatMap((file) => fs.readFileSync(path.join(workspaceRoot, "data", "foundation", "manifests", file), "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => ({ ...JSON.parse(line), __manifest: file })));
  const manifestRecords = manifestRecordObjects.length;
  const downloadedManifestRecords = manifestRecordObjects.filter((record) => record.collection_status === "downloaded");
  const uniqueDownloadedAssets = new Set(downloadedManifestRecords.map((record) => `${record.official_url}|${record.sha256}`));
  const paperAssignmentObjects = readJsonl(path.join(workspaceRoot, "data", "foundation", "mappings", "gaokao-paper-assignments.jsonl"));
  const mappingRecords = paperAssignmentObjects.length;
  const qiangjiProvinceValues = readJsonl(path.join(workspaceRoot, "data", "foundation", "mappings", "qiangji-province-standards.jsonl"));
  const qiangjiOfficialPageFacts = readJsonl(path.join(workspaceRoot, "data", "foundation", "mappings", "qiangji-2020-2021-official-page-facts.jsonl"));
  const qiangjiPageRegionCodes = {
    BJ: "CN-11", TJ: "CN-12", HE: "CN-13", SX: "CN-14", LN: "CN-21", JL: "CN-22", HL: "CN-23",
    SH: "CN-31", JS: "CN-32", ZJ: "CN-33", AH: "CN-34", FJ: "CN-35", JX: "CN-36", SD: "CN-37",
    HA: "CN-41", HB: "CN-42", HN: "CN-43", GD: "CN-44", GX: "CN-45", CQ: "CN-50", SC: "CN-51",
    GZ: "CN-52", YN: "CN-53", SN: "CN-61", XJ: "CN-65",
  };
  const qiangjiProvinceValueGroups = new Set([
    ...qiangjiProvinceValues.map((value) => `${value.institution_code}|${value.year}|${value.region_code}`),
    ...qiangjiOfficialPageFacts.map((value) => `${value.institution_code}|${value.year}|${qiangjiPageRegionCodes[value.region_code]}`),
  ]);
  const qiangjiProvinceRegistryRecords = manifestRecordObjects.filter((record) =>
    record.track === "qiangji"
      && record.artifact_type === "province_admission_standard"
      && ["downloaded", "verified_link"].includes(record.collection_status)
  );
  const competitionExpectedSlots = readJsonl(path.join(workspaceRoot, "data", "foundation", "expectations", "competition.jsonl")).length;
  const qiangjiExpectedRows = qiangjiProvinceRegistryRecords.length * 31
    + qiangjiProvinceValues.length
    + qiangjiOfficialPageFacts.length;

  // Seed an older version of a real manifest record. Import must update the
  // current projection while retaining this immutable historical snapshot.
  const versionedRecord = manifestRecordObjects[0];
  const versionedPartition = database.prepare("SELECT id FROM exam_data_partitions WHERE region_code=?").get(versionedRecord.region_code).id;
  database.prepare(`
    INSERT INTO exam_ingestion_job_runs
      (id,job_name,trigger_type,window_year_from,window_year_to,manifest_digest,source_record_count,status,summary_json,started_at,completed_at)
    VALUES (?,?,?,?,?,?,?,?,?,unixepoch(),unixepoch())
  `).run("legacy-version-run", "legacy-fixture", "test", 2012, 2026, "legacy-digest", 1, "completed", "{}");
  database.prepare(`
    INSERT INTO exam_acquisition_records
      (id,manifest_name,source_record_hash,partition_id,exam_year,subject,stage,artifact_type,title,publisher,source_url,access_status,rights_status,provenance_level,collection_status,cross_check_json,metadata_json)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    versionedRecord.id,
    versionedRecord.__manifest,
    "legacy-source-record-hash",
    versionedPartition,
    versionedRecord.year,
    versionedRecord.subject ?? "all",
    versionedRecord.stage ?? "main",
    versionedRecord.artifact_type,
    "legacy title",
    "legacy publisher",
    versionedRecord.official_url,
    "not_found_on_official_site",
    "unknown",
    "official_primary",
    "unavailable",
    "[]",
    "{}",
  );
  database.prepare(`
    INSERT INTO exam_acquisition_record_versions
      (id,record_id,ingestion_run_id,manifest_name,source_record_hash,collection_status,snapshot_json,observed_at)
    VALUES (?,?,?,?,?,?,?,unixepoch())
  `).run(
    "legacy-version-fixture",
    versionedRecord.id,
    "legacy-version-run",
    versionedRecord.__manifest,
    "legacy-source-record-hash",
    "unavailable",
    JSON.stringify({ title: "legacy title" }),
  );

  database.exec(importSql);

  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_records").get().n, manifestRecords);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_versions").get().n, manifestRecords + 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_versions WHERE record_id=?").get(versionedRecord.id).n, 2);
  assert.notEqual(database.prepare("SELECT source_record_hash FROM exam_acquisition_records WHERE id=?").get(versionedRecord.id).source_record_hash, "legacy-source-record-hash");
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_versions WHERE id='legacy-version-fixture' AND json_extract(snapshot_json,'$.title')='legacy title'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_paper_assignments").get().n, mappingRecords);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_paper_assignments WHERE verification_status='historical_source_gap'").get().n, 155);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_paper_assignments WHERE verification_status='unknown_source_conflict'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_paper_assignments WHERE verification_status='verified_official_snapshot'").get().n, 0);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_source_assets WHERE validation_status='verified'").get().n, uniqueDownloadedAssets.size);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_assets").get().n, downloadedManifestRecords.length);
  assert.equal(
    database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_assets AS link JOIN exam_acquisition_records AS record ON record.id=link.record_id WHERE record.artifact_type='test_data'").get().n,
    database.prepare("SELECT count(*) AS n FROM exam_acquisition_records WHERE artifact_type='test_data' AND collection_status='downloaded'").get().n,
  );
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards").get().n, qiangjiExpectedRows);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards WHERE json_extract(value_json,'$.status')='official_value_extracted'").get().n, qiangjiProvinceValues.length + qiangjiOfficialPageFacts.length);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards WHERE review_status='official_page_verified'").get().n, qiangjiOfficialPageFacts.length);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards WHERE review_status='official_page_verified' AND source_document_id IS NULL").get().n, 0);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards WHERE review_status='registry_verified_values_unavailable'").get().n, qiangjiProvinceRegistryRecords.length * 31);
  assert.equal(qiangjiProvinceValueGroups.size > 0, true);

  assert.equal(competitionExpectedSlots, 377);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts").get().n, 7472);
  assert.deepEqual(
    Object.fromEntries(database.prepare(`
      SELECT p.track, count(*) AS n
      FROM exam_expected_artifacts e
      JOIN exam_programs p ON p.id=e.program_id
      GROUP BY p.track
    `).all().map((row) => [row.track, row.n])),
    { competition: 377, gaokao: 2415, qiangji: 4680 },
  );
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts WHERE program_id='program-qiangji' AND reason_code='program_not_established_before_2020'").get().n, 2496);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts WHERE program_id='program-qiangji' AND reason_code='institution_not_in_pilot_cohort'").get().n, 48);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_runs WHERE year_from<>2012 OR year_to<>2026").get().n, 0);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts AS e JOIN exam_programs AS p ON p.id=e.program_id WHERE p.track='competition'").get().n, competitionExpectedSlots);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts WHERE id='expected-program-cmo-2012-rules'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts WHERE id='expected-competition-cmo-2012-rules'").get().n, 0);
  assert.equal(database.prepare("SELECT stage FROM exam_expected_artifacts WHERE id='expected-program-noi-2026-paper'").get().stage, "winter_camp");
  assert.equal(database.prepare("SELECT stage FROM exam_expected_artifacts WHERE id='expected-competition-noi-2026-paper-noi'").get().stage, "NOI");
  assert.equal(database.prepare("SELECT stage FROM exam_expected_artifacts WHERE id='expected-competition-noi-2026-paper-noip'").get().stage, "NOIP");
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_expected_artifacts WHERE program_id='program-noi' AND exam_year=2026 AND artifact_type='paper'").get().n, 3);
  assert.equal(database.prepare("SELECT collection_status FROM exam_expected_artifacts WHERE program_id='program-noi' AND exam_year=2026 AND stage='winter_camp' AND artifact_type='paper'").get().collection_status, "downloaded");
  assert.equal(database.prepare("SELECT collection_status FROM exam_expected_artifacts WHERE program_id='program-noi' AND exam_year=2026 AND stage='NOI' AND artifact_type='paper'").get().collection_status, "unavailable");
  assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);

  const ingestionRun = database.prepare("SELECT * FROM exam_ingestion_job_runs WHERE job_name='foundation-import'").get();
  assert.equal(ingestionRun.status, "completed");
  assert.equal(ingestionRun.window_year_from, 2012);
  assert.equal(ingestionRun.window_year_to, 2026);
  assert.equal(JSON.parse(ingestionRun.summary_json).new_record_versions, manifestRecords);
  assert.equal(JSON.parse(ingestionRun.summary_json).unchanged_records, 0);

  const immutableVersionId = database.prepare("SELECT id FROM exam_acquisition_record_versions LIMIT 1").get().id;
  assert.throws(() => database.prepare("UPDATE exam_acquisition_record_versions SET collection_status='downloaded' WHERE id=?").run(immutableVersionId), /append-only/);
  assert.throws(() => database.prepare("DELETE FROM exam_acquisition_record_versions WHERE id=?").run(immutableVersionId), /append-only/);

  // Replaying the exact same generated import is idempotent. It also must not
  // downgrade stronger current evidence when a manifest observation is weaker.
  const downgradeCandidates = manifestRecordObjects.filter((record) => record.collection_status === "unavailable").slice(0, 3);
  assert.equal(downgradeCandidates.length, 3);
  const protectedStatuses = ["downloaded", "verified_link", "not_applicable"];
  for (let index = 0; index < downgradeCandidates.length; index += 1) {
    database.prepare("UPDATE exam_acquisition_records SET collection_status=?,source_record_hash=?,title=?,publisher=?,source_url=? WHERE id=?").run(
      protectedStatuses[index],
      `protected-hash-${index}`,
      `protected-title-${index}`,
      `protected-publisher-${index}`,
      `https://invalid.example/protected-${index}`,
      downgradeCandidates[index].id,
    );
  }
  const protectedExpected = database.prepare("SELECT id FROM exam_expected_artifacts WHERE collection_status='unavailable' LIMIT 1").get();
  assert.ok(protectedExpected);
  database.prepare("UPDATE exam_expected_artifacts SET collection_status='downloaded',notes='protected expected note' WHERE id=?").run(protectedExpected.id);

  const beforeReplay = database.prepare(`
    SELECT count(*) AS records,
           (SELECT count(*) FROM exam_acquisition_record_versions) AS versions,
           (SELECT count(*) FROM exam_ingestion_job_runs) AS ingestion_runs,
           (SELECT count(*) FROM exam_paper_assignments) AS assignments,
           (SELECT count(*) FROM exam_source_assets) AS assets,
           (SELECT count(*) FROM exam_acquisition_record_assets) AS asset_links
    FROM exam_acquisition_records
  `).get();
  database.exec(importSql);
  const afterReplay = database.prepare(`
    SELECT count(*) AS records,
           (SELECT count(*) FROM exam_acquisition_record_versions) AS versions,
           (SELECT count(*) FROM exam_ingestion_job_runs) AS ingestion_runs,
           (SELECT count(*) FROM exam_paper_assignments) AS assignments,
           (SELECT count(*) FROM exam_source_assets) AS assets,
           (SELECT count(*) FROM exam_acquisition_record_assets) AS asset_links
    FROM exam_acquisition_records
  `).get();
  assert.deepEqual(afterReplay, beforeReplay);
  for (let index = 0; index < downgradeCandidates.length; index += 1) {
    assert.deepEqual(
      { ...database.prepare("SELECT collection_status,source_record_hash,title,publisher,source_url FROM exam_acquisition_records WHERE id=?").get(downgradeCandidates[index].id) },
      {
        collection_status: protectedStatuses[index],
        source_record_hash: `protected-hash-${index}`,
        title: `protected-title-${index}`,
        publisher: `protected-publisher-${index}`,
        source_url: `https://invalid.example/protected-${index}`,
      },
    );
  }
  assert.deepEqual(
    { ...database.prepare("SELECT collection_status,notes FROM exam_expected_artifacts WHERE id=?").get(protectedExpected.id) },
    { collection_status: "downloaded", notes: "protected expected note" },
  );

  // A foundation-managed row absent from today's manifests is historical data,
  // not garbage. Re-import must retain it together with assets and relations.
  database.exec(`
    INSERT INTO exam_cycles (id,program_id,partition_id,exam_year,stage,variant,status)
    VALUES ('cycle-manifest-stale-test','program-gaokao','partition-national',2026,'main','stale-test','verified');
    INSERT INTO exam_source_documents (id,cycle_id,program_id,partition_id,document_type,title,source_url,canonical_url,provenance_level,rights_status,confidentiality_status,review_status,availability_status,notes)
    VALUES ('source-manifest-stale-test','cycle-manifest-stale-test','program-gaokao','partition-national','paper','stale','https://invalid.example/stale','https://invalid.example/stale','official_primary','link_only','public','verified','public','{"managed_by":"foundation-import"}');
    INSERT INTO exam_document_cycles (document_id,cycle_id,applicability)
    VALUES ('source-manifest-stale-test','cycle-manifest-stale-test','applies');
    INSERT INTO exam_source_assets (id,document_id,file_name,source_url,object_key,mime_type,byte_size,sha256,retrieved_at,validation_status,extraction_status)
    VALUES ('asset-manifest-stale-test','source-manifest-stale-test','stale.pdf','https://invalid.example/stale','data/foundation/raw/stale.pdf','application/pdf',1,'stale',unixepoch(),'verified','not_attempted');
    INSERT INTO exam_acquisition_records (id,manifest_name,source_record_hash,source_document_id,program_id,partition_id,exam_year,subject,stage,artifact_type,title,publisher,source_url,access_status,rights_status,provenance_level,collection_status,cross_check_json,metadata_json)
    VALUES ('stale-test','gaokao.official.jsonl','stale','source-manifest-stale-test','program-gaokao','partition-national',2026,'all','main','paper','stale','stale','https://invalid.example/stale','public_download','link_only','official_primary','downloaded','[]','{}');
    INSERT INTO exam_acquisition_record_assets (record_id,asset_id)
    VALUES ('stale-test','asset-manifest-stale-test');
    INSERT INTO exam_cycles (id,program_id,partition_id,exam_year,stage,variant,status)
    VALUES ('cycle-manual-test','program-gaokao','partition-national',2025,'manual','manual-test','verified');
    INSERT INTO exam_source_documents (id,cycle_id,program_id,partition_id,document_type,title,source_url,canonical_url,provenance_level,rights_status,confidentiality_status,review_status,availability_status,notes)
    VALUES ('source-manual-test','cycle-manual-test','program-gaokao','partition-national','paper','manual','https://invalid.example/manual','https://invalid.example/manual','manual_review','link_only','public','verified','public','{"owner":"user"}');
    INSERT INTO exam_document_cycles (document_id,cycle_id,applicability)
    VALUES ('source-manual-test','cycle-manual-test','applies');
    INSERT INTO exam_paper_families (id,official_name,curriculum_version,valid_from,status)
    VALUES ('family-manual-test','人工复核卷型','manual',2025,'active');
    INSERT INTO exam_paper_assignments (family_id,partition_id,exam_year,subject,source_document_id,verification_status)
    VALUES ('family-manual-test','partition-beijing',2025,'manual_subject','source-manual-test','manual_verified');
    INSERT INTO exam_institution_province_standards (id,institution_id,partition_id,exam_year,standard_type,subject_group,value_json,source_document_id,review_status)
    VALUES ('manual-standard-test','institution-pku','partition-beijing',2025,'manual_verified_threshold','all','{"value":680}','source-manual-test','manual_verified');
  `);
  const beforeAppendOnlyReplay = database.prepare("SELECT count(*) AS records, (SELECT count(*) FROM exam_paper_assignments) AS assignments, (SELECT count(*) FROM exam_source_assets) AS assets, (SELECT count(*) FROM exam_acquisition_record_assets) AS asset_links FROM exam_acquisition_records").get();
  database.exec(importSql);
  const afterAppendOnlyReplay = database.prepare("SELECT count(*) AS records, (SELECT count(*) FROM exam_paper_assignments) AS assignments, (SELECT count(*) FROM exam_source_assets) AS assets, (SELECT count(*) FROM exam_acquisition_record_assets) AS asset_links FROM exam_acquisition_records").get();
  assert.deepEqual(afterAppendOnlyReplay, beforeAppendOnlyReplay);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_source_documents WHERE id='source-manifest-stale-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_cycles WHERE id='cycle-manifest-stale-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_records WHERE id='stale-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_source_assets WHERE id='asset-manifest-stale-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_acquisition_record_assets WHERE record_id='stale-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_source_documents WHERE id='source-manual-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_paper_assignments WHERE family_id='family-manual-test'").get().n, 1);
  assert.equal(database.prepare("SELECT count(*) AS n FROM exam_institution_province_standards WHERE id='manual-standard-test'").get().n, 1);
  assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
});

function readJsonl(filePath) {
  return fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
}
