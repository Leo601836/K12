import assert from "node:assert/strict";
import test from "node:test";
import { readExtractionWarnings } from "../lib/papers/extraction-warnings.ts";

test("stored extraction warnings survive reload without exposing other run fields", () => {
  assert.deepEqual(readExtractionWarnings(JSON.stringify({
    warnings: ["本次使用 PDF 自带文字层，请逐页核对图形与批注。", null, 1, "", {}],
    items: [{ privateField: "not part of the warning view" }],
  })), ["本次使用 PDF 自带文字层，请逐页核对图形与批注。"]);
});

test("stored extraction warnings are bounded and tolerate malformed historical records", () => {
  for (const value of [null, undefined, "not JSON", "null", "[]", '{"warnings":{}}']) {
    assert.deepEqual(readExtractionWarnings(value), []);
  }
  const warnings = readExtractionWarnings(JSON.stringify({ warnings: Array(30).fill("x".repeat(2000)) }));
  assert.equal(warnings.length, 20);
  assert.equal(warnings[0].length, 1000);
});
