import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readPdfTextPages, PdfTextError, PDF_TEXT_REVIEW_WARNING } from "../lib/papers/pdf-text.ts";

async function fixtureBytes(name = "pdf-text-synthetic.pdf") {
  const bytes = await readFile(new URL(`./fixtures/${name}`, import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test("PDF text extraction preserves page text and does not require a model or OCR", async () => {
  const pages = await readPdfTextPages(await fixtureBytes(), 90000);
  assert.equal(pages.length, 1);
  assert.match(pages[0], /Student answer: x = 2/);
  assert.match(pages[0], /Missing x = -2/);
  assert.match(pages[0], /Total score: 7\/10/);
  assert.match(PDF_TEXT_REVIEW_WARNING, /未调用文档 OCR/);
  assert.match(PDF_TEXT_REVIEW_WARNING, /图形.*公式.*手写/);
});

test("PDF text extraction fails closed on malformed or missing page text", async () => {
  await assert.rejects(() => readPdfTextPages(new TextEncoder().encode("not a PDF").buffer, 90000), (error) => error instanceof PdfTextError && error.code === "pdf_text_layer_unavailable");
  await assert.rejects(() => fixtureBytes("pdf-text-blank.pdf").then((bytes) => readPdfTextPages(bytes, 90000)), (error) => error instanceof PdfTextError && error.code === "pdf_text_layer_unavailable");
});

test("PDF text extraction rejects oversized text instead of truncating source evidence", async () => {
  await assert.rejects(() => fixtureBytes().then((bytes) => readPdfTextPages(bytes, 50)), (error) => error instanceof PdfTextError && error.code === "ocr_context_too_large");
});
