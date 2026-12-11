import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "gaokao.secondary-verified.jsonl");
const receiptPath = path.join(workspaceRoot, "data", "foundation", "acquisitions", "gaokao-secondary-entities.jsonl");
const completenessReviewPath = path.join(workspaceRoot, "data", "foundation", "acquisitions", "gaokao-secondary-completeness-reviews.jsonl");
const rawRoot = path.join(workspaceRoot, "data", "foundation", "raw", "gaokao");
const extractedRoot = path.join(workspaceRoot, "data", "foundation", "extracted", "gaokao");
const quarantineRoot = path.join(workspaceRoot, "data", "foundation", "quarantine", "gaokao");
const argumentsMap = parseArguments(process.argv.slice(2));
const concurrency = Math.max(1, Math.min(6, Number(argumentsMap.concurrency ?? 3)));
const limit = argumentsMap.limit ? Math.max(1, Number(argumentsMap.limit)) : Infinity;
const retryDownloaded = Boolean(argumentsMap.retry);
const discoverOnly = Boolean(argumentsMap["discover-only"]);
const selectedYear = argumentsMap.year ? Number(argumentsMap.year) : null;
const maxAssetBytes = Math.max(1024 * 1024, Number(argumentsMap["max-asset-bytes"] ?? 80 * 1024 * 1024));
const requestTimeoutMs = Math.max(5_000, Number(argumentsMap["timeout-ms"] ?? 35_000));

const annualUrls = {
  2017: "https://www.eol.cn/e_html/gk/gkst/2017st.shtml",
  2018: "https://www.eol.cn/e_html/gk/gkst/2018st.shtml",
  2019: "https://www.eol.cn/e_html/gk/gkst/2019.shtml",
  2020: "https://gaokao.eol.cn/e_html/gk/gkst/2020st.shtml",
  2021: "https://gaokao.eol.cn/e_html/gk/gkst/2021st.shtml",
  2022: "https://gaokao.eol.cn/e_html/gk/gkst/2022st.shtml",
  2023: "https://gaokao.eol.cn/e_html/gk/gkst/2023st.shtml",
  2024: "https://gaokao.eol.cn/e_html/gk/gkst/2024st.shtml",
  2025: "https://gaokao.eol.cn/e_html/gk/gkst/2025st.shtml",
  2026: "https://www.eol.cn/e_html/gk/gkst/index.shtml",
};

const familyAliases = {
  national_i: ["全国卷I", "全国I卷", "全国卷Ⅰ", "全国Ⅰ卷"],
  national_ii: ["全国卷II", "全国II卷", "全国卷Ⅱ", "全国Ⅱ卷"],
  national_iii: ["全国卷III", "全国III卷", "全国卷Ⅲ", "全国Ⅲ卷"],
  new_gaokao_i: ["新高考I卷", "新高考Ⅰ卷", "新高考一卷"],
  new_gaokao_ii: ["新高考II卷", "新高考Ⅱ卷", "新高考二卷"],
  national_a: ["全国甲卷"],
  national_b: ["全国乙卷"],
  new_curriculum_i: ["新课标I卷", "新课标Ⅰ卷", "新课标1卷", "新课标一卷"],
  new_curriculum_ii: ["新课标II卷", "新课标Ⅱ卷", "新课标2卷", "新课标二卷"],
  new_curriculum_integrated: ["新课标卷（文理综合）", "新课标卷(文理综合)", "新课标卷（文理综）", "新课标卷(文理综)"],
  national_1: ["全国一卷", "全国1卷"],
  national_2: ["全国二卷", "全国2卷"],
  beijing: ["北京卷"],
  tianjin: ["天津卷"],
  shanghai: ["上海卷"],
  jiangsu: ["江苏卷"],
  zhejiang: ["浙江卷"],
  shandong: ["山东卷"],
  hainan: ["海南卷"],
};

const subjectAliases = {
  chinese: ["语文"],
  mathematics: ["数学"],
  mathematics_humanities: ["数学（文）", "数学(文)", "文科数学", "文数"],
  mathematics_science: ["数学（理）", "数学(理)", "理科数学", "理数"],
  english: ["英语"],
  humanities_comprehensive: ["综合（文）", "综合(文)", "文科综合", "文综"],
  science_comprehensive: ["综合（理）", "综合(理)", "理科综合", "理综"],
  physics: ["物理"],
  politics: ["政治", "思想政治"],
  chemistry: ["化学"],
  history: ["历史"],
  biology: ["生物"],
  geography: ["地理"],
  technology: ["技术"],
};

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  return crc >>> 0;
});

const manifestRecords = readJsonl(manifestPath);
if (manifestRecords.length !== 326) throw new Error(`Expected 326 secondary records, got ${manifestRecords.length}`);
const receipts = new Map(existsSync(receiptPath) ? readJsonl(receiptPath).map((record) => [record.id, record]) : []);
const completenessReviews = new Map(existsSync(completenessReviewPath)
  ? readJsonl(completenessReviewPath).map((record) => [record.id, record])
  : []);
const pageCache = new Map();
const annualCache = new Map();
const discoveryStats = new Map();

let candidates = manifestRecords.filter((record) => !selectedYear || record.year === selectedYear);
if (!retryDownloaded) {
  candidates = candidates.filter((record) => !isValidDownloadedReceipt(receipts.get(record.id)));
}
candidates = candidates.slice(0, limit);

console.log(JSON.stringify({
  mode: discoverOnly ? "discover-only" : "acquire",
  candidates: candidates.length,
  existing_downloaded_receipts: [...receipts.values()].filter(isValidDownloadedReceipt).length,
  concurrency,
}, null, 2));

let cursor = 0;
let completed = 0;
let downloaded = 0;
let notAcquired = 0;
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (cursor < candidates.length) {
    const record = candidates[cursor];
    cursor += 1;
    let receipt;
    try {
      receipt = discoverOnly ? await discoverReceipt(record) : await acquireRecord(record);
      if (receipt.entity_acquisition_status === "downloaded_verified") downloaded += 1;
      else notAcquired += 1;
    } catch (error) {
      receipt = failureReceipt(record, "unexpected_acquisition_error", error);
      notAcquired += 1;
    }
    receipts.set(record.id, receipt);
    completed += 1;
    console.log(`[${completed}/${candidates.length}] ${receipt.entity_acquisition_status} ${record.id}${receipt.entity_missing_reason ? ` :: ${receipt.entity_missing_reason}` : ""}`);
    if (!discoverOnly && completed % 5 === 0) writeReceipts();
  }
}));

if (!discoverOnly) writeReceipts();
console.log(JSON.stringify({ completed, downloaded, not_acquired: notAcquired, discovery: Object.fromEntries(discoveryStats) }, null, 2));

async function discoverReceipt(record) {
  const attemptedAt = new Date().toISOString();
  try {
    const discovery = await discoverItemLinks(record);
    increment(`discovery:${discovery.status}`);
    return {
      id: record.id,
      entity_acquisition_status: discovery.status === "resolved" ? "resolvable" : "not_acquired",
      entity_attempted_at: attemptedAt,
      entity_source_urls: unique([...discovery.paperUrls, ...discovery.answerUrls]),
      entity_missing_reason: discovery.status === "resolved" ? null : `${discovery.status}: ${discovery.reason}`,
      discovery_index_url: discovery.indexUrl,
      discovered_paper_urls: discovery.paperUrls,
      discovered_answer_urls: discovery.answerUrls,
    };
  } catch (error) {
    return failureReceipt(record, "discovery_failed", error, attemptedAt);
  }
}

async function acquireRecord(record) {
  const attemptedAt = new Date().toISOString();
  const discovery = await discoverItemLinks(record);
  increment(`discovery:${discovery.status}`);
  if (discovery.status !== "resolved") {
    return failureReceipt(record, discovery.status, discovery.reason, attemptedAt, {
      discovery_index_url: discovery.indexUrl,
      discovered_paper_urls: discovery.paperUrls,
      discovered_answer_urls: discovery.answerUrls,
    });
  }

  const roleByUrl = new Map();
  for (const url of discovery.paperUrls) addRole(roleByUrl, url, "paper");
  for (const url of discovery.answerUrls) addRole(roleByUrl, url, "answer");
  const seriesByKey = new Map();
  for (const [url, roles] of roleByUrl) {
    const series = await fetchPageSeries(url);
    const firstTitle = extractTitle(series.pages[0].text);
    const inferredRoles = new Set(roles);
    if (/(试题|真题)/.test(firstTitle) && /答案/.test(firstTitle)) {
      inferredRoles.add("paper");
      inferredRoles.add("answer");
    }
    if (!seriesByKey.has(series.key)) seriesByKey.set(series.key, { ...series, roles: new Set() });
    for (const role of inferredRoles) seriesByKey.get(series.key).roles.add(role);
  }

  const pages = [];
  for (const series of seriesByKey.values()) {
    for (const page of series.pages) {
      const pageTitle = extractTitle(page.text);
      validateItemPage(record, pageTitle, page.text, page.finalUrl);
      const assetUrls = extractContentAssetUrls(page.text, page.finalUrl);
      if (assetUrls.length === 0) {
        throw codedError("content_asset_not_found", `分页正文没有可离线保存的图片或PDF：${page.finalUrl}`);
      }
      pages.push({
        url: page.requestedUrl,
        finalUrl: page.finalUrl,
        title: pageTitle,
        html: page.bytes,
        roles: [...series.roles],
        assetUrls,
        seriesKey: series.key,
        seriesPageNumber: page.pageNumber,
        seriesPageCount: series.pageCount,
      });
    }
  }

  if (!pages.some((page) => page.roles.includes("paper"))) {
    throw codedError("paper_content_not_resolved", "候选条目页未能核验为试卷内容");
  }
  if (!pages.some((page) => page.roles.includes("answer"))) {
    throw codedError("answer_content_not_resolved", "候选条目页未能核验为参考答案内容");
  }

  const entries = [];
  const assetMetadata = [];
  const seenAssets = new Set();
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const page = pages[pageIndex];
    const roleLabel = [...page.roles].sort().join("-");
    const htmlName = `source-pages/${String(pageIndex + 1).padStart(2, "0")}-${roleLabel}.html`;
    entries.push({ name: htmlName, data: page.html });
    for (let assetIndex = 0; assetIndex < page.assetUrls.length; assetIndex += 1) {
      const assetUrl = page.assetUrls[assetIndex];
      if (seenAssets.has(assetUrl)) continue;
      seenAssets.add(assetUrl);
      const asset = await fetchAsset(assetUrl);
      validateContentAsset(asset, assetUrl);
      const extension = extensionForMime(asset.mimeType);
      const assetName = `assets/${String(assetMetadata.length + 1).padStart(3, "0")}-${roleLabel}.${extension}`;
      entries.push({ name: assetName, data: asset.bytes });
      assetMetadata.push({
        local_name: assetName,
        source_url: assetUrl,
        resolved_url: asset.finalUrl,
        roles: page.roles,
        mime_type: asset.mimeType,
        byte_size: asset.bytes.length,
        sha256: sha256(asset.bytes),
        dimensions: asset.dimensions,
      });
    }
  }
  if (assetMetadata.length === 0) throw codedError("content_asset_not_downloaded", "没有正文资产通过签名与尺寸校验");

  const metadata = {
    schema_version: 1,
    record_id: record.id,
    year: record.year,
    paper_family: record.paper_family,
    subject: record.subject,
    index_url: discovery.indexUrl,
    acquired_at: attemptedAt,
    rights_status: record.rights_status,
    archive_scope: "private_academic_archive_not_for_publication",
    pages: pages.map((page, index) => ({
      local_name: `source-pages/${String(index + 1).padStart(2, "0")}-${[...page.roles].sort().join("-")}.html`,
      source_url: page.url,
      resolved_url: page.finalUrl,
      title: page.title,
      roles: page.roles,
      series_key: page.seriesKey,
      series_page_number: page.seriesPageNumber,
      series_page_count: page.seriesPageCount,
      sha256: sha256(page.html),
    })),
    assets: assetMetadata,
  };
  entries.unshift({ name: "metadata.json", data: Buffer.from(`${JSON.stringify(metadata, null, 2)}\n`, "utf8") });
  const zip = createZip(entries);
  const bundleDigest = sha256(zip.bytes);
  const review = completenessReviews.get(record.id) ?? null;
  if (review?.status === "complete" && (!review.reviewed_at || !review.method || !review.evidence)) {
    throw codedError("invalid_completeness_review", "complete复核必须包含reviewed_at、method和evidence");
  }
  if (review?.status !== "complete") {
    const partialRelativePath = path.join(
      "data", "foundation", "quarantine", "gaokao", String(record.year), `${record.id}.partial.zip`,
    ).replaceAll("\\", "/");
    const partialAbsolutePath = path.resolve(workspaceRoot, partialRelativePath);
    const expectedQuarantineRoot = path.resolve(quarantineRoot) + path.sep;
    if (!partialAbsolutePath.startsWith(expectedQuarantineRoot)) throw new Error("Quarantine target escaped expected directory");
    mkdirSync(path.dirname(partialAbsolutePath), { recursive: true });
    writeAtomic(partialAbsolutePath, zip.bytes);
    const partialIndexRelativePath = path.join(
      "data", "foundation", "quarantine", "gaokao", String(record.year), `${record.id}.partial.entries.json`,
    ).replaceAll("\\", "/");
    const partialIndexAbsolutePath = path.resolve(workspaceRoot, partialIndexRelativePath);
    writeFileSync(partialIndexAbsolutePath, `${JSON.stringify(zip.members, null, 2)}\n`, "utf8");
    const reason = review?.reason
      ?? "document_completeness_review_required: 技术抓取与分页校验完成，但尚无可证明印刷页连续完整的人工/OCR复核；隔离包不得计入downloaded。";
    return {
      id: record.id,
      entity_acquisition_status: "partial_evidence",
      entity_attempted_at: attemptedAt,
      entity_source_urls: unique([...discovery.paperUrls, ...discovery.answerUrls, ...assetMetadata.map((asset) => asset.source_url)]),
      entity_missing_reason: reason,
      partial_bundle_path: partialRelativePath,
      partial_bundle_sha256: bundleDigest,
      partial_bundle_bytes: zip.bytes.length,
      partial_archive_entry_count: zip.members.length,
      partial_asset_count: assetMetadata.length,
      partial_page_count: pages.length,
      partial_evidence_scope: `${pages.length}个CMS分页、${assetMetadata.length}个去重正文资产；完整性复核状态=${review?.status ?? "pending"}`,
      discovery_index_url: discovery.indexUrl,
      discovered_paper_urls: discovery.paperUrls,
      discovered_answer_urls: discovery.answerUrls,
      archive_policy: "quarantined_partial_private_evidence_not_for_publication",
      public_api_policy: "metadata_only_no_original_text_or_assets",
      notes: "已获取技术上可校验的部分证据，但文档页数完整性尚未通过；保持verified_link，不得视为完整实体。",
    };
  }

  const relativePath = path.join("data", "foundation", "raw", "gaokao", String(record.year), `${record.id}.zip`).replaceAll("\\", "/");
  const absolutePath = path.resolve(workspaceRoot, relativePath);
  const expectedRoot = path.resolve(rawRoot) + path.sep;
  if (!absolutePath.startsWith(expectedRoot)) throw new Error("Raw target escaped expected directory");
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeAtomic(absolutePath, zip.bytes);

  const indexRelativePath = path.join("data", "foundation", "extracted", "gaokao", String(record.year), `${record.id}.entries.json`).replaceAll("\\", "/");
  const indexAbsolutePath = path.resolve(workspaceRoot, indexRelativePath);
  const expectedExtractedRoot = path.resolve(extractedRoot) + path.sep;
  if (!indexAbsolutePath.startsWith(expectedExtractedRoot)) throw new Error("Extracted target escaped expected directory");
  mkdirSync(path.dirname(indexAbsolutePath), { recursive: true });
  writeFileSync(indexAbsolutePath, `${JSON.stringify(zip.members, null, 2)}\n`, "utf8");

  return {
    id: record.id,
    collection_status: "downloaded",
    download_url: pages[0].finalUrl,
    local_path: relativePath,
    mime_type: "application/zip",
    byte_size: zip.bytes.length,
    sha256: bundleDigest,
    retrieved_at: attemptedAt,
    missing_reason: null,
    extraction_status: "archive_validated",
    archive_entry_count: zip.members.length,
    archive_index_path: indexRelativePath,
    entity_acquisition_status: "downloaded_verified",
    entity_attempted_at: attemptedAt,
    entity_source_urls: unique([...discovery.paperUrls, ...discovery.answerUrls, ...assetMetadata.map((asset) => asset.source_url)]),
    entity_missing_reason: null,
    entity_bundle_format: "zip_with_original_html_and_embedded_assets",
    entity_asset_count: assetMetadata.length,
    entity_page_count: pages.length,
    entity_bundle_sha256: bundleDigest,
    completeness_review: review,
    discovery_index_url: discovery.indexUrl,
    discovered_paper_urls: discovery.paperUrls,
    discovered_answer_urls: discovery.answerUrls,
    archive_policy: "private_academic_archive_not_for_publication",
    public_api_policy: "metadata_only_no_original_text_or_assets",
    notes: "公开页面正文已保存至私有学术归档并通过文件签名、年份、卷种与科目校验；版权状态仍为 permission_required，不得通过公开 API 或静态目录发布原文。",
  };
}

async function discoverItemLinks(record) {
  const indexUrl = annualUrls[record.year];
  if (!indexUrl) return unresolved("annual_index_not_configured", `未配置${record.year}年度索引`, record.official_url);
  const annual = await fetchAnnual(indexUrl);
  const sections = parseSections(annual.text);
  const aliases = familyAliases[record.paper_family] ?? [];
  const section = sections.find((candidate) => aliases.some((alias) => candidate.header.includes(normalizeText(alias))));
  if (!section) return unresolved("family_section_not_found", `年度索引中未找到卷种 ${record.paper_family}`, annual.finalUrl);
  const subjectBlock = findSubjectBlock(section.html, subjectAliases[record.subject] ?? []);
  if (!subjectBlock) return unresolved("subject_slot_not_found", `卷种分区中未找到科目 ${record.subject}`, annual.finalUrl);
  const links = parseAnchors(subjectBlock, annual.finalUrl).filter((link) => isAllowedItemUrl(link.url));
  let paperUrls = unique(links.filter((link) => /(真题|试题|查看)/.test(link.text) && !/答案/.test(link.text)).map((link) => link.url));
  let answerUrls = unique(links.filter((link) => /答案/.test(link.text)).map((link) => link.url));
  const combinedUrls = unique(links.filter((link) => /(真题|试题)/.test(link.text) && /答案/.test(link.text)).map((link) => link.url));
  paperUrls = unique([...paperUrls, ...combinedUrls]);
  answerUrls = unique([...answerUrls, ...combinedUrls]);

  if (paperUrls.length === 0 && answerUrls.length === 0) {
    return unresolved("entity_links_not_found", "科目槽没有非网盘试卷或答案条目链接", annual.finalUrl);
  }
  if (paperUrls.length === 0 && answerUrls.length === 1 && await pageLooksCombined(answerUrls[0])) paperUrls = [...answerUrls];
  if (answerUrls.length === 0 && paperUrls.length === 1 && await pageLooksCombined(paperUrls[0])) answerUrls = [...paperUrls];
  if (paperUrls.length === 0) return unresolved("paper_link_not_found", "科目槽只有答案/解析，未找到试卷条目", annual.finalUrl, paperUrls, answerUrls);
  if (answerUrls.length === 0) return unresolved("answer_link_not_found", "科目槽只有试卷，未找到公开参考答案条目", annual.finalUrl, paperUrls, answerUrls);
  return { status: "resolved", reason: null, indexUrl: annual.finalUrl, paperUrls, answerUrls };
}

function parseSections(html) {
  const cleanHtml = html.replace(/<!--[\s\S]*?-->/g, "");
  const markers = [...cleanHtml.matchAll(/<div\b[^>]*\bid=["'](st\d+)["'][^>]*>/gi)]
    .filter((match) => /\btest\b/i.test(match[0]));
  return markers.map((marker, index) => {
    const sectionHtml = cleanHtml.slice(marker.index, markers[index + 1]?.index ?? cleanHtml.length);
    const headerHtml = sectionHtml.slice(0, 2500);
    return { id: marker[1], header: normalizeText(stripTags(headerHtml)), html: sectionHtml };
  });
}

function findSubjectBlock(sectionHtml, aliases) {
  const blocks = [...sectionHtml.matchAll(/<li\b[^>]*>[\s\S]*?<\/li>/gi)].map((match) => match[0]);
  for (const block of blocks) {
    const labelMatch = block.match(/<div\b[^>]*class=["'][^"']*word-xueke[^"']*["'][^>]*>\s*([^<]+)/i);
    const label = normalizeText(decodeHtml(labelMatch?.[1] ?? ""));
    if (aliases.some((alias) => label === normalizeText(alias))) return block;
  }
  return null;
}

function parseAnchors(html, baseUrl) {
  return [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((match) => ({
    url: resolveUrl(match[1], baseUrl),
    text: normalizeText(stripTags(match[2])),
  })).filter((link) => link.url);
}

function extractContentAssetUrls(html, baseUrl) {
  const editor = html.match(/<div\b[^>]*class\s*=\s*["']?TRS_Editor["']?[^>]*>([\s\S]*?)<\/div>/i)?.[1]
    ?? html.match(/<div\b[^>]*class=["'][^"']*(?:article-content|content_main|content-body)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]
    ?? "";
  const urls = [];
  for (const match of editor.matchAll(/<img\b[^>]*(?:src|data-src)=["']([^"']+)["'][^>]*>/gi)) {
    const url = resolveUrl(decodeHtml(match[1]), baseUrl);
    if (url) urls.push(url);
  }
  for (const match of editor.matchAll(/<a\b[^>]*href=["']([^"']+\.(?:pdf|png|jpe?g))(?:\?[^"']*)?["'][^>]*>/gi)) {
    const url = resolveUrl(decodeHtml(match[1]), baseUrl);
    if (url) urls.push(url);
  }
  return unique(urls);
}

function validateItemPage(record, title, html, url) {
  if (!title.includes(String(record.year))) throw codedError("year_validation_failed", `条目标题年份不符：${title} @ ${url}`);
  const aliases = subjectAliases[record.subject] ?? [];
  const haystack = normalizeText(`${title} ${stripTags(html.slice(0, 20_000))}`);
  if (!aliases.some((alias) => haystack.includes(normalizeText(alias)))) {
    throw codedError("subject_validation_failed", `条目页未出现目标科目 ${record.subject}：${title}`);
  }
  const family = familyAliases[record.paper_family] ?? [];
  if (family.length > 0 && !family.some((alias) => haystack.includes(normalizeText(alias)))) {
    throw codedError("paper_family_validation_failed", `条目页未出现目标卷种 ${record.paper_family}：${title}`);
  }
}

function validateContentAsset(asset, url) {
  if (asset.bytes.length < 8 * 1024) throw codedError("asset_too_small", `正文资产过小：${asset.bytes.length} bytes @ ${url}`);
  if (!["image/png", "image/jpeg", "application/pdf"].includes(asset.mimeType)) {
    throw codedError("unsupported_asset_type", `正文资产类型不支持：${asset.mimeType ?? "unknown"} @ ${url}`);
  }
  if (asset.dimensions && (asset.dimensions.width < 450 || asset.dimensions.height < 450)) {
    throw codedError("asset_dimensions_too_small", `正文图片尺寸过小：${asset.dimensions.width}x${asset.dimensions.height} @ ${url}`);
  }
}

async function fetchAnnual(url) {
  if (!annualCache.has(url)) annualCache.set(url, fetchPage(url));
  return annualCache.get(url);
}

async function fetchPage(url) {
  const normalized = normalizeRemoteUrl(url);
  if (!pageCache.has(normalized)) {
    pageCache.set(normalized, (async () => {
      const response = await fetchBytes(normalized, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5");
      const text = decodeResponseText(response.bytes, response.contentType);
      if (!/<html\b|<!doctype html/i.test(text.slice(0, 2000))) {
        throw codedError("item_page_not_html", `未返回HTML：${normalized}`);
      }
      return { ...response, text };
    })());
  }
  return pageCache.get(normalized);
}

async function fetchPageSeries(url) {
  const initial = await fetchPage(url);
  const count = Number(initial.text.match(/var\s+_PAGE_COUNT\s*=\s*["'](\d+)["']/i)?.[1] ?? 1);
  const name = initial.text.match(/var\s+_PAGE_NAME\s*=\s*["']([^"']+)["']/i)?.[1] ?? null;
  const extension = initial.text.match(/var\s+_PAGE_EXT\s*=\s*["']([^"']+)["']/i)?.[1] ?? "shtml";
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw codedError("invalid_page_count", `条目分页数异常：${count} @ ${url}`);
  }
  if (count === 1 || !name) {
    return { key: initial.finalUrl, pageCount: 1, pages: [{ ...initial, requestedUrl: url, pageNumber: 1 }] };
  }
  const directory = new URL(".", initial.finalUrl);
  const pageUrls = Array.from({ length: count }, (_, index) => new URL(
    index === 0 ? `${name}.${extension}` : `${name}_${index}.${extension}`,
    directory,
  ).href);
  const pageResults = await mapConcurrent(pageUrls, 4, fetchPage);
  return {
    key: pageUrls[0],
    pageCount: count,
    pages: pageResults.map((page, index) => ({ ...page, requestedUrl: pageUrls[index], pageNumber: index + 1 })),
  };
}

async function fetchAsset(url) {
  const response = await fetchBytes(normalizeRemoteUrl(url), "application/pdf,image/png,image/jpeg,*/*;q=0.4");
  if (response.bytes.length > maxAssetBytes) throw codedError("asset_too_large", `正文资产超过限制：${response.bytes.length} > ${maxAssetBytes}`);
  const mimeType = detectMime(response.bytes);
  return { ...response, mimeType, dimensions: imageDimensions(response.bytes, mimeType) };
}

async function fetchBytes(url, accept) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(url, {
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "ZhijingEducationFoundationCorpus/1.0 (+private academic archive; metadata public only)",
          Accept: accept,
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      const declaredLength = Number(response.headers.get("content-length") ?? 0);
      if (declaredLength > maxAssetBytes && !accept.startsWith("text/html")) throw new Error(`Content-Length ${declaredLength} exceeds limit`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0) throw new Error("zero-byte response");
      return { bytes, finalUrl: response.url, contentType: response.headers.get("content-type") ?? "" };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await delay(attempt * 500);
    } finally {
      clearTimeout(timer);
    }
  }
  throw codedError("network_fetch_failed", `${url}: ${String(lastError?.message ?? lastError)}`);
}

async function pageLooksCombined(url) {
  try {
    const page = await fetchPage(url);
    const title = extractTitle(page.text);
    return /(试题|真题)/.test(title) && /答案/.test(title);
  } catch {
    return false;
  }
}

function decodeResponseText(bytes, contentType) {
  const prefix = bytes.subarray(0, 8192).toString("latin1");
  const charset = `${contentType};${prefix.match(/charset\s*=\s*["']?([^\s"';>]+)/i)?.[1] ?? ""}`.toLowerCase();
  if (/gb2312|gbk|gb18030/.test(charset)) return new TextDecoder("gb18030").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes);
}

function detectMime(bytes) {
  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

function imageDimensions(bytes, mimeType) {
  if (mimeType === "image/png" && bytes.length >= 24) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (mimeType === "image/jpeg") {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue; }
      const length = bytes.readUInt16BE(offset + 2);
      if (length < 2) break;
      offset += 2 + length;
    }
  }
  return null;
}

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  const members = [];
  let offset = 0;
  const { dosDate, dosTime } = dosDateTime(new Date());
  for (const entry of entries) {
    const name = entry.name.replaceAll("\\", "/");
    const nameBytes = Buffer.from(name, "utf8");
    const data = Buffer.from(entry.data);
    const useDeflate = /\.(?:html|json|txt)$/i.test(name);
    const compressed = useDeflate ? deflateRawSync(data, { level: 9 }) : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    members.push({ name, bytes: data.length, compressed_bytes: compressed.length, crc32: crc.toString(16).padStart(8, "0") });
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralOffset = offset;
  const centralBytes = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  end.writeUInt16LE(0, 20);
  return { bytes: Buffer.concat([...localParts, centralBytes, end]), members };
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    dosDate: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    dosTime: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  };
}

function writeReceipts() {
  mkdirSync(path.dirname(receiptPath), { recursive: true });
  const ordered = manifestRecords.map((record) => receipts.get(record.id)).filter(Boolean);
  writeFileSync(receiptPath, `${ordered.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
}

function writeAtomic(destination, bytes) {
  const stagedPath = `${destination}.partial`;
  writeFileSync(stagedPath, bytes);
  renameSync(stagedPath, destination);
}

function isValidDownloadedReceipt(receipt) {
  if (!receipt || receipt.entity_acquisition_status !== "downloaded_verified" || !receipt.local_path || !receipt.sha256) return false;
  const absolute = path.resolve(workspaceRoot, receipt.local_path);
  if (!existsSync(absolute) || statSync(absolute).size !== receipt.byte_size) return false;
  return sha256(readFileSync(absolute)) === receipt.sha256;
}

function failureReceipt(record, code, error, attemptedAt = new Date().toISOString(), extra = {}) {
  const actualCode = error?.code ?? code;
  const detail = String(error?.message ?? error ?? "unknown").slice(0, 1200);
  return {
    id: record.id,
    entity_acquisition_status: "not_acquired",
    entity_attempted_at: attemptedAt,
    entity_source_urls: unique([record.official_url, ...(extra.discovered_paper_urls ?? []), ...(extra.discovered_answer_urls ?? [])]),
    entity_missing_reason: `${actualCode}: ${detail}`,
    ...extra,
  };
}

function unresolved(status, reason, indexUrl, paperUrls = [], answerUrls = []) {
  return { status, reason, indexUrl, paperUrls, answerUrls };
}

function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function addRole(map, url, role) {
  if (!map.has(url)) map.set(url, new Set());
  map.get(url).add(role);
}

function normalizeRemoteUrl(value) {
  return String(value).replace(/^http:\/\/http:\/\//i, "http://").replace(/^https:\/\/http:\/\//i, "http://");
}

function resolveUrl(value, baseUrl) {
  try {
    const normalized = normalizeRemoteUrl(decodeHtml(value).trim());
    if (!normalized || normalized.startsWith("javascript:") || normalized.startsWith("#")) return null;
    return new URL(normalized, baseUrl).href;
  } catch {
    return null;
  }
}

function isAllowedItemUrl(value) {
  try {
    const url = new URL(value);
    if (/pan\.quark\.cn$/i.test(url.hostname)) return false;
    if (/gaokao\.cn$/i.test(url.hostname) && /assessment/.test(url.pathname)) return false;
    return /(?:^|\.)eol\.cn$/i.test(url.hostname) || /(?:^|\.)people\.com\.cn$/i.test(url.hostname);
  } catch {
    return false;
  }
}

function extractTitle(html) {
  return decodeHtml(stripTags(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")).trim();
}

function stripTags(value) {
  return decodeHtml(String(value).replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
}

function decodeHtml(value) {
  return String(value)
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function normalizeText(value) {
  return decodeHtml(value).replace(/\s+/g, "").replace(/[：:]/g, "").trim();
}

function extensionForMime(mimeType) {
  return { "image/png": "png", "image/jpeg": "jpg", "application/pdf": "pdf" }[mimeType] ?? "bin";
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function increment(key) {
  discoveryStats.set(key, (discoveryStats.get(key) ?? 0) + 1);
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function mapConcurrent(values, workerCount, worker) {
  const output = new Array(values.length);
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(workerCount, values.length) }, async () => {
    while (index < values.length) {
      const current = index;
      index += 1;
      output[current] = await worker(values[current], current);
    }
  }));
  return output;
}

function readJsonl(filePath) {
  return readFileSync(filePath, "utf8").split(/\r?\n/).filter((line) => line.trim()).map((line, index) => {
    try { return JSON.parse(line); }
    catch (error) { throw new Error(`${filePath}:${index + 1}: ${error.message}`); }
  });
}

function parseArguments(values) {
  const result = {};
  for (const value of values) {
    if (!value.startsWith("--")) continue;
    const [name, ...rest] = value.slice(2).split("=");
    result[name] = rest.length ? rest.join("=") : true;
  }
  return result;
}
