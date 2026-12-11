(function installAnalysisCooldown(global) {
  "use strict";

  const MAX_COOLDOWN_SECONDS = 86_400;
  const DEFAULT_STORAGE_PREFIX = "zsgk_analysis_cooldown_v1:";
  const allowedCodes = new Set([
    "provider_overloaded",
    "provider_account_rate_limit",
    "provider_rate_limit",
    "provider_error",
    "platform_rate_limit",
    "platform_daily_limit",
  ]);

  function safeRetryAfterSeconds(value) {
    const parsed =
      typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_COOLDOWN_SECONDS
      ? parsed
      : null;
  }

  function createStore(storage, options = {}) {
    const prefix = options.prefix || DEFAULT_STORAGE_PREFIX;
    const now = typeof options.now === "function" ? options.now : Date.now;

    function keyFor(paperId) {
      return typeof paperId === "string" && /^[a-zA-Z0-9-]{1,128}$/.test(paperId)
        ? `${prefix}${paperId}`
        : null;
    }

    function clear(paperId) {
      const key = keyFor(paperId);
      if (!key || !storage) return;
      try {
        storage.removeItem(key);
      } catch {
        // Storage can be unavailable in privacy-restricted browser contexts.
      }
    }

    function read(paperId) {
      const key = keyFor(paperId);
      if (!key || !storage) return null;
      try {
        const value = JSON.parse(storage.getItem(key) || "null");
        const current = Number(now());
        if (
          !value ||
          !Number.isSafeInteger(value.until) ||
          value.until <= current ||
          value.until > current + MAX_COOLDOWN_SECONDS * 1_000 ||
          !allowedCodes.has(value.code)
        ) {
          storage.removeItem(key);
          return null;
        }
        return { until: value.until, code: value.code };
      } catch {
        clear(paperId);
        return null;
      }
    }

    function write(paperId, until, code) {
      const key = keyFor(paperId);
      const current = Number(now());
      if (
        !key ||
        !storage ||
        !Number.isSafeInteger(until) ||
        until <= current ||
        until > current + MAX_COOLDOWN_SECONDS * 1_000 ||
        !allowedCodes.has(code)
      ) {
        return false;
      }
      try {
        storage.setItem(key, JSON.stringify({ until, code }));
        return true;
      } catch {
        return false;
      }
    }

    return Object.freeze({ clear, read, write });
  }

  global.ZhijingAnalysisCooldown = Object.freeze({
    MAX_COOLDOWN_SECONDS,
    createStore,
    safeRetryAfterSeconds,
  });
})(globalThis);
