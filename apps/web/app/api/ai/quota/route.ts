import { jsonResponse, publicError, verifySameOrigin } from "../../../../lib/http";
import { LlmServiceError } from "../../../../lib/llm/client";
import { readAiRateLimitQuota } from "../../../../lib/llm/rate-limit";
import { AI_RATE_LIMIT_POLICIES } from "../../../../lib/llm/rate-limit-policy";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const context = await getOrCreateDemoSession(request);
    setCookie = context.setCookie;
    const quota = await readAiRateLimitQuota({
      request,
      sessionHash: context.session.tokenHash,
      action: "paper.analysis",
      limits: AI_RATE_LIMIT_POLICIES["paper.analysis"],
    });
    return jsonResponse(
      {
        schemaVersion: "ai-local-quota-v1",
        action: quota.action,
        limitMode: quota.limitMode,
        scope: "anonymous_session",
        unit: "local_attempt",
        observedAt: quota.observedAt,
        sessionExpiresAt: context.session.expiresAt.toISOString(),
        sessionDaily: {
          ...quota.session.day,
          timezone: quota.timeZone,
        },
        sessionMinute: quota.session.minute,
        localEligibility: quota.localEligibility,
        sharedNetwork: quota.sharedNetwork,
        provider: { remainingKnown: false },
      },
      {
        cookie: setCookie,
        headers: { Vary: "Cookie" },
      },
    );
  } catch (error) {
    if (error instanceof LlmServiceError) {
      return jsonResponse(
        { error: error.message, code: error.code },
        { status: error.status, cookie: setCookie, headers: { Vary: "Cookie" } },
      );
    }
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie, headers: { Vary: "Cookie" } },
    );
  }
}
