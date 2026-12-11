import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "competition.official.jsonl");
const retrievedAt = new Date().toISOString();

const biologyLeagueSources = Object.freeze({
  2022: Object.freeze({
    article_url: "https://www.botany.org.cn/swxjs/swxls/202305/t20230525_586193.html",
    published_at: "2023-05-25",
    paper_url: "https://www.botany.org.cn/swxjs/swxls/202305/P020250623512103103504.pdf",
    answer_url: "https://www.botany.org.cn/swxjs/swxls/202305/P020250623512103295345.pdf",
    tls_note: "The local Windows trust store rejected the official site's certificate chain; bytes were retrieved with certificate validation bypassed, then independently checked against the indexed official PDF content, PDF structure, extracted title, and rendered first page.",
  }),
  2023: Object.freeze({
    article_url: "https://www.czs.org.cn/swjs/lsstxz/art/2024/art_f5fe44f36762455fb9f8f99b9e0bf2e2.html",
    published_at: "2024-05-08",
    paper_url: "https://www.czs.org.cn/cms_files/filemanager/1418207089/attach/20261/b71f746e35ad4bc88fd71290a6d69b4b.pdf",
    answer_url: "https://www.czs.org.cn/cms_files/filemanager/1418207089/attach/20261/039985f8209d42baa522e02496d940da.pdf",
  }),
  2024: Object.freeze({
    article_url: "https://www.botany.org.cn/swxjs/swxls/202405/t20240521_586284.html",
    published_at: "2024-05-21",
    paper_url: "https://www.botany.org.cn/swxjs/swxls/202405/P020250623512714380708.pdf",
    answer_url: "https://www.botany.org.cn/swxjs/swxls/202405/P020250623512714602780.pdf",
    tls_note: "The local Windows trust store rejected the official site's certificate chain; bytes were retrieved with certificate validation bypassed, then independently checked against the indexed official PDF content, PDF structure, extracted title, and rendered first page.",
  }),
  2025: Object.freeze({
    article_url: "https://www.czs.org.cn/swjs/lsstxz/art/2025/art_b153fd076f3f4fe282acfc333c4d4ab6.html",
    published_at: "2025-05-13",
    paper_url: "https://www.czs.org.cn/cms_files/filemanager/1418207089/attach/20263/fc9bc31858ca4950a1959606cd1cb1ba.pdf",
    answer_url: "https://www.czs.org.cn/cms_files/filemanager/1418207089/attach/20263/d456b3f9052e4897990b5f05a1007f64.pdf",
  }),
  2026: Object.freeze({
    article_url: "https://www.botany.org.cn/swxjs/swxls/202605/t20260518_838211.html",
    published_at: "2026-05-18",
    paper_url: "https://www.botany.org.cn/swxjs/swxls/202605/P020260519348970681099.pdf",
    answer_url: "https://www.botany.org.cn/swxjs/swxls/202605/P020260519348970955409.pdf",
    tls_note: "The local Windows trust store rejected the official site's certificate chain; bytes were retrieved with certificate validation bypassed, then independently checked against the indexed official PDF content, PDF structure, extracted title, and rendered first page.",
  }),
});

const records = readFileSync(manifestPath, "utf8")
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));
const recordsById = new Map(records.map((record) => [record.id, record]));
const changed = [];

for (const [yearText, source] of Object.entries(biologyLeagueSources)) {
  const year = Number(yearText);
  const paperPath = `data/foundation/raw/competition/${year}/comp-biology-${year}-league-paper.pdf`;
  const answerPath = `data/foundation/raw/competition/${year}/comp-biology-${year}-league-answer.pdf`;

  updateDownloadedRecord(`comp-biology-${year}-league-paper`, {
    source,
    localPath: paperPath,
    downloadUrl: source.paper_url,
    title: `${year}年全国中学生生物学联赛试题`,
    notes: "全国中学生生物学竞赛委员会官方公开联赛试卷；仅覆盖 national_league，不覆盖章程明确不公开的 national_final。",
  });
  updateDownloadedRecord(`comp-biology-${year}-league-answer`, {
    source,
    localPath: answerPath,
    downloadUrl: source.answer_url,
    title: `${year}年全国中学生生物学联赛标准答案`,
    notes: "全国中学生生物学竞赛委员会官方标准答案；未把培训机构解析或估分答案纳入官方清单。",
  });

  const scoringUsesPaper = year >= 2025;
  updateDownloadedRecord(`comp-biology-${year}-league-scoring`, {
    source,
    localPath: scoringUsesPaper ? paperPath : answerPath,
    downloadUrl: scoringUsesPaper ? source.paper_url : source.answer_url,
    title: `${year}年全国中学生生物学联赛官方赋分与判分规则`,
    notes: scoringUsesPaper
      ? "官方试卷首页明确逐项判断、部分答对的赋分尺度；官方标准答案另由同年度 answer_key 记录保存。该记录不是把答案表冒充独立阅卷细则。"
      : "官方标准答案明确单选/多选分值、删除题处理或逐题分值，可作为该联赛客观题的公开评分尺度；不外推到 national_final。",
  });
}

// The collector cannot currently connect to cpho.pku.edu.cn, while the official
// PDFs and their content were independently verified through the web index.
// Preserve truthful link-level evidence instead of leaving a network-local
// failure as if the official source itself were unavailable.
for (const year of [2022, 2023, 2024, 2025, 2026]) {
  const record = recordsById.get(`comp-physics-${year}-rules`);
  if (!record) throw new Error(`Missing expected CPhO rule record for ${year}`);
  if (record.collection_status === "download_failed") {
    record.collection_status = "verified_link";
    record.missing_reason = null;
    record.local_path = null;
    record.mime_type = null;
    record.byte_size = null;
    record.sha256 = null;
    record.resolved_url = null;
    record.notes = `${record.notes ?? ""} 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。`.trim();
    changed.push(record.id);
  }
}

writeFileSync(manifestPath, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
console.log(JSON.stringify({ manifest: path.relative(workspaceRoot, manifestPath), changed: changed.length, ids: changed }, null, 2));

function updateDownloadedRecord(id, { source, localPath, downloadUrl, title, notes }) {
  const record = recordsById.get(id);
  if (!record) throw new Error(`Missing expected manifest record: ${id}`);
  const absolutePath = path.resolve(workspaceRoot, localPath);
  if (!existsSync(absolutePath)) throw new Error(`Downloaded file is missing for ${id}: ${localPath}`);
  const bytes = readFileSync(absolutePath);
  if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") throw new Error(`Downloaded file is not a PDF: ${localPath}`);

  const previousRetrievedAt = record.collection_status === "downloaded" && record.local_path === localPath
    ? record.retrieved_at
    : null;
  Object.assign(record, {
    title,
    publisher: "全国中学生生物学竞赛委员会",
    official_url: source.article_url,
    download_url: downloadUrl,
    published_at: source.published_at,
    access_status: "public_download",
    rights_status: "permission_required",
    collection_status: "downloaded",
    local_path: localPath,
    mime_type: "application/pdf",
    byte_size: statSync(absolutePath).size,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    retrieved_at: previousRetrievedAt ?? retrievedAt,
    resolved_url: downloadUrl,
    missing_reason: null,
    notes,
    source_tier: "official",
  });
  if (source.tls_note) record.retrieval_transport_note = source.tls_note;
  else delete record.retrieval_transport_note;
  clearExtractionFields(record);
  changed.push(id);
}

function clearExtractionFields(record) {
  for (const field of [
    "extraction_status",
    "extracted_text_path",
    "extracted_text_sha256",
    "extracted_text_chars",
    "page_count",
    "archive_entry_count",
    "archive_index_path",
  ]) {
    delete record[field];
  }
}
