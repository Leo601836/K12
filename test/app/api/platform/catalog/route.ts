import { and, asc, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  platformBookmarks,
  platformLearningListItems,
  platformLearningLists,
  platformPublishers,
  platformResourceProgress,
  platformResources,
  profiles,
} from "../../../../db/schema";
import { jsonResponse, publicError } from "../../../../lib/http";
import {
  gradeLabel,
  PLATFORM_AVAILABILITY,
  PLATFORM_GRADES,
  PLATFORM_PUBLISHER_TYPES,
  PLATFORM_REGIONS,
  PLATFORM_RESOURCE_TYPES,
  PLATFORM_SUBJECTS,
  PLATFORM_TRACKS,
  platformResourceView,
  subjectLabel,
  trackLabel,
} from "../../../../lib/platform";
import { getOrCreateDemoSession } from "../../../../lib/session";

const validSorts = new Set(["match", "title", "recent"]);

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const profile = await db.query.profiles.findFirst({
      where: eq(profiles.sessionId, sessionContext.session.id),
    });
    if (!profile) throw new Error("Profile missing for platform session");

    const url = new URL(request.url);
    const search = readSearch(url);
    const grade = readChoice(
      url,
      "grade",
      PLATFORM_GRADES,
      profileGrade(profile.grade),
    );
    const track = readChoice(
      url,
      "track",
      PLATFORM_TRACKS,
      PLATFORM_TRACKS.has(profile.track) ? profile.track : "gaokao",
    );
    const subject = readChoice(
      url,
      "subject",
      PLATFORM_SUBJECTS,
      PLATFORM_SUBJECTS.has(profile.subject) ? profile.subject : "math",
    );
    const region = readChoice(
      url,
      "region",
      PLATFORM_REGIONS,
      profileRegion(profile.region, grade),
    );
    const source = readChoice(
      url,
      "source",
      PLATFORM_PUBLISHER_TYPES,
      "all",
    );
    const resourceType = readChoice(
      url,
      "type",
      PLATFORM_RESOURCE_TYPES,
      "all",
    );
    const availability = readChoice(
      url,
      "availability",
      PLATFORM_AVAILABILITY,
      "all",
    );
    const sort = readChoice(url, "sort", validSorts, "match", false);

    const [catalogRows, bookmarkRows, listRows, progressRows] = await Promise.all([
      db
        .select({ resource: platformResources, publisher: platformPublishers })
        .from(platformResources)
        .innerJoin(
          platformPublishers,
          eq(platformPublishers.id, platformResources.publisherId),
        )
        .where(
          and(
            eq(platformResources.reviewStatus, "published"),
            eq(platformPublishers.status, "active"),
          ),
        )
        .orderBy(asc(platformResources.sortOrder), asc(platformResources.title)),
      db
        .select({ resourceId: platformBookmarks.resourceId })
        .from(platformBookmarks)
        .where(eq(platformBookmarks.sessionId, sessionContext.session.id)),
      db
        .select()
        .from(platformLearningLists)
        .where(
          and(
            eq(platformLearningLists.sessionId, sessionContext.session.id),
            eq(platformLearningLists.isDefault, true),
          ),
        )
        .limit(1),
      db
        .select({
          resourceId: platformResourceProgress.resourceId,
          status: platformResourceProgress.status,
          lastOpenedAt: platformResourceProgress.lastOpenedAt,
        })
        .from(platformResourceProgress)
        .where(eq(platformResourceProgress.sessionId, sessionContext.session.id))
        .orderBy(desc(platformResourceProgress.lastOpenedAt)),
    ]);

    const activeList = listRows[0] ?? null;
    const listItems = activeList
      ? await db
          .select({
            resourceId: platformLearningListItems.resourceId,
            position: platformLearningListItems.position,
          })
          .from(platformLearningListItems)
          .where(eq(platformLearningListItems.listId, activeList.id))
          .orderBy(
            asc(platformLearningListItems.position),
            asc(platformLearningListItems.createdAt),
          )
      : [];

    const bookmarkIds = new Set(bookmarkRows.map((row) => row.resourceId));
    const progressByResource = new Map(
      progressRows.map((row) => [row.resourceId, row]),
    );
    const sourceCounts = Object.fromEntries(
      [
        "self_owned",
        "institution",
        "creator",
        "video_platform",
        "course_company",
      ].map((key) => [key, 0]),
    ) as Record<string, number>;

    const allResources = catalogRows.map(({ resource, publisher }) => {
      sourceCounts[publisher.publisherType] =
        (sourceCounts[publisher.publisherType] ?? 0) + 1;
      return platformResourceView(resource, publisher);
    });

    const normalizedSearch = search.toLocaleLowerCase("zh-CN");
    const filtered = allResources.filter((resource) => {
      if (grade !== "all" && resource.grade !== grade) return false;
      if (track !== "all" && resource.track !== track) return false;
      if (subject !== "all" && resource.subject !== subject) return false;
      if (
        region !== "all" &&
        resource.region !== region &&
        resource.region !== "全国通用"
      ) {
        return false;
      }
      if (source !== "all" && resource.source.type !== source) return false;
      if (resourceType !== "all" && resource.resourceType !== resourceType) {
        return false;
      }
      if (availability !== "all" && resource.availability !== availability) {
        return false;
      }
      if (!normalizedSearch) return true;
      return [
        resource.title,
        resource.summary,
        resource.examScope,
        resource.learningOutcome,
        resource.source.name,
        ...resource.tags,
      ]
        .join(" ")
        .toLocaleLowerCase("zh-CN")
        .includes(normalizedSearch);
    });

    const context = { grade, track, subject, region };
    filtered.sort((left, right) => {
      if (sort === "title") return left.title.localeCompare(right.title, "zh-CN");
      if (sort === "recent") return right.version.localeCompare(left.version);
      const difference =
        recommendationScore(right, context, progressByResource, bookmarkIds) -
        recommendationScore(left, context, progressByResource, bookmarkIds);
      return difference || left.title.localeCompare(right.title, "zh-CN");
    });

    const recommendations = allResources
      .filter(
        (resource) =>
          matchesRecommendationContext(resource, context) &&
          (source === "all" || resource.source.type === source),
      )
      .sort(
        (left, right) =>
          recommendationScore(right, context, progressByResource, bookmarkIds) -
            recommendationScore(left, context, progressByResource, bookmarkIds) ||
          left.title.localeCompare(right.title, "zh-CN"),
      )
      .slice(0, 3)
      .map((resource) => ({
        ...resource,
        recommendationReason: recommendationReason(
          resource,
          context,
          progressByResource.has(resource.id),
        ),
      }));

    const selfOwnedRecommendations =
      source !== "all" && source !== "self_owned"
        ? []
        : allResources
            .filter(
              (resource) =>
                resource.source.type === "self_owned" &&
                matchesRecommendationContext(resource, context),
            )
            .sort(
              (left, right) =>
                recommendationScore(
                  right,
                  context,
                  progressByResource,
                  bookmarkIds,
                ) -
                  recommendationScore(
                    left,
                    context,
                    progressByResource,
                    bookmarkIds,
                  ) || left.title.localeCompare(right.title, "zh-CN"),
            )
            .slice(0, 3)
            .map((resource) => ({
              ...resource,
              recommendationReason: recommendationReason(
                resource,
                context,
                progressByResource.has(resource.id),
              ),
            }));

    return jsonResponse(
      {
        query: {
          q: search,
          grade,
          track,
          subject,
          region,
          source,
          type: resourceType,
          availability,
          sort,
        },
        profile: {
          grade: profileGrade(profile.grade),
          track: profile.track,
          subject: profile.subject,
          region: profileRegion(profile.region, profileGrade(profile.grade)),
        },
        meta: { total: allResources.length, filtered: filtered.length },
        sourceCounts,
        resources: filtered,
        recommendations,
        selfOwnedRecommendations,
        state: {
          bookmarkIds: [...bookmarkIds],
          learningList: {
            id: activeList?.id ?? null,
            name: activeList?.name ?? "我的学习单",
            items: listItems,
          },
          progress: progressRows.map((row) => ({
            resourceId: row.resourceId,
            status: row.status,
            lastOpenedAt: row.lastOpenedAt.toISOString(),
          })),
        },
        disclosure:
          "当前平台 Demo 仅开放智胜高中AI自营入口。机构、博主、视频平台与网课公司尚未入驻，相关筛选入口不代表合作、授权或推荐。",
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    if (error instanceof PlatformQueryError) {
      return jsonResponse({ error: error.message }, { status: 400 });
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function readSearch(url: URL) {
  const value = (url.searchParams.get("q") ?? "").trim().normalize("NFKC");
  if (value.length > 80) throw new PlatformQueryError("搜索内容不能超过 80 个字符");
  return value;
}

function readChoice(
  url: URL,
  name: string,
  values: Set<string>,
  fallback: string,
  allowAll = true,
) {
  const value = url.searchParams.get(name) ?? fallback;
  if ((allowAll && value === "all") || values.has(value)) return value;
  throw new PlatformQueryError(`${name} 筛选值无效`);
}

function profileGrade(value: string) {
  return { 高一: "g1", 高二: "g2", 高三: "g3" }[value] ?? "g3";
}

function profileRegion(value: string, grade: string) {
  if (PLATFORM_REGIONS.has(value)) return value;
  return grade === "g3" ? "河南" : "全国通用";
}

function recommendationScore(
  resource: ReturnType<typeof platformResourceView>,
  context: { grade: string; track: string; subject: string; region: string },
  progressByResource: Map<string, unknown>,
  bookmarkIds: Set<string>,
) {
  let score = resource.availability === "available" ? 4 : 0;
  // Self-owned supply is the platform's first-party default, but this small
  // tie-break never lets a preview outrank a genuinely available service.
  if (resource.source.type === "self_owned") score += 1;
  if (context.grade !== "all" && resource.grade === context.grade) score += 8;
  if (context.track !== "all" && resource.track === context.track) score += 7;
  if (context.subject !== "all" && resource.subject === context.subject) score += 5;
  if (context.region !== "all") {
    if (resource.region === context.region) score += 4;
    else if (resource.region === "全国通用") score += 2;
  }
  if (progressByResource.has(resource.id)) score += 12;
  if (bookmarkIds.has(resource.id)) score += 2;
  return score;
}

function matchesRecommendationContext(
  resource: ReturnType<typeof platformResourceView>,
  context: { grade: string; track: string; subject: string; region: string },
) {
  if (context.grade !== "all" && resource.grade !== context.grade) return false;
  if (context.track !== "all" && resource.track !== context.track) return false;
  if (context.subject !== "all" && resource.subject !== context.subject) {
    return false;
  }
  if (
    context.region !== "all" &&
    resource.region !== context.region &&
    resource.region !== "全国通用"
  ) {
    return false;
  }
  return true;
}

function recommendationReason(
  resource: ReturnType<typeof platformResourceView>,
  context: { grade: string; track: string; subject: string; region: string },
  hasProgress: boolean,
) {
  if (hasProgress) return "你已真实打开过该服务，可以从上次入口继续。";
  const parts = [
    gradeLabel(resource.grade),
    trackLabel(resource.track),
    subjectLabel(resource.subject),
    resource.region === "全国通用" && context.region !== "all"
      ? `${resource.region}（适用于${context.region}）`
      : resource.region,
  ];
  const selectedDimensions = [
    context.grade !== "all" ? gradeLabel(context.grade) : null,
    context.track !== "all" ? trackLabel(context.track) : null,
    context.subject !== "all" ? subjectLabel(context.subject) : null,
    context.region !== "all" ? context.region : null,
  ].filter(Boolean);
  if (selectedDimensions.length === 0) {
    return `该服务实际标注为 ${parts.join(" · ")}；当前未限定具体学习场景，平台仅展示公开目录，不据此推断适合度或薄弱点。`;
  }
  return `该服务实际标注为 ${parts.join(" · ")}，符合你已选择的 ${selectedDimensions.join(" · ")} 条件；平台没有据此推断薄弱点。`;
}

class PlatformQueryError extends Error {}
