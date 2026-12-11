import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  buildVerifiedFindingMatchContext,
  demoMasteryEligibility,
  gradeMockSubmission,
  matchFindingToContentCard,
  nextAllowedTier,
  seededShuffle,
} from "../lib/remediation/contracts.ts";

const projectRoot = new URL("../", import.meta.url);
const baselineMigrations = [
  "0000_faithful_juggernaut.sql",
  "0001_profile_subject.sql",
  "0001_track_content_units.sql",
  "0002_friendly_lizard.sql",
  "0003_dark_stingray.sql",
  "0004_slippery_maelstrom.sql",
  "0005_abandoned_ben_parker.sql",
  "0006_opposite_mystique.sql",
  "0007_quiet_nicolaos.sql",
];

const remediationMigrations = [
  "0046_stage_0_5_remediation_loop.sql",
  "0047_independent_remediation_assessment.sql",
  "0048_preserve_legacy_plan_status.sql",
  "0067_spatial_vector_angle_remediation.sql",
];

test("0046-0067 persist eleven isolated demo cards, training ladders, and an independent assessment pool", async () => {
  const migrations = await Promise.all(
    [...baselineMigrations, ...remediationMigrations].map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of migrations) database.exec(migration);

    const cards = database
      .prepare(`
        SELECT id, topic_key AS topicKey, source_kind AS sourceKind,
               release_status AS releaseStatus, usage_scope AS usageScope,
               json_array_length(method_steps_json) AS methodCount,
               json_array_length(common_mistakes_json) AS mistakeCount
        FROM remediation_content_cards
        ORDER BY topic_key
      `)
      .all();
    assert.equal(cards.length, 11);
    assert.ok(cards.every((card) => card.sourceKind === "platform_synthesis_draft"));
    assert.ok(cards.every((card) => card.releaseStatus === "demo_only"));
    assert.ok(cards.every((card) => card.usageScope === "remediation_demo"));
    assert.ok(cards.every((card) => card.methodCount >= 4));
    assert.ok(cards.every((card) => card.mistakeCount >= 1));

    const ladders = database
      .prepare(`
        SELECT content_card_id AS cardId,
               group_concat(tier, ',') AS tiers,
               group_concat(tier_order, ',') AS tierOrders,
               count(*) AS exerciseCount
        FROM (
          SELECT * FROM remediation_exercises
          ORDER BY content_card_id, tier_order
        )
        GROUP BY content_card_id
        ORDER BY content_card_id
      `)
      .all();
    assert.equal(ladders.length, 11);
    assert.ok(ladders.every((ladder) => ladder.exerciseCount === 3));
    assert.ok(ladders.every((ladder) => ladder.tiers === "easy,medium,gaokao"));
    assert.ok(ladders.every((ladder) => ladder.tierOrders === "1,2,3"));
    assert.equal(
      database.prepare("SELECT count(*) AS count FROM remediation_exercises").get()
        .count,
      33,
    );

    const assessmentPools = database
      .prepare(`
        SELECT content_card_id AS cardId, count(*) AS itemCount,
               count(DISTINCT prompt_text) AS distinctPromptCount
        FROM remediation_assessment_items
        GROUP BY content_card_id
        ORDER BY content_card_id
      `)
      .all();
    assert.equal(assessmentPools.length, 10);
    assert.ok(assessmentPools.every((pool) => pool.itemCount === 2));
    assert.ok(assessmentPools.every((pool) => pool.distinctPromptCount === 2));
    assert.equal(
      database
        .prepare("SELECT count(*) AS count FROM remediation_assessment_items")
        .get().count,
      20,
    );
    assert.equal(
      database
        .prepare(`
          SELECT count(*) AS count
          FROM remediation_assessment_items AS assessment
          INNER JOIN remediation_exercises AS exercise
            ON assessment.prompt_text = exercise.prompt_text
        `)
        .get().count,
      0,
    );
    assert.equal(
      database
        .prepare(`
          SELECT count(*) AS count
          FROM remediation_assessment_items
          WHERE purpose <> 'independent_comprehensive'
             OR difficulty <> 'gaokao'
             OR source_kind <> 'platform_synthesis_draft'
             OR release_status <> 'demo_only'
        `)
        .get().count,
      0,
    );

    assert.throws(
      () =>
        database.exec(`
          UPDATE remediation_content_cards
          SET release_status = 'published'
          WHERE id = 'rem-card-complex-v1'
        `),
      /CHECK constraint failed/,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("0047 preserves legacy exercise-backed mock rows and 0048 permits an audited completed-plan origin", async () => {
  const base = await Promise.all(
    [...baselineMigrations, remediationMigrations[0]].map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const upgrade = await Promise.all(
    remediationMigrations.slice(1).map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec("PRAGMA foreign_keys = ON");
    for (const migration of base) database.exec(migration);
    database.exec(`
      INSERT INTO app_sessions (id, token_hash, expires_at)
      VALUES ('session-upgrade', 'hash-upgrade', unixepoch() + 3600);
      INSERT INTO paper_cases (
        id, session_id, title, grade, track, subject, region,
        status, current_parse_version
      ) VALUES (
        'paper-upgrade', 'session-upgrade', '匿名升级试卷', '高三', 'gaokao',
        'math', '河南', 'analyzed', 1
      );
      INSERT INTO paper_analyses (
        id, paper_id, session_id, parse_version, status, prompt_version,
        provider, model
      ) VALUES (
        'analysis-upgrade', 'paper-upgrade', 'session-upgrade', 1,
        'succeeded', 'paper-analysis-v3', 'provider', 'model'
      );
      INSERT INTO study_plans (
        id, session_id, paper_id, analysis_id, title, status, version,
        activated_at, completed_at
      ) VALUES (
        'plan-upgrade', 'session-upgrade', 'paper-upgrade', 'analysis-upgrade',
        '历史已完成计划', 'completed', 2, unixepoch()-60, unixepoch()-30
      );
      INSERT INTO remediation_cycles (
        id, session_id, paper_id, analysis_id, study_plan_id, cycle_number,
        status, disclaimer, version
      ) VALUES (
        'cycle-legacy', 'session-upgrade', 'paper-upgrade', 'analysis-upgrade',
        'plan-upgrade', 1, 'comprehensive_ready', 'demo only', 1
      );
      INSERT INTO remediation_targets (
        id, cycle_id, content_card_id, content_card_version, target_order,
        source_finding_key, target_kind, priority, title,
        finding_explanation, recommended_action, status, mastery_status, version
      ) VALUES (
        'target-legacy', 'cycle-legacy', 'rem-card-complex-v1', 1, 1,
        'finding-legacy', 'knowledge', 'high', '复数', '历史目标', '复习',
        'demo_mastered', 'demo_mastered', 1
      );
      INSERT INTO remediation_mock_exams (
        id, session_id, cycle_id, mock_number, title, disclaimer,
        random_seed, status, version
      ) VALUES (
        'mock-legacy', 'session-upgrade', 'cycle-legacy', 1, '历史综合卷',
        'demo only', 'legacy-seed', 'generated', 1
      );
      INSERT INTO remediation_mock_items (
        id, mock_exam_id, target_id, exercise_id, item_order,
        prompt_snapshot, expected_answer_snapshot, explanation_snapshot
      ) VALUES (
        'mock-item-legacy', 'mock-legacy', 'target-legacy',
        'rem-ex-complex-gaokao-v1', 1, '历史训练题快照', 'A', '历史解析'
      );
    `);

    for (const migration of upgrade) database.exec(migration);
    const preserved = database
      .prepare(`
        SELECT exercise_id AS exerciseId, assessment_item_id AS assessmentItemId,
               answer_normalization_snapshot AS normalization
        FROM remediation_mock_items
        WHERE id = 'mock-item-legacy'
      `)
      .get();
    assert.deepEqual({ ...preserved }, {
      exerciseId: "rem-ex-complex-gaokao-v1",
      assessmentItemId: null,
      normalization: "choice_uppercase",
    });

    database.exec(`
      INSERT INTO remediation_cycles (
        id, session_id, paper_id, analysis_id, study_plan_id, parent_cycle_id,
        origin_plan_status, cycle_number, status, disclaimer, version
      ) VALUES (
        'cycle-upgraded', 'session-upgrade', 'paper-upgrade', 'analysis-upgrade',
        'plan-upgrade', 'cycle-legacy', 'completed', 2, 'learning', 'demo only', 1
      );
    `);
    assert.equal(
      database
        .prepare("SELECT status FROM study_plans WHERE id='plan-upgrade'")
        .get().status,
      "completed",
    );
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO remediation_cycles (
            id, session_id, paper_id, analysis_id, study_plan_id,
            origin_plan_status, cycle_number, status, disclaimer, version
          ) VALUES (
            'cycle-wrong-origin', 'session-upgrade', 'paper-upgrade',
            'analysis-upgrade', 'plan-upgrade', 'active', 3, 'learning',
            'demo only', 1
          );
        `),
      /owned active plan or preserved legacy completed plan/,
    );
    assert.throws(
      () =>
        database.exec(`
          UPDATE remediation_assessment_items
          SET prompt_text='不可改写'
          WHERE id='assess-complex-locus-v1'
        `),
      /append-only/,
    );
    assert.deepEqual(database.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    database.close();
  }
});

test("the desktop 92/150 findings map uniquely to eight relevant targets and the Demo state machine stays server-decidable", async () => {
  const migrations = await Promise.all(
    [...baselineMigrations, ...remediationMigrations].map((name) =>
      readFile(new URL(`drizzle/${name}`, projectRoot), "utf8"),
    ),
  );
  const database = new DatabaseSync(":memory:");
  try {
    for (const migration of migrations) database.exec(migration);
    const cards = database
      .prepare(`
        SELECT id, slug, topic_key AS topicKey, title,
               match_terms_json AS matchTermsJson
        FROM remediation_content_cards
      `)
      .all();
    const fixtures = [
      ["calculation", "近似计算精度不足", "近似值取整与标准答案有偏差，数值计算和精度控制不足", "加强近似计算、验算并保留中间精度", "approximation"],
      ["calculation", "复数运算符号错误", "复数化简实部符号错误，对复数性质和运算规则不熟", "复习复数性质、共轭与模", "complex"],
      ["knowledge", "圆锥曲线性质混淆", "双曲线离心率误用椭圆公式，未分清二者性质", "系统复习圆锥曲线，重点辨析椭圆与双曲线离心率", "conic_eccentricity_distinction"],
      ["knowledge", "函数单调性判断不严谨", "比较函数大小只估计，没有严谨检查单调性", "先分析单调性再结合区间判断", "monotonicity"],
      ["method", "解答题步骤完整性不足", "跳步、逻辑链不全、最后一问未完成或关键步骤缺失", "每步写逻辑依据，避免跳步，复杂证明完整作答", "solution_completeness_scoring"],
      ["calculation", "数列求和化简错误", "数列求和最后化简错误", "练习裂项相消并检查化简细节", "telescoping_sequence_sum"],
      ["reading", "题目要求理解不透彻", "概率统计题理解偏差导致结论反向", "在解答题中仔细读取要求并核对结论方向", "probability_expectation_order"],
      ["format", "选择题漏选", "漏选正确项，全面检查不足", "逐项检查所有选项", "multiple_choice_exact_set_checking"],
    ];
    const matchedTopics = fixtures.map(
      ([type, title, explanation, recommendedAction], index) => {
        const match = matchFindingToContentCard(
          {
            key: `finding-${index + 1}`,
            type,
            title,
            explanation,
            recommendedAction,
          },
          cards,
        );
        assert.ok(match, `finding-${index + 1} should have one unambiguous card`);
        return match.topicKey;
      },
    );
    assert.deepEqual(matchedTopics, fixtures.map((fixture) => fixture[4]));

    const currentPaperFindings = [
      {
        finding: {
          key: "finding-1",
          type: "calculation",
          title: "复数化简符号错误",
          explanation:
            "在复数化简中，分子分母同乘共轭复数后，实部符号计算错误，导致结果错误。",
          recommendedAction:
            "复习复数四则运算规则，特别是共轭复数乘法及实部虚部符号判断。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-2",
            quote: "分子分母同乘 1+i，算得 z=-i，选择 B。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-2",
            promptText: "复数 z=(1+i)/(1-i)，求 z。选项：A.i B.-i C.1 D.-1。",
          },
        ],
        expectedTopic: "complex",
      },
      {
        finding: {
          key: "finding-2",
          type: "calculation",
          title: "近似计算与取整错误",
          explanation:
            "在三维测距近似计算中，乘法结果取整错误，未达到题目要求的精度。",
          recommendedAction:
            "加强近似数计算练习，注意有效数字与取整规则，养成验算习惯。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-12",
            quote: "315×1.732≈550，所以填550。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-12",
            promptText:
              "某空间测距模型化简得到高度 h=315√3 米，取 √3≈1.732，结果保留到整数。",
          },
        ],
        expectedTopic: "approximation",
      },
      {
        finding: {
          key: "finding-3",
          type: "knowledge",
          title: "函数不等式边界处理不严谨",
          explanation:
            "在利用指数函数不等式求参数范围时，未讨论临界值能否取到，导致结论边界错误。",
          recommendedAction:
            "学习含参不等式恒成立问题的解法，注意端点值的检验与讨论。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-18",
            quote:
              "利用 e^x≥1+x+x²/2，得到 a<1/2；临界值没有验证。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-18",
            promptText:
              "设 f(x)=e^x-(a/2)x²，若相关不等式在正半轴恒成立，求 a 的范围。",
          },
        ],
        expectedTopic: "derivative_parameter_discussion",
      },
      {
        finding: {
          key: "finding-4",
          type: "knowledge",
          title: "圆锥曲线综合题未完成",
          explanation:
            "第19题涉及椭圆方程求解及定点定值问题，学生未完成解答，显示综合解题能力不足。",
          recommendedAction:
            "针对圆锥曲线综合题进行专项训练，掌握联立方程、韦达定理及几何性质的综合应用。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-19",
            quote:
              "设直线 l:y=kx+m，与椭圆联立。后续计算太长，未完成。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-19",
            promptText:
              "椭圆 C:x²/a²+y²/b²=1（a>b>0）的焦距及过定点条件已知，研究过焦点相关直线的定点与距离差定值。",
          },
        ],
        expectedTopic: "ellipse",
      },
      {
        finding: {
          key: "finding-5",
          type: "method",
          title: "函数比较漏检验单调区间",
          explanation:
            "在比较函数值大小时，未检验函数在特定区间的单调性，导致排序错误。",
          recommendedAction:
            "复习函数单调性判断方法，在比较大小前先分析函数性质。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-6",
            quote: "我估计 e^(-1) 最大，排除后选择 C。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-6",
            promptText: "比较 ln2、1/2、e^(-1) 的大小。",
          },
        ],
        expectedTopic: "monotonicity",
      },
      {
        finding: {
          key: "finding-6",
          type: "method",
          title: "数列求和末步化简错误",
          explanation:
            "在数列求和的裂项相消步骤中，末步化简错误，导致结果不正确。",
          recommendedAction: "加强代数化简训练，注意通分与约分的准确性。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-17",
            quote:
              "b_n=4/[n(n+1)]，裂项相消后把 T_n 化简为 4(n-1)/(n+1)。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-17",
            promptText:
              "数列 {b_n} 满足 b_1=2，b_(n+1)/b_n=a_n/a_(n+2)，求前 n 项和 T_n。",
          },
        ],
        expectedTopic: "telescoping_sequence_sum",
      },
      {
        finding: {
          key: "finding-7",
          type: "knowledge",
          title: "概率期望顺序判断错误",
          explanation:
            "在概率期望问题中，对最优顺序的判断逻辑错误，导致结论相反。",
          recommendedAction:
            "复习概率期望问题，理解期望最小化/最大化的策略选择。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-21",
            quote: "因为 p_2>p_3，为了使期望更小，应该先派丙，再派乙。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-21",
            promptText:
              "甲、乙、丙独立闯关，依次派出，成功即停止；比较乙、丙的顺序。",
          },
        ],
        expectedTopic: "probability_expectation_order",
      },
      {
        finding: {
          key: "finding-8",
          type: "reading",
          title: "题目理解偏差",
          explanation:
            "部分题目（如第5题）对概念理解存在偏差，导致公式应用错误。",
          recommendedAction: "仔细审题，准确理解题目中的数学概念与条件。",
        },
        evidenceRefs: [
          {
            itemId: "confirmed-item-5",
            quote: "c=√(4+5)=3，我误把离心率写成c/b，选择A。",
          },
        ],
        confirmedItems: [
          {
            id: "confirmed-item-5",
            promptText: "双曲线 x²/4-y²/5=1 的离心率为多少？",
          },
        ],
        expectedTopic: "conic_eccentricity_distinction",
      },
    ];
    const currentPaperTopics = [];
    for (const fixture of currentPaperFindings) {
      const evidenceContext = buildVerifiedFindingMatchContext(
        fixture.evidenceRefs,
        fixture.confirmedItems,
      );
      const match = matchFindingToContentCard(
        fixture.finding,
        cards,
        evidenceContext,
      );
      assert.ok(match, `${fixture.finding.key} must map from verified evidence`);
      currentPaperTopics.push(match.topicKey);
    }
    assert.deepEqual(
      currentPaperTopics,
      currentPaperFindings.map((fixture) => fixture.expectedTopic),
    );
    assert.equal(new Set(currentPaperFindings.map((fixture) => fixture.finding.key)).size, 8);
    assert.equal(new Set(currentPaperTopics).size, 8);

    const genericReadingFinding = currentPaperFindings[7].finding;
    assert.equal(matchFindingToContentCard(genericReadingFinding, cards), null);
    const spatialFinding = {
      key: "finding-spatial-angle",
      type: "method",
      title: "夹角结果错误",
      explanation: "学生在空间几何计算中，法向量与坐标不匹配，导致夹角结果错误。",
      recommendedAction: "复习空间向量计算，核对法向量与所属平面。",
    };
    const spatialMatch = matchFindingToContentCard(
      spatialFinding,
      cards,
      buildVerifiedFindingMatchContext(
        [{ itemId: "confirmed-spatial", quote: "法向量与坐标不匹配" }],
        [{ id: "confirmed-spatial", promptText: "求空间两平面的夹角。" }],
      ),
    );
    assert.equal(spatialMatch?.topicKey, "spatial_vector_angle");
    const boundaryMatch = matchFindingToContentCard(
      {
        key: "finding-exponential-boundary",
        type: "knowledge",
        title: "结论边界错误",
        explanation: "不等式结论边界处理有误。",
        recommendedAction: "复核临界取值。",
      },
      cards,
      buildVerifiedFindingMatchContext(
        [{ itemId: "confirmed-exponential", quote: "由 e^x≥1+x+x²/2 得到 a<1/2，临界值没有验证。" }],
        [{ id: "confirmed-exponential", promptText: "若不等式在正半轴恒成立，求参数 a 的范围。" }],
      ),
    );
    assert.equal(boundaryMatch?.topicKey, "derivative_parameter_discussion");
    assert.equal(
      matchFindingToContentCard({ ...spatialFinding, title: "学习方法不明确", explanation: "需要继续复习。", recommendedAction: "继续学习。" }, cards),
      null,
      "generic findings without verified spatial evidence must not map to the spatial card",
    );
    assert.equal(
      buildVerifiedFindingMatchContext(
        [{ itemId: "missing-item", quote: "双曲线离心率" }],
        currentPaperFindings[7].confirmedItems,
      ),
      "",
      "unreferenced paper content must not enter the matching context",
    );
  } finally {
    database.close();
  }

  assert.equal(nextAllowedTier([]), "easy");
  assert.equal(nextAllowedTier(["easy"]), "medium");
  assert.equal(nextAllowedTier(["easy", "medium"]), "gaokao");
  assert.equal(nextAllowedTier(["easy", "medium", "gaokao"]), null);
  assert.equal(
    demoMasteryEligibility({
      demoEnvironment: true,
      cycleMode: "demo",
      masteryPolicy: "demo_attempt_completion",
      targetStatus: "current",
      attemptedTiers: ["easy", "medium", "gaokao"],
    }).eligible,
    true,
  );
  assert.equal(
    demoMasteryEligibility({
      demoEnvironment: false,
      cycleMode: "demo",
      masteryPolicy: "demo_attempt_completion",
      targetStatus: "current",
      attemptedTiers: ["easy", "medium", "gaokao"],
    }).eligible,
    false,
  );
  const grade = gradeMockSubmission(
    [
      { itemId: "item-1", targetId: "target-1", expectedAnswer: "A", explanation: "一" },
      { itemId: "item-2", targetId: "target-2", expectedAnswer: "B", explanation: "二" },
    ],
    [
      { itemId: "item-1", answer: "a" },
      { itemId: "item-2", answer: "C" },
    ],
  );
  assert.equal(grade.correctCount, 1);
  assert.equal(grade.totalCount, 2);
  assert.equal(grade.allCorrect, false);
  assert.deepEqual(
    grade.results.filter((result) => !result.isCorrect).map((result) => result.targetId),
    ["target-2"],
  );
  assert.deepEqual(seededShuffle([1, 2, 3, 4], "fixed-seed"), seededShuffle([1, 2, 3, 4], "fixed-seed"));
});

test("remediation APIs keep findings, ordering, Demo mastery, and mock cycling server-side", async () => {
  const files = await Promise.all([
    readFile(new URL("app/api/remediation/cycles/route.ts", projectRoot), "utf8"),
    readFile(new URL("app/api/remediation/cycles/[cycleId]/route.ts", projectRoot), "utf8"),
    readFile(
      new URL(
        "app/api/remediation/targets/[targetId]/attempts/route.ts",
        projectRoot,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "app/api/remediation/targets/[targetId]/mastery/route.ts",
        projectRoot,
      ),
      "utf8",
    ),
    readFile(new URL("app/api/remediation/cycles/[cycleId]/mocks/route.ts", projectRoot), "utf8"),
    readFile(
      new URL(
        "app/api/remediation/mocks/[mockId]/submissions/route.ts",
        projectRoot,
      ),
      "utf8",
    ),
    readFile(new URL("lib/remediation/contracts.ts", projectRoot), "utf8"),
    readFile(new URL("lib/remediation/service.ts", projectRoot), "utf8"),
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
    readFile(new URL("drizzle/0046_stage_0_5_remediation_loop.sql", projectRoot), "utf8"),
    readFile(new URL("drizzle/0047_independent_remediation_assessment.sql", projectRoot), "utf8"),
    readFile(new URL("drizzle/0048_preserve_legacy_plan_status.sql", projectRoot), "utf8"),
  ]);
  const [collection, detail, attempts, mastery, mock, submit, core, service, product, migration, assessmentMigration, compatibilityMigration] =
    files;

  assert.match(collection, /createRemediationCycle/);
  assert.match(service, /validatePaperAnalysis/);
  assert.match(service, /analysis\.findings\.map/);
  assert.match(service, /selectedFindingKeys/);
  assert.match(service, /duplicateFindingKeys/);
  assert.match(service, /dedupApplied/);
  assert.match(service, /nextStepsUsed: false/);
  assert.match(service, /eq\(studyPlans\.sessionId, sessionId\)/);
  assert.match(service, /owned\.analysis\.staleAt/);
  assert.match(service, /reviewStatus !== "confirmed"/);

  assert.match(detail, /loadRemediationCycleDetail/);
  assert.match(service, /remediationTargets/);
  assert.match(service, /currentTarget/);
  assert.match(service, /expectedAnswer/);
  assert.match(service, /submitted/);
  assert.match(attempts, /submitRemediationTargetAttempt/);
  assert.match(service, /nextAllowedTier/);
  assert.match(service, /owned\.target\.status !== "current"/);
  assert.match(service, /remediationTargetAttempts/);
  assert.match(service, /explanationStepsSnapshotJson/);
  assert.match(service, /workedExamples/);
  assert.match(mastery, /markRemediationTargetDemoMastered/);
  assert.match(service, /demo_mastered/);
  assert.match(service, /demo_attempt_completion/);
  assert.match(service, /demoMasteryEligibility/);
  assert.match(mock, /generateRemediationMock/);
  assert.match(service, /seededShuffle/);
  assert.match(service, /comprehensive_ready/);
  assert.match(submit, /submitRemediationMock/);
  assert.match(service, /nextCycle/);
  assert.match(service, /wrongTargetIds/);
  assert.match(service, /grade\.allCorrect/);
  assert.match(service, /remediationAssessmentItems/);
  assert.match(service, /reusedTrainingExercise: false/);
  assert.match(service, /originPlanStatus/);

  assert.match(core, /export function matchFindingToContentCard/);
  assert.match(core, /export function nextAllowedTier/);
  assert.match(core, /export function demoMasteryEligibility/);
  assert.match(core, /export function seededShuffle/);
  assert.match(core, /export function gradeMockSubmission/);

  assert.match(migration, /CHECK \(`release_status`='demo_only'\)/);
  assert.match(migration, /CHECK \(`mode`='demo'\)/);
  assert.match(migration, /remediation_mock_items_exam_target_uq/);
  assert.doesNotMatch(migration, /remediation_mock_items_exam_exercise_uq/);
  assert.match(assessmentMigration, /CREATE TABLE `remediation_assessment_items`/);
  assert.match(assessmentMigration, /CHECK \(\(`exercise_id` IS NULL\) <> \(`assessment_item_id` IS NULL\)\)/);
  assert.match(compatibilityMigration, /remediation_cycles_owned_origin_plan_required/);
  assert.match(compatibilityMigration, /rem-card-conic-eccentricity-v1/);
  assert.match(compatibilityMigration, /rem-card-solution-completeness-v1/);

  assert.match(product, /"补弱清单","逐点学习","综合测验与整卷"/);
  assert.match(product, /Demo 已掌握/);
  assert.match(product, /不构成正式掌握/);
  assert.match(product, /data-demo-master-target/);
  assert.match(product, /remediationAttemptForm/);
  assert.match(product, /remediationMockForm/);
  assert.match(product, /不会全是单项选择题/);
  assert.match(product, /跟着例题走一遍/);
  assert.match(product, /renderStepByStepAnalysis/);
  assert.match(product, /提交后在原题下方逐步讲解/);
  assert.match(product, /Demo 流程已完成（非正式掌握）/);
  assert.match(product, /旧版只读记录（缺少新版诊断证据）/);
  assert.match(product, /没有发现可由题目证据支持的薄弱点/);
  assert.match(product, /option\.replace\(new RegExp/);
  assert.doesNotMatch(product, /q-gaokao-monotonicity-retest-v1/);
});
