import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const webRoot = new URL("../", import.meta.url);

test("complete G3 math preview covers every graph point and all 2026 paper slots without fabricating rubrics", async () => {
  const [source, page] = await Promise.all([
    readFile(new URL("../../data/methodology/analysis-runs/g3-math-complete-preview-20260809.json", webRoot), "utf8"),
    readFile(new URL("app/internal/g3-math-complete-preview/page.tsx", webRoot), "utf8"),
  ]);
  const preview = JSON.parse(source);
  assert.equal(preview.scope.year, 2026);
  assert.equal(preview.scope.paper, "全国一卷");
  assert.equal(preview.coverage.parentDomains, 12);
  assert.equal(preview.coverage.knowledgePoints, 66);
  assert.equal(preview.questions.length, 19);
  assert.equal(preview.questions.reduce((sum, item) => sum + item.score, 0), 150);
  assert.equal(preview.coverage.officialQuestionTexts, 0);
  assert.equal(preview.coverage.officialAnswerKeys, 0);
  assert.equal(preview.coverage.officialQuestionRubrics, 0);
  assert.equal(preview.scoringStyle.officialRubricAvailable, false);
  assert.equal(preview.status.studentFacingEligible, false);
  assert.equal(preview.status.publicationEligible, false);
  assert.match(page, /METHODOLOGY_INTERNAL_REVIEW_ENABLED/);
  assert.match(page, /未正式发布/);
  assert.match(page, /官方逐题评分细则当前覆盖均为 0/);
});
