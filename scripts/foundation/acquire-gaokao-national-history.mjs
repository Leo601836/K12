import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const userAgent = "ZhijingEducationFoundationCorpus/1.0 (+private academic archive)";

const syllabusImages = [
  ...pages(2015, "humanities", ["161030689", "161030690", "161030691", "161030687"]),
  ...pages(2015, "science", ["161030692", "161030693", "161030694", "161030695"]),
  ...pages(2016, "humanities", ["161030697", "161030698", "161030699", "161030709"]),
  ...pages(2016, "science", ["161030702", "161030703", "161030704", "161030705"]),
];

const analysisPdfs = [
  pdf(2014, "mathematics", "https://www.neea.edu.cn/res/Home/report/16093/0973a778c5b57939460e6eb5f00ecc6a.pdf"),
  pdf(2014, "chinese", "https://www.neea.edu.cn/res/Home/report/16093/c3cc209d79907da4d589cc377c3c0686.pdf"),
  pdf(2014, "humanities_comprehensive", "https://www.neea.edu.cn/res/Home/report/16093/97d3d8a438418d3c2ada2a815e005a4d.pdf"),
  pdf(2014, "science_comprehensive", "https://cse.neea.edu.cn/res/Home/report/16093/e0dd8ce360a4b75e2e5a9f80330d33c6.pdf"),
  pdf(2015, "chinese", "https://gaokao.neea.edu.cn/res/Home/report/16093/bbd1da44eee093329804dfa19702d946.pdf"),
  pdf(2015, "humanities_comprehensive", "https://gaokao.neea.edu.cn/res/Home/report/16093/5b870c09cd92b89a4c6dbf6335a409f9.pdf"),
  pdf(2015, "english", "https://gaokao.neea.edu.cn/res/Home/report/16093/11b833f3a909d76b7647bac6243c8210.pdf"),
  pdf(2015, "mathematics", "https://gaokao.neea.edu.cn/res/Home/report/16093/c3a368d467d5d9286f7af535ada48a7c.pdf"),
  pdf(2015, "science_comprehensive", "https://gaokao.neea.edu.cn/res/Home/report/16093/2f63e2228157d8c59c3c2432a184262e.pdf"),
  pdf(2016, "science_comprehensive", "https://gaokao.neea.edu.cn/res/Home/report/16093/d48e9ad04b8f4e9ae71baf579417e0d0.pdf"),
  pdf(2016, "humanities_comprehensive", "https://gaokao.neea.edu.cn/res/Home/report/16093/2fd1e3649a405068c93a4adc2bf03d4b.pdf"),
  pdf(2016, "chinese", "https://gaokao.neea.edu.cn/res/Home/report/16093/d075afc713f5fb003e4a929424500529.pdf"),
  pdf(2016, "english", "https://gaokao.neea.edu.cn/res/Home/report/16093/d49f5e99da6d09563da010368a0c5877.pdf"),
  pdf(2016, "mathematics", "https://gaokao.neea.edu.cn/res/Home/report/16093/f5c47de7c516b44bc84e044d8ee3fedf.pdf"),
];

const jobs = [...syllabusImages, ...analysisPdfs];
let cursor = 0;
const results = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    results.push(await acquire(job));
  }
}));

console.log(JSON.stringify({
  downloaded: results.length,
  bytes: results.reduce((sum, result) => sum + result.bytes, 0),
  syllabus_page_images: syllabusImages.length,
  official_analysis_pdfs: analysisPdfs.length,
}, null, 2));

function pages(year, stream, ids) {
  return ids.map((id, index) => ({
    url: `https://gaokao.neea.edu.cn/res/Home/1610/${id}.jpg`,
    relativePath: path.posix.join(
      "data", "foundation", "raw", "gaokao", "national", String(year),
      "annual_syllabus", stream, `page-${String(index + 1).padStart(3, "0")}.jpg`,
    ),
    mimeType: "image/jpeg",
  }));
}

function pdf(year, subject, url) {
  return {
    url,
    relativePath: path.posix.join(
      "data", "foundation", "raw", "gaokao", "national", String(year),
      "official_analysis", `${subject}.pdf`,
    ),
    mimeType: "application/pdf",
  };
}

async function acquire(job) {
  const absolutePath = path.resolve(workspaceRoot, job.relativePath);
  let bytes;
  try {
    bytes = await readFile(absolutePath);
  } catch {
    bytes = await fetchBytes(job.url);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, bytes);
  }
  validate(bytes, job);
  return { path: job.relativePath, bytes: bytes.length };
}

async function fetchBytes(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let response;
  try {
    response = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": userAgent, Accept: "application/pdf,image/jpeg,*/*;q=0.1" },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) throw new Error(`Zero-byte response for ${url}`);
  if (bytes.length > 30 * 1024 * 1024) throw new Error(`Response exceeds 30 MiB for ${url}`);
  return bytes;
}

function validate(bytes, job) {
  if (job.mimeType === "application/pdf") {
    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error(`PDF signature mismatch: ${job.relativePath}`);
    }
    if (!bytes.subarray(Math.max(0, bytes.length - 8192)).toString("latin1").includes("%%EOF")) {
      throw new Error(`PDF EOF marker missing: ${job.relativePath}`);
    }
    return;
  }
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9)) {
    throw new Error(`JPEG signature mismatch: ${job.relativePath}`);
  }
}
