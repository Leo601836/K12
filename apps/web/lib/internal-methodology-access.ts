export type InternalMethodologyAccessResult =
  | { ok: true; principal: "reviewer_email" | "review_token" }
  | {
      ok: false;
      reason: "disabled" | "misconfigured" | "missing_credentials" | "forbidden";
      status: 404 | 401 | 403 | 503;
    };

export interface InternalMethodologyAccessConfig {
  enabled?: string;
  trustAuthHeaders?: string;
  reviewerEmails?: string;
  reviewToken?: string;
}

const reviewerEmailHeader = "oai-authenticated-user-email";
const minimumTokenLength = 48;
const maximumTokenLength = 512;

export async function authorizeInternalMethodologyRequest(
  request: Request,
  config: InternalMethodologyAccessConfig,
): Promise<InternalMethodologyAccessResult> {
  if (config.enabled !== "1") {
    return { ok: false, reason: "disabled", status: 404 };
  }

  const allowedEmails = parseReviewerEmails(config.reviewerEmails);
  const configuredToken = normalizeToken(config.reviewToken);
  const trustedEmailMode = config.trustAuthHeaders === "1" && allowedEmails.size > 0;
  if (!trustedEmailMode && !configuredToken) {
    return { ok: false, reason: "misconfigured", status: 503 };
  }

  const authenticatedEmail = request.headers
    .get(reviewerEmailHeader)
    ?.trim()
    .toLocaleLowerCase("en-US");
  if (
    trustedEmailMode
    && authenticatedEmail
    && allowedEmails.has(authenticatedEmail)
  ) {
    return { ok: true, principal: "reviewer_email" };
  }

  const authorization = request.headers.get("authorization");
  if (!authorization) {
    return authenticatedEmail
      ? { ok: false, reason: "forbidden", status: 403 }
      : { ok: false, reason: "missing_credentials", status: 401 };
  }

  const match = /^Bearer ([\x21-\x7e]+)$/.exec(authorization);
  if (!match || match[1].length > maximumTokenLength) {
    return { ok: false, reason: "forbidden", status: 403 };
  }
  if (!configuredToken) {
    return { ok: false, reason: "forbidden", status: 403 };
  }

  const matches = await constantTimeTokenMatch(match[1], configuredToken);
  return matches
    ? { ok: true, principal: "review_token" }
    : { ok: false, reason: "forbidden", status: 403 };
}

export function internalMethodologyAccessConfig(
  valueFor: (name: string) => string | undefined,
): InternalMethodologyAccessConfig {
  return {
    enabled: valueFor("METHODOLOGY_INTERNAL_REVIEW_ENABLED"),
    trustAuthHeaders: valueFor("METHODOLOGY_INTERNAL_TRUST_AUTH_HEADERS"),
    reviewerEmails: valueFor("METHODOLOGY_INTERNAL_REVIEWER_EMAILS"),
    reviewToken: valueFor("METHODOLOGY_INTERNAL_REVIEW_TOKEN"),
  };
}

function parseReviewerEmails(value: string | undefined) {
  const values = (value ?? "")
    .split(",")
    .map((item) => item.trim().toLocaleLowerCase("en-US"))
    .filter((item) => /^[^\s@]+@[^\s@]+$/.test(item))
    .slice(0, 50);
  return new Set(values);
}

function normalizeToken(value: string | undefined) {
  if (
    !value
    || value.length < minimumTokenLength
    || value.length > maximumTokenLength
    || !/^[\x21-\x7e]+$/.test(value)
    || new Set(value).size < 12
    || /(.)\1{7}/.test(value)
  ) {
    return null;
  }
  return value;
}

async function constantTimeTokenMatch(left: string, right: string) {
  const [leftDigest, rightDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(left)),
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftDigest);
  const rightBytes = new Uint8Array(rightDigest);
  let difference = 0;
  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index];
  }
  return difference === 0;
}
