import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const allowBlocked = process.argv.includes("--allow-blocked");
const skipNetwork = process.argv.includes("--skip-network");
const outputPath = resolve(
  readArg("--output") ??
    resolve(root, "reports", "production-readiness", "external-environment-preflight.json"),
);
const acceptanceManifestPath =
  readArg("--acceptance-manifest") ??
  process.env.ZHIJING_EXTERNAL_ACCEPTANCE_MANIFEST ??
  null;
const config = readConfiguration(process.env);
const configurationChecks = validateConfiguration(config);
const codeIdentity = await buildCodeIdentity();
const identityImplementation = await inspectExternalIdentityImplementation();
const acceptanceManifest = acceptanceManifestPath
  ? await readJsonIfExists(resolve(acceptanceManifestPath))
  : null;
const manifestChecks = validateAcceptanceManifest({
  manifest: acceptanceManifest,
  config,
  codeIdentity,
});

let remoteChecks = emptyRemoteChecks();
let remoteChecksAttempted = false;
if (configurationChecks.complete && !skipNetwork) {
  remoteChecksAttempted = true;
  remoteChecks = await inspectRemoteEnvironment(config);
}

const acceptedExternalEnvironment =
  configurationChecks.complete &&
  remoteChecksAttempted &&
  Object.values(remoteChecks).every((check) => check.passed) &&
  identityImplementation.externalIdentityRuntimeWired &&
  manifestChecks.passed;
const report = {
  schemaVersion: "production-readiness-external-preflight-v1",
  generatedAt: new Date().toISOString(),
  environmentScope: "external_cloudflare",
  status: acceptedExternalEnvironment ? "accepted" : "blocked",
  productionDeploymentStatus: acceptedExternalEnvironment
    ? "accepted_external_environment"
    : "pending_external_environment_acceptance",
  acceptedExternalEnvironment,
  targetDistinctUsers: 100_000,
  readOnlyRemoteInspection: true,
  remoteMutationPerformed: false,
  remoteChecksAttempted,
  configuration: configurationChecks,
  environmentFingerprint: environmentFingerprint(config),
  codeIdentity,
  identityImplementation,
  remoteChecks,
  acceptanceManifest: {
    configured: Boolean(acceptanceManifestPath),
    loaded: acceptanceManifest !== null,
    pathHint: acceptanceManifestPath ? basenameOnly(acceptanceManifestPath) : null,
    checks: manifestChecks,
  },
  blockers: blockersFor({
    configurationChecks,
    remoteChecksAttempted,
    remoteChecks,
    identityImplementation,
    manifestChecks,
    skipNetwork,
  }),
  boundary:
    "This verifier performs only read-only Cloudflare/OIDC/deployment checks. It cannot manufacture a 100k load run, deletion propagation, minor-privacy approval, SLO/cost evidence or human sign-off; those must be supplied by the real isolated production acceptance environment and bound to the current code digests.",
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(
  JSON.stringify({
    status: report.status,
    acceptedExternalEnvironment,
    remoteChecksAttempted,
    missingConfiguration: configurationChecks.missing,
    invalidConfiguration: configurationChecks.invalid,
    blockerCount: report.blockers.length,
    outputPath,
  }),
);
if (!acceptedExternalEnvironment && !allowBlocked) process.exitCode = 1;

function readConfiguration(environment) {
  return {
    apiToken: clean(environment.CLOUDFLARE_API_TOKEN),
    accountId: clean(environment.CLOUDFLARE_ACCOUNT_ID),
    d1DatabaseId: clean(environment.ZHIJING_PRODUCTION_D1_DATABASE_ID),
    r2Bucket: clean(environment.ZHIJING_PRODUCTION_R2_BUCKET),
    baseUrl: clean(environment.ZHIJING_PRODUCTION_BASE_URL),
    oidcIssuer: clean(environment.ZHIJING_PRODUCTION_OIDC_ISSUER),
    oidcAudience: clean(environment.ZHIJING_PRODUCTION_OIDC_AUDIENCE),
  };
}

function validateConfiguration(value) {
  const validators = {
    CLOUDFLARE_API_TOKEN: Boolean(value.apiToken),
    CLOUDFLARE_ACCOUNT_ID: /^[0-9a-f]{32}$/iu.test(value.accountId),
    ZHIJING_PRODUCTION_D1_DATABASE_ID:
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
        value.d1DatabaseId,
      ) && value.d1DatabaseId !== "00000000-0000-4000-8000-000000000000",
    ZHIJING_PRODUCTION_R2_BUCKET:
      /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/u.test(value.r2Bucket) &&
      value.r2Bucket !== "site-creator-r2",
    ZHIJING_PRODUCTION_BASE_URL: isExternalHttpsUrl(value.baseUrl),
    ZHIJING_PRODUCTION_OIDC_ISSUER: isExternalHttpsUrl(value.oidcIssuer),
    ZHIJING_PRODUCTION_OIDC_AUDIENCE: value.oidcAudience.length >= 3,
  };
  const valuesByName = {
    CLOUDFLARE_API_TOKEN: value.apiToken,
    CLOUDFLARE_ACCOUNT_ID: value.accountId,
    ZHIJING_PRODUCTION_D1_DATABASE_ID: value.d1DatabaseId,
    ZHIJING_PRODUCTION_R2_BUCKET: value.r2Bucket,
    ZHIJING_PRODUCTION_BASE_URL: value.baseUrl,
    ZHIJING_PRODUCTION_OIDC_ISSUER: value.oidcIssuer,
    ZHIJING_PRODUCTION_OIDC_AUDIENCE: value.oidcAudience,
  };
  const missing = Object.keys(validators).filter((name) => !valuesByName[name]);
  const invalid = Object.entries(validators)
    .filter(([name, passed]) => valuesByName[name] && !passed)
    .map(([name]) => name);
  return {
    complete: Object.values(validators).every(Boolean),
    missing,
    invalid,
    present: Object.fromEntries(
      Object.entries(valuesByName).map(([name, item]) => [name, Boolean(item)]),
    ),
    secretsRedacted: true,
  };
}

async function inspectRemoteEnvironment(value) {
  const headers = { Authorization: `Bearer ${value.apiToken}` };
  const apiBase = "https://api.cloudflare.com/client/v4";
  const token = await checkedFetch(`${apiBase}/user/tokens/verify`, { headers }, (data) =>
    cloudflareSuccess(data) && data?.result?.status === "active",
  );
  const d1 = await checkedFetch(
    `${apiBase}/accounts/${encodeURIComponent(value.accountId)}/d1/database/${encodeURIComponent(value.d1DatabaseId)}`,
    { headers },
    cloudflareSuccess,
  );
  const r2 = await checkedFetch(
    `${apiBase}/accounts/${encodeURIComponent(value.accountId)}/r2/buckets/${encodeURIComponent(value.r2Bucket)}`,
    { headers },
    cloudflareSuccess,
  );
  const health = await checkedFetch(
    `${value.baseUrl.replace(/\/$/u, "")}/api/health`,
    { headers: { Accept: "application/json" } },
    (data) =>
      data?.status === "ready" &&
      data?.database === "ready" &&
      data?.storage === "configured",
  );
  const discovery = await checkedFetch(
    `${value.oidcIssuer.replace(/\/$/u, "")}/.well-known/openid-configuration`,
    { headers: { Accept: "application/json" } },
    (data) =>
      typeof data?.issuer === "string" &&
      trimSlash(data.issuer) === trimSlash(value.oidcIssuer) &&
      isExternalHttpsUrl(data?.jwks_uri ?? ""),
  );
  const schema = token.passed && d1.passed
    ? await checkedFetch(
        `${apiBase}/accounts/${encodeURIComponent(value.accountId)}/d1/database/${encodeURIComponent(value.d1DatabaseId)}/query`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            sql: "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('production_subjects','production_subject_sessions','learning_rounds','specialization_programs','specialization_content_candidate_queue') ORDER BY name",
          }),
        },
        (data) => {
          if (!cloudflareSuccess(data)) return false;
          const resultRows = data?.result?.[0]?.results;
          const names = new Set(
            Array.isArray(resultRows)
              ? resultRows.map((row) => row?.name).filter((name) => typeof name === "string")
              : [],
          );
          return [
            "production_subjects",
            "production_subject_sessions",
            "learning_rounds",
            "specialization_programs",
            "specialization_content_candidate_queue",
          ].every((name) => names.has(name));
        },
      )
    : { passed: false, status: "prerequisite_failed" };
  return { token, d1, r2, deploymentHealth: health, oidcDiscovery: discovery, schema };
}

function emptyRemoteChecks() {
  return Object.fromEntries(
    ["token", "d1", "r2", "deploymentHealth", "oidcDiscovery", "schema"].map(
      (name) => [name, { passed: false, status: "not_attempted" }],
    ),
  );
}

async function checkedFetch(url, init, validator) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const data = await response.json().catch(() => null);
    const passed = response.ok && Boolean(validator(data));
    return {
      passed,
      status: passed ? "passed" : response.ok ? "response_contract_failed" : "http_failed",
      httpStatus: response.status,
    };
  } catch (error) {
    return {
      passed: false,
      status: error?.name === "AbortError" ? "timeout" : "network_failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function inspectExternalIdentityImplementation() {
  const [sessionSource, healthSource] = await Promise.all([
    readFile(resolve(root, "apps/web/lib/session.ts"), "utf8"),
    readFile(resolve(root, "apps/web/app/api/health/route.ts"), "utf8"),
  ]);
  const anonymousRuntimeWired =
    sessionSource.includes('identityKind: "anonymous"') &&
    sessionSource.includes('providerKey: "anonymous-demo-v1"');
  const externalIdentityRuntimeWired =
    sessionSource.includes('identityKind: "external"') &&
    sessionSource.includes("ZHIJING_PRODUCTION_OIDC_ISSUER") &&
    sessionSource.includes("ZHIJING_PRODUCTION_OIDC_AUDIENCE") &&
    healthSource.includes("external_oidc");
  return {
    anonymousRuntimeWired,
    externalIdentityRuntimeWired,
    status: externalIdentityRuntimeWired
      ? "external_identity_detected"
      : "anonymous_demo_only",
    passed: externalIdentityRuntimeWired,
  };
}

function validateAcceptanceManifest({ manifest, config: value, codeIdentity: identity }) {
  const required = {
    loaded: manifest !== null,
    schemaVersion:
      manifest?.schemaVersion === "production-readiness-external-acceptance-v1",
    decision: manifest?.status === "accepted",
    target: Number(manifest?.targetDistinctUsers) >= 100_000,
    environment:
      manifest?.environment?.accountId === value.accountId &&
      manifest?.environment?.d1DatabaseId === value.d1DatabaseId &&
      manifest?.environment?.r2Bucket === value.r2Bucket &&
      trimSlash(manifest?.environment?.baseUrl ?? "") === trimSlash(value.baseUrl),
    codeIdentity:
      manifest?.codeIdentity?.migrationSetSha256 === identity.migrationSetSha256 &&
      manifest?.codeIdentity?.schemaSha256 === identity.schemaSha256 &&
      manifest?.codeIdentity?.localHarnessSha256 === identity.localHarnessSha256 &&
      manifest?.codeIdentity?.externalVerifierSha256 === identity.externalVerifierSha256,
    externalIdentity: manifest?.assertions?.externalIdentity?.passed === true,
    multiUserIsolation: manifest?.assertions?.multiUserIsolation?.passed === true,
    loadTest:
      manifest?.assertions?.loadTest?.passed === true &&
      Number(manifest?.assertions?.loadTest?.distinctUsers) >= 100_000,
    retentionDeletion: manifest?.assertions?.retentionDeletion?.passed === true,
    backupDeletionPropagation:
      manifest?.assertions?.backupDeletionPropagation?.passed === true,
    minorPrivacyReview: manifest?.assertions?.minorPrivacyReview?.approved === true,
    observabilitySlo: manifest?.assertions?.observabilitySlo?.passed === true,
    costReview: manifest?.assertions?.costReview?.passed === true,
    humanApproval:
      manifest?.humanApproval?.decision === "accepted" &&
      typeof manifest?.humanApproval?.reviewerRef === "string" &&
      manifest.humanApproval.reviewerRef.trim().length > 0,
  };
  return {
    passed: Object.values(required).every(Boolean),
    checks: required,
    failedChecks: Object.entries(required)
      .filter(([, passed]) => !passed)
      .map(([name]) => name),
  };
}

async function buildCodeIdentity() {
  const migrationDirectory = resolve(root, "apps/web/drizzle");
  const migrationNames = (await readdir(migrationDirectory))
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  const migrations = await Promise.all(
    migrationNames.map(async (name) => ({
      name,
      content: await readFile(resolve(migrationDirectory, name), "utf8"),
    })),
  );
  const [schema, localHarness, externalVerifier] = await Promise.all([
    readFile(resolve(root, "apps/web/db/schema.ts"), "utf8"),
    readFile(resolve(root, "scripts/production-readiness-100k.mjs"), "utf8"),
    readFile(resolve(root, "scripts/production-readiness-external.mjs"), "utf8"),
  ]);
  return {
    migrationCount: migrationNames.length,
    lastMigration: migrationNames.at(-1) ?? null,
    migrationSetSha256: sha256(
      migrations.map((item) => `${item.name}\n${item.content}`).join("\n-- migration --\n"),
    ),
    schemaSha256: sha256(schema),
    localHarnessSha256: sha256(localHarness),
    externalVerifierSha256: sha256(externalVerifier),
  };
}

function blockersFor(input) {
  const blockers = [];
  if (!input.configurationChecks.complete) {
    blockers.push({
      id: "missing_or_invalid_production_configuration",
      missing: input.configurationChecks.missing,
      invalid: input.configurationChecks.invalid,
    });
  }
  if (input.skipNetwork) blockers.push({ id: "remote_checks_explicitly_skipped" });
  if (input.configurationChecks.complete && !input.remoteChecksAttempted) {
    blockers.push({ id: "remote_checks_not_attempted" });
  }
  for (const [name, check] of Object.entries(input.remoteChecks)) {
    if (!check.passed) blockers.push({ id: `remote_${name}_${check.status}` });
  }
  if (!input.identityImplementation.externalIdentityRuntimeWired) {
    blockers.push({ id: "external_oidc_identity_not_wired_in_runtime" });
  }
  for (const name of input.manifestChecks.failedChecks) {
    blockers.push({ id: `acceptance_manifest_${name}_failed` });
  }
  return blockers;
}

function environmentFingerprint(value) {
  return {
    account: fingerprint(value.accountId),
    d1Database: fingerprint(value.d1DatabaseId),
    r2Bucket: fingerprint(value.r2Bucket),
    baseUrlOrigin: fingerprint(safeOrigin(value.baseUrl)),
    oidcIssuerOrigin: fingerprint(safeOrigin(value.oidcIssuer)),
    apiToken: value.apiToken ? "present_redacted" : "missing",
  };
}

function fingerprint(value) {
  return value ? sha256(value).slice(0, 16) : null;
}

function safeOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

function isExternalHttpsUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname) &&
      !url.hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

function cloudflareSuccess(data) {
  return data?.success === true && Array.isArray(data?.errors) && data.errors.length === 0;
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function trimSlash(value) {
  return String(value).replace(/\/+$/u, "");
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function readArg(name) {
  const prefix = `${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function basenameOnly(value) {
  return value.replaceAll("\\", "/").split("/").at(-1) ?? null;
}

async function readJsonIfExists(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}
