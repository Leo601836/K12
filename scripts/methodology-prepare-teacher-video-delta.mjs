import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const observedPath = path.resolve(requiredArgument("--observed"));
const observedSummaryPath = path.resolve(requiredArgument("--observed-summary"));
const observedExclusionsPath = argumentValue("--observed-exclusions");
const scopesPath = path.resolve(requiredArgument("--scopes"));
const outputDirectory = path.resolve(requiredArgument("--output-dir"));
const defaultBaselineRoot = path.join(
  workspaceRoot,
  "data",
  "methodology",
  "teacher-videos",
  "runs",
);
const explicitBaselinePaths = argumentValues("--baseline").map((value) => path.resolve(value));
const baselineRoot = path.resolve(argumentValue("--baseline-root") ?? defaultBaselineRoot);
const outputInventoryPath = path.join(outputDirectory, "bilibili-inventory.jsonl");
const baselinePaths = (explicitBaselinePaths.length > 0
  ? explicitBaselinePaths
  : findInventoryFiles(baselineRoot))
  .filter((filePath) =>
    filePath !== outputInventoryPath
    && filePath !== observedPath)
  .sort();
if (baselinePaths.length === 0) {
  throw new Error("没有找到可用于去重的既有正式清单文件");
}

const baseline = baselinePaths.flatMap(readJsonLines);
const observed = readJsonLines(observedPath);
const observedExclusions = observedExclusionsPath
  ? readJsonLines(path.resolve(observedExclusionsPath))
  : [];
const observedSummary = JSON.parse(readFileSync(observedSummaryPath, "utf8"));
const scopes = readJsonLines(scopesPath);
if (scopes.length === 0 || observedSummary.teachers?.length !== scopes.length) {
  throw new Error("范围文件与观察摘要中的账号数量不一致");
}

const scopeById = new Map(scopes.map((scope) => [scope.teacher_scope_id, scope]));
const runByScopeId = new Map(
  observedSummary.teachers.map((run) => [run.teacher_scope_id, run]),
);
if (scopeById.size !== scopes.length || runByScopeId.size !== observedSummary.teachers.length) {
  throw new Error("范围或运行摘要含重复账号");
}
for (const scopeId of scopeById.keys()) {
  if (!runByScopeId.has(scopeId)) throw new Error(`观察摘要缺少范围：${scopeId}`);
}
const baselineKeys = new Set(
  baseline.map((row) =>
    [row.platform, row.external_creator_id, row.native_content_id].join("\0")),
);
const delta = observed.filter((row) =>
  !baselineKeys.has(
    [row.platform, row.external_creator_id, row.native_content_id].join("\0"),
  ));
for (const row of observed) {
  const run = runByScopeId.get(row.teacher_scope_id);
  if (!run || row.collection_run_id !== run.collection_run_id) {
    throw new Error(`${row.id} 与观察运行 ID 不一致`);
  }
}
assignRecency(delta);

const classificationCounts = countBy(delta, (row) => row.classification);
const deltaRuns = observedSummary.teachers.map((run) => {
  const scope = scopeById.get(run.teacher_scope_id);
  const observedRows = observed.filter((row) => row.teacher_scope_id === run.teacher_scope_id);
  const deltaRows = delta.filter((row) => row.teacher_scope_id === run.teacher_scope_id);
  const dates = deltaRows.map((row) => row.published_at).sort();
  return {
    ...run,
    window_inventory_rows: deltaRows.length,
    classification_counts: countBy(deltaRows, (row) => row.classification),
    newest_seen_at: dates.at(-1) ?? null,
    oldest_seen_at: dates[0] ?? null,
    delta_against_prior_inventory: {
      prior_account_inventory_rows: baseline.filter((row) =>
        row.platform === scope.platform
        && row.external_creator_id === String(scope.external_creator_id)).length,
      observed_rows: observedRows.length,
      observed_rows_already_present: observedRows.length - deltaRows.length,
      delta_inventory_rows: deltaRows.length,
    },
  };
});
const accountDeltas = deltaRuns.map((run) => ({
  teacher_scope_id: run.teacher_scope_id,
  supplied_names: run.supplied_names,
  external_creator_id: run.external_creator_id,
  pagination_complete: run.pagination_complete,
  gap_reason: run.gap_reason,
  ...run.delta_against_prior_inventory,
}));
const summary = {
  ...observedSummary,
  generated_at: [...observedSummary.teachers]
    .sort((left, right) => new Date(left.completed_at) - new Date(right.completed_at))
    .at(-1).completed_at,
  inventory_events: delta.length,
  unique_native_content_ids: new Set(delta.map((row) => row.native_content_id)).size,
  duplicate_native_content_groups: duplicateGroupCount(
    delta.map((row) => row.native_content_id),
  ),
  cross_account_association_events:
    delta.length - new Set(delta.map((row) => row.native_content_id)).size,
  unique_inventory_rows: delta.length,
  classification_counts: classificationCounts,
  topic_mapped_rows: delta.filter((row) => row.topic_mappings.length > 0).length,
  recency_ranked_rows: delta.filter((row) => row.recency_priorities.length > 0).length,
  pagination_complete_accounts: deltaRuns.filter((run) => run.pagination_complete).length,
  pagination_incomplete_accounts: deltaRuns.filter((run) => !run.pagination_complete).length,
  teachers: deltaRuns,
  surface_count_audit: {
    ...observedSummary.surface_count_audit,
    prior_inventory_rows: baseline.length,
    baseline_source_files: baselinePaths,
    observed_rows: observed.length,
    observed_rows_already_present: observed.length - delta.length,
    delta_inventory_rows: delta.length,
    delta_native_content_ids: delta.map((row) => row.native_content_id),
    account_deltas: accountDeltas,
    exclusion_audit_status: observedSummary.exclusion_ledger_rows > 0
      ? "current_probe_row_ledger_preserved_prior_aggregate_ledger_still_pending"
      : "current_probe_empty_row_ledger_preserved_prior_aggregate_ledger_still_pending",
    interpretation:
      "The delta contains only account-scope content IDs absent from every supplied prior formal inventory. Zero-delta and blocked account observations remain in the collection-run audit. It does not erase or rewrite earlier observations.",
  },
  exhaustive_claim: false,
  exhaustive_boundary:
    "This append-only delta records only new IDs from the public account surfaces reached in this run. Each account preserves its observed pagination status; blocked, hidden, private, deleted, restricted, deindexed, and other-platform content is not claimed as collected.",
};

writeNewOrIdentical(
  outputInventoryPath,
  delta.map((row) => JSON.stringify(row)).join("\n") + "\n",
);
writeNewOrIdentical(
  path.join(outputDirectory, "bilibili-exclusions.jsonl"),
  observedExclusions.map((row) => JSON.stringify(row)).join("\n")
    + (observedExclusions.length > 0 ? "\n" : ""),
);
writeNewOrIdentical(
  path.join(outputDirectory, "bilibili-summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
);
console.log(JSON.stringify({
  baseline_inventory_rows: baseline.length,
  baseline_source_files: baselinePaths,
  observed_rows: observed.length,
  observed_rows_already_present: observed.length - delta.length,
  delta_rows: delta.length,
  delta_native_content_ids: delta.map((row) => row.native_content_id),
  account_deltas: accountDeltas,
  output_directory: outputDirectory,
}, null, 2));

function findInventoryFiles(rootDirectory) {
  if (!existsSync(rootDirectory) || !statSync(rootDirectory).isDirectory()) {
    throw new Error(`既有清单目录不存在：${rootDirectory}`);
  }
  const files = [];
  for (const entry of readdirSync(rootDirectory, { withFileTypes: true })) {
    const entryPath = path.join(rootDirectory, entry.name);
    if (entry.isDirectory()) {
      files.push(...findInventoryFiles(entryPath));
    } else if (entry.isFile() && entry.name === "bilibili-inventory.jsonl") {
      files.push(path.resolve(entryPath));
    }
  }
  return files;
}

function assignRecency(rows) {
  for (const row of rows) row.recency_priorities = [];
  const byTopic = new Map();
  for (const row of rows) {
    for (const mapping of row.topic_mappings) {
      const values = byTopic.get(mapping.topic_key) ?? [];
      values.push(row);
      byTopic.set(mapping.topic_key, values);
    }
  }
  for (const [topicKey, values] of byTopic) {
    const ordered = [...values].sort((left, right) =>
      compareTextDescending(left.published_at, right.published_at)
      || compareTextDescending(left.native_content_id, right.native_content_id)
      || compareTextDescending(left.id, right.id));
    const newestYear = Math.max(...ordered.map((row) => row.published_year));
    for (const [index, row] of ordered.entries()) {
      row.recency_priorities.push({
        topic_key: topicKey,
        recency_rank: index + 1,
        recency_score_bps: Math.max(
          1000,
          10000 - (newestYear - row.published_year) * 1000,
        ),
        newest_year_for_topic: newestYear,
        policy: "newer_publication_year_and_date_higher",
      });
    }
  }
}

function compareTextDescending(left, right) {
  if (left === right) return 0;
  return left > right ? -1 : 1;
}

function readJsonLines(filePath) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    throw new Error(`缺少 JSONL：${filePath}`);
  }
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${filePath}:${index + 1} JSON 无效：${error.message}`);
      }
    });
}

function countBy(values, keyFor) {
  const result = {};
  for (const value of values) {
    const key = keyFor(value);
    result[key] = (result[key] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(result).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function duplicateGroupCount(values) {
  return Object.values(countBy(values, (value) => value)).filter((count) => count > 1).length;
}

function writeNewOrIdentical(filePath, content) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  if (existsSync(filePath)) {
    if (readFileSync(filePath, "utf8") !== content) {
      throw new Error(`拒绝覆盖不同的既有增量文件：${filePath}`);
    }
    return;
  }
  writeFileSync(filePath, content, "utf8");
}

function requiredArgument(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) throw new Error(`missing required argument ${name}`);
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function argumentValues(name) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== name) continue;
    const value = process.argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
    values.push(value);
  }
  return values;
}
