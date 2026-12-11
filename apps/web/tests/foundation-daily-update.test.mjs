import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(webRoot, "../..");
const dailyScript = path.join(workspaceRoot, "scripts", "foundation-daily-update.mjs");
const mergeScript = path.join(workspaceRoot, "scripts", "foundation-merge-candidates.mjs");
const manifestNames = [
  "competition.official.jsonl",
  "gaokao.official.jsonl",
  "gaokao.secondary-verified.jsonl",
  "qiangji.official.jsonl",
];

test("daily merge is append-only and versions a changed SHA at the same URL", (t) => {
  const fixture = createFixture(t);
  const originalGaokao = readManifest(fixture, "gaokao.official.jsonl")[0];
  const originalCompetition = readManifest(fixture, "competition.official.jsonl");
  const originalQiangji = readManifest(fixture, "qiangji.official.jsonl");

  writeCandidates(fixture, [
    {
      manifest_name: "gaokao.official.jsonl",
      ...originalGaokao,
      sha256: "b".repeat(64),
      retrieved_at: "2026-07-22T03:30:00.000Z",
    },
    foundationRecord({
      id: "gaokao-2026-cn-mathematics-paper",
      year: 2026,
      subject: "mathematics",
      title: "2026 national mathematics paper",
      official_url: "https://example.edu.cn/gaokao/2026-math",
    }),
  ]);

  const merged = runScript(mergeScript, fixtureArgs(fixture));
  assert.equal(merged.status, 0, merged.stderr || merged.stdout);
  const output = JSON.parse(merged.stdout);
  assert.equal(output.status, "merged");
  assert.equal(output.versioned, 1);
  assert.equal(output.added, 1);

  const gaokao = readManifest(fixture, "gaokao.official.jsonl");
  assert.equal(gaokao.length, 3);
  assert.deepEqual(gaokao.find((record) => record.id === originalGaokao.id), originalGaokao);

  const changedVersion = gaokao.find(
    (record) => record.id !== originalGaokao.id && record.supersedes_record_id === originalGaokao.id,
  );
  assert.ok(changedVersion, "same-URL content change must append a linked version");
  assert.equal(changedVersion.official_url, originalGaokao.official_url);
  assert.equal(changedVersion.sha256, "b".repeat(64));
  assert.equal(changedVersion.content_version_of, originalGaokao.id);
  assert.match(changedVersion.id, new RegExp(`^${originalGaokao.id}--version-[a-f0-9]{16}$`));

  assert.deepEqual(readManifest(fixture, "competition.official.jsonl"), originalCompetition);
  assert.deepEqual(readManifest(fixture, "qiangji.official.jsonl"), originalQiangji);

  const state = readJson(path.join(fixture.runtimeRoot, "active-run.json"));
  assert.equal(state.status, "merged");
  assert.equal(state.baseline.total_records, 3);
  assert.equal(countManifestRecords(fixture), 5);
  assert.equal(state.merge.manifests["gaokao.official.jsonl"].before, 1);
  assert.equal(state.merge.manifests["gaokao.official.jsonl"].after, 3);
  for (const summary of Object.values(state.merge.manifests)) {
    assert.ok(summary.after >= summary.before, "a managed manifest count may never decrease");
  }
});

test("daily merge fixes the archive lower bound at 2012 and restores the baseline on rejection", (t) => {
  const fixture = createFixture(t);
  assertRejectedWithoutMutation(
    fixture,
    [foundationRecord({ id: "gaokao-2011-outside-window", year: 2011 })],
    /outside the append-only archive window 2012-/,
  );
});

test("daily merge permits only not_applicable for pre-2020 Qiangji", (t) => {
  const fixture = createFixture(t);
  const preProgram = readManifest(fixture, "qiangji.official.jsonl")[0];
  assert.equal(preProgram.year, 2019);
  assert.equal(preProgram.collection_status, "not_applicable");

  assertRejectedWithoutMutation(
    fixture,
    [{
      manifest_name: "qiangji.official.jsonl",
      ...preProgram,
      collection_status: "verified_link",
      access_status: "public_page_only",
    }],
    /Qiangji did not exist before 2020; such slots must be not_applicable/,
  );
});

test("daily merge rejects collection-status downgrades and keeps every prior record", (t) => {
  const fixture = createFixture(t, { gaokaoStatus: "downloaded" });
  const downloaded = readManifest(fixture, "gaokao.official.jsonl")[0];

  assertRejectedWithoutMutation(
    fixture,
    [{
      manifest_name: "gaokao.official.jsonl",
      ...downloaded,
      collection_status: "unavailable",
      missing_reason: "candidate temporarily disappeared",
    }],
    /collection_status downgrade downloaded -> unavailable is forbidden/,
  );
});

function createFixture(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "foundation-daily-test-"));
  const fixture = {
    root,
    manifestDirectory: path.join(root, "manifests"),
    inboxDirectory: path.join(root, "inbox"),
    runtimeRoot: path.join(root, "runtime"),
    reportsRoot: path.join(root, "reports"),
  };
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const directory of [fixture.manifestDirectory, fixture.inboxDirectory]) {
    fs.mkdirSync(directory, { recursive: true });
  }

  const gaokao = foundationRecord({
    id: "gaokao-2012-cn-all-paper",
    year: 2012,
    sha256: "a".repeat(64),
    collection_status: options.gaokaoStatus ?? "verified_link",
    access_status: options.gaokaoStatus === "downloaded" ? "public_download" : "public_page_only",
    completeness: options.gaokaoStatus === "downloaded" ? "complete" : "partial",
    ...(options.gaokaoStatus === "downloaded"
      ? {
          download_url: "https://example.edu.cn/gaokao/2012.pdf",
          local_path: "data/foundation/raw/test/gaokao-2012.pdf",
          mime_type: "application/pdf",
          byte_size: 123,
        }
      : {}),
  });
  const competition = foundationRecord({
    id: "competition-2012-cn-mathematics-syllabus",
    track: "competition",
    program: "cmo",
    year: 2012,
    subject: "mathematics",
    artifact_type: "syllabus",
    title: "2012 mathematics competition syllabus",
    official_url: "https://example.edu.cn/competition/2012",
  });
  const qiangji = foundationRecord({
    id: "qiangji-2019-cn-pre-program",
    track: "qiangji",
    program: "qiangji",
    year: 2019,
    artifact_type: "brochure",
    title: "2019 Qiangji pre-program slot",
    official_url: "https://example.edu.cn/qiangji/policy-2020",
    access_status: "not_found_on_official_site",
    collection_status: "not_applicable",
    completeness: "unknown",
    missing_reason: "program_not_established_before_2020",
  });

  writeManifest(fixture, "gaokao.official.jsonl", [gaokao]);
  writeManifest(fixture, "gaokao.secondary-verified.jsonl", []);
  writeManifest(fixture, "competition.official.jsonl", [competition]);
  writeManifest(fixture, "qiangji.official.jsonl", [qiangji]);

  const begun = runScript(dailyScript, ["begin", ...fixtureArgs(fixture)]);
  assert.equal(begun.status, 0, begun.stderr || begun.stdout);
  const output = JSON.parse(begun.stdout);
  assert.equal(output.status, "begun");
  assert.equal(output.archive_window[0], 2012);
  assert.equal(output.baseline_records, 3);
  assert.ok(fixture.root.startsWith(os.tmpdir()), "fixture must stay outside the real corpus");
  return fixture;
}

function assertRejectedWithoutMutation(fixture, candidates, messagePattern) {
  const before = snapshotManifestBytes(fixture);
  const beforeCount = countManifestRecords(fixture);
  writeCandidates(fixture, candidates);

  const merged = runScript(mergeScript, fixtureArgs(fixture));
  assert.notEqual(merged.status, 0, "invalid candidate unexpectedly merged");
  assert.match(merged.stderr, messagePattern);
  assert.deepEqual(snapshotManifestBytes(fixture), before, "failed merge must restore exact baseline bytes");
  assert.equal(countManifestRecords(fixture), beforeCount, "failed merge must not remove records");

  const state = readJson(path.join(fixture.runtimeRoot, "active-run.json"));
  assert.equal(state.status, "failed");
  assert.equal(state.recovery.restored, true);
}

function foundationRecord(overrides = {}) {
  return {
    id: "gaokao-2012-cn-all-paper",
    track: "gaokao",
    program: "gaokao",
    year: 2012,
    region_code: "CN",
    subject: "all",
    stage: "main",
    artifact_type: "paper",
    title: "2012 national paper",
    publisher: "Official education authority",
    official_url: "https://example.edu.cn/gaokao/2012",
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: "verified_link",
    provenance_level: "official_primary",
    completeness: "partial",
    retrieved_at: "2026-07-21T03:30:00.000Z",
    ...overrides,
  };
}

function fixtureArgs(fixture) {
  return [
    "--manifest-dir", fixture.manifestDirectory,
    "--inbox", fixture.inboxDirectory,
    "--runtime-root", fixture.runtimeRoot,
    "--reports-root", fixture.reportsRoot,
  ];
}

function runScript(script, argumentsList) {
  return spawnSync(process.execPath, [script, ...argumentsList], {
    cwd: workspaceRoot,
    encoding: "utf8",
    env: { ...process.env },
  });
}

function writeCandidates(fixture, records) {
  fs.writeFileSync(
    path.join(fixture.inboxDirectory, "candidates.jsonl"),
    `${records.map((record) => JSON.stringify(record)).join("\n")}\n`,
    "utf8",
  );
}

function writeManifest(fixture, name, records) {
  assert.ok(manifestNames.includes(name));
  fs.writeFileSync(
    path.join(fixture.manifestDirectory, name),
    records.length ? `${records.map((record) => JSON.stringify(record)).join("\n")}\n` : "",
    "utf8",
  );
}

function readManifest(fixture, name) {
  return fs.readFileSync(path.join(fixture.manifestDirectory, name), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function countManifestRecords(fixture) {
  return manifestNames.reduce((total, name) => total + readManifest(fixture, name).length, 0);
}

function snapshotManifestBytes(fixture) {
  return Object.fromEntries(
    manifestNames.map((name) => [
      name,
      fs.readFileSync(path.join(fixture.manifestDirectory, name), "utf8"),
    ]),
  );
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}
