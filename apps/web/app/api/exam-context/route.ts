import { and, eq } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  examDataPartitions,
  examPaperAssignments,
  examPaperFamilies,
  examSourceDocuments,
} from "../../../db/schema";
import {
  assignmentCoversSubject,
  GAOKAO_REGIONS,
  GAOKAO_REGION_NAMES,
  gaokaoRegion,
  isVerifiedPaperAssignment,
  resolveExamContext,
  type GaokaoRegionName,
} from "../../../lib/exam-context";
import { jsonResponse, publicError, RequestBodyError } from "../../../lib/http";

const supportedSubjects = new Set([
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
]);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const region = url.searchParams.get("region") ?? "全国通用";
    const subject = url.searchParams.get("subject") ?? "math";
    const examYear = Number(url.searchParams.get("examYear") ?? "2026");
    if (!GAOKAO_REGION_NAMES.has(region as GaokaoRegionName)) {
      throw new RequestBodyError("地区无效。", 400);
    }
    if (!supportedSubjects.has(subject)) {
      throw new RequestBodyError("学科无效。", 400);
    }
    if (!Number.isSafeInteger(examYear) || examYear < 2012 || examYear > 2100) {
      throw new RequestBodyError("考试年份无效。", 400);
    }

    const selectedRegion = gaokaoRegion(region)!;
    const db = getDb();
    const [partition] = await db
      .select({ id: examDataPartitions.id })
      .from(examDataPartitions)
      .where(
        and(
          eq(examDataPartitions.regionCode, selectedRegion.code),
          eq(examDataPartitions.status, "active"),
        ),
      )
      .limit(1);
    const rows = partition
      ? await db
          .select({
            familyId: examPaperFamilies.id,
            familyName: examPaperFamilies.officialName,
            subjectScope: examPaperAssignments.subject,
            verificationStatus: examPaperAssignments.verificationStatus,
            sourceTitle: examSourceDocuments.title,
            sourceUrl: examSourceDocuments.sourceUrl,
          })
          .from(examPaperAssignments)
          .innerJoin(
            examPaperFamilies,
            eq(examPaperFamilies.id, examPaperAssignments.familyId),
          )
          .leftJoin(
            examSourceDocuments,
            eq(examSourceDocuments.id, examPaperAssignments.sourceDocumentId),
          )
          .where(
            and(
              eq(examPaperAssignments.partitionId, partition.id),
              eq(examPaperAssignments.examYear, examYear),
            ),
          )
      : [];
    const matchingRows = rows.filter(
      (row) =>
        assignmentCoversSubject(row.subjectScope, subject) &&
        isVerifiedPaperAssignment(row.verificationStatus),
    );
    const matchingFamilies = new Set(matchingRows.map((row) => row.familyId));
    const assignment = matchingFamilies.size === 1
      ? [...matchingRows].sort(
          (left, right) =>
            assignmentVerificationPriority(right.verificationStatus) -
            assignmentVerificationPriority(left.verificationStatus),
        )[0]
      : null;
    return jsonResponse({
      regions: GAOKAO_REGIONS,
      context: resolveExamContext({
        region: region as GaokaoRegionName,
        subject,
        examYear,
        assignment,
      }),
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function assignmentVerificationPriority(status: string) {
  if (status === "verified_official_source") return 3;
  if (status === "verified_multi_source") return 2;
  if (status === "verified") return 1;
  return 0;
}
