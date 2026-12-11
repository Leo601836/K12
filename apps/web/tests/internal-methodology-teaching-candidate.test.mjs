import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const webRoot = new URL("../", import.meta.url);
const teachingRunUrl = new URL(
  "../../../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json",
  import.meta.url,
);

test("three-agent sequence teaching candidate maps executable methods to five child nodes", async () => {
  const source = await readFile(teachingRunUrl, "utf8");
  const run = JSON.parse(source);

  assert.equal(run.executionMode.agentCount, 3);
  assert.equal(run.executionMode.externalLlmApiUsed, false);
  assert.equal(run.scope.knowledgeNodeId, "g3-math-sequences");
  assert.equal(run.resolution.contentStatus, "candidate_academic_review_required");
  assert.equal(run.resolution.recommendationStatus, "pending_review");
  assert.equal(run.resolution.productGateStatus, "internal_preview");
  assert.equal(run.resolution.studentFacingEligible, false);
  assert.equal(run.resolution.publicationEligible, false);
  assert.equal(run.agents.length, 3);
  assert.deepEqual(
    run.agents.map((agent) => agent.role),
    ["method_analyst", "teaching_mapper", "independent_reviewer"],
  );

  const projection = run.studentProjection;
  assert.equal(projection.workflow.length, 6);
  assert.equal(projection.selectionGuide.length, 8);
  assert.equal(projection.methods.length, 5);
  assert.deepEqual(
    projection.methods.map((method) => method.knowledgeNodeId),
    [
      "g3-math-sequence-recurrence",
      "g3-math-arithmetic-geometric",
      "g3-math-sequence-transformation",
      "g3-math-sequence-sum",
      "g3-math-sequence-proof",
    ],
  );

  const ids = new Set();
  const examPoints = new Set();
  for (const method of projection.methods) {
    assert.equal(method.sourceClass, "platform_synthesis");
    assert.ok(method.id && !ids.has(method.id));
    ids.add(method.id);
    for (const field of [
      "examPoints",
      "questionTypes",
      "techniques",
      "signals",
      "steps",
      "tips",
      "selfChecks",
      "pitfalls",
      "boundaries",
    ]) {
      assert.ok(Array.isArray(method[field]) && method[field].length >= 2, `${method.id}.${field}`);
    }
    assert.ok(method.steps.length >= 5);
    assert.ok(method.workedExample.question);
    assert.ok(method.workedExample.walkthrough.length >= 4);
    method.examPoints.forEach((point) => examPoints.add(point));
  }
  assert.ok(examPoints.size >= 20);
  assert.equal(
    projection.methods.at(-1).teacherEvidenceCoverage,
    "none",
  );
  assert.doesNotMatch(source, /"recommendationStatus"\s*:\s*"approved"/);
});

test("student preview consumes the protected teaching projection without public wiring", async () => {
  const [route, client, publicProduct, publicCatalog, tutor, studyPlans] =
    await Promise.all([
      readFile(
        new URL(
          "app/api/internal/methodology/analysis-candidates/route.ts",
          webRoot,
        ),
        "utf8",
      ),
      readFile(
        new URL(
          "app/internal/methodology-student-preview/methodology-student-preview-client.tsx",
          webRoot,
        ),
        "utf8",
      ),
      readFile(new URL("public/product/index.html", webRoot), "utf8"),
      readFile(new URL("app/api/methodology/catalog/route.ts", webRoot), "utf8"),
      readFile(new URL("app/api/ai/tutor/route.ts", webRoot), "utf8"),
      readFile(new URL("app/api/study-plans/route.ts", webRoot), "utf8"),
    ]);

  assert.match(route, /codex-g3-math-sequences-teaching-20260728\.json/);
  assert.match(route, /internalTeachingMethodologyFor/);
  assert.match(route, /platform_three_agent_synthesis_not_teacher_attributed/);
  assert.match(route, /studentFacingEligible: false/);
  assert.match(route, /publicationEligible: false/);
  assert.match(client, /data-teaching-methodology="three-agent"/);
  assert.match(client, /数列题统一六步流程/);
  assert.match(client, /看到什么结构，选什么方法/);
  assert.match(client, /知识点 × 考点 × 做题方法/);
  assert.match(client, /完整例子/);
  assert.match(client, /提交前自检/);
  assert.match(client, /适用边界/);

  for (const source of [publicProduct, publicCatalog, tutor, studyPlans]) {
    assert.doesNotMatch(source, /codex-g3-math-sequences-teaching-20260728/);
    assert.doesNotMatch(source, /platform_three_agent_synthesis_not_teacher_attributed/);
  }
});
