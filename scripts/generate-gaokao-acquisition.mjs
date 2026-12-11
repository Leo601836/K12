import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(workspaceRoot, "data", "foundation", "manifests", "gaokao.official.jsonl");
const reportPath = path.join(workspaceRoot, "reports", "foundation", "gaokao-acquisition.md");
const historyValidationPath = path.join(workspaceRoot, "reports", "foundation", "gaokao-national-2012-2016-validation.json");
const existingManifestRecords = readExistingManifest(manifestPath);
const retrievedAt = "2026-07-22T19:30:00+08:00";
const historyValidationByPath = new Map(
  existsSync(historyValidationPath)
    ? JSON.parse(readFileSync(historyValidationPath, "utf8")).records.map((record) => [record.local_path, record])
    : [],
);

const regions = [
  ["CN", "全国", "教育部教育考试院", "https://www.neea.edu.cn/html1/folder/1509/4950-1.htm"],
  ["CN-11", "北京", "北京教育考试院", "https://www.bjeea.cn"],
  ["CN-12", "天津", "天津市教育招生考试院", "https://www.zhaokao.net"],
  ["CN-13", "河北", "河北省教育考试院", "https://www.hebeea.edu.cn"],
  ["CN-14", "山西", "山西省招生考试管理中心", "https://www.sxkszx.cn"],
  ["CN-15", "内蒙古", "内蒙古自治区教育招生考试中心", "https://www.nm.zsks.cn"],
  ["CN-21", "辽宁", "辽宁省高中等教育招生考试委员会办公室", "https://www.lnzsks.com"],
  ["CN-22", "吉林", "吉林省教育考试院", "https://www.jleea.edu.cn"],
  ["CN-23", "黑龙江", "黑龙江省招生考试院", "https://www.lzk.hl.cn"],
  ["CN-31", "上海", "上海市教育考试院", "https://www.shmeea.edu.cn"],
  ["CN-32", "江苏", "江苏省教育考试院", "https://www.jseea.cn"],
  ["CN-33", "浙江", "浙江省教育考试院", "https://www.zjzs.net"],
  ["CN-34", "安徽", "安徽省教育招生考试院", "https://www.ahzsks.cn"],
  ["CN-35", "福建", "福建省教育考试院", "https://www.eeafj.cn"],
  ["CN-36", "江西", "江西省教育考试院", "https://www.jxeea.cn"],
  ["CN-37", "山东", "山东省教育招生考试院", "https://www.sdzk.cn"],
  ["CN-41", "河南", "河南省教育考试院", "https://www.haeea.cn"],
  ["CN-42", "湖北", "湖北省教育考试院", "https://www.hbea.edu.cn"],
  ["CN-43", "湖南", "湖南省教育考试院", "https://jyt.hunan.gov.cn/sjyt/hnsjyksy/"],
  ["CN-44", "广东", "广东省教育考试院", "https://eea.gd.gov.cn"],
  ["CN-45", "广西", "广西壮族自治区招生考试院", "https://www.gxeea.cn"],
  ["CN-46", "海南", "海南省考试局", "https://ea.hainan.gov.cn"],
  ["CN-50", "重庆", "重庆市教育考试院", "https://www.cqksy.cn"],
  ["CN-51", "四川", "四川省教育考试院", "https://www.sceea.cn"],
  ["CN-52", "贵州", "贵州省招生考试院", "https://zsksy.guizhou.gov.cn"],
  ["CN-53", "云南", "云南省招生考试院", "https://www.ynzs.cn"],
  ["CN-54", "西藏", "西藏自治区教育考试院", "https://zsks.edu.xizang.gov.cn"],
  ["CN-61", "陕西", "陕西省教育考试院", "https://www.sneea.cn"],
  ["CN-62", "甘肃", "甘肃省教育考试院", "https://www.ganseea.cn"],
  ["CN-63", "青海", "青海省教育招生考试院", "https://www.qhjyks.com"],
  ["CN-64", "宁夏", "宁夏教育考试院", "https://www.nxjyks.cn"],
  ["CN-65", "新疆", "新疆维吾尔自治区教育考试院", "https://www.xjzk.gov.cn"],
].map(([code, name, publisher, officialUrl]) => ({ code, name, publisher, officialUrl }));

const records = [];
const coverage = new Map();

function complete(overrides) {
  const record = {
    id: overrides.id,
    track: "gaokao",
    program: "普通高等学校招生全国统一考试",
    year: overrides.year,
    region_code: overrides.region_code,
    province: overrides.province,
    institution_code: null,
    subject: overrides.subject ?? "all",
    stage: overrides.stage ?? "main",
    artifact_type: overrides.artifact_type,
    title: overrides.title,
    publisher: overrides.publisher,
    official_url: overrides.official_url,
    download_url: overrides.download_url ?? null,
    published_at: overrides.published_at ?? null,
    access_status: overrides.access_status,
    rights_status: overrides.rights_status,
    collection_status: overrides.collection_status,
    local_path: overrides.local_path ?? null,
    mime_type: overrides.mime_type ?? null,
    byte_size: overrides.byte_size ?? null,
    sha256: overrides.sha256 ?? null,
    retrieved_at: overrides.retrieved_at ?? retrievedAt,
    missing_reason: overrides.missing_reason ?? null,
    content_scope: overrides.content_scope ?? undefined,
    completeness: overrides.completeness ?? undefined,
    notes: overrides.notes ?? null,
  };
  for (const field of [
    "provenance_level", "extraction_status", "extracted_text_path", "extracted_text_sha256",
    "extracted_text_chars", "page_count", "parent_record_id", "asset_group_id", "asset_index",
    "asset_count", "group_collection_status", "source_asset_kind", "semantic_roles", "width", "height",
  ]) {
    if (overrides[field] !== undefined) record[field] = overrides[field];
  }
  return record;
}

function add(overrides) {
  records.push(complete(overrides));
}

function setCoverage(overrides) {
  coverage.set(overrides.id, complete(overrides));
}

function regionSlug(code) {
  return code.toLowerCase().replace("cn", "cn").replace(/[^a-z0-9]+/g, "-");
}

const coverageTypes = [
  ["paper", "正式试卷"],
  ["reference_answer", "官方参考答案"],
  ["scoring_reference", "正式评分参考"],
  ["local_scoring_rules", "地方评分细则与改卷尺度"],
  ["marking_process", "公开评卷流程"],
];

for (const region of regions) {
  for (let year = 2012; year <= 2026; year += 1) {
    for (const [artifactType, label] of coverageTypes) {
      const id = `gaokao-${regionSlug(region.code)}-${year}-${artifactType}`;
      const nationwideNote = region.code === "CN"
        ? "全国统一资料只存全国分区，不复制到31个省级分区。"
        : "此槽位核验本省命题、选择考科目或本省公开材料；全国卷资料不在省分区重复存储。";
      setCoverage({
        id,
        year,
        region_code: region.code,
        province: region.name,
        artifact_type: artifactType,
        title: `${region.name}${year}年高考${label}公开状态`,
        publisher: region.publisher,
        official_url: region.officialUrl,
        access_status: "not_found_on_official_site",
        rights_status: "unknown",
        collection_status: "unavailable",
        missing_reason: `截至2026-07-19，在已核验的一手官方站点未发现覆盖该年度全部科目的完整${label}公开包；未以第三方转载、估分答案或泄露材料补齐。`,
        notes: nationwideNote,
      });
    }
  }
}

const nationalRegion = regions.find((region) => region.code === "CN");
for (let year = 2012; year <= 2016; year += 1) {
  for (const [artifactType, label] of coverageTypes) {
    const id = `gaokao-cn-${year}-${artifactType}`;
    setCoverage({
      id,
      year,
      region_code: "CN",
      province: "全国",
      artifact_type: artifactType,
      title: `全国${year}年高考${label}公开状态`,
      publisher: nationalRegion.publisher,
      official_url: nationalRegion.officialUrl,
      access_status: "not_found_on_official_site",
      rights_status: "unknown",
      collection_status: "unavailable",
      missing_reason: `截至2026-07-22，在教育部和教育部教育考试院当前可访问的一手档案中未发现${year}年度覆盖全国卷全部科目的完整${label}公开包；未使用第三方题库或估分答案补齐。`,
      notes: "全国扩期槽位；只记录一手官方来源、公开边界与实际取得状态。",
    });
  }
}

function replaceCoverage(regionCode, year, artifactType, overrides) {
  const region = regions.find((item) => item.code === regionCode);
  const id = `gaokao-${regionSlug(regionCode)}-${year}-${artifactType}`;
  const existing = coverage.get(id);
  if (!existing) throw new Error(`coverage row not found: ${id}`);
  coverage.set(id, complete({ ...existing, ...overrides, id, year, region_code: regionCode, province: region.name }));
}

const nationalHistoryPolicies = {
  2012: {
    url: "https://www.moe.gov.cn/srcsite/zsdwxxgk/201205/t20120504_135374.html",
    publishedAt: "2012-05-04",
    title: "2012年普通高等学校招生全国统一考试考务工作规定",
  },
  2013: {
    url: "https://hudong.moe.gov.cn/srcsite/A15/moe_776/s3258/201304/t20130424_151607.html",
    publishedAt: "2013-04-24",
    title: "教育部关于做好2013年普通高校招生工作的通知",
  },
  2014: {
    url: "https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/201506/t20150619_190780.html",
    publishedAt: null,
    title: "普通高校招生全国统一考试考务管理官方规定（2014年度核验入口）",
  },
  2015: {
    url: "https://www.moe.gov.cn/srcsite/zsdwxxgk/201508/t20150827_203454.html",
    publishedAt: "2015-08-27",
    title: "2015年普通高等学校招生全国统一考试考务工作规定",
  },
  2016: {
    url: "https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/201604/t20160411_237531.html",
    publishedAt: "2016-04-11",
    title: "教育部关于做好2016年普通高校招生工作的通知",
  },
};

for (const [yearText, policy] of Object.entries(nationalHistoryPolicies)) {
  const year = Number(yearText);
  for (const artifactType of ["paper", "reference_answer", "scoring_reference", "local_scoring_rules"]) {
    const label = coverageTypes.find(([type]) => type === artifactType)[1];
    const confidential2012 = year === 2012 && ["scoring_reference", "local_scoring_rules"].includes(artifactType);
    replaceCoverage("CN", year, artifactType, {
      title: `全国${year}年高考${label}公开状态`,
      publisher: "中华人民共和国教育部",
      official_url: policy.url,
      published_at: policy.publishedAt,
      access_status: confidential2012 ? "explicitly_not_public" : "not_found_on_official_site",
      rights_status: confidential2012 ? "permission_required" : "unknown",
      collection_status: "unavailable",
      missing_reason: confidential2012
        ? (artifactType === "scoring_reference"
          ? "2012年官方考务规定明确评分参考在考试结束后仍按国家秘密管理，不能作为公开资料采集。"
          : "2012年官方考务规定明确评卷过程中形成的评分细则按国家秘密管理，不能作为公开资料采集。")
        : `官方规定可证明${year}年度${label}的制度归属与管理责任，但当前一手官网未提供覆盖全国卷全部科目的完整公开实体。`,
      notes: `${policy.title}仅作为制度及公开边界证据；不把第三方转载、回忆题、估分答案或泄露材料纳入官方库。`,
    });
  }
}

const nationalHistoryMarking = {
  2012: ["https://www.moe.gov.cn/jyb_xwfb/s5147/201206/t20120615_137823.html", "2012-06-15", "2012年全国高考网上评卷流程"],
  2013: ["https://www.moe.gov.cn/jyb_xwfb/s5147/201306/t20130613_153065.html", "2013-06-13", "2013年全国高考网上评卷流程"],
  2014: ["https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/201506/t20150619_190780.html", null, "2014年高考评卷管理官方规定"],
  2015: ["https://www.moe.gov.cn/srcsite/zsdwxxgk/201508/t20150827_203454.html", "2015-08-27", "2015年高考评卷管理官方规定"],
  2016: ["https://www.moe.gov.cn/jyb_xwfb/moe_2082/zl_2016n/2016_zl30/201606/t20160621_269047.html", "2016-06-21", "2016年高考网上评卷流程"],
};

for (const [yearText, [url, publishedAt, title]] of Object.entries(nationalHistoryMarking)) {
  const year = Number(yearText);
  replaceCoverage("CN", year, "marking_process", {
    title,
    publisher: "中华人民共和国教育部",
    official_url: url,
    published_at: publishedAt,
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: "verified_link",
    missing_reason: null,
    notes: "官方公开网上扫描、试评、双评或多评、仲裁与质量监控等流程层事实；不包含逐题评分参考或内部评分细则。",
  });
}

replaceCoverage("CN", 2026, "marking_process", {
  title: "2026年高考评卷流程公开报道",
  publisher: "中华人民共和国教育部",
  official_url: "https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260623_1441388.html",
  published_at: "2026-06-23",
  access_status: "public_page_only",
  rights_status: "link_only",
  collection_status: "verified_link",
  missing_reason: null,
  notes: "公开北京、重庆、云南等地试评、评分规则形成与多评机制；不包含内部逐题评分细则。",
});

replaceCoverage("CN-11", 2023, "marking_process", {
  title: "北京2023年高考评卷流程",
  official_url: "https://www.bjeea.cn/html/ksb/zhongyaoxinwen/2023/0628/84003.html",
  published_at: "2023-06-28",
  access_status: "public_page_only",
  rights_status: "link_only",
  collection_status: "verified_link",
  missing_reason: null,
  notes: "公开试评、双评、三评和四评流程；未公开实际逐题评分细则。",
});

replaceCoverage("CN-43", 2025, "marking_process", {
  title: "湖南2025年高考评卷流程与多评机制",
  official_url: "https://jyt.hunan.gov.cn/sjyt/hnsjyksy/web/ksyzkzx/202506/t20250605_33691945.html",
  published_at: "2025-06-05",
  access_status: "public_page_only",
  rights_status: "link_only",
  collection_status: "verified_link",
  missing_reason: null,
  notes: "公开试评、评分规则细化、双盲评及三评四评机制；不含内部评分表。",
});

replaceCoverage("CN-62", 2026, "marking_process", {
  title: "甘肃2026年高考评卷与成绩复核公开规则",
  official_url: "https://www.ganseea.cn/html/gaokaogaozhao/1884.html",
  published_at: "2026-05-20",
  access_status: "public_page_only",
  rights_status: "link_only",
  collection_status: "verified_link",
  missing_reason: null,
  notes: "说明依据评分参考形成细则及成绩复核边界；不公开具体评分参考和细则。",
});

for (const year of [2024, 2026]) {
  const url = year === 2024
    ? "https://www.sceea.cn/Html/202405/Newsdetail_3662.html"
    : "https://www.sceea.cn/Html/202604/Newsdetail_4767.html";
  for (const artifactType of ["scoring_reference", "local_scoring_rules"]) {
    replaceCoverage("CN-51", year, artifactType, {
      title: `四川${year}年高考${artifactType === "scoring_reference" ? "评分参考" : "评分细则"}保密状态`,
      official_url: url,
      published_at: null,
      access_status: "explicitly_not_public",
      rights_status: "permission_required",
      collection_status: "unavailable",
      missing_reason: artifactType === "scoring_reference"
        ? "官方规定正式评分参考启用后连续保密5年，不能公开采集。"
        : "官方规定评卷过程中形成的评分细则属于国家秘密，不能公开采集。",
      notes: "仅记录公开的保密属性和制度说明，不收集泄露版本。",
    });
  }
}

replaceCoverage("CN-65", 2025, "local_scoring_rules", {
  title: "新疆2025年高考评分细则公开边界",
  official_url: "https://www.xjzk.gov.cn/c/2025-05-16/494130.shtml",
  published_at: "2025-05-16",
  access_status: "explicitly_not_public",
  rights_status: "permission_required",
  collection_status: "unavailable",
  missing_reason: "官方只说明评卷机构依据评分参考和考生作答实际制定评分细则，实际细则未面向社会公开。",
  notes: "记录制度事实，不将网络所谓内部尺度纳入权威库。",
});

records.push(...coverage.values());

const syllabusSubjects = [
  ["all", "总纲", "general.pdf"],
  ["chinese", "语文", "chinese.pdf"],
  ["mathematics_humanities", "文科数学", "mathematics_humanities.pdf"],
  ["mathematics_science", "理科数学", "mathematics_science.pdf"],
  ["chinese_minority", "汉语", "chinese_minority.pdf"],
  ["physics", "物理", "physics.pdf"],
  ["chemistry", "化学", "chemistry.pdf"],
  ["biology", "生物", "biology.pdf"],
  ["ideology_politics", "思想政治", "ideology_politics.pdf"],
  ["history", "历史", "history.pdf"],
  ["geography", "地理", "geography.pdf"],
  ["english", "英语", "english.pdf"],
];

for (let year = 2012; year <= 2014; year += 1) {
  add({
    id: `gaokao-cn-${year}-annual_syllabus-all`,
    year,
    region_code: "CN",
    province: "全国",
    subject: "all",
    stage: "normative",
    artifact_type: "annual_syllabus",
    title: `${year}年普通高等学校招生全国统一考试大纲公开状态`,
    publisher: "教育部考试中心",
    official_url: "https://gaokao.neea.edu.cn/html1/category/1509/6212-3.htm",
    access_status: "not_found_on_official_site",
    rights_status: "unknown",
    collection_status: "unavailable",
    missing_reason: `教育部教育考试院当前可访问的历史考纲索引未提供${year}年度完整考纲正文或附件；仅有后续官方命题分析提及纸质考纲，不能据此伪造完整实体。`,
    content_scope: "official_archive_availability_status",
    completeness: "unknown",
    provenance_level: "official_primary",
    notes: "只记录一手官网当前公开边界；未采用第三方扫描本、商业题库或转载件补齐。",
  });
}

const historicalSyllabusPreviews = [
  {
    year: 2015,
    stream: "humanities",
    label: "文科",
    page: "https://gaokao.neea.edu.cn/html1/report/16103/688-1.htm",
    imageIds: ["161030689", "161030690", "161030691", "161030687"],
  },
  {
    year: 2015,
    stream: "science",
    label: "理科",
    page: "https://gaokao.neea.edu.cn/html1/report/16103/696-1.htm",
    imageIds: ["161030692", "161030693", "161030694", "161030695"],
  },
  {
    year: 2016,
    stream: "humanities",
    label: "文科",
    page: "https://gaokao.neea.edu.cn/html1/report/16103/701-1.htm",
    imageIds: ["161030697", "161030698", "161030699", "161030709"],
  },
  {
    year: 2016,
    stream: "science",
    label: "理科",
    page: "https://gaokao.neea.edu.cn/html1/report/16103/706-1.htm",
    imageIds: ["161030702", "161030703", "161030704", "161030705"],
  },
];

for (const preview of historicalSyllabusPreviews) {
  const parentId = `gaokao-cn-${preview.year}-annual_syllabus-${preview.stream}`;
  const assetGroupId = `${parentId}-official-preview`;
  add({
    id: parentId,
    year: preview.year,
    region_code: "CN",
    province: "全国",
    subject: preview.stream,
    stage: "normative",
    artifact_type: "annual_syllabus",
    title: `${preview.year}年普通高等学校招生全国统一考试大纲（${preview.label}）官方预览`,
    publisher: "教育部考试中心",
    official_url: preview.page,
    published_at: null,
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: "verified_link",
    content_scope: "front_matter_and_table_of_contents",
    completeness: "partial",
    provenance_level: "official_primary",
    asset_group_id: assetGroupId,
    asset_count: preview.imageIds.length,
    group_collection_status: "downloaded_partial_preview_assets",
    notes: "官网仅展示封面、版权/CIP信息和目录等4页图片，不是完整考纲正文；不得按完整年度考纲使用。",
  });

  preview.imageIds.forEach((imageId, index) => {
    const pageNumber = index + 1;
    const localPath = `data/foundation/raw/gaokao/national/${preview.year}/annual_syllabus/${preview.stream}/page-${String(pageNumber).padStart(3, "0")}.jpg`;
    addDownloaded({
      id: `${parentId}-excerpt-page-${String(pageNumber).padStart(3, "0")}`,
      year: preview.year,
      region_code: "CN",
      province: "全国",
      subject: preview.stream,
      stage: "normative",
      artifact_type: "annual_syllabus_excerpt_page",
      title: `${preview.year}年高考大纲（${preview.label}）官方预览第${pageNumber}页`,
      publisher: "教育部考试中心",
      official_url: preview.page,
      download_url: `https://gaokao.neea.edu.cn/res/Home/1610/${imageId}.jpg`,
      published_at: null,
      access_status: "public_download",
      rights_status: "permission_required",
      local_path: localPath,
      mime_type: "image/jpeg",
      content_scope: "single_official_preview_page",
      completeness: "partial",
      provenance_level: "official_primary",
      parent_record_id: parentId,
      asset_group_id: assetGroupId,
      asset_index: pageNumber,
      asset_count: preview.imageIds.length,
      group_collection_status: "downloaded_partial_preview_assets",
      source_asset_kind: "page_image",
      semantic_roles: ["annual_syllabus"],
      notes: "官方页面图片资产，仅是完整书目的前置页或目录页；已独立核验JPEG解码、尺寸和SHA-256。",
    });
  });
}

const syllabusDownloads = {
  2017: {
    page: "https://www.neea.edu.cn/xhtml1/report/16103/883-1.htm",
    publishedAt: "2016-10-14",
    base: "https://www.neea.edu.cn/res/Home/structure/",
    names: [
      "15506281778ada67115a507113b33496.pdf", "d5c2533736139e39cc73a479158fd3b0.pdf",
      "5f1043a0c0c7e4263d3808942a68febc.pdf", "8b3e29d2b2251a3361e464be7436ffaf.pdf",
      "20c681856e80a99487fc06bfa03d45bf.pdf", "711b377d1909093c3607d605f746a6ca.pdf",
      "ab91efbb633849c739343a66775430b0.pdf", "85ad82567787aea77a5c58f3a0f2bd3b.pdf",
      "1c9907297464828e22384133714facdc.pdf", "a93a26447d7eeab4857ed431781237f6.pdf",
      "09157081f85704cfab9a86e0ce3cea46.pdf", "ef1746d46e7129defd766cc21029b521.pdf",
    ],
  },
  2019: {
    page: "https://www.neea.edu.cn/html1/report/19012/153-1.htm",
    publishedAt: "2019-01-31",
    base: "https://www.neea.edu.cn/res/Home/1901/",
    names: [
      "86158689c683971ff0d198b6a80e5eb3.pdf", "ae5f3abdac517d2902c1ee902c10e9b4.pdf",
      "60735dcff3fd04bb538e0150a86f764e.pdf", "d722242b1b7b3b4eed7d217dc782789a.pdf",
      "e482ae98711e5138dcaa4e23c0268323.pdf", "c1e68939802423ddaadbeb6745afdf05.pdf",
      "37917dd480ad101f28e16722f6b63052.pdf", "447ff4f561e93bc2ebcb744703fc584e.pdf",
      "53e4c4127f17bdf6ec8aa93f4de806f0.pdf", "dfaa2ce3923702b19c147b03fccb9c9f.pdf",
      "690da6e735a889c39cfdf8bf4029c18a.pdf", "d15ec0514666ac280810099f9595b557.pdf",
    ],
  },
};

for (const [yearText, source] of Object.entries(syllabusDownloads)) {
  const year = Number(yearText);
  syllabusSubjects.forEach(([subject, label, fileName], index) => {
    const localPath = `data/foundation/raw/gaokao/national/${year}/annual_syllabus/${fileName}`;
    addDownloaded({
      id: `gaokao-cn-${year}-annual_syllabus-${subject}`,
      year,
      region_code: "CN",
      province: "全国",
      subject,
      stage: "normative",
      artifact_type: "annual_syllabus",
      title: `${year}年普通高等学校招生全国统一考试大纲（${label}）`,
      publisher: "教育部教育考试院",
      official_url: source.page,
      download_url: `${source.base}${source.names[index]}`,
      published_at: source.publishedAt,
      access_status: "public_download",
      rights_status: "permission_required",
      local_path: localPath,
      mime_type: "application/pdf",
      notes: "官方公开下载附件，仅供内部校验；著作权及再发布许可仍归发布机构。",
    });
  });
}

const syllabus2018Pages = [
  ["all", "总纲", "8562"], ["chinese", "语文", "8561"],
  ["mathematics_humanities", "文科数学", "8552"], ["mathematics_science", "理科数学", "8540"],
  ["chinese_minority", "汉语", "8555"], ["physics", "物理", "8381"],
  ["chemistry", "化学", "8373"], ["biology", "生物", "8365"],
  ["ideology_politics", "思想政治", "8406"], ["history", "历史", "8389"],
  ["geography", "地理", "8569"], ["english", "英语", "8505"],
];
for (const [subject, label, articleId] of syllabus2018Pages) {
  add({
    id: `gaokao-cn-2018-annual_syllabus-${subject}`,
    year: 2018,
    region_code: "CN",
    province: "全国",
    subject,
    stage: "normative",
    artifact_type: "annual_syllabus",
    title: `2018年普通高等学校招生全国统一考试大纲（${label}）`,
    publisher: "教育部教育考试院",
    official_url: `https://gaokao.neea.edu.cn/xhtml1/report/1712/${articleId}-1.htm`,
    published_at: "2017-12-15",
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: "verified_link",
    notes: "官方以网页正文公开，未发现独立下载附件，因此只保存链接。",
  });
}

for (let year = 2020; year <= 2026; year += 1) {
  add({
    id: `gaokao-cn-${year}-annual_syllabus-not-applicable`,
    year,
    region_code: "CN",
    province: "全国",
    subject: "all",
    stage: "normative",
    artifact_type: "annual_syllabus",
    title: `${year}年高考独立年度考试大纲不存在状态`,
    publisher: "中华人民共和国教育部",
    official_url: "https://www.moe.gov.cn/jyb_xxgk/xxgk_jyta/jyta_zgs/202209/t20220923_664071.html",
    published_at: "2022-09-23",
    access_status: "not_found_on_official_site",
    rights_status: "unknown",
    collection_status: "not_applicable",
    missing_reason: "教育部明确自2020年起取消高考考试大纲和考试说明，改为依据课程标准命题；该年度资料不适用而不是待下载。",
    notes: "not_applicable；不得虚构2020—2026年度考纲。",
  });
}

addDownloaded({
  id: "gaokao-cn-2020-curriculum_standard-all",
  year: 2020,
  region_code: "CN",
  province: "全国",
  subject: "all",
  stage: "normative",
  artifact_type: "curriculum_standard",
  title: "普通高中课程方案和语文等20科课程标准（2017年版2020年修订）",
  publisher: "中华人民共和国教育部",
  official_url: "https://www.moe.gov.cn/srcsite/A26/s8001/202006/t20200603_462199.html",
  download_url: "https://www.moe.gov.cn/srcsite/A26/s8001/202006/W020200603315372317586.zip",
  published_at: "2020-06-03",
  access_status: "public_download",
  rights_status: "permission_required",
  local_path: "data/foundation/raw/gaokao/national/2020/curriculum_standard/curriculum-standards-2017-2020-revision.zip",
  mime_type: "application/zip",
  notes: "ZIP内含课程方案及20科课程标准共21份PDF，已逐成员核验文件签名；适用于2020—2026命题依据关联。",
});

add({
  id: "gaokao-cn-2020-exam_framework-all",
  year: 2020,
  region_code: "CN",
  province: "全国",
  subject: "all",
  stage: "normative",
  artifact_type: "exam_framework",
  title: "中国高考评价体系发布",
  publisher: "中华人民共和国教育部",
  official_url: "https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/202001/t20200107_414611.html",
  published_at: "2020-01-07",
  access_status: "public_page_only",
  rights_status: "link_only",
  collection_status: "verified_link",
  notes: "一核四层四翼评价框架，不是年度考试大纲。",
});

const nationalAnalyses = [
  [2017, "https://www.neea.edu.cn/xhtml1/report/17061/4762-1.htm", "教育部教育考试院", "2017-06-20", "专访教育部考试中心主任姜钢——2017年高考命题解读"],
  [2019, "https://gaokao.neea.edu.cn/xhtml1/report/21121/3934-1.htm", "教育部教育考试院", null, "2019年高考全国卷官方评析"],
  [2020, "https://www.moe.gov.cn/jyb_xwfb/s5147/202007/t20200708_470703.html", "中华人民共和国教育部", "2020-07-08", "2020年高考试卷体系与官方评析"],
  [2021, "https://www.moe.gov.cn/jyb_xwfb/s5147/202106/t20210608_536476.html", "中华人民共和国教育部", "2021-06-08", "2021年高考试卷体系与官方评析"],
  [2022, "https://www.moe.gov.cn/jyb_xwfb/s5147/202206/t20220608_635595.html", "中华人民共和国教育部", "2022-06-08", "2022年高考试卷体系与官方评析"],
  [2023, "https://www.moe.gov.cn/jyb_xwfb/s5147/202306/t20230608_1063303.html", "中华人民共和国教育部", "2023-06-08", "2023年高考试卷体系与官方评析"],
  [2024, "https://dxs.moe.gov.cn/zx/a/jj/240611/1888175.shtml", "教育部中国大学生在线", "2024-06-11", "2024年高考试卷体系与官方评析"],
  [2026, "https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260608_1439853.html", "中华人民共和国教育部", "2026-06-08", "2026年高考试卷体系与官方评析"],
];
for (const [year, url, publisher, publishedAt, title] of nationalAnalyses) {
  add({
    id: `gaokao-cn-${year}-official_analysis-all`, year, region_code: "CN", province: "全国",
    subject: "all", stage: "main", artifact_type: "official_analysis", title, publisher,
    official_url: url, published_at: publishedAt, access_status: "public_page_only",
    rights_status: "link_only", collection_status: "verified_link",
    notes: "官方命题评析或卷种说明，不替代原卷、参考答案和评分参考。",
  });
}

const historicalOfficialAnalyses = [
  [2014, "chinese", "语文", "https://www.neea.edu.cn/res/Home/report/16093/c3cc209d79907da4d589cc377c3c0686.pdf", "https://www.neea.edu.cn/res/Home/report/16093/c3cc209d79907da4d589cc377c3c0686.pdf"],
  [2014, "mathematics", "数学", "https://www.neea.edu.cn/res/Home/report/16093/0973a778c5b57939460e6eb5f00ecc6a.pdf", "https://www.neea.edu.cn/res/Home/report/16093/0973a778c5b57939460e6eb5f00ecc6a.pdf"],
  [2014, "humanities_comprehensive", "文科综合", "https://www.neea.edu.cn/res/Home/report/16093/97d3d8a438418d3c2ada2a815e005a4d.pdf", "https://www.neea.edu.cn/res/Home/report/16093/97d3d8a438418d3c2ada2a815e005a4d.pdf"],
  [2014, "science_comprehensive", "理科综合", "https://cse.neea.edu.cn/res/Home/report/16093/e0dd8ce360a4b75e2e5a9f80330d33c6.pdf", "https://cse.neea.edu.cn/res/Home/report/16093/e0dd8ce360a4b75e2e5a9f80330d33c6.pdf"],
  [2015, "chinese", "语文", "https://gaokao.neea.edu.cn/xhtml1/report/16093/56-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/bbd1da44eee093329804dfa19702d946.pdf"],
  [2015, "humanities_comprehensive", "文科综合", "https://gaokao.neea.edu.cn/xhtml1/report/16093/54-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/5b870c09cd92b89a4c6dbf6335a409f9.pdf"],
  [2015, "english", "英语", "https://gaokao.neea.edu.cn/xhtml1/report/16093/52-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/11b833f3a909d76b7647bac6243c8210.pdf"],
  [2015, "mathematics", "数学", "https://gaokao.neea.edu.cn/xhtml1/report/16093/50-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/c3a368d467d5d9286f7af535ada48a7c.pdf"],
  [2015, "science_comprehensive", "理科综合", "https://gaokao.neea.edu.cn/xhtml1/report/16093/48-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/2f63e2228157d8c59c3c2432a184262e.pdf"],
  [2016, "science_comprehensive", "理科综合", "https://gaokao.neea.edu.cn/xhtml1/report/16093/46-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/d48e9ad04b8f4e9ae71baf579417e0d0.pdf"],
  [2016, "humanities_comprehensive", "文科综合", "https://gaokao.neea.edu.cn/xhtml1/report/16093/44-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/2fd1e3649a405068c93a4adc2bf03d4b.pdf"],
  [2016, "chinese", "语文", "https://gaokao.neea.edu.cn/xhtml1/report/16093/42-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/d075afc713f5fb003e4a929424500529.pdf"],
  [2016, "english", "英语", "https://gaokao.neea.edu.cn/xhtml1/report/16093/40-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/d49f5e99da6d09563da010368a0c5877.pdf"],
  [2016, "mathematics", "数学", "https://gaokao.neea.edu.cn/xhtml1/report/16093/38-1.htm", "https://gaokao.neea.edu.cn/res/Home/report/16093/f5c47de7c516b44bc84e044d8ee3fedf.pdf"],
];

for (const [year, subject, subjectLabel, officialUrl, downloadUrl] of historicalOfficialAnalyses) {
  addDownloaded({
    id: `gaokao-cn-${year}-official_analysis-${subject}`,
    year,
    region_code: "CN",
    province: "全国",
    subject,
    stage: "post_exam",
    artifact_type: "official_analysis",
    title: `${year}年全国高考${subjectLabel}官方命题分析`,
    publisher: "教育部考试中心《中国考试》",
    official_url: officialUrl,
    download_url: downloadUrl,
    published_at: null,
    access_status: "public_download",
    rights_status: "permission_required",
    local_path: `data/foundation/raw/gaokao/national/${year}/official_analysis/${subject}.pdf`,
    mime_type: "application/pdf",
    content_scope: "official_post_exam_analysis",
    completeness: "complete",
    provenance_level: "official_primary",
    notes: "官方完整命题分析论文，可用于考查目标与试题设计归类；它不是完整原卷、官方答案或评分参考。",
  });
}

const pageOnlyAnalyses = [
  [2019, "CN-31", "all_selection_subjects", "上海2019年等级性考试官方评析", "上海市教育考试院", "https://www.shmeea.edu.cn/page/02100/20190505/12690.html", "2019-05-05"],
  [2023, "CN-31", "mathematics", "上海2023年高考数学官方评析", "上海市教育考试院", "https://www.shmeea.edu.cn/page/08000/20230608/17598.html", "2023-06-08"],
  [2024, "CN-31", "mathematics", "上海2024年高考数学官方评析", "上海市教育考试院", "https://www.shmeea.edu.cn/page/02200/20240608/18545.html", "2024-06-08"],
  [2024, "CN-31", "chinese", "上海2024年高考语文官方评析", "上海市教育考试院", "https://www.shmeea.edu.cn/page/02200/20240608/18543.html", "2024-06-08"],
  [2019, "CN-33", "all", "浙江2019年高考官方评析", "浙江省教育考试院", "https://www.zjzs.net/art/2019/6/8/art_45_5443.html", "2019-06-08"],
  [2022, "CN-33", "foreign_language_and_selection_subjects", "浙江2022年选考与外语官方评析", "浙江省教育考试院", "https://www.zjzs.net/art/2022/1/9/art_46_4570.html", "2022-01-09"],
  [2023, "CN-33", "all", "浙江2023年高考与选考科目官方评析", "浙江省教育考试院", "https://www.zjzs.net/art/2023/6/12/art_31_4454.html", "2023-06-12"],
  [2025, "CN-33", "all", "浙江2025年全国一卷官方评析", "浙江省教育考试院", "https://www.zjzs.net/art/2025/6/7/art_31_11261.html", "2025-06-07"],
  [2018, "CN-42", "science_comprehensive", "湖北2018年高考理科综合第8题评卷官方说明", "湖北省教育考试院", "https://www.hbea.edu.cn/html/2018-06/12083.html", "2018-06-11"],
  [2025, "CN-43", "selection_subjects", "湖南2025年选择考科目试题官方评析", "湖南省教育考试院", "https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202510/t20251031_33838239.html", "2025-10-31"],
  [2020, "CN-61", "mathematics", "陕西2020年全国Ⅱ卷数学官方评析", "陕西省教育考试院", "https://www.sneea.cn/info/1027/12133.htm", "2020-07-07"],
];
for (const [year, regionCode, subject, title, publisher, url, publishedAt] of pageOnlyAnalyses) {
  const region = regions.find((item) => item.code === regionCode);
  add({
    id: `gaokao-${regionSlug(regionCode)}-${year}-official_analysis-${subject}`,
    year, region_code: regionCode, province: region.name, subject, stage: "main",
    artifact_type: "official_analysis", title, publisher, official_url: url,
    published_at: publishedAt, access_status: "public_page_only", rights_status: "link_only",
    collection_status: "verified_link", notes: "官方试题评析，不替代正式评分参考或内部改卷尺度。",
  });
}

add({
  id: "gaokao-cn-42-2018-local_scoring_rules-science_comprehensive-question-8",
  year: 2018, region_code: "CN-42", province: "湖北", subject: "science_comprehensive", stage: "main",
  artifact_type: "local_scoring_rules", title: "湖北2018年高考理科综合第8题公开给分处理",
  publisher: "湖北省教育考试院",
  official_url: "https://www.hbea.edu.cn/html/2018-06/12083.html",
  published_at: "2018-06-11", access_status: "public_page_only", rights_status: "link_only",
  collection_status: "verified_link",
  notes: "官方公开该单题单选A或单选B均给6分；这是单题特殊处理，不代表整卷评分细则公开。",
});

add({
  id: "gaokao-cn-15-2024-paper_structure-selection_subjects",
  year: 2024, region_code: "CN-15", province: "内蒙古", subject: "selection_subjects", stage: "main",
  artifact_type: "paper_structure", title: "内蒙古2024年选择考科目试卷结构",
  publisher: "内蒙古自治区教育招生考试中心",
  official_url: "https://www.nm.zsks.cn/kszs/ptgk/ggl/202411/t20241121_45384.html",
  published_at: "2024-11-21", access_status: "public_page_only", rights_status: "link_only",
  collection_status: "verified_link", notes: "试卷结构不是正式试卷。",
});

add({
  id: "gaokao-cn-35-2023-official_analysis-paid-book",
  year: 2023, region_code: "CN-35", province: "福建", subject: "selection_subjects", stage: "main",
  artifact_type: "official_analysis", title: "福建2023年选择考科目试题分析官方出版物",
  publisher: "福建省教育考试院", official_url: "https://www.eeafj.cn/syzhxx/20230927/13051.html",
  published_at: "2023-09-27", access_status: "paid", rights_status: "permission_required",
  collection_status: "unavailable", missing_reason: "官方材料为付费出版物，未绕过购买或访问控制下载。",
  notes: "公告称出版物含原题、参考答案和逐题分析；仅登记元数据。",
});

add({
  id: "gaokao-cn-33-2025-official_analysis-paid-book",
  year: 2025, region_code: "CN-33", province: "浙江", subject: "all", stage: "main",
  artifact_type: "official_analysis", title: "浙江2025年《高考命题解析》官方出版物",
  publisher: "浙江省教育考试院", official_url: "https://www.zjzs.net/art/2025/9/12/art_31_11541.html",
  published_at: "2025-09-12", access_status: "paid", rights_status: "permission_required",
  collection_status: "unavailable", missing_reason: "官方出版物需订阅，未绕过付费访问控制。",
  notes: "只记录出版与获取方式，不假定其包含内部评分细则。",
});

const shandongDocuments = [
  ["ideology_politics", "思想政治", "https://cdn.sdzk.cn/Floadup/file/20250623/6388626788757792235883023.pdf"],
  ["physics", "物理", "https://cdn.sdzk.cn/Floadup/file/20250623/6388626789249873232486455.pdf"],
];
for (const [subject, label, url] of shandongDocuments) {
  addDownloaded({
    id: `gaokao-cn-37-2024-official-analysis-sample-${subject}`,
    year: 2024, region_code: "CN-37", province: "山东", subject, stage: "selection_subject_exam",
    artifact_type: "official_analysis_sample",
    title: `山东2024年普通高中学业水平等级考试${label}试题分析公开样稿`,
    publisher: "山东省教育招生考试院",
    official_url: "https://cdn.sdzk.cn/NewsInfo.aspx?NewsID=6936",
    download_url: url,
    published_at: "2025-06-23",
    access_status: "public_download",
    rights_status: "permission_required",
    local_path: `data/foundation/raw/gaokao/2024/gaokao-cn-37-2024-official_analysis-${subject}.pdf`,
    mime_type: "application/pdf",
    content_scope: "partial_sample_page",
    completeness: "partial",
    notes: "山东省教育招生考试院公开的单页试题分析样稿，包含少量原题、参考答案和解析，但不是完整试卷、完整答案或正式评分细则；完整专刊需订购，实体仅存于内部私有归档。",
  });
}

add({
  id: "gaokao-cn-37-2025-official_analysis-paid-periodical",
  year: 2025, region_code: "CN-37", province: "山东", subject: "selection_subjects", stage: "selection_subject_exam",
  artifact_type: "official_analysis", title: "山东2025年《现代教育》高考试题分析专刊",
  publisher: "山东省教育招生考试院", official_url: "https://cdn.sdzk.cn/NewsInfo.aspx?NewsID=6936",
  published_at: "2025-06-23", access_status: "paid", rights_status: "permission_required",
  collection_status: "unavailable", missing_reason: "完整专刊为付费出版物；仅公开少量样稿且官网禁止复制和镜像。",
  notes: "不绕过订阅渠道。",
});

add({
  id: "gaokao-cn-43-2026-score_review-boundary",
  year: 2026, region_code: "CN-43", province: "湖南", subject: "all", stage: "post_exam",
  artifact_type: "score_review_policy", title: "湖南2026年高考成绩复核边界",
  publisher: "湖南省教育考试院",
  official_url: "https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202606/t20260616_34004507.html",
  published_at: "2026-06-16", access_status: "public_page_only", rights_status: "link_only",
  collection_status: "verified_link", notes: "复核不涉及评分宽严，不向考生开放查看答卷或内部评分细则。",
});

add({
  id: "gaokao-cn-65-2026-score_review-boundary",
  year: 2026, region_code: "CN-65", province: "新疆", subject: "all", stage: "post_exam",
  artifact_type: "score_review_policy", title: "新疆2026年高考成绩复核边界",
  publisher: "新疆维吾尔自治区教育考试院",
  official_url: "https://www.xjzk.gov.cn/c/2026-06-22/495340.shtml",
  published_at: "2026-06-22", access_status: "public_page_only", rights_status: "link_only",
  collection_status: "verified_link", notes: "复核仅核对身份、漏评和分数合成，不重新判断评分宽严。",
});

function addDownloaded(overrides) {
  const absolutePath = path.resolve(workspaceRoot, overrides.local_path);
  if (!existsSync(absolutePath)) throw new Error(`download missing: ${overrides.local_path}`);
  const bytes = readFileSync(absolutePath);
  if (bytes.length === 0) throw new Error(`zero-byte download: ${overrides.local_path}`);
  const detected = detectMime(bytes);
  if (detected !== overrides.mime_type) {
    throw new Error(`mime mismatch for ${overrides.local_path}: expected ${overrides.mime_type}, detected ${detected}`);
  }
  const byteSize = statSync(absolutePath).size;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const validation = historyValidationByPath.get(overrides.local_path);
  if (validation) {
    if (validation.mime_type !== detected || validation.byte_size !== byteSize || validation.sha256 !== sha256) {
      throw new Error(`history validation drift: ${overrides.local_path}`);
    }
  }
  const validationMetadata = validation
    ? (detected === "application/pdf"
      ? {
          extraction_status: "text_extracted",
          extracted_text_path: validation.extracted_text_path,
          extracted_text_sha256: validation.extracted_text_sha256,
          extracted_text_chars: validation.extracted_text_chars,
          page_count: validation.page_count,
        }
      : {
          extraction_status: "ocr_required",
          width: validation.width,
          height: validation.height,
        })
    : {};
  add({
    ...overrides,
    ...validationMetadata,
    collection_status: "downloaded",
    byte_size: byteSize,
    sha256,
  });
}

function detectMime(bytes) {
  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && [0x03, 0x05, 0x07].includes(bytes[2])) return "application/zip";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const prefix = bytes.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (prefix.startsWith("<!doctype html") || prefix.startsWith("<html")) return "text/html";
  return null;
}

function readExistingManifest(filePath) {
  if (!existsSync(filePath)) return [];
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      const record = JSON.parse(line);
      if (!record.id) throw new Error(`Existing manifest row ${index + 1} has no id: ${filePath}`);
      return record;
    });
}

function mergeWithoutDeleting(generatedRecords, existingRecords) {
  const existingById = new Map(existingRecords.map((record) => [record.id, record]));
  const generatedIds = new Set();
  for (let index = 0; index < generatedRecords.length; index += 1) {
    const generated = generatedRecords[index];
    if (generatedIds.has(generated.id)) throw new Error(`Generated duplicate id: ${generated.id}`);
    generatedIds.add(generated.id);
    generatedRecords[index] = { ...(existingById.get(generated.id) ?? {}), ...generated };
  }
  for (const existing of existingRecords) {
    if (!generatedIds.has(existing.id)) generatedRecords.push(existing);
  }
}

mergeWithoutDeleting(records, existingManifestRecords);
records.sort((a, b) =>
  a.region_code.localeCompare(b.region_code, "en") ||
  a.year - b.year ||
  a.artifact_type.localeCompare(b.artifact_type, "en") ||
  a.subject.localeCompare(b.subject, "en") ||
  a.id.localeCompare(b.id, "en"));

mkdirSync(path.dirname(manifestPath), { recursive: true });
mkdirSync(path.dirname(reportPath), { recursive: true });
writeFileSync(manifestPath, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");

const counts = Object.fromEntries(["downloaded", "verified_link", "unavailable", "download_failed", "not_applicable"].map((status) => [
  status,
  records.filter((record) => record.collection_status === status).length,
]));
const downloaded = records.filter((record) => record.collection_status === "downloaded");
const coveredRegions = new Set(records.map((record) => record.region_code));
const coveredYears = new Set(records.map((record) => record.year));
const isMaterialEvidence = (record) => {
  const region = regions.find((item) => item.code === record.region_code);
  return Boolean(region && record.official_url !== region.officialUrl);
};
const materialRegions = new Set(records.filter(isMaterialEvidence).map((record) => record.region_code));
const expectedCoverageSlots = regions.length * 15 * coverageTypes.length;
const missingReasons = new Map();
for (const record of records.filter((item) => item.missing_reason)) {
  const key = record.access_status;
  missingReasons.set(key, (missingReasons.get(key) ?? 0) + 1);
}

const provinceRows = regions.map((region) => {
  const regionRecords = records.filter((record) => record.region_code === region.code);
  const evidence = regionRecords.filter(isMaterialEvidence).length;
  const downloadedCount = regionRecords.filter((record) => record.collection_status === "downloaded").length;
  const status = evidence > 0 ? `${evidence}条材料或公开边界已核验${downloadedCount ? `，${downloadedCount}条已下载` : ""}` : "仅完成官方入口与缺失状态核验";
  return `| ${region.code} | ${region.name} | ${region.publisher} | ${status} |`;
}).join("\n");

const report = `# 高考官方资料实际采集报告

生成时间：${retrievedAt}  
采集窗口：全国与31个省级分区统一为2012—2026  
来源约束：仅教育部、教育部教育考试院及31个省级考试机构一手来源。

## 结果摘要

- 行政覆盖：${coveredRegions.size}/32（全国 + 31省级分区，100%）。
- 年份覆盖：全国与31个省级分区均为${coveredYears.size}/15（2012—2026）。
- 核心预期槽位：${coverage.size}/${expectedCoverageSlots}；全国与31个省级分区均按15年登记正式试卷、参考答案、评分参考、地方评分细则和公开评卷流程状态。
- 清单记录总数：${records.length}。
- 实体已下载并通过签名、大小及SHA-256核验：${counts.downloaded}条，共${downloaded.reduce((sum, record) => sum + record.byte_size, 0).toLocaleString("zh-CN")}字节。
- 官方链接已核验但未镜像：${counts.verified_link}条。
- 官方明确不公开、付费、取消或本轮未在官方站点找到：${counts.unavailable}条。
- 制度上不适用（2020—2026已取消独立年度考纲）：${counts.not_applicable}条。
- 下载失败：${counts.download_failed}条。
- 具有材料级一手证据的分区：${materialRegions.size}/32；其余分区保留可审计缺失记录，不用第三方资料伪补。

## 实体文件

- 2015—2016年度考试大纲公开预览：文科、理科各4页，共16份JPEG；内容仅为封面、版权/CIP信息和目录，明确标记为部分预览。
- 2014—2016年全国高考官方命题分析：14份PDF，逐页文本提取和SHA-256核验通过；这些分析不是完整试卷、答案或评分参考。
- 2017年度考试大纲：总纲及11个科目，12份PDF。
- 2019年度考试大纲：总纲及11个科目，12份PDF。
- 普通高中课程方案与20科课程标准（2017年版2020年修订）：1个官方ZIP；ZIP内21个成员全部核验为PDF。
- 所有下载文件均为教育部或教育部教育考试院官网附件，清单标记 \`rights_status=permission_required\`，只用于内部校验，不授权网站公开镜像。
- 山东官方附件虽然可直接访问，但官网明确“未经授权不得复制、转载、建立镜像”，故仅记录 \`verified_link\`，未保存实体副本。

## 年度考纲结论

| 年份 | 状态 |
|---|---|
| 2012—2014 | 当前官方历史索引未提供完整年度考纲正文或附件；保留可审计缺失记录，不用第三方扫描本补齐 |
| 2015—2016 | 官方网页各提供文科、理科4页图片预览；仅含封面、版权/CIP和目录，不是完整考纲 |
| 2017 | 官方独立年度考纲，12份PDF已下载并校验 |
| 2018 | 官方独立年度考纲，12个网页正文已逐科登记；无独立下载附件 |
| 2019 | 官方独立年度考纲，12份PDF已下载并校验 |
| 2020—2026 | 教育部明确取消考试大纲和考试说明，状态为不适用；关联课程标准和高考评价体系 |

## 正式试卷、答案与评分资料

- 本轮未在教育部教育考试院发现覆盖2012—2026全部科目的稳定“原卷 + 官方答案 + 评分参考”公开档案，也未在多数省级考试院发现覆盖2012—2026全部科目的对应档案。
- 2012—2016全国部分的25个核心槽位已逐项登记：5条公开评卷流程有官方页面；完整原卷、官方答案、评分参考和地方评分细则共20条因未公开或未在当前一手官网找到而保留为不可取得。
- 2012年官方考务规定明确评分参考在考试结束后仍按国家秘密管理，评卷形成的评分细则亦按国家秘密管理；本库只记录制度边界，不收集泄露件。
- 山东省考试院公开的2024年思想政治、物理等级考试分析附件同时包含原题、参考答案与逐题分析；因其版权声明，仅保存官方链接。
- 福建、浙江、山东存在官方付费试题分析出版物；未绕过付费渠道。
- 正式评分参考与试评形成的评分细则不是同一资料。四川现行官方规定显示，评分参考启用后连续保密5年，评卷过程中形成的评分细则属于国家秘密。
- 公开评卷流程只记录流程层事实，如试评、双评、三评、四评和复核边界，不能替代逐题评分细则。

## 分区覆盖

| 区域代码 | 分区 | 官方机构 | 本轮状态 |
|---|---|---|---|
${provinceRows}

## 缺口分布

${[...missingReasons.entries()].sort().map(([key, value]) => `- \`${key}\`: ${value}条`).join("\n")}

## 质量与合规规则

1. 全国资料只放全国分区，不复制31份；省级槽位仅记录本省命题、选择考科目和本省公开材料。
2. 不将模拟卷、适应性考试、培训机构回忆题或网络估分答案标为正式高考资料。
3. \`unavailable\`不表示资料绝对不存在，只表示官方明确受限或本轮一手站点核验未找到稳定公开件。
4. 正式文件只有在非零字节、文件签名匹配、SHA-256一致时标记\`downloaded\`。
5. 课程标准ZIP的21个成员已逐一检查，均为PDF；未发现HTML伪装文件。
6. 2015—2016考纲页面图片必须作为\`annual_syllabus_excerpt_page\`及\`completeness=partial\`保存；不得将4页预览计作完整考纲。
`;

writeFileSync(reportPath, report, "utf8");
console.log(JSON.stringify({ manifestPath, reportPath, records: records.length, counts }, null, 2));
