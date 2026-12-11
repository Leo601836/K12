export class LlmServiceError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MAX_PROVIDER_OVERLOAD_RETRIES = 2;
const DEFAULT_PROVIDER_OVERLOAD_DELAY_MS = 2_000;
const DEFAULT_PROVIDER_OVERLOAD_MAX_DELAY_MS = 5_000;

export interface ProviderOverloadRetryOptions {
  signal?: AbortSignal;
  deadlineAtMs?: number;
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Retries only BigModel's explicit platform-overload error (1305).
 *
 * The callback must use the supplied signal for provider I/O so both a caller
 * abort and the absolute deadline can cancel an in-flight attempt. Account,
 * quota, permission, transport, and unclassified errors are never retried.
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

        const delayMs = Math.min(maxDelayMs, initialDelayMs * 2 ** attempt);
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
  return error instanceof LlmServiceError && error.code === "1305";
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
