import { and, eq, or, sql } from "drizzle-orm";

import { getDb } from "../db";
import {
  examDataPartitions,
  examPaperAssignments,
  gradingStandardProfiles,
  gradingStandardProfileSources,
  gradingStandardSources,
} from "../db/schema";
import {
  comparePublicGradingProfiles,
  parsePublicGradingProfile,
  profileMayEnterProduct,
  type GradingComparisonProfile,
  type GradingComparisonResult,
} from "./grading-comparison/agent";
import {
  assignmentCoversSubject,
  gaokaoRegion,
  type GaokaoRegionName,
} from "./exam-context";

export const GRADING_CONTEXT_PRODUCT_USE = "teaching_context_only" as const;

export interface ApprovedPublicGradingSource {
  id: string;
  title: string;
  sourceUrl: string;
  evidenceScope: string;
  rightsStatus: string;
}

export interface ProductGradingContext {
  region: GaokaoRegionName;
  regionCode: string;
  subject: string;
  examYear: number;
  gradeStage: "g1" | "g2" | "g3";
  paperRegime: string | null;
  paperRegimeVerificationStatus:
    | "verified_official_source"
    | "not_required_for_national_scope"
    | "missing_or_ambiguous_official_assignment";
  status:
    | "insufficient_approved_profiles"
    | "national_only_fallback"
    | GradingComparisonResult["status"];
  decisionStatus: "candidate";
  humanReviewRequired: true;
  formalScoring: false;
  productUse: typeof GRADING_CONTEXT_PRODUCT_USE;
  regionalStyleAvailable: boolean;
  comparison: GradingComparisonResult | null;
  approvedProfiles: {
    national: boolean;
    regional: boolean;
  };
  profiles?: {
    national: { id: string; title: string; version: string };
    regional?: { id: string; title: string; version: string };
  };
  approvedPublicSources?: ApprovedPublicGradingSource[];
  approvedPublicProcessEvidence?: {
    national: string[];
    regional: string[];
  };
  notice: string;
}

/**
 * The one product gate for grading-process context. It deliberately reads only
 * approved, product-eligible profiles whose linked public sources are all
 * approved. It never returns an item-level rubric or authorises formal scoring.
 */
export async function loadProductGradingContext(input: {
  region: GaokaoRegionName;
  subject: string;
  examYear: number;
  gradeStage: "g1" | "g2" | "g3";
}): Promise<ProductGradingContext> {
  const selectedRegion = gaokaoRegion(input.region);
  if (!selectedRegion) {
    throw new Error("unsupported gaokao region");
  }

  const db = getDb();
  const [regionalPartition] = await db
    .select({ id: examDataPartitions.id })
    .from(examDataPartitions)
    .where(
      and(
        eq(examDataPartitions.regionCode, selectedRegion.code),
        eq(examDataPartitions.status, "active"),
      ),
    )
    .limit(1);

  const assignmentRows = regionalPartition && selectedRegion.code !== "CN"
    ? await db
        .select({
          familyId: examPaperAssignments.familyId,
          subjectScope: examPaperAssignments.subject,
          verificationStatus: examPaperAssignments.verificationStatus,
        })
        .from(examPaperAssignments)
        .where(
          and(
            eq(examPaperAssignments.partitionId, regionalPartition.id),
            eq(examPaperAssignments.examYear, input.examYear),
          ),
        )
    : [];
  const officialPaperRegimes = [
    ...new Set(
      assignmentRows
        .filter(
          (assignment) =>
            assignment.verificationStatus === "verified_official_source" &&
            assignmentCoversSubject(assignment.subjectScope, input.subject),
        )
        .map((assignment) => assignment.familyId),
    ),
  ];
  const verifiedPaperRegime =
    officialPaperRegimes.length === 1 ? officialPaperRegimes[0] : null;

  const [national] = await db
    .select(profileSelection)
    .from(gradingStandardProfiles)
    .innerJoin(
      examDataPartitions,
      eq(examDataPartitions.id, gradingStandardProfiles.partitionId),
    )
    .where(
      and(
        eq(gradingStandardProfiles.scopeType, "national"),
        eq(examDataPartitions.regionCode, "CN"),
        eq(gradingStandardProfiles.examYear, input.examYear),
        or(
          eq(gradingStandardProfiles.gradeStage, input.gradeStage),
          eq(gradingStandardProfiles.gradeStage, "all"),
        ),
        eq(gradingStandardProfiles.track, "gaokao"),
        eq(gradingStandardProfiles.reviewStatus, "approved"),
        eq(gradingStandardProfiles.productEligible, true),
        or(
          eq(gradingStandardProfiles.subject, input.subject),
          eq(gradingStandardProfiles.subject, "all"),
        ),
      ),
    )
    .orderBy(
      sql`CASE WHEN ${gradingStandardProfiles.subject}=${input.subject} THEN 0 ELSE 1 END`,
      sql`CASE WHEN ${gradingStandardProfiles.gradeStage}=${input.gradeStage} THEN 0 ELSE 1 END`,
    )
    .limit(1);

  const [regional] = regionalPartition && selectedRegion.code !== "CN" && verifiedPaperRegime
    ? await db
        .select(profileSelection)
        .from(gradingStandardProfiles)
        .innerJoin(
          examDataPartitions,
          eq(examDataPartitions.id, gradingStandardProfiles.partitionId),
        )
        .where(
          and(
            eq(gradingStandardProfiles.partitionId, regionalPartition.id),
            eq(gradingStandardProfiles.scopeType, "regional"),
            eq(gradingStandardProfiles.examYear, input.examYear),
            or(
              eq(gradingStandardProfiles.gradeStage, input.gradeStage),
              eq(gradingStandardProfiles.gradeStage, "all"),
            ),
            eq(gradingStandardProfiles.track, "gaokao"),
            eq(gradingStandardProfiles.paperRegime, verifiedPaperRegime),
            eq(gradingStandardProfiles.reviewStatus, "approved"),
            eq(gradingStandardProfiles.productEligible, true),
            or(
              eq(gradingStandardProfiles.subject, input.subject),
              eq(gradingStandardProfiles.subject, "all"),
            ),
          ),
        )
        .orderBy(
          sql`CASE WHEN ${gradingStandardProfiles.subject}=${input.subject} THEN 0 ELSE 1 END`,
          sql`CASE WHEN ${gradingStandardProfiles.gradeStage}=${input.gradeStage} THEN 0 ELSE 1 END`,
        )
        .limit(1)
    : [];

  if (!national) {
    return insufficientContext(input, selectedRegion.code, verifiedPaperRegime,
      "全国公开评卷档案尚未完成人工批准；当前只使用通用安全边界，不输出任何地区正式评分规则。",
    );
  }

  const nationalSources = await readProfileSources(db, national.id);
  const nationalProfile = toAgentProfile(national, nationalSources);
  if (!profileMayEnterProduct(nationalProfile)) {
    return insufficientContext(input, selectedRegion.code, verifiedPaperRegime,
      "全国档案或其关联来源未全部批准；当前只使用通用安全边界。",
    );
  }

  const nationalEvidence = parsePublicGradingProfile(
    nationalProfile.profileJson,
  ).publicProcessFeatures;
  if (!regional) {
    return {
      ...baseContext(input, selectedRegion.code, verifiedPaperRegime),
      status: "national_only_fallback",
      regionalStyleAvailable: false,
      comparison: null,
      approvedProfiles: { national: true, regional: false },
      profiles: {
        national: {
          id: national.id,
          title: national.title,
          version: national.profileVersion,
        },
      },
      approvedPublicSources: publicSourceMetadata(nationalSources),
      approvedPublicProcessEvidence: { national: nationalEvidence, regional: [] },
      notice:
        selectedRegion.code !== "CN" && !verifiedPaperRegime
          ? "所选地区、年份和学科尚无唯一的一手官方卷型映射；仅使用已批准的全国公开流程背景，不作地区评分比较或正式判分。"
          : "所选地区没有与当前年级、学科和已核验卷型同时匹配的已批准地区档案；仅使用已批准的全国公开流程背景，不作地区评分比较或正式判分。",
    };
  }

  const regionalSources = await readProfileSources(db, regional.id);
  const regionalProfile = toAgentProfile(regional, regionalSources);
  if (!profileMayEnterProduct(regionalProfile)) {
    return {
      ...baseContext(input, selectedRegion.code, verifiedPaperRegime),
      status: "national_only_fallback",
      regionalStyleAvailable: false,
      comparison: null,
      approvedProfiles: { national: true, regional: false },
      profiles: {
        national: {
          id: national.id,
          title: national.title,
          version: national.profileVersion,
        },
      },
      approvedPublicSources: publicSourceMetadata(nationalSources),
      approvedPublicProcessEvidence: { national: nationalEvidence, regional: [] },
      notice:
        "地区档案或其关联来源未全部批准；仅使用已批准的全国公开流程背景，不作地区评分比较或正式判分。",
    };
  }

  const comparison = comparePublicGradingProfiles({
    national: nationalProfile,
    regional: regionalProfile,
  });
  const regionalEvidence = parsePublicGradingProfile(
    regionalProfile.profileJson,
  ).publicProcessFeatures;
  return {
    ...baseContext(input, selectedRegion.code, verifiedPaperRegime),
    status: comparison.status,
    regionalStyleAvailable: comparison.status === "candidate",
    comparison,
    approvedProfiles: { national: true, regional: true },
    profiles: {
      national: {
        id: national.id,
        title: national.title,
        version: national.profileVersion,
      },
      regional: {
        id: regional.id,
        title: regional.title,
        version: regional.profileVersion,
      },
    },
    approvedPublicSources: publicSourceMetadata([
      ...nationalSources,
      ...regionalSources,
    ]),
    approvedPublicProcessEvidence: {
      national: nationalEvidence,
      regional: regionalEvidence,
    },
    notice:
      "已接入经批准的公开评卷流程背景；地区差异仍是候选结论并需人工复核，只能辅助讲解与训练规划，不能用于正式逐题评分。",
  };
}

export function gradingContextForAi(context: ProductGradingContext) {
  return {
    region: context.region,
    regionCode: context.regionCode,
    subject: context.subject,
    examYear: context.examYear,
    gradeStage: context.gradeStage,
    paperRegime: context.paperRegime,
    paperRegimeVerificationStatus: context.paperRegimeVerificationStatus,
    status: context.status,
    productUse: context.productUse,
    regionalStyleAvailable: context.regionalStyleAvailable,
    formalScoring: false as const,
    humanReviewRequired: true as const,
    approvedProfiles: context.approvedProfiles,
    approvedPublicProcessEvidence:
      context.approvedPublicProcessEvidence ?? { national: [], regional: [] },
    comparison: context.comparison
      ? {
          status: context.comparison.status,
          sharedPublicEvidence: context.comparison.sharedPublicEvidence,
          nationalOnlyPublicEvidence:
            context.comparison.nationalOnlyPublicEvidence,
          regionalOnlyPublicEvidence:
            context.comparison.regionalOnlyPublicEvidence,
          unavailableEvidence: context.comparison.unavailableEvidence,
          warnings: context.comparison.warnings,
        }
      : null,
    notice: context.notice,
  };
}

export async function gradingContextContentVersion(
  context: ProductGradingContext,
) {
  const stableContext = {
    schemaVersion: "grading-context-content-v2",
    regionCode: context.regionCode,
    subject: context.subject,
    examYear: context.examYear,
    gradeStage: context.gradeStage,
    paperRegime: context.paperRegime,
    paperRegimeVerificationStatus: context.paperRegimeVerificationStatus,
    status: context.status,
    profiles: context.profiles ?? null,
    approvedPublicSources: [...(context.approvedPublicSources ?? [])]
      .map((source) => ({
        id: source.id,
        evidenceScope: source.evidenceScope,
        rightsStatus: source.rightsStatus,
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
    promptContext: gradingContextForAi(context),
  };
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(stableContext)),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `grading-context-content-v2:${context.regionCode}:${context.examYear}:${hex}`;
}

function baseContext(
  input: {
    region: GaokaoRegionName;
    subject: string;
    examYear: number;
    gradeStage: "g1" | "g2" | "g3";
  },
  regionCode: string,
  verifiedPaperRegime: string | null,
) {
  return {
    region: input.region,
    regionCode,
    subject: input.subject,
    examYear: input.examYear,
    gradeStage: input.gradeStage,
    paperRegime: regionCode === "CN" ? null : verifiedPaperRegime,
    paperRegimeVerificationStatus:
      regionCode === "CN"
        ? ("not_required_for_national_scope" as const)
        : verifiedPaperRegime
          ? ("verified_official_source" as const)
          : ("missing_or_ambiguous_official_assignment" as const),
    decisionStatus: "candidate" as const,
    humanReviewRequired: true as const,
    formalScoring: false as const,
    productUse: GRADING_CONTEXT_PRODUCT_USE,
  };
}

function insufficientContext(
  input: {
    region: GaokaoRegionName;
    subject: string;
    examYear: number;
    gradeStage: "g1" | "g2" | "g3";
  },
  regionCode: string,
  verifiedPaperRegime: string | null,
  notice: string,
): ProductGradingContext {
  return {
    ...baseContext(input, regionCode, verifiedPaperRegime),
    status: "insufficient_approved_profiles",
    regionalStyleAvailable: false,
    comparison: null,
    approvedProfiles: { national: false, regional: false },
    notice,
  };
}

const profileSelection = {
  id: gradingStandardProfiles.id,
  scopeType: gradingStandardProfiles.scopeType,
  regionCode: examDataPartitions.regionCode,
  examYear: gradingStandardProfiles.examYear,
  gradeStage: gradingStandardProfiles.gradeStage,
  track: gradingStandardProfiles.track,
  subject: gradingStandardProfiles.subject,
  paperRegime: gradingStandardProfiles.paperRegime,
  reviewStatus: gradingStandardProfiles.reviewStatus,
  productEligible: gradingStandardProfiles.productEligible,
  formalScoringEligible: gradingStandardProfiles.formalScoringEligible,
  profileVersion: gradingStandardProfiles.profileVersion,
  profileJson: gradingStandardProfiles.profileJson,
  title: gradingStandardProfiles.title,
};

type Db = ReturnType<typeof getDb>;

async function readProfileSources(db: Db, profileId: string) {
  return db
    .select({
      id: gradingStandardSources.id,
      title: gradingStandardSources.title,
      sourceUrl: gradingStandardSources.sourceUrl,
      evidenceScope: gradingStandardSources.evidenceScope,
      rightsStatus: gradingStandardSources.rightsStatus,
      sourceReviewStatus: gradingStandardSources.reviewStatus,
      linkReviewStatus: gradingStandardProfileSources.reviewStatus,
    })
    .from(gradingStandardProfileSources)
    .innerJoin(
      gradingStandardSources,
      eq(gradingStandardSources.id, gradingStandardProfileSources.sourceId),
    )
    .where(eq(gradingStandardProfileSources.profileId, profileId));
}

function publicSourceMetadata(
  sources: Awaited<ReturnType<typeof readProfileSources>>,
) {
  return sources
    .filter(
      (source) =>
        source.linkReviewStatus === "approved" &&
        source.sourceReviewStatus === "approved",
    )
    .map((source) => ({
      id: source.id,
      title: source.title,
      sourceUrl: source.sourceUrl,
      evidenceScope: source.evidenceScope,
      rightsStatus: source.rightsStatus,
    }));
}

function toAgentProfile(
  profile: {
    id: string;
    scopeType: string;
    regionCode: string;
    examYear: number;
    gradeStage: string;
    track: string;
    subject: string;
    paperRegime: string;
    reviewStatus: string;
    productEligible: boolean;
    formalScoringEligible: boolean;
    profileVersion: string;
    profileJson: string;
  },
  sources: Awaited<ReturnType<typeof readProfileSources>>,
): GradingComparisonProfile {
  return {
    id: profile.id,
    scopeType: profile.scopeType as "national" | "regional",
    regionCode: profile.regionCode,
    examYear: profile.examYear,
    subject: profile.subject,
    paperRegime: profile.paperRegime,
    reviewStatus: profile.reviewStatus,
    productEligible: profile.productEligible,
    formalScoringEligible: profile.formalScoringEligible,
    profileJson: profile.profileJson,
    sources: sources.map((source) => ({
      id: source.id,
      reviewStatus:
        source.linkReviewStatus === "approved" &&
        source.sourceReviewStatus === "approved"
          ? "approved"
          : "pending_review",
      evidenceScope: source.evidenceScope,
    })),
  };
}
