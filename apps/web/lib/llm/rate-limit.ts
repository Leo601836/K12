import { and, eq, sql } from "drizzle-orm";

import { getDb } from "../../db";
import { rateLimitBuckets } from "../../db/schema";
import { getRuntimeValue } from "../runtime-env";
import { sha256 } from "../session";
import { LlmServiceError } from "./client";
import {
  aiRateLimitModeForUrl,
  chinaStandardDayBucket,
  projectAiRateLimitQuota,
  rateLimitResetAt,
  rateLimitRetryAfterMs,
  type AiRateLimitAction,
  type AiRateLimits,
  type AiRateLimitMode,
} from "./rate-limit-policy";

export interface AiRateLimitQuotaSnapshot {
  action: AiRateLimitAction;
  limitMode: AiRateLimitMode;
  observedAt: string;
  timeZone: "Asia/Shanghai";
  session: {
    minute: {
      limit: number | null;
      used: number | null;
      remaining: number | null;
      resetAt: string | null;
    };
    day: {
      limit: number | null;
      used: number | null;
      remaining: number | null;
      resetAt: string | null;
    };
  };
  localEligibility: {
    eligibleAtSnapshot: boolean;
    reason:
      | "available"
      | "session_minute_limit"
      | "session_daily_limit"
      | "shared_network_minute_limit"
      | "shared_network_daily_limit"
      | "unlimited_local";
    retryAfterSeconds: number | null;
    snapshotOnly: true;
  };
  sharedNetwork: {
    constrained: boolean;
    retryAfterSeconds: number | null;
  };
}

export async function enforceAiRateLimit(args: {
  request: Request;
  sessionHash: string;
  action: string;
  limits: AiRateLimits;
}) {
  if (aiRateLimitModeForUrl(args.request.url) === "unlimited_local") return;

  const ipHash = await rateLimitIpHash(args.request);
  const db = getDb();
  const now = new Date();
  const minuteBucket = now.toISOString().slice(0, 16);
  const dayBucket = chinaStandardDayBucket(now);
  const buckets = [
    {
      subjectHash: `session:${args.sessionHash}`,
      bucket: `minute:${minuteBucket}`,
      limit: args.limits.sessionPerMinute,
      window: "minute" as const,
    },
    {
      subjectHash: `session:${args.sessionHash}`,
      bucket: `day:${dayBucket}`,
      limit: args.limits.sessionPerDay,
      window: "day" as const,
    },
    {
      subjectHash: `ip:${ipHash}`,
      bucket: `minute:${minuteBucket}`,
      limit: args.limits.ipPerMinute,
      window: "minute" as const,
    },
    {
      subjectHash: `ip:${ipHash}`,
      bucket: `day:${dayBucket}`,
      limit: args.limits.ipPerDay,
      window: "day" as const,
    },
  ];
  for (const item of buckets) {
    await db
      .insert(rateLimitBuckets)
      .values({
        subjectHash: item.subjectHash,
        action: args.action,
        bucket: item.bucket,
        requestCount: 1,
      })
      .onConflictDoUpdate({
        target: [
          rateLimitBuckets.subjectHash,
          rateLimitBuckets.action,
          rateLimitBuckets.bucket,
        ],
        set: {
          requestCount: sql`${rateLimitBuckets.requestCount} + 1`,
          updatedAt: new Date(),
        },
      });
    const row = await db.query.rateLimitBuckets.findFirst({
      where: and(
        eq(rateLimitBuckets.subjectHash, item.subjectHash),
        eq(rateLimitBuckets.action, args.action),
        eq(rateLimitBuckets.bucket, item.bucket),
      ),
    });
    if (row && row.requestCount > item.limit) {
      const dailyLimit = item.window === "day";
      throw new LlmServiceError(
        dailyLimit ? "platform_daily_limit" : "platform_rate_limit",
        dailyLimit
          ? "今日的 AI 体验额度已用完，请在额度重置后重试。"
          : "AI 请求过快，请在短暂冷却后重试。",
        429,
        rateLimitRetryAfterMs(item.window, now),
      );
    }
  }
}

export async function readAiRateLimitQuota(args: {
  request: Request;
  sessionHash: string;
  action: AiRateLimitAction;
  limits: AiRateLimits;
  now?: Date;
}): Promise<AiRateLimitQuotaSnapshot> {
  const now = args.now ?? new Date();
  const limitMode = aiRateLimitModeForUrl(args.request.url);
  if (limitMode === "unlimited_local") {
    const unlimitedWindow = {
      limit: null,
      used: null,
      remaining: null,
      resetAt: null,
    };
    return {
      action: args.action,
      limitMode,
      observedAt: now.toISOString(),
      timeZone: "Asia/Shanghai",
      session: {
        minute: { ...unlimitedWindow },
        day: { ...unlimitedWindow },
      },
      localEligibility: {
        eligibleAtSnapshot: true,
        reason: "unlimited_local",
        retryAfterSeconds: null,
        snapshotOnly: true,
      },
      sharedNetwork: {
        constrained: false,
        retryAfterSeconds: null,
      },
    };
  }

  const ipHash = await rateLimitIpHash(args.request);
  const minuteBucket = `minute:${now.toISOString().slice(0, 16)}`;
  const dayBucket = `day:${chinaStandardDayBucket(now)}`;
  const sessionSubjectHash = `session:${args.sessionHash}`;
  const networkSubjectHash = `ip:${ipHash}`;
  const [sessionMinute, sessionDay, sharedNetworkMinute, sharedNetworkDay] =
    await Promise.all([
      readBucketCount(sessionSubjectHash, args.action, minuteBucket),
      readBucketCount(sessionSubjectHash, args.action, dayBucket),
      readBucketCount(networkSubjectHash, args.action, minuteBucket),
      readBucketCount(networkSubjectHash, args.action, dayBucket),
    ]);
  const projected = projectAiRateLimitQuota(args.limits, {
    sessionMinute,
    sessionDay,
    sharedNetworkMinute,
    sharedNetworkDay,
  });
  const minuteResetAt = requiredResetAt("minute", now);
  const dayResetAt = requiredResetAt("day", now);
  const sessionMinuteBlocked = projected.session.minute.remaining === 0;
  const sessionDayBlocked = projected.session.day.remaining === 0;
  const sharedMinuteBlocked = projected.sharedNetwork.minuteBlocked;
  const sharedDayBlocked = projected.sharedNetwork.dayBlocked;
  const reason = sessionDayBlocked
    ? "session_daily_limit"
    : sharedDayBlocked
      ? "shared_network_daily_limit"
      : sessionMinuteBlocked
        ? "session_minute_limit"
        : sharedMinuteBlocked
          ? "shared_network_minute_limit"
          : "available";
  const resetAt = reason.endsWith("daily_limit") ? dayResetAt : minuteResetAt;
  const retryAfterSeconds =
    reason === "available"
      ? null
      : Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1_000));
  const sharedConstrained = sharedDayBlocked || sharedMinuteBlocked;
  const sharedResetAt = sharedDayBlocked ? dayResetAt : minuteResetAt;
  return {
    action: args.action,
    limitMode,
    observedAt: now.toISOString(),
    timeZone: "Asia/Shanghai",
    session: {
      minute: {
        ...projected.session.minute,
        resetAt: minuteResetAt.toISOString(),
      },
      day: {
        ...projected.session.day,
        resetAt: dayResetAt.toISOString(),
      },
    },
    localEligibility: {
      eligibleAtSnapshot: reason === "available",
      reason,
      retryAfterSeconds,
      snapshotOnly: true,
    },
    sharedNetwork: {
      constrained: sharedConstrained,
      retryAfterSeconds: sharedConstrained
        ? Math.max(1, Math.ceil((sharedResetAt.getTime() - now.getTime()) / 1_000))
        : null,
    },
  };
}

async function rateLimitIpHash(request: Request) {
  const salt = getRuntimeValue("LLM_RATE_LIMIT_SALT")?.trim();
  if (!salt) {
    throw new LlmServiceError(
      "invalid_configuration",
      "AI 限流尚未配置，管理员需要设置服务端限流盐。",
      503,
    );
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = request.headers.get("cf-connecting-ip") ?? forwarded ?? "unknown";
  return sha256(`${salt}:${address}`);
}

async function readBucketCount(subjectHash: string, action: string, bucket: string) {
  const row = await getDb().query.rateLimitBuckets.findFirst({
    where: and(
      eq(rateLimitBuckets.subjectHash, subjectHash),
      eq(rateLimitBuckets.action, action),
      eq(rateLimitBuckets.bucket, bucket),
    ),
  });
  return row?.requestCount ?? 0;
}

function requiredResetAt(window: "minute" | "day", now: Date) {
  const resetAt = rateLimitResetAt(window, now);
  if (!resetAt) {
    throw new LlmServiceError(
      "invalid_configuration",
      "AI 限流时钟无效，请稍后重试。",
      503,
    );
  }
  return resetAt;
}
