import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const workspaceRoot = fileURLToPath(new URL("../../../", import.meta.url));
const routePath = path.join(
  workspaceRoot,
  "data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json",
);
const reportPath = path.join(
  workspaceRoot,
  "reports/g1-math-candidate-route-2026-08-28.md",
);
const generatorPath = path.join(
  workspaceRoot,
  "scripts/build-g1-math-candidate-route.mjs",
);
const manifestPath = path.join(
  workspaceRoot,
  "data/foundation/manifests/gaokao.official.jsonl",
);
const archiveIndexPath = path.join(
  workspaceRoot,
  "data/foundation/extracted/gaokao/2020/gaokao-cn-2020-curriculum_standard-all.entries.json",
);
const pdfPath = path.join(
  workspaceRoot,
  "tmp/pdfs/high-school-math-curriculum-standard-2017-2020.pdf",
);

async function loadRoute() {
  return JSON.parse(await readFile(routePath, "utf8"));
}

test("g1 candidate route is reproducible and binds to the verified official source", async () => {
  const beforeJson = await readFile(routePath, "utf8");
  const beforeReport = await readFile(reportPath, "utf8");
  const generated = spawnSync(process.execPath, [generatorPath], {
    cwd: workspaceRoot,
    encoding: "utf8",
  });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  assert.deepEqual(await readFile(routePath, "utf8"), beforeJson);
  assert.deepEqual(await readFile(reportPath, "utf8"), beforeReport);

  const route = JSON.parse(beforeJson);
  const manifestRows = (await readFile(manifestPath, "utf8"))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const manifest = manifestRows.find(
    (entry) => entry.id === "gaokao-cn-2020-curriculum_standard-all",
  );
  assert.ok(manifest);
  assert.equal(manifest.publisher, "中华人民共和国教育部");
  assert.equal(manifest.collection_status, "downloaded");
  assert.equal(route.sourceBasis.archiveManifest.recordId, manifest.id);
  assert.equal(route.sourceBasis.archiveManifest.officialUrl, manifest.official_url);
  assert.equal(route.sourceBasis.archiveManifest.archiveSha256, manifest.sha256);

  const pdfDigest = createHash("sha256")
    .update(await readFile(pdfPath))
    .digest("hex");
  assert.equal(
    pdfDigest,
    "cc4d3a20daa09f5185037e93fbacd58f7df1147392e3dae4bf261c3700ba4195",
  );
  assert.equal(route.sourceBasis.extractedMathPdf.sha256, pdfDigest);
  assert.equal(route.sourceBasis.extractedMathPdf.pageCount, 188);
  const archiveEntries = JSON.parse(await readFile(archiveIndexPath, "utf8"));
  assert.ok(
    archiveEntries.some(
      (entry) =>
        entry.bytes === route.sourceBasis.extractedMathPdf.archiveEntryByteSize &&
        entry.crc32 === route.sourceBasis.extractedMathPdf.archiveEntryCrc32 &&
        entry.bytes === 10_450_629 &&
        entry.crc32 === "6f020a0c",
    ),
  );
  assert.deepEqual(route.sourceBasis.visualReview.pdfPages, range(21, 44));
  assert.deepEqual(route.sourceBasis.visualReview.printedPages, range(13, 36));
  assert.deepEqual(route.sourceBasis.visualReview.tableEvidence.pdfPages, [21, 22]);

  const integrity = route.integrity;
  delete route.integrity;
  assert.equal(
    integrity.payloadSha256,
    createHash("sha256").update(JSON.stringify(route)).digest("hex"),
  );
});

test("all five themes and fourteen required units have explicit pending states", async () => {
  const route = await loadRoute();
  assert.equal(route.schemaVersion, "g1-math-candidate-route-v1");
  assert.deepEqual(route.scope, {
    grade: "g1",
    track: "gaokao",
    subject: "math",
    region: "CN",
    curriculumCategory: "required",
    routeKind: "candidate_route",
  });
  assert.equal(route.governance.academicReviewStatus, "pending_academic_review");
  assert.equal(route.governance.productEligible, false);
  assert.equal(route.governance.formalCourse, false);
  assert.equal(route.governance.officialSemesterArrangement, false);
  assert.equal(route.governance.officialUnitDependencyClaim, false);
  assert.equal(route.governance.masteryConclusion, false);
  assert.equal(route.governance.studentProgressWritable, true);
  assert.equal(
    route.governance.studentProgressScope,
    "self_reported_candidate_preview_only",
  );
  assert.equal(
    route.governance.g1ProductImplementationStatus,
    "candidate_preview_wired",
  );
  assert.equal(route.routeDesign.adaptiveUseStatus, "candidate_demo_wired");
  assert.equal(
    route.routeDesign.detailInteractionStatus,
    "candidate_preview_wired",
  );

  assert.equal(route.themes.length, 5);
  assert.equal(route.units.length, 14);
  assert.deepEqual(
    route.themes.map((entry) => entry.title),
    [
      "预备知识",
      "函数",
      "几何与代数",
      "概率与统计",
      "数学建模活动与数学探究活动",
    ],
  );
  assert.deepEqual(
    route.units.map((entry) => entry.title),
    [
      "集合",
      "常用逻辑用语",
      "相等关系与不等关系",
      "从函数观点看一元二次方程和一元二次不等式",
      "函数概念与性质",
      "幂函数、指数函数、对数函数",
      "三角函数",
      "函数应用",
      "平面向量及其应用",
      "复数",
      "立体几何初步",
      "概率",
      "统计",
      "数学建模活动与数学探究活动",
    ],
  );
  assert.deepEqual(
    route.themes.map(
      (theme) => route.units.filter((unit) => unit.themeId === theme.id).length,
    ),
    [4, 4, 3, 2, 1],
  );

  for (const theme of route.themes) {
    assert.equal(theme.academicReviewStatus, "pending_academic_review");
    assert.equal(theme.productEligible, false);
    assert.equal(theme.standardBasis.manifestRecordId, route.sourceBasis.archiveManifest.recordId);
  }
});

test("every unit has evidence, candidate prerequisites, clickable detail, objectives, methods and original three-level practice", async () => {
  const route = await loadRoute();
  const report = await readFile(reportPath, "utf8");
  const unitById = new Map(route.units.map((entry) => [entry.id, entry]));
  assert.equal(unitById.size, 14);

  for (const [index, unit] of route.units.entries()) {
    assert.equal(unit.order, index + 1);
    assert.equal(unit.academicReviewStatus, "pending_academic_review");
    assert.equal(unit.recommendationStatus, "pending_academic_review");
    assert.equal(unit.productEligible, false);
    assert.equal(unit.formalCourse, false);
    assert.equal(unit.officialSemesterArrangement, false);
    assert.equal(unit.masteryConclusion, false);

    assert.equal(unit.standardBasis.manifestRecordId, route.sourceBasis.archiveManifest.recordId);
    assert.ok(unit.standardBasis.printedPages.length > 0);
    assert.equal(unit.standardBasis.printedPages.length, unit.standardBasis.pdfPages.length);
    for (const [pageIndex, printedPage] of unit.standardBasis.printedPages.entries()) {
      assert.equal(unit.standardBasis.pdfPages[pageIndex], printedPage + 8);
    }
    assert.equal(unit.standardBasis.contentCopiedVerbatim, false);
    assert.equal(unit.standardBasis.visuallyChecked, true);

    assert.ok(Array.isArray(unit.prerequisites));
    assert.ok(unit.externalPrerequisites.length > 0);
    for (const prerequisite of unit.prerequisites) {
      const target = unitById.get(prerequisite.nodeId);
      assert.ok(target, `${unit.id} has an unknown prerequisite`);
      assert.ok(target.order < unit.order, `${unit.id} prerequisite must occur earlier`);
      assert.equal(prerequisite.relationshipStatus, "pending_academic_review");
      assert.equal(prerequisite.officialDependencyClaim, false);
      assert.ok(["required", "recommended"].includes(prerequisite.strength));
      assert.ok(prerequisite.rationale.length > 0);
    }

    assert.equal(unit.clickableDetail.action, "open_candidate_detail");
    assert.equal(unit.clickableDetail.payloadEmbeddedInJson, true);
    assert.equal(unit.clickableDetail.publicProductEnabled, false);
    assert.equal(unit.clickableDetail.productWiringStatus, "not_wired");
    assert.equal(
      unit.clickableDetail.href,
      `reports/g1-math-candidate-route-2026-08-28.md#${unit.id}`,
    );
    assert.match(report, new RegExp(`<a id="${unit.id}"></a>`));

    assert.ok(unit.learningObjectives.length >= 2);
    assert.ok(unit.methodSteps.length >= 3);
    assertOriginalProblem(unit.originalExample, "example");
    assert.deepEqual(
      unit.practiceDrafts.map((entry) => entry.level),
      ["easy", "medium", "gaokao_candidate"],
    );
    for (const problem of unit.practiceDrafts) assertOriginalProblem(problem, problem.level);
    assert.match(
      unit.practiceDrafts[2].difficultyBoundary,
      /不是高考真题或官方难度认定/,
    );
  }

  assert.equal(route.summary.originalExampleCount, 14);
  assert.equal(route.summary.originalExerciseDraftCount, 42);
  assert.match(report, /不是教育部规定的高一学期编排/);
  assert.match(report, /不是正式课程/);
  assert.match(report, /不表示学生已经掌握/);
  assert.match(report, /已接入产品候选预览/);
  assert.match(report, /产品只可保存自报\/演示状态/);
});

function assertOriginalProblem(problem, expectedLevel) {
  assert.equal(problem.level, expectedLevel);
  assert.equal(problem.origin, "project_authored_original_draft");
  assert.equal(problem.copiedFromCurriculumStandard, false);
  assert.equal(problem.officialGaokaoItem, false);
  assert.equal(problem.academicReviewStatus, "pending_academic_review");
  assert.equal(problem.productEligible, false);
  assert.ok(problem.prompt.length > 0);
  assert.ok(problem.solutionSteps.length > 0);
  assert.ok(problem.answer.length > 0);
}

function range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}
