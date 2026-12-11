import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  access,
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argumentsMap = parseArguments(process.argv.slice(2));
const manifestDirectory = resolveConfiguredPath(
  argumentsMap["manifest-dir"] ?? process.env.FOUNDATION_MANIFEST_DIR,
  path.join(workspaceRoot, "data", "foundation", "manifests"),
);
const inboxDirectory = resolveConfiguredPath(
  argumentsMap.inbox ?? process.env.FOUNDATION_INBOX_DIR,
  path.join(workspaceRoot, "data", "foundation", "inbox"),
);
const runtimeRoot = resolveConfiguredPath(
  argumentsMap["runtime-root"] ?? process.env.FOUNDATION_DAILY_RUNTIME_ROOT,
  path.join(workspaceRoot, "apps", "web", "work", "foundation-daily"),
);
const reportsRoot = resolveConfiguredPath(
  argumentsMap["reports-root"] ?? process.env.FOUNDATION_DAILY_REPORTS_ROOT,
  path.join(workspaceRoot, "reports", "foundation", "daily-runs"),
);
const activeStatePath = path.join(runtimeRoot, "active-run.json");
const lockOwnerPath = path.join(runtimeRoot, "lock", "owner.json");
const dryRun = Boolean(argumentsMap["dry-run"]);

const allowedManifestNames = new Set([
  "competition.official.jsonl",
  "gaokao.official.jsonl",
  "gaokao.secondary-verified.jsonl",
  "qiangji.official.jsonl",
]);
const requiredFields = [
  "id",
  "track",
  "program",
  "year",
  "region_code",
  "subject",
  "stage",
  "artifact_type",
  "title",
  "publisher",
  "official_url",
  "access_status",
  "rights_status",
  "collection_status",
  "provenance_level",
];
const collectionRanks = new Map([
  ["download_failed", 0],
  ["unavailable", 1],
  ["verified_link", 2],
  ["downloaded", 3],
]);
const provenanceRanks = new Map([
  ["secondary_verified", 0],
  ["authorized_mirror", 1],
  ["official_primary", 2],
]);
const accessRanks = new Map([
  ["not_yet_published", 0],
  ["not_found_on_official_site", 0],
  ["explicitly_not_public", 1],
  ["paid", 1],
  ["login_required", 1],
  ["public_page_only", 2],
  ["public_download", 3],
]);
const completenessRanks = new Map([
  [null, 0],
  ["unknown", 0],
  ["partial", 1],
  ["complete", 2],
]);
const allowedTracks = new Set(["gaokao", "qiangji", "competition"]);
const allowedAccessStatuses = new Set(accessRanks.keys());
const allowedRightsStatuses = new Set([
  "link_only",
  "cc_by_nc",
  "public_domain",
  "permission_required",
  "unknown",
]);
const allowedCollectionStatuses = new Set([
  ...collectionRanks.keys(),
  "not_applicable",
]);
const allowedProvenanceLevels = new Set(provenanceRanks.keys());
const identityFields = [
  "track",
  "program",
  "year",
  "region_code",
  "institution_code",
  "subject",
  "stage",
  "artifact_type",
];
const assetFields = [
  "local_path",
  "mime_type",
  "byte_size",
  "sha256",
  "resolved_url",
];
const extractionFields = [
  "extraction_status",
  "extracted_text_path",
  "extracted_text_sha256",
  "extracted_text_chars",
  "page_count",
  "archive_entry_count",
  "archive_index_path",
];

let activeState = null;
let lockVerified = false;
try {
  const state = await readJson(activeStatePath, "active daily-run state");
  activeState = state;
  const lockOwner = await readJson(lockOwnerPath, "daily-run lock owner");
  if (!state?.run_id || lockOwner?.run_id !== state.run_id) {
    throw new Error("Daily update lock and active state do not identify the same run");
  }
  if (!['begun', 'merging'].includes(state.status)) {
    throw new Error(`Daily run ${state.run_id} is not mergeable (status=${state.status})`);
  }
  if (state.merge?.completed_at) {
    throw new Error(`Daily run ${state.run_id} has already merged its inbox`);
  }
  lockVerified = true;

  const manifestStore = await loadManifests(manifestDirectory);
  const candidateFiles = await listCandidateFiles(inboxDirectory);
  const candidateInputs = [];
  const summary = {
    run_id: state.run_id,
    candidate_files: 0,
    candidate_records: 0,
    added: 0,
    updated: 0,
    versioned: 0,
    duplicates: 0,
    unchanged: 0,
    manifests: {},
  };

  for (const [name, manifest] of manifestStore) {
    summary.manifests[name] = {
      before: manifest.records.length,
      after: manifest.records.length,
      changed: false,
    };
  }

  state.status = "merging";
  state.updated_at = new Date().toISOString();
  if (!dryRun) await writeJson(activeStatePath, state);

  for (const candidatePath of candidateFiles) {
    const information = await stat(candidatePath);
    if (information.size > 32 * 1024 * 1024) {
      throw new Error(`${candidatePath} exceeds the 32 MiB candidate-file limit`);
    }
    const bytes = await readFile(candidatePath);
    const fileHash = sha256(bytes);
    const source = bytes.toString("utf8");
    const lines = source.split(/\r?\n/);
    let recordsInFile = 0;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trim();
      if (!line) continue;
      if (Buffer.byteLength(line, "utf8") > 1024 * 1024) {
        throw new Error(`${candidatePath}:${index + 1} exceeds the 1 MiB line limit`);
      }
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch (error) {
        throw new Error(`${candidatePath}:${index + 1} is invalid JSON: ${error.message}`);
      }
      assertSafeJson(parsed, `${candidatePath}:${index + 1}`);
      const { record, manifestName } = normalizeCandidate(parsed);
      validateCandidate(record, `${candidatePath}:${index + 1}`);
      await validateDownloadedAsset(record, manifestStore, `${candidatePath}:${index + 1}`);
      const outcome = mergeCandidate(
        manifestStore,
        manifestName,
        record,
        state.run_id,
        `${candidatePath}:${index + 1}`,
      );
      summary[outcome] += 1;
      summary.candidate_records += 1;
      recordsInFile += 1;
      if (summary.candidate_records > 50_000) {
        throw new Error("Candidate inbox exceeds the 50,000-record run limit");
      }
    }
    candidateInputs.push({
      path: relativeOrAbsolute(candidatePath),
      sha256: fileHash,
      byte_size: information.size,
      records: recordsInFile,
    });
  }

  for (const [name, manifest] of manifestStore) {
    const manifestSummary = summary.manifests[name];
    manifestSummary.after = manifest.records.length;
    manifestSummary.changed = manifest.changed;
    if (manifestSummary.after < manifestSummary.before) {
      throw new Error(`${name} lost records during merge`);
    }
  }

  if (!dryRun) {
    await writeManifestsTransaction(manifestStore, state);
    state.status = "merged";
    state.updated_at = new Date().toISOString();
    summary.candidate_files = candidateInputs.length;
    state.merge = {
      completed_at: state.updated_at,
      candidate_inputs: candidateInputs,
      ...summary,
    };
    await writeJson(activeStatePath, state);
  }
  summary.candidate_files = candidateInputs.length;
  console.log(JSON.stringify({ status: dryRun ? "dry_run" : "merged", ...summary }, null, 2));
} catch (error) {
  if (activeState && lockVerified && !dryRun) {
    let recovery;
    try {
      recovery = await restoreManifestBaseline(activeState);
    } catch (restoreError) {
      recovery = { restored: false, error: normalizeError(restoreError) };
    }
    activeState.status = "failed";
    activeState.completed_at = new Date().toISOString();
    activeState.updated_at = activeState.completed_at;
    activeState.failure = normalizeError(error);
    activeState.recovery = recovery;
    await writeJson(activeStatePath, activeState).catch((stateError) => {
      console.error(`[foundation:merge] Could not persist failed state: ${stateError.message}`);
    });
    try {
      const reportPath = await writeMergeFailureReport(activeState);
      activeState.report_path = relativeOrAbsolute(reportPath);
      await writeJson(activeStatePath, activeState);
    } catch (reportError) {
      console.error(`[foundation:merge] Could not write immutable failure report: ${reportError.message}`);
    }
  }
  console.error(`[foundation:merge] ${error.stack ?? error.message ?? error}`);
  process.exitCode = 1;
}

async function writeManifestsTransaction(manifestStore, state) {
  const transactionId = `${state.run_id}-${randomUUID()}`.replace(/[^A-Za-z0-9._-]/g, "-");
  const preparedDirectory = path.join(state.runtime_directory, "merge-prepared", transactionId);
  await mkdir(preparedDirectory, { recursive: true });
  const prepared = [];
  for (const [name, manifest] of manifestStore) {
    if (!manifest.changed) continue;
    const serialized = `${manifest.records.map((record) => JSON.stringify(record)).join("\n")}\n`;
    const parsed = parseJsonLines(serialized, `prepared/${name}`);
    if (parsed.length !== manifest.records.length) {
      throw new Error(`Prepared manifest verification failed for ${name}`);
    }
    const temporaryPath = path.join(preparedDirectory, name);
    await writeFile(temporaryPath, serialized, {
      encoding: "utf8",
      flag: "wx",
      flush: true,
    });
    const temporaryBytes = await readFile(temporaryPath);
    if (sha256(temporaryBytes) !== sha256(Buffer.from(serialized))) {
      throw new Error(`Prepared manifest hash verification failed for ${name}`);
    }
    prepared.push({
      name,
      targetPath: path.join(manifestDirectory, name),
      temporaryPath,
      sha256: sha256(temporaryBytes),
    });
  }
  if (!prepared.length) return;

  const originalsDirectory = path.join(state.runtime_directory, "merge-originals");
  const failedTemporaryDirectory = path.join(state.runtime_directory, "failed-merge-temporary");
  await mkdir(originalsDirectory, { recursive: true });
  try {
    for (const item of prepared) {
      const preservedOriginal = path.join(originalsDirectory, item.name);
      await rename(item.targetPath, preservedOriginal);
      await rename(item.temporaryPath, item.targetPath);
    }
    for (const item of prepared) {
      const publishedBytes = await readFile(item.targetPath);
      if (sha256(publishedBytes) !== item.sha256) {
        throw new Error(`Published manifest hash verification failed for ${item.name}`);
      }
    }
  } catch (error) {
    await restoreManifestBaseline(state);
    await mkdir(failedTemporaryDirectory, { recursive: true });
    for (const item of prepared) {
      try {
        await rename(item.temporaryPath, path.join(failedTemporaryDirectory, path.basename(item.temporaryPath)));
      } catch (moveError) {
        if (moveError.code !== "ENOENT") {
          console.error(`[foundation:merge] Could not preserve failed temporary file: ${moveError.message}`);
        }
      }
    }
    throw error;
  }
}

async function restoreManifestBaseline(state) {
  if (!state?.baseline_directory || !state?.baseline?.manifests) {
    throw new Error("Active run has no manifest baseline for rollback");
  }
  const restored = [];
  for (const manifest of state.baseline.manifests) {
    const baselinePath = path.join(state.baseline_directory, manifest.name);
    const targetPath = path.join(manifestDirectory, manifest.name);
    const bytes = await readFile(baselinePath);
    if (sha256(bytes) !== manifest.sha256) {
      throw new Error(`Baseline hash mismatch for ${manifest.name}`);
    }
    await writeFile(targetPath, bytes, { flush: true });
    restored.push(manifest.name);
  }
  for (const manifest of state.baseline.manifests) {
    const restoredBytes = await readFile(path.join(manifestDirectory, manifest.name));
    if (sha256(restoredBytes) !== manifest.sha256) {
      throw new Error(`Rollback verification failed for ${manifest.name}`);
    }
  }
  return { restored: true, manifests: restored, verified_at: new Date().toISOString() };
}

function normalizeError(error) {
  return {
    name: error?.name ?? "Error",
    message: String(error?.message ?? error),
    stack: error?.stack ?? null,
  };
}

async function writeMergeFailureReport(state) {
  const started = new Date(state.started_at);
  const reportDirectory = path.join(
    reportsRoot,
    String(started.getUTCFullYear()),
    String(started.getUTCMonth() + 1).padStart(2, "0"),
    String(started.getUTCDate()).padStart(2, "0"),
  );
  const reportPath = path.join(reportDirectory, `${state.run_id}.json`);
  const final = await snapshotManifestSummary();
  const report = {
    schema_version: 1,
    run_id: state.run_id,
    status: "failed",
    phase: "candidate_merge",
    started_at: state.started_at,
    completed_at: state.completed_at,
    archive_window: [2012, currentShanghaiYear()],
    policy: {
      append_only: true,
      physical_deletes_allowed: false,
      downgrades_allowed: false,
      same_url_content_changes: "new_sha_version",
      qiangji_before_2020: "not_applicable_only",
    },
    baseline: state.baseline,
    final,
    merge: state.merge,
    recovery: state.recovery,
    error: state.failure,
  };
  await mkdir(reportDirectory, { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
    flush: true,
  });
  return reportPath;
}

async function snapshotManifestSummary() {
  const manifests = [];
  let totalRecords = 0;
  for (const name of (await readdir(manifestDirectory)).filter((item) => item.endsWith(".jsonl")).sort()) {
    const bytes = await readFile(path.join(manifestDirectory, name));
    const records = parseJsonLines(bytes.toString("utf8"), name);
    totalRecords += records.length;
    manifests.push({
      name,
      sha256: sha256(bytes),
      byte_size: bytes.length,
      records: records.length,
    });
  }
  return { captured_at: new Date().toISOString(), total_records: totalRecords, manifests };
}

async function loadManifests(directory) {
  const names = (await readdir(directory))
    .filter((name) => allowedManifestNames.has(name))
    .sort();
  if (names.length !== allowedManifestNames.size) {
    const missing = [...allowedManifestNames].filter((name) => !names.includes(name));
    throw new Error(`Missing managed manifest files: ${missing.join(", ")}`);
  }
  const store = new Map();
  const globalIds = new Map();
  for (const name of names) {
    const source = await readFile(path.join(directory, name), "utf8");
    const records = parseJsonLines(source, name);
    const byId = new Map();
    for (const record of records) {
      if (byId.has(record.id) || globalIds.has(record.id)) {
        throw new Error(`Existing manifest ID is not globally unique: ${record.id}`);
      }
      byId.set(record.id, record);
      globalIds.set(record.id, name);
    }
    store.set(name, { records, byId, changed: false, globalIds });
  }
  return store;
}

async function listCandidateFiles(directory) {
  await mkdir(directory, { recursive: true });
  return (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => path.join(directory, entry.name))
    .sort((left, right) => left.localeCompare(right));
}

function normalizeCandidate(parsed) {
  if (!isPlainObject(parsed)) throw new Error("Every candidate must be a JSON object");
  const explicitManifest = parsed.manifest_name ?? parsed.manifest ?? null;
  const record = { ...parsed };
  delete record.manifest_name;
  delete record.manifest;
  delete record.__manifest;

  const inferredManifest = record.track === "gaokao"
    ? record.provenance_level === "secondary_verified"
      ? "gaokao.secondary-verified.jsonl"
      : "gaokao.official.jsonl"
    : record.track === "qiangji"
      ? "qiangji.official.jsonl"
      : record.track === "competition"
        ? "competition.official.jsonl"
        : null;
  const manifestName = explicitManifest ?? inferredManifest;
  if (!allowedManifestNames.has(manifestName)) {
    throw new Error(`Candidate selects an unmanaged manifest: ${manifestName}`);
  }
  if (manifestName.startsWith("qiangji") && record.track !== "qiangji") {
    throw new Error("Only qiangji records may enter qiangji.official.jsonl");
  }
  if (manifestName.startsWith("competition") && record.track !== "competition") {
    throw new Error("Only competition records may enter competition.official.jsonl");
  }
  if (manifestName.startsWith("gaokao") && record.track !== "gaokao") {
    throw new Error("Only gaokao records may enter a gaokao manifest");
  }
  if (
    manifestName === "gaokao.secondary-verified.jsonl" &&
    record.provenance_level !== "secondary_verified"
  ) {
    throw new Error("The secondary Gaokao manifest requires secondary_verified provenance");
  }
  if (
    manifestName !== "gaokao.secondary-verified.jsonl" &&
    record.provenance_level === "secondary_verified"
  ) {
    throw new Error("secondary_verified records must use gaokao.secondary-verified.jsonl");
  }
  return { record, manifestName };
}

function validateCandidate(record, label) {
  for (const field of requiredFields) {
    if (record[field] === undefined || record[field] === null || record[field] === "") {
      throw new Error(`${label}: missing required field ${field}`);
    }
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/.test(record.id)) {
    throw new Error(`${label}: id must use stable ASCII identifier characters`);
  }
  if (!allowedTracks.has(record.track)) throw new Error(`${label}: invalid track`);
  if (!Number.isInteger(record.year)) throw new Error(`${label}: year must be an integer`);
  const currentYear = currentShanghaiYear();
  if (record.year < 2012 || record.year > currentYear) {
    throw new Error(`${label}: year ${record.year} is outside the append-only archive window 2012-${currentYear}`);
  }
  if (!/^CN(?:-[0-9]{2})?$/.test(record.region_code)) {
    throw new Error(`${label}: invalid region_code`);
  }
  if (!allowedAccessStatuses.has(record.access_status)) {
    throw new Error(`${label}: invalid access_status`);
  }
  if (!allowedRightsStatuses.has(record.rights_status)) {
    throw new Error(`${label}: invalid rights_status`);
  }
  if (!allowedCollectionStatuses.has(record.collection_status)) {
    throw new Error(`${label}: invalid collection_status`);
  }
  if (!allowedProvenanceLevels.has(record.provenance_level)) {
    throw new Error(`${label}: invalid provenance_level`);
  }
  validateHttpUrl(record.official_url, `${label}: official_url`);
  if (record.download_url != null) validateHttpUrl(record.download_url, `${label}: download_url`);
  if (record.published_at != null && !isValidDate(record.published_at)) {
    throw new Error(`${label}: published_at is not a valid date`);
  }
  if (record.retrieved_at != null && !isValidDate(record.retrieved_at)) {
    throw new Error(`${label}: retrieved_at is not a valid date`);
  }
  if (record.completeness != null && !completenessRanks.has(record.completeness)) {
    throw new Error(`${label}: invalid completeness`);
  }
  if (record.track === "qiangji" && record.year < 2020) {
    if (record.collection_status !== "not_applicable") {
      throw new Error(`${label}: Qiangji did not exist before 2020; such slots must be not_applicable`);
    }
    if (record.download_url || record.local_path || record.sha256 || record.byte_size) {
      throw new Error(`${label}: pre-2020 Qiangji N/A records cannot carry downloadable content`);
    }
  }
  if (record.collection_status === "not_applicable" && record.track !== "qiangji") {
    // Other tracks may legitimately use N/A for a specific artifact, so no blanket rejection.
  }
  if (record.collection_status === "downloaded") {
    if (!/^[a-f0-9]{64}$/.test(record.sha256 ?? "")) {
      throw new Error(`${label}: downloaded records require a lowercase SHA-256`);
    }
    if (!record.local_path || !record.mime_type || !Number.isInteger(record.byte_size) || record.byte_size <= 0) {
      throw new Error(`${label}: downloaded records require local_path, mime_type, and positive byte_size`);
    }
  }
}

async function validateDownloadedAsset(record, manifestStore, label) {
  if (record.collection_status !== "downloaded") return;
  const absolutePath = path.resolve(workspaceRoot, record.local_path);
  const rawRoot = `${path.resolve(workspaceRoot, "data", "foundation", "raw")}${path.sep}`;
  if (!absolutePath.startsWith(rawRoot)) {
    throw new Error(`${label}: local_path must stay inside data/foundation/raw`);
  }
  await access(absolutePath);
  const information = await stat(absolutePath);
  if (!information.isFile()) throw new Error(`${label}: local_path is not a regular file`);
  if (information.size !== record.byte_size) {
    throw new Error(`${label}: byte_size does not match local_path`);
  }
  const actualHash = await sha256File(absolutePath);
  if (actualHash !== record.sha256) {
    throw new Error(`${label}: sha256 does not match local_path`);
  }
  for (const [, manifest] of manifestStore) {
    for (const existing of manifest.records) {
      if (
        existing.local_path === record.local_path &&
        existing.sha256 &&
        existing.sha256 !== record.sha256
      ) {
        throw new Error(
          `${label}: local_path reuses ${existing.id} with different content; use a content-addressed version path`,
        );
      }
    }
  }
}

function mergeCandidate(store, manifestName, candidate, runId, label) {
  const manifest = store.get(manifestName);
  const existingById = manifest.byId.get(candidate.id);
  if (existingById) {
    assertSameIdentity(existingById, candidate, label);
    const sourceChanged = existingById.official_url !== candidate.official_url;
    const contentChanged = Boolean(
      existingById.sha256 && candidate.sha256 && existingById.sha256 !== candidate.sha256,
    );
    if (sourceChanged || contentChanged) {
      const version = createVersionRecord(existingById, candidate, runId);
      return appendOrMergeVersion(store, manifestName, version, label);
    }
    const merged = mergeEnrichment(existingById, candidate, label);
    if (deepEqual(merged, existingById)) return "unchanged";
    replaceRecord(manifest, existingById.id, merged);
    return "updated";
  }

  const semanticMatches = manifest.records.filter(
    (record) => semanticKey(record) === semanticKey(candidate),
  );
  const exactSource = semanticMatches.find(
    (record) =>
      record.official_url === candidate.official_url &&
      (!record.sha256 || !candidate.sha256 || record.sha256 === candidate.sha256),
  );
  if (exactSource) {
    const merged = mergeEnrichment(exactSource, candidate, label);
    if (deepEqual(merged, exactSource)) return "duplicates";
    replaceRecord(manifest, exactSource.id, merged);
    return "updated";
  }

  const superseded = semanticMatches.find(
    (record) =>
      record.official_url === candidate.official_url &&
      record.sha256 &&
      candidate.sha256 &&
      record.sha256 !== candidate.sha256,
  );
  const recordToAdd = superseded
    ? {
        ...candidate,
        supersedes_record_id: superseded.id,
        content_version_of: superseded.content_version_of ?? superseded.id,
        discovered_run_id: runId,
      }
    : { ...candidate, discovered_run_id: runId };
  assertGlobalIdAvailable(store, manifestName, recordToAdd.id, label);
  manifest.records.push(recordToAdd);
  manifest.byId.set(recordToAdd.id, recordToAdd);
  manifest.globalIds.set(recordToAdd.id, manifestName);
  manifest.changed = true;
  return superseded ? "versioned" : "added";
}

function appendOrMergeVersion(store, manifestName, version, label) {
  const manifest = store.get(manifestName);
  const existingVersion = manifest.byId.get(version.id);
  if (existingVersion) {
    assertSameIdentity(existingVersion, version, label);
    if (existingVersion.official_url !== version.official_url || existingVersion.sha256 !== version.sha256) {
      throw new Error(`${label}: deterministic version ID collision for ${version.id}`);
    }
    const merged = mergeEnrichment(existingVersion, version, label);
    if (deepEqual(merged, existingVersion)) return "duplicates";
    replaceRecord(manifest, existingVersion.id, merged);
    return "updated";
  }
  assertGlobalIdAvailable(store, manifestName, version.id, label);
  manifest.records.push(version);
  manifest.byId.set(version.id, version);
  manifest.globalIds.set(version.id, manifestName);
  manifest.changed = true;
  return "versioned";
}

function createVersionRecord(existing, candidate, runId) {
  const suffix = sha256(Buffer.from(`${candidate.official_url}|${candidate.sha256 ?? "link"}`)).slice(0, 16);
  return {
    ...candidate,
    id: `${candidate.id}--version-${suffix}`,
    supersedes_record_id: existing.id,
    content_version_of: existing.content_version_of ?? existing.id,
    discovered_run_id: runId,
  };
}

function mergeEnrichment(existing, candidate, label) {
  assertSameIdentity(existing, candidate, label);
  if (existing.official_url !== candidate.official_url) {
    throw new Error(`${label}: source changes must be represented as a new version`);
  }
  assertNoDowngrade(existing, candidate, label);
  if (existing.rights_status && existing.rights_status !== candidate.rights_status) {
    throw new Error(`${label}: rights_status changes require manual review and a new record`);
  }
  if (existing.title !== candidate.title || existing.publisher !== candidate.publisher) {
    throw new Error(`${label}: title/publisher changes require a new source version`);
  }
  if (existing.sha256 && candidate.sha256 && existing.sha256 !== candidate.sha256) {
    throw new Error(`${label}: content changes must be represented as a new SHA version`);
  }

  const merged = { ...existing };
  const previousCollectionRank = statusRank(existing.collection_status);
  const candidateCollectionRank = statusRank(candidate.collection_status);
  if (candidateCollectionRank > previousCollectionRank) {
    merged.collection_status = candidate.collection_status;
    merged.missing_reason = candidate.missing_reason ?? null;
  }
  if (accessRanks.get(candidate.access_status) > accessRanks.get(existing.access_status)) {
    merged.access_status = candidate.access_status;
  }
  if (provenanceRanks.get(candidate.provenance_level) > provenanceRanks.get(existing.provenance_level)) {
    merged.provenance_level = candidate.provenance_level;
  }
  if (
    completenessRanks.get(candidate.completeness ?? null) >
    completenessRanks.get(existing.completeness ?? null)
  ) {
    merged.completeness = candidate.completeness;
  }

  for (const [key, value] of Object.entries(candidate)) {
    if (value === undefined || value === null || value === "") continue;
    if (merged[key] === undefined || merged[key] === null || merged[key] === "") {
      merged[key] = value;
    }
  }
  for (const field of [...assetFields, ...extractionFields]) {
    const value = candidate[field];
    if (value === undefined || value === null || value === "") continue;
    if (merged[field] === undefined || merged[field] === null || merged[field] === "") {
      merged[field] = value;
    }
  }
  if (candidate.download_url && candidate.download_url !== existing.download_url) {
    merged.download_url_history = uniqueStrings([
      ...(Array.isArray(existing.download_url_history) ? existing.download_url_history : []),
      existing.download_url,
      candidate.download_url,
    ]);
    merged.download_url = candidate.download_url;
  }
  if (candidate.local_path && existing.local_path && candidate.local_path !== existing.local_path) {
    if (candidate.sha256 !== existing.sha256) {
      throw new Error(`${label}: a different local_path with different SHA must be a new version`);
    }
    merged.alternate_local_paths = uniqueStrings([
      ...(Array.isArray(existing.alternate_local_paths) ? existing.alternate_local_paths : []),
      existing.local_path,
      candidate.local_path,
    ]);
  }
  if (Array.isArray(candidate.cross_check_urls)) {
    merged.cross_check_urls = uniqueStrings([
      ...(Array.isArray(existing.cross_check_urls) ? existing.cross_check_urls : []),
      ...candidate.cross_check_urls,
    ]);
  }
  if (candidate.notes && existing.notes && candidate.notes !== existing.notes) {
    merged.daily_observed_notes = uniqueStrings([
      ...(Array.isArray(existing.daily_observed_notes) ? existing.daily_observed_notes : []),
      candidate.notes,
    ]);
  }
  if (candidate.retrieved_at && isLater(candidate.retrieved_at, existing.retrieved_at)) {
    merged.first_retrieved_at = existing.first_retrieved_at ?? existing.retrieved_at ?? candidate.retrieved_at;
    merged.retrieved_at = candidate.retrieved_at;
  }
  return merged;
}

function assertNoDowngrade(existing, candidate, label) {
  if (
    existing.collection_status === "not_applicable" ||
    candidate.collection_status === "not_applicable"
  ) {
    if (existing.collection_status !== candidate.collection_status) {
      throw new Error(`${label}: not_applicable is immutable and cannot be upgraded or downgraded`);
    }
  } else if (statusRank(candidate.collection_status) < statusRank(existing.collection_status)) {
    throw new Error(
      `${label}: collection_status downgrade ${existing.collection_status} -> ${candidate.collection_status} is forbidden`,
    );
  }
  if (provenanceRanks.get(candidate.provenance_level) < provenanceRanks.get(existing.provenance_level)) {
    throw new Error(`${label}: provenance downgrade is forbidden`);
  }
  if (accessRanks.get(candidate.access_status) < accessRanks.get(existing.access_status)) {
    throw new Error(`${label}: access_status downgrade is forbidden`);
  }
  if (
    candidate.completeness != null &&
    completenessRanks.get(candidate.completeness) <
      completenessRanks.get(existing.completeness ?? null)
  ) {
    throw new Error(`${label}: completeness downgrade is forbidden`);
  }
}

function assertSameIdentity(existing, candidate, label) {
  for (const field of identityFields) {
    if ((existing[field] ?? null) !== (candidate[field] ?? null)) {
      throw new Error(`${label}: ${field} conflicts with existing record ${existing.id}`);
    }
  }
}

function assertGlobalIdAvailable(store, manifestName, id, label) {
  const manifest = store.get(manifestName);
  const owner = manifest.globalIds.get(id);
  if (owner && owner !== manifestName) {
    throw new Error(`${label}: id ${id} already belongs to ${owner}`);
  }
  if (manifest.byId.has(id)) throw new Error(`${label}: duplicate id ${id}`);
}

function replaceRecord(manifest, id, replacement) {
  const index = manifest.records.findIndex((record) => record.id === id);
  if (index < 0) throw new Error(`Internal error: cannot replace missing record ${id}`);
  manifest.records[index] = replacement;
  manifest.byId.set(id, replacement);
  manifest.changed = true;
}

function semanticKey(record) {
  return identityFields.map((field) => String(record[field] ?? "")).join("\u001f");
}

function statusRank(status) {
  if (status === "not_applicable") return Number.POSITIVE_INFINITY;
  const rank = collectionRanks.get(status);
  if (rank === undefined) throw new Error(`Unknown collection status: ${status}`);
  return rank;
}

function parseJsonLines(source, label) {
  const records = [];
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line));
    } catch (error) {
      throw new Error(`${label}:${index + 1} is invalid JSON: ${error.message}`);
    }
  }
  return records;
}

function assertSafeJson(value, label, seen = new Set()) {
  if (value === null || typeof value !== "object") return;
  if (seen.has(value)) throw new Error(`${label}: cyclic JSON is not allowed`);
  seen.add(value);
  for (const key of Object.keys(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key)) {
      throw new Error(`${label}: dangerous property ${key} is forbidden`);
    }
    assertSafeJson(value[key], label, seen);
  }
  seen.delete(value);
}

function validateHttpUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} is not a valid URL`);
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(`${label} must be an HTTP(S) URL without embedded credentials`);
  }
}

function isValidDate(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isLater(candidate, existing) {
  if (!existing) return true;
  return Date.parse(candidate) > Date.parse(existing);
}

function currentShanghaiYear() {
  return Number(
    new Intl.DateTimeFormat("en", { timeZone: "Asia/Shanghai", year: "numeric" }).format(new Date()),
  );
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value))];
}

function deepEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function readJson(filePath, label) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read ${label} at ${filePath}: ${error.message}`);
  }
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    flush: true,
  });
}

function relativeOrAbsolute(filePath) {
  const relative = path.relative(workspaceRoot, filePath);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative)
    ? relative.replaceAll("\\", "/")
    : filePath;
}

function resolveConfiguredPath(value, fallback) {
  if (!value || value === true) return fallback;
  return path.resolve(workspaceRoot, String(value));
}

function parseArguments(values) {
  const result = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!value.startsWith("--")) continue;
    const equals = value.indexOf("=");
    if (equals >= 0) {
      result[value.slice(2, equals)] = value.slice(equals + 1);
    } else if (values[index + 1] && !values[index + 1].startsWith("--")) {
      result[value.slice(2)] = values[index + 1];
      index += 1;
    } else {
      result[value.slice(2)] = true;
    }
  }
  return result;
}
