import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  platformPublishers,
  platformResources,
  platformServiceRequests,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  PLATFORM_GRADES,
  PLATFORM_REGIONS,
  PLATFORM_SUBJECTS,
  PLATFORM_TRACKS,
  platformResourceView,
} from "../../../../lib/platform";
import { getOrCreateDemoSession } from "../../../../lib/session";

const REQUEST_TYPES = new Set([
  "paper_diagnosis",
  "knowledge_help",
  "score_goal",
  "qiangji_preparation",
  "competition_training",
  "find_provider",
]);

const DEFAULT_OUTCOMES: Record<string, string> = {
  paper_diagnosis: "从一份真实作答证据中找到失分原因并形成补弱任务",
  knowledge_help: "听懂一个知识点并通过针对性练习验证掌握",
  score_goal: "把目标分数拆解为可执行、可复测的学习计划",
  qiangji_preparation: "形成高考底盘与强基能力要求之间的差距清单",
  competition_training: "完成理论、方法、作业和题目回归的训练闭环",
  find_provider: "找到适合当前年级、赛道、学科和地区的教育服务",
};

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const rows = await getDb()
      .select({
        serviceRequest: platformServiceRequests,
        resource: platformResources,
        publisher: platformPublishers,
      })
      .from(platformServiceRequests)
      .leftJoin(
        platformResources,
        eq(platformResources.id, platformServiceRequests.matchedResourceId),
      )
      .leftJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(eq(platformServiceRequests.sessionId, sessionContext.session.id))
      .orderBy(desc(platformServiceRequests.createdAt))
      .limit(20);

    return jsonResponse(
      {
        needs: rows.map(({ serviceRequest, resource, publisher }) => ({
          ...requestView(serviceRequest),
          match:
            resource && publisher
              ? platformResourceView(resource, publisher)
              : null,
        })),
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝" }, { status: 403 });
  }

  try {
    const payload = await readJsonObject(request, 12_000);
    const requestType = readChoice(
      payload.requestType,
      REQUEST_TYPES,
      "学习需求类型无效",
    );
    const grade = readChoice(payload.grade, PLATFORM_GRADES, "年级无效");
    const track = readChoice(payload.track, PLATFORM_TRACKS, "赛道无效");
    const subject = readChoice(payload.subject, PLATFORM_SUBJECTS, "学科无效");
    const region = readChoice(payload.region, PLATFORM_REGIONS, "地区无效");
    const problemText = readOptionalText(payload.problemText, 500);
    const targetOutcome =
      readOptionalText(payload.targetOutcome, 240) || DEFAULT_OUTCOMES[requestType];
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();

    const candidates = await db
      .select({ resource: platformResources, publisher: platformPublishers })
      .from(platformResources)
      .innerJoin(
        platformPublishers,
        eq(platformPublishers.id, platformResources.publisherId),
      )
      .where(
        and(
          eq(platformResources.grade, grade),
          eq(platformResources.track, track),
          eq(platformResources.subject, subject),
          eq(platformResources.reviewStatus, "published"),
          eq(platformPublishers.status, "active"),
        ),
      );
    const matched = candidates
      .filter(
        ({ resource }) =>
          resource.region === region || resource.region === "全国通用",
      )
      .sort((left, right) => {
        const availability = availabilityScore(right.resource.availability) -
          availabilityScore(left.resource.availability);
        if (availability) return availability;
        const regionScore = Number(right.resource.region === region) -
          Number(left.resource.region === region);
        return regionScore || left.resource.sortOrder - right.resource.sortOrder;
      })[0];

    const now = new Date();
    const id = crypto.randomUUID();
    const status = matched ? "matched" : "unmatched";
    await db.insert(platformServiceRequests).values({
      id,
      sessionId: sessionContext.session.id,
      requestType,
      grade,
      track,
      subject,
      region,
      problemText,
      targetOutcome,
      status,
      matchedResourceId: matched?.resource.id ?? null,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId: sessionContext.session.id,
      action: "platform.need.create",
      resourceType: "platform_service_request",
      resourceId: id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        requestType,
        matched: Boolean(matched),
        matchedResourceId: matched?.resource.id ?? null,
      }),
    });

    return jsonResponse(
      {
        ok: true,
        need: {
          id,
          requestType,
          grade,
          track,
          subject,
          region,
          problemText,
          targetOutcome,
          status,
          matchedResourceId: matched?.resource.id ?? null,
          createdAt: now.toISOString(),
        },
        match: matched
          ? platformResourceView(matched.resource, matched.publisher)
          : null,
      },
      { status: 201, cookie: sessionContext.setCookie },
    );
  } catch (error) {
    if (error instanceof NeedValidationError) {
      return jsonResponse({ error: error.message }, { status: 400 });
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function requestView(request: typeof platformServiceRequests.$inferSelect) {
  return {
    id: request.id,
    requestType: request.requestType,
    grade: request.grade,
    track: request.track,
    subject: request.subject,
    region: request.region,
    problemText: request.problemText,
    targetOutcome: request.targetOutcome,
    status: request.status,
    matchedResourceId: request.matchedResourceId,
    paperId: request.paperId,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}

function readChoice(value: unknown, choices: Set<string>, message: string) {
  if (typeof value !== "string" || !choices.has(value)) {
    throw new NeedValidationError(message);
  }
  return value;
}

function readOptionalText(value: unknown, maxLength: number) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") {
    throw new NeedValidationError("需求说明格式无效");
  }
  const normalized = value.trim().normalize("NFKC");
  if (normalized.length > maxLength) {
    throw new NeedValidationError(`需求说明不能超过 ${maxLength} 个字符`);
  }
  return normalized || null;
}

function availabilityScore(value: string) {
  return value === "available" ? 3 : value === "preview" ? 2 : 0;
}

class NeedValidationError extends Error {}
