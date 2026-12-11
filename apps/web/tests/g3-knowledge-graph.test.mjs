import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import test from "node:test";
import vm from "node:vm";

import graphSource from "../../../data/knowledge-graph/g3-all-subjects-v1.mjs";

const webRoot = new URL("../", import.meta.url);
const inventoryRoot = fileURLToPath(
  new URL(
    "../../../data/methodology/teacher-videos/runs/",
    import.meta.url,
  ),
);
let formalInventoryPromise;

async function loadFormalInventory() {
  if (!formalInventoryPromise) {
    formalInventoryPromise = (async () => {
      const files = [];
      async function walk(root) {
        for (const entry of await readdir(root, { withFileTypes: true })) {
          const entryPath = path.join(root, entry.name);
          if (entry.isDirectory()) await walk(entryPath);
          else if (
            entry.isFile()
            && entry.name === "bilibili-inventory.jsonl"
          ) {
            files.push(entryPath);
          }
        }
      }
      await walk(inventoryRoot);
      const rows = [];
      for (const filePath of files.sort()) {
        rows.push(
          ...(await readFile(filePath, "utf8"))
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line)),
        );
      }
      return rows;
    })();
  }
  return formalInventoryPromise;
}

function formalInventoryStats(rows) {
  const subjectCodes = new Set(Object.keys(graphSource.subjects));
  const scopedRows = rows.filter((row) =>
    row.subjects?.some((subject) => subjectCodes.has(subject))
  );
  const subjectCounts = Object.fromEntries(
    [...subjectCodes].map((subject) => [
      subject,
      scopedRows.filter((row) => row.subjects.includes(subject)).length,
    ]),
  );
  const multiSubjectRows = scopedRows.filter(
    (row) =>
      row.subjects.filter((subject) => subjectCodes.has(subject)).length > 1,
  );
  const creatorsByNativeId = new Map();
  for (const row of scopedRows) {
    const creators = creatorsByNativeId.get(row.native_content_id) ?? new Set();
    creators.add(row.external_creator_id);
    creatorsByNativeId.set(row.native_content_id, creators);
  }
  const crossAccountGroups = [...creatorsByNativeId.values()].filter(
    (creators) => creators.size > 1,
  );
  return {
    rows: scopedRows,
    subjectCounts,
    inventoryEvents: new Set(scopedRows.map((row) => row.id)).size,
    subjectAssignments: Object.values(subjectCounts).reduce(
      (sum, count) => sum + count,
      0,
    ),
    nativeContentIds: new Set(
      scopedRows.map((row) => row.native_content_id),
    ).size,
    multiSubjectEvents: multiSubjectRows.length,
    multiSubjectCardinality: Object.fromEntries(
      [...new Set(multiSubjectRows.map((row) => row.subjects.length))]
        .sort((left, right) => left - right)
        .map((cardinality) => [
          cardinality,
          multiSubjectRows.filter(
            (row) => row.subjects.length === cardinality,
          ).length,
        ]),
    ),
    crossAccountGroups: crossAccountGroups.length,
    crossAccountExtraScopeEvents: crossAccountGroups.reduce(
      (sum, creators) => sum + creators.size - 1,
      0,
    ),
  };
}

async function loadPublicGraph() {
  const source = await readFile(
    new URL("public/product/g3-knowledge-graph-data.js", webRoot),
    "utf8",
  );
  const context = {};
  context.globalThis = context;
  vm.runInNewContext(source, context);
  return context.G3KnowledgeGraphData;
}

async function loadReviewGraph() {
  return JSON.parse(
    await readFile(
      new URL(
        "../../../data/knowledge-graph/generated/g3-all-subjects-methodology-review-data.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
}

function assertLearningSequenceIsAcyclic(subject) {
  const nodeIds = new Set(subject.nodes.map((node) => node.id));
  const outgoing = new Map([...nodeIds].map((id) => [id, []]));
  const indegree = new Map([...nodeIds].map((id) => [id, 0]));

  for (const edge of subject.edges.filter(
    (candidate) => candidate.type === "learning_sequence",
  )) {
    outgoing.get(edge.from).push(edge.to);
    indegree.set(edge.to, indegree.get(edge.to) + 1);
  }

  const queue = [...indegree]
    .filter(([, degree]) => degree === 0)
    .map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const id = queue.shift();
    visited += 1;
    for (const target of outgoing.get(id)) {
      const next = indegree.get(target) - 1;
      indegree.set(target, next);
      if (next === 0) queue.push(target);
    }
  }
  assert.equal(
    visited,
    subject.nodes.length,
    `${subject.subject} learning_sequence must be acyclic`,
  );
}

function assertRecencyRanks(subject) {
  const byNode = new Map();
  for (const item of subject.methodologyItems) {
    for (const match of item.matches) {
      const candidates = byNode.get(match.nodeId) ?? [];
      candidates.push({
        id: item.id,
        nativeContentId: item.nativeContentId,
        publishedAt: item.publishedAt,
        rank: match.recencyRank,
      });
      byNode.set(match.nodeId, candidates);
    }
  }

  for (const [nodeId, items] of byNode) {
    items.sort(
      (left, right) =>
        right.publishedAt.localeCompare(left.publishedAt) ||
        right.nativeContentId.localeCompare(left.nativeContentId) ||
        right.id.localeCompare(left.id),
    );
    assert.deepEqual(
      items.map((item) => item.rank),
      items.map((_, index) => index + 1),
      `${nodeId} must rank newer inventory events first`,
    );
  }
}

function assertPhaseBlocksAreContiguous(subjectKey, domains) {
  const closedPhases = new Set();
  let activePhase = null;
  for (const domain of domains) {
    if (domain.phase === activePhase) continue;
    if (activePhase !== null) closedPhases.add(activePhase);
    assert.equal(
      closedPhases.has(domain.phase),
      false,
      `${subjectKey} phase ${domain.phase} must be one contiguous route block`,
    );
    activePhase = domain.phase;
  }
}

test("source taxonomy differentiates all nine Gaokao subjects", () => {
  assert.equal(graphSource.version, "g3-gaokao-all-subjects-knowledge-graph-v1");
  assert.equal(graphSource.grade, "g3");
  assert.equal(graphSource.track, "gaokao");
  assert.equal(graphSource.exhaustiveClaim, false);
  assert.equal(graphSource.status, "candidate_academic_review_required");
  assert.deepEqual(
    Object.keys(graphSource.subjects).sort(),
    [
      "biology",
      "chemistry",
      "chinese",
      "english",
      "geography",
      "history",
      "math",
      "physics",
      "politics",
    ],
  );

  const math = graphSource.subjects.math;
  const chinese = graphSource.subjects.chinese;
  assert.equal(math.ontologyStyle, "knowledge_first_with_question_type_tags");
  assert.equal(chinese.ontologyStyle, "question_task_first");
  assert.equal(math.domains.length, 12);
  assert.equal(
    math.domains.reduce((total, domain) => total + domain.children.length, 0),
    66,
  );
  assert.equal(chinese.domains.length, 8);
  assert.equal(
    chinese.domains.reduce(
      (total, domain) => total + domain.children.length,
      0,
    ),
    51,
  );

  const mathTitles = math.domains.map((domain) => domain.title);
  for (const required of [
    "集合、逻辑与不等式",
    "函数",
    "导数",
    "三角函数与解三角形",
    "平面向量",
    "数列",
    "立体几何与空间向量",
    "平面解析几何",
    "计数原理",
    "概率与统计",
    "复数",
    "数学建模与综合应用",
  ]) {
    assert.ok(mathTitles.includes(required), `math must include ${required}`);
  }

  const chineseTitles = [
    ...chinese.domains.map((domain) => domain.title),
    ...chinese.domains.flatMap((domain) =>
      domain.children.map((child) => child.title),
    ),
  ];
  for (const required of [
    "名篇名句默写",
    "文言翻译",
    "选择题判断",
    "写作",
    "简答题分点",
  ]) {
    assert.ok(
      chineseTitles.some((title) => title.includes(required)),
      `Chinese must include ${required}`,
    );
  }

  const serialized = Object.values(graphSource.subjects)
    .flatMap((subject) => [
      subject.root.title,
      ...subject.domains.flatMap((domain) => [
        domain.title,
        ...domain.children.map((child) => child.title),
      ]),
    ])
    .join("|");
  for (const placeholder of ["核心概念", "基本方法", "典型应用"]) {
    assert.doesNotMatch(serialized, new RegExp(placeholder));
  }

  const requiredBySubject = {
    english: ["听力", "阅读", "完形", "语法填空", "应用文", "读后续写"],
    physics: ["运动", "力", "能量", "电场", "磁场", "电磁感应", "实验"],
    chemistry: ["离子反应", "氧化还原", "平衡", "电化学", "实验", "有机"],
    biology: ["细胞", "代谢", "遗传", "稳态", "生态", "实验"],
    history: ["中国古代史", "中国近代史", "世界", "史料", "历史解释"],
    geography: ["地图", "大气", "水", "地貌", "区位", "区域"],
    politics: ["中国特色社会主义", "经济制度", "政治制度", "哲学原理", "逻辑", "法律"],
  };
  for (const [subject, requiredTerms] of Object.entries(requiredBySubject)) {
    const source = graphSource.subjects[subject];
    assertPhaseBlocksAreContiguous(subject, source.domains);
    assert.ok(source.domains.length >= 6, `${subject} needs substantive parent domains`);
    assert.ok(
      source.domains.reduce((sum, domain) => sum + domain.children.length, 0) >= 30,
      `${subject} needs substantive child nodes`,
    );
    const titles = [
      ...source.domains.map((domain) => domain.title),
      ...source.domains.flatMap((domain) => domain.children.map((child) => child.title)),
    ].join("|");
    for (const term of requiredTerms) {
      assert.ok(titles.includes(term), `${subject} must include ${term}`);
    }
  }
});

test("generated graph is complete, connected, acyclic, and review-safe", async () => {
  const graph = await loadPublicGraph();
  assert.equal(graph.status, "candidate_academic_review_required");
  assert.equal(graph.exhaustiveClaim, false);

  for (const [key, subject] of Object.entries(graph.subjects)) {
    const source = graphSource.subjects[key];
    const domains = source.domains.length;
    const children = source.domains.reduce(
      (sum, domain) => sum + domain.children.length,
      0,
    );
    const expected = {
      nodes: 1 + domains + children,
      domains,
      children,
      edges:
        domains
        + Math.max(0, domains - 1)
        + children
        + source.domains.reduce(
          (sum, domain) => sum + Math.max(0, domain.children.length - 1),
          0,
        ),
    };
    const nodeIds = new Set(subject.nodes.map((node) => node.id));
    assert.equal(nodeIds.size, expected.nodes);
    assert.equal(subject.nodes.length, expected.nodes);
    assert.equal(subject.stats.domains, expected.domains);
    assert.equal(subject.stats.children, expected.children);
    assert.equal(subject.edges.length, expected.edges);
    assert.equal(
      subject.edges.filter((edge) => edge.type === "contains").length,
      subject.nodes.length - 1,
      `${key} must have one containment edge for every non-root node`,
    );
    assert.ok(nodeIds.has(subject.rootId));
    for (const node of subject.nodes) {
      assert.ok(node.title.trim(), `${node.id} needs a title`);
      assert.ok(node.summary.trim(), `${node.id} needs a summary`);
      assert.ok(node.objective.trim(), `${node.id} needs a learning objective`);
      assert.ok(
        node.questionTypes.length > 0,
        `${node.id} needs subject-specific question types`,
      );
      assert.ok(
        node.methodSteps.length > 0,
        `${node.id} needs executable method steps`,
      );
      assert.ok(
        node.pitfalls.length > 0,
        `${node.id} needs concrete pitfalls`,
      );
      assert.ok(node.aliases.length > 0, `${node.id} needs matching aliases`);
    }
    for (const edge of subject.edges) {
      assert.ok(nodeIds.has(edge.from), `${edge.id} source must resolve`);
      assert.ok(nodeIds.has(edge.to), `${edge.id} target must resolve`);
      assert.notEqual(edge.from, edge.to);
      assert.ok(["contains", "learning_sequence"].includes(edge.type));
    }
    assertLearningSequenceIsAcyclic(subject);
    assertRecencyRanks(subject);
  }

  for (const key of ["physics", "chemistry", "biology"]) {
    const source = graphSource.subjects[key];
    const generated = graph.subjects[key];
    const generatedRoot = generated.nodes.find(
      (node) => node.id === generated.rootId,
    );
    assert.deepEqual(
      [...generatedRoot.questionTypes],
      [...source.root.questionTypes],
      `${key} root question types must survive normalization`,
    );
    assert.deepEqual(
      [...generatedRoot.methodSteps],
      [...source.root.methodSteps],
      `${key} root method steps must survive normalization`,
    );
    assert.deepEqual(
      [...generatedRoot.pitfalls],
      [...source.root.pitfalls],
      `${key} root pitfalls must survive normalization`,
    );
    const sourceChild = source.domains
      .flatMap((domain) => domain.children)
      .find((child) => child.methodSteps?.length > 0);
    assert.ok(sourceChild, `${key} needs a child-specific method contract`);
    const generatedChild = generated.nodes.find(
      (node) => node.id === sourceChild.id,
    );
    assert.deepEqual(
      [...generatedChild.methodSteps],
      [...sourceChild.methodSteps],
      `${key} child-specific method steps must not be overwritten by its parent`,
    );
  }
});

test("shared aliases are explicit low-confidence candidates, never route-order guesses", async () => {
  const graph = await loadReviewGraph();
  for (const subject of Object.values(graph.subjects)) {
    for (const item of subject.methodologyItems) {
      const ambiguousMatches = item.matches.filter(
        (match) =>
          match.type === "title_keyword"
          && match.evidence.ambiguity === "shared_alias_multiple_candidates",
      );
      for (const match of ambiguousMatches) {
        const candidateIds = [...match.evidence.candidate_node_ids].sort();
        assert.ok(candidateIds.length > 1);
        assert.ok(match.confidenceBps <= 6_200);
        assert.deepEqual(
          [...ambiguousMatches]
            .filter((candidate) =>
              candidate.evidence.candidate_node_ids
                .slice()
                .sort()
                .join("\0") === candidateIds.join("\0")
            )
            .map((candidate) => candidate.nodeId)
            .sort(),
          candidateIds,
          `${item.title} must retain every tied candidate with the same evidence set`,
        );
      }
    }
  }

  const mathRange = graph.subjects.math.methodologyItems.find((item) =>
    item.title.includes("值域题零分")
  );
  assert.deepEqual(
    [...mathRange.matches]
      .filter((match) => match.type === "title_keyword")
      .map((match) => match.nodeId),
    ["g3-math-function-range"],
  );
  const physicsSolidLiquid = graph.subjects.physics.methodologyItems.find(
    (item) => item.title.includes("内能、固体和液体"),
  );
  assert.deepEqual(
    [...physicsSolidLiquid.matches]
      .filter((match) => match.type === "title_keyword")
      .map((match) => match.nodeId),
    ["g3-physics-solid-liquid"],
  );
  const chemistryIonic = graph.subjects.chemistry.methodologyItems.find(
    (item) => item.title.includes("离子方程式选择题的秒杀技巧"),
  );
  assert.deepEqual(
    [...chemistryIonic.matches]
      .filter((match) => match.type === "title_keyword")
      .map((match) => match.nodeId)
      .sort(),
    ["g3-chemistry-ionic-equation", "g3-chemistry-process-equations"],
  );
  const biologyDna = graph.subjects.biology.methodologyItems.find((item) =>
    item.title.includes("一个复制叉模型")
  );
  assert.deepEqual(
    [...biologyDna.matches]
      .filter((match) => match.type === "title_keyword")
      .map((match) => match.nodeId)
      .sort(),
    ["g3-biology-cell-cycle", "g3-biology-dna-replication"],
  );
});

test("all nine-subject priority-teacher inventory events are retained without accidental approval", async () => {
  const graph = await loadReviewGraph();
  const formalStats = formalInventoryStats(await loadFormalInventory());
  const inventory = Object.values(graph.subjects).flatMap(
    (subject) => subject.methodologyItems,
  );
  const curated = Object.values(graph.subjects).flatMap(
    (subject) => subject.curatedMethodologyItems,
  );

  for (const [subject, count] of Object.entries(formalStats.subjectCounts)) {
    assert.equal(graph.subjects[subject].methodologyItems.length, count);
  }
  assert.equal(inventory.length, formalStats.subjectAssignments);
  assert.equal(
    new Set(inventory.map((item) => item.id)).size,
    formalStats.inventoryEvents,
    "cross-subject items keep multiple subject assignments but one inventory event id",
  );
  assert.equal(
    new Set(inventory.map((item) => item.nativeContentId)).size,
    formalStats.nativeContentIds,
  );
  assert.ok(formalStats.inventoryEvents >= 10_961, "append-only baseline regressed");
  assert.ok(
    formalStats.subjectAssignments >= 11_863,
    "subject-assignment baseline regressed",
  );
  assert.ok(
    formalStats.nativeContentIds >= 10_942,
    "unique BVID baseline regressed",
  );
  assert.ok(curated.length >= 26);
  assert.ok(inventory.every((item) => item.matches.length >= 1));
  assert.ok(
    inventory.every(
      (item) =>
        item.acquisitionPriority === "highest" &&
        item.recommendationStatus === "pending_review",
    ),
  );
  assert.ok(
    curated.every((item) => item.recommendationStatus !== "approved"),
  );
  const expectedContentMatchType = {
    screened_manifest_topic_ref: "screened_manifest_topic_ref",
    screened_manifest_title: "screened_manifest_title",
    screened_manifest_scope:
      "screened_manifest_scope_pending_classification",
  };
  for (const item of curated) {
    for (const match of item.matches) {
      assert.equal(
        match.type,
        expectedContentMatchType[match.evidence.source],
        `${item.contentId} content match type must preserve its evidence semantics`,
      );
    }
  }
  assert.ok(
    Object.values(graph.subjects).every(
      (subject) => subject.stats.approvedMatches === 0,
    ),
  );
});

test("public student graph ships approved methodology only", async () => {
  const graph = await loadPublicGraph();
  assert.equal(graph.methodologyPublicationBoundary, "approved_only");
  for (const subject of Object.values(graph.subjects)) {
    assert.ok(
      subject.methodologyItems.every(
        (item) => item.recommendationStatus === "approved",
      ),
    );
    assert.ok(
      subject.curatedMethodologyItems.every(
        (item) => item.recommendationStatus === "approved",
      ),
    );
  }
});

test("all-subject report separates unique inventory events from subject assignments", async () => {
  const [reportSource, matchSource] = await Promise.all([
    readFile(
      new URL(
        "../../../reports/g3-all-subjects-knowledge-graph-stats.json",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../../../data/knowledge-graph/generated/g3-all-subjects-methodology-matches.jsonl",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);
  const report = JSON.parse(reportSource);
  const formalStats = formalInventoryStats(await loadFormalInventory());
  const matches = matchSource
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  assert.equal(report.total.inventory_events, formalStats.inventoryEvents);
  assert.equal(
    report.total.subject_inventory_assignments,
    formalStats.subjectAssignments,
  );
  assert.equal(
    report.total.unique_native_content_ids,
    formalStats.nativeContentIds,
  );
  assert.equal(
    report.total.multi_subject_inventory_events,
    formalStats.multiSubjectEvents,
  );
  assert.deepEqual(
    report.total.multi_subject_cardinality,
    formalStats.multiSubjectCardinality,
  );
  assert.equal(
    report.total.cross_account_duplicate_bvid_groups,
    formalStats.crossAccountGroups,
  );
  assert.equal(
    report.total.cross_account_extra_scope_events,
    formalStats.crossAccountExtraScopeEvents,
  );
  assert.equal(report.total.candidate_match_events, matches.length);
  assert.equal(
    new Set(matches.map((match) => match.inventory_event_id)).size,
    formalStats.inventoryEvents,
  );
  assert.ok(matches.every((match) => match.decision === "candidate"));
  const graph = await loadPublicGraph();
  assert.ok(
    matches.every(
      (match) =>
        match.matcher_version === graph.subjects[match.subject].matcherVersion,
    ),
    "every current event must use the subject's explicit matcher version",
  );
  assert.equal(
    graphSource.matcherAlgorithmVersion,
    "g3-all-subject-methodology-matcher-v3",
  );
  for (const subject of Object.values(graph.subjects)) {
    assert.equal(
      subject.matcherBaseVersion,
      graphSource.matcherAlgorithmVersion,
    );
    assert.match(
      subject.matcherVersion,
      new RegExp(
        `^${subject.matcherBaseVersion.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\+snapshot\\.[0-9a-f]{16}$`,
      ),
    );
    assert.equal(subject.matcherSnapshotHash.length, 16);
  }
  assert.equal(report.total.matcher_snapshots, 9);
  assert.equal(report.total.matcher_activations, 9);
  assert.equal(report.total.approved_match_events, 0);
  assert.equal(report.validation.status, "passed");
});

test("0039 adds versioned graph and append-only methodology match events", async () => {
  const migration = await readFile(
    new URL("drizzle/0039_g3_knowledge_methodology_graph.sql", webRoot),
    "utf8",
  );
  for (const table of [
    "knowledge_graph_releases",
    "knowledge_graph_release_nodes",
    "knowledge_graph_release_edges",
    "knowledge_methodology_inventory_match_events",
    "knowledge_methodology_content_match_events",
  ]) {
    assert.match(migration, new RegExp(`CREATE TABLE \`${table}\``));
  }
  assert.match(
    migration,
    /knowledge_methodology_inventory_match_events_no_update/,
  );
  assert.match(
    migration,
    /knowledge_methodology_inventory_match_events_no_delete/,
  );
  assert.match(
    migration,
    /knowledge_methodology_content_match_events_no_update/,
  );
  assert.match(
    migration,
    /knowledge_methodology_content_match_events_no_delete/,
  );
});

test("0040 records differentiated organization profiles for all subjects", async () => {
  const migration = await readFile(
    new URL(
      "drizzle/0040_g3_all_subject_organization_profiles.sql",
      webRoot,
    ),
    "utf8",
  );
  assert.match(migration, /ADD COLUMN `organization_profile`/);
  assert.match(migration, /ADD COLUMN `organization_label`/);
  assert.match(migration, /WHEN 'math' THEN 'knowledge_first_with_question_type_tags'/);
  assert.match(migration, /WHEN 'chinese' THEN 'question_task_first'/);
});

test("0041 registers append-only matcher snapshots and current-only views", async () => {
  const migration = await readFile(
    new URL("drizzle/0041_g3_matcher_snapshots.sql", webRoot),
    "utf8",
  );
  assert.match(
    migration,
    /CREATE TABLE `knowledge_methodology_matcher_snapshots`/,
  );
  assert.match(migration, /knowledge_methodology_matcher_snapshots_no_update/);
  assert.match(migration, /knowledge_methodology_matcher_snapshots_no_delete/);
  assert.match(
    migration,
    /CREATE TABLE `knowledge_methodology_matcher_activation_events`/,
  );
  assert.match(
    migration,
    /older matcher snapshot cannot replace current snapshot/,
  );
  assert.match(
    migration,
    /screened_manifest_scope_pending_classification/,
  );
  assert.match(
    migration,
    /CREATE VIEW `knowledge_methodology_current_matcher_snapshots`/,
  );
  assert.match(
    migration,
    /CREATE VIEW `knowledge_methodology_current_inventory_matches`/,
  );
  assert.match(
    migration,
    /CREATE VIEW `knowledge_methodology_current_content_matches`/,
  );
});

test("0041 activates only complete, monotonic, idempotent matcher snapshots", async () => {
  const migration = await readFile(
    new URL("drizzle/0041_g3_matcher_snapshots.sql", webRoot),
    "utf8",
  );
  const database = new DatabaseSync(":memory:");
  try {
    database.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE knowledge_graph_releases (id TEXT PRIMARY KEY);
      CREATE TABLE knowledge_graph_release_nodes (
        release_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        PRIMARY KEY (release_id,node_id)
      );
      CREATE TABLE methodology_content_items (id TEXT PRIMARY KEY);
      CREATE TABLE knowledge_methodology_inventory_match_events (
        id TEXT PRIMARY KEY,
        release_id TEXT NOT NULL,
        inventory_event_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        matcher_version TEXT NOT NULL
      );
      CREATE TABLE knowledge_methodology_content_match_events (
        id TEXT PRIMARY KEY,
        release_id TEXT NOT NULL,
        content_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        match_type TEXT NOT NULL,
        confidence_bps INTEGER NOT NULL,
        evidence_json TEXT NOT NULL,
        decision TEXT NOT NULL,
        matcher_version TEXT NOT NULL,
        matched_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      INSERT INTO knowledge_graph_releases VALUES ('release');
      INSERT INTO knowledge_graph_release_nodes VALUES ('release','node');
      INSERT INTO methodology_content_items VALUES ('content');
    `);
    database.exec(migration);

    database.exec(`
      INSERT INTO knowledge_methodology_inventory_match_events
      VALUES ('inventory-v1','release','event-v1','node','matcher-v1');
      INSERT INTO knowledge_methodology_content_match_events
      (id,release_id,content_id,node_id,match_type,confidence_bps,evidence_json,
       decision,matcher_version,matched_at,created_at)
      VALUES ('content-v1','release','content','node','screened_manifest_title',
       7000,'{}','candidate','matcher-v1',100,100);
      INSERT INTO knowledge_methodology_matcher_snapshots
      VALUES ('snapshot-v1','release','matcher-v1','base','1111111111111111',
       100,1,1,1,100);
      INSERT INTO knowledge_methodology_matcher_activation_events
      VALUES ('activation-v1','release','snapshot-v1',100,100);
      INSERT INTO knowledge_methodology_matcher_snapshots
      VALUES ('snapshot-v2','release','matcher-v2','base','2222222222222222',
       200,1,1,0,200);
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO knowledge_methodology_matcher_activation_events
          VALUES ('activation-v2','release','snapshot-v2',200,200);
        `),
      /incomplete matcher snapshot/,
    );
    assert.equal(
      database
        .prepare(
          "SELECT matcher_version FROM knowledge_methodology_current_matcher_snapshots",
        )
        .get().matcher_version,
      "matcher-v1",
    );

    database.exec(`
      INSERT INTO knowledge_methodology_inventory_match_events
      VALUES ('inventory-v2','release','event-v2','node','matcher-v2');
      INSERT INTO knowledge_methodology_matcher_activation_events
      VALUES ('activation-v2','release','snapshot-v2',200,200);
      INSERT OR IGNORE INTO knowledge_methodology_matcher_activation_events
      VALUES ('activation-v2','release','snapshot-v2',200,200);
    `);
    assert.equal(
      database
        .prepare(
          "SELECT matcher_version FROM knowledge_methodology_current_matcher_snapshots",
        )
        .get().matcher_version,
      "matcher-v2",
    );
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) count FROM knowledge_methodology_matcher_activation_events",
        )
        .get().count,
      2,
    );

    database.exec(`
      INSERT INTO knowledge_methodology_matcher_snapshots
      VALUES ('snapshot-old','release','matcher-old','base','3333333333333333',
       50,0,0,0,300);
    `);
    assert.throws(
      () =>
        database.exec(`
          INSERT INTO knowledge_methodology_matcher_activation_events
          VALUES ('activation-old','release','snapshot-old',50,300);
        `),
      /older matcher snapshot/,
    );
    assert.equal(
      database
        .prepare(
          "SELECT matcher_version FROM knowledge_methodology_current_matcher_snapshots",
        )
        .get().matcher_version,
      "matcher-v2",
    );
  } finally {
    database.close();
  }
});

test("0042 indexes current matcher snapshots for append-only growth", async () => {
  const migration = await readFile(
    new URL("drizzle/0042_g3_matcher_snapshot_indexes.sql", webRoot),
    "utf8",
  );
  assert.match(
    migration,
    /knowledge_methodology_inventory_match_events_snapshot_idx/,
  );
  assert.match(
    migration,
    /knowledge_methodology_content_match_events_snapshot_idx/,
  );
  assert.match(migration, /release_id.*matcher_version/s);
});
