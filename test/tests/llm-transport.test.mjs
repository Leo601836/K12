import assert from "node:assert/strict";
import test from "node:test";

import {
  LlmServiceError,
  withProviderOverloadRetry,
} from "../lib/llm/transport.ts";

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
