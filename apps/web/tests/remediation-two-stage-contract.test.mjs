import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  gradeMockSubmission,
  selectMixedAssessmentItems,
} from "../lib/remediation/contracts.ts";

const projectRoot = new URL("../", import.meta.url);
const migrations = [
  "0000_faithful_juggernaut.sql",
  "0001_profile_subject.sql",
  "0001_track_content_units.sql",
  "0002_friendly_lizard.sql",
  "0003_dark_stingray.sql",
  "0004_slippery_maelstrom.sql",
  "0005_abandoned_ben_parker.sql",
  "0006_opposite_mystique.sql",
  "0007_quiet_nicolaos.sql",
  "0046_stage_0_5_remediation_loop.sql",
  "0047_independent_remediation_assessment.sql",
  "0048_preserve_legacy_plan_status.sql",
  "0049_two_stage_remediation_assessment.sql",
];

async function createDatabase() {
  const sql = await Promise.all(
    migrations.map((name) => readFile(new URL(`drizzle/${name}`, projectRoot), "utf8")),
  );
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys=ON");
  for (const migration of sql) database.exec(migration);
  return database;
}

test("0049 installs a mixed targeted pool and a structurally complete 150-point paper", async () => {
  const database = await createDatabase();
  try {
    const mixed = database
      .prepare(`
        SELECT question_type AS questionType, count(*) AS itemCount
        FROM remediation_assessment_items
        GROUP BY question_type
      `)
      .all();
    const mixedCounts = Object.fromEntries(
      mixed.map((row) => [row.questionType, Number(row.itemCount)]),
    );
    assert.ok(mixedCounts.single_choice >= 1);
    assert.ok(mixedCounts.multiple_choice >= 1);
    assert.ok(mixedCounts.fill_blank >= 1);
    assert.ok(mixedCounts.solution >= 1);
    const cardsWithoutNonChoice = database
      .prepare(`
        SELECT card.id
        FROM remediation_content_cards AS card
        LEFT JOIN remediation_assessment_items AS assessment
          ON assessment.content_card_id=card.id
         AND assessment.question_type IN ('fill_blank','solution')
        GROUP BY card.id
        HAVING count(assessment.id)=0
      `)
      .all();
    assert.deepEqual(cardsWithoutNonChoice, []);

    const template = database
      .prepare(`
        SELECT total_points_x100 AS totalPointsX100,
               question_count AS questionCount,
               duration_minutes AS durationMinutes,
               source_kind AS sourceKind,
               release_status AS releaseStatus,
               disclaimer
        FROM remediation_full_exam_templates
      `)
      .get();
    assert.equal(template.totalPointsX100, 15_000);
    assert.equal(template.questionCount, 19);
    assert.equal(template.durationMinutes, 120);
    assert.equal(template.sourceKind, "platform_synthesis_draft");
    assert.equal(template.releaseStatus, "demo_only");
    assert.match(template.disclaimer, /只覆盖现有10类Demo卡/);

    const paper = database
      .prepare(`
        SELECT count(*) AS itemCount,
               count(DISTINCT slot_number) AS distinctSlots,
               sum(max_points_x100) AS totalPointsX100
        FROM remediation_full_exam_bank_items
      `)
      .get();
    assert.deepEqual({ ...paper }, {
      itemCount: 19,
      distinctSlots: 19,
      totalPointsX100: 15_000,
    });
    const sectionCounts = database
      .prepare(`
        SELECT question_type AS questionType, count(*) AS itemCount,
               sum(max_points_x100) AS pointsX100
        FROM remediation_full_exam_bank_items
        GROUP BY question_type
        ORDER BY question_type
      `)
      .all();
    assert.deepEqual(
      Object.fromEntries(
        sectionCounts.map((row) => [
          row.questionType,
          [Number(row.itemCount), Number(row.pointsX100)],
        ]),
      ),
      {
        fill_blank: [3, 1_500],
        multiple_choice: [3, 1_800],
        single_choice: [8, 4_000],
        solution: [5, 7_700],
      },
    );
    const solutionItems = database
      .prepare(`
        SELECT max_points_x100 AS maxPointsX100,
               grading_spec_json AS gradingSpecJson
        FROM remediation_full_exam_bank_items
        WHERE question_type='solution'
      `)
      .all();
    for (const item of solutionItems) {
      const spec = JSON.parse(item.gradingSpecJson);
      assert.equal(spec.mode, "rubric_aliases");
      assert.equal(
        spec.points.reduce((sum, point) => sum + point.pointsX100, 0),
        item.maxPointsX100,
      );
    }
    assert.equal(
      database
        .prepare(`
          SELECT count(*) AS count
          FROM remediation_full_exam_bank_items
          WHERE source_kind<>'platform_synthesis_draft'
             OR release_status<>'demo_only'
        `)
        .get().count,
      0,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("0049 preserves legacy rows while starting new work at explicit two-stage states", async () => {
  const namesBefore0049 = migrations.slice(0, -1);
  const sql = await Promise.all(
    namesBefore0049.map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const migration0049 = await readFile(
    new URL("drizzle/0049_two_stage_remediation_assessment.sql", projectRoot),
    "utf8",
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys=ON");
    for (const migration of sql) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions(id,token_hash,expires_at)
      VALUES('session-two-stage','hash-two-stage',unixepoch()+3600);
      INSERT INTO paper_cases(
        id,session_id,title,grade,track,subject,region,status,current_parse_version
      ) VALUES(
        'paper-two-stage','session-two-stage','兼容试卷','高三','gaokao','math','河南','analyzed',1
      );
      INSERT INTO paper_analyses(
        id,paper_id,session_id,parse_version,status,prompt_version,provider,model
      ) VALUES(
        'analysis-two-stage','paper-two-stage','session-two-stage',1,'succeeded','v','p','m'
      );
      INSERT INTO study_plans(
        id,session_id,paper_id,analysis_id,title,status,version,activated_at
      ) VALUES(
        'plan-two-stage','session-two-stage','paper-two-stage','analysis-two-stage','计划','active',1,unixepoch()
      );
      INSERT INTO remediation_cycles(
        id,session_id,paper_id,analysis_id,study_plan_id,origin_plan_status,
        cycle_number,status,disclaimer,version
      ) VALUES(
        'cycle-two-stage','session-two-stage','paper-two-stage','analysis-two-stage',
        'plan-two-stage','active',1,'comprehensive_ready','demo',1
      );
      INSERT INTO remediation_targets(
        id,cycle_id,content_card_id,content_card_version,target_order,
        source_finding_key,target_kind,priority,title,finding_explanation,
        recommended_action,status,mastery_status,version
      ) VALUES(
        'target-two-stage','cycle-two-stage','rem-card-complex-v1',1,1,
        'finding-two-stage','knowledge','high','复数','证据','练习',
        'demo_mastered','demo_mastered',1
      );
      INSERT INTO remediation_mock_exams(
        id,session_id,cycle_id,mock_number,title,disclaimer,random_seed,status,version
      ) VALUES(
        'mock-two-stage','session-two-stage','cycle-two-stage',1,'旧综合','demo','seed','generated',1
      );
    `);
    database.exec(migration0049);
    const cycle = database
      .prepare(`SELECT assessment_stage AS assessmentStage FROM remediation_cycles`)
      .get();
    const target = database
      .prepare(`SELECT source_type AS sourceType FROM remediation_targets`)
      .get();
    const mock = database
      .prepare(`SELECT exam_kind AS examKind,format_version AS formatVersion FROM remediation_mock_exams`)
      .get();
    assert.equal(cycle.assessmentStage, "targeted_ready");
    assert.equal(target.sourceType, "analysis_finding");
    assert.deepEqual({ ...mock }, {
      examKind: "legacy_comprehensive",
      formatVersion: 1,
    });
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("every non-empty subset of the ten cards can generate one mixed item per target", async () => {
  const database = await createDatabase();
  try {
    const cards = database
      .prepare(`SELECT id FROM remediation_content_cards ORDER BY id`)
      .all();
    const pool = database
      .prepare(`
        SELECT id, content_card_id AS contentCardId,
               question_type AS questionType
        FROM remediation_assessment_items
        ORDER BY id
      `)
      .all();
    assert.equal(cards.length, 10);
    for (let mask = 1; mask < 2 ** cards.length; mask += 1) {
      const selectedCards = cards.filter((_, index) => mask & (1 << index));
      const targets = selectedCards.map((card, index) => ({
        id: `target-${mask}-${index}`,
        contentCardId: card.id,
      }));
      const selected = selectMixedAssessmentItems(
        targets,
        pool,
        `subset-${mask}`,
      );
      assert.equal(selected.length, targets.length, `mask ${mask}`);
      assert.equal(
        new Set(selected.map((item) => item.target.id)).size,
        targets.length,
        `mask ${mask} target uniqueness`,
      );
      assert.ok(
        selected.some(
          (item) =>
            item.assessment.questionType === "fill_blank" ||
            item.assessment.questionType === "solution",
        ),
        `mask ${mask} must not be all choice questions`,
      );
    }
    const allTargets = cards.map((card, index) => ({
      id: `target-all-${index}`,
      contentCardId: card.id,
    }));
    const allTypes = new Set(
      selectMixedAssessmentItems(allTargets, pool, "all-cards").map(
        (item) => item.assessment.questionType,
      ),
    );
    assert.deepEqual(
      [...allTypes].sort(),
      ["fill_blank", "multiple_choice", "single_choice", "solution"],
    );
  } finally {
    database.close();
  }
});

test("mixed grading accepts choice arrays and parts while preserving partial points", () => {
  const grade = gradeMockSubmission(
    [
      {
        itemId: "multi",
        targetId: "target-multi",
        expectedAnswer: "ABC",
        explanation: "multi",
        explanationSteps: ["识别多选集合", "逐项核对"],
        questionType: "multiple_choice",
        maxPointsX100: 600,
        gradingSpecJson: JSON.stringify({ mode: "choice_set", accepted: ["ABC"] }),
      },
      {
        itemId: "parts",
        targetId: "target-parts",
        expectedAnswer: JSON.stringify({ p1: "2", p2: "3" }),
        explanation: "parts",
        questionType: "solution",
        maxPointsX100: 1_000,
        gradingSpecJson: JSON.stringify({
          mode: "parts",
          parts: [
            { key: "p1", pointsX100: 400, accepted: ["2"] },
            { key: "p2", pointsX100: 600, accepted: ["3"] },
          ],
        }),
      },
      {
        itemId: "rubric",
        targetId: "target-rubric",
        expectedAnswer: "完整答案",
        explanation: "rubric",
        questionType: "solution",
        maxPointsX100: 700,
        gradingSpecJson: JSON.stringify({
          mode: "rubric_aliases",
          points: [
            { pointsX100: 300, aliases: ["关键公式"] },
            { pointsX100: 400, aliases: ["最终结论"] },
          ],
        }),
      },
    ],
    [
      { itemId: "multi", answer: ["C", "A", "B"] },
      { itemId: "parts", answer: { p1: "2", p2: "4" } },
      { itemId: "rubric", answer: "先写关键公式，但还没有完成结论" },
    ],
  );
  assert.equal(grade.earnedPointsX100, 1_300);
  assert.equal(grade.maxPointsX100, 2_300);
  assert.equal(grade.correctCount, 1);
  assert.equal(grade.allCorrect, false);
  assert.equal(grade.results[1].earnedPointsX100, 400);
  assert.equal(grade.results[2].earnedPointsX100, 300);
  assert.deepEqual(grade.results[0].explanationSteps, [
    "识别多选集合",
    "逐项核对",
  ]);
  assert.deepEqual(grade.results[1].explanationSteps, []);
  assert.equal(grade.scoreX100, 5_652);
});
