import { and, asc, count, eq, gte, inArray, lte, or, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  examAuthorities,
  examAcquisitionRecordAssets,
  examAcquisitionRecords,
  examAcquisitionRuns,
  examCycles,
  examDataPartitions,
  examExpectedArtifacts,
  examInstitutionProvinceStandards,
  examInstitutions,
  examPaperAssignments,
  examPaperFamilies,
  examPrograms,
  examSourceAssets,
  examSourceDocuments,
} from "../../../../db/schema";
import { jsonResponse, publicError } from "../../../../lib/http";

const tracks = new Set(["gaokao", "qiangji", "competition"]);
const archiveStartYear = 2012;
const archiveCurrentYear = new Date().getFullYear();
const documentTypes = new Set([
  "policy", "syllabus", "curriculum_standard", "exam_framework", "rules",
  "annual_syllabus", "brochure", "exam_subjects", "exam_arrangement", "score_formula",
  "paper", "answer", "scoring_standard", "marking_guidance",
  "reference_answer", "scoring_reference", "local_scoring_rules",
  "marking_process", "official_analysis", "sample_test", "adaptation_test", "source_registry",
  "official_analysis_sample", "physical_test_standard", "source_page_image",
  "paper_assignment_map", "test_data", "score_review_policy", "award_policy",
  "paper_and_reference_answer", "paper_structure", "supplementary_training_plan",
  "test_data_and_scoring_reference",
  "admission_brochure", "answer_key", "competition_analysis", "competition_charter",
  "competition_rules", "detailed_scoring_rubric", "exam_subjects_and_format",
  "implementation_rules", "province_admission_standard", "provincial_award_and_scoring_policy",
  "question_and_test_data_status", "question_answer_scoring_status", "question_paper",
  "scoring_framework", "scoring_guide", "syllabus_and_competition_structure",
  "test_data_and_scoring_appeal", "test_paper", "work_regulations",
]);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const region = readOptional(url, "region", 8);
    const track = readOptional(url, "track", 20);
    const type = readOptional(url, "type", 40);
    const exactYear = url.searchParams.has("year") ? readYear(url, "year", archiveStartYear) : null;
    const yearFrom = exactYear ?? readYear(url, "yearFrom", archiveStartYear);
    const yearTo = exactYear ?? readYear(url, "yearTo", archiveCurrentYear);
    const hasExplicitYearFilter = exactYear !== null || url.searchParams.has("yearFrom") || url.searchParams.has("yearTo");
    if (track && !tracks.has(track)) return jsonResponse({ error: "赛道无效" }, { status: 400 });
    if (type && !documentTypes.has(type)) return jsonResponse({ error: "资料类型无效" }, { status: 400 });
    if (yearFrom > yearTo) return jsonResponse({ error: "年份范围无效" }, { status: 400 });
    const acquisitionArtifactTypes = type ? acquisitionArtifactTypesFor(type) : [];
    const expectedArtifactTypes = type ? expectedArtifactTypesFor(type) : [];

    const db = getDb();
    const [partitions, programs, institutions, acquisitionRuns, coverageRows, assetRows, evidenceRows, paperAssignmentRows, provinceStandardRows, provinceValueRows, rows] = await Promise.all([
      db.select().from(examDataPartitions).orderBy(asc(examDataPartitions.regionCode)),
      db.select().from(examPrograms).orderBy(asc(examPrograms.track), asc(examPrograms.subject)),
      db.select().from(examInstitutions).orderBy(asc(examInstitutions.institutionCode)),
      db.select().from(examAcquisitionRuns)
        .where(and(
          track ? eq(examAcquisitionRuns.track, track) : undefined,
          region ? sql`${examAcquisitionRuns.partitionId}=(SELECT id FROM exam_data_partitions WHERE region_code=${region})` : undefined,
          lte(examAcquisitionRuns.yearFrom, yearTo),
          gte(examAcquisitionRuns.yearTo, yearFrom),
        ))
        .orderBy(asc(examAcquisitionRuns.partitionId), asc(examAcquisitionRuns.track)),
      db.select({
        partitionId: examExpectedArtifacts.partitionId,
        programId: examExpectedArtifacts.programId,
        examYear: examExpectedArtifacts.examYear,
        artifactType: examExpectedArtifacts.artifactType,
        collectionStatus: examExpectedArtifacts.collectionStatus,
        reasonCode: examExpectedArtifacts.reasonCode,
      }).from(examExpectedArtifacts)
        .innerJoin(examPrograms, eq(examPrograms.id, examExpectedArtifacts.programId))
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examExpectedArtifacts.partitionId))
        .where(and(
          track ? eq(examPrograms.track, track) : undefined,
          region ? eq(examDataPartitions.regionCode, region) : undefined,
          type ? (expectedArtifactTypes.length > 0
            ? inArray(examExpectedArtifacts.artifactType, expectedArtifactTypes)
            : sql`0=1`) : undefined,
          gte(examExpectedArtifacts.examYear, yearFrom),
          lte(examExpectedArtifacts.examYear, yearTo),
        )).orderBy(asc(examExpectedArtifacts.examYear), asc(examExpectedArtifacts.artifactType)),
      db.select({
        assetId: examSourceAssets.id,
        mimeType: examSourceAssets.mimeType,
        byteSize: examSourceAssets.byteSize,
        validationStatus: examSourceAssets.validationStatus,
        extractionStatus: examSourceAssets.extractionStatus,
      }).from(examSourceAssets)
        .innerJoin(examAcquisitionRecordAssets, eq(examAcquisitionRecordAssets.assetId, examSourceAssets.id))
        .innerJoin(examAcquisitionRecords, eq(examAcquisitionRecords.id, examAcquisitionRecordAssets.recordId))
        .innerJoin(examSourceDocuments, eq(examSourceDocuments.id, examSourceAssets.documentId))
        .innerJoin(examPrograms, eq(examPrograms.id, examAcquisitionRecords.programId))
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examAcquisitionRecords.partitionId))
        .where(and(
          track ? eq(examPrograms.track, track) : undefined,
          region ? or(
            eq(examDataPartitions.regionCode, region),
            sql`EXISTS (
              SELECT 1 FROM exam_document_regions AS asset_region
              INNER JOIN exam_data_partitions AS asset_partition ON asset_partition.id=asset_region.partition_id
              WHERE asset_region.document_id=${examSourceDocuments.id}
                AND asset_partition.region_code=${region}
                AND asset_region.applicability='applies'
            )`,
            sql`EXISTS (
              SELECT 1 FROM exam_institution_province_standards AS asset_standard
              INNER JOIN exam_data_partitions AS standard_partition ON standard_partition.id=asset_standard.partition_id
              WHERE asset_standard.source_document_id=${examSourceDocuments.id}
                AND standard_partition.region_code=${region}
            )`,
          ) : undefined,
          type ? inArray(examAcquisitionRecords.artifactType, acquisitionArtifactTypes) : undefined,
          gte(examAcquisitionRecords.examYear, yearFrom),
          lte(examAcquisitionRecords.examYear, yearTo),
        ))
        .groupBy(examSourceAssets.id),
      db.select({
        track: examPrograms.track,
        manifestName: examAcquisitionRecords.manifestName,
        artifactType: examAcquisitionRecords.artifactType,
        collectionStatus: examAcquisitionRecords.collectionStatus,
        records: count(),
      }).from(examAcquisitionRecords)
        .leftJoin(examPrograms, eq(examPrograms.id, examAcquisitionRecords.programId))
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examAcquisitionRecords.partitionId))
        .where(and(
          track ? eq(examPrograms.track, track) : undefined,
          region ? or(
            eq(examDataPartitions.regionCode, region),
            sql`EXISTS (
              SELECT 1 FROM exam_document_regions AS evidence_region
              INNER JOIN exam_data_partitions AS evidence_partition ON evidence_partition.id=evidence_region.partition_id
              WHERE evidence_region.document_id=${examAcquisitionRecords.sourceDocumentId}
                AND evidence_partition.region_code=${region}
                AND evidence_region.applicability='applies'
            )`,
            sql`EXISTS (
              SELECT 1 FROM exam_institution_province_standards AS evidence_standard
              INNER JOIN exam_data_partitions AS standard_partition ON standard_partition.id=evidence_standard.partition_id
              WHERE evidence_standard.source_document_id=${examAcquisitionRecords.sourceDocumentId}
                AND standard_partition.region_code=${region}
            )`,
          ) : undefined,
          type ? inArray(examAcquisitionRecords.artifactType, acquisitionArtifactTypes) : undefined,
          gte(examAcquisitionRecords.examYear, yearFrom),
          lte(examAcquisitionRecords.examYear, yearTo),
        ))
        .groupBy(examPrograms.track, examAcquisitionRecords.manifestName, examAcquisitionRecords.artifactType, examAcquisitionRecords.collectionStatus),
      db.select({
        familyId: examPaperAssignments.familyId,
        familyName: examPaperFamilies.officialName,
        regionCode: examDataPartitions.regionCode,
        examYear: examPaperAssignments.examYear,
        subjectScope: examPaperAssignments.subject,
        verificationStatus: examPaperAssignments.verificationStatus,
      }).from(examPaperAssignments)
        .innerJoin(examPaperFamilies, eq(examPaperFamilies.id, examPaperAssignments.familyId))
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examPaperAssignments.partitionId))
        .where(and(
          track && track !== "gaokao" ? sql`0=1` : undefined,
          type && !["paper_assignment_map", "paper", "paper_and_reference_answer", "question_paper", "test_paper"].includes(type) ? sql`0=1` : undefined,
          region ? eq(examDataPartitions.regionCode, region) : undefined,
          gte(examPaperAssignments.examYear, yearFrom),
          lte(examPaperAssignments.examYear, yearTo),
        ))
        .orderBy(asc(examPaperAssignments.examYear), asc(examDataPartitions.regionCode), asc(examPaperAssignments.subject)),
      db.select({
        reviewStatus: examInstitutionProvinceStandards.reviewStatus,
        records: count(),
      }).from(examInstitutionProvinceStandards)
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examInstitutionProvinceStandards.partitionId))
        .where(and(
          track && track !== "qiangji" ? sql`0=1` : undefined,
          type && type !== "province_admission_standard" ? sql`0=1` : undefined,
          region ? eq(examDataPartitions.regionCode, region) : undefined,
          gte(examInstitutionProvinceStandards.examYear, yearFrom),
          lte(examInstitutionProvinceStandards.examYear, yearTo),
        ))
        .groupBy(examInstitutionProvinceStandards.reviewStatus),
      db.select({
        id: examInstitutionProvinceStandards.id,
        institutionCode: examInstitutions.institutionCode,
        institutionName: examInstitutions.name,
        regionCode: examDataPartitions.regionCode,
        provinceName: examDataPartitions.name,
        examYear: examInstitutionProvinceStandards.examYear,
        standardType: examInstitutionProvinceStandards.standardType,
        subjectGroup: examInstitutionProvinceStandards.subjectGroup,
        value: sql<number>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.value')`,
        valueText: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.value_text')`,
        unit: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.unit')`,
        scoreType: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.score_type')`,
        thresholdType: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.threshold_type')`,
        major: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.major')`,
        rawText: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.raw_text')`,
        pageNumber: sql<number>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.page_number')`,
        sourceRecordId: sql<string>`json_extract(${examInstitutionProvinceStandards.valueJson}, '$.source_record_id')`,
        sourceUrl: examSourceDocuments.sourceUrl,
        reviewStatus: examInstitutionProvinceStandards.reviewStatus,
      }).from(examInstitutionProvinceStandards)
        .innerJoin(examInstitutions, eq(examInstitutions.id, examInstitutionProvinceStandards.institutionId))
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examInstitutionProvinceStandards.partitionId))
        .leftJoin(examSourceDocuments, eq(examSourceDocuments.id, examInstitutionProvinceStandards.sourceDocumentId))
        .where(and(
          track && track !== "qiangji" ? sql`0=1` : undefined,
          type && type !== "province_admission_standard" ? sql`0=1` : undefined,
          region ? eq(examDataPartitions.regionCode, region) : undefined,
          gte(examInstitutionProvinceStandards.examYear, yearFrom),
          lte(examInstitutionProvinceStandards.examYear, yearTo),
          eq(examInstitutionProvinceStandards.reviewStatus, "source_text_verified"),
        ))
        .orderBy(
          asc(examInstitutionProvinceStandards.examYear),
          asc(examDataPartitions.regionCode),
          asc(examInstitutions.institutionCode),
          asc(examInstitutionProvinceStandards.subjectGroup),
        ),
      db
        .select({
          document: examSourceDocuments,
          cycle: examCycles,
          program: examPrograms,
          partition: examDataPartitions,
          authority: examAuthorities,
          applicableYearsJson: sql<string>`COALESCE((
            SELECT json_group_array(applicable_year)
            FROM (
              SELECT DISTINCT linked_cycle.exam_year AS applicable_year
              FROM exam_document_cycles AS linked
              INNER JOIN exam_cycles AS linked_cycle ON linked_cycle.id = linked.cycle_id
              WHERE linked.document_id = ${examSourceDocuments.id}
                AND linked.applicability = 'applies'
              ORDER BY linked_cycle.exam_year
            )
          ), '[]')`,
          artifactTypesJson: sql<string>`COALESCE((
            SELECT json_group_array(artifact_type)
            FROM (
              SELECT DISTINCT evidence.artifact_type AS artifact_type
              FROM exam_acquisition_records AS evidence
              WHERE evidence.source_document_id = ${examSourceDocuments.id}
              ORDER BY evidence.artifact_type
            )
          ), '[]')`,
        })
        .from(examSourceDocuments)
        .innerJoin(examDataPartitions, eq(examDataPartitions.id, examSourceDocuments.partitionId))
        .leftJoin(examCycles, eq(examCycles.id, examSourceDocuments.cycleId))
        .leftJoin(examPrograms, or(
          eq(examPrograms.id, examCycles.programId),
          eq(examPrograms.id, examSourceDocuments.programId),
        ))
        .leftJoin(examAuthorities, eq(examAuthorities.id, examSourceDocuments.authorityId))
        .where(and(
          region ? or(
            eq(examDataPartitions.regionCode, region),
            sql`EXISTS (
              SELECT 1
              FROM exam_document_regions AS applicable
              INNER JOIN exam_data_partitions AS applicable_partition
                ON applicable_partition.id = applicable.partition_id
              WHERE applicable.document_id = ${examSourceDocuments.id}
                AND applicable_partition.region_code = ${region}
                AND applicable.applicability = 'applies'
            )`,
            sql`EXISTS (
              SELECT 1 FROM exam_institution_province_standards AS document_standard
              INNER JOIN exam_data_partitions AS standard_partition ON standard_partition.id=document_standard.partition_id
              WHERE document_standard.source_document_id=${examSourceDocuments.id}
                AND standard_partition.region_code=${region}
            )`,
          ) : undefined,
          track ? eq(examPrograms.track, track) : undefined,
          type ? or(
            eq(examSourceDocuments.documentType, type),
            sql`EXISTS (
              SELECT 1 FROM exam_acquisition_records AS typed_evidence
              WHERE typed_evidence.source_document_id = ${examSourceDocuments.id}
                AND typed_evidence.artifact_type = ${type}
            )`,
          ) : undefined,
          sql`(
            EXISTS (
              SELECT 1
              FROM exam_document_cycles AS linked
              INNER JOIN exam_cycles AS linked_cycle ON linked_cycle.id = linked.cycle_id
              WHERE linked.document_id = ${examSourceDocuments.id}
                AND linked.applicability = 'applies'
                AND linked_cycle.exam_year BETWEEN ${yearFrom} AND ${yearTo}
            )
            OR (
              NOT EXISTS (
                SELECT 1 FROM exam_document_cycles AS any_link
                WHERE any_link.document_id = ${examSourceDocuments.id}
                  AND any_link.applicability = 'applies'
              )
              AND ${hasExplicitYearFilter
                ? sql`${examCycles.examYear} BETWEEN ${yearFrom} AND ${yearTo}`
                : sql`(${examCycles.examYear} IS NULL OR ${examCycles.examYear} BETWEEN ${yearFrom} AND ${yearTo})`}
            )
          )`,
        ))
        .orderBy(asc(examDataPartitions.regionCode), asc(examCycles.examYear), asc(examSourceDocuments.documentType)),
    ]);

    return jsonResponse({
      windows: {
        gaokao: [archiveStartYear, archiveCurrentYear],
        qiangji: [archiveStartYear, archiveCurrentYear],
        competition: [archiveStartYear, archiveCurrentYear],
      },
      scopeWindows: {
        national: [archiveStartYear, archiveCurrentYear],
        regional: [archiveStartYear, archiveCurrentYear],
        qiangjiProgram: [2020, archiveCurrentYear],
      },
      partitionPolicy: "one_primary_partition_with_cross_region_applicability",
      partitions: partitions.map((item) => ({ id: item.id, scopeType: item.scopeType, regionCode: item.regionCode, name: item.name })),
      programs: programs.map((item) => ({ id: item.id, track: item.track, subject: item.subject, name: item.name, scopeType: item.scopeType, level: item.level })),
      institutions: institutions.map((item) => ({
        id: item.id,
        institutionCode: item.institutionCode,
        name: item.name,
        officialDomain: item.officialDomain,
        strongPlanDirectoryUrl: item.strongPlanDirectoryUrl,
        homePartitionId: item.homePartitionId,
      })),
      acquisitionRuns: acquisitionRuns.map((item) => ({
        id: item.id,
        partitionId: item.partitionId,
        track: item.track,
        yearFrom: item.yearFrom,
        yearTo: item.yearTo,
        status: item.status,
        discoveredCount: item.discoveredCount,
        verifiedCount: item.verifiedCount,
      })),
      entityFiles: summarizeAssets(assetRows),
      acquisitionEvidence: evidenceRows,
      paperAssignments: paperAssignmentRows,
      qiangjiProvinceStandards: provinceStandardRows,
      qiangjiProvinceValues: provinceValueRows,
      coverage: coverageRows,
      documents: rows.map(({ document, cycle, program, partition, authority, applicableYearsJson, artifactTypesJson }) => {
        const applicableYears = parseYearList(applicableYearsJson);
        const artifactTypes = parseStringList(artifactTypesJson);
        return {
        id: document.id,
        regionCode: partition.regionCode,
        track: program?.track ?? null,
        subject: program?.subject ?? null,
        year: applicableYears.length === 1 ? applicableYears[0] : (applicableYears.length === 0 ? cycle?.examYear ?? null : null),
        applicableYears,
        stage: cycle?.stage ?? null,
        type: document.documentType,
        artifactTypes,
        title: document.title,
        sourceUrl: document.sourceUrl,
        authority: authority?.name ?? null,
        provenanceLevel: document.provenanceLevel,
        rightsStatus: document.rightsStatus,
        reviewStatus: document.reviewStatus,
        availabilityStatus: document.availabilityStatus,
        };
      }),
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function summarizeAssets(rows: Array<{ mimeType: string; byteSize: number; validationStatus: string; extractionStatus: string }>) {
  const byMimeType: Record<string, { files: number; bytes: number }> = {};
  const byExtractionStatus: Record<string, number> = {};
  let bytes = 0;
  let verifiedFiles = 0;
  for (const row of rows) {
    bytes += row.byteSize;
    if (row.validationStatus === "verified") verifiedFiles += 1;
    byMimeType[row.mimeType] ??= { files: 0, bytes: 0 };
    byMimeType[row.mimeType].files += 1;
    byMimeType[row.mimeType].bytes += row.byteSize;
    byExtractionStatus[row.extractionStatus] = (byExtractionStatus[row.extractionStatus] ?? 0) + 1;
  }
  return { files: rows.length, verifiedFiles, bytes, byMimeType, byExtractionStatus };
}

function readOptional(url: URL, name: string, maxLength: number) {
  const value = (url.searchParams.get(name) ?? "").trim();
  if (!value) return null;
  if (value.length > maxLength) throw new Error(`${name} 过长`);
  return value;
}

function readYear(url: URL, name: string, fallback: number) {
  const value = Number(url.searchParams.get(name) ?? fallback);
  if (!Number.isInteger(value) || value < archiveStartYear || value > archiveCurrentYear) throw new Error(`${name} 无效`);
  return value;
}

function parseYearList(value: string) {
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is number => Number.isInteger(item));
  } catch {
    return [];
  }
}

function parseStringList(value: string) {
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

function acquisitionArtifactTypesFor(type: string) {
  return ({
    paper: ["paper", "question_paper", "test_paper", "paper_and_reference_answer"],
    answer: ["answer", "answer_key", "question_answer_scoring_status"],
    reference_answer: ["reference_answer", "paper_and_reference_answer"],
    scoring_standard: ["scoring_standard", "detailed_scoring_rubric", "scoring_guide", "question_answer_scoring_status"],
    syllabus: ["syllabus", "syllabus_and_competition_structure"],
    rules: ["rules", "competition_rules", "work_regulations", "competition_charter", "implementation_rules"],
    brochure: ["brochure", "admission_brochure"],
    exam_subjects: ["exam_subjects", "exam_subjects_and_format"],
    scoring_reference: ["scoring_reference", "scoring_framework", "test_data_and_scoring_reference"],
    score_review_policy: ["score_review_policy", "test_data_and_scoring_appeal"],
    award_policy: ["award_policy", "provincial_award_and_scoring_policy"],
    official_analysis: ["official_analysis", "competition_analysis"],
  } as Record<string, string[]>)[type] ?? [type];
}

function expectedArtifactTypesFor(type: string) {
  return ({
    admission_brochure: ["brochure"],
    answer_key: ["answer"],
    detailed_scoring_rubric: ["scoring_standard"],
    exam_subjects_and_format: ["exam_subjects"],
    question_paper: ["paper"],
    test_paper: ["paper"],
    paper_and_reference_answer: ["paper", "reference_answer"],
    scoring_guide: ["scoring_standard"],
    syllabus_and_competition_structure: ["syllabus"],
    competition_rules: ["rules"],
    work_regulations: ["rules"],
    competition_charter: ["rules"],
    implementation_rules: ["rules"],
  } as Record<string, string[]>)[type] ?? [type];
}
