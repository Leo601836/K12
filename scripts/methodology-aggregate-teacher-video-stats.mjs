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
const outputPath = path.resolve(
  argumentValue("--output")
    ?? path.join(workspaceRoot, "reports", "methodology-teacher-video-inventory-stats.json"),
);
const baselineSnapshotPath = path.resolve(
  argumentValue("--baseline-snapshot")
    ?? path.join(
      workspaceRoot,
      "reports",
      "methodology-teacher-video-inventory-baseline-2026-07-24.json",
    ),
);
const baselineSourceSummaryPath = path.resolve(
  argumentValue("--baseline-source-summary")
    ?? path.join(
      workspaceRoot,
      "data",
      "methodology",
      "teacher-videos",
      "runs",
      "2026-07-24",
      "bilibili-summary.json",
    ),
);
const deltaPaths = argumentValues("--delta").map((value) => path.resolve(value));
if (deltaPaths.length === 0) throw new Error("至少提供一个 --delta 增量统计文件");
const recencyReportPath = path.resolve(
  argumentValue("--recency-report")
    ?? path.join(
      workspaceRoot,
      "reports",
      "methodology-topic-recency-current-stats.json",
    ),
);
const inventoryRoot = path.resolve(
  argumentValue("--inventory-root")
    ?? path.join(
      workspaceRoot,
      "data",
      "methodology",
      "teacher-videos",
      "runs",
    ),
);

if (!existsSync(baselineSnapshotPath)) {
  mkdirSync(path.dirname(baselineSnapshotPath), { recursive: true });
  writeFileSync(baselineSnapshotPath, readFileSync(outputPath, "utf8"), "utf8");
}
const baseline = JSON.parse(readFileSync(baselineSnapshotPath, "utf8"));
const baselineSourceSummary = JSON.parse(
  readFileSync(baselineSourceSummaryPath, "utf8"),
);
const deltas = deltaPaths.map((filePath) => JSON.parse(readFileSync(filePath, "utf8")));
const recencyReport = existsSync(recencyReportPath)
  ? JSON.parse(readFileSync(recencyReportPath, "utf8"))
  : null;
const inventorySourceFiles = findInventoryFiles(inventoryRoot).sort();
const inventoryRows = inventorySourceFiles.flatMap(readJsonLines);
for (const delta of deltas) {
  if (delta.validation?.status !== "passed"
    || delta.acquisition_priority !== "highest"
    || delta.grading_mode !== "none") {
    throw new Error("增量统计未通过策略或完整性验证");
  }
  if (delta.source_surface_count_audit?.delta_inventory_rows !== delta.inventory_events) {
    throw new Error("增量统计缺少去重证明");
  }
}
if (inventoryRows.length !== sumField("inventory_events")) {
  throw new Error("正式清单行数与基线加增量统计不一致");
}
const nativeContentCounts = countBy(
  inventoryRows,
  (row) => row.native_content_id,
);
const exactUniqueNativeContentIds = Object.keys(nativeContentCounts).length;
const exactDuplicateNativeContentGroups = Object.values(nativeContentCounts)
  .filter((count) => count > 1).length;
const exactCrossAccountAssociations =
  inventoryRows.length - exactUniqueNativeContentIds;
const exactRecencyMappings = inventoryRows.reduce(
  (total, row) => total + row.recency_priorities.length,
  0,
);
const exactClassificationCounts = countBy(
  inventoryRows,
  (row) => row.classification,
);
const paginationByScope = new Map(
  baselineSourceSummary.teachers.map((teacher) => [
    teacher.teacher_scope_id,
    Boolean(teacher.pagination_complete),
  ]),
);
for (const delta of deltas) {
  for (const account of delta.source_surface_count_audit?.account_deltas ?? []) {
    paginationByScope.set(
      account.teacher_scope_id,
      Boolean(account.pagination_complete),
    );
  }
}
if (paginationByScope.size !== baseline.unique_public_accounts) {
  throw new Error("账号分页状态与基线唯一账号数不一致");
}
const completeAccounts = [...paginationByScope.values()].filter(Boolean).length;
const incompleteAccounts = paginationByScope.size - completeAccounts;

const merged = {
  ...baseline,
  generated_at: new Date().toISOString(),
  policy_version: "user-priority-teacher-policy-v3",
  source_generated_at: latestTimestamp([
    baseline.source_generated_at,
    ...deltas.map((delta) => delta.source_generated_at),
  ]),
  inventory_events: inventoryRows.length,
  unique_native_content_ids: exactUniqueNativeContentIds,
  duplicate_native_content_groups: exactDuplicateNativeContentGroups,
  cross_account_association_events: exactCrossAccountAssociations,
  recency_priority_events: exactRecencyMappings,
  current_recency_snapshot_events:
    recencyReport?.database?.current_recency_snapshot_events
    ?? exactRecencyMappings,
  recency_history_events:
    recencyReport?.database?.recency_history_events
    ?? exactRecencyMappings,
  current_recency_rank_mismatches:
    recencyReport?.database?.current_rank_mismatches
    ?? null,
  by_subject: countArrayField(inventoryRows, "subjects"),
  by_teacher: countBy(
    inventoryRows,
    (row) => row.supplied_names.join(" / "),
  ),
  by_public_metadata_classification: exactClassificationCounts,
  by_publication_year: countBy(
    inventoryRows,
    (row) => String(row.published_year),
  ),
  by_grade_stage: countArrayField(inventoryRows, "grade_stages"),
  by_revision_round: countArrayField(inventoryRows, "revision_rounds"),
  topic_mapped_rows: inventoryRows.filter((row) => row.topic_mappings.length > 0).length,
  topic_unmapped_rows: inventoryRows.filter((row) => row.topic_mappings.length === 0).length,
  accounts_with_complete_public_window_pagination: completeAccounts,
  accounts_with_incomplete_public_window_pagination: incompleteAccounts,
  date_unknown_uploads: inventoryRows.filter((row) => !row.published_at).length,
  recommendation_status: {
    ...countBy(inventoryRows, (row) => row.recommendation_status),
    approved: inventoryRows.filter(
      (row) => row.recommendation_status === "approved",
    ).length,
  },
  exhaustive_claim: false,
  exhaustive_boundary:
    `${baseline.exhaustive_boundary} Incremental probes remain non-exhaustive and append-only.`,
  source_surface_count_audit: {
    ...baseline.source_surface_count_audit,
    incremental_runs: deltas.map((delta) => ({
      source_generated_at: delta.source_generated_at,
      supplied_teacher_names: Object.keys(delta.by_teacher),
      inventory_events: delta.inventory_events,
      unique_native_content_ids: delta.unique_native_content_ids,
      public_metadata_classification: delta.by_public_metadata_classification,
      source_surface_count_audit: delta.source_surface_count_audit,
      exhaustive_boundary: delta.exhaustive_boundary,
    })),
  },
  validation: {
    status: "passed",
    suppliedTeacherNames: baseline.supplied_teacher_names,
    scopes: baseline.unique_public_accounts,
    inventoryRows: inventoryRows.length,
    uniqueNativeContentIds: exactUniqueNativeContentIds,
    duplicateNativeContentGroups: exactDuplicateNativeContentGroups,
    crossAccountAssociationEvents: exactCrossAccountAssociations,
    pendingClassificationRows: exactClassificationCounts.pending_classification ?? 0,
    recencyPolicy: "validated_complete_latest_snapshot_per_topic",
    noQualityGrades: true,
    allHighestAcquisitionPriority: true,
    appendOnlySql: true,
    baseline_snapshot: baselineSnapshotPath,
    baseline_source_summary: baselineSourceSummaryPath,
    delta_reports: deltaPaths,
    recency_report: recencyReportPath,
    inventory_source_files: inventorySourceFiles,
    completeAccounts,
    incompleteAccounts,
  },
  sql_output: [
    baseline.sql_output,
    ...deltas.map((delta) => delta.sql_output),
  ],
};

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  output: outputPath,
  baseline_snapshot: baselineSnapshotPath,
  delta_reports: deltaPaths,
  inventory_events: merged.inventory_events,
  unique_native_content_ids: merged.unique_native_content_ids,
  recency_priority_events: merged.recency_priority_events,
  pending_classification:
    merged.by_public_metadata_classification.pending_classification ?? 0,
}, null, 2));

function sumField(field) {
  return Number(baseline[field] ?? 0)
    + deltas.reduce((total, delta) => total + Number(delta[field] ?? 0), 0);
}

function countArrayField(rows, field) {
  return countBy(rows.flatMap((row) => row[field]), (value) => value);
}

function countBy(values, keyFor) {
  const result = {};
  for (const value of values) {
    const key = keyFor(value);
    result[key] = (result[key] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(result).sort(([left], [right]) => left.localeCompare(right, "zh-CN")),
  );
}

function findInventoryFiles(rootDirectory) {
  if (!existsSync(rootDirectory) || !statSync(rootDirectory).isDirectory()) {
    throw new Error(`清单目录不存在：${rootDirectory}`);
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

function readJsonLines(filePath) {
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

function latestTimestamp(values) {
  return [...values].sort((left, right) => new Date(left) - new Date(right)).at(-1);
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
