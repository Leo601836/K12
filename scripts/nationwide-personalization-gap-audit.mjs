import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { verifyInternalPreviewApprovalSql } from "./internal-preview-policy-sql-verifier.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const reportDate = readArg("--date") ?? chinaStandardDate();
const allowBlocked = process.argv.includes("--allow-blocked");
const outputBase = resolve(root, "reports", `nationwide-personalization-gap-audit-${reportDate}`);

const inputPaths = {
  paperAssignments: "data/foundation/mappings/gaokao-paper-assignments.jsonl",
  officialManifest: "data/foundation/manifests/gaokao.official.jsonl",
  publicGradingSources: "data/foundation/sources/gaokao-2026-public-grading-process.official.json",
  nationwideGradingResearchInventory:
    "data/foundation/sources/gaokao-2026-grading-research-inventory.json",
  gradingProcessSupplement:
    "data/foundation/sources/gaokao-2026-grading-process-supplement.pending.json",
  gradingAuxiliaryResearch:
    "data/foundation/sources/gaokao-grading-auxiliary-research.pending.json",
  gradingAuxiliaryExpansion:
    "data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-08-28.pending.json",
  internalPreviewApprovalMigration:
    "apps/web/drizzle/0064_internal_preview_owner_approvals.sql",
  learningGrowthMigration: "apps/web/drizzle/0051_learning_rounds_and_growth.sql",
  gradingMigration: "apps/web/drizzle/0052_nationwide_grading_standards.sql",
  gradingApprovalIntegrityMigration: "apps/web/drizzle/0059_grading_approval_integrity.sql",
  gradingContentDigestMigration: "apps/web/drizzle/0060_grading_content_digest_binding.sql",
  gradingContext: "apps/web/lib/grading-context.ts",
  gradingComparisonAgent: "apps/web/lib/grading-comparison/agent.ts",
  specializationMigration: "apps/web/drizzle/0053_g3_specialization_programs.sql",
  specializationGapMigration: "apps/web/drizzle/0055_specialization_topic_gap_agent.sql",
  specializationCoverageMigration:
    "apps/web/drizzle/0061_specialization_taxonomy_coverage_and_candidate_queue.sql",
  specializationCoverageReport:
    "reports/specialization-readiness/g3-math-taxonomy-coverage.json",
  specializationCoverageLibrary:
    "apps/web/lib/specialization-taxonomy-coverage.ts",
  schema: "apps/web/db/schema.ts",
  productionReadinessHarness: "scripts/production-readiness-100k.mjs",
  externalProductionVerifier: "scripts/production-readiness-external.mjs",
  externalProductionPreflight:
    "reports/production-readiness/external-environment-preflight.json",
  learningRecordsApi: "apps/web/app/api/learning-records/route.ts",
  growthApi: "apps/web/app/api/growth/profile/route.ts",
  growthAgent: "apps/web/lib/growth/agent.ts",
  adaptiveThresholdAgent: "apps/web/lib/growth/adaptive-thresholds.ts",
  specializationApi: "apps/web/app/api/specialization/route.ts",
  specializationScoring: "apps/web/lib/specialization.ts",
  specializationTopicAgent: "apps/web/lib/specialization-topic-agent.ts",
  methodologyCards: "data/remediation/g3-math-stage-0.5-detailed-methodology.json",
};
const formalOrPublicApprovalFields = [
  "academicReviewSatisfied",
  "rightsApproved",
  "productEligible",
  "formalCourse",
  "formalMastery",
  "formalScoring",
  "formalScoringAuthority",
  "publicCatalogEligible",
  "publicLaunchApproved",
  "mayAffectFormalScoring",
];

const assignmentRows = readJsonl(inputPaths.paperAssignments);
const mathAssignments = assignmentRows.filter(
  (row) => row.year === 2026 && subjectScopeContainsMath(row.subject_scope),
);
const mathRegionCodes = unique(
  mathAssignments
    .map((row) => row.region_code)
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const mappingProvenance = countBy(mathAssignments, (row) => row.provenance_level ?? "missing");
const mappingVerification = countBy(mathAssignments, (row) => row.verification_status ?? "missing");
const duplicatedMathRegions = duplicateValues(mathAssignments.map((row) => row.region_code));
const gradingContextText = readText(inputPaths.gradingContext, "");
const paperMapping = {
  expectedProvinceLevelRegions: 31,
  mappingRowCount: mathAssignments.length,
  mappedProvinceLevelRegionCount: mathRegionCodes.length,
  missingRegionCount: Math.max(0, 31 - mathRegionCodes.length),
  duplicateRegionCodes: duplicatedMathRegions,
  provenanceCounts: mappingProvenance,
  verificationStatusCounts: mappingVerification,
  officialPrimaryRegionCount: unique(
    mathAssignments
      .filter((row) => row.provenance_level === "official_primary")
      .map((row) => row.region_code),
  ).length,
  secondaryVerifiedRegionCount: unique(
    mathAssignments
      .filter((row) => row.provenance_level === "secondary_verified")
      .map((row) => row.region_code),
  ).length,
};
paperMapping.coveragePassed =
  paperMapping.mappedProvinceLevelRegionCount === paperMapping.expectedProvinceLevelRegions &&
  paperMapping.mappingRowCount === paperMapping.expectedProvinceLevelRegions &&
  paperMapping.duplicateRegionCodes.length === 0;
paperMapping.officialProvenancePassed =
  paperMapping.officialPrimaryRegionCount === paperMapping.expectedProvinceLevelRegions;
paperMapping.strictRegionalAdmissionImplemented = hasAll(gradingContextText, [
  'assignment.verificationStatus === "verified_official_source"',
  "officialPaperRegimes.length === 1",
  "regionalStyleAvailable: false",
  "formalScoring: false",
]);
paperMapping.g1SafetyPassed =
  paperMapping.coveragePassed && paperMapping.strictRegionalAdmissionImplemented;
paperMapping.regionalPrecisionActivationPassed =
  paperMapping.coveragePassed && paperMapping.officialProvenancePassed;
paperMapping.passed = paperMapping.g1SafetyPassed;

const officialRows = readJsonl(inputPaths.officialManifest).filter(
  (row) =>
    row.year === 2026 &&
    ["local_scoring_rules", "marking_process", "scoring_reference"].includes(
      row.artifact_type,
    ),
);
const manifestArtifactTypes = [
  "local_scoring_rules",
  "marking_process",
  "scoring_reference",
];
const gradingManifest = {
  expectedScopesPerArtifact: 32,
  expectedProvinceLevelScopesPerArtifact: 31,
  totalRows: officialRows.length,
  byArtifact: Object.fromEntries(
    manifestArtifactTypes.map((artifactType) => {
      const rows = officialRows.filter((row) => row.artifact_type === artifactType);
      const usable = rows.filter((row) => isPubliclyUsable(row.collection_status));
      const unavailable = rows.filter((row) => row.collection_status === "unavailable");
      const pending = rows.filter(
        (row) => !isPubliclyUsable(row.collection_status) && row.collection_status !== "unavailable",
      );
      const resolved = rows.filter((row) => isResolvedManifestRow(row));
      const invalidUnavailable = rows.filter(
        (row) => row.collection_status === "unavailable" && !isExplicitUnavailableRow(row),
      );
      const scopeCodes = rows.map((row) => row.region_code);
      const provinceScopeCodes = unique(
        scopeCodes.filter((code) => /^CN-\d{2}$/.test(String(code))),
      );
      const provinceUsable = unique(
        usable
          .map((row) => row.region_code)
          .filter((code) => /^CN-\d{2}$/.test(String(code))),
      );
      return [
        artifactType,
        {
          rowCount: rows.length,
          usablePublicEvidenceCount: usable.length,
          unavailableCount: unavailable.length,
          pendingOrOtherCount: pending.length,
          resolvedCount: resolved.length,
          unresolvedCount: rows.length - resolved.length,
          invalidUnavailableCount: invalidUnavailable.length,
          scopeCount: unique(scopeCodes).length,
          duplicateScopeCodes: duplicateValues(scopeCodes),
          provinceLevelScopeCount: provinceScopeCodes.length,
          nationalScopePresent: scopeCodes.includes("CN"),
          usableProvinceLevelRegionCount: provinceUsable.length,
          missingProvinceLevelRegionCount: Math.max(0, 31 - provinceUsable.length),
          collectionStatusCounts: countBy(rows, (row) => row.collection_status ?? "missing"),
          publiclyUsableIds: usable.map((row) => row.id),
        },
      ];
    }),
  ),
};
gradingManifest.completePublicCoveragePassed = manifestArtifactTypes.every((type) => {
  const item = gradingManifest.byArtifact[type];
  return item.rowCount === 32 && item.usableProvinceLevelRegionCount === 31;
});
gradingManifest.resolvedLedgerPassed = manifestArtifactTypes.every((type) => {
  const item = gradingManifest.byArtifact[type];
  return (
    item.rowCount === 32 &&
    item.scopeCount === 32 &&
    item.provinceLevelScopeCount === 31 &&
    item.nationalScopePresent &&
    item.duplicateScopeCodes.length === 0 &&
    item.resolvedCount === 32 &&
    item.unresolvedCount === 0 &&
    item.invalidUnavailableCount === 0
  );
});
gradingManifest.passed = gradingManifest.resolvedLedgerPassed;

const publicSourceRegistry = readJson(inputPaths.publicGradingSources, null);
const gradingSql = readText(inputPaths.gradingMigration, "");
const gradingApprovalIntegritySql = readText(
  inputPaths.gradingApprovalIntegrityMigration,
  "",
);
const gradingContentDigestSql = readText(inputPaths.gradingContentDigestMigration, "");
const gradingComparisonAgentText = readText(inputPaths.gradingComparisonAgent, "");
const sourceRegistryRows = Array.isArray(publicSourceRegistry?.sources)
  ? publicSourceRegistry.sources
  : [];
const source2026 = sourceRegistryRows.filter((source) => source.examYear === 2026);
const provincialSourceRegions = unique(
  source2026
    .map((source) => source.regionCode)
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const profileSeedBlock = sqlInsertBlock(gradingSql, "grading_standard_profiles");
const sourceSeedBlock = sqlInsertBlock(gradingSql, "grading_standard_sources");
const gapSeedBlock = sqlInsertBlock(gradingSql, "grading_standard_gap_ledger");
const profileSeedCount = countTupleStarts(profileSeedBlock, "grading-profile-");
const explicitlyApprovedProfileSeedCount = profileSeedBlock
  ? (profileSeedBlock.match(/'approved'/g) ?? []).length
  : 0;
const gradingApprovalIntegrity = {
  reviewEventMigrationExists: exists(inputPaths.gradingApprovalIntegrityMigration),
  contentDigestMigrationExists: exists(inputPaths.gradingContentDigestMigration),
  appendOnlyReviewEventLedgerImplemented: hasAll(gradingApprovalIntegritySql, [
    "CREATE TABLE `grading_standard_review_events`",
    "grading_standard_review_events_no_update",
    "grading_standard_review_events_no_delete",
    "grading_standard_sources_review_event_gate",
    "grading_standard_profile_sources_review_event_gate",
    "grading_standard_profiles_review_event_gate",
    "grading_standard_profiles_product_event_gate",
  ]),
  immutableDigestBindingImplemented: hasAll(gradingContentDigestSql, [
    "ADD COLUMN `content_digest`",
    "grading_standard_sources_digest_bind_once",
    "grading_standard_profiles_digest_bind_once",
    "grading_standard_profile_sources_digest_bind_once",
    "latest matching digest event",
  ]),
};
gradingApprovalIntegrity.passed =
  gradingApprovalIntegrity.reviewEventMigrationExists &&
  gradingApprovalIntegrity.contentDigestMigrationExists &&
  gradingApprovalIntegrity.appendOnlyReviewEventLedgerImplemented &&
  gradingApprovalIntegrity.immutableDigestBindingImplemented;
const gradingRegistry = {
  exists: exists(inputPaths.gradingMigration) && publicSourceRegistry !== null,
  migrationSourceSeedCount: countTupleStarts(sourceSeedBlock, "grading-source-"),
  officialPublicMetadataSourceCount: sourceRegistryRows.length,
  sourceCount2026: source2026.length,
  nationalScopeSourceCount2026: source2026.filter((source) => source.regionCode === "CN").length,
  provinceLevelSourceRegionCount2026: provincialSourceRegions.length,
  provinceLevelSourceRegions2026: provincialSourceRegions,
  missingProvinceLevelSourceRegionCount2026: Math.max(0, 31 - provincialSourceRegions.length),
  sourceReviewStatusCounts: countBy(sourceRegistryRows, (source) => source.status ?? "missing"),
  candidateProfileSeedCount: profileSeedCount,
  approvedProfileSeedCount: explicitlyApprovedProfileSeedCount,
  productEligibleProfileSeedCount: 0,
  openGapCountFromSourceRegistry: Array.isArray(publicSourceRegistry?.gapLedger)
    ? publicSourceRegistry.gapLedger.filter((gap) => gap.status === "open").length
    : 0,
  openGapSeedCount: countTupleStarts(gapSeedBlock, "grading-gap-"),
  liveDatabaseQueried: false,
  approvalIntegrity: gradingApprovalIntegrity,
  strictProductGateImplemented:
    hasAll(gradingContextText, [
      'eq(gradingStandardProfiles.reviewStatus, "approved")',
      "eq(gradingStandardProfiles.productEligible, true)",
      "profileMayEnterProduct",
      "formalScoring: false",
    ]) &&
    hasAll(gradingComparisonAgentText, [
      "export function profileMayEnterProduct",
      'profile.reviewStatus !== "approved"',
      "!profile.productEligible",
      "profile.formalScoringEligible",
      'source.reviewStatus !== "approved"',
    ]),
  evidenceBoundary:
    "Counts describe checked-in official-link metadata and migration seeds, not a live D1 approval state. Pending-review public process pages are not item-level scoring rubrics.",
};
gradingRegistry.regionalFeatureActivationPassed =
  gradingRegistry.exists &&
  gradingRegistry.liveDatabaseQueried === true &&
  gradingRegistry.approvalIntegrity.passed &&
  gradingRegistry.provinceLevelSourceRegionCount2026 === 31 &&
  gradingRegistry.approvedProfileSeedCount >= 1 &&
  gradingRegistry.productEligibleProfileSeedCount >= 1 &&
  gradingRegistry.openGapCountFromSourceRegistry === 0 &&
  gradingRegistry.openGapSeedCount === 0;
gradingRegistry.mechanismPassed =
  gradingRegistry.exists &&
  gradingRegistry.approvalIntegrity.passed &&
  gradingRegistry.strictProductGateImplemented;
gradingRegistry.passed = gradingRegistry.mechanismPassed;

const gradingResearchInventory = readJson(inputPaths.nationwideGradingResearchInventory, null);
const gradingProcessSupplement = readJson(inputPaths.gradingProcessSupplement, null);
const gradingResearchSummary = gradingResearchInventory?.summary ?? {};
const gradingResearchRows = Array.isArray(gradingResearchInventory?.records)
  ? gradingResearchInventory.records
  : [];
const gradingResearchRegionCodes = unique(
  gradingResearchRows
    .map((row) => row.regionCode)
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const candidateAssignmentRegions = unique(
  gradingResearchRows
    .filter(
      (row) =>
        row.artifactType === "math_paper_assignment" &&
        row.collectionStatus === "candidate_pending_review",
    )
    .map((row) => row.regionCode),
);
const candidateMarkingProcessRegions = unique(
  gradingResearchRows
    .filter(
      (row) =>
        row.artifactType === "marking_process" &&
        row.collectionStatus === "candidate_pending_review",
    )
    .map((row) => row.regionCode),
);
const gradingProcessSupplementRows = Array.isArray(gradingProcessSupplement?.records)
  ? gradingProcessSupplement.records
  : [];
const supplementalCurrentMarkingProcessRegions = unique(
  gradingProcessSupplementRows
    .filter(
      (row) =>
        row.currentCycle === true &&
        row.artifactType === "marking_process" &&
        /^CN-\d{2}$/.test(String(row.regionCode)),
    )
    .map((row) => row.regionCode),
);
const combinedCurrentMarkingProcessRegions = unique([
  ...candidateMarkingProcessRegions,
  ...supplementalCurrentMarkingProcessRegions,
]);
const gradingResearch = {
  exists: gradingResearchInventory !== null,
  expectedProvinceLevelRegions: 31,
  inventoriedProvinceLevelRegions: gradingResearchRegionCodes.length,
  recordCount: gradingResearchSummary.recordCount ?? 0,
  uniqueOfficialOrGovernmentUrls:
    gradingResearchSummary.uniqueOfficialOrGovernmentUrls ?? 0,
  recordsByArtifact: gradingResearchSummary.recordsByArtifact ?? {},
  recordsByCollectionStatus: gradingResearchSummary.recordsByCollectionStatus ?? {},
  candidateExact2026MathAssignmentRegions:
    gradingResearchSummary.exact2026MathAssignmentRegions ?? [],
  candidateAssignmentRegionCount: candidateAssignmentRegions.length,
  candidateMarkingProcessRegionCount: combinedCurrentMarkingProcessRegions.length,
  candidateMarkingProcessRegions: combinedCurrentMarkingProcessRegions,
  supplementExists:
    gradingProcessSupplement?.schemaVersion ===
    "gaokao-grading-process-supplement-v1",
  supplementRecordCount: gradingProcessSupplementRows.length,
  supplementalCurrentMarkingProcessRegions,
  publiclyUsableItemLevelScoringRubricRegions:
    gradingResearchSummary.publiclyUsableItemLevelScoringRubricRegions ?? [],
  stagingSummaryApprovedProductProfileCount:
    gradingResearchSummary.approvedProductProfileCount ?? 0,
  inventoryComplete:
    gradingResearchRegionCodes.length === 31 &&
    gradingResearchSummary.recordCount >= 93,
  informationalOnly: true,
  contributesToHardGate: false,
  boundary:
    "This is a staging-only research inventory. Its 31-region count includes explicit missing and unavailable slots; candidate links, negative findings and confidentiality boundaries never count as approved product evidence.",
};

const gradingAuxiliaryInventory = readJson(inputPaths.gradingAuxiliaryResearch, null);
const gradingAuxiliaryRows = Array.isArray(gradingAuxiliaryInventory?.records)
  ? gradingAuxiliaryInventory.records
  : [];
const gradingAuxiliaryExpansionInventory = readJson(
  inputPaths.gradingAuxiliaryExpansion,
  null,
);
const gradingAuxiliaryExpansionRows = Array.isArray(
  gradingAuxiliaryExpansionInventory?.records,
)
  ? gradingAuxiliaryExpansionInventory.records
  : [];
const gradingAuxiliaryAllRows = [
  ...gradingAuxiliaryRows,
  ...gradingAuxiliaryExpansionRows,
];
const gradingAuxiliaryExistingReferences = Array.isArray(
  gradingAuxiliaryInventory?.existingInventoryReferences,
)
  ? gradingAuxiliaryInventory.existingInventoryReferences
  : [];
const gradingAuxiliaryRejectedLeads = Array.isArray(
  gradingAuxiliaryInventory?.rejectedLeads,
)
  ? gradingAuxiliaryInventory.rejectedLeads
  : [];
const gradingAuxiliaryExpansionRejectedLeads = Array.isArray(
  gradingAuxiliaryExpansionInventory?.rejectedLeads,
)
  ? gradingAuxiliaryExpansionInventory.rejectedLeads
  : [];
const gradingAuxiliaryDuplicateReferences = Array.isArray(
  gradingAuxiliaryExpansionInventory?.duplicateReferences,
)
  ? gradingAuxiliaryExpansionInventory.duplicateReferences
  : [];
const internalPreviewApprovalSql = readText(
  inputPaths.internalPreviewApprovalMigration,
  "",
);
const gradingAuxiliaryInternalPreviewPolicyVerification =
  verifyInternalPreviewApprovalSql(
  internalPreviewApprovalSql,
  "grading_auxiliary_research_candidates",
  );
const gradingAuxiliaryInternalPreviewPolicyPresent =
  gradingAuxiliaryInternalPreviewPolicyVerification.passed;
const gradingAuxiliaryBaseDirectRegionCodes = unique(
  gradingAuxiliaryRows
    .filter((row) =>
      ["direct_region_source", "multi_region_summary"].includes(
        row.regionCoverageBasis,
      ),
    )
    .flatMap((row) => row.regionCodes ?? [])
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const gradingAuxiliaryDirectRegionCodes = unique(
  gradingAuxiliaryAllRows
    .filter((row) =>
      ["direct_region_source", "multi_region_summary"].includes(
        row.regionCoverageBasis,
      ),
    )
    .flatMap((row) => row.regionCodes ?? [])
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const gradingAuxiliaryExistingRegionCodes = unique(
  gradingAuxiliaryExistingReferences
    .flatMap((row) => row.regionCodes ?? [])
    .filter((code) => /^CN-\d{2}$/.test(String(code))),
);
const gradingAuxiliaryCombinedRegionCodes = unique([
  ...gradingAuxiliaryDirectRegionCodes,
  ...gradingAuxiliaryExistingRegionCodes,
]);
const gradingAuxiliaryBaseCombinedRegionCodes = unique([
  ...gradingAuxiliaryBaseDirectRegionCodes,
  ...gradingAuxiliaryExistingRegionCodes,
]);
const gradingAuxiliaryTierCounts = countBy(
  gradingAuxiliaryAllRows,
  (row) => row.sourceTier ?? "missing",
);
const gradingAuxiliaryResearch = {
  exists:
    gradingAuxiliaryInventory?.schemaVersion ===
    "gaokao-grading-auxiliary-research-v1",
  expansionExists:
    gradingAuxiliaryExpansionInventory?.schemaVersion ===
    "gaokao-grading-auxiliary-expansion-v1",
  baseRecordCount: gradingAuxiliaryRows.length,
  expansionRecordCount: gradingAuxiliaryExpansionRows.length,
  recordCount: gradingAuxiliaryAllRows.length,
  uniqueSourceUrlCount: unique(
    gradingAuxiliaryAllRows.map((row) => row.sourceUrl).filter(Boolean),
  ).length,
  recordsBySourceTier: gradingAuxiliaryTierCounts,
  baseDirectOrMultiRegionCoverageCount:
    gradingAuxiliaryBaseDirectRegionCodes.length,
  directOrMultiRegionCoverageCount: gradingAuxiliaryDirectRegionCodes.length,
  directOrMultiRegionCoverageCodes: gradingAuxiliaryDirectRegionCodes,
  existingInventoryReferenceCount: gradingAuxiliaryExistingReferences.length,
  existingInventoryReferenceRegionCodes: gradingAuxiliaryExistingRegionCodes,
  combinedTransparentResearchRegionCount:
    gradingAuxiliaryCombinedRegionCodes.length,
  combinedTransparentResearchRegionCodes:
    gradingAuxiliaryCombinedRegionCodes,
  sourceClaimedAggregateCoverageCount:
    gradingAuxiliaryInventory?.summary?.sourceClaimedAggregateCoverageCount ?? 0,
  sourceClaimedAggregateCoverageCountsAsDirectEvidence: false,
  rejectedLeadCount:
    gradingAuxiliaryRejectedLeads.length +
    gradingAuxiliaryExpansionRejectedLeads.length,
  duplicateReferenceCount: gradingAuxiliaryDuplicateReferences.length,
  explicitlyStampedInternalPreviewApprovedRecordCount:
    gradingAuxiliaryExpansionRows.filter(
      (row) => row.internalPreviewApproved === true,
    ).length,
  internalPreviewOwnerPolicyPresent:
    gradingAuxiliaryInternalPreviewPolicyPresent,
  internalPreviewOwnerPolicyVerification:
    gradingAuxiliaryInternalPreviewPolicyVerification,
  internalPreviewApprovedRecordCount:
    gradingAuxiliaryInternalPreviewPolicyPresent &&
    gradingAuxiliaryAllRows.every(
      (row) =>
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    )
      ? gradingAuxiliaryAllRows.length
      : gradingAuxiliaryExpansionRows.filter(
          (row) => row.internalPreviewApproved === true,
        ).length,
  pendingReviewRecordCount: gradingAuxiliaryAllRows.filter(
    (row) => row.reviewStatus === "pending_review",
  ).length,
  productEligibleRecordCount: gradingAuxiliaryAllRows.filter(
    (row) => row.productEligible === true,
  ).length,
  formalScoringAuthorityRecordCount: gradingAuxiliaryAllRows.filter(
    (row) => row.formalScoringAuthority === true,
  ).length,
  publiclyApprovedItemLevelRubricCount:
    gradingAuxiliaryInventory?.summary
      ?.publiclyApprovedItemLevelRubricCount ?? 0,
  allRecordsResearchOnly:
    gradingAuxiliaryAllRows.every(
      (row) =>
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    ) &&
    gradingAuxiliaryExistingReferences.every(
      (row) =>
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    ) &&
    gradingAuxiliaryRejectedLeads.every(
      (row) =>
        row.reviewStatus === "rejected" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    ) &&
    gradingAuxiliaryExpansionRejectedLeads.every(
      (row) =>
        row.internalPreviewApproved === false &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    ) &&
    gradingAuxiliaryDuplicateReferences.every(
      (row) =>
        row.internalPreviewApproved === false &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasNoExplicitFormalOrPublicApproval(row),
    ),
  expansionIntegrityPassed:
    gradingAuxiliaryExpansionInventory?.schemaVersion ===
      "gaokao-grading-auxiliary-expansion-v1" &&
    gradingAuxiliaryExpansionRows.length ===
      gradingAuxiliaryExpansionInventory?.summary?.recordCount &&
    unique(
      gradingAuxiliaryExpansionRows
        .map((row) => row.normalizedSourceUrl)
        .filter(Boolean),
    ).length === gradingAuxiliaryExpansionRows.length &&
    gradingAuxiliaryExpansionRows.every(
      (row) =>
        row.internalPreviewApproved === true &&
        row.internalPreviewApprovalStatus ===
          "owner_approved_for_internal_preview" &&
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false &&
        hasExplicitlyClosedFormalAndPublicBoundary(row),
    ),
  frozenInventoryIntegrityPassed:
    gradingAuxiliaryRows.length === 49 &&
    unique(gradingAuxiliaryRows.map((row) => row.sourceUrl).filter(Boolean))
      .length === 49 &&
    gradingAuxiliaryBaseDirectRegionCodes.length === 30 &&
    gradingAuxiliaryExistingReferences.length === 1 &&
    gradingAuxiliaryExistingRegionCodes.length === 1 &&
    gradingAuxiliaryExistingRegionCodes[0] === "CN-42" &&
    gradingAuxiliaryBaseCombinedRegionCodes.length === 31 &&
    gradingAuxiliaryRejectedLeads.length === 9 &&
    gradingAuxiliaryRows.every(
      (row) =>
        row.reviewStatus === "pending_review" &&
        row.productEligible === false &&
        row.formalScoringAuthority === false,
    ),
  informationalOnly: true,
  contributesToHardGate: false,
  mayAffectRegionalPersonalization: false,
  mayAffectPublicLaunch: false,
  boundary:
    `The ${gradingAuxiliaryAllRows.length} inventoried links plus one deduplicated existing Hubei reference are transparent research leads only. Internal owner approval permits protected preview, but does not provide academic, rights, formal-scoring or public approval; these leads cannot activate regional personalization or public launch.`,
};

const featureFoundations = buildFeatureChecks();
featureFoundations.passed = Object.values(featureFoundations.checks).every(
  (check) => check.passed,
);

const henanHardLocks = scanHenanHardLocks();
henanHardLocks.passed = henanHardLocks.runtimeHardLockCount === 0;

const methodologyRegistry = readJson(inputPaths.methodologyCards, {});
const methodologyCards = Array.isArray(methodologyRegistry.cards)
  ? methodologyRegistry.cards
  : [];
const specializationApiText = readText(inputPaths.specializationApi, "");
const specializationCoverageReport = readJson(
  inputPaths.specializationCoverageReport,
  null,
);
const specializationCoverageLibraryText = readText(
  inputPaths.specializationCoverageLibrary,
  "",
);
const specializationCoverageMigrationText = readText(
  inputPaths.specializationCoverageMigration,
  "",
);
const arbitraryTopicData = {
  checkedInDetailedMethodologyCardCount: methodologyCards.length,
  checkedInScope: methodologyRegistry.scope ?? null,
  releaseStatus: methodologyRegistry.releaseStatus ?? null,
  arbitraryManualTopicsAllowed: specializationApiText.includes("requestedTopics"),
  unresolvedTopicStateImplemented:
    specializationApiText.includes('dataStatus: "pending_content"') &&
    specializationApiText.includes('"pending_classification"'),
  mayReturnPendingContent: specializationApiText.includes('status: "pending_content"') ||
    specializationApiText.includes(': "pending_content"'),
  gapAgentImplemented:
    exists(inputPaths.specializationGapMigration) &&
    exists(inputPaths.specializationTopicAgent) &&
    specializationApiText.includes("specializationContentGaps") &&
    specializationApiText.includes("SPECIALIZATION_TOPIC_GAP_AGENT_VERSION"),
  taxonomyCoverageSnapshotExists:
    specializationCoverageReport?.schemaVersion ===
      "specialization-taxonomy-coverage-v1" &&
    Number(specializationCoverageReport?.taxonomyNodeCount) > 0,
  taxonomyNodeCount:
    Number(specializationCoverageReport?.taxonomyNodeCount) || 0,
  explicitStateCount:
    Number(specializationCoverageReport?.explicitStateCount) || 0,
  allTaxonomyNodesHaveExplicitState:
    specializationCoverageReport?.allNodesHaveExplicitState === true,
  approvedProductReadyCount:
    Number(specializationCoverageReport?.approvedProductReadyCount) || 0,
  publicationReady: specializationCoverageReport?.publicationReady === true,
  candidateQueueImplemented:
    hasAll(specializationCoverageMigrationText, [
      "CREATE TABLE `specialization_taxonomy_coverage_snapshots`",
      "CREATE TABLE `specialization_taxonomy_coverage_rows`",
      "CREATE TABLE `specialization_content_candidate_queue`",
      "human_review_required",
      "product_eligible",
    ]) &&
    hasAll(specializationCoverageLibraryText, [
      "SPECIALIZATION_CONTENT_CANDIDATE_AGENT_VERSION",
      "buildSpecializationContentCandidateBrief",
      "humanReviewRequired",
      "productEligible: false",
    ]) &&
    specializationApiText.includes("specializationContentCandidateQueue"),
  allArbitraryTopicsHaveApprovedContentEvidence: false,
  gap:
    "The service now classifies unmatched topics, persists an auditable content-gap Agent run, and keeps missing/ambiguous topics blocked. The checked-in registry still has only a finite demo card set and cannot prove approved content for every arbitrary topic.",
};
arbitraryTopicData.safeResolutionMechanismPassed =
  arbitraryTopicData.arbitraryManualTopicsAllowed &&
  arbitraryTopicData.unresolvedTopicStateImplemented &&
  arbitraryTopicData.mayReturnPendingContent &&
  arbitraryTopicData.gapAgentImplemented &&
  arbitraryTopicData.taxonomyCoverageSnapshotExists &&
  arbitraryTopicData.allTaxonomyNodesHaveExplicitState &&
  arbitraryTopicData.taxonomyNodeCount === arbitraryTopicData.explicitStateCount &&
  arbitraryTopicData.candidateQueueImplemented;
arbitraryTopicData.passed = arbitraryTopicData.safeResolutionMechanismPassed;

const productionReadiness = buildProductionReadiness();
productionReadiness.g1Passed = productionReadiness.localSyntheticPassed;
productionReadiness.publicLaunchPassed =
  productionReadiness.externalProductionAccepted &&
  productionReadiness.externalPreflight.acceptedExternalEnvironment;
productionReadiness.passed = productionReadiness.g1Passed;

const g1Gates = [
  gate(
    "nationwide_paper_mapping_safe_fallback",
    paperMapping.g1SafetyPassed,
    "31 地区映射槽位必须完整；未达到一手官方唯一映射时，地区评卷功能必须失败关闭并回退全国通用标准。",
    "g1",
  ),
  gate(
    "official_grading_evidence_resolved_ledger",
    gradingManifest.resolvedLedgerPassed,
    "每个全国/地区评卷资料槽位必须明确记录为合法公开可用或经核验不可得；不得要求或猜补内部保密细则。",
    "g1",
  ),
  gate(
    "grading_product_fail_closed",
    gradingRegistry.mechanismPassed,
    "只有内容摘要一致且来源、关联和档案均经审核的公开流程背景才可进入产品；否则必须回退且禁止正式判分。",
    "g1",
  ),
  gate("feature_foundations", featureFoundations.passed, "学习轮次、成长 Agent、自适应阈值和专项服务端判分基础必须全部存在。", "g1"),
  gate("no_henan_runtime_hard_lock", henanHardLocks.passed, "面向用户的运行时代码不得继续把地区固定为河南。", "g1"),
  gate(
    "arbitrary_topic_safe_resolution",
    arbitraryTopicData.safeResolutionMechanismPassed,
    "任意主题必须映射到显式知识节点状态；未审核内容进入候选队列并保持 pending，不得套用河南 Demo 或伪造可用内容。",
    "g1",
  ),
  gate(
    "local_100k_architecture_evidence",
    productionReadiness.localSyntheticPassed,
    "与当前 migration/schema/harness 摘要一致的 10 万本地合成、隔离和删除证据必须通过；真实云环境验收单列为公开上线门槛。",
    "g1",
  ),
];
const failedG1Gates = g1Gates.filter((item) => !item.passed);
const gateStatus = failedG1Gates.length === 0 ? "READY_FOR_G1" : "BLOCKED";

const regionalFeatureGates = [
  gate(
    "official_primary_paper_precision",
    paperMapping.regionalPrecisionActivationPassed,
    "要在全部 31 地区启用卷型相关地方风格，必须逐地区具备唯一的一手官方卷型证据。",
    "regional_personalization",
  ),
  gate(
    "live_grading_profile_approval",
    gradingRegistry.regionalFeatureActivationPassed,
    "地区差异功能只可使用 live D1 中经不可变审核事件和内容摘要绑定的产品档案。",
    "regional_personalization",
  ),
];
const failedRegionalFeatureGates = regionalFeatureGates.filter((item) => !item.passed);

const publicLaunchGates = [
  ...g1Gates,
  gate(
    "external_100k_identity_privacy_acceptance",
    productionReadiness.publicLaunchPassed,
    "公开上线前必须在真实 Cloudflare/D1/身份环境完成 10 万容量、跨用户隔离、保留删除和运维验收。",
    "public_launch",
  ),
];
const failedPublicLaunchGates = publicLaunchGates.filter((item) => !item.passed);

const report = {
  schemaVersion: "nationwide-personalization-gap-audit-v4",
  reportDate,
  generatedAt: new Date().toISOString(),
  scope:
    "Requirements 1-6 nationwide personalization completion gate before requirement 7 (G1 mathematics)",
  gate: gateStatus,
  g1: {
    unlocked: gateStatus === "READY_FOR_G1",
    requirement: 7,
    status: gateStatus === "READY_FOR_G1" ? "UNLOCKED" : "PAUSED",
    reason:
      gateStatus === "READY_FOR_G1"
        ? "All engineering and fail-closed data-resolution gates passed. External production and regional-style activation remain separate gates."
        : `${failedG1Gates.length} G1 gate(s) failed; requirement 7 must remain paused.`,
  },
  regionalPersonalization: {
    status: failedRegionalFeatureGates.length === 0 ? "ENABLED" : "SAFE_FALLBACK_ONLY",
    enabled: failedRegionalFeatureGates.length === 0,
    gates: regionalFeatureGates,
    failedGateCount: failedRegionalFeatureGates.length,
    boundary:
      "The nationwide selector and default scoring fallback may run without regional style. A region is enabled only after its unique official paper assignment and live approved profile both pass; this report does not self-approve either.",
  },
  publicLaunch: {
    status: failedPublicLaunchGates.length === 0 ? "READY" : "BLOCKED",
    ready: failedPublicLaunchGates.length === 0,
    gates: publicLaunchGates,
    failedGateCount: failedPublicLaunchGates.length,
    boundary:
      "G1 implementation readiness is not public-launch acceptance. Real Cloudflare/D1/identity/privacy/operations evidence remains mandatory before upload.",
  },
  inputs: Object.fromEntries(
    Object.entries(inputPaths).map(([key, path]) => [key, { path, exists: exists(path) }]),
  ),
  hardGates: g1Gates,
  failedHardGateCount: failedG1Gates.length,
  checks: {
    paperMapping,
    gradingManifest,
    gradingRegistry,
    gradingResearch,
    gradingAuxiliaryResearch,
    featureFoundations,
    henanHardLocks,
    arbitraryTopicData,
    productionReadiness,
  },
  unresolvedGaps: buildUnresolvedGaps({
    paperMapping,
    gradingManifest,
    gradingRegistry,
    gradingResearch,
    gradingAuxiliaryResearch,
    henanHardLocks,
    arbitraryTopicData,
    productionReadiness,
  }),
  policyNotes: [
    "A public marking-process page is usable only as process context; it is not an item-level scoring reference or a local scoring rule.",
    "Unavailable or confidential scoring evidence is a resolved availability state when its official search boundary, reason and observation time are explicit; it is never reconstructed from third-party material.",
    "The 31-region research inventory is informational staging progress only; missing, unavailable, rejected and pending-review rows never count as approved product evidence.",
    `The ${gradingAuxiliaryResearch.recordCount}-row auxiliary inventory is informational only; internal preview approval does not change regional-personalization or public-launch gates.`,
    "Engineering tables and passing unit tests do not constitute 100,000-user production acceptance.",
    "Adaptive thresholds are demo path controls, not formal mastery or score predictions.",
  ],
};

mkdirSync(dirname(outputBase), { recursive: true });
writeFileSync(`${outputBase}.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8");
writeFileSync(`${outputBase}.md`, renderMarkdown(report), "utf8");

console.log(
  JSON.stringify(
    {
      gate: report.gate,
      g1Status: report.g1.status,
      failedHardGateCount: report.failedHardGateCount,
      publicLaunchStatus: report.publicLaunch.status,
      regionalPersonalizationStatus: report.regionalPersonalization.status,
      mapped2026MathRegions: report.checks.paperMapping.mappedProvinceLevelRegionCount,
      mappingProvenance: report.checks.paperMapping.provenanceCounts,
      gradingSources: report.checks.gradingRegistry.officialPublicMetadataSourceCount,
      gradingProvinceCoverage2026:
        report.checks.gradingRegistry.provinceLevelSourceRegionCount2026,
      gradingResearchInventoriedRegions2026:
        report.checks.gradingResearch.inventoriedProvinceLevelRegions,
      gradingResearchRecords: report.checks.gradingResearch.recordCount,
      gradingAuxiliaryResearchRecords:
        report.checks.gradingAuxiliaryResearch.recordCount,
      gradingAuxiliaryDirectRegions:
        report.checks.gradingAuxiliaryResearch.directOrMultiRegionCoverageCount,
      gradingAuxiliaryCombinedResearchRegions:
        report.checks.gradingAuxiliaryResearch
          .combinedTransparentResearchRegionCount,
      approvedProfileSeeds: report.checks.gradingRegistry.approvedProfileSeedCount,
      localSynthetic100kPassed: report.checks.productionReadiness.localSyntheticPassed,
      externalProduction100kPassed:
        report.checks.productionReadiness.externalProductionAccepted,
      henanRuntimeHardLocks: report.checks.henanHardLocks.runtimeHardLockCount,
      outputJson: relative(root, `${outputBase}.json`).replaceAll("\\", "/"),
      outputMarkdown: relative(root, `${outputBase}.md`).replaceAll("\\", "/"),
    },
    null,
    2,
  ),
);

if (gateStatus === "BLOCKED" && !allowBlocked) {
  console.error("G1 gate is BLOCKED. Requirement 7 remains paused. Use --allow-blocked only to generate the snapshot without a failing exit code.");
  process.exitCode = 2;
}

function buildFeatureChecks() {
  const migration51 = readText(inputPaths.learningGrowthMigration, "");
  const migration53 = readText(inputPaths.specializationMigration, "");
  const migration55 = readText(inputPaths.specializationGapMigration, "");
  const schema = readText(inputPaths.schema, "");
  const recordsApi = readText(inputPaths.learningRecordsApi, "");
  const growthApi = readText(inputPaths.growthApi, "");
  const growthAgent = readText(inputPaths.growthAgent, "");
  const thresholds = readText(inputPaths.adaptiveThresholdAgent, "");
  const specializationApi = readText(inputPaths.specializationApi, "");
  const specializationScoring = readText(inputPaths.specializationScoring, "");
  const specializationTopicAgent = readText(inputPaths.specializationTopicAgent, "");
  const checks = {
    learningRoundDatabase: evidenceCheck(
      exists(inputPaths.learningGrowthMigration) &&
        hasAll(migration51, ["CREATE TABLE `learning_rounds`", "CREATE TABLE `learning_round_events`"]) &&
        hasAll(schema, ["export const learningRounds", "export const learningRoundEvents"]),
      [inputPaths.learningGrowthMigration, inputPaths.schema],
      "learning_rounds and append-only round events",
    ),
    clickableRoundHistoryApi: evidenceCheck(
      exists(inputPaths.learningRecordsApi) &&
        hasAll(recordsApi, ["roundId", "selectedRound", "learningRoundEvents"]),
      [inputPaths.learningRecordsApi],
      "round list plus roundId detail contract",
    ),
    learnerGrowthDatabaseAndAgent: evidenceCheck(
      hasAll(migration51, ["CREATE TABLE `learner_growth_profiles`", "CREATE TABLE `learner_growth_analysis_runs`"]) &&
        hasAll(schema, ["export const learnerGrowthProfiles", "export const learnerGrowthAnalysisRuns"]) &&
        hasAll(growthAgent, ["analyzeLearnerGrowth", "formalMastery: false"]) &&
        growthApi.includes("analyzeLearnerGrowth"),
      [inputPaths.learningGrowthMigration, inputPaths.growthAgent, inputPaths.growthApi],
      "growth path, next-step and learning-style candidate agent",
    ),
    adaptiveThresholdAgent: evidenceCheck(
      hasAll(thresholds, [
        "deriveAdaptiveThresholdPolicy",
        "entryScoreX100: { min: 10_500; max: 12_000 }",
        "exitAccuracyBps: { min: 7_500; max: 8_800 }",
        "scored.length < 3",
        "passesAdaptiveEntry",
        "passesAdaptiveExit",
        "formalMastery: false",
      ]),
      [inputPaths.adaptiveThresholdAgent],
      "bounded 105-120 score and 75%-88% accuracy thresholds with minimum evidence",
    ),
    specializationDatabase: evidenceCheck(
      hasAll(migration53, [
        "CREATE TABLE `specialization_programs`",
        "CREATE TABLE `specialization_program_topics`",
        "CREATE TABLE `specialization_assessments`",
        "CREATE TABLE `specialization_assessment_items`",
      ]) &&
        hasAll(schema, [
          "export const specializationPrograms",
          "export const specializationProgramTopics",
          "export const specializationAssessments",
          "export const specializationAssessmentItems",
        ]),
      [inputPaths.specializationMigration, inputPaths.schema],
      "specialized path, one-or-many topics and assessment persistence",
    ),
    serverSideSpecializationJudgement: evidenceCheck(
      hasAll(specializationApi, [
        "passesAdaptiveEntry",
        "passesAdaptiveExit",
        "gradeMockSubmission",
        "db.insert(specializationPrograms)",
        "db.insert(specializationAssessments)",
      ]) &&
        hasAll(specializationScoring, ["scoreSpecializationAssessment", "strictly_greater_than"]),
      [inputPaths.specializationApi, inputPaths.specializationScoring],
      "server-derived eligibility and strict final-assessment judgement",
    ),
    specializationContentGapAgent: evidenceCheck(
      hasAll(migration55, [
        "CREATE TABLE `specialization_topic_agent_runs`",
        "CREATE TABLE `specialization_content_gaps`",
        "human_review_required",
      ]) &&
        hasAll(schema, [
          "export const specializationTopicAgentRuns",
          "export const specializationContentGaps",
        ]) &&
        hasAll(specializationTopicAgent, [
          "classifySpecializationTopic",
          "pending_classification",
          "humanReviewRequired: true",
        ]) &&
        hasAll(specializationApi, [
          "db.insert(specializationTopicAgentRuns)",
          "db.insert(specializationContentGaps)",
        ]),
      [
        inputPaths.specializationGapMigration,
        inputPaths.specializationTopicAgent,
        inputPaths.specializationApi,
      ],
      "candidate topic classification plus persisted human-review content gap queue",
    ),
  };
  return { checks };
}

function scanHenanHardLocks() {
  const roots = [
    "apps/web/app",
    "apps/web/lib",
    "apps/web/public/product",
    "apps/web/public/platform",
  ];
  const files = roots.flatMap((path) => listCodeFiles(path));
  const hardLockPatterns = [
    /\bregion\s*[!=]==?\s*["'`]河南["'`]/i,
    /\bregion\s*[:=]\s*["'`]河南["'`]/i,
    /\bDEFAULT_CONTEXT\b.*\b河南\b/i,
    /\[\s*["'`]河南["'`]\s*\]/,
    /return\s+.*\?.*["'`]河南["'`]/,
  ];
  const matches = [];
  for (const file of files) {
    const lines = readText(file, "").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (!line.includes("河南")) return;
      if (!hardLockPatterns.some((pattern) => pattern.test(line))) return;
      const nearby = lines
        .slice(Math.max(0, index - 6), Math.min(lines.length, index + 7))
        .join("\n");
      const explicitlyIsolatedDemoScope =
        /STAGE05_SPECIALIZATION_DEMO_SCOPE/.test(nearby) &&
        /fixed stage-0\.5 Demo slice|精确.*Demo|demo/i.test(nearby) &&
        /fallbackAllowed:\s*false|isStage05SpecializationDemoContext/.test(
          readText(file, ""),
        );
      if (explicitlyIsolatedDemoScope) return;
      matches.push({
        file,
        line: index + 1,
        snippet: line.trim().slice(0, 240),
      });
    });
  }
  return {
    scanRoots: roots,
    runtimeHardLockCount: matches.length,
    matches,
    exclusions:
      "Historical migrations, tests, reports, docs, generated demo data and source registries are excluded. A 河南 label inside a complete region catalog is not itself a lock.",
  };
}

function buildProductionReadiness() {
  const expectedIdentity = buildCurrentProductionEvidenceIdentity();
  const requirements = {
    capacityPlan: {
      path: "reports/production-readiness/100k-capacity-plan.json",
      acceptedStatuses: ["accepted", "passed"],
      targetField: "targetDistinctUsers",
      minimum: 100_000,
    },
    userIsolation: {
      path: "reports/production-readiness/multi-user-isolation-acceptance.json",
      acceptedStatuses: ["accepted", "passed"],
      targetField: "targetDistinctUsers",
      minimum: 100_000,
    },
    retentionAndDeletion: {
      path: "reports/production-readiness/retention-deletion-acceptance.json",
      acceptedStatuses: ["accepted", "passed"],
      targetField: "targetDistinctUsers",
      minimum: 100_000,
    },
    loadTest: {
      path: "reports/production-readiness/100k-load-test.json",
      acceptedStatuses: ["accepted", "passed"],
      targetField: "targetDistinctUsers",
      minimum: 100_000,
    },
  };
  const evidence = {};
  for (const [key, requirement] of Object.entries(requirements)) {
    const data = readJson(requirement.path, null);
    const statusPassed = data && requirement.acceptedStatuses.includes(data.status);
    const targetPassed = !requirement.targetField ||
      (Number.isFinite(data?.[requirement.targetField]) &&
        data[requirement.targetField] >= requirement.minimum);
    const identityMatches = Boolean(
      data &&
      data.evidenceVersion === expectedIdentity.evidenceVersion &&
      data.migrationCount === expectedIdentity.migrationCount &&
      data.lastMigration === expectedIdentity.lastMigration &&
      data.migrationSetSha256 === expectedIdentity.migrationSetSha256 &&
      data.harnessSha256 === expectedIdentity.harnessSha256 &&
      data.schemaSha256 === expectedIdentity.schemaSha256,
    );
    evidence[key] = {
      path: requirement.path,
      exists: data !== null,
      evidenceVersion: data?.evidenceVersion ?? null,
      runId: data?.runId ?? null,
      status: data?.status ?? null,
      evidenceScope: data?.evidenceScope ?? null,
      productionDeploymentStatus: data?.productionDeploymentStatus ?? null,
      targetDistinctUsers: data?.targetDistinctUsers ?? null,
      migrationCount: data?.migrationCount ?? null,
      lastMigration: data?.lastMigration ?? null,
      migrationSetSha256: data?.migrationSetSha256 ?? null,
      harnessSha256: data?.harnessSha256 ?? null,
      schemaSha256: data?.schemaSha256 ?? null,
      statusPassed: Boolean(statusPassed),
      targetPassed,
      identityMatches,
    };
  }

  const evidenceItems = Object.values(evidence);
  const observedRunIds = unique(
    evidenceItems.map((item) => item.runId).filter((runId) => typeof runId === "string"),
  );
  const sameRunId =
    evidenceItems.length === Object.keys(requirements).length &&
    observedRunIds.length === 1 &&
    isUuid(observedRunIds[0]) &&
    evidenceItems.every((item) => item.runId === observedRunIds[0]);

  for (const item of evidenceItems) {
    const staleReasons = [];
    if (!item.exists) staleReasons.push("missing_report");
    if (item.evidenceVersion !== expectedIdentity.evidenceVersion) {
      staleReasons.push("evidence_version_mismatch");
    }
    if (!sameRunId) staleReasons.push("reports_not_from_same_run");
    if (!item.identityMatches) staleReasons.push("current_code_digest_mismatch");
    if (item.evidenceScope !== "local_synthetic_single_process_sqlite") {
      staleReasons.push("not_local_synthetic_scope");
    }
    if (!item.statusPassed) staleReasons.push("local_check_failed");
    if (!item.targetPassed) staleReasons.push("target_below_100k");
    item.sameRunId = sameRunId;
    item.freshnessPassed =
      item.exists &&
      item.identityMatches &&
      sameRunId;
    item.localSyntheticPassed =
      item.freshnessPassed &&
      item.evidenceScope === "local_synthetic_single_process_sqlite" &&
      item.statusPassed &&
      item.targetPassed;
    item.externalProductionAccepted =
      item.localSyntheticPassed &&
      item.productionDeploymentStatus === "accepted_external_environment";
    item.productionPassed =
      item.localSyntheticPassed && item.externalProductionAccepted;
    item.staleReasons = unique(staleReasons);
  }

  const localSyntheticPassed = evidenceItems.every((item) => item.localSyntheticPassed);
  const externalProductionAccepted = evidenceItems.every(
    (item) => item.externalProductionAccepted,
  );
  const externalPreflightData = readJson(inputPaths.externalProductionPreflight, null);
  const externalVerifierText = readText(inputPaths.externalProductionVerifier, "");
  const externalPreflight = {
    path: inputPaths.externalProductionPreflight,
    verifierPath: inputPaths.externalProductionVerifier,
    verifierExists: exists(inputPaths.externalProductionVerifier),
    verifierFailClosedImplemented: hasAll(externalVerifierText, [
      "external_cloudflare",
      "remoteChecksAttempted",
      "acceptedExternalEnvironment",
    ]),
    reportExists: externalPreflightData !== null,
    schemaVersion: externalPreflightData?.schemaVersion ?? null,
    environmentScope: externalPreflightData?.environmentScope ?? null,
    remoteChecksAttempted: externalPreflightData?.remoteChecksAttempted === true,
    acceptedExternalEnvironment:
      externalPreflightData?.schemaVersion ===
        "production-readiness-external-preflight-v1" &&
      externalPreflightData?.environmentScope === "external_cloudflare" &&
      externalPreflightData?.remoteChecksAttempted === true &&
      externalPreflightData?.acceptedExternalEnvironment === true,
    status: externalPreflightData?.status ?? null,
    blockers: Array.isArray(externalPreflightData?.blockers)
      ? externalPreflightData.blockers
      : [],
  };
  return {
    targetDistinctUsers: 100_000,
    currentClaim:
      localSyntheticPassed && externalProductionAccepted
        ? "production_acceptance_complete"
        : localSyntheticPassed
          ? "local_synthetic_verified_external_pending"
          : "local_synthetic_missing_failed_or_stale",
    localSyntheticPassed,
    externalProductionAccepted,
    externalPreflight,
    evidenceSet: {
      sameRunId,
      runId: sameRunId ? observedRunIds[0] : null,
      observedRunIds,
      expectedIdentity,
    },
    evidence,
    boundary:
      "The four files are views from one local synthetic run, not four independent production acceptances. They validate implementation mechanics only when their shared run id and current migration, harness and schema digests match; public release additionally requires accepted_external_environment evidence from the real deployment architecture.",
  };
}

function buildCurrentProductionEvidenceIdentity() {
  const migrationDirectory = pathFromRoot("apps/web/drizzle");
  const migrationNames = readdirSync(migrationDirectory)
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  const migrationEntries = migrationNames.map((name) => ({
    name,
    content: readFileSync(resolve(migrationDirectory, name), "utf8"),
  }));
  return {
    evidenceVersion: "production-readiness-local-synthetic-v2",
    migrationCount: migrationNames.length,
    lastMigration: migrationNames.at(-1) ?? null,
    migrationSetSha256: sha256FileSet(migrationEntries),
    harnessSha256: sha256Hex(
      readFileSync(pathFromRoot(inputPaths.productionReadinessHarness)),
    ),
    schemaSha256: sha256Hex(readFileSync(pathFromRoot(inputPaths.schema))),
  };
}

function buildUnresolvedGaps(input) {
  const gaps = [];
  if (!input.paperMapping.officialProvenancePassed) {
    gaps.push({
      id: "GAP-PAPER-PROVENANCE-2026-MATH",
      severity: "controlled",
      blocks: ["regional_personalization_activation"],
      scope: "2026 mathematics / 31 province-level regions",
      finding: `${input.paperMapping.secondaryVerifiedRegionCount} region mappings are secondary_verified; ${input.paperMapping.officialPrimaryRegionCount} are official_primary.`,
      nextEvidence: "Continue province/exam-authority primary-source collection and human review. Until then, the strict runtime gate keeps regional style disabled and uses the national fallback.",
    });
  }
  for (const type of manifestArtifactTypes) {
    const item = input.gradingManifest.byArtifact[type];
    if (item.missingProvinceLevelRegionCount > 0) {
      gaps.push({
        id: `GAP-MANIFEST-${type.toUpperCase()}`,
        severity: "availability_boundary",
        blocks: ["regional_personalization_for_unapproved_evidence"],
        scope: `2026 ${type}`,
        finding: `${item.usableProvinceLevelRegionCount}/31 province-level regions have publicly usable evidence; ${item.unavailableCount} of 32 national-plus-region slots are explicitly unavailable. The availability ledger itself is ${input.gradingManifest.resolvedLedgerPassed ? "complete" : "incomplete"}.`,
        nextEvidence:
          type === "marking_process"
            ? "Continue official public-process collection and human review."
            : "Keep explicit unavailable/confidential status; use only lawfully public, human-approved evidence and never infer internal rubrics.",
      });
    }
  }
  if (!input.gradingRegistry.regionalFeatureActivationPassed) {
    gaps.push({
      id: "GAP-GRADING-REGISTRY-APPROVAL",
      severity: "controlled",
      blocks: ["regional_personalization_activation"],
      scope: "national and regional grading profiles",
      finding: `The formal nationwide research inventory has ${input.gradingResearch.inventoriedProvinceLevelRegions}/31 region slots and ${input.gradingResearch.recordCount} rows for information only; the independent auxiliary research ledger has ${input.gradingAuxiliaryResearch.recordCount} unique pending-review links. Candidate exact 2026 assignment evidence covers ${input.gradingResearch.candidateExact2026MathAssignmentRegions.length}/31 regions; public item-level rubric evidence covers ${input.gradingResearch.publiclyUsableItemLevelScoringRubricRegions.length}/31; live D1 queried=${input.gradingRegistry.liveDatabaseQueried}; 0059-0060 formal approval integrity=${input.gradingRegistry.approvalIntegrity.passed}. 0064 grants protected internal preview only and 0065 appends research links; neither grants product approval.`,
      nextEvidence: "In the real environment, query live D1, require matching append-only review events and bound content digests, and complete lawful academic/product review. No profile is self-approved by this audit.",
    });
  }
  if (!input.henanHardLocks.passed) {
    gaps.push({
      id: "GAP-HENAN-RUNTIME-LOCKS",
      severity: "blocking",
      blocks: ["g1", "public_launch"],
      scope: "user-facing runtime",
      finding: `${input.henanHardLocks.runtimeHardLockCount} possible 河南 hard-lock signal(s) remain.`,
      nextEvidence: "Remove or explicitly isolate fixed-slice routes; rerun this audit and product/browser acceptance.",
    });
  }
  if (!input.arbitraryTopicData.safeResolutionMechanismPassed) {
    gaps.push({
      id: "GAP-ARBITRARY-SPECIALIZATION-CONTENT",
      severity: "blocking",
      blocks: ["g1", "public_launch"],
      scope: "student-entered or AI-selected G3 mathematics topics",
      finding: input.arbitraryTopicData.gap,
      nextEvidence: "Approved topic taxonomy, content cards, layered exercises and final assessments with a visible pending-content fallback for every uncovered topic.",
    });
  } else if (!input.arbitraryTopicData.publicationReady) {
    gaps.push({
      id: "BACKLOG-SPECIALIZATION-CONTENT-REVIEW",
      severity: "content_backlog",
      blocks: ["publication_of_unapproved_topic_content"],
      scope: "G3 mathematics taxonomy and arbitrary topic candidates",
      finding: `${input.arbitraryTopicData.explicitStateCount}/${input.arbitraryTopicData.taxonomyNodeCount} taxonomy nodes have an explicit state; approved product-ready count is ${input.arbitraryTopicData.approvedProductReadyCount}. Missing content is safely queued and cannot enter the product before review.`,
      nextEvidence: "Continue topic-by-topic content acquisition, layered exercise authoring and human academic approval; this backlog does not block G1 engineering because the fail-closed queue is complete.",
    });
  }
  if (!input.productionReadiness.localSyntheticPassed) {
    gaps.push({
      id: "GAP-100K-LOCAL-ARCHITECTURE",
      severity: "blocking",
      blocks: ["g1", "public_launch"],
      scope: "100k local architecture evidence",
      finding: "The local synthetic 100k evidence is missing, failing, from different runs, or stale relative to the current migrations, harness or schema.",
      nextEvidence: [
        ...Object.values(input.productionReadiness.evidence)
          .filter((item) => !item.localSyntheticPassed)
          .map((item) => `${item.path}: ${item.staleReasons.join(",")}`),
      ],
    });
  }
  if (!input.productionReadiness.publicLaunchPassed) {
    gaps.push({
      id: "GAP-100K-EXTERNAL-PRODUCTION-ACCEPTANCE",
      severity: "blocking",
      blocks: ["public_launch"],
      scope: "future public multi-user Cloudflare/D1 service",
      finding: input.productionReadiness.externalPreflight.reportExists
        ? `External preflight status=${input.productionReadiness.externalPreflight.status ?? "unknown"}; remoteChecksAttempted=${input.productionReadiness.externalPreflight.remoteChecksAttempted}; acceptedExternalEnvironment=${input.productionReadiness.externalPreflight.acceptedExternalEnvironment}.`
        : "The fail-closed external preflight report has not been generated.",
      nextEvidence: [
        `${input.productionReadiness.externalPreflight.path}: acceptedExternalEnvironment=true only after real authenticated checks`,
        ...Object.values(input.productionReadiness.evidence)
          .filter((item) => !item.externalProductionAccepted)
          .map((item) => `${item.path}: productionDeploymentStatus=accepted_external_environment after real deployment review`),
      ],
    });
  }
  return gaps;
}

function renderMarkdown(report) {
  const statusIcon = (passed) => (passed ? "PASS" : "BLOCKED");
  const gateRows = (items) => items
    .map((item) => `| ${item.id} | ${statusIcon(item.passed)} | ${item.requirement} |`)
    .join("\n");
  const manifestRows = manifestArtifactTypes
    .map((type) => {
      const row = report.checks.gradingManifest.byArtifact[type];
      return `| ${type} | ${row.resolvedCount}/${row.rowCount} | ${row.usablePublicEvidenceCount} | ${row.unavailableCount} | ${row.usableProvinceLevelRegionCount}/31 |`;
    })
    .join("\n");
  const featureRows = Object.entries(report.checks.featureFoundations.checks)
    .map(([key, item]) => `| ${key} | ${statusIcon(item.passed)} | ${item.note} |`)
    .join("\n");
  const auxiliaryTierRows = Object.entries(
    report.checks.gradingAuxiliaryResearch.recordsBySourceTier,
  )
    .map(([tier, count]) => `| ${tier} | ${count} |`)
    .join("\n");
  const lockRows = report.checks.henanHardLocks.matches.length
    ? report.checks.henanHardLocks.matches
        .map((item) => `- \`${item.file}:${item.line}\` — \`${escapeInline(item.snippet)}\``)
        .join("\n")
    : "- 未发现运行时河南强锁信号。";
  const gapRows = report.unresolvedGaps.length
    ? report.unresolvedGaps
        .map(
          (gap) =>
            `### ${gap.id}\n\n影响：${(gap.blocks ?? []).join("、") || "信息记录"}\n\n范围：${gap.scope}\n\n现状：${gap.finding}\n\n下一证据：${Array.isArray(gap.nextEvidence) ? gap.nextEvidence.map((item) => `\`${item}\``).join("、") : gap.nextEvidence}`,
        )
        .join("\n\n")
    : "无。";
  const productionEvidenceRows = Object.values(report.checks.productionReadiness.evidence)
    .map(
      (item) =>
        `- \`${item.path}\`：本地合成=${item.localSyntheticPassed ? "PASS" : "BLOCKED"}；当前代码摘要=${item.identityMatches ? "匹配" : "不匹配"}；同次运行=${item.sameRunId ? "是" : "否"}；外部生产验收=${item.externalProductionAccepted ? "ACCEPTED" : "PENDING"}${item.staleReasons.length ? `；原因=${item.staleReasons.join(",")}` : ""}`,
    )
    .join("\n");
  const g1Summary = report.g1.unlocked
    ? "第 1–6 条的工程与安全回退门槛已经通过，可以进入第 7 条高一数学建设。"
    : `仍有 ${report.failedHardGateCount} 个 G1 门槛未通过，第 7 条继续暂停。`;
  return `# 全国个性化学习全量缺口审计（${report.reportDate}）

> **G1 gate=${report.gate}**；高一数学=${report.g1.status}；地区风格=${report.regionalPersonalization.status}；公开上线=${report.publicLaunch.status}。${g1Summary}

## 高一启动门槛

| 门槛 | 状态 | 判定口径 |
|---|---:|---|
${gateRows(report.hardGates)}

## 与高一开发分开的门槛

地区风格只有在一手卷型和 live D1 人工批准同时满足时才启用；未满足地区保持全国通用回退。公开上线还必须完成真实云环境验收。

| 门槛 | 状态 | 判定口径 |
|---|---:|---|
${gateRows(report.regionalPersonalization.gates)}
${gateRows(report.publicLaunch.gates.filter((item) => item.stage === "public_launch"))}

## 关键数值

- 2026 数学映射槽位：${report.checks.paperMapping.mappedProvinceLevelRegionCount}/31，${report.checks.paperMapping.mappingRowCount} 行，无重复=${report.checks.paperMapping.duplicateRegionCodes.length === 0 ? "是" : "否"}；当前生产映射中一手官方精确映射=${report.checks.paperMapping.officialPrimaryRegionCount}/31；另有待人工审核的一手官方精确候选=${report.checks.gradingResearch.candidateExact2026MathAssignmentRegions.length}/31（不能启用产品）。
- 地区评分安全门：只接受唯一 \`verified_official_source\` 卷型=${report.checks.paperMapping.strictRegionalAdmissionImplemented ? "PASS" : "BLOCKED"}；否则全国通用回退。
- 评卷资料 availability ledger=${report.checks.gradingManifest.resolvedLedgerPassed ? "PASS" : "BLOCKED"}；公开链接只作为流程背景，不是逐题评分细则。
- 评卷候选来源 ${report.checks.gradingRegistry.officialPublicMetadataSourceCount} 条；live D1 queried=${report.checks.gradingRegistry.liveDatabaseQueried}；产品安全门=${report.checks.gradingRegistry.mechanismPassed ? "PASS" : "BLOCKED"}；地区档案启用=${report.checks.gradingRegistry.regionalFeatureActivationPassed ? "PASS" : "PENDING"}。
- 正式全国调研主库存：${report.checks.gradingResearch.inventoriedProvinceLevelRegions}/31 地区、${report.checks.gradingResearch.recordCount} 行；逐题公开评分细则 ${report.checks.gradingResearch.publiclyUsableItemLevelScoringRubricRegions.length}/31。
- 独立地方评卷辅助研究库：累计 ${report.checks.gradingAuxiliaryResearch.recordCount} 条唯一链接（基础 ${report.checks.gradingAuxiliaryResearch.baseRecordCount}，本轮扩充 ${report.checks.gradingAuxiliaryResearch.expansionRecordCount}），直接/多地区线索 ${report.checks.gradingAuxiliaryResearch.directOrMultiRegionCoverageCount} 个地区，加上原库存湖北去重引用后研究可见 ${report.checks.gradingAuxiliaryResearch.combinedTransparentResearchRegionCount}/31；累计内部批准 ${report.checks.gradingAuxiliaryResearch.internalPreviewApprovedRecordCount}（本轮显式标记 ${report.checks.gradingAuxiliaryResearch.explicitlyStampedInternalPreviewApprovedRecordCount}），正式评分权威=${report.checks.gradingAuxiliaryResearch.formalScoringAuthorityRecordCount}，产品可用=${report.checks.gradingAuxiliaryResearch.productEligibleRecordCount}。两套账本用途不同，不得相加成一个总数。
- 任意专项主题：${report.checks.arbitraryTopicData.explicitStateCount}/${report.checks.arbitraryTopicData.taxonomyNodeCount} 个分类节点有显式状态；缺口队列=${report.checks.arbitraryTopicData.candidateQueueImplemented ? "PASS" : "BLOCKED"}；已批准可发布=${report.checks.arbitraryTopicData.approvedProductReadyCount}。
- 面向 10 万用户规模的容量：本地不同合成主体=${report.checks.productionReadiness.localSyntheticPassed ? "PASS" : "BLOCKED"}；外部预检=${report.checks.productionReadiness.externalPreflight.status ?? "未生成"}；真实环境验收=${report.checks.productionReadiness.publicLaunchPassed ? "ACCEPTED" : "PENDING"}。这不是 10 万名真人数据或公网支持证明。

## 2026 官方资料槽位

“已解析”表示每个槽位都明确为合法公开可用或经核验不可得。不可得不等于已取得资料，也不能激活地区评分风格。

| artifact | 已解析/总数 | 公开可用 | 明确不可得 | 省级公开覆盖 |
|---|---:|---:|---:|---:|
${manifestRows}

## 地方评卷辅助研究（透明统计，不启用产品）

冻结基础库存完整性=${report.checks.gradingAuxiliaryResearch.frozenInventoryIntegrityPassed ? "PASS" : "BLOCKED"}；扩充库存完整性=${report.checks.gradingAuxiliaryResearch.expansionIntegrityPassed ? "PASS" : "尚未生成"}；${report.checks.gradingAuxiliaryResearch.recordCount} 条累计记录全部 pending review=${report.checks.gradingAuxiliaryResearch.allRecordsResearchOnly ? "是" : "否"}。直接或多地区线索覆盖 ${report.checks.gradingAuxiliaryResearch.directOrMultiRegionCoverageCount} 个地区，湖北既有引用继续去重保留；商业聚合页自称的 ${report.checks.gradingAuxiliaryResearch.sourceClaimedAggregateCoverageCount} 地区不计入直接证据。内部所有者批准只允许受保护预览，不会解除教研、权利、正式评分或公网门禁。

| 来源层级 | 记录数 |
|---|---:|
${auxiliaryTierRows}

这组数据只用于继续研究和人工审核。它不会改变地区个性化的 \`${report.regionalPersonalization.status}\`，也不会改变公网上线的 \`${report.publicLaunch.status}\`。

## 已建工程基础

| 能力 | 状态 | 当前证据 |
|---|---:|---|
${featureRows}

自适应范围为进入专项 105–120 分、专项最终检测 75%–88%，证据不足 3 轮时回退 110 分/80%。它只控制学习路径，不构成正式掌握或成绩预测。

## 河南强锁扫描

${lockRows}

## 仍需继续补充但已分流的事项

${gapRows}

## 面向 10 万用户规模的容量证据

${productionEvidenceRows}

本地 runId：${report.checks.productionReadiness.evidenceSet.runId ?? "无有效共同 runId"}。外部预检：\`${report.checks.productionReadiness.externalPreflight.path}\`。

## 结论

${g1Summary} 当前不能声称地区风格已经覆盖全国，也不能公开上线；这两类门槛继续失败关闭，且不会由脚本自我批准。

重跑命令：\`node scripts/nationwide-personalization-gap-audit.mjs\`。只有 G1 门槛为 BLOCKED 时脚本才返回退出码 2；外部上线未验收不会伪装成已通过。
`;
}

function readArg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function chinaStandardDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function pathFromRoot(path) {
  return resolve(root, path);
}

function exists(path) {
  return existsSync(pathFromRoot(path));
}

function readText(path, fallback) {
  try {
    return readFileSync(pathFromRoot(path), "utf8");
  } catch {
    return fallback;
  }
}

function readJson(path, fallback) {
  try {
    return JSON.parse(readText(path, ""));
  } catch {
    return fallback;
  }
}

function readJsonl(path) {
  const text = readText(path, "");
  if (!text) throw new Error(`Required JSONL input is missing or empty: ${path}`);
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`Invalid JSONL at ${path}:${index + 1}: ${error.message}`);
      }
    });
}

function hasNoExplicitFormalOrPublicApproval(row) {
  return formalOrPublicApprovalFields.every((field) => row?.[field] !== true);
}

function hasExplicitlyClosedFormalAndPublicBoundary(row) {
  return formalOrPublicApprovalFields.every((field) => row?.[field] === false);
}

function subjectScopeContainsMath(value) {
  return String(value ?? "")
    .split("_")
    .some((part) => part === "mathematics" || part === "math");
}

function countBy(items, select) {
  return Object.fromEntries(
    [...items.reduce((map, item) => {
      const key = String(select(item));
      map.set(key, (map.get(key) ?? 0) + 1);
      return map;
    }, new Map())].sort(([left], [right]) => left.localeCompare(right)),
  );
}

function unique(items) {
  return [...new Set(items)].sort((left, right) => String(left).localeCompare(String(right)));
}

function duplicateValues(items) {
  const counts = countBy(items, (item) => item);
  return Object.entries(counts)
    .filter(([, count]) => count > 1)
    .map(([value]) => value);
}

function isPubliclyUsable(status) {
  return ["verified", "verified_link", "downloaded", "collected", "available"].includes(status);
}

function isExplicitUnavailableRow(row) {
  return (
    row?.collection_status === "unavailable" &&
    typeof row.official_url === "string" &&
    row.official_url.startsWith("http") &&
    typeof row.missing_reason === "string" &&
    row.missing_reason.trim().length >= 12 &&
    typeof row.retrieved_at === "string" &&
    row.retrieved_at.length >= 10 &&
    typeof row.access_status === "string" &&
    row.access_status.length > 0
  );
}

function isResolvedManifestRow(row) {
  return isPubliclyUsable(row?.collection_status) || isExplicitUnavailableRow(row);
}

function sqlInsertBlock(sql, table) {
  const escapedTable = table.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `INSERT\\s+INTO\\s+${"`"}?${escapedTable}${"`"}?[\\s\\S]*?;`,
    "i",
  );
  return sql.match(pattern)?.[0] ?? "";
}

function countTupleStarts(block, prefix) {
  if (!block) return 0;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (block.match(new RegExp(`\\('${escapedPrefix}`, "g")) ?? []).length;
}

function hasAll(text, tokens) {
  return tokens.every((token) => text.includes(token));
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function sha256FileSet(entries) {
  const digest = createHash("sha256");
  for (const entry of entries) {
    digest.update(entry.name, "utf8");
    digest.update("\0", "utf8");
    digest.update(String(Buffer.byteLength(entry.content, "utf8")), "utf8");
    digest.update("\0", "utf8");
    digest.update(entry.content, "utf8");
    digest.update("\0", "utf8");
  }
  return digest.digest("hex");
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    String(value ?? ""),
  );
}

function evidenceCheck(passed, paths, note) {
  return { passed: Boolean(passed), paths, note };
}

function gate(id, passed, requirement, stage = "g1") {
  return {
    id,
    stage,
    passed: Boolean(passed),
    status: passed ? "PASS" : "BLOCKED",
    requirement,
  };
}

function listCodeFiles(path) {
  const absolute = pathFromRoot(path);
  if (!existsSync(absolute)) return [];
  const output = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (["node_modules", ".next", ".wrangler"].includes(entry.name)) continue;
      const current = resolve(directory, entry.name);
      if (entry.isDirectory()) visit(current);
      else if (/\.(?:ts|tsx|js|mjs|html)$/.test(entry.name)) {
        output.push(relative(root, current).replaceAll("\\", "/"));
      }
    }
  };
  visit(absolute);
  return output;
}

function escapeInline(value) {
  return String(value).replaceAll("`", "\\`");
}
