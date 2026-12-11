import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(
  workspaceRoot,
  "data",
  "foundation",
  "expectations",
  "competition.jsonl",
);

// This is an intentionally static acquisition specification. It must never be
// inferred from the acquisition manifest: the manifest is what this file audits.
const programs = Object.freeze([
  Object.freeze({
    program_code: "cmo",
    program: "全国中学生数学奥林匹克竞赛",
    subject: "mathematics",
  }),
  Object.freeze({
    program_code: "cpho",
    program: "全国中学生物理竞赛",
    subject: "physics",
  }),
  Object.freeze({
    program_code: "ccho",
    program: "中国化学奥林匹克",
    subject: "chemistry",
  }),
  Object.freeze({
    program_code: "cbo",
    program: "全国中学生生物学竞赛",
    subject: "biology",
  }),
  Object.freeze({
    program_code: "noi",
    program: "全国青少年信息学奥林匹克竞赛",
    subject: "informatics",
  }),
]);

const years = Object.freeze(Array.from({ length: 15 }, (_, index) => 2012 + index));
const semanticTypes = Object.freeze([
  "rules",
  "syllabus",
  "paper",
  "answer",
  "scoring_standard",
]);
const noi2026PaperStages = Object.freeze(["winter_camp", "NOI", "NOIP"]);

function allowedStatuses(programCode, semanticType, year, stage) {
  if (programCode === "noi" && ["answer", "scoring_standard"].includes(semanticType)) {
    return ["not_applicable"];
  }
  if (programCode === "noi" && year === 2026 && semanticType === "paper" && stage === "winter_camp") {
    return ["downloaded", "verified_link"];
  }
  return ["downloaded", "verified_link", "unavailable"];
}

function buildSlot(program, year, semanticType, stage = null) {
  const isExactStage = stage !== null;
  const idStage = isExactStage ? `-${stage.toLowerCase()}` : "";
  const slot = {
    id: `competition-${program.program_code}-${year}-${semanticType}${idStage}`,
    track: "competition",
    program_code: program.program_code,
    program: program.program,
    subject: program.subject,
    year,
    semantic_type: semanticType,
    stage_match: isExactStage ? "exact" : "any",
    stage,
    allowed_collection_statuses: allowedStatuses(program.program_code, semanticType, year, stage),
    specification_basis: "manual_foundation_scope_v1",
  };

  if (isExactStage) slot.required_coverage_scope = "stage_specific_only";
  if (program.program_code === "noi" && year === 2026 && ["NOI", "NOIP"].includes(stage)) {
    slot.required_access_statuses_when_unavailable = ["not_yet_published"];
    slot.note = "The 2026 event has not occurred or published its official task package yet.";
  } else if (program.program_code === "noi" && ["answer", "scoring_standard"].includes(semanticType)) {
    slot.note = "NOI publishes test data and judging programs rather than a conventional answer key or prose scoring rubric.";
  } else if (program.program_code === "noi" && year === 2026 && stage === "winter_camp") {
    slot.note = "Only the already-published 2026 winter-camp task package satisfies this stage slot.";
  }

  return slot;
}

function buildExpectations() {
  const slots = [];
  for (const program of programs) {
    for (const year of years) {
      for (const semanticType of semanticTypes) {
        if (program.program_code === "noi" && year === 2026 && semanticType === "paper") {
          for (const stage of noi2026PaperStages) slots.push(buildSlot(program, year, semanticType, stage));
        } else {
          slots.push(buildSlot(program, year, semanticType));
        }
      }
    }
  }
  return slots;
}

function assertStaticShape(slots) {
  const expectedTotal = 377;
  if (slots.length !== expectedTotal) {
    throw new Error(`Static competition expectation count changed: expected ${expectedTotal}, got ${slots.length}`);
  }

  const ids = new Set(slots.map((slot) => slot.id));
  if (ids.size !== slots.length) throw new Error("Static competition expectation IDs are not unique");

  const bySemanticType = Object.fromEntries(
    semanticTypes.map((semanticType) => [
      semanticType,
      slots.filter((slot) => slot.semantic_type === semanticType).length,
    ]),
  );
  const expectedBySemanticType = {
    rules: 75,
    syllabus: 75,
    paper: 77,
    answer: 75,
    scoring_standard: 75,
  };
  if (JSON.stringify(bySemanticType) !== JSON.stringify(expectedBySemanticType)) {
    throw new Error(`Static semantic totals changed: ${JSON.stringify(bySemanticType)}`);
  }

  const noi2026Stages = slots
    .filter((slot) => slot.program_code === "noi" && slot.year === 2026 && slot.semantic_type === "paper")
    .map((slot) => slot.stage);
  if (JSON.stringify(noi2026Stages) !== JSON.stringify(noi2026PaperStages)) {
    throw new Error(`NOI 2026 paper stages changed: ${JSON.stringify(noi2026Stages)}`);
  }
}

const expectations = buildExpectations();
assertStaticShape(expectations);
const serialized = `${expectations.map((slot) => JSON.stringify(slot)).join("\n")}\n`;

if (process.argv.includes("--check")) {
  if (!existsSync(outputPath)) {
    console.error(`Missing generated expectation file: ${path.relative(workspaceRoot, outputPath)}`);
    process.exitCode = 1;
  } else if (readFileSync(outputPath, "utf8") !== serialized) {
    console.error(`Stale generated expectation file: ${path.relative(workspaceRoot, outputPath)}`);
    process.exitCode = 1;
  } else {
    console.log(`Competition expectation matrix is current: ${expectations.length} slots`);
  }
} else {
  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  console.log(`Wrote ${expectations.length} slots to ${path.relative(workspaceRoot, outputPath)}`);
}
