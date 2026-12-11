import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import taxonomy from "../data/knowledge-graph/g3-all-subjects-v1.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(
  readArg("--output-dir") ?? resolve(root, "reports", "specialization-readiness"),
);
const outputJson = resolve(outputDirectory, "g3-math-taxonomy-coverage.json");
const outputMarkdown = resolve(outputDirectory, "g3-math-taxonomy-coverage.md");
const generatorVersion = "specialization-taxonomy-coverage-generator-v1";

const sourcePaths = {
  taxonomyIndex: "data/knowledge-graph/g3-all-subjects-v1.mjs",
  taxonomyMath: "data/knowledge-graph/g3-math-chinese-v1.mjs",
  demoCards: "data/remediation/g3-math-stage-0.5-detailed-methodology.json",
  candidateMigration:
    "apps/web/drizzle/0061_specialization_taxonomy_coverage_and_candidate_queue.sql",
  candidateRuntime: "apps/web/lib/specialization-taxonomy-coverage.ts",
  specializationApi: "apps/web/app/api/specialization/route.ts",
  generator: "scripts/build-specialization-taxonomy-coverage.mjs",
};
const sourceText = Object.fromEntries(
  await Promise.all(
    Object.entries(sourcePaths).map(async ([key, path]) => [
      key,
      await readFile(resolve(root, path), "utf8"),
    ]),
  ),
);
const demoRegistry = JSON.parse(sourceText.demoCards);
const math = taxonomy.subjects.math;
if (!math?.root || !Array.isArray(math.domains)) {
  throw new Error("G3 mathematics taxonomy is missing or malformed.");
}

const nodes = flattenMathTaxonomy(math);
const cards = Array.isArray(demoRegistry.cards) ? demoRegistry.cards : [];
const demoMappings = mapDemoCandidates(cards, nodes);
const mappedCardsByNode = new Map();
for (const mapping of demoMappings.filter((item) => item.nodeId)) {
  const current = mappedCardsByNode.get(mapping.nodeId) ?? [];
  current.push(mapping.cardId);
  mappedCardsByNode.set(mapping.nodeId, current);
}

const rows = nodes.map((node) => {
  const trainable = node.kind === "knowledge_point";
  const mappedCardIds = mappedCardsByNode.get(node.id) ?? [];
  const trainingContentStatus = !trainable
    ? "scope_only"
    : mappedCardIds.length > 0
      ? "demo_only"
      : "missing";
  return {
    knowledgeNodeId: node.id,
    nodeTitle: node.title,
    nodeKind: node.kind,
    parentNodeId: node.parentId,
    phase: node.phase,
    routeOrder: node.routeOrder,
    aliases: node.aliases,
    taxonomyReviewStatus: "candidate",
    trainingContentStatus,
    assessmentStatus: trainable ? "missing" : "scope_only",
    candidateQueueStatus: trainable ? "available_on_demand" : "not_applicable",
    productStatus: trainable ? "blocked_pending_content" : "not_trainable",
    mappedDemoCandidateCardIds: mappedCardIds,
    humanReviewRequired: trainable,
    productEligible: false,
    formalMastery: false,
  };
});
const trainableRows = rows.filter((row) => row.nodeKind === "knowledge_point");
const implementationChecks = {
  coverageTables:
    sourceText.candidateMigration.includes(
      "CREATE TABLE `specialization_taxonomy_coverage_snapshots`",
    ) &&
    sourceText.candidateMigration.includes(
      "CREATE TABLE `specialization_taxonomy_coverage_rows`",
    ),
  candidateQueue:
    sourceText.candidateMigration.includes(
      "CREATE TABLE `specialization_content_candidate_queue`",
    ) &&
    sourceText.candidateMigration.includes("product_eligible`=0") &&
    sourceText.candidateMigration.includes("human_review_required`=1"),
  candidateBriefFailClosed:
    sourceText.candidateRuntime.includes("teachingContentGenerated: false") &&
    sourceText.candidateRuntime.includes("productEligible: false") &&
    sourceText.candidateRuntime.includes("evidenceRefs: []") &&
    sourceText.candidateRuntime.includes("generatedQuestions: []"),
  onDemandPersistence:
    sourceText.specializationApi.includes(
      "db.insert(specializationContentCandidateQueue)",
    ) &&
    sourceText.specializationApi.includes(
      "db.insert(specializationContentCandidateQueueEvents)",
    ),
};
const allNodesHaveExplicitState =
  rows.length > 0 &&
  rows.every(
    (row) =>
      row.taxonomyReviewStatus &&
      row.trainingContentStatus &&
      row.assessmentStatus &&
      row.productStatus,
  );
const allUnapprovedTrainableNodesBlocked = trainableRows.every(
  (row) => !row.productEligible && row.productStatus.startsWith("blocked_"),
);
const sourceDigests = Object.fromEntries(
  Object.entries(sourceText).map(([key, value]) => [key, sha256(value)]),
);
const sourceDigest = sha256(
  Object.entries(sourceDigests)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${value}`)
    .join("\n"),
);

const report = {
  schemaVersion: "specialization-taxonomy-coverage-v1",
  generatorVersion,
  generatedAt: new Date().toISOString(),
  scope: { grade: "g3", track: "gaokao", subject: "math" },
  taxonomyVersion: math.version,
  sourceDigest,
  sourceDigests,
  taxonomyNodeCount: rows.length,
  explicitStateCount: rows.length,
  trainableNodeCount: trainableRows.length,
  scopeOnlyNodeCount: rows.length - trainableRows.length,
  approvedProductReadyCount: trainableRows.filter((row) => row.productEligible).length,
  demoOnlyMappedNodeCount: trainableRows.filter(
    (row) => row.trainingContentStatus === "demo_only",
  ).length,
  missingApprovedTrainingContentCount: trainableRows.filter(
    (row) => row.trainingContentStatus !== "approved",
  ).length,
  missingApprovedAssessmentCount: trainableRows.filter(
    (row) => row.assessmentStatus !== "approved",
  ).length,
  checkedInDemoCandidateCardCount: cards.length,
  demoCandidateMappings: demoMappings,
  allNodesHaveExplicitState,
  allUnapprovedTrainableNodesBlocked,
  implementationChecks,
  engineeringCoverageReady:
    allNodesHaveExplicitState &&
    allUnapprovedTrainableNodesBlocked &&
    Object.values(implementationChecks).every(Boolean),
  publicationReady: false,
  boundary:
    "Complete taxonomy state inventory and candidate queue only. Candidate taxonomy, Demo cards, empty authoring briefs and pending review never count as approved teaching content, approved assessments, formal mastery or publication readiness.",
  rows,
};

await mkdir(outputDirectory, { recursive: true });
await Promise.all([
  writeFile(outputJson, `${JSON.stringify(report, null, 2)}\n`, "utf8"),
  writeFile(outputMarkdown, renderMarkdown(report), "utf8"),
]);
console.log(
  JSON.stringify({
    status: report.engineeringCoverageReady ? "passed" : "blocked",
    taxonomyNodeCount: report.taxonomyNodeCount,
    explicitStateCount: report.explicitStateCount,
    trainableNodeCount: report.trainableNodeCount,
    approvedProductReadyCount: report.approvedProductReadyCount,
    publicationReady: report.publicationReady,
    outputJson,
    outputMarkdown,
  }),
);
if (!report.engineeringCoverageReady) process.exitCode = 1;

function flattenMathTaxonomy(subject) {
  const rows = [
    {
      ...subject.root,
      kind: "root",
      parentId: null,
      phase: "总路径",
      routeOrder: 0,
      aliases: subject.root.aliases ?? [],
    },
  ];
  for (const [domainIndex, domain] of subject.domains.entries()) {
    rows.push({
      ...domain,
      kind: "knowledge_domain",
      parentId: subject.root.id,
      routeOrder: domainIndex + 1,
      aliases: domain.aliases ?? domain.inventoryTopics ?? [],
    });
    for (const [childIndex, child] of (domain.children ?? []).entries()) {
      rows.push({
        ...child,
        kind: "knowledge_point",
        parentId: domain.id,
        phase: domain.phase,
        routeOrder: child.routeOrder ?? childIndex + 1,
        aliases: child.aliases ?? [],
      });
    }
  }
  const ids = rows.map((node) => node.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("G3 mathematics taxonomy contains duplicate node ids.");
  }
  return rows;
}

function mapDemoCandidates(cards, nodes) {
  const leaves = nodes.filter((node) => node.kind === "knowledge_point");
  return cards.map((card) => {
    const cardTitle = normalize(card.title ?? "");
    const candidates = leaves.filter((node) =>
      [node.title, ...(node.aliases ?? [])]
        .map(normalize)
        .filter((value) => value.length >= 2)
        .some(
          (value) =>
            value === cardTitle ||
            (value.length >= 4 && cardTitle.includes(value)) ||
            (cardTitle.length >= 4 && value.includes(cardTitle)),
        ),
    );
    return {
      cardId: card.id,
      cardTitle: card.title,
      releaseStatus: card.releaseStatus ?? demoRegistry.releaseStatus ?? "unknown",
      mappingStatus:
        candidates.length === 1
          ? "unique_title_alias_candidate"
          : candidates.length === 0
            ? "unmapped"
            : "ambiguous",
      nodeId: candidates.length === 1 ? candidates[0].id : null,
      candidateNodeIds: candidates.map((node) => node.id),
      humanReviewRequired: true,
      productEligible: false,
    };
  });
}

function normalize(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function readArg(name) {
  const prefix = `${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function renderMarkdown(value) {
  return `# 高三数学专项 taxonomy 覆盖状态\n\n` +
    `生成时间：${value.generatedAt}\n\n` +
    `- taxonomy 节点：${value.taxonomyNodeCount}\n` +
    `- 已显式记录状态：${value.explicitStateCount}\n` +
    `- 可训练叶节点：${value.trainableNodeCount}\n` +
    `- 已批准且可进入产品：${value.approvedProductReadyCount}\n` +
    `- 本地 Demo 候选卡：${value.checkedInDemoCandidateCardCount}\n` +
    `- 工程覆盖门禁：${value.engineeringCoverageReady ? "PASS" : "BLOCKED"}\n` +
    `- 正式发布：BLOCKED\n\n` +
    `## 边界\n\n${value.boundary}\n\n` +
    `每个未覆盖的学生输入会生成空的候选编写 brief 并进入内部人工审核队列；系统不会自动生成题目、答案、评分细则或正式掌握结论。\n`;
}
