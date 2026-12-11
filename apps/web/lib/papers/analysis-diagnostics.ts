export function providerFailureReasonCode(code: string) {
  switch (code) {
    case "invalid_output":
      return "provider_output_missing";
    case "invalid_json":
      return "provider_response_invalid_json";
    case "1305":
    case "provider_overloaded":
      return "provider_overloaded";
    case "1302":
    case "provider_account_rate_limit":
      return "provider_account_rate_limit";
    case "provider_rate_limit":
      return "provider_rate_limit";
    case "timeout":
    case "provider_unavailable":
    case "provider_authentication_failed":
    case "provider_quota_exhausted":
    case "provider_request_budget_exhausted":
    case "not_configured":
    case "invalid_configuration":
    case "platform_rate_limit":
    case "platform_daily_limit":
      return code;
    default:
      return "provider_error";
  }
}

export function paperAnalysisPublicErrorCode(code: string) {
  switch (code) {
    case "invalid_output":
    case "invalid_json":
    case "timeout":
    case "provider_unavailable":
    case "provider_authentication_failed":
    case "provider_quota_exhausted":
    case "provider_request_budget_exhausted":
    case "not_configured":
    case "invalid_configuration":
    case "internal_error":
    case "provider_error":
    case "provider_overloaded":
    case "provider_account_rate_limit":
    case "provider_rate_limit":
    case "platform_rate_limit":
    case "platform_daily_limit":
      return code;
    case "1305":
      return "provider_overloaded";
    case "1302":
      return "provider_account_rate_limit";
    default:
      return "provider_error";
  }
}

export function paperAnalysisRetryAfterSeconds(
  code: string,
  retryAfterMs: number | null,
) {
  if (
    code !== "provider_overloaded" &&
    code !== "provider_account_rate_limit" &&
    code !== "provider_rate_limit" &&
    code !== "platform_rate_limit" &&
    code !== "platform_daily_limit"
  ) {
    return null;
  }
  const hintedSeconds =
    retryAfterMs !== null &&
    Number.isSafeInteger(retryAfterMs) &&
    retryAfterMs >= 0
      ? Math.min(86_400, Math.ceil(retryAfterMs / 1_000))
      : 0;
  if (
    code === "provider_overloaded" ||
    code === "provider_account_rate_limit" ||
    code === "provider_rate_limit"
  ) {
    return Math.max(60, hintedSeconds);
  }
  if (code === "platform_daily_limit") return hintedSeconds || 86_400;
  return hintedSeconds || 60;
}

export function safeAnalysisIdentity(value: string, fallback: string, maximum: number) {
  const trimmed = value.trim();
  return trimmed.length >= 1 &&
    trimmed.length <= maximum &&
    /^[a-zA-Z0-9._/:+-]+$/.test(trimmed)
    ? trimmed
    : fallback;
}
