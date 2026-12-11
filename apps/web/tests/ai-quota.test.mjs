import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);

async function readSource(relativePath) {
  return readFile(new URL(relativePath, projectRoot), "utf8");
}

test("quota GET is a same-origin, non-consuming paper-analysis snapshot", async () => {
  const [quotaRoute, httpHelpers, rateLimitSource] = await Promise.all([
    readSource("app/api/ai/quota/route.ts"),
    readSource("lib/http.ts"),
    readSource("lib/llm/rate-limit.ts"),
  ]);

  assert.match(quotaRoute, /export async function GET\(request: Request\)/);
  assert.doesNotMatch(quotaRoute, /export async function (?:POST|PUT|PATCH|DELETE)\b/);
  assert.match(quotaRoute, /if \(!verifySameOrigin\(request\)\)/);
  assert.match(quotaRoute, /action: "paper\.analysis"/);
  assert.match(quotaRoute, /limits: AI_RATE_LIMIT_POLICIES\["paper\.analysis"\]/);
  assert.doesNotMatch(quotaRoute, /searchParams|new URL\(request\.url\)|get\(["']action["']\)/);
  assert.equal(
    quotaRoute.match(/headers: \{ Vary: "Cookie" \}/g)?.length,
    3,
    "success and both error paths must vary by the anonymous-session cookie",
  );
  assert.match(httpHelpers, /"Cache-Control": "private, no-store, max-age=0"/);

  const payloadStart = quotaRoute.indexOf('schemaVersion: "ai-local-quota-v1"');
  const payloadEnd = quotaRoute.indexOf("cookie: setCookie", payloadStart);
  assert.ok(payloadStart >= 0 && payloadEnd > payloadStart);
  const publicPayload = quotaRoute.slice(payloadStart, payloadEnd);
  assert.match(publicPayload, /scope: "anonymous_session"/);
  assert.match(publicPayload, /unit: "local_attempt"/);
  assert.match(publicPayload, /provider: \{ remainingKnown: false \}/);
  assert.doesNotMatch(
    publicPayload,
    /requestCount|subjectHash|sessionHash|ipHash|ipPer|sharedNetworkMinute|sharedNetworkDay/,
  );
  assert.doesNotMatch(publicPayload, /provider[^\n]*(?:limit|remaining|used|balance)\s*:/i);

  const readStart = rateLimitSource.indexOf(
    "export async function readAiRateLimitQuota",
  );
  const readEnd = rateLimitSource.indexOf("async function rateLimitIpHash", readStart);
  assert.ok(readStart >= 0 && readEnd > readStart);
  const readOnlyQuota = rateLimitSource.slice(readStart, readEnd);
  assert.match(readOnlyQuota, /await Promise\.all\(\[/);
  assert.match(readOnlyQuota, /readBucketCount\(/);
  assert.match(readOnlyQuota, /projectAiRateLimitQuota\(/);
  assert.doesNotMatch(readOnlyQuota, /enforceAiRateLimit|\.insert\s*\(|onConflictDoUpdate/);

  const readerStart = rateLimitSource.indexOf("async function readBucketCount");
  const readerEnd = rateLimitSource.indexOf("function requiredResetAt", readerStart);
  assert.ok(readerStart >= 0 && readerEnd > readerStart);
  const bucketReader = rateLimitSource.slice(readerStart, readerEnd);
  assert.match(bucketReader, /rateLimitBuckets\.findFirst\(/);
  assert.doesNotMatch(bucketReader, /\.insert\s*\(|onConflictDoUpdate/);
});

test("all AI-consuming POST routes use the central action policies", async () => {
  const routes = await Promise.all([
    readSource("app/api/papers/[id]/extract/route.ts"),
    readSource("app/api/papers/[id]/analysis/route.ts"),
    readSource("app/api/ai/tutor/route.ts"),
  ]);
  const expectedActions = ["paper.extract", "paper.analysis", "ai.tutor"];

  routes.forEach((route, index) => {
    const action = expectedActions[index];
    assert.match(route, /import \{ AI_RATE_LIMIT_POLICIES \}/);
    assert.match(route, /await enforceAiRateLimit\(\{/);
    assert.match(route, new RegExp(`action: "${action.replace(".", "\\.")}"`));
    assert.match(
      route,
      new RegExp(`limits: AI_RATE_LIMIT_POLICIES\\["${action.replace(".", "\\.")}"\\]`),
    );
    assert.doesNotMatch(route, /limits:\s*\{\s*sessionPerMinute:/);
  });
});

test("product keeps a prominent, throttled and accurately labelled quota banner", async () => {
  const product = await readSource("public/product/index.html");
  const quotaPosition = product.indexOf('class="quota-shell"');
  const truthPosition = product.indexOf('id="truthBanner"');

  assert.ok(quotaPosition >= 0 && truthPosition > quotaPosition);
  assert.match(
    product,
    /id="aiQuotaBanner"[^>]*role="group"[^>]*aria-labelledby="aiQuotaTitle"/,
  );
  assert.doesNotMatch(
    product.match(/<div class="quota-banner[^>]+>/)?.[0] ?? "",
    /aria-live|aria-atomic/,
  );
  for (const id of [
    "aiQuotaValue",
    "aiQuotaState",
    "aiQuotaReset",
    "aiQuotaNote",
    "aiQuotaRefresh",
  ]) {
    assert.match(product, new RegExp(`id="${id}"`));
  }
  assert.match(product, /apiRequest\("\/api\/ai\/quota"\)/);
  assert.match(product, /Date\.now\(\)-runtime\.quotaObservedAt<30_000/);
  assert.match(product, /refreshAiQuota\(\{force:true\}\)/);
  assert.match(product, /失败尝试也可能计入/);
  assert.match(product, /不代表智谱账户余额/);
  assert.match(product, /当前匿名会话快照/);
  assert.match(product, /北京时间 00:00 重置/);
  assert.match(product, /当前会话今日剩余 \$\{remaining\} \/ \$\{limit\}/);
  assert.match(product, /quota\.limitMode==="unlimited_local"/);
  assert.match(product, /value\.textContent="本地测试：不限制"/);
  assert.match(product, /status\.textContent="当前可提交诊断"/);
  assert.match(product, /note\.textContent="仅本机测试模式；模型服务与输出校验仍有效"/);
  assert.match(product, /reset\.hidden=true;reset\.textContent=""/);
  const unlimitedStart = product.indexOf('if(quota.limitMode==="unlimited_local"){');
  const unlimitedEnd = product.indexOf("reset.hidden=false;", unlimitedStart);
  assert.ok(unlimitedStart >= 0 && unlimitedEnd > unlimitedStart);
  const unlimitedBannerBranch = product.slice(unlimitedStart, unlimitedEnd);
  assert.match(unlimitedBannerBranch, /providerCode==="provider_account_rate_limit"/);
  assert.match(unlimitedBannerBranch, /providerCode==="provider_rate_limit"/);
  assert.match(unlimitedBannerBranch, /模型账户限流/);
  assert.match(unlimitedBannerBranch, /模型接口限流/);
  assert.match(unlimitedBannerBranch, /模型服务繁忙/);
  assert.match(
    product,
    /const quota=runtime\.quota;if\(!quota\|\|quota\.limitMode==="unlimited_local"\)return;/,
    "unlimited local mode must not schedule a quota reset timer",
  );
  assert.match(
    product,
    /if\(quota\.limitMode==="unlimited_local"\)return null;\s*const dailyRemaining=/,
    "unlimited local mode must bypass local quota blocking before reading counters",
  );
  assert.match(
    product,
    /runtime\.quota\?\.limitMode==="unlimited_local"&&\(latest\.code==="platform_daily_limit"\|\|latest\.code==="platform_rate_limit"\)\?\{until:0,code:null\}:latest/,
    "unlimited local mode must clear a persisted local quota cooldown without clearing provider cooldowns",
  );
  assert.match(product, /providerCode==="provider_account_rate_limit"/);
  assert.match(product, /模型账户限流/);
  assert.match(product, /providerCode==="provider_rate_limit"/);
  assert.match(product, /模型接口限流/);
  assert.match(product, /模型服务繁忙/);
  assert.match(product, /function analysisSubmissionBlocked\(/);
  assert.match(product, /button\.disabled=analysisSubmissionBlocked\(\)/);
  assert.match(product, /analysisSubmissionBlocked\(paper\)\?"disabled"/);
  assert.match(product, /const quotaBlock=analysisQuotaBlock\(\);if\(quotaBlock\)/);
  assert.match(product, /\.quota-refresh\{grid-column:2;grid-row:1\}/);
  assert.match(product, /\.quota-meta\{grid-column:1\/-1;grid-row:2\}/);
  assert.match(product, /quota-detail#aiQuotaNote\{display:none\}/);
});
