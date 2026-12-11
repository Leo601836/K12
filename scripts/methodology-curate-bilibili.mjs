import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const inputPath = path.resolve(requiredArgument("--input"));
const auditPath = path.resolve(requiredArgument("--audit"));
const outputPath = path.resolve(requiredArgument("--output"));
const reviewOutputArgument = optionalArgument("--review-output");
const reviewOutputPath = reviewOutputArgument ? path.resolve(reviewOutputArgument) : null;

const rows = readJsonLines(inputPath);
const audit = JSON.parse(readFileSync(auditPath, "utf8"));
if (!Array.isArray(audit.decisions)) throw new Error("audit.decisions must be an array");

const byNativeId = new Map();
for (const decision of audit.decisions) {
  const nativeId = decision.native_content_id;
  if (!nativeId || byNativeId.has(nativeId)) {
    throw new Error(`duplicate or missing audit native_content_id: ${nativeId}`);
  }
  if (!new Set(["retain", "quarantine"]).has(decision.decision)) {
    throw new Error(`${nativeId} has an invalid audit decision`);
  }
  if (!new Set(["title", "description", "both", "none"]).has(decision.evidence_surface)) {
    throw new Error(`${nativeId} has an invalid evidence_surface`);
  }
  if (decision.decision === "retain") {
    if (!new Set(["high", "medium"]).has(decision.recommended_band)) {
      throw new Error(`${nativeId} retain decision requires high or medium band`);
    }
    if (decision.evidence_surface === "none") {
      throw new Error(`${nativeId} cannot be retained without public metadata evidence`);
    }
  } else if (decision.recommended_band !== null) {
    throw new Error(`${nativeId} quarantine decision must have a null band`);
  }
  if (typeof decision.reason !== "string" || decision.reason.trim().length < 8) {
    throw new Error(`${nativeId} requires a concrete audit reason`);
  }
  byNativeId.set(nativeId, decision);
}

const rowIds = new Set(rows.map((row) => row.native_content_id));
for (const nativeId of rowIds) {
  if (!byNativeId.has(nativeId)) throw new Error(`${nativeId} is missing an audit decision`);
}
for (const nativeId of byNativeId.keys()) {
  if (!rowIds.has(nativeId)) throw new Error(`${nativeId} is not present in the candidate input`);
}

const retained = rows
  .filter((row) => byNativeId.get(row.native_content_id).decision === "retain")
  .map((row) => {
    const decision = byNativeId.get(row.native_content_id);
    const metrics = row.metrics ?? {};
    const views = metrics.view_count ?? 0;
    const favorites = metrics.favorite_count ?? 0;
    if (decision.recommended_band === "high" && !(views >= 100_000 && favorites >= 1_500)) {
      throw new Error(`${row.native_content_id} does not meet the strict high reach gate`);
    }
    const evidenceLabel = {
      title: "二审：方法框架由公开视频标题直接支撑",
      description: "二审：方法框架由公开视频简介直接支撑",
      both: "二审：方法框架由公开视频标题与简介共同支撑",
    }[decision.evidence_surface];
    return {
      ...row,
      screening: {
        ...row.screening,
        candidate_band: decision.recommended_band,
        quality_evidence: [
          ...(row.screening?.quality_evidence ?? []).slice(0, 4),
          evidenceLabel,
        ],
      },
    };
  });

writeJsonLinesOnce(outputPath, retained);
if (reviewOutputPath) {
  writeTextOnce(reviewOutputPath, `${JSON.stringify({
    ...audit,
    summary: {
      candidates: rows.length,
      retained: retained.length,
      quarantined: rows.length - retained.length,
      by_band: countBy(retained, (row) => row.screening.candidate_band),
    },
  }, null, 2)}\n`);
}
console.log(JSON.stringify({
  input: inputPath,
  audit: auditPath,
  output: outputPath,
  review_output: reviewOutputPath,
  candidates: rows.length,
  retained: retained.length,
  quarantined: rows.length - retained.length,
  by_band: countBy(retained, (row) => row.screening.candidate_band),
  retained_ids: retained.map((row) => row.native_content_id),
}, null, 2));

function readJsonLines(filePath) {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${filePath}:${index + 1} invalid JSON: ${error.message}`);
      }
    });
}

function writeJsonLinesOnce(filePath, values) {
  const content = `${values.map((value) => JSON.stringify(value)).join("\n")}\n`;
  writeTextOnce(filePath, content);
}

function writeTextOnce(filePath, content) {
  if (existsSync(filePath)) {
    if (readFileSync(filePath, "utf8") !== content) {
      throw new Error(`refusing to overwrite a different generated file: ${filePath}`);
    }
    return;
  }
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, { encoding: "utf8", flag: "wx" });
}

function countBy(values, keyFor) {
  const counts = {};
  for (const value of values) {
    const key = keyFor(value);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function requiredArgument(name) {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : null;
  if (!value) throw new Error(`missing argument ${name}`);
  return value;
}

function optionalArgument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}
