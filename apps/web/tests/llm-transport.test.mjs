import assert from "node:assert/strict";
import test from "node:test";

import {
  LlmServiceError,
  normaliseProviderErrorCode,
  parseProviderRetryAfterMs,
  providerOverloadDelayMs,
  publicLlmRetryAfterSeconds,
  withProviderOverloadRetry,
} from "../lib/llm/transport.ts";
import {
  buildZhipuChatBody,
  parseZhipuChatResponse,
  zhipuSupportsThinking,
} from "../lib/papers/zhipu-protocol.ts";
import { tutorJsonSchema } from "../lib/llm/prompt.ts";

test("provider overload retry succeeds after an explicit 1305", async () => {
  const attempts = [];

  const result = await withProviderOverloadRetry(
    async ({ signal, attempt }) => {
      attempts.push(attempt);
      assert.equal(signal.aborted, false);
      if (attempt === 0) {
        throw new LlmServiceError("1305", "provider overloaded", 429);
      }
      return "ok";
    },
    { initialDelayMs: 0 },
  );

  assert.equal(result, "ok");
  assert.deepEqual(attempts, [0, 1]);
});

test("provider overload retry defaults to at most two retries", async () => {
  const failure = new LlmServiceError("1305", "provider overloaded", 429);
  let calls = 0;

  await assert.rejects(
    () =>
      withProviderOverloadRetry(
        async () => {
          calls += 1;
          throw failure;
        },
        { initialDelayMs: 0 },
      ),
    (error) => error === failure,
  );

  assert.equal(calls, 3);
});

test("provider overload retry never retries non-1305 service errors", async () => {
  const failure = new LlmServiceError("1302", "account rate limited", 429);
  let calls = 0;

  await assert.rejects(
    () =>
      withProviderOverloadRetry(async () => {
        calls += 1;
        throw failure;
      }),
    (error) => error === failure,
  );

  assert.equal(calls, 1);
});

test("provider overload retry never retries a generic 429", async () => {
  const failure = new LlmServiceError(
    "provider_rate_limit",
    "provider rate limited",
    429,
    30_000,
  );
  let calls = 0;

  await assert.rejects(
    () =>
      withProviderOverloadRetry(async () => {
        calls += 1;
        throw failure;
      }),
    (error) => error === failure,
  );

  assert.equal(calls, 1);
});

test("exhausted provider credits never create a retry loop or a cooldown promise", async () => {
  const error = new LlmServiceError("provider_quota_exhausted", "insufficient credits", 503);
  let calls = 0;
  await assert.rejects(() => withProviderOverloadRetry(async () => { calls += 1; throw error; }), (caught) => caught === error);
  assert.equal(calls, 1);
  assert.equal(publicLlmRetryAfterSeconds(error), null);
});

test("provider overload retry accepts a generic provider-overloaded 429", async () => {
  let calls = 0;
  const result = await withProviderOverloadRetry(
    async () => {
      calls += 1;
      if (calls === 1) {
        throw new LlmServiceError("provider_overloaded", "provider overloaded", 429);
      }
      return "ok";
    },
    { initialDelayMs: 0 },
  );
  assert.equal(result, "ok");
  assert.equal(calls, 2);
});

test("provider Retry-After is strictly parsed and never shortened by backoff", () => {
  const now = Date.parse("2026-08-10T06:00:00Z");
  assert.equal(parseProviderRetryAfterMs("60", now), 60_000);
  assert.equal(
    parseProviderRetryAfterMs("Mon, 10 Aug 2026 06:01:30 GMT", now),
    90_000,
  );
  assert.equal(parseProviderRetryAfterMs("3601", now), 3_601_000);
  assert.equal(
    parseProviderRetryAfterMs("999999999999999999999999", now),
    86_400_000,
  );
  for (const invalid of [
    "-1",
    "1.5",
    "1e3",
    "Sun, 10 Aug 2026 06:01:30 GMT",
    "student answer",
  ]) {
    assert.equal(parseProviderRetryAfterMs(invalid, now), null);
  }
  const overloaded = new LlmServiceError("1305", "provider overloaded", 429, 45_000);
  assert.equal(providerOverloadDelayMs(overloaded, 0, 10_000, 30_000, () => 0.5), 45_000);
  assert.equal(
    new LlmServiceError("1305", "provider overloaded", 429, Number.POSITIVE_INFINITY)
      .retryAfterMs,
    null,
  );
});

test("provider overload backoff applies bounded jitter", () => {
  const overloaded = new LlmServiceError("1305", "provider overloaded", 429);
  assert.equal(providerOverloadDelayMs(overloaded, 0, 1_000, 10_000, () => 0), 800);
  assert.equal(
    providerOverloadDelayMs(overloaded, 0, 1_000, 10_000, () => 0.5),
    1_000,
  );
  assert.equal(providerOverloadDelayMs(overloaded, 0, 1_000, 10_000, () => 1), 1_200);
  assert.equal(
    providerOverloadDelayMs(overloaded, 10, 1_000, 10_000, () => 1),
    10_000,
  );
});

test("provider Retry-After beyond one hour blocks automatic retry", async () => {
  const parsedRetryAfter = parseProviderRetryAfterMs("3601");
  const failure = new LlmServiceError(
    "provider_overloaded",
    "provider overloaded",
    429,
    parsedRetryAfter,
  );
  let calls = 0;
  await assert.rejects(
    () =>
      withProviderOverloadRetry(
        async () => {
          calls += 1;
          throw failure;
        },
        { initialDelayMs: 0 },
      ),
    (error) => error === failure,
  );
  assert.equal(calls, 1);
});

test("provider business codes are normalised at the response boundary", () => {
  assert.equal(normaliseProviderErrorCode("1305", 429), "provider_overloaded");
  assert.equal(normaliseProviderErrorCode(1305, 503), "provider_overloaded");
  assert.equal(normaliseProviderErrorCode("1302", 429), "provider_account_rate_limit");
  assert.equal(normaliseProviderErrorCode(1302, 429), "provider_account_rate_limit");
  assert.equal(normaliseProviderErrorCode("1113", 429), "provider_quota_exhausted");
  assert.equal(normaliseProviderErrorCode(1113, 429), "provider_quota_exhausted");
  assert.equal(publicLlmRetryAfterSeconds(new LlmServiceError("provider_quota_exhausted", "no credits", 429, 60000)), null);
  assert.equal(normaliseProviderErrorCode("   ", 429), "provider_rate_limit");
  assert.equal(normaliseProviderErrorCode(null, 429), "provider_rate_limit");
  assert.equal(normaliseProviderErrorCode("x".repeat(4_096), 429), "provider_rate_limit");
  assert.equal(normaliseProviderErrorCode({}, 429), "provider_rate_limit");
  assert.equal(normaliseProviderErrorCode(Number.POSITIVE_INFINITY, 429), "provider_rate_limit");
  assert.equal(
    normaliseProviderErrorCode('evil-code\" rawText="student answer"', 429),
    "provider_rate_limit",
  );
  assert.equal(normaliseProviderErrorCode(undefined, 500), "provider_error");
  assert.equal(
    publicLlmRetryAfterSeconds(
      new LlmServiceError(
        "provider_account_rate_limit",
        "account limited",
        429,
        90_000,
      ),
    ),
    90,
  );
});

test("normalised provider limits keep a safe cooldown when upstream uses a non-429 status", () => {
  assert.equal(
    publicLlmRetryAfterSeconds(
      new LlmServiceError("provider_overloaded", "provider overloaded", 503),
    ),
    60,
  );
  assert.equal(
    publicLlmRetryAfterSeconds(
      new LlmServiceError(
        "provider_account_rate_limit",
        "account limited",
        503,
        90_000,
      ),
    ),
    90,
  );
  assert.equal(
    publicLlmRetryAfterSeconds(
      new LlmServiceError("provider_rate_limit", "provider limited", 502, 15_000),
    ),
    60,
  );
  assert.equal(
    publicLlmRetryAfterSeconds(
      new LlmServiceError("provider_unavailable", "provider unavailable", 503, 90_000),
    ),
    null,
  );
});

test("Zhipu request mode stays within the documented text/json_object boundary", () => {
  const common = {
    model: "glm-4.7-flash",
    instructions: "return JSON",
    textInput: "confirmed items",
    images: [],
    schema: { type: "object" },
    maxOutputTokens: 1_000,
  };

  const jsonBody = buildZhipuChatBody({
    ...common,
    structuredMode: "json_object",
  });
  assert.deepEqual(jsonBody.response_format, { type: "json_object" });

  const textBody = buildZhipuChatBody({
    ...common,
    structuredMode: "prompt_only",
  });
  assert.equal(textBody.response_format, undefined);
  assert.throws(
    () =>
      buildZhipuChatBody({
        ...common,
        structuredMode: "json_schema",
      }),
    /unsupported Zhipu structured output mode/,
  );
});

test("Zhipu text and vision requests only send thinking to supported model generations", () => {
  for (const model of ["glm-4.7-flash", "glm-4.6v-flash", "glm-4.5-air", "glm-5", "GLM-5.1"]) {
    assert.equal(zhipuSupportsThinking(model), true, model);
  }
  for (const model of ["glm-4-flash-250414", "glm-4v-flash", "glm-4.1v-thinking", "custom-model"]) {
    assert.equal(zhipuSupportsThinking(model), false, model);
  }
  const body = buildZhipuChatBody({ model: "glm-4-flash-250414", instructions: "Return grounded tutoring feedback.", textInput: "Synthetic exercise", images: [], schema: tutorJsonSchema, maxOutputTokens: 900, structuredMode: "json_object" });
  assert.equal(Object.hasOwn(body, "thinking"), false);
  assert.ok(body.messages[0].content.includes(JSON.stringify(tutorJsonSchema)));
  assert.match(body.messages[0].content, /顶层业务字段为：verdict、strengths、gaps、nextAction、caution/);
  assert.match(body.messages[0].content, /结果数据实例/);
  assert.deepEqual(body.response_format, { type: "json_object" });
});

test("Zhipu response metadata is parsed into bounded safe fields", () => {
  assert.deepEqual(
    parseZhipuChatResponse({
      id: "chatcmpl-safe_123",
      choices: [
        {
          finish_reason: "STOP",
          message: {
            content: [{ text: '{"ok":' }, { text: "true}" }],
          },
        },
      ],
      usage: {
        prompt_tokens: 17,
        completion_tokens: 4,
        total_tokens: 21,
      },
    }),
    {
      rawText: '{"ok":true}',
      finishReason: "stop",
      requestId: "chatcmpl-safe_123",
      inputTokens: 17,
      outputTokens: 4,
      totalTokens: 21,
      outputLength: 11,
    },
  );
});

test("Zhipu response metadata never exposes arbitrary provider strings", () => {
  const result = parseZhipuChatResponse(
    {
      request_id: 'request\nrawText="student answer"',
      id: "also invalid id",
      choices: [
        {
          finish_reason: 'stop\nrawText="student answer"',
          message: { content: "{}" },
        },
      ],
      usage: {
        prompt_tokens: "17",
        completion_tokens: -1,
        total_tokens: Number.POSITIVE_INFINITY,
      },
    },
    "header-request-123",
  );

  assert.deepEqual(result, {
    rawText: "{}",
    finishReason: "other",
    requestId: "header-request-123",
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    outputLength: 2,
  });
});

test("caller abort cancels backoff without exposing the abort reason", async () => {
  const controller = new AbortController();
  let calls = 0;
  const abortTimer = setTimeout(
    () => controller.abort(new Error("private abort reason")),
    10,
  );

  try {
    await assert.rejects(
      () =>
        withProviderOverloadRetry(
          async () => {
            calls += 1;
            throw new LlmServiceError("1305", "provider overloaded", 429);
          },
          { signal: controller.signal, initialDelayMs: 1_000 },
        ),
      (error) => {
        assert.equal(error.name, "AbortError");
        assert.equal(error.message, "The operation was aborted.");
        assert.doesNotMatch(error.message, /private abort reason/);
        assert.equal("cause" in error, false);
        return true;
      },
    );
  } finally {
    clearTimeout(abortTimer);
  }

  assert.equal(calls, 1);
});

test("deadline prevents a retry whose backoff would exceed remaining time", async () => {
  const failure = new LlmServiceError("1305", "provider overloaded", 429);
  let calls = 0;

  await assert.rejects(
    () =>
      withProviderOverloadRetry(
        async () => {
          calls += 1;
          throw failure;
        },
        { deadlineAtMs: Date.now() + 20, initialDelayMs: 100 },
      ),
    (error) => error === failure,
  );

  assert.equal(calls, 1);
});

test("deadline aborts an in-flight attempt through the supplied signal", async () => {
  let calls = 0;

  await assert.rejects(
    () =>
      withProviderOverloadRetry(
        ({ signal }) => {
          calls += 1;
          return new Promise((resolve) => {
            signal.addEventListener("abort", () => resolve("late success"), {
              once: true,
            });
          });
        },
        { deadlineAtMs: Date.now() + 10 },
      ),
    (error) => {
      assert.equal(error.name, "AbortError");
      assert.equal(error.message, "The operation was aborted.");
      return true;
    },
  );

  assert.equal(calls, 1);
});
