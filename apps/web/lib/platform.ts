import { platformPublishers, platformResources } from "../db/schema";

type PlatformResource = typeof platformResources.$inferSelect;
type PlatformPublisher = typeof platformPublishers.$inferSelect;

export const PLATFORM_GRADES = new Set(["g1", "g2", "g3"]);
export const PLATFORM_TRACKS = new Set([
  "gaokao",
  "qiangji",
  "competition",
]);
export const PLATFORM_SUBJECTS = new Set([
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
  "informatics",
]);
export const PLATFORM_REGIONS = new Set([
  "全国通用",
  "河南",
  "北京",
  "上海",
  "天津",
  "浙江",
  "山东",
  "广东",
  "江苏",
  "四川",
  "其他地区",
]);
export const PLATFORM_PUBLISHER_TYPES = new Set([
  "self_owned",
  "institution",
  "creator",
  "video_platform",
  "course_company",
]);
export const PLATFORM_RESOURCE_TYPES = new Set([
  "product",
  "course",
  "video",
  "article",
  "material",
  "practice_set",
  "live_course",
]);
export const PLATFORM_AVAILABILITY = new Set([
  "available",
  "preview",
  "pending_onboarding",
]);

export function platformResourceView(
  resource: PlatformResource,
  publisher: PlatformPublisher,
) {
  return {
    id: resource.id,
    slug: resource.slug,
    title: resource.title,
    summary: resource.summary,
    resourceType: resource.resourceType,
    grade: resource.grade,
    track: resource.track,
    subject: resource.subject,
    region: resource.region,
    examScope: resource.examScope,
    learningOutcome: resource.learningOutcome,
    prerequisites: resource.prerequisites,
    outline: safeStringArray(resource.outlineJson),
    tags: safeStringArray(resource.tagsJson),
    availability: resource.availability,
    accessPath: safeInternalProductPath(resource.accessPath),
    version:
      resource.version === "platform-demo-v1"
        ? "platform-catalog-v1"
        : resource.version,
    source: {
      id: publisher.id,
      slug: publisher.slug,
      name: publisher.name,
      type: publisher.publisherType,
      relationshipStatus: publisher.relationshipStatus,
      description: publisher.description,
    },
  };
}

export function safeInternalProductPath(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value, "https://platform.local");
    if (url.origin !== "https://platform.local" || url.pathname !== "/product/") {
      return null;
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function safeStringArray(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.slice(0, 160))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function gradeLabel(value: string) {
  return { g1: "高一", g2: "高二", g3: "高三" }[value] ?? value;
}

export function trackLabel(value: string) {
  return {
    gaokao: "普通高考",
    qiangji: "强基计划",
    competition: "学科竞赛",
  }[value] ?? value;
}

export function subjectLabel(value: string) {
  return {
    math: "数学",
    chinese: "语文",
    english: "英语",
    physics: "物理",
    chemistry: "化学",
    biology: "生物",
    history: "历史",
    geography: "地理",
    politics: "思想政治",
    informatics: "信息学",
  }[value] ?? value;
}
