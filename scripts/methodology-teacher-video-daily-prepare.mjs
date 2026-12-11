import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceScopePath = path.resolve(
  argumentValue("--scopes")
    ?? path.join(workspaceRoot, "data", "methodology", "teacher-videos", "scopes.jsonl"),
);
const asOf = parseAsOf(argumentValue("--as-of"));
const dateKey = localDateKey(asOf);
const start = rollingStart(asOf);
const runDirectory = path.resolve(
  argumentValue("--run-dir")
    ?? path.join(
      workspaceRoot,
      "data",
      "methodology",
      "teacher-videos",
      "runs",
      dateKey,
    ),
);
const outputScopePath = path.join(runDirectory, "scopes.jsonl");

const sourceScopes = readJsonLines(sourceScopePath);
const accountKeys = new Set();
const suppliedNames = new Set();
const scopes = sourceScopes.map((source) => {
  const accountKey = `${source.platform}\0${source.external_creator_id}`;
  if (accountKeys.has(accountKey)) throw new Error(`duplicate teacher account: ${accountKey}`);
  accountKeys.add(accountKey);
  for (const name of source.supplied_names ?? [source.supplied_name]) suppliedNames.add(name);
  return {
    ...source,
    teacher_scope_id: [
      "methodology-teacher-video-scope",
      source.platform,
      source.external_creator_id,
      compactDate(start),
      compactDate(asOf),
    ].join("-"),
  };
});

mkdirSync(runDirectory, { recursive: true });
writeFileSync(
  outputScopePath,
  `${scopes.map((scope) => JSON.stringify(scope)).join("\n")}\n`,
  "utf8",
);

console.log(JSON.stringify({
  run_date: dateKey,
  window_start: `${localDateKey(start)}T00:00:00+08:00`,
  window_end: `${dateKey}T23:59:59.999+08:00`,
  supplied_teacher_names: suppliedNames.size,
  unique_public_accounts: scopes.length,
  scopes: outputScopePath,
  inventory: path.join(runDirectory, "bilibili-inventory.jsonl"),
  exclusions: path.join(runDirectory, "bilibili-exclusions.jsonl"),
  summary: path.join(runDirectory, "bilibili-summary.json"),
  append_only: true,
}, null, 2));

function readJsonLines(filePath) {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${filePath}:${index + 1}: ${error.message}`);
      }
    });
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index < 0) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function parseAsOf(value) {
  if (!value) {
    const beijingNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return new Date(Date.UTC(
      beijingNow.getUTCFullYear(),
      beijingNow.getUTCMonth(),
      beijingNow.getUTCDate(),
    ));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("--as-of must be YYYY-MM-DD");
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || localDateKey(parsed) !== value) {
    throw new Error(`invalid --as-of: ${value}`);
  }
  return parsed;
}

function rollingStart(end) {
  const start = new Date(end);
  const targetYear = end.getUTCFullYear() - 10;
  start.setUTCFullYear(targetYear);
  if (start.getUTCMonth() !== end.getUTCMonth()) {
    start.setUTCFullYear(targetYear, 1, 28);
  }
  return start;
}

function localDateKey(value) {
  return [
    String(value.getUTCFullYear()).padStart(4, "0"),
    String(value.getUTCMonth() + 1).padStart(2, "0"),
    String(value.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function compactDate(value) {
  return localDateKey(value).replaceAll("-", "");
}
