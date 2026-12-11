import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  canonicalJson,
  computeEvidenceIntegrity,
  findForbiddenLinkOnlyFields,
  normalizeEvidenceText,
  sha256Hex,
  utf8ByteLength,
  validateEvidenceDocument,
  validateEvidencePacket,
} from "../../../scripts/methodology-evidence-integrity.mjs";

const scriptPath = fileURLToPath(
  new URL("../../../scripts/methodology-evidence-integrity.mjs", import.meta.url),
);

const DETACHED_SOURCE_TEXT =
  "\uFEFFP2 数列的概念与表示方法\r\nP8 累加法\rP13 错位相减\n";

function evidencePacket(overrides = {}) {
  const base = {
    id: "evidence-bv1ce411e7mx-public-chapters-20260727",
    summary: "公开分P支持课程顺序和方法标签，不支持方法内部算法。\r\n",
    observedAt: "2026-07-27T00:01:23+08:00",
    sourceUrl: "https://www.bilibili.com/video/BV1cE411E7mx",
    sourceLocator: {
      apiUrl: "https://api.bilibili.com/x/web-interface/view?bvid=BV1cE411E7mx",
      bvid: "BV1cE411E7mx",
      pages: [2, 8, 13],
    },
    rightsClass: "link_only",
    privacyClass: "public_creator_metadata_only",
    authorizationBasis: "platform_public_page",
  };
  const packet = { ...base, ...overrides };
  return {
    ...packet,
    ...computeEvidenceIntegrity(packet, { sourceText: DETACHED_SOURCE_TEXT }),
  };
}

test("normalizes BOM, Unicode, newlines, and exactly one trailing LF", () => {
  const normalized = normalizeEvidenceText("\uFEFFA\u030A\r\nB\rC\n\n");
  assert.equal(normalized, "Å\nB\nC\n");
  assert.equal(normalizeEvidenceText("value\n"), "value");
  assert.equal(normalizeEvidenceText("value\n\n"), "value\n");
  assert.throws(
    () => normalizeEvidenceText("bad\ud800"),
    /unpaired UTF-16 surrogate/,
  );
});

test("uses stable canonical JSON and full UTF-8 SHA-256", () => {
  const left = { z: [3, { b: 2, a: "Å" }], a: true };
  const right = { a: true, z: [3, { a: "Å", b: 2 }] };
  assert.equal(canonicalJson(left), canonicalJson(right));
  assert.equal(canonicalJson(left), '{"a":true,"z":[3,{"a":"Å","b":2}]}');
  assert.match(sha256Hex(canonicalJson(left)), /^[a-f0-9]{64}$/);
  assert.equal(utf8ByteLength("Å"), 2);
  assert.throws(() => canonicalJson({ value: Number.NaN }), /non-finite/);
});

test("validates normalized source, summary, and observation integrity", () => {
  const packet = evidencePacket();
  const normalizedSource = normalizeEvidenceText(DETACHED_SOURCE_TEXT);
  assert.equal(packet.sourceTextLength, Buffer.byteLength(normalizedSource, "utf8"));
  assert.equal(packet.sourceTextSha256, sha256Hex(normalizedSource));
  assert.match(packet.summarySha256, /^[a-f0-9]{64}$/);
  assert.match(packet.observationSha256, /^[a-f0-9]{64}$/);

  const validation = validateEvidencePacket(packet);
  assert.equal(validation.ok, true, validation.errors.join("\n"));
  const deepValidation = validateEvidencePacket(packet, {
    detachedSourceText: DETACHED_SOURCE_TEXT,
  });
  assert.equal(deepValidation.ok, true, deepValidation.errors.join("\n"));

  const reorderedLocator = evidencePacket({
    sourceLocator: {
      pages: [2, 8, 13],
      bvid: "BV1cE411E7mx",
      apiUrl: "https://api.bilibili.com/x/web-interface/view?bvid=BV1cE411E7mx",
    },
  });
  assert.equal(reorderedLocator.observationSha256, packet.observationSha256);
});

test("rejects missing fields and any mismatched full digest", () => {
  const packet = evidencePacket();
  const missing = { ...packet };
  delete missing.authorizationBasis;
  const missingResult = validateEvidencePacket(missing);
  assert.equal(missingResult.ok, false);
  assert.ok(missingResult.errors.some((error) => error.includes("authorizationBasis is required")));

  const tamperedResult = validateEvidencePacket(packet, {
    detachedSourceText: `${DETACHED_SOURCE_TEXT}P14 裂项相消`,
  });
  assert.equal(tamperedResult.ok, false);
  assert.ok(tamperedResult.errors.some((error) => error.includes("sourceTextSha256 mismatch")));

  const alteredSummary = {
    ...packet,
    summary: `${packet.summary}未经记录的新结论`,
  };
  const alteredSummaryResult = validateEvidencePacket(alteredSummary);
  assert.equal(alteredSummaryResult.ok, false);
  assert.ok(
    alteredSummaryResult.errors.some((error) => error.includes("summarySha256 mismatch")),
  );
  assert.ok(
    alteredSummaryResult.errors.some((error) => error.includes("observationSha256 mismatch")),
  );

  const alteredObservation = {
    ...packet,
    observationSha256: "0".repeat(64),
  };
  const alteredObservationResult = validateEvidencePacket(alteredObservation);
  assert.equal(alteredObservationResult.ok, false);
  assert.ok(
    alteredObservationResult.errors.some(
      (error) => error.includes("observationSha256 mismatch"),
    ),
  );

  const truncated = { ...packet, summarySha256: packet.summarySha256.slice(0, 16) };
  const truncatedResult = validateEvidencePacket(truncated);
  assert.equal(truncatedResult.ok, false);
  assert.ok(truncatedResult.errors.some((error) => error.includes("full lowercase SHA-256")));
});

test("link_only recursively rejects raw content, transcripts, comments, and contacts", () => {
  const prohibited = {
    raw_html: "<html></html>",
    nested: {
      fullText: "article",
      transcript: "spoken words",
      comments: ["comment"],
      contact_info: { email: "person@example.test" },
    },
  };
  const hits = findForbiddenLinkOnlyFields(prohibited);
  assert.deepEqual(hits, [
    "$.raw_html",
    "$.nested.fullText",
    "$.nested.transcript",
    "$.nested.comments",
    "$.nested.contact_info",
    "$.nested.contact_info.email",
  ]);

  const validation = validateEvidencePacket(evidencePacket({ payload: prohibited }));
  assert.equal(validation.ok, false);
  assert.equal(
    validation.errors.filter((error) => error.includes("prohibited field")).length,
    hits.length,
  );

  const authorized = evidencePacket({
    rightsClass: "authorized_analysis",
    transcript: "authorized excerpt",
  });
  assert.equal(validateEvidencePacket(authorized).ok, true);
});

test("link_only rejects stored sourceText while a sanitized packet remains valid", () => {
  const sanitized = evidencePacket();
  assert.equal(Object.hasOwn(sanitized, "sourceText"), false);
  assert.equal(validateEvidencePacket(sanitized).ok, true);

  const persistedSource = {
    ...sanitized,
    sourceText: DETACHED_SOURCE_TEXT,
  };
  const rejected = validateEvidencePacket(persistedSource);
  assert.equal(rejected.ok, false);
  assert.ok(
    rejected.errors.some(
      (error) => error.includes("prohibited field $.sourceText"),
    ),
  );
});

test("validates packet arrays and wrappers", () => {
  const one = evidencePacket();
  const two = evidencePacket({
    id: "evidence-2",
    sourceUrl: "https://example.test/public-chapter",
  });
  assert.equal(validateEvidenceDocument([one, two]).ok, true);
  assert.equal(validateEvidenceDocument({ evidencePackets: [one, two] }).packetCount, 2);
  assert.equal(validateEvidenceDocument({ packets: [] }).ok, false);
});

test("CLI validates strict UTF-8 JSON and returns nonzero for invalid packets", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "methodology-integrity-"));
  try {
    const validPath = path.join(temporary, "valid.json");
    const invalidPath = path.join(temporary, "invalid.json");
    const invalidUtf8Path = path.join(temporary, "invalid-utf8.json");
    const detachedSourcePath = path.join(temporary, "source.txt");
    const changedSourcePath = path.join(temporary, "changed-source.txt");
    const valid = evidencePacket();
    await writeFile(validPath, `\uFEFF${JSON.stringify(valid, null, 2)}\r\n`, "utf8");
    await writeFile(
      invalidPath,
      JSON.stringify({ ...valid, observationSha256: "0".repeat(64) }),
      "utf8",
    );
    await writeFile(invalidUtf8Path, Buffer.from([0xff, 0xfe, 0xfd]));
    await writeFile(detachedSourcePath, DETACHED_SOURCE_TEXT, "utf8");
    await writeFile(changedSourcePath, `${DETACHED_SOURCE_TEXT}changed`, "utf8");

    const accepted = spawnSync(
      process.execPath,
      [scriptPath, "--input", validPath],
      { encoding: "utf8" },
    );
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.equal(JSON.parse(accepted.stdout).ok, true);

    const deeplyAccepted = spawnSync(
      process.execPath,
      [scriptPath, "--input", validPath, "--detached-source", detachedSourcePath],
      { encoding: "utf8" },
    );
    assert.equal(deeplyAccepted.status, 0, deeplyAccepted.stderr);
    assert.equal(JSON.parse(deeplyAccepted.stdout).ok, true);

    const changedSource = spawnSync(
      process.execPath,
      [scriptPath, "--input", validPath, "--detached-source", changedSourcePath],
      { encoding: "utf8" },
    );
    assert.equal(changedSource.status, 1, changedSource.stderr);
    assert.equal(JSON.parse(changedSource.stdout).ok, false);

    const rejected = spawnSync(process.execPath, [scriptPath, invalidPath], {
      encoding: "utf8",
    });
    assert.equal(rejected.status, 1, rejected.stderr);
    assert.equal(JSON.parse(rejected.stdout).ok, false);

    const badEncoding = spawnSync(
      process.execPath,
      [scriptPath, invalidUtf8Path],
      { encoding: "utf8" },
    );
    assert.equal(badEncoding.status, 2);
    assert.match(badEncoding.stderr, /valid UTF-8/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
