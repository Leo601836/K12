import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const webRoot = new URL("../", import.meta.url);
const workspaceRoot = new URL("../../../", import.meta.url);
const dataRoot = new URL("data/remediation/", workspaceRoot);

const methodologyUrl = new URL(
  "g3-math-stage-0.5-detailed-methodology.json",
  dataRoot,
);
const questionExplanationsUrl = new URL(
  "g3-math-stage-0.5-detailed-question-explanations.json",
  dataRoot,
);
const fullExamExplanationsUrl = new URL(
  "g3-math-stage-0.5-detailed-full-exam-explanations.json",
  dataRoot,
);

const migrationUrls = Object.fromEntries(
  ["0046_stage_0_5_remediation_loop.sql", "0047_independent_remediation_assessment.sql", "0048_preserve_legacy_plan_status.sql", "0049_two_stage_remediation_assessment.sql", "0067_spatial_vector_angle_remediation.sql", "0069_spatial_vector_comprehensive_assessment.sql"].map(
    (name) => [name.slice(0, 4), new URL(`drizzle/${name}`, webRoot)],
  ),
);

const explanationPrefixes = [
  "目标识别：",
  "方法选择：",
  "分步推导：",
  "答案核对：",
  "易错提醒：",
];

async function readJson(url) {
  return JSON.parse(await readFile(url, "utf8"));
}

function extractRowIds(sql, idPattern) {
  const matcher = new RegExp(`^\\s*\\('(${idPattern})'`, "gm");
  return [...sql.matchAll(matcher)].map((match) => match[1]);
}

function uniqueSorted(values) {
  const unique = [...new Set(values)];
  assert.equal(unique.length, values.length, "source IDs must not be duplicated");
  return unique.sort();
}

function assertExactIds(actualIds, expectedIds, label) {
  assert.deepEqual(
    uniqueSorted(actualIds),
    uniqueSorted(expectedIds),
    `${label} IDs must have no omissions or extras`,
  );
}

function assertNonEmptyStrings(values, label) {
  assert.ok(Array.isArray(values), `${label} must be an array`);
  values.forEach((value, index) => {
    assert.equal(typeof value, "string", `${label}[${index}] must be a string`);
    assert.ok(value.trim().length > 0, `${label}[${index}] must not be empty`);
  });
}

test("detailed methodology registry covers the exact eleven SQL content cards", async () => {
  const [registry, sql0046, sql0048] = await Promise.all([
    readJson(methodologyUrl),
    readFile(migrationUrls["0046"], "utf8"),
    readFile(migrationUrls["0048"], "utf8"),
  ]);
  const sqlCardIds = [
    ...extractRowIds(sql0046, "rem-card-[^']+"),
    ...extractRowIds(sql0048, "rem-card-[^']+"),
  ];

  const sql0067 = await readFile(migrationUrls["0067"], "utf8");
  sqlCardIds.push(...extractRowIds(sql0067, "rem-card-[^']+"));
  assert.equal(sqlCardIds.length, 11, "remediation migrations must define eleven content cards");
  assert.ok(Array.isArray(registry.cards), "methodology cards must be an array");
  assert.equal(registry.cards.length, 11, "methodology registry must contain eleven cards");
  assertExactIds(
    registry.cards.map((card) => card.id),
    sqlCardIds,
    "methodology card",
  );

  for (const card of registry.cards) {
    const label = `methodology card ${card.id}`;
    assert.equal(card.releaseStatus, "demo_only", `${label} must stay demo_only`);
    assertNonEmptyStrings(card.methodSteps, `${label}.methodSteps`);
    assert.ok(
      card.methodSteps.length >= 6 && card.methodSteps.length <= 9,
      `${label}.methodSteps must contain 6..9 steps`,
    );
    assert.ok(
      Array.isArray(card.workedExamples) && card.workedExamples.length >= 1,
      `${label} must contain at least one worked example`,
    );
    card.workedExamples.forEach((example, index) => {
      const exampleLabel = `${label}.workedExamples[${index}]`;
      assertNonEmptyStrings(example.steps, `${exampleLabel}.steps`);
      assert.ok(
        example.steps.length >= 4 && example.steps.length <= 7,
        `${exampleLabel}.steps must contain 4..7 steps`,
      );
    });
  }
});

test("detailed exercise and assessment registries exactly match their SQL item IDs", async () => {
  const [registry, sql0046, sql0047, sql0048, sql0049, sql0067, sql0069] = await Promise.all([
    readJson(questionExplanationsUrl),
    readFile(migrationUrls["0046"], "utf8"),
    readFile(migrationUrls["0047"], "utf8"),
    readFile(migrationUrls["0048"], "utf8"),
    readFile(migrationUrls["0049"], "utf8"),
    readFile(migrationUrls["0067"], "utf8"),
    readFile(migrationUrls["0069"], "utf8"),
  ]);
  const sqlExerciseIds = [
    ...extractRowIds(sql0046, "rem-ex-[^']+"),
    ...extractRowIds(sql0048, "rem-ex-[^']+"),
    ...extractRowIds(sql0067, "rem-ex-[^']+"),
  ];
  const sqlAssessmentIds = [
    ...extractRowIds(sql0047, "assess-[^']+"),
    ...extractRowIds(sql0048, "assess-[^']+"),
    ...extractRowIds(sql0049, "assess-[^']+"),
    ...extractRowIds(sql0069, "assess-[^']+"),
  ];

  assert.equal(sqlExerciseIds.length, 33, "remediation migrations must define 33 exercises");
  assert.equal(
    sqlAssessmentIds.length,
    32,
    "remediation migrations must define 32 assessment items",
  );
  assert.equal(Object.keys(registry.exercises).length, 33, "exercise registry must be 33/33");
  assert.equal(
    Object.keys(registry.assessments).length,
    32,
    "assessment registry must be 32/32",
  );
  assertExactIds(Object.keys(registry.exercises), sqlExerciseIds, "exercise explanation");
  assertExactIds(
    Object.keys(registry.assessments),
    sqlAssessmentIds,
    "assessment explanation",
  );

  for (const [groupName, entries] of Object.entries({
    exercises: registry.exercises,
    assessments: registry.assessments,
  })) {
    for (const [id, steps] of Object.entries(entries)) {
      const label = `${groupName}.${id}`;
      assertNonEmptyStrings(steps, label);
      assert.equal(steps.length, 5, `${label} must contain exactly five steps`);
      steps.forEach((step, index) => {
        assert.ok(
          step.startsWith(explanationPrefixes[index]),
          `${label}[${index}] must start with ${explanationPrefixes[index]}`,
        );
      });
    }
  }
});

test("detailed full-exam registry covers all and only the 19 SQL paper items", async () => {
  const [registry, sql0049] = await Promise.all([
    readJson(fullExamExplanationsUrl),
    readFile(migrationUrls["0049"], "utf8"),
  ]);
  const sqlFullExamIds = extractRowIds(sql0049, "full-demo-q\\d{2}-v1");

  assert.equal(sqlFullExamIds.length, 19, "0049 must define 19 full-exam items");
  assert.equal(Object.keys(registry).length, 19, "full-exam registry must be 19/19");
  assertExactIds(Object.keys(registry), sqlFullExamIds, "full-exam explanation");

  for (const [id, steps] of Object.entries(registry)) {
    assertNonEmptyStrings(steps, `fullExam.${id}`);
    assert.ok(steps.length >= 5, `fullExam.${id} must contain at least five steps`);
  }
});
