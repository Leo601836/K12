import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = path.join(workspaceRoot, "apps", "web");
const argumentsMap = parseArguments(process.argv.slice(3));
const command = process.argv[2] ?? "status";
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
  path.join(webRoot, "work", "foundation-daily"),
);
const reportsRoot = resolveConfiguredPath(
  argumentsMap["reports-root"] ?? process.env.FOUNDATION_DAILY_REPORTS_ROOT,
  path.join(workspaceRoot, "reports", "foundation", "daily-runs"),
);
const lockPath = path.join(runtimeRoot, "lock");
const lockOwnerPath = path.join(lockPath, "owner.json");
const activeStatePath = path.join(runtimeRoot, "active-run.json");
const defaultLeaseMilliseconds = 6 * 60 * 60 * 1000;
const requestedLease = Number(
  argumentsMap["lock-ttl-ms"] ?? process.env.FOUNDATION_DAILY_LOCK_TTL_MS ?? defaultLeaseMilliseconds,
);
const leaseMilliseconds = Number.isFinite(requestedLease)
  ? Math.max(15 * 60 * 1000, Math.min(24 * 60 * 60 * 1000, requestedLease))
  : defaultLeaseMilliseconds;

const collectionRanks = new Map([
  ["download_failed", 0],
  ["unavailable", 1],
  ["verified_link", 2],
  ["downloaded", 3],
  ["not_applicable", Number.POSITIVE_INFINITY],
]);
const provenanceRanks = new Map([
  ["secondary_verified", 0],
  ["authorized_mirror", 1],
  ["official_primary", 2],
]);
const completenessRanks = new Map([
  [null, 0],
  ["unknown", 0],
  ["partial", 1],
  ["complete", 2],
]);

try {
  if (command === "begin") {
    await beginRun();
  } else if (command === "finish") {
    await finishRun();
  } else if (command === "status") {
    await printStatus();
  } else {
    throw new Error("Usage: node scripts/foundation-daily-update.mjs <begin|finish|status>");
  }
} catch (error) {
  console.error(`[foundation:daily:${command}] ${error.stack ?? error.message ?? error}`);
  process.exitCode = 1;
}

async function beginRun() {
  await mkdir(runtimeRoot, { recursive: true });
  await mkdir(inboxDirectory, { recursive: true });
  await recoverOrRejectExistingRun();

  let acquired = false;
  try {
    await mkdir(lockPath);
    acquired = true;
    const startedAt = new Date().toISOString();
    const runId = `${compactTimestamp(startedAt)}-${randomUUID()}`;
    const runDirectory = path.join(runtimeRoot, "runs", runId);
    const baselineDirectory = path.join(runDirectory, "baseline-manifests");
    await mkdir(baselineDirectory, { recursive: true });
    await writeJson(lockOwnerPath, {
      run_id: runId,
      pid: process.pid,
      hostname: os.hostname(),
      started_at: startedAt,
      lease_expires_at: new Date(Date.parse(startedAt) + leaseMilliseconds).toISOString(),
    });

    const baseline = await snapshotManifests(manifestDirectory);
    for (const manifest of baseline.manifests) {
      await copyFile(
        path.join(manifestDirectory, manifest.name),
        path.join(baselineDirectory, manifest.name),
      );
    }
    const state = {
      schema_version: 1,
      run_id: runId,
      status: "begun",
      started_at: startedAt,
      updated_at: startedAt,
      workspace_root: workspaceRoot,
      manifest_directory: manifestDirectory,
      inbox_directory: inboxDirectory,
      runtime_directory: runDirectory,
      baseline_directory: baselineDirectory,
      baseline,
      merge: null,
      steps: [],
      warnings: [],
    };
    await writeJsonExclusive(activeStatePath, state);
    console.log(
      JSON.stringify(
        {
          status: "begun",
          run_id: runId,
          archive_window: [2012, currentShanghaiYear()],
          baseline_records: baseline.total_records,
          inbox: relativeOrAbsolute(inboxDirectory),
          next: "Add candidate JSONL files, run foundation:merge, then foundation:daily:finish",
        },
        null,
        2,
      ),
    );
  } catch (error) {
    if (acquired) {
      const destination = path.join(
        runtimeRoot,
        "abandoned",
        `begin-failed-${compactTimestamp(new Date().toISOString())}`,
        "lock",
      );
      await movePreserving(lockPath, destination).catch(() => {});
    }
    throw error;
  }
}

async function finishRun() {
  let state = await readJson(activeStatePath, "active daily-run state");
  const owner = await readJson(lockOwnerPath, "daily-run lock owner");
  if (!state?.run_id || owner?.run_id !== state.run_id) {
    throw new Error("Daily update lock and active state do not identify the same run");
  }
  if (state.status !== "merged" || !state.merge?.completed_at) {
    throw new Error("Run the candidate merge successfully before finishing the daily update");
  }

  const runDirectory = state.runtime_directory;
  const logsDirectory = path.join(runDirectory, "logs");
  await mkdir(logsDirectory, { recursive: true });
  state.status = "finishing";
  state.updated_at = new Date().toISOString();
  await writeJson(activeStatePath, state);
  await refreshLease(state.run_id);

  try {
    await assertManifestMonotonic(state);
    await runNodeStep(state, "extract", path.join(workspaceRoot, "scripts", "foundation-extract.mjs"), [], workspaceRoot);
    await assertManifestMonotonic(state);
    await runNodeStep(state, "audit", path.join(workspaceRoot, "scripts", "foundation-audit.mjs"), [], workspaceRoot);
    await assertManifestMonotonic(state);
    await preflightAppendOnlyImport(state);
    await runNodeStep(
      state,
      "import-append-only-apply",
      path.join(workspaceRoot, "scripts", "foundation-import.mjs"),
      ["--append-only", "--apply"],
      workspaceRoot,
    );
    await runNodeStep(
      state,
      "stats",
      path.join(webRoot, "scripts", "foundation-stats.mjs"),
      [],
      webRoot,
    );
    await assertManifestMonotonic(state);

    const finalSnapshot = await snapshotManifests(manifestDirectory);
    let archiveResult;
    try {
      archiveResult = await archiveCandidateInputs(state);
    } catch (archiveError) {
      archiveResult = { archived: [], warnings: [`Candidate archive failed: ${archiveError.message}`] };
    }
    state.warnings.push(...archiveResult.warnings);
    state.status = "succeeded";
    state.completed_at = new Date().toISOString();
    state.updated_at = state.completed_at;
    state.final = finalSnapshot;
    state.candidate_archive = archiveResult.archived;
    const report = buildReport(state, "succeeded", finalSnapshot, null);
    const reportPath = await writeImmutableReport(state, report);
    state.report_path = relativeOrAbsolute(reportPath);
    await writeJson(activeStatePath, state);
    const closeWarnings = await closeRunRuntime(state, "final");
    if (closeWarnings.length) {
      console.warn(JSON.stringify({ status: "runtime_archive_warning", warnings: closeWarnings }));
    }
    console.log(
      JSON.stringify(
        {
          status: "succeeded",
          run_id: state.run_id,
          added_records: finalSnapshot.total_records - state.baseline.total_records,
          report: relativeOrAbsolute(reportPath),
          warnings: state.warnings,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    const failure = normalizeError(error);
    const recovery = await restoreBaseline(state).catch((restoreError) => ({
      restored: false,
      error: normalizeError(restoreError),
    }));
    let finalSnapshot = null;
    try {
      finalSnapshot = await snapshotManifests(manifestDirectory);
    } catch (snapshotError) {
      state.warnings.push(`Could not snapshot restored manifests: ${snapshotError.message}`);
    }
    state.status = "failed";
    state.completed_at = new Date().toISOString();
    state.updated_at = state.completed_at;
    state.failure = failure;
    state.recovery = recovery;
    state.final = finalSnapshot;
    await writeJson(activeStatePath, state).catch(() => {});
    try {
      const reportPath = await writeImmutableReport(
        state,
        buildReport(state, "failed", finalSnapshot, failure),
      );
      state.report_path = relativeOrAbsolute(reportPath);
      await writeJson(activeStatePath, state).catch(() => {});
    } catch (reportError) {
      console.error(`[foundation:daily:finish] Could not write failure report: ${reportError.message}`);
    }
    const closeWarnings = await closeRunRuntime(state, "failed");
    if (closeWarnings.length) {
      console.error(`[foundation:daily:finish] Runtime archive warnings: ${closeWarnings.join("; ")}`);
    }
    throw new Error(
      `Daily update ${state.run_id} failed; manifests restored=${Boolean(recovery.restored)}: ${failure.message}`,
      { cause: error },
    );
  }
}

async function preflightAppendOnlyImport(state) {
  const importerPath = path.join(workspaceRoot, "scripts", "foundation-import.mjs");
  const importerSource = await readFile(importerPath, "utf8");
  if (!importerSource.includes("--append-only")) {
    throw new Error("foundation-import.mjs does not advertise --append-only; refusing a destructive daily import");
  }
  await runNodeStep(state, "import-append-only-plan", importerPath, ["--append-only"], workspaceRoot);
  const sqlPath = path.join(workspaceRoot, "tmp", "foundation-import.sql");
  const sql = await readFile(sqlPath, "utf8");
  const forbidden = [
    /^\s*DELETE\s+FROM\b/im,
    /^\s*DROP\b/im,
    /^\s*TRUNCATE\b/im,
    /\bREPLACE\s+INTO\b/i,
    /SET\s+collection_status\s*=\s*'expected'/i,
  ];
  const violation = forbidden.find((pattern) => pattern.test(sql));
  if (violation) {
    throw new Error(`Append-only SQL preflight rejected destructive or degrading statement (${violation})`);
  }
  state.append_only_sql_sha256 = sha256(Buffer.from(sql));
  state.updated_at = new Date().toISOString();
  await writeJson(activeStatePath, state);
}

async function runNodeStep(state, name, scriptPath, args, cwd) {
  const startedAt = new Date().toISOString();
  const logPath = path.join(state.runtime_directory, "logs", `${String(state.steps.length + 1).padStart(2, "0")}-${name}.log`);
  const step = {
    name,
    status: "running",
    started_at: startedAt,
    command: [process.execPath, relativeOrAbsolute(scriptPath), ...args],
    cwd: relativeOrAbsolute(cwd),
    log_path: relativeOrAbsolute(logPath),
  };
  state.steps.push(step);
  state.updated_at = startedAt;
  await writeJson(activeStatePath, state);
  await refreshLease(state.run_id);
  const heartbeat = setInterval(() => {
    refreshLease(state.run_id).catch((error) => {
      console.error(`[foundation:daily] Lock heartbeat failed: ${error.message}`);
    });
  }, 5 * 60 * 1000);
  heartbeat.unref();
  let result;
  try {
    result = await spawnWithLog(process.execPath, [scriptPath, ...args], cwd, logPath);
  } finally {
    clearInterval(heartbeat);
  }
  await refreshLease(state.run_id);
  step.completed_at = new Date().toISOString();
  step.duration_ms = Date.parse(step.completed_at) - Date.parse(startedAt);
  step.exit_code = result.exitCode;
  step.signal = result.signal;
  step.output_tail = result.outputTail;
  step.status = result.exitCode === 0 && !result.signal ? "succeeded" : "failed";
  state.updated_at = step.completed_at;
  await writeJson(activeStatePath, state);
  if (step.status !== "succeeded") {
    throw new Error(`${name} failed with exit=${result.exitCode} signal=${result.signal ?? "none"}`);
  }
}

function spawnWithLog(executable, args, cwd, logPath) {
  return new Promise((resolve, reject) => {
    const log = createWriteStream(logPath, { flags: "wx" });
    const child = spawn(executable, args, {
      cwd,
      env: { ...process.env, FOUNDATION_INGESTION_TRIGGER: "daily" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let outputTail = "";
    const consume = (chunk, destination) => {
      const text = chunk.toString();
      log.write(chunk);
      destination.write(chunk);
      outputTail = `${outputTail}${text}`.slice(-8_000);
    };
    child.stdout.on("data", (chunk) => consume(chunk, process.stdout));
    child.stderr.on("data", (chunk) => consume(chunk, process.stderr));
    child.on("error", (error) => {
      log.end();
      reject(error);
    });
    child.on("exit", (exitCode, signal) => {
      log.end(() => resolve({ exitCode: exitCode ?? 1, signal, outputTail }));
    });
  });
}

async function recoverOrRejectExistingRun() {
  const lock = await optionalJson(lockOwnerPath);
  const active = await optionalJson(activeStatePath);
  if (!lock && !active) return;

  if (!lock && active) {
    await recoverAbandonedState(active, "orphan-active-state");
    return;
  }
  const leaseExpiresAt = Date.parse(lock?.lease_expires_at ?? "");
  const leaseIsCurrent = Number.isFinite(leaseExpiresAt) && Date.now() <= leaseExpiresAt;
  const terminal = active && ["succeeded", "failed"].includes(active.status);
  if (!terminal && leaseIsCurrent) {
    throw new Error(
      `Daily update ${lock.run_id ?? "unknown"} already holds the lock until ${lock.lease_expires_at ?? "lease expiry"}`,
    );
  }
  if (active) await recoverAbandonedState(active, terminal ? "terminal-lock-left-behind" : "stale-lock");
  const abandonedDirectory = path.join(
    runtimeRoot,
    "abandoned",
    `${compactTimestamp(new Date().toISOString())}-${lock?.run_id ?? "unknown"}`,
  );
  await movePreserving(lockPath, path.join(abandonedDirectory, "lock"));
}

async function refreshLease(runId) {
  const owner = await readJson(lockOwnerPath, "daily-run lock owner");
  if (owner.run_id !== runId) throw new Error("Cannot refresh a lock owned by another daily run");
  const heartbeatAt = new Date().toISOString();
  owner.heartbeat_at = heartbeatAt;
  owner.lease_expires_at = new Date(Date.parse(heartbeatAt) + leaseMilliseconds).toISOString();
  await writeJson(lockOwnerPath, owner);
}

async function recoverAbandonedState(state, reason) {
  let recovery = { restored: false, skipped: false };
  if (!["succeeded", "failed"].includes(state.status)) {
    recovery = await restoreBaseline(state);
    state.status = "failed";
    state.completed_at = new Date().toISOString();
    state.failure = {
      name: "AbandonedDailyRun",
      message: `Recovered ${reason} before starting a new run`,
    };
    state.recovery = recovery;
    try {
      await writeImmutableReport(
        state,
        buildReport(state, "failed", await snapshotManifests(manifestDirectory), state.failure),
      );
    } catch (error) {
      console.error(`[foundation:daily:begin] Could not write abandoned-run report: ${error.message}`);
    }
  } else {
    recovery = { restored: false, skipped: true, reason: "terminal run" };
  }
  const abandonedDirectory = path.join(
    runtimeRoot,
    "abandoned",
    `${compactTimestamp(new Date().toISOString())}-${state.run_id ?? "unknown"}`,
  );
  await movePreserving(activeStatePath, path.join(abandonedDirectory, "state.json"));
  console.warn(
    JSON.stringify({ status: "recovered_abandoned_run", run_id: state.run_id, reason, recovery }),
  );
}

async function restoreBaseline(state) {
  if (!state?.baseline_directory || !state?.baseline?.manifests) {
    throw new Error("Active state does not contain a restorable manifest baseline");
  }
  const restored = [];
  for (const manifest of state.baseline.manifests) {
    const source = path.join(state.baseline_directory, manifest.name);
    const target = path.join(manifestDirectory, manifest.name);
    const bytes = await readFile(source);
    if (sha256(bytes) !== manifest.sha256) {
      throw new Error(`Baseline backup hash mismatch for ${manifest.name}`);
    }
    await writeFile(target, bytes, { flush: true });
    restored.push(manifest.name);
  }
  const snapshot = await snapshotManifests(manifestDirectory);
  for (const manifest of state.baseline.manifests) {
    const restoredManifest = snapshot.manifests.find((item) => item.name === manifest.name);
    if (!restoredManifest || restoredManifest.sha256 !== manifest.sha256) {
      throw new Error(`Manifest restore verification failed for ${manifest.name}`);
    }
  }
  return { restored: true, manifests: restored, verified_at: new Date().toISOString() };
}

async function assertManifestMonotonic(state) {
  const baselineDirectory = state.baseline_directory;
  for (const manifest of state.baseline.manifests) {
    const baselineRecords = parseJsonLines(
      await readFile(path.join(baselineDirectory, manifest.name), "utf8"),
      `baseline/${manifest.name}`,
    );
    const currentRecords = parseJsonLines(
      await readFile(path.join(manifestDirectory, manifest.name), "utf8"),
      manifest.name,
    );
    if (currentRecords.length < baselineRecords.length) {
      throw new Error(`${manifest.name} record count decreased`);
    }
    const currentById = new Map(currentRecords.map((record) => [record.id, record]));
    for (const previous of baselineRecords) {
      const current = currentById.get(previous.id);
      if (!current) throw new Error(`${manifest.name} deleted baseline record ${previous.id}`);
      assertRankNotLower(
        collectionRanks,
        previous.collection_status,
        current.collection_status,
        `${previous.id} collection_status`,
      );
      if (previous.provenance_level && current.provenance_level) {
        assertRankNotLower(
          provenanceRanks,
          previous.provenance_level,
          current.provenance_level,
          `${previous.id} provenance_level`,
        );
      }
      assertRankNotLower(
        completenessRanks,
        previous.completeness ?? null,
        current.completeness ?? null,
        `${previous.id} completeness`,
      );
      if (previous.collection_status === "downloaded") {
        if (current.sha256 !== previous.sha256 || current.local_path !== previous.local_path) {
          throw new Error(`${previous.id} overwrote an existing downloaded asset instead of adding a SHA version`);
        }
      }
      if (previous.track === "qiangji" && previous.year < 2020 && current.collection_status !== "not_applicable") {
        throw new Error(`${previous.id} violates the pre-2020 Qiangji N/A invariant`);
      }
    }
  }
}

function assertRankNotLower(ranks, previous, current, label) {
  const previousRank = ranks.get(previous);
  const currentRank = ranks.get(current);
  if (previousRank === undefined || currentRank === undefined) return;
  if (currentRank < previousRank) throw new Error(`${label} downgraded ${previous} -> ${current}`);
  if (
    (previous === "not_applicable" || current === "not_applicable") &&
    previous !== current
  ) {
    throw new Error(`${label} changed immutable not_applicable status`);
  }
}

async function snapshotManifests(directory) {
  const names = (await readdir(directory))
    .filter((name) => name.endsWith(".jsonl"))
    .sort();
  const manifests = [];
  const globalIds = new Set();
  let totalRecords = 0;
  for (const name of names) {
    const bytes = await readFile(path.join(directory, name));
    const records = parseJsonLines(bytes.toString("utf8"), name);
    const statuses = {};
    for (const record of records) {
      if (!record.id || globalIds.has(record.id)) throw new Error(`Duplicate or missing manifest ID: ${record.id}`);
      globalIds.add(record.id);
      statuses[record.collection_status] = (statuses[record.collection_status] ?? 0) + 1;
      if (record.track === "qiangji" && record.year < 2020 && record.collection_status !== "not_applicable") {
        throw new Error(`${record.id}: pre-2020 Qiangji records must be not_applicable`);
      }
    }
    totalRecords += records.length;
    manifests.push({
      name,
      sha256: sha256(bytes),
      byte_size: bytes.length,
      records: records.length,
      statuses,
    });
  }
  return {
    captured_at: new Date().toISOString(),
    total_records: totalRecords,
    manifests,
  };
}

async function archiveCandidateInputs(state) {
  const archived = [];
  const warnings = [];
  const destinationDirectory = path.join(inboxDirectory, "processed", state.run_id);
  await mkdir(destinationDirectory, { recursive: true });
  for (const input of state.merge?.candidate_inputs ?? []) {
    const source = path.resolve(workspaceRoot, input.path);
    const inboxRoot = `${path.resolve(inboxDirectory)}${path.sep}`;
    if (!source.startsWith(inboxRoot) || path.dirname(source) !== path.resolve(inboxDirectory)) {
      warnings.push(`Candidate input was not archived because it is outside the inbox root: ${input.path}`);
      continue;
    }
    let bytes;
    try {
      bytes = await readFile(source);
    } catch {
      warnings.push(`Candidate input disappeared before archive: ${input.path}`);
      continue;
    }
    if (sha256(bytes) !== input.sha256) {
      warnings.push(`Candidate input changed after merge and was left in place: ${input.path}`);
      continue;
    }
    const destination = path.join(destinationDirectory, path.basename(source));
    try {
      const finalDestination = await movePreserving(source, destination);
      archived.push(relativeOrAbsolute(finalDestination));
    } catch (error) {
      warnings.push(`Candidate input could not be archived and was left in place: ${input.path} (${error.message})`);
    }
  }
  return { archived, warnings };
}

function buildReport(state, status, finalSnapshot, error) {
  return {
    schema_version: 1,
    run_id: state.run_id,
    status,
    started_at: state.started_at,
    completed_at: state.completed_at ?? new Date().toISOString(),
    archive_window: [2012, currentShanghaiYear()],
    policy: {
      append_only: true,
      fixed_start_year: 2012,
      future_years_extend_without_eviction: true,
      physical_deletes_allowed: false,
      downgrades_allowed: false,
      same_url_content_changes: "new_sha_version",
      qiangji_before_2020: "not_applicable_only",
    },
    baseline: state.baseline,
    final: finalSnapshot,
    delta_records:
      finalSnapshot && state.baseline
        ? finalSnapshot.total_records - state.baseline.total_records
        : null,
    merge: state.merge,
    steps: state.steps,
    append_only_sql_sha256: state.append_only_sql_sha256 ?? null,
    recovery: state.recovery ?? null,
    candidate_archive: state.candidate_archive ?? [],
    warnings: state.warnings ?? [],
    error,
  };
}

async function writeImmutableReport(state, report) {
  const date = new Date(state.started_at);
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const directory = path.join(reportsRoot, year, month, day);
  const reportPath = path.join(directory, `${state.run_id}.json`);
  await mkdir(directory, { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
    flush: true,
  });
  return reportPath;
}

async function closeRunRuntime(state, suffix) {
  const runDirectory = state.runtime_directory;
  await mkdir(runDirectory, { recursive: true });
  const warnings = [];
  try {
    await movePreserving(lockPath, path.join(runDirectory, `${suffix}-lock`));
  } catch (error) {
    warnings.push(`Could not archive lock: ${error.message}`);
  }
  try {
    await movePreserving(activeStatePath, path.join(runDirectory, `${suffix}-state.json`));
  } catch (error) {
    warnings.push(`Could not archive active state: ${error.message}`);
  }
  return warnings;
}

async function printStatus() {
  const state = await optionalJson(activeStatePath);
  const owner = await optionalJson(lockOwnerPath);
  console.log(
    JSON.stringify(
      state
        ? { active: true, lock: owner, state }
        : { active: false, runtime_root: relativeOrAbsolute(runtimeRoot) },
      null,
      2,
    ),
  );
}

async function movePreserving(source, requestedDestination) {
  await mkdir(path.dirname(requestedDestination), { recursive: true });
  let destination = requestedDestination;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      await rename(source, destination);
      return destination;
    } catch (error) {
      if (!["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error;
      destination = `${requestedDestination}-${String(attempt + 1).padStart(2, "0")}`;
    }
  }
  throw new Error(`Could not preserve ${source}; destination names are exhausted`);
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

async function readJson(filePath, label) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read ${label} at ${filePath}: ${error.message}`);
  }
}

async function optionalJson(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    flush: true,
  });
}

async function writeJsonExclusive(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
    flush: true,
  });
}

function normalizeError(error) {
  return {
    name: error?.name ?? "Error",
    message: String(error?.message ?? error),
    stack: error?.stack ?? null,
  };
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function compactTimestamp(value) {
  return value.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function currentShanghaiYear() {
  return Number(
    new Intl.DateTimeFormat("en", { timeZone: "Asia/Shanghai", year: "numeric" }).format(new Date()),
  );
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
