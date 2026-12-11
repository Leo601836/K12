import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAuxiliaryMigrationRows,
  readPartitionMap,
  renderAuxiliaryMigrationInserts,
} from "./build-grading-auxiliary-migration.mjs";
import {
  OUTPUT_PATH as expansionInputPath,
  validateMergedExpansion,
} from "./build-grading-auxiliary-expansion.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const MIGRATION_PATH =
  "apps/web/drizzle/0065_grading_auxiliary_expansion.sql";

export function buildExpansionMigration(inventory, partitions) {
  const validation = validateMergedExpansion(inventory);
  if (!validation.passed) {
    throw new Error(
      `cannot build expansion migration: ${validation.errors.join(" | ")}`,
    );
  }
  const rows = buildAuxiliaryMigrationRows(inventory, partitions, {
    inputPath: expansionInputPath,
  });
  const sql = `-- Uncapped append-only grading research expansion. Every row is
-- owner-approved for protected internal preview through the continuous policy
-- in 0064, but remains pending academic/rights review, non-product and
-- non-authoritative for scoring. Rejected and duplicate leads are retained in
-- the JSON ledger and are intentionally not inserted here.
${renderAuxiliaryMigrationInserts(rows, {
  leadChunkSize: 20,
  regionChunkSize: 80,
})}
`;
  return { rows, sql };
}

function readJson(path) {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

function write(path, content) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const inputPath = readArg("--input") ?? expansionInputPath;
  const outputPath = readArg("--output") ?? MIGRATION_PATH;
  const inventory = readJson(inputPath);
  const partitions = readPartitionMap(
    readFileSync(resolve(root, "apps/web/drizzle/0017_nifty_bucky.sql"), "utf8"),
  );
  const migration = buildExpansionMigration(inventory, partitions);
  if (process.argv.includes("--write")) {
    write(outputPath, migration.sql);
  }
  process.stdout.write(
    `${JSON.stringify({
      status: "ok",
      leadCount: migration.rows.leads.length,
      regionLinkCount: migration.rows.regions.length,
      input: inputPath,
      output: process.argv.includes("--write") ? outputPath : null,
    })}\n`,
  );
}

function readArg(name) {
  const index = process.argv.lastIndexOf(name);
  if (index < 0) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a path`);
  return value;
}
