import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildMergedExpansion,
  INTERNAL_PREVIEW_POLICY_VERSION as EXPANSION_POLICY_VERSION,
  normalizeSourceUrl,
  validateMergedExpansion,
} from "../../../scripts/build-grading-auxiliary-expansion.mjs";
import { INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION } from "../lib/internal-preview-approval.ts";

const repositoryRoot = new URL("../../../", import.meta.url);

function candidate(overrides = {}) {
  return {
    id: "candidate-a",
    regionCodes: ["CN-33"],
    regionNames: ["浙江"],
    regionCoverageBasis: "direct_region_source",
    year: 2026,
    subject: "math",
    sourceTier: "official_primary",
    sourceUrl: "https://example.edu.cn/grading/a?utm_source=test",
    title: "数学评卷工作公开信息",
    publisher: "示例考试院",
    publishedAt: "2026-06-18",
    artifactType: "marking_process",
    evidenceSummary: "公开页面说明评卷流程。",
    usableScope: "只作为内部研究候选。",
    supportedClaims: ["存在公开评卷流程说明"],
    unsupportedClaims: ["逐题评分细则公开"],
    rightsStatus: "official_public_link_only",
    rightsReviewBoundary: "只保存链接和短释义。",
    verificationStatus: "content_verified",
    verificationMethod: "public_page_reader",
    observedAt: "2026-08-28T20:00:00+08:00",
    reviewStatus: "pending_review",
    productEligible: false,
    formalScoringAuthority: false,
    mayAffectFormalScoring: false,
    ...overrides,
  };
}

function inputs(officialRecords, platformRecords = []) {
  return {
    base: {
      records: [
        candidate({
          id: "base-row",
          sourceUrl: "https://existing.example.cn/one",
        }),
      ],
    },
    nationwide: { records: [] },
    officialProcess: { sources: [] },
    official: { records: officialRecords, rejectedLeads: [] },
    platform: { records: platformRecords, rejectedLeads: [] },
  };
}

test("merged expansion internally approves every contract-valid unique candidate only", () => {
  const result = buildMergedExpansion(
    inputs(
      [candidate()],
      [
        candidate({
          id: "candidate-b",
          sourceTier: "community",
          sourceUrl: "https://video.example.cn/BV1abc?share_source=copy_web",
        }),
      ],
    ),
  );
  const validation = validateMergedExpansion(result);

  assert.equal(validation.passed, true, validation.errors.join("\n"));
  assert.equal(result.scope.acquisitionLimit, null);
  assert.equal(
    EXPANSION_POLICY_VERSION,
    INTERNAL_PREVIEW_APPROVAL_POLICY_VERSION,
  );
  assert.equal(result.records.length, 2);
  assert.ok(result.records.every((row) => row.internalPreviewApproved === true));
  assert.ok(result.records.every((row) => row.reviewStatus === "pending_review"));
  assert.ok(result.records.every((row) => row.productEligible === false));
  assert.ok(result.records.every((row) => row.formalScoringAuthority === false));
});

test("normalized cross-ledger duplicates remain visible and never receive approval", () => {
  const result = buildMergedExpansion(
    inputs([
      candidate({
        id: "duplicate-base",
        sourceUrl: "https://existing.example.cn/one/?utm_campaign=x#part",
      }),
      candidate({
        id: "bad-rights",
        sourceUrl: "https://example.edu.cn/bad",
        reviewStatus: "rejected",
      }),
    ]),
  );

  assert.equal(result.records.length, 0);
  assert.equal(result.duplicateReferences.length, 1);
  assert.equal(result.duplicateReferences[0].internalPreviewApproved, false);
  assert.equal(result.rejectedLeads.length, 1);
  assert.equal(result.rejectedLeads[0].internalPreviewApproved, false);
});

test("blocked rights, quarantine flags and existing-id collisions never auto-approve", () => {
  const result = buildMergedExpansion(
    inputs([
      candidate({
        id: "rights-denied",
        sourceUrl: "https://example.edu.cn/rights-denied",
        rightsStatus: "rights_denied",
      }),
      candidate({
        id: "quarantined",
        sourceUrl: "https://example.edu.cn/quarantined",
        quarantined: true,
      }),
      candidate({
        id: "base-row",
        sourceUrl: "https://example.edu.cn/id-collision",
      }),
    ]),
  );

  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedLeads.length, 3);
  assert.ok(result.rejectedLeads.every((row) => row.internalPreviewApproved === false));
  assert.match(
    result.rejectedLeads.map((row) => row.rejectionReason).join(" "),
    /rights status forbids|quarantined|id conflicts/u,
  );
});

test("unmappable database enums, duplicate regions and formal/public flags fail before approval", () => {
  const result = buildMergedExpansion(
    inputs([
      candidate({
        id: "unknown-artifact",
        sourceUrl: "https://example.edu.cn/unknown-artifact",
        artifactType: "future_unknown_artifact",
      }),
      candidate({
        id: "unknown-verification",
        sourceUrl: "https://example.edu.cn/unknown-verification",
        verificationStatus: "future_unknown_verification",
      }),
      candidate({
        id: "duplicate-regions",
        sourceUrl: "https://example.edu.cn/duplicate-regions",
        regionCodes: ["CN-33", "CN-33"],
      }),
      candidate({
        id: "public-request",
        sourceUrl: "https://example.edu.cn/public-request",
        publicCatalogEligible: true,
        publicLaunchApproved: true,
      }),
      candidate({
        id: "formal-request",
        sourceUrl: "https://example.edu.cn/formal-request",
        formalCourse: true,
        formalMastery: true,
        formalScoring: true,
      }),
      candidate({
        id: "missing-observation-time",
        sourceUrl: "https://example.edu.cn/missing-observation-time",
        observedAt: "",
      }),
    ]),
  );

  assert.equal(result.records.length, 0);
  assert.equal(result.rejectedLeads.length, 6);
  assert.ok(result.rejectedLeads.every((row) => row.internalPreviewApproved === false));
  assert.ok(
    result.rejectedLeads.every(
      (row) =>
        row.formalCourse === false &&
        row.formalMastery === false &&
        row.formalScoring === false &&
        row.publicCatalogEligible === false &&
        row.publicLaunchApproved === false,
    ),
  );
});

test("future batches can pass every prior delta as history for uncapped cross-batch deduplication", () => {
  const prior = candidate({
    id: "prior-delta",
    sourceUrl: "https://history.example.cn/item?id=1",
  });
  const input = inputs([
    candidate({
      id: "new-alias",
      sourceUrl: "https://history.example.cn/item?id=1&utm_source=again",
    }),
  ]);
  input.history = [{ records: [prior] }];

  const result = buildMergedExpansion(input);
  assert.equal(result.records.length, 0);
  assert.equal(result.duplicateReferences.length, 1);
  assert.equal(result.duplicateReferences[0].duplicateOf, "prior-delta");
});

test("URL normalization removes fragments and tracking parameters without collapsing content parameters", () => {
  assert.equal(
    normalizeSourceUrl(
      "HTTPS://Example.COM/path/?id=7&utm_source=x&share_source=copy#section",
    ),
    "https://example.com/path?id=7",
  );
});

test("merged validation recomputes canonical URLs instead of trusting a forged normalized field", () => {
  const result = buildMergedExpansion(
    inputs(
      [candidate()],
      [
        candidate({
          id: "candidate-b",
          sourceUrl: "https://example.edu.cn/grading/b",
        }),
      ],
    ),
  );
  result.records[0].sourceUrl = "https://same.example.cn/page?id=1&utm_source=a";
  result.records[0].normalizedSourceUrl = "https://same.example.cn/page?id=1";
  result.records[1].sourceUrl = "https://same.example.cn/page?id=1&utm_source=b";
  result.records[1].normalizedSourceUrl = "https://forged.example.cn/not-the-source";

  const validation = validateMergedExpansion(result);
  assert.equal(validation.passed, false);
  assert.match(validation.errors.join(" "), /does not match|not unique/u);
});

test("checked-in merged delta is a deterministic rebuild of the two source ledgers", async () => {
  const readJson = async (path) =>
    JSON.parse(await readFile(new URL(path, repositoryRoot), "utf8"));
  const [base, official, platform, nationwide, officialProcess, checkedIn] =
    await Promise.all([
      readJson("data/foundation/sources/gaokao-grading-auxiliary-research.pending.json"),
      readJson("data/foundation/sources/gaokao-grading-official-expansion-2026-08-28.pending.json"),
      readJson("data/foundation/sources/gaokao-grading-platform-expansion-2026-08-28.pending.json"),
      readJson("data/foundation/sources/gaokao-2026-grading-research-inventory.json"),
      readJson("data/foundation/sources/gaokao-2026-public-grading-process.official.json"),
      readJson("data/foundation/sources/gaokao-grading-auxiliary-expansion-2026-08-28.pending.json"),
    ]);

  assert.deepEqual(
    buildMergedExpansion({
      base,
      official,
      platform,
      nationwide,
      officialProcess,
      history: [],
    }),
    checkedIn,
  );
});
