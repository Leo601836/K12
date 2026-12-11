import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const database = new DatabaseSync(":memory:");
const migrationsDirectory = path.resolve("drizzle");
const workspaceRoot = path.resolve("../..");
const importSqlPath = path.join(workspaceRoot, "tmp", "foundation-import.sql");
const reportPath = path.join(workspaceRoot, "reports", "foundation", "database-statistics.json");

for (const migration of fs
  .readdirSync(migrationsDirectory)
  .filter((file) => /^\d+.*\.sql$/.test(file))
  .sort()) {
  database.exec(
    fs.readFileSync(path.join(migrationsDirectory, migration), "utf8"),
  );
}

const importSqlApplied = fs.existsSync(importSqlPath);
if (importSqlApplied) database.exec(fs.readFileSync(importSqlPath, "utf8"));

const query = (sql) => database.prepare(sql).all();

const statistics = {
  generatedAt: new Date().toISOString(),
  importSqlApplied,
  tables: query(`
    SELECT 'partitions' AS item, count(*) AS n FROM exam_data_partitions
    UNION ALL SELECT 'authorities', count(*) FROM exam_authorities
    UNION ALL SELECT 'programs', count(*) FROM exam_programs
    UNION ALL SELECT 'institutions', count(*) FROM exam_institutions
    UNION ALL SELECT 'source_documents', count(*) FROM exam_source_documents
    UNION ALL SELECT 'source_assets', count(*) FROM exam_source_assets
    UNION ALL SELECT 'acquisition_record_assets', count(*) FROM exam_acquisition_record_assets
    UNION ALL SELECT 'acquisition_records', count(*) FROM exam_acquisition_records
    UNION ALL SELECT 'expected_artifacts', count(*) FROM exam_expected_artifacts
    UNION ALL SELECT 'acquisition_runs', count(*) FROM exam_acquisition_runs
    UNION ALL SELECT 'paper_assignments', count(*) FROM exam_paper_assignments
    UNION ALL SELECT 'institution_province_standards', count(*) FROM exam_institution_province_standards
  `),
  partitions: query(`
    SELECT scope_type, count(*) AS n
    FROM exam_data_partitions
    GROUP BY scope_type
    ORDER BY n DESC
  `),
  programs: query(`
    SELECT track, count(*) AS n
    FROM exam_programs
    GROUP BY track
    ORDER BY track
  `),
  expectedByTrack: query(`
    SELECT p.track, count(*) AS n
    FROM exam_expected_artifacts AS e
    JOIN exam_programs AS p ON p.id = e.program_id
    GROUP BY p.track
    ORDER BY p.track
  `),
  expectedStatus: query(`
    SELECT collection_status, count(*) AS n
    FROM exam_expected_artifacts
    GROUP BY collection_status
    ORDER BY n DESC
  `),
  expectedByTrackStatus: query(`
    SELECT p.track, e.collection_status, count(*) AS n
    FROM exam_expected_artifacts AS e
    JOIN exam_programs AS p ON p.id = e.program_id
    GROUP BY p.track, e.collection_status
    ORDER BY p.track, e.collection_status
  `),
  expectedByType: query(`
    SELECT p.track, e.artifact_type, count(*) AS n
    FROM exam_expected_artifacts AS e
    JOIN exam_programs AS p ON p.id = e.program_id
    GROUP BY p.track, e.artifact_type
    ORDER BY p.track, n DESC, e.artifact_type
  `),
  sourcesByType: query(`
    SELECT document_type, count(*) AS n
    FROM exam_source_documents
    GROUP BY document_type
    ORDER BY n DESC, document_type
  `),
  sourceStatus: query(`
    SELECT review_status, count(*) AS n
    FROM exam_source_documents
    GROUP BY review_status
    ORDER BY n DESC
  `),
  availability: query(`
    SELECT availability_status, count(*) AS n
    FROM exam_source_documents
    GROUP BY availability_status
    ORDER BY n DESC
  `),
  rights: query(`
    SELECT rights_status, count(*) AS n
    FROM exam_source_documents
    GROUP BY rights_status
    ORDER BY n DESC
  `),
  sourceAssets: query(`
    SELECT mime_type, validation_status, extraction_status, count(*) AS n, sum(byte_size) AS bytes
    FROM exam_source_assets
    GROUP BY mime_type, validation_status, extraction_status
    ORDER BY n DESC, mime_type
  `),
  sourceAssetsByTrack: query(`
    SELECT track, count(*) AS files, sum(byte_size) AS bytes
    FROM (
      SELECT DISTINCT program.track, asset.id AS asset_id, asset.byte_size
      FROM exam_acquisition_record_assets AS link
      INNER JOIN exam_acquisition_records AS record ON record.id=link.record_id
      INNER JOIN exam_programs AS program ON program.id=record.program_id
      INNER JOIN exam_source_assets AS asset ON asset.id=link.asset_id
    )
    GROUP BY track
    ORDER BY track
  `),
  sourceAssetsByArtifact: query(`
    SELECT track, artifact_type, count(*) AS files, sum(byte_size) AS bytes
    FROM (
      SELECT DISTINCT program.track, record.artifact_type, asset.id AS asset_id, asset.byte_size
      FROM exam_acquisition_record_assets AS link
      INNER JOIN exam_acquisition_records AS record ON record.id=link.record_id
      INNER JOIN exam_programs AS program ON program.id=record.program_id
      INNER JOIN exam_source_assets AS asset ON asset.id=link.asset_id
    )
    GROUP BY track, artifact_type
    ORDER BY track, artifact_type
  `),
  sourceUniqueContent: query(`
    SELECT count(*) AS files, sum(byte_size) AS bytes
    FROM (
      SELECT sha256, max(byte_size) AS byte_size
      FROM exam_source_assets
      GROUP BY sha256
    )
  `),
  acquisitionRecordsByManifestStatus: query(`
    SELECT manifest_name, collection_status, count(*) AS n
    FROM exam_acquisition_records
    GROUP BY manifest_name, collection_status
    ORDER BY manifest_name, collection_status
  `),
  acquisitionRecordsByTrackStatus: query(`
    SELECT p.track, r.collection_status, count(*) AS n
    FROM exam_acquisition_records AS r
    LEFT JOIN exam_programs AS p ON p.id = r.program_id
    GROUP BY p.track, r.collection_status
    ORDER BY p.track, r.collection_status
  `),
  acquisitionRecordsByArtifact: query(`
    SELECT p.track, r.artifact_type, r.collection_status, count(*) AS n
    FROM exam_acquisition_records AS r
    LEFT JOIN exam_programs AS p ON p.id = r.program_id
    GROUP BY p.track, r.artifact_type, r.collection_status
    ORDER BY p.track, r.artifact_type, r.collection_status
  `),
  partialEntityRecords: query(`
    SELECT p.track, r.artifact_type, count(*) AS n
    FROM exam_acquisition_records AS r
    LEFT JOIN exam_programs AS p ON p.id = r.program_id
    WHERE r.collection_status='downloaded'
      AND json_valid(r.metadata_json)
      AND json_extract(r.metadata_json, '$.completeness')='partial'
    GROUP BY p.track, r.artifact_type
    ORDER BY p.track, r.artifact_type
  `),
  acquisition: query(`
    SELECT track, status, count(*) AS n
    FROM exam_acquisition_runs
    GROUP BY track, status
    ORDER BY track, status
  `),
  acquisitionWindows: query(`
    SELECT run.track, partition.scope_type,
           min(run.year_from) AS min_year,
           max(run.year_to) AS max_year,
           count(*) AS runs
    FROM exam_acquisition_runs AS run
    INNER JOIN exam_data_partitions AS partition ON partition.id=run.partition_id
    GROUP BY run.track, partition.scope_type
    ORDER BY run.track, partition.scope_type
  `),
  expectedByTrackYearStatus: query(`
    SELECT program.track, expected.exam_year, expected.collection_status, count(*) AS n
    FROM exam_expected_artifacts AS expected
    INNER JOIN exam_programs AS program ON program.id=expected.program_id
    GROUP BY program.track, expected.exam_year, expected.collection_status
    ORDER BY program.track, expected.exam_year, expected.collection_status
  `),
  acquisitionRecordsByTrackYearStatus: query(`
    SELECT program.track, record.exam_year, record.collection_status, count(*) AS n
    FROM exam_acquisition_records AS record
    LEFT JOIN exam_programs AS program ON program.id=record.program_id
    GROUP BY program.track, record.exam_year, record.collection_status
    ORDER BY program.track, record.exam_year, record.collection_status
  `),
  entityFilesByTrackYear: query(`
    SELECT track, exam_year, count(*) AS files, sum(byte_size) AS bytes
    FROM (
      SELECT DISTINCT program.track, record.exam_year, asset.id, asset.byte_size
      FROM exam_acquisition_record_assets AS link
      INNER JOIN exam_acquisition_records AS record ON record.id=link.record_id
      INNER JOIN exam_programs AS program ON program.id=record.program_id
      INNER JOIN exam_source_assets AS asset ON asset.id=link.asset_id
    )
    GROUP BY track, exam_year
    ORDER BY track, exam_year
  `),
  authorityCoverage: query(`
    SELECT count(*) AS total_documents,
           sum(CASE WHEN authority_id IS NOT NULL THEN 1 ELSE 0 END) AS attributed_documents,
           sum(CASE WHEN authority_id IS NULL THEN 1 ELSE 0 END) AS unattributed_documents
    FROM exam_source_documents
  `),
  documentCycleCoverage: query(`
    SELECT count(*) AS links,
           count(DISTINCT document_id) AS linked_documents,
           (SELECT count(*) FROM (
             SELECT link.document_id
             FROM exam_document_cycles AS link
             INNER JOIN exam_cycles AS cycle ON cycle.id=link.cycle_id
             GROUP BY link.document_id
             HAVING count(DISTINCT cycle.exam_year)>1
           )) AS multi_year_documents
    FROM exam_document_cycles
  `),
  paperFamilies: query(`
    SELECT f.official_name, count(*) AS n
    FROM exam_paper_assignments AS a
    JOIN exam_paper_families AS f ON f.id = a.family_id
    GROUP BY f.official_name
    ORDER BY n DESC, f.official_name
  `),
  paperAssignmentVerification: query(`
    SELECT verification_status, count(*) AS n
    FROM exam_paper_assignments
    GROUP BY verification_status
    ORDER BY verification_status
  `),
  unresolvedPaperAssignments: query(`
    SELECT f.official_name, p.region_code, a.exam_year, a.subject, a.verification_status
    FROM exam_paper_assignments AS a
    JOIN exam_paper_families AS f ON f.id = a.family_id
    JOIN exam_data_partitions AS p ON p.id = a.partition_id
    WHERE a.verification_status <> 'verified'
    ORDER BY a.exam_year, p.region_code, a.subject
  `),
  qiangjiProvinceStandards: query(`
    SELECT review_status, count(*) AS n
    FROM exam_institution_province_standards
    GROUP BY review_status
    ORDER BY review_status
  `),
  qiangjiProvinceEvidence: query(`
    SELECT CASE review_status
             WHEN 'source_text_verified' THEN 'official_pdf_extracted'
             WHEN 'official_page_verified' THEN 'official_page_extracted'
             WHEN 'registry_verified_values_unavailable' THEN 'official_registry_value_unavailable'
             ELSE review_status
           END AS evidence_kind,
           count(*) AS n
    FROM exam_institution_province_standards
    GROUP BY evidence_kind
    ORDER BY evidence_kind
  `),
  qiangjiProvince: query(`
    SELECT p.name, p.region_code, count(*) AS n
    FROM exam_institutions AS i
    JOIN exam_data_partitions AS p ON p.id = i.home_partition_id
    GROUP BY p.name, p.region_code
    ORDER BY n DESC, p.region_code
  `),
  quality: query(`
    SELECT
      count(*) AS total,
      sum(CASE WHEN canonical_url IS NULL OR trim(canonical_url) = '' THEN 1 ELSE 0 END) AS missing_url,
      sum(CASE WHEN title IS NULL OR trim(title) = '' THEN 1 ELSE 0 END) AS missing_title,
      sum(CASE WHEN published_at IS NULL THEN 1 ELSE 0 END) AS missing_publish_date
    FROM exam_source_documents
  `),
};

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, `${JSON.stringify(statistics, null, 2)}\n`, "utf8");
console.log(JSON.stringify(statistics, null, 2));
