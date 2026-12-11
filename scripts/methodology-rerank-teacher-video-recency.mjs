import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
const deltaPaths = argumentValues("--delta").map((value) => path.resolve(value));
if (deltaPaths.length === 0) {
  throw new Error("至少提供一个 --delta 正式增量清单");
}
const outputPath = path.resolve(
  argumentValue("--output")
    ?? path.join(workspaceRoot, "tmp", "methodology-topic-recency-rerank.sql"),
);
const reportPath = path.resolve(
  argumentValue("--report")
    ?? path.join(workspaceRoot, "reports", "methodology-topic-recency-current-stats.json"),
);
const shouldApply = process.argv.includes("--apply");

const inventoryPaths = findInventoryFiles(inventoryRoot).sort();
const inventory = inventoryPaths.flatMap(readJsonLines);
const deltas = deltaPaths.flatMap(readJsonLines);
const inventoryIdSet = new Set();
const accountNativeSet = new Set();
for (const row of inventory) {
  if (inventoryIdSet.has(row.id)) throw new Error(`重复清单事件 ID：${row.id}`);
  inventoryIdSet.add(row.id);
  const accountNativeKey = [
    row.platform,
    row.external_creator_id,
    row.native_content_id,
  ].join("\0");
  if (accountNativeSet.has(accountNativeKey)) {
    throw new Error(`正式增量存在重复账号内容：${accountNativeKey}`);
  }
  accountNativeSet.add(accountNativeKey);
}
for (const row of deltas) {
  if (!inventoryIdSet.has(row.id)) {
    throw new Error(`增量行不在正式清单集合中：${row.id}`);
  }
}

const affectedTopicKeys = new Set(
  deltas.flatMap((row) => row.topic_mappings.map((mapping) => mapping.topic_key)),
);
const sourceCutoffAt = latestFormalSummaryTimestamp(deltaPaths);
const computedAt = argumentValue("--computed-at") ?? new Date(
  new Date(sourceCutoffAt).getTime() + 1000,
).toISOString();
const events = [];
for (const topicKey of [...affectedTopicKeys].sort()) {
  const rows = inventory
    .filter((row) =>
      row.topic_mappings.some((mapping) => mapping.topic_key === topicKey))
    .sort((left, right) =>
      compareTextDescending(left.published_at, right.published_at)
      || compareTextDescending(left.native_content_id, right.native_content_id)
      || compareTextDescending(left.id, right.id));
  const newestYear = Math.max(...rows.map((row) => row.published_year));
  for (const [index, row] of rows.entries()) {
    events.push({
      id: stableId("methodology-topic-recency", row.id, topicKey, computedAt),
      inventory_event_id: row.id,
      topic_key: topicKey,
      published_at: row.published_at,
      published_year: row.published_year,
      recency_rank: index + 1,
      recency_score_bps: Math.max(
        1000,
        10000 - (newestYear - row.published_year) * 1000,
      ),
      newest_year_for_topic: newestYear,
      policy: "newer_publication_year_and_date_higher",
      computed_at: computedAt,
    });
  }
}

const statements = ["BEGIN IMMEDIATE;"];
for (const event of events) {
  statements.push(
    "INSERT OR IGNORE INTO methodology_topic_recency_priority_events "
    + "(id,inventory_event_id,topic_key,published_at,published_year,recency_rank,"
    + "recency_score_bps,newest_year_for_topic,policy,computed_at) "
    + `VALUES (${sql(event.id)},${sql(event.inventory_event_id)},`
    + `${sql(event.topic_key)},unixepoch(${sql(event.published_at)}),`
    + `${event.published_year},${event.recency_rank},${event.recency_score_bps},`
    + `${event.newest_year_for_topic},${sql(event.policy)},`
    + `unixepoch(${sql(event.computed_at)}));`,
  );
}
statements.push("COMMIT;");
const sqlText = `${statements.join("\n")}\n`;
mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, sqlText, "utf8");

const databasePath = findLocalD1Database();
const database = new DatabaseSync(databasePath);
const existingEventIds = new Set(
  database.prepare(
    "SELECT id FROM methodology_topic_recency_priority_events",
  ).all().map((row) => row.id),
);
const eventsToAppend = events.filter((event) => !existingEventIds.has(event.id)).length;
if (shouldApply) database.exec(sqlText);

const integrity = database.prepare("PRAGMA integrity_check").get().integrity_check;
const foreignKeyViolations = database.prepare("PRAGMA foreign_key_check").all().length;
const databaseInventoryRows = scalar(
  database,
  "SELECT COUNT(*) AS value FROM methodology_teacher_video_inventory_events",
);
if (databaseInventoryRows !== inventory.length) {
  throw new Error(
    `正式清单与 D1 数量不一致：${inventory.length} != ${databaseInventoryRows}`,
  );
}
const currentSnapshot = database.prepare(`
  WITH latest_topic AS (
    SELECT topic_key, MAX(computed_at) AS computed_at
    FROM methodology_topic_recency_priority_events
    GROUP BY topic_key
  ),
  current_events AS (
    SELECT event.*
    FROM methodology_topic_recency_priority_events AS event
    JOIN latest_topic
      ON latest_topic.topic_key = event.topic_key
     AND latest_topic.computed_at = event.computed_at
  ),
  expected AS (
    SELECT
      current_events.id,
      current_events.recency_rank,
      ROW_NUMBER() OVER (
        PARTITION BY current_events.topic_key
        ORDER BY
          current_events.published_at DESC,
          inventory.native_content_id DESC,
          current_events.inventory_event_id DESC
      ) AS expected_rank
    FROM current_events
    JOIN methodology_teacher_video_inventory_events AS inventory
      ON inventory.id = current_events.inventory_event_id
  )
  SELECT
    COUNT(*) AS current_events,
    SUM(CASE WHEN recency_rank <> expected_rank THEN 1 ELSE 0 END) AS rank_mismatches
  FROM expected
`).get();
const expectedCurrentSnapshotEvents = inventory.reduce(
  (total, row) => total + row.topic_mappings.length,
  0,
);
const report = {
  generated_at: new Date().toISOString(),
  policy_version: "user-priority-teacher-policy-v3",
  policy: "newer_publication_year_and_date_higher",
  source_cutoff_at: sourceCutoffAt,
  computed_at: computedAt,
  inventory_source_files: inventoryPaths,
  delta_source_files: deltaPaths,
  inventory_events: inventory.length,
  affected_topic_keys: [...affectedTopicKeys].sort(),
  affected_topics: affectedTopicKeys.size,
  rerank_snapshot_events: events.length,
  events_already_present: events.length - eventsToAppend,
  events_to_append: eventsToAppend,
  applied: shouldApply,
  database: {
    path: databasePath,
    integrity_check: integrity,
    foreign_key_violations: foreignKeyViolations,
    recency_history_events_before_apply: existingEventIds.size,
    recency_history_events: scalar(
      database,
      "SELECT COUNT(*) AS value FROM methodology_topic_recency_priority_events",
    ),
    current_recency_snapshot_events: Number(currentSnapshot.current_events),
    expected_current_recency_snapshot_events: expectedCurrentSnapshotEvents,
    current_snapshot_missing_events:
      expectedCurrentSnapshotEvents - Number(currentSnapshot.current_events),
    current_rank_mismatches: Number(currentSnapshot.rank_mismatches ?? 0),
    current_state_selector: "maximum computed_at per topic_key",
  },
  append_only: true,
  output: outputPath,
};
database.close();
if (
  integrity !== "ok"
  || foreignKeyViolations !== 0
  || (shouldApply && (
    Number(currentSnapshot.current_events) !== expectedCurrentSnapshotEvents
    || Number(currentSnapshot.rank_mismatches ?? 0) !== 0
  ))
) {
  throw new Error("新旧排序快照未通过数据库完整性或全局排名验证");
}
mkdirSync(path.dirname(reportPath), { recursive: true });
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify(report, null, 2));

function latestFormalSummaryTimestamp(paths) {
  const timestamps = paths.map((filePath) => {
    const summaryPath = path.join(path.dirname(filePath), "bilibili-summary.json");
    if (!existsSync(summaryPath)) throw new Error(`增量缺少正式摘要：${summaryPath}`);
    return JSON.parse(readFileSync(summaryPath, "utf8")).generated_at;
  });
  return timestamps
    .sort((left, right) => new Date(left) - new Date(right))
    .at(-1);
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

function findLocalD1Database() {
  const root = path.join(
    workspaceRoot,
    "apps",
    "web",
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  const candidates = readdirSync(root)
    .filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")
    .map((name) => path.join(root, name));
  if (candidates.length !== 1) {
    throw new Error(`无法唯一定位本地 D1：${JSON.stringify(candidates)}`);
  }
  return candidates[0];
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

function scalar(database, query) {
  return Number(database.prepare(query).get().value);
}

function stableId(prefix, ...values) {
  const digest = createHash("sha256")
    .update(values.join("\0"))
    .digest("hex")
    .slice(0, 20);
  return `${prefix}-${digest}`;
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function compareTextDescending(left, right) {
  if (left === right) return 0;
  return left > right ? -1 : 1;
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
