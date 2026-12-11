import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const candidatesPath = path.join(root, "data", "foundation", "sources", "qiangji-file-candidates.json");
const reportPath = path.join(root, "reports", "foundation", "qiangji-file-collection.json");
const candidates = JSON.parse(await readFile(candidatesPath, "utf8"));
const concurrency = 4;
const retryFailed = process.argv.includes("--retry");
let previousResultById = new Map();
try {
  const previousReport = JSON.parse(await readFile(reportPath, "utf8"));
  previousResultById = new Map(previousReport.results.map((item) => [item.id, item]));
} catch {
  // First run has no report to reuse.
}
const results = new Array(candidates.length);
let cursor = 0;

await Promise.all(Array.from({ length: concurrency }, async () => {
  while (cursor < candidates.length) {
    const index = cursor++;
    results[index] = await collect(candidates[index]);
    console.log(`[${results[index].status}] ${candidates[index].id}`);
  }
}));

await mkdir(path.dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify({ generated_at: new Date().toISOString(), candidates: candidates.length, results }, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ candidates: candidates.length, downloaded: results.filter((item) => item.status === "downloaded").length, failed: results.filter((item) => item.status === "download_failed").length, reportPath }, null, 2));

async function collect(candidate) {
  const relativePath = relativePathFor(candidate);
  const absolutePath = path.join(root, relativePath);
  try {
    let bytes;
    try {
      bytes = await readFile(absolutePath);
      assertPdf(bytes);
    } catch {
      const previous = previousResultById.get(candidate.id);
      if (!retryFailed && previous?.status === "download_failed") return previous;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90_000);
      let response;
      try {
        response = await fetch(candidate.download_url, {
          redirect: "follow",
          signal: controller.signal,
          headers: {
            "User-Agent": "ZhijingEducationFoundationCorpus/1.0 (+private academic archive)",
            Accept: "application/pdf,application/octet-stream;q=0.9,*/*;q=0.5",
          },
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      bytes = Buffer.from(await response.arrayBuffer());
      assertPdf(bytes);
      await mkdir(path.dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, bytes);
    }
    const fileStat = await stat(absolutePath);
    return {
      id: candidate.id,
      status: "downloaded",
      local_path: relativePath.replaceAll("\\", "/"),
      mime_type: "application/pdf",
      byte_size: fileStat.size,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      download_url: candidate.download_url,
    };
  } catch (error) {
    return {
      id: candidate.id,
      status: "download_failed",
      local_path: null,
      error: String(error?.message ?? error).slice(0, 1000),
      download_url: candidate.download_url,
    };
  }
}

function assertPdf(bytes) {
  if (bytes.length < 5 || bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("响应不是 PDF 实体文件");
  }
}

export function relativePathFor(candidate) {
  return path.join("data", "foundation", "raw", "qiangji", String(candidate.year), candidate.institution_code, `${candidate.id}.pdf`);
}
