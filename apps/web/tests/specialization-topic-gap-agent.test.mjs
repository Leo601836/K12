import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  classifySpecializationTopic,
  normalizeSpecializationTopic,
  SPECIALIZATION_TOPIC_GAP_AGENT_VERSION,
} from "../lib/specialization-topic-agent.ts";

const projectRoot = new URL("../", import.meta.url);
const nodes = [
  { id: "g3-math-derivatives", title: "导数" },
  { id: "g3-math-derivative-parameter", title: "含参分类讨论" },
  { id: "g3-math-function-parameter", title: "函数含参分类讨论" },
];

test("topic gap agent resolves only unique candidates and preserves ambiguity", () => {
  assert.equal(
    SPECIALIZATION_TOPIC_GAP_AGENT_VERSION,
    "g3-math-specialization-topic-gap-agent-v1",
  );
  assert.equal(normalizeSpecializationTopic(" 导数、 "), "导数");
  const exact = classifySpecializationTopic({ requestedTitle: "导数", nodes });
  assert.equal(exact.classificationStatus, "exact_title");
  assert.equal(exact.canonicalNodeId, "g3-math-derivatives");
  assert.equal(exact.humanReviewRequired, true);

  const ambiguous = classifySpecializationTopic({
    requestedTitle: "含参分类讨论",
    nodes: nodes.slice(1),
  });
  assert.equal(ambiguous.classificationStatus, "exact_title");
  assert.equal(ambiguous.canonicalNodeId, "g3-math-derivative-parameter");

  const unresolved = classifySpecializationTopic({
    requestedTitle: "分类讨论",
    nodes: nodes.slice(1),
  });
  assert.equal(unresolved.classificationStatus, "pending_classification");
  assert.equal(unresolved.canonicalNodeId, null);
  assert.deepEqual(unresolved.candidateNodeIds, [
    "g3-math-derivative-parameter",
    "g3-math-function-parameter",
  ]);

  const missing = classifySpecializationTopic({
    requestedTitle: "学生自创主题",
    nodes,
  });
  assert.equal(missing.classificationStatus, "pending_classification");
  assert.deepEqual(missing.candidateNodeIds, []);
});

test("specialization route persists agent output and exposes the gap queue", async () => {
  const [route, schema, migration, product] = await Promise.all([
    readFile(new URL("app/api/specialization/route.ts", projectRoot), "utf8"),
    readFile(new URL("db/schema.ts", projectRoot), "utf8"),
    readFile(
      new URL("drizzle/0055_specialization_topic_gap_agent.sql", projectRoot),
      "utf8",
    ),
    readFile(new URL("public/product/index.html", projectRoot), "utf8"),
  ]);
  assert.match(route, /classifySpecializationTopic/);
  assert.match(route, /SPECIALIZATION_TOPIC_GAP_AGENT_VERSION/);
  assert.match(route, /card && classification\.canonicalNodeId/);
  assert.match(route, /db\.insert\(specializationTopicAgentRuns\)/);
  assert.match(route, /db\.insert\(specializationContentGaps\)/);
  assert.match(route, /requiredNextAction/);
  assert.match(route, /contentGapCount/);
  assert.match(schema, /export const specializationTopicAgentRuns/);
  assert.match(schema, /export const specializationContentGaps/);
  assert.match(migration, /specialization topic agent runs are append-only/);
  assert.match(migration, /topic_pending_classification/);
  assert.match(product, /function specializationGapHtml/);
  assert.match(product, /已登记补充任务/);
  assert.match(product, /不会自动生成伪题、伪方法或正式掌握结论/);
});
