import { and, eq, sql } from "drizzle-orm";

import { getDb } from "../../db";
import { rateLimitBuckets } from "../../db/schema";
import { getRuntimeValue } from "../runtime-env";
import { sha256 } from "../session";
import { LlmServiceError } from "./client";

interface AiRateLimits {
  sessionPerMinute: number;
  sessionPerDay: number;
  ipPerMinute: number;
  ipPerDay: number;
}

export async function enforceAiRateLimit(args: {
  request: Request;
  sessionHash: string;
  action: string;
  limits: AiRateLimits;
}) {
  const salt = getRuntimeValue("LLM_RATE_LIMIT_SALT")?.trim();
  if (!salt) {
    throw new LlmServiceError(
      "invalid_configuration",
      "AI 限流尚未配置，管理员需要设置服务端限流盐。",
      503,
    );
  }
  const forwarded = args.request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address =
    args.request.headers.get("cf-connecting-ip") ?? forwarded ?? "unknown";
  const ipHash = await sha256(`${salt}:${address}`);
  const db = getDb();
  const now = new Date();
  const minuteBucket = now.toISOString().slice(0, 16);
  const dayBucket = now.toISOString().slice(0, 10);
  const buckets = [
    {
      subjectHash: `session:${args.sessionHash}`,
      bucket: `minute:${minuteBucket}`,
      limit: args.limits.sessionPerMinute,
    },
    {
      subjectHash: `session:${args.sessionHash}`,
      bucket: `day:${dayBucket}`,
      limit: args.limits.sessionPerDay,
    },
    {
      subjectHash: `ip:${ipHash}`,
      bucket: `minute:${minuteBucket}`,
      limit: args.limits.ipPerMinute,
    },
    {
      subjectHash: `ip:${ipHash}`,
      bucket: `day:${dayBucket}`,
      limit: args.limits.ipPerDay,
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
      throw new LlmServiceError(
        "platform_rate_limit",
        "今日的 AI 体验额度已用完或请求过快。",
        429,
      );
    }
  }
}
