(function installTutorState(global) {
  "use strict";

  const providerLimits = new Set([
    "provider_account_rate_limit",
    "provider_overloaded",
    "provider_rate_limit",
  ]);
  const platformLimits = new Set(["platform_rate_limit", "platform_daily_limit"]);

  function createController(storage, options = {}) {
    const now = typeof options.now === "function" ? options.now : Date.now;
    const store = global.ZhijingAnalysisCooldown.createStore(storage, {
      prefix: "zsgk_tutor_cooldown_v1:",
      now,
    });
    let memory = null;

    function state() {
      const current = Number(now());
      const stored = store.read("tutor");
      const candidates = [memory, stored].filter((value) => value?.until > current);
      const latest = candidates.reduce(
        (best, value) => (value.until > best.until ? value : best),
        { until: 0, code: null },
      );
      return { ...latest, seconds: Math.max(0, Math.ceil((latest.until - current) / 1000)) };
    }

    function recordFailure(code, retryAfterSeconds) {
      if (!providerLimits.has(code) && !platformLimits.has(code)) return state();
      const safe = global.ZhijingAnalysisCooldown.safeRetryAfterSeconds(retryAfterSeconds);
      const minimum = providerLimits.has(code) ? 60 : 1;
      const fallback = code === "platform_daily_limit" ? 86400 : 60;
      const until = Number(now()) + Math.max(minimum, safe ?? fallback) * 1000;
      const existing = state();
      memory = existing.until >= until ? existing : { until, code };
      store.write("tutor", memory.until, memory.code);
      return state();
    }

    return Object.freeze({ state, recordFailure });
  }

  function failureMessage(code, fallback) {
    const messages = {
      provider_quota_exhausted: "模型服务余额或资源包不足。等待冷却不会恢复，问题已保留，请联系管理员检查模型账户。",
      provider_account_rate_limit: "模型账户当前调用频率达到上限。问题已保留，请在倒计时结束后重试。",
      provider_overloaded: "当前模型暂时过载。问题已保留，请在倒计时结束后重试。",
      provider_rate_limit: "模型接口当前触发限流。问题已保留，请在倒计时结束后重试。",
      platform_rate_limit: "当前请求过快。问题已保留，请在倒计时结束后重试。",
      platform_daily_limit: "今日体验次数已用完。问题已保留，请在额度重置后重试。",
      provider_unavailable: "暂时无法连接模型服务。问题已保留，请检查服务连接后重试。",
      timeout: "模型响应超时。问题已保留，可稍后手动重试。",
    };
    return messages[code] || fallback || "真实模型调用失败，问题已保留。";
  }

  global.ZhijingTutorState = Object.freeze({ createController, failureMessage });
})(globalThis);
