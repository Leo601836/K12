import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  methodologyContentItems,
  methodologyContentMethodLinks,
  methodologyContentObservations,
  methodologyContentTopicLinks,
  methodologyCreators,
  methodologyMethods,
  methodologyMethodLinkReviewEvents,
  methodologyMetricSnapshots,
  methodologyQualityAssessments,
  methodologyTopicLinkReviewEvents,
  methodologyTopics,
} from "../../../../db/schema";
import { jsonResponse, publicError, RequestBodyError } from "../../../../lib/http";
import { METHODOLOGY_PLATFORMS, METHODOLOGY_SUBJECTS } from "../../../../lib/methodology";

const contentTypes = new Set(["video", "post"]);
const reviewStatuses = new Set(["approved"]);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const platform = readChoice(url, "platform", METHODOLOGY_PLATFORMS);
    const subject = readChoice(url, "subject", METHODOLOGY_SUBJECTS);
    const contentType = readChoice(url, "type", contentTypes);
    const review = readChoice(url, "review", reviewStatuses) ?? "approved";
    const creator = readOptional(url, "creator", 160);
    const topic = readOptional(url, "topic", 160);
    const publishedFrom = readDate(url, "publishedFrom");
    const publishedTo = readDate(url, "publishedTo");
    const limit = readLimit(url);
    if (publishedFrom && publishedTo && publishedFrom > publishedTo) {
      return jsonResponse({ error: "发布时间范围无效" }, { status: 400 });
    }

    const db = getDb();
    const rows = await db
      .select({ content: methodologyContentItems, creator: methodologyCreators })
      .from(methodologyContentItems)
      .leftJoin(
        methodologyCreators,
        eq(methodologyCreators.id, methodologyContentItems.creatorId),
      )
      .where(and(
        platform ? eq(methodologyContentItems.platform, platform) : undefined,
        contentType ? eq(methodologyContentItems.contentType, contentType) : undefined,
        creator ? eq(methodologyContentItems.creatorId, creator) : undefined,
        eq(methodologyContentItems.recommendationStatus, review),
        sql`EXISTS (
          SELECT 1
          FROM methodology_quality_assessments AS public_assessment
          WHERE public_assessment.content_id=${methodologyContentItems.id}
            AND public_assessment.id=(
              SELECT latest_public_assessment.id
              FROM methodology_quality_assessments AS latest_public_assessment
              WHERE latest_public_assessment.content_id=${methodologyContentItems.id}
              ORDER BY latest_public_assessment.assessed_at DESC, latest_public_assessment.id DESC
              LIMIT 1
            )
            AND public_assessment.review_status='approved'
        )`,
        publishedFrom ? gte(methodologyContentItems.publishedAt, publishedFrom) : undefined,
        publishedTo ? lte(methodologyContentItems.publishedAt, publishedTo) : undefined,
        subject ? sql`EXISTS (
          SELECT 1
          FROM methodology_content_observations AS filter_observation
          INNER JOIN methodology_content_topic_links AS filter_link
            ON filter_link.observation_id=filter_observation.id
          INNER JOIN methodology_topics AS filter_topic
            ON filter_topic.id=filter_link.topic_id
          WHERE filter_observation.content_id=${methodologyContentItems.id}
            AND filter_observation.id=(
              SELECT latest_filter_observation.id
              FROM methodology_content_observations AS latest_filter_observation
              WHERE latest_filter_observation.content_id=${methodologyContentItems.id}
              ORDER BY latest_filter_observation.observed_at DESC, latest_filter_observation.id DESC
              LIMIT 1
            )
            AND filter_topic.subject=${subject}
            AND (
              SELECT filter_review.decision
              FROM methodology_topic_link_review_events AS filter_review
              WHERE filter_review.observation_id=filter_link.observation_id
                AND filter_review.topic_id=filter_link.topic_id
                AND filter_review.relation_type=filter_link.relation_type
              ORDER BY filter_review.decided_at DESC, filter_review.id DESC
              LIMIT 1
            )='approved'
        )` : undefined,
        topic ? sql`EXISTS (
          SELECT 1
          FROM methodology_content_observations AS topic_observation
          INNER JOIN methodology_content_topic_links AS topic_link
            ON topic_link.observation_id=topic_observation.id
          INNER JOIN methodology_topics AS topic_record
            ON topic_record.id=topic_link.topic_id
          WHERE topic_observation.content_id=${methodologyContentItems.id}
            AND topic_observation.id=(
              SELECT latest_topic_observation.id
              FROM methodology_content_observations AS latest_topic_observation
              WHERE latest_topic_observation.content_id=${methodologyContentItems.id}
              ORDER BY latest_topic_observation.observed_at DESC, latest_topic_observation.id DESC
              LIMIT 1
            )
            AND (topic_record.id=${topic} OR topic_record.title=${topic})
            AND (
              SELECT topic_review.decision
              FROM methodology_topic_link_review_events AS topic_review
              WHERE topic_review.observation_id=topic_link.observation_id
                AND topic_review.topic_id=topic_link.topic_id
                AND topic_review.relation_type=topic_link.relation_type
              ORDER BY topic_review.decided_at DESC, topic_review.id DESC
              LIMIT 1
            )='approved'
        )` : undefined,
      ))
      .orderBy(desc(methodologyContentItems.publishedAt), desc(methodologyContentItems.lastSeenAt))
      .limit(limit);

    const contentIds = rows.map(({ content }) => content.id);
    if (contentIds.length === 0) {
      return jsonResponse({
        scope: methodologyScope(),
        meta: { returned: 0, limit },
        stats: { byPlatform: {}, bySubject: {}, pendingReview: 0, approved: 0 },
        items: [],
      });
    }

    const [metricRows, assessmentRows, topicRows, methodRows] = await Promise.all([
      db.select().from(methodologyMetricSnapshots)
        .where(and(
          inArray(methodologyMetricSnapshots.contentId, contentIds),
          sql`${methodologyMetricSnapshots.id} = (
            SELECT latest_metric.id
            FROM methodology_metric_snapshots AS latest_metric
            WHERE latest_metric.content_id=${methodologyMetricSnapshots.contentId}
            ORDER BY latest_metric.observed_at DESC, latest_metric.id DESC
            LIMIT 1
          )`,
        )),
      db.select().from(methodologyQualityAssessments)
        .where(and(
          inArray(methodologyQualityAssessments.contentId, contentIds),
          sql`${methodologyQualityAssessments.id} = (
            SELECT latest_assessment.id
            FROM methodology_quality_assessments AS latest_assessment
            WHERE latest_assessment.content_id=${methodologyQualityAssessments.contentId}
            ORDER BY latest_assessment.assessed_at DESC, latest_assessment.id DESC
            LIMIT 1
          )`,
        )),
      db.select({
        contentId: methodologyContentObservations.contentId,
        topic: methodologyTopics,
        relationType: methodologyContentTopicLinks.relationType,
        confidenceBps: methodologyContentTopicLinks.confidenceBps,
        reviewStatus: methodologyContentTopicLinks.reviewStatus,
        isPrimary: methodologyContentTopicLinks.isPrimary,
      })
        .from(methodologyContentTopicLinks)
        .innerJoin(
          methodologyContentObservations,
          eq(methodologyContentObservations.id, methodologyContentTopicLinks.observationId),
        )
        .innerJoin(
          methodologyTopics,
          eq(methodologyTopics.id, methodologyContentTopicLinks.topicId),
        )
        .where(and(
          inArray(methodologyContentObservations.contentId, contentIds),
          latestObservationOnly(),
          sql`(
            SELECT latest_topic_review.decision
            FROM ${methodologyTopicLinkReviewEvents} AS latest_topic_review
            WHERE latest_topic_review.observation_id=${methodologyContentTopicLinks.observationId}
              AND latest_topic_review.topic_id=${methodologyContentTopicLinks.topicId}
              AND latest_topic_review.relation_type=${methodologyContentTopicLinks.relationType}
            ORDER BY latest_topic_review.decided_at DESC, latest_topic_review.id DESC
            LIMIT 1
          )='approved'`,
        )),
      db.select({
        contentId: methodologyContentObservations.contentId,
        method: methodologyMethods,
        confidenceBps: methodologyContentMethodLinks.confidenceBps,
        reviewStatus: methodologyContentMethodLinks.reviewStatus,
      })
        .from(methodologyContentMethodLinks)
        .innerJoin(
          methodologyContentObservations,
          eq(methodologyContentObservations.id, methodologyContentMethodLinks.observationId),
        )
        .innerJoin(
          methodologyMethods,
          eq(methodologyMethods.id, methodologyContentMethodLinks.methodId),
        )
        .where(and(
          inArray(methodologyContentObservations.contentId, contentIds),
          latestObservationOnly(),
          sql`(
            SELECT latest_method_review.decision
            FROM ${methodologyMethodLinkReviewEvents} AS latest_method_review
            WHERE latest_method_review.observation_id=${methodologyContentMethodLinks.observationId}
              AND latest_method_review.method_id=${methodologyContentMethodLinks.methodId}
            ORDER BY latest_method_review.decided_at DESC, latest_method_review.id DESC
            LIMIT 1
          )='approved'`,
        )),
    ]);

    const latestMetric = firstBy(metricRows, (row) => row.contentId);
    const latestAssessment = firstBy(assessmentRows, (row) => row.contentId);
    const topicsByContent = groupBy(topicRows, (row) => row.contentId);
    const methodsByContent = groupBy(methodRows, (row) => row.contentId);
    const items = rows.map(({ content, creator: publicCreator }) => ({
      id: content.id,
      platform: content.platform,
      nativeContentId: content.nativeContentId,
      contentType: content.contentType,
      canonicalUrl: content.canonicalUrl,
      title: content.title,
      summary: content.summary,
      publishedAt: content.publishedAt,
      datePrecision: content.datePrecision,
      durationSeconds: content.durationSeconds,
      creator: publicCreator ? {
        id: publicCreator.id,
        displayName: publicCreator.displayName,
        profileUrl: publicCreator.profileUrl,
        verificationStatus: publicCreator.verificationStatus,
      } : null,
      rights: {
        class: content.rightsClass,
        permissions: safeStringArray(content.rightsPermissionsJson),
      },
      accessStatus: content.accessStatus,
      review: {
        metadata: content.metadataReviewStatus,
        teaching: content.contentReviewStatus,
        recommendation: content.recommendationStatus,
      },
      metrics: metricView(latestMetric.get(content.id)),
      quality: qualityView(latestAssessment.get(content.id)),
      topics: (topicsByContent.get(content.id) ?? []).map((row) => ({
        id: row.topic.id,
        parentId: row.topic.parentId,
        subject: row.topic.subject,
        grade: row.topic.grade,
        title: row.topic.title,
        relationType: row.relationType,
        confidenceBps: row.confidenceBps,
        reviewStatus: row.reviewStatus,
        isPrimary: row.isPrimary,
      })),
      methods: (methodsByContent.get(content.id) ?? []).map((row) => ({
        id: row.method.id,
        key: row.method.methodKey,
        category: row.method.category,
        name: row.method.name,
        summary: row.method.summary,
        confidenceBps: row.confidenceBps,
        reviewStatus: row.reviewStatus,
      })),
    }));

    return jsonResponse({
      scope: methodologyScope(),
      meta: { returned: items.length, limit },
      stats: summarize(items),
      items,
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function methodologyScope() {
  return {
    matrixVersion: "methodology-matrix-v1",
    windowFrom: "2023-07-22",
    initialSnapshotThrough: "2026-07-22",
    retention: "fixed_start_append_only",
    exhaustive: false,
  };
}

function summarize(items: Array<{
  platform: string;
  review: { recommendation: string };
  topics: Array<{ subject: string }>;
}>) {
  const byPlatform: Record<string, number> = {};
  const bySubject: Record<string, number> = {};
  for (const item of items) {
    byPlatform[item.platform] = (byPlatform[item.platform] ?? 0) + 1;
    for (const subject of new Set(item.topics.map((topic) => topic.subject))) {
      bySubject[subject] = (bySubject[subject] ?? 0) + 1;
    }
  }
  return {
    byPlatform,
    bySubject,
    pendingReview: items.filter((item) => item.review.recommendation === "pending_review").length,
    approved: items.filter((item) => item.review.recommendation === "approved").length,
  };
}

function metricView(metric: typeof methodologyMetricSnapshots.$inferSelect | undefined) {
  if (!metric) return null;
  return {
    observedAt: metric.observedAt,
    viewCount: metric.viewCount,
    likeCount: metric.likeCount,
    favoriteCount: metric.favoriteCount,
    commentCount: metric.commentCount,
    shareCount: metric.shareCount,
    coinCount: metric.coinCount,
    danmakuCount: metric.danmakuCount,
    feedbackSampleSize: metric.feedbackSampleSize,
    sourceSurface: metric.sourceSurface,
  };
}

function qualityView(assessment: typeof methodologyQualityAssessments.$inferSelect | undefined) {
  if (!assessment) return null;
  return {
    assessedAt: assessment.assessedAt,
    assessmentVersion: assessment.assessmentVersion,
    popularityScoreBps: assessment.popularityScoreBps,
    feedbackScoreBps: assessment.feedbackScoreBps,
    academicScoreBps: assessment.academicScoreBps,
    methodologyScoreBps: assessment.methodologyScoreBps,
    recencyScoreBps: assessment.recencyScoreBps,
    evidenceConfidenceBps: assessment.evidenceConfidenceBps,
    riskPenaltyBps: assessment.riskPenaltyBps,
    totalScoreBps: assessment.totalScoreBps,
    ratingTier: assessment.ratingTier,
    reviewStatus: assessment.reviewStatus,
  };
}

function firstBy<T>(rows: T[], keyFor: (row: T) => string) {
  const result = new Map<string, T>();
  for (const row of rows) {
    const key = keyFor(row);
    if (!result.has(key)) result.set(key, row);
  }
  return result;
}

function groupBy<T>(rows: T[], keyFor: (row: T) => string) {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyFor(row);
    result.set(key, [...(result.get(key) ?? []), row]);
  }
  return result;
}

function latestObservationOnly() {
  return sql`${methodologyContentObservations.id} = (
    SELECT latest_observation.id
    FROM methodology_content_observations AS latest_observation
    WHERE latest_observation.content_id=${methodologyContentObservations.contentId}
    ORDER BY latest_observation.observed_at DESC, latest_observation.id DESC
    LIMIT 1
  )`;
}

function safeStringArray(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function readOptional(url: URL, name: string, maxLength: number) {
  const value = (url.searchParams.get(name) ?? "").trim();
  if (!value) return null;
  if (value.length > maxLength) throw new RequestBodyError(`${name} 过长`, 400);
  return value;
}

function readChoice(url: URL, name: string, choices: Set<string>) {
  const value = readOptional(url, name, 40);
  if (!value) return null;
  if (!choices.has(value)) throw new RequestBodyError(`${name} 无效`, 400);
  return value;
}

function readDate(url: URL, name: string) {
  const value = readOptional(url, name, 40);
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T${name === "publishedTo" ? "23:59:59.999" : "00:00:00.000"}+08:00`
    : value;
  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) throw new RequestBodyError(`${name} 无效`, 400);
  return date;
}

function readLimit(url: URL) {
  const value = Number(url.searchParams.get("limit") ?? 50);
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new RequestBodyError("limit 无效", 400);
  }
  return value;
}
