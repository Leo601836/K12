import assert from "node:assert/strict";
import test from "node:test";

import {
  AI_RATE_LIMIT_POLICIES,
  aiRateLimitModeForUrl,
  chinaStandardDayBucket,
  projectAiRateLimitQuota,
  rateLimitResetAt,
  rateLimitRetryAfterMs,
} from "../lib/llm/rate-limit-policy.ts";

test("AI rate limits are disabled only for exact local loopback URLs", () => {
  for (const url of [
    "http://localhost:8788/product/",
    "http://LOCALHOST.:8788/api/ai/quota",
    "http://127.0.0.1:8788/api/ai/quota",
    "http://[::1]:8788/api/ai/quota",
    "http://[0:0:0:0:0:0:0:1]:8788/api/ai/quota",
  ]) {
    assert.equal(aiRateLimitModeForUrl(url), "unlimited_local", url);
  }

  for (const url of [
    "https://example.com/api/ai/quota",
    "https://localhost.example.com/api/ai/quota",
    "http://127.0.0.2:8788/api/ai/quota",
    "not a URL",
  ]) {
    assert.equal(aiRateLimitModeForUrl(url), "limited", url);
  }
});

test("paper quota policies project and clamp session usage without exposing network counts", () => {
  assert.deepEqual(
    AI_RATE_LIMIT_POLICIES["paper.extract"],
    AI_RATE_LIMIT_POLICIES["paper.analysis"],
  );

  const quota = projectAiRateLimitQuota(AI_RATE_LIMIT_POLICIES["paper.analysis"], {
    sessionMinute: 1.9,
    sessionDay: 4,
    sharedNetworkMinute: 5,
    sharedNetworkDay: 29,
  });
  assert.deepEqual(quota, {
    session: {
      minute: { limit: 2, used: 1, remaining: 1 },
      day: { limit: 10, used: 4, remaining: 6 },
    },
    sharedNetwork: {
      minuteBlocked: true,
      dayBlocked: false,
    },
  });

  const clamped = projectAiRateLimitQuota(AI_RATE_LIMIT_POLICIES["paper.analysis"], {
    sessionMinute: 99,
    sessionDay: Number.POSITIVE_INFINITY,
    sharedNetworkMinute: -1,
    sharedNetworkDay: Number.NaN,
  });
  assert.deepEqual(clamped.session.minute, { limit: 2, used: 2, remaining: 0 });
  assert.deepEqual(clamped.session.day, { limit: 10, used: 0, remaining: 10 });
  assert.deepEqual(clamped.sharedNetwork, {
    minuteBlocked: false,
    dayBlocked: false,
  });
});

test("quota reset instants use the next UTC minute and China-standard midnight", () => {
  const now = new Date("2026-08-10T06:07:45.250Z");
  assert.equal(rateLimitResetAt("minute", now)?.toISOString(), "2026-08-10T06:08:00.000Z");
  assert.equal(rateLimitResetAt("day", now)?.toISOString(), "2026-08-10T16:00:00.000Z");
  assert.equal(
    rateLimitResetAt("day", new Date("2026-08-10T16:00:00.000Z"))?.toISOString(),
    "2026-08-11T16:00:00.000Z",
  );
});

test("local minute and China-standard daily limits return their real reset delay", () => {
  const now = new Date("2026-08-10T06:07:45.250Z");
  assert.equal(rateLimitRetryAfterMs("minute", now), 14_750);
  assert.equal(rateLimitRetryAfterMs("day", now), 35_534_750);
  assert.equal(
    rateLimitRetryAfterMs("day", new Date("2026-08-10T15:59:59.250Z")),
    1_000,
  );
  assert.equal(
    rateLimitRetryAfterMs("day", new Date("2026-08-10T16:00:00.000Z")),
    86_400_000,
  );
  assert.equal(chinaStandardDayBucket(new Date("2026-08-10T15:59:59.999Z")), "2026-08-10");
  assert.equal(chinaStandardDayBucket(new Date("2026-08-10T16:00:00.000Z")), "2026-08-11");
});

test("local rate limit reset delay rejects an invalid clock", () => {
  assert.equal(rateLimitRetryAfterMs("minute", new Date(Number.NaN)), null);
});
