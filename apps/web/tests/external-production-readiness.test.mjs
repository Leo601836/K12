import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = new URL("../", import.meta.url);
const repositoryRoot = new URL("../../../", import.meta.url);
const verifierPath = fileURLToPath(
  new URL("scripts/production-readiness-external.mjs", repositoryRoot),
);
const productionKeys = [
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "ZHIJING_PRODUCTION_D1_DATABASE_ID",
  "ZHIJING_PRODUCTION_R2_BUCKET",
  "ZHIJING_PRODUCTION_BASE_URL",
  "ZHIJING_PRODUCTION_OIDC_ISSUER",
  "ZHIJING_PRODUCTION_OIDC_AUDIENCE",
  "ZHIJING_EXTERNAL_ACCEPTANCE_MANIFEST",
];

test("external verifier fails closed and reports every missing credential", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zhijing-external-preflight-"));
  const outputPath = join(directory, "report.json");
  try {
    const environment = { ...process.env };
    for (const key of productionKeys) delete environment[key];
    const result = spawnSync(
      process.execPath,
      [verifierPath, "--skip-network", "--allow-blocked", `--output=${outputPath}`],
      {
        cwd: new URL(".", repositoryRoot),
        encoding: "utf8",
        env: environment,
        timeout: 30_000,
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const summary = JSON.parse(result.stdout);
    assert.equal(summary.status, "blocked");
    assert.equal(summary.remoteChecksAttempted, false);
    const report = JSON.parse(await readFile(outputPath, "utf8"));
    assert.equal(report.schemaVersion, "production-readiness-external-preflight-v1");
    assert.equal(report.environmentScope, "external_cloudflare");
    assert.equal(report.acceptedExternalEnvironment, false);
    assert.equal(report.remoteMutationPerformed, false);
    assert.equal(report.configuration.complete, false);
    assert.deepEqual(
      new Set(report.configuration.missing),
      new Set(productionKeys.slice(0, 7)),
    );
    assert.equal(report.identityImplementation.status, "anonymous_demo_only");
    assert.equal(report.identityImplementation.externalIdentityRuntimeWired, false);
    assert.ok(
      report.blockers.some(
        (blocker) => blocker.id === "external_oidc_identity_not_wired_in_runtime",
      ),
    );
    assert.equal(report.acceptanceManifest.checks.passed, false);
    assert.match(report.codeIdentity.migrationSetSha256, /^[0-9a-f]{64}$/u);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("external verifier exits non-zero when acceptance is not established", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zhijing-external-strict-"));
  try {
    const environment = { ...process.env };
    for (const key of productionKeys) delete environment[key];
    const result = spawnSync(
      process.execPath,
      [verifierPath, "--skip-network", `--output=${join(directory, "report.json")}`],
      {
        cwd: new URL(".", repositoryRoot),
        encoding: "utf8",
        env: environment,
        timeout: 30_000,
      },
    );
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).acceptedExternalEnvironment, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("external verifier is read-only and requires real acceptance evidence", async () => {
  const [source, packageJson, envExample, manifestExample] = await Promise.all([
    readFile(new URL("scripts/production-readiness-external.mjs", repositoryRoot), "utf8"),
    JSON.parse(await readFile(new URL("package.json", projectRoot), "utf8")),
    readFile(new URL(".env.example", projectRoot), "utf8"),
    JSON.parse(
      await readFile(
        new URL(
          "reports/production-readiness/external-acceptance-manifest.example.json",
          repositoryRoot,
        ),
        "utf8",
      ),
    ),
  ]);
  assert.equal(
    packageJson.scripts["production:verify:external"],
    "node ../../scripts/production-readiness-external.mjs",
  );
  assert.match(envExample, /ZHIJING_PRODUCTION_D1_DATABASE_ID/u);
  assert.match(envExample, /ZHIJING_EXTERNAL_ACCEPTANCE_MANIFEST/u);
  assert.match(source, /readOnlyRemoteInspection: true/u);
  assert.match(source, /remoteMutationPerformed: false/u);
  assert.match(source, /SELECT name FROM sqlite_master/u);
  assert.doesNotMatch(source, /\b(?:INSERT|UPDATE|DELETE|DROP|CREATE)\s+(?:INTO|FROM|TABLE)/u);
  assert.equal(manifestExample.status, "pending");
  assert.equal(manifestExample.assertions.loadTest.distinctUsers, 0);
  assert.equal(manifestExample.humanApproval.decision, "pending");
});
