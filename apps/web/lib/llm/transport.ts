export class LlmServiceError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly retryAfterMs: number | null;

  constructor(
    code: string,
    message: string,
    status: number,
    retryAfterMs: number | null = null,
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfterMs = boundedRetryAfterMs(retryAfterMs);
  }
}

const MAX_PROVIDER_OVERLOAD_RETRIES = 2;
const DEFAULT_PROVIDER_OVERLOAD_DELAY_MS = 2_000;
const DEFAULT_PROVIDER_OVERLOAD_MAX_DELAY_MS = 5_000;
const MAX_PROVIDER_AUTORETRY_AFTER_MS = 3_600_000;
const MAX_RETRY_AFTER_MS = 86_400_000;

export interface ProviderOverloadRetryOptions {
  signal?: AbortSignal;
  deadlineAtMs?: number;
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  random?: () => number;
}

/**
 * Retries only BigModel's explicit platform-overload error (1305).
 *
 * The callback must use the supplied signal for provider I/O so both a caller
 * abort and the absolute deadline can cancel an in-flight attempt. Account,
 * quota, generic rate-limit, permission, transport, and unclassified errors
 * are never retried.
 */
export async function withProviderOverloadRetry<T>(
  operation: (context: { signal: AbortSignal; attempt: number }) => Promise<T>,
  options: ProviderOverloadRetryOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  const deadlineAtMs = finiteDeadline(options.deadlineAtMs);
  const maxRetries = boundedRetryCount(options.maxRetries);
  const initialDelayMs = boundedDelay(
    options.initialDelayMs,
    DEFAULT_PROVIDER_OVERLOAD_DELAY_MS,
  );
  const maxDelayMs = boundedDelay(
    options.maxDelayMs,
    DEFAULT_PROVIDER_OVERLOAD_MAX_DELAY_MS,
  );
  const random = options.random ?? Math.random;
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;

  if (options.signal?.aborted) {
    controller.abort();
  } else {
    options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }

  if (deadlineAtMs !== null) {
    const remainingMs = deadlineAtMs - Date.now();
    if (remainingMs <= 0) {
      controller.abort();
    } else {
      deadlineTimer = setTimeout(() => controller.abort(), remainingMs);
    }
  }

  try {
    for (let attempt = 0; ; attempt += 1) {
      abortWhenDeadlineReached(controller, deadlineAtMs);
      throwIfAborted(controller.signal);

      try {
        const result = await operation({ signal: controller.signal, attempt });
        abortWhenDeadlineReached(controller, deadlineAtMs);
        throwIfAborted(controller.signal);
        return result;
      } catch (error) {
        abortWhenDeadlineReached(controller, deadlineAtMs);
        if (controller.signal.aborted) throw safeAbortError();
        if (!isPlatformOverload(error) || attempt >= maxRetries) throw error;
        if (
          error.retryAfterMs !== null &&
          error.retryAfterMs > MAX_PROVIDER_AUTORETRY_AFTER_MS
        ) {
          throw error;
        }

        const delayMs = providerOverloadDelayMs(
          error,
          attempt,
          initialDelayMs,
          maxDelayMs,
          random,
        );
        if (deadlineAtMs !== null && deadlineAtMs - Date.now() <= delayMs) {
          throw error;
        }
        await abortableDelay(delayMs, controller.signal);
      }
    }
  } finally {
    if (deadlineTimer !== undefined) clearTimeout(deadlineTimer);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function fetchProvider(
  input: string,
  init: RequestInit,
  unavailableMessage: string,
  fetchImplementation: typeof fetch = fetch,
) {
  try {
    return await fetchImplementation(input, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new LlmServiceError("provider_unavailable", unavailableMessage, 503);
  }
}

export function isAbortError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

function isPlatformOverload(error: unknown): error is LlmServiceError {
  return (
    error instanceof LlmServiceError &&
    (error.code === "1305" || error.code === "provider_overloaded")
  );
}

export function parseProviderRetryAfterMs(
  value: string | null,
  nowMs = Date.now(),
) {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isSafeInteger(seconds)) return MAX_RETRY_AFTER_MS;
    const milliseconds = seconds * 1_000;
    return boundedRetryAfterMs(milliseconds);
  }
  if (
    !/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(
      trimmed,
    )
  ) {
    return null;
  }
  const retryAt = Date.parse(trimmed);
  if (!Number.isFinite(retryAt) || new Date(retryAt).toUTCString() !== trimmed) {
    return null;
  }
  return boundedRetryAfterMs(Math.max(0, retryAt - nowMs));
}

export function normaliseProviderErrorCode(value: unknown, status: number) {
  const rawCode =
    typeof value === "string"
      ? value.trim()
      : typeof value === "number" && Number.isFinite(value)
        ? String(value)
        : "";
  if (rawCode === "1305" || rawCode === "provider_overloaded") {
    return "provider_overloaded";
  }
  if (rawCode === "1302" || rawCode === "provider_account_rate_limit") {
    return "provider_account_rate_limit";
  }
  if (rawCode === "1113" || rawCode === "provider_quota_exhausted") {
    return "provider_quota_exhausted";
  }
  if (status === 429) return "provider_rate_limit";
  return "provider_error";
}

export function publicLlmRetryAfterSeconds(error: LlmServiceError) {
  if (error.code === "provider_quota_exhausted") return null;
  const normalizedProviderLimit =
    error.code === "provider_overloaded" ||
    error.code === "provider_account_rate_limit" ||
    error.code === "provider_rate_limit";
  if (error.status !== 429 && !normalizedProviderLimit) return null;
  const hintedSeconds =
    error.retryAfterMs !== null
      ? Math.min(86_400, Math.max(1, Math.ceil(error.retryAfterMs / 1_000)))
      : null;
  if (error.code === "platform_daily_limit") {
    return hintedSeconds ?? 86_400;
  }
  if (error.code === "platform_rate_limit") {
    return hintedSeconds ?? 60;
  }
  return Math.max(60, hintedSeconds ?? 0);
}

export function providerOverloadDelayMs(
  error: LlmServiceError,
  attempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
  random: () => number = Math.random,
) {
  const boundedRandom = Math.max(0, Math.min(1, Number(random()) || 0));
  const jitterPermille = 800 + Math.round(boundedRandom * 400);
  const backoff = Math.min(
    Math.max(0, maxDelayMs),
    Math.ceil(
      (Math.max(0, initialDelayMs) *
        2 ** Math.max(0, attempt) *
        jitterPermille) /
        1_000,
    ),
  );
  return Math.ceil(Math.max(backoff, error.retryAfterMs ?? 0));
}

function boundedRetryCount(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) {
    return MAX_PROVIDER_OVERLOAD_RETRIES;
  }
  return Math.max(0, Math.min(MAX_PROVIDER_OVERLOAD_RETRIES, Math.trunc(value)));
}

function boundedDelay(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.trunc(value));
}

function boundedRetryAfterMs(value: number | null) {
  if (value === null || !Number.isSafeInteger(value) || value < 0) return null;
  return Math.min(value, MAX_RETRY_AFTER_MS);
}

function finiteDeadline(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? value : null;
}

function abortWhenDeadlineReached(
  controller: AbortController,
  deadlineAtMs: number | null,
) {
  if (
    deadlineAtMs !== null &&
    Date.now() >= deadlineAtMs &&
    !controller.signal.aborted
  ) {
    controller.abort();
  }
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw safeAbortError();
}

function safeAbortError() {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function abortableDelay(delayMs: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(safeAbortError());
  if (delayMs === 0) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(safeAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
