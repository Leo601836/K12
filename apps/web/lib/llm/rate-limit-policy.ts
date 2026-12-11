export type RateLimitWindow = "minute" | "day";

export type AiRateLimitMode = "limited" | "unlimited_local";

// Temporary stage-0.5 switch requested for local acceptance testing only.
// Public hosts remain limited even while this is true.
export const LOCAL_AI_RATE_LIMITS_UNLIMITED = true;

export function aiRateLimitModeForUrl(value: string | URL): AiRateLimitMode {
  if (!LOCAL_AI_RATE_LIMITS_UNLIMITED) return "limited";
  try {
    const hostname = (value instanceof URL ? value : new URL(value)).hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");
    return hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0:0:0:0:0:0:0:1"
      ? "unlimited_local"
      : "limited";
  } catch {
    return "limited";
  }
}

export interface AiRateLimits {
  sessionPerMinute: number;
  sessionPerDay: number;
  ipPerMinute: number;
  ipPerDay: number;
}

export const AI_RATE_LIMIT_POLICIES = {
  "paper.extract": {
    sessionPerMinute: 2,
    sessionPerDay: 10,
    ipPerMinute: 5,
    ipPerDay: 30,
  },
  "paper.analysis": {
    sessionPerMinute: 2,
    sessionPerDay: 10,
    ipPerMinute: 5,
    ipPerDay: 30,
  },
  "ai.tutor": {
    sessionPerMinute: 5,
    sessionPerDay: 30,
    ipPerMinute: 15,
    ipPerDay: 100,
  },
} as const satisfies Record<string, AiRateLimits>;

export type AiRateLimitAction = keyof typeof AI_RATE_LIMIT_POLICIES;

export interface AiRateLimitCounts {
  sessionMinute: number;
  sessionDay: number;
  sharedNetworkMinute: number;
  sharedNetworkDay: number;
}

export function projectAiRateLimitQuota(
  limits: AiRateLimits,
  counts: AiRateLimitCounts,
) {
  const sessionMinuteUsed = clampedUsage(counts.sessionMinute, limits.sessionPerMinute);
  const sessionDayUsed = clampedUsage(counts.sessionDay, limits.sessionPerDay);
  return {
    session: {
      minute: {
        limit: limits.sessionPerMinute,
        used: sessionMinuteUsed,
        remaining: limits.sessionPerMinute - sessionMinuteUsed,
      },
      day: {
        limit: limits.sessionPerDay,
        used: sessionDayUsed,
        remaining: limits.sessionPerDay - sessionDayUsed,
      },
    },
    sharedNetwork: {
      minuteBlocked:
        normalisedUsage(counts.sharedNetworkMinute) >= limits.ipPerMinute,
      dayBlocked: normalisedUsage(counts.sharedNetworkDay) >= limits.ipPerDay,
    },
  };
}

const CHINA_STANDARD_TIME_OFFSET_MS = 8 * 60 * 60 * 1_000;

export function chinaStandardDayBucket(now: Date) {
  return new Date(now.getTime() + CHINA_STANDARD_TIME_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}

export function rateLimitResetAt(window: RateLimitWindow, now = new Date()) {
  const current = now.getTime();
  if (!Number.isFinite(current)) return null;
  const resetAt =
    window === "minute"
      ? Math.floor(current / 60_000) * 60_000 + 60_000
      : (() => {
          const chinaTime = new Date(current + CHINA_STANDARD_TIME_OFFSET_MS);
          return (
            Date.UTC(
              chinaTime.getUTCFullYear(),
              chinaTime.getUTCMonth(),
              chinaTime.getUTCDate() + 1,
            ) - CHINA_STANDARD_TIME_OFFSET_MS
          );
        })();
  return new Date(resetAt);
}

export function rateLimitRetryAfterMs(window: RateLimitWindow, now = new Date()) {
  const current = now.getTime();
  const resetAt = rateLimitResetAt(window, now)?.getTime();
  if (!Number.isFinite(current) || resetAt === undefined) return null;
  return Math.max(1_000, resetAt - current);
}

function normalisedUsage(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function clampedUsage(value: number, limit: number) {
  return Math.min(normalisedUsage(value), limit);
}
