import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
// The formal site owns the current all-subject knowledge graph, catalog schema,
// and migrations 0016+. The test copy intentionally retains the older isolated
// graph/migration fixture, so only the genuinely shared runtime surface belongs
// in this byte-for-byte synchronization contract.
const sharedFiles = [
  "lib/product-learning.ts",
  "lib/platform.ts",
  "build/sites-vite-plugin.ts",
  "app/api/learning-paths/progress/route.ts",
  "app/api/papers/route.ts",
  "app/api/practice/attempts/route.ts",
  "app/api/platform/actions/route.ts",
  "app/api/platform/catalog/route.ts",
  "app/api/platform/feedback/route.ts",
  "app/api/platform/needs/route.ts",
  "app/api/platform/orders/route.ts",
  "app/api/platform/outcomes/route.ts",
  "app/api/platform/resources/[id]/route.ts",
  "public/platform/platform.css",
  "worker/index.ts",
  "drizzle/0009_optimal_madrox.sql",
  "drizzle/0010_new_tigra.sql",
  "drizzle/0011_purple_red_ghost.sql",
  "drizzle/0011_g1_gaokao_preview.sql",
  "drizzle/0012_eminent_the_hood.sql",
  "drizzle/0013_fuzzy_enchantress.sql",
  "drizzle/0014_clumsy_fabian_cortez.sql",
  "drizzle/0015_giant_ezekiel_stane.sql",
  "drizzle/meta/0009_snapshot.json",
  "drizzle/meta/0010_snapshot.json",
  "drizzle/meta/0011_snapshot.json",
  "drizzle/meta/0012_snapshot.json",
  "drizzle/meta/0013_snapshot.json",
  "drizzle/meta/0014_snapshot.json",
  "drizzle/meta/0015_snapshot.json",
];

for (const relativePath of sharedFiles) {
  const [formal, testCopy] = await Promise.all([
    readFile(new URL(`apps/web/${relativePath}`, root), "utf8"),
    readFile(new URL(`test/${relativePath}`, root), "utf8"),
  ]);
  assert.equal(
    testCopy,
    formal,
    `${relativePath} 在测试版与正式版之间不一致`,
  );
}

const [formalProduct, testProduct] = await Promise.all([
  readFile(new URL("apps/web/public/product/index.html", root), "utf8"),
  readFile(new URL("test/public/product/index.html", root), "utf8"),
]);
for (const marker of [
  "product-learning-core.js",
  "data-knowledge-graph",
  "function stageGateHtml",
  "/api/learning-paths/progress",
  "data-stage-state",
  "platformServiceOrderId",
  "href=\"/platform/\"",
]) {
  assert.ok(formalProduct.includes(marker), `正式版缺少 ${marker}`);
  assert.ok(testProduct.includes(marker), `测试版缺少 ${marker}`);
}

const [formalPlatformHtml, testPlatformHtml, formalPlatformJs, testPlatformJs] =
  await Promise.all([
    readFile(new URL("apps/web/public/platform/index.html", root), "utf8"),
    readFile(new URL("test/public/platform/index.html", root), "utf8"),
    readFile(new URL("apps/web/public/platform/platform.js", root), "utf8"),
    readFile(new URL("test/public/platform/platform.js", root), "utf8"),
  ]);
assert.equal(
  formalPlatformHtml.replace(
    "<span>智胜高中 AI · 教育服务平台</span>",
    "<span>智胜高中 AI · 教育服务平台测试入口</span>",
  ),
  testPlatformHtml,
  "平台 HTML 除正式/测试入口标识外必须一致",
);
assert.equal(
  formalPlatformJs.replace(
    "zhijing.platform.context.v2",
    "zhijing.platform.test.context.v2",
  ),
  testPlatformJs,
  "平台脚本除正式/测试本地存储键外必须一致",
);

console.log("共享平台运行能力与 0009–0015 迁移已在测试版和正式版保持同步。");
