import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const inputPath =
  "data/foundation/sources/gaokao-grading-auxiliary-research.pending.json";

export function buildAuxiliaryMigrationRows(inventory, partitions, options = {}) {
  const sourceInputPath = options.inputPath ?? inputPath;
  const leads = inventory.records.map((record) => ({
    id: record.id,
    examYear: record.year,
    subjectScope: record.subject,
    sourceTier: record.sourceTier,
    sourceUrl: record.sourceUrl,
    sourceTitle: record.title,
    publisher: record.publisher,
    publishedAt: record.publishedAt,
    observedAt: record.observedAt,
    regionCoverageBasis: record.regionCoverageBasis,
    artifactType: record.artifactType,
    normalizedArtifactType: normalizeArtifactType(record.artifactType),
    evidenceSummary: record.evidenceSummary,
    usableScope: record.usableScope,
    supportedClaimsJson: JSON.stringify(record.supportedClaims),
    unsupportedClaimsJson: JSON.stringify(record.unsupportedClaims),
    candidateSignalsJson: JSON.stringify(candidateSignals(record.artifactType)),
    sourceRightsStatus: record.rightsStatus,
    rightsReviewBoundary: record.rightsReviewBoundary,
    verificationStatus: record.verificationStatus,
    normalizedVerificationStatus: normalizeVerificationStatus(
      record.verificationStatus,
    ),
    verificationMethod: record.verificationMethod,
    rightsStatus: "metadata_link_only",
    reviewStatus: "pending_review",
    productEligible: 0,
    formalScoringAuthority: 0,
    inputPath: sourceInputPath,
  }));

  const regions = inventory.records.flatMap((record) => {
    const codes =
      record.regionCoverageBasis === "source_claimed_aggregate_mapping"
        ? ["CN"]
        : record.regionCodes;
    return codes.map((regionCode) => {
      const partitionId = partitions.get(regionCode);
      if (!partitionId) {
        throw new Error(`missing partition for ${record.id}/${regionCode}`);
      }
      return {
        leadId: record.id,
        partitionId,
        regionCode,
        coverageBasis: record.regionCoverageBasis,
      };
    });
  });
  return { leads, regions };
}

export function renderAuxiliaryMigrationInserts(rows, options = {}) {
  if (rows.leads.length === 0) {
    if (rows.regions.length !== 0) {
      throw new Error("auxiliary migration cannot have region links without leads");
    }
    return `-- BEGIN GENERATED AUXILIARY REFERENCE SEEDS
-- No new unique contract-valid leads were found in this append-only pass.
-- END GENERATED AUXILIARY REFERENCE SEEDS`;
  }
  if (rows.regions.length === 0) {
    throw new Error("auxiliary migration leads require at least one region link");
  }
  const leadChunkSize = normalizeChunkSize(
    options.leadChunkSize,
    rows.leads.length,
  );
  const regionChunkSize = normalizeChunkSize(
    options.regionChunkSize,
    rows.regions.length,
  );
  const leadInserts = chunkRows(rows.leads, leadChunkSize)
    .map(
      (chunk) => `INSERT INTO \`grading_auxiliary_reference_leads\` (
\t\`id\`,\`exam_year\`,\`subject_scope\`,\`source_tier\`,\`source_url\`,
\t\`source_title\`,\`publisher\`,\`published_at\`,\`observed_at\`,
\t\`region_coverage_basis\`,\`artifact_type\`,\`normalized_artifact_type\`,
\t\`evidence_summary\`,\`usable_scope\`,\`supported_claims_json\`,
\t\`unsupported_claims_json\`,\`candidate_signals_json\`,
\t\`source_rights_status\`,\`rights_review_boundary\`,\`verification_status\`,
\t\`normalized_verification_status\`,\`verification_method\`,\`rights_status\`,
\t\`review_status\`,\`product_eligible\`,\`formal_scoring_authority\`,\`input_path\`
) VALUES
${chunk.map(renderLeadTuple).join(",\n")};`,
    )
    .join("\n--> statement-breakpoint\n");
  const regionInserts = chunkRows(rows.regions, regionChunkSize)
    .map(
      (chunk) => `INSERT INTO \`grading_auxiliary_reference_regions\`
(\`lead_id\`,\`partition_id\`,\`region_code\`,\`coverage_basis\`) VALUES
${chunk.map(renderRegionTuple).join(",\n")};`,
    )
    .join("\n--> statement-breakpoint\n");
  return `-- BEGIN GENERATED AUXILIARY REFERENCE SEEDS
${leadInserts}
--> statement-breakpoint
${regionInserts}
-- END GENERATED AUXILIARY REFERENCE SEEDS`;
}

function renderLeadTuple(row) {
  return `(${[
    row.id,
    row.examYear,
    row.subjectScope,
    row.sourceTier,
    row.sourceUrl,
    row.sourceTitle,
    row.publisher,
    row.publishedAt,
    row.observedAt,
    row.regionCoverageBasis,
    row.artifactType,
    row.normalizedArtifactType,
    row.evidenceSummary,
    row.usableScope,
    row.supportedClaimsJson,
    row.unsupportedClaimsJson,
    row.candidateSignalsJson,
    row.sourceRightsStatus,
    row.rightsReviewBoundary,
    row.verificationStatus,
    row.normalizedVerificationStatus,
    row.verificationMethod,
    row.rightsStatus,
    row.reviewStatus,
    row.productEligible,
    row.formalScoringAuthority,
    row.inputPath,
  ]
    .map(sqlValue)
    .join(",")})`;
}

function renderRegionTuple(row) {
  return `(${[
    row.leadId,
    row.partitionId,
    row.regionCode,
    row.coverageBasis,
  ]
    .map(sqlValue)
    .join(",")})`;
}

function chunkRows(rows, size) {
  const chunks = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}

function normalizeChunkSize(value, fallback) {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error("auxiliary migration chunk size must be a positive integer");
  }
  return value;
}

export function readPartitionMap(sql) {
  const result = new Map([["CN", "partition-national"]]);
  for (const match of sql.matchAll(
    /\('([^']+)'\s*,\s*'province'\s*,\s*'(CN-\d{2})'\s*,/gu,
  )) {
    result.set(match[2], match[1]);
  }
  if (result.size !== 32) {
    throw new Error(`expected national plus 31 province partitions, found ${result.size}`);
  }
  return result;
}

export function normalizeArtifactType(value) {
  if (
    value.includes("answering_guidance") ||
    value === "video_mistake_prevention" ||
    value === "grading_process_and_answering_norm" ||
    value === "answer_card_guidance" ||
    value === "normative_answer_training"
  ) {
    return "answering_guidance";
  }
  if (
    value === "exam_analysis" ||
    value.includes("exam_analysis") ||
    value.includes("answer_analysis") ||
    value === "school_exam_answer"
  ) {
    return "answer_analysis";
  }
  if (
    value.includes("marking_process") ||
    value.includes("grading_process") ||
    value === "marking_management_rule" ||
    value === "teacher_marking_report" ||
    value === "grader_selection_notice" ||
    value === "grading_policy" ||
    value === "grading_quality_control" ||
    value === "grading_schedule_status" ||
    value === "math_grading_process_case" ||
    value === "score_review_and_multi_rater_policy" ||
    value === "score_review_policy" ||
    value.includes("grading_governance") ||
    value.includes("grading_training") ||
    value.includes("grading_preparation") ||
    value.includes("grading_confidentiality") ||
    value.includes("grader_selection") ||
    value.includes("score_review") ||
    value.includes("marking_open_day") ||
    value.includes("marking_technology")
    || value === "marking_training"
    || value === "marking_feedback"
    || value === "marking_rules_republication"
    || value === "multi_region_marking_report"
    || value === "admission_rules_republication"
    || value === "commercial_article"
  ) {
    return "marking_commentary";
  }
  if (
    value.includes("scoring") ||
    value === "step_scoring_teaching_material" ||
    value.includes("rubric")
  ) {
    return "step_scoring_example";
  }
  if (
    value === "rolling_math_question_bank_index" ||
    value === "question_bank_index" ||
    value === "public_video"
  ) {
    return "platform_capability";
  }
  if (
    value.includes("paper_and_") ||
    value.includes("paper_and_answer") ||
    value === "rolling_paper_and_answer_index" ||
    value === "exam_answer_card" ||
    value === "local_exam_answer" ||
    value === "exam_roundup" ||
    value === "regional_mock_answer" ||
    value === "historical_exam_answer" ||
    value === "exam_collection" ||
    value === "topic_exam_collection"
  ) {
    return "regional_paper_archive";
  }
  throw new Error(`unmapped auxiliary artifact type: ${value}`);
}

export function normalizeVerificationStatus(value) {
  if (value === "content_verified") return "content_excerpt_verified";
  if (
    value === "metadata_and_description_verified" ||
    value === "metadata_and_excerpt_verified" ||
    value === "metadata_verified_exa_only" ||
    value === "content_or_metadata_verified" ||
    value === "metadata_verified_content_authority_unverified"
  ) {
    return "metadata_verified";
  }
  if (
    value === "content_verified_origin_pending" ||
    value === "content_verified_via_search_index_direct_reader_timeout" ||
    value === "search_index_verified" ||
    value === "platform_metadata_verified_content_claims_unverified" ||
    value === "metadata_partial"
  ) {
    return "unverified_claim";
  }
  throw new Error(`unmapped auxiliary verification status: ${value}`);
}

function candidateSignals(value) {
  const normalized = normalizeArtifactType(value);
  const signals = {
    answering_guidance: ["answering_format_guidance_available"],
    answer_analysis: ["exam_or_answer_analysis_available"],
    marking_commentary: ["public_marking_process_description"],
    step_scoring_example: ["step_scoring_claim_requires_review"],
    regional_paper_archive: ["regional_paper_or_answer_index_available"],
    platform_capability: ["question_bank_discovery_channel_available"],
  };
  return signals[normalized];
}

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const inventory = JSON.parse(readFileSync(resolve(root, inputPath), "utf8"));
  const partitionSql = readFileSync(
    resolve(root, "apps/web/drizzle/0017_nifty_bucky.sql"),
    "utf8",
  );
  const rows = buildAuxiliaryMigrationRows(
    inventory,
    readPartitionMap(partitionSql),
  );
  process.stdout.write(
    process.argv.includes("--sql")
      ? `${renderAuxiliaryMigrationInserts(rows)}\n`
      : `${JSON.stringify({ leadCount: rows.leads.length, regionLinkCount: rows.regions.length })}\n`,
  );
}
