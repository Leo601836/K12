import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(
  workspaceRoot,
  "data",
  "foundation",
  "manifests",
  "gaokao.secondary-verified.jsonl",
);
const reportPath = path.join(
  workspaceRoot,
  "reports",
  "foundation",
  "gaokao-secondary-acquisition.md",
);
const receiptPath = path.join(
  workspaceRoot,
  "data",
  "foundation",
  "acquisitions",
  "gaokao-secondary-entities.jsonl",
);
const retrievedAt = "2026-07-19T22:30:00+08:00";

const subjectLabels = {
  chinese: "语文",
  mathematics: "数学",
  mathematics_humanities: "文科数学",
  mathematics_science: "理科数学",
  english: "英语",
  humanities_comprehensive: "文科综合",
  science_comprehensive: "理科综合",
  physics: "物理",
  politics: "思想政治",
  chemistry: "化学",
  history: "历史",
  biology: "生物",
  geography: "地理",
  technology: "技术",
};

const oldSix = [
  "chinese",
  "mathematics_humanities",
  "mathematics_science",
  "english",
  "humanities_comprehensive",
  "science_comprehensive",
];
const shanghaiOldFour = ["chinese", "mathematics_humanities", "mathematics_science", "english"];
const commonThree = ["chinese", "mathematics", "english"];
const newNine = [
  "chinese",
  "mathematics",
  "english",
  "physics",
  "politics",
  "chemistry",
  "history",
  "biology",
  "geography",
];

const families = {
  national_i: { label: "全国卷I", regionCode: "CN" },
  national_ii: { label: "全国卷II", regionCode: "CN" },
  national_iii: { label: "全国卷III", regionCode: "CN" },
  new_gaokao_i: { label: "新高考全国I卷", regionCode: "CN" },
  new_gaokao_ii: { label: "新高考全国II卷", regionCode: "CN" },
  national_a: { label: "全国甲卷", regionCode: "CN" },
  national_b: { label: "全国乙卷", regionCode: "CN" },
  new_curriculum_i: { label: "新课标I卷", regionCode: "CN" },
  new_curriculum_ii: { label: "新课标II卷", regionCode: "CN" },
  new_curriculum_integrated: { label: "新课标卷", regionCode: "CN" },
  national_1: { label: "全国一卷", regionCode: "CN" },
  national_2: { label: "全国二卷", regionCode: "CN" },
  beijing: { label: "北京卷", regionCode: "CN-11" },
  tianjin: { label: "天津卷", regionCode: "CN-12" },
  shanghai: { label: "上海卷", regionCode: "CN-31" },
  jiangsu: { label: "江苏卷", regionCode: "CN-32" },
  zhejiang: { label: "浙江卷", regionCode: "CN-33" },
  shandong: { label: "山东卷", regionCode: "CN-37" },
  hainan: { label: "海南卷", regionCode: "CN-46" },
};

const people2017 = "https://edu.people.com.cn/GB/412722/index41.html";
const people2018 = "https://edu.people.com.cn/n1/2018/0608/c1053-30046807.html";
const people2019 = "https://edu.people.com.cn/n1/2019/0608/c116076-31125588.html";
const eol2018 = "https://gaokao.eol.cn/news/201806/t20180608_1606682.shtml";
const eol2019 = "https://gaokao.eol.cn/shiti/zhenti/201906/t20190608_1662930.shtml";
const eol2020 = "https://gaokao.eol.cn/e_html/gk/gkst/2020st.shtml";
const eol2021 = "https://gaokao.eol.cn/e_html/gk/gkst/2021st.shtml";
const eol2022 = "https://gaokao.eol.cn/e_html/gk/gkst/2022st.shtml";
const eol2023 = "https://gaokao.eol.cn/e_html/gk/gkst/2023st.shtml";
const eol2024 = "https://gaokao.eol.cn/e_html/gk/gkst/2024st.shtml";
const eol2025 = "https://gaokao.eol.cn/e_html/gk/gkst/2025st.shtml";

const sources = {
  people2017: {
    publisher: "人民网教育频道",
    canonicalSource: "人民网2017年各地高考试题及答案年度索引",
    canonicalUrl: people2017,
    crossCheckUrls: [
      "https://gaokao.eol.cn/shan_dong/dongtai/201706/t20170607_1522994.shtml",
      "https://www.neea.edu.cn/xhtml1/report/17061/4762-1.htm",
    ],
    publishedAt: "2017-06",
    verificationBasis: "authoritative_central_media_annual_index_plus_secondary_paper_family_and_official_identity_check",
    pageKind: "authoritative_annual_index",
  },
  people2018: {
    publisher: "人民网教育频道",
    canonicalSource: "人民网2018年全国高考试题及参考答案汇总",
    canonicalUrl: people2018,
    crossCheckUrls: [eol2018],
    publishedAt: "2018-06-08",
    verificationBasis: "authoritative_central_media_index_plus_independent_secondary_index",
    pageKind: "authoritative_annual_index",
  },
  people2019: {
    publisher: "人民网教育频道",
    canonicalSource: "人民网2019年全国高考试题及参考答案汇总",
    canonicalUrl: people2019,
    crossCheckUrls: [
      eol2019,
      "https://gaokao.neea.edu.cn/xhtml1/report/21121/3934-1.htm",
    ],
    publishedAt: "2019-06-08",
    verificationBasis: "authoritative_central_media_index_plus_independent_secondary_and_official_identity_check",
    pageKind: "authoritative_annual_index",
  },
  eol2020: {
    publisher: "中国教育在线·掌上高考",
    canonicalSource: "中国教育在线2020年高考真题及答案汇总",
    canonicalUrl: eol2020,
    crossCheckUrls: [
      "https://edu.people.com.cn/BIG5/116076/433110/433111/",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202007/t20200708_470703.html",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202007/t20200709_470963.html",
    ],
    verificationBasis: "secondary_index_plus_authoritative_media_and_official_paper_identity_check",
    pageKind: "secondary_annual_index",
  },
  eol2021: {
    publisher: "中国教育在线·掌上高考",
    canonicalSource: "中国教育在线2021年高考真题及答案汇总",
    canonicalUrl: eol2021,
    crossCheckUrls: [
      "https://gaokao.neea.edu.cn/html1/category/21123/683-1.htm",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202106/t20210608_536476.html",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202106/t20210611_537474.html",
    ],
    verificationBasis: "secondary_index_plus_official_paper_identity_check",
    pageKind: "secondary_annual_index",
  },
  eol2022: {
    publisher: "中国教育在线·掌上高考",
    canonicalSource: "中国教育在线2022年高考真题及答案汇总",
    canonicalUrl: eol2022,
    crossCheckUrls: [
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202206/t20220608_635595.html",
      "https://edu.people.com.cn/n1/2022/0607/c1053-32440586.html",
    ],
    verificationBasis: "secondary_index_plus_official_and_authoritative_media_identity_check",
    pageKind: "secondary_annual_index",
  },
  eol2023: {
    publisher: "中国教育在线·掌上高考",
    canonicalSource: "中国教育在线2023年高考真题及答案汇总",
    canonicalUrl: eol2023,
    crossCheckUrls: [
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202306/t20230608_1063303.html",
      "https://edu.people.com.cn/n1/2023/0607/c1006-40008313.html",
      "https://www.zhanjiang.gov.cn/zhjedu/gkmlpt/content/1/1809/post_1809272.html",
    ],
    verificationBasis: "secondary_index_plus_official_analysis_and_authorized_publication_identity_check",
    pageKind: "secondary_annual_index",
  },
  eol2024: {
    publisher: "中国教育在线·掌上高考",
    canonicalSource: "中国教育在线2024年高考真题及答案汇总",
    canonicalUrl: eol2024,
    crossCheckUrls: [
      "https://fx.xwapp.moe.gov.cn/article/202406/6662b2a3813bc8035af97f50.html",
      "https://dxs.moe.gov.cn/zx/a/jj/240611/1888175.shtml",
      "https://edu.people.com.cn/n1/2024/0608/c1006-40253175.html",
    ],
    verificationBasis: "secondary_index_plus_official_and_authoritative_media_identity_check",
    pageKind: "secondary_annual_index",
  },
};

const records = [];

function addRecord({
  year,
  familyKey,
  subject,
  source,
  canonicalUrl,
  canonicalSource,
  crossCheckUrls,
  publishedAt,
  verificationBasis,
  pageKind,
}) {
  const family = families[familyKey];
  const actualCanonicalUrl = canonicalUrl ?? source.canonicalUrl;
  const actualCanonicalSource = canonicalSource ?? source.canonicalSource;
  const actualCrossChecks = crossCheckUrls ?? source.crossCheckUrls;
  const actualPublisher = source.publisher;
  const actualBasis = verificationBasis ?? source.verificationBasis;
  const actualPageKind = pageKind ?? source.pageKind;
  if (!family) throw new Error(`Unknown family: ${familyKey}`);
  if (!subjectLabels[subject]) throw new Error(`Unknown subject: ${subject}`);
  if (!Array.isArray(actualCrossChecks) || actualCrossChecks.length === 0) {
    throw new Error(`Cross-check URLs are required: ${year}/${familyKey}/${subject}`);
  }

  records.push({
    id: `gaokao-secondary-${year}-${familyKey}-${subject}`,
    track: "gaokao",
    program: "gaokao_secondary_verified",
    year,
    region_code: family.regionCode,
    institution_code: null,
    subject,
    stage: "gaokao",
    artifact_type: "paper_and_reference_answer",
    title: `${year}年高考${family.label}${subjectLabels[subject]}真题与公开参考答案（二次核验）`,
    publisher: actualPublisher,
    official_url: actualCanonicalUrl,
    download_url: null,
    published_at: publishedAt ?? source.publishedAt ?? null,
    access_status: "public_page_only",
    rights_status: "permission_required",
    provenance_level: "secondary_verified",
    collection_status: "verified_link",
    local_path: null,
    mime_type: null,
    byte_size: null,
    sha256: null,
    retrieved_at: retrievedAt,
    missing_reason: null,
    paper_family: familyKey,
    paper_family_label: family.label,
    canonical_source: actualCanonicalSource,
    canonical_url: actualCanonicalUrl,
    cross_check_urls: [...new Set(actualCrossChecks)],
    cross_check_status: "verified",
    verification_basis: actualBasis,
    source_tier: "secondary_verified",
    page_kind: actualPageKind,
    content_scope: "paper_and_public_reference_answer",
    answer_presence: "public_reference_answer_linked",
    answer_authority: "public_reference_answer_not_official_marking_scheme",
    archive_policy: "not_archived_copyright_permission_required",
    public_api_policy: "metadata_only_no_original_text",
    official_manifest_status_unchanged: true,
    entity_acquisition_status: "not_attempted",
    entity_attempted_at: null,
    entity_source_urls: [],
    entity_missing_reason: "尚未执行实体采集",
    notes:
      "独立二次核验层，仅登记来源页元数据与交叉核验链接；不镜像或公开原文，不包含内部评分细则，且不改变 official 清单中的 unavailable 事实。",
  });
}

function addBundle({ year, familyKey, subjects, source, ...overrides }) {
  for (const subject of subjects) addRecord({ year, familyKey, subject, source, ...overrides });
}

// 2017：只收中央权威媒体公开的两项明确条目。
addRecord({
  year: 2017,
  familyKey: "beijing",
  subject: "english",
  source: {
    publisher: "人民网教育频道",
    canonicalSource: "人民网2017年北京高考英语试题及参考答案",
    canonicalUrl: "https://edu.people.com.cn/n1/2017/0612/c116077-29333608.html",
    crossCheckUrls: ["https://www.neea.edu.cn/xhtml1/report/17061/4762-1.htm"],
    publishedAt: "2017-06-12",
    verificationBasis: "authoritative_central_media_item_plus_official_annual_identity_check",
    pageKind: "authoritative_item_page",
  },
});

function addBundleMissing({ year, familyKey, subjects, source }) {
  for (const subject of subjects) {
    if (records.some((record) => record.year === year && record.paper_family === familyKey && record.subject === subject)) continue;
    addRecord({ year, familyKey, subject, source });
  }
}

for (const familyKey of ["national_i", "national_ii", "national_iii"]) {
  addBundleMissing({ year: 2017, familyKey, subjects: oldSix, source: sources.people2017 });
}
addBundleMissing({ year: 2017, familyKey: "beijing", subjects: oldSix, source: sources.people2017 });
addBundleMissing({ year: 2017, familyKey: "tianjin", subjects: oldSix, source: sources.people2017 });
addBundleMissing({ year: 2017, familyKey: "shanghai", subjects: newNine, source: sources.people2017 });
addBundleMissing({
  year: 2017,
  familyKey: "jiangsu",
  subjects: newNine.filter((subject) => subject !== "politics"),
  source: sources.people2017,
});
addBundleMissing({ year: 2017, familyKey: "zhejiang", subjects: [...newNine, "technology"], source: sources.people2017 });
addBundleMissing({ year: 2017, familyKey: "shandong", subjects: ["chinese", "mathematics"], source: sources.people2017 });
addBundleMissing({
  year: 2017,
  familyKey: "hainan",
  subjects: ["physics", "politics", "chemistry", "history", "biology", "geography"],
  source: sources.people2017,
});
addRecord({
  year: 2017,
  familyKey: "jiangsu",
  subject: "politics",
  source: {
    publisher: "人民网教育频道",
    canonicalSource: "人民网2017年江苏高考政治试题及参考答案",
    canonicalUrl: "https://edu.people.com.cn/n1/2017/0612/c116077-29334087.html",
    crossCheckUrls: ["https://www.neea.edu.cn/xhtml1/report/17061/4762-1.htm"],
    publishedAt: "2017-06-12",
    verificationBasis: "authoritative_central_media_item_plus_official_annual_identity_check",
    pageKind: "authoritative_item_page",
  },
});

for (const familyKey of ["national_i", "national_ii", "national_iii"]) {
  addBundle({ year: 2018, familyKey, subjects: oldSix, source: sources.people2018 });
  addBundle({ year: 2019, familyKey, subjects: oldSix, source: sources.people2019 });
}
for (const familyKey of ["beijing", "tianjin"]) {
  addBundle({ year: 2018, familyKey, subjects: oldSix, source: sources.people2018 });
  addBundle({ year: 2019, familyKey, subjects: oldSix, source: sources.people2019 });
}
addBundle({ year: 2018, familyKey: "shanghai", subjects: shanghaiOldFour, source: sources.people2018 });
addBundle({ year: 2019, familyKey: "shanghai", subjects: shanghaiOldFour, source: sources.people2019 });

for (const familyKey of ["national_i", "national_ii", "national_iii"]) {
  addBundle({ year: 2020, familyKey, subjects: oldSix, source: sources.eol2020 });
}
addBundle({ year: 2020, familyKey: "new_gaokao_i", subjects: commonThree, source: sources.eol2020 });
addBundle({ year: 2020, familyKey: "new_gaokao_ii", subjects: ["chinese", "english"], source: sources.eol2020 });
addBundle({ year: 2020, familyKey: "tianjin", subjects: newNine, source: sources.eol2020 });

for (const year of [2021, 2022]) {
  const source = sources[`eol${year}`];
  for (const familyKey of ["national_a", "national_b"]) {
    addBundle({ year, familyKey, subjects: oldSix, source });
  }
  for (const familyKey of ["new_gaokao_i", "new_gaokao_ii"]) {
    addBundle({ year, familyKey, subjects: commonThree, source });
  }
}
addBundle({
  year: 2021,
  familyKey: "beijing",
  subjects: newNine.filter((subject) => subject !== "chemistry"),
  source: sources.eol2021,
  crossCheckUrls: [
    ...sources.eol2021.crossCheckUrls,
    "https://edu.people.com.cn/n1/2021/0607/c1006-32124484.html",
    "https://news.bjd.com.cn/tech/2021/06/07/103854t133.html",
    "https://xinwen.bjd.com.cn/content/s60bf7c94e4b09695306fd7c7.html",
  ],
});
addBundle({
  year: 2021,
  familyKey: "tianjin",
  subjects: newNine.filter((subject) => subject !== "mathematics"),
  source: sources.eol2021,
  crossCheckUrls: [
    ...sources.eol2021.crossCheckUrls,
    "https://gaokao.chsi.com.cn/gkxx/zc/ss/202103/20210319/2039711570.html",
  ],
});
for (const familyKey of ["beijing", "tianjin"]) {
  addBundle({ year: 2022, familyKey, subjects: newNine, source: sources.eol2022 });
}

for (const familyKey of ["national_a", "national_b"]) {
  addBundle({ year: 2023, familyKey, subjects: oldSix, source: sources.eol2023 });
}
for (const familyKey of ["new_curriculum_i", "new_curriculum_ii"]) {
  addBundle({ year: 2023, familyKey, subjects: commonThree, source: sources.eol2023 });
}
addBundle({
  year: 2023,
  familyKey: "new_curriculum_integrated",
  subjects: ["humanities_comprehensive", "science_comprehensive"],
  source: sources.eol2023,
});
for (const familyKey of ["beijing", "tianjin"]) {
  addBundle({ year: 2023, familyKey, subjects: newNine, source: sources.eol2023 });
}

addBundle({ year: 2024, familyKey: "national_a", subjects: oldSix, source: sources.eol2024 });
for (const familyKey of ["new_curriculum_i", "new_curriculum_ii"]) {
  addBundle({ year: 2024, familyKey, subjects: commonThree, source: sources.eol2024 });
}
addBundle({
  year: 2024,
  familyKey: "new_curriculum_integrated",
  subjects: ["humanities_comprehensive", "science_comprehensive"],
  source: sources.eol2024,
});
for (const familyKey of ["beijing", "tianjin"]) {
  addBundle({ year: 2024, familyKey, subjects: newNine, source: sources.eol2024 });
}
addBundle({
  year: 2024,
  familyKey: "shanghai",
  subjects: ["mathematics", "geography", "history", "physics", "chemistry"],
  source: sources.eol2024,
  crossCheckUrls: [
    ...sources.eol2024.crossCheckUrls,
    "https://www.shmeea.edu.cn/page/08000/20230608/17598.html",
  ],
});

const source2025 = {
  publisher: "中国教育在线·掌上高考",
  canonicalSource: "中国教育在线2025年高考真题及答案页面",
  canonicalUrl: eol2025,
  crossCheckUrls: ["https://edu.people.com.cn/n1/2025/0624/c1006-40507485.html"],
  verificationBasis: "secondary_item_or_index_plus_official_or_authoritative_media_identity_check",
  pageKind: "secondary_item_page",
};
const rows2025 = [
  ["national_1", "english", eol2025, ["https://www.zjzs.net/art/2025/6/9/art_31_11269.html"]],
  ["national_1", "mathematics", "https://gaokao.eol.cn/shiti/sx/202506/t20250608_2673374.shtml", ["https://www.zjzs.net/art/2025/6/7/art_31_11264.html", "https://edu.people.com.cn/n1/2025/0609/c1006-40496688.html"]],
  ["national_2", "chinese", "https://gaokao.eol.cn/shiti/yw/202506/t20250612_2674255.shtml", ["https://edu.people.com.cn/n1/2025/0624/c1006-40507485.html"]],
  ["national_2", "mathematics", "https://gaokao.eol.cn/shiti/sx/202506/t20250609_2673482.shtml", ["https://edu.people.com.cn/n1/2025/0609/c1006-40496688.html"]],
  ["beijing", "mathematics", "https://gaokao.eol.cn/shiti/sx/202506/t20250612_2674359.shtml", ["https://bj.people.com.cn/n2/2025/0608/c14540-41253033.html"]],
  ["tianjin", "mathematics", "https://gaokao.eol.cn/shiti/sx/202506/t20250610_2673772.shtml", ["https://epaper.tianjinwe.com/tjrb/h5/html5/2025-06/08/content_143082_2264044.htm"]],
  ["shanghai", "mathematics", "https://gaokao.eol.cn/shiti/sx/202506/t20250608_2673338.shtml", ["https://www.shmeea.edu.cn/page/02200/20250608/19462.html"]],
  ["shanghai", "chemistry", eol2025, ["https://www.shmeea.edu.cn/page/02100/20250506/19304.html"]],
  ["shanghai", "geography", eol2025, ["https://www.shmeea.edu.cn/page/02100/20250506/19308.html"]],
];
for (const [familyKey, subject, canonicalUrl, crossCheckUrls] of rows2025) {
  addRecord({
    year: 2025,
    familyKey,
    subject,
    source: source2025,
    canonicalUrl,
    canonicalSource: `${source2025.canonicalSource}（${families[familyKey].label}${subjectLabels[subject]}）`,
    crossCheckUrls,
    publishedAt: "2025-06",
  });
}

const source2026 = {
  publisher: "中国教育在线·掌上高考",
  canonicalSource: "中国教育在线2026年高考真题及答案页面",
  crossCheckUrls: [],
  verificationBasis: "secondary_item_plus_official_or_authoritative_media_identity_check",
  pageKind: "secondary_item_page",
};
const rows2026 = [
  ["national_1", "chinese", "https://gaokao.eol.cn/shiti/yw/202606/t20260607_2742124.shtml", ["https://edu.people.com.cn/n1/2026/0607/c1006-40735381.html"]],
  ["national_1", "mathematics", "https://gaokao.eol.cn/shiti/zhenti/202606/t20260608_2742417.shtml", ["https://edu.people.com.cn/BIG5/n1/2026/0607/c1006-40735399.html"]],
  ["national_2", "chinese", "https://gaokao.eol.cn/shiti/yw/202606/t20260607_2742126_3.shtml", ["https://edu.people.com.cn/n1/2026/0607/c1006-40735381.html"]],
  ["national_2", "mathematics", "https://gaokao.eol.cn/shiti/zhenti/202606/t20260608_2742412.shtml", ["https://edu.people.com.cn/BIG5/n1/2026/0607/c1006-40735399.html"]],
  ["shanghai", "mathematics", "https://gaokao.eol.cn/shiti/sx/202606/t20260608_2742574.shtml", ["https://www.shedunews.sh.cn/zhaokao/con/2026-06/08/content_31466.html", "https://www.shobserver.cn/wx/detail.do?id=1125935"]],
  ["shanghai", "chemistry", "https://gaokao.eol.cn/shiti/hx/202606/t20260608_2742578.shtml", ["https://www.shobserver.com/sgh/detail?id=1745287", "https://www.shmeea.edu.cn/page/02100/20260427/20195.html"]],
];
for (const [familyKey, subject, canonicalUrl, crossCheckUrls] of rows2026) {
  addRecord({
    year: 2026,
    familyKey,
    subject,
    source: source2026,
    canonicalUrl,
    canonicalSource: `${source2026.canonicalSource}（${families[familyKey].label}${subjectLabels[subject]}）`,
    crossCheckUrls: [
      ...crossCheckUrls,
      "https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260608_1439853.html",
    ],
    publishedAt: "2026-06",
  });
}

const acquisitionOverlayFields = new Set([
  "collection_status", "download_url", "local_path", "mime_type", "byte_size", "sha256", "retrieved_at",
  "missing_reason", "extraction_status", "archive_entry_count", "archive_index_path",
  "entity_acquisition_status", "entity_attempted_at", "entity_source_urls", "entity_missing_reason",
  "entity_bundle_format", "entity_asset_count", "entity_page_count", "entity_bundle_sha256",
  "partial_bundle_path", "partial_bundle_sha256", "partial_bundle_bytes", "partial_archive_entry_count",
  "partial_asset_count", "partial_page_count", "partial_evidence_scope",
  "completeness_review",
  "discovery_index_url", "discovered_paper_urls", "discovered_answer_urls", "archive_policy",
  "public_api_policy", "notes",
]);
if (existsSync(receiptPath)) {
  const receipts = readFileSync(receiptPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${path.relative(workspaceRoot, receiptPath)}:${index + 1} JSON无效：${error.message}`);
      }
    });
  const recordsById = new Map(records.map((record) => [record.id, record]));
  for (const receipt of receipts) {
    const record = recordsById.get(receipt.id);
    if (!record) throw new Error(`实体采集回执包含未知ID：${receipt.id}`);
    for (const [field, value] of Object.entries(receipt)) {
      if (acquisitionOverlayFields.has(field)) record[field] = value;
    }
  }
}

records.sort((a, b) =>
  a.year - b.year ||
  a.region_code.localeCompare(b.region_code) ||
  a.paper_family.localeCompare(b.paper_family) ||
  a.subject.localeCompare(b.subject),
);

const duplicateIds = records
  .map((record) => record.id)
  .filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicateIds.length > 0) throw new Error(`Duplicate ids: ${duplicateIds.join(", ")}`);
if (records.length !== 326) throw new Error(`Expected 326 records, generated ${records.length}`);

function countBy(field) {
  const counts = new Map();
  for (const record of records) counts.set(record[field], (counts.get(record[field]) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => String(a).localeCompare(String(b), "zh-CN", { numeric: true }));
}

function renderCountTable(heading, field, label = (value) => value) {
  const rows = countBy(field);
  return [
    `## ${heading}`,
    "",
    "| 分类 | 条目数 |",
    "|---|---:|",
    ...rows.map(([value, count]) => `| ${label(value)} | ${count} |`),
    "",
  ].join("\n");
}

const downloadedRecords = records.filter((record) => record.collection_status === "downloaded");
const linkedRecords = records.filter((record) => record.collection_status === "verified_link");
const entityNotAcquiredRecords = records.filter((record) => record.entity_acquisition_status === "not_acquired");
const entityPartialRecords = records.filter((record) => record.entity_acquisition_status === "partial_evidence");
const entityUnresolvedRecords = [...entityNotAcquiredRecords, ...entityPartialRecords];
const downloadedBytes = downloadedRecords.reduce((total, record) => total + (record.byte_size ?? 0), 0);
const failureReasonCounts = new Map();
for (const record of entityUnresolvedRecords) {
  const code = String(record.entity_missing_reason ?? "unknown").split(":", 1)[0];
  failureReasonCounts.set(code, (failureReasonCounts.get(code) ?? 0) + 1);
}

const report = [
  "# 高考真题与公开参考答案：二次核验采集报告",
  "",
  `生成时间：${retrievedAt}  `,
  "采集窗口：2017—2026（2026 为截至 2026-07-19 的阶段性快照）  ",
  "清单：`data/foundation/manifests/gaokao.secondary-verified.jsonl`",
  "",
  "## 结论",
  "",
  `- 共登记 ${records.length} 条“卷种 × 科目 × 年份”二次核验记录；链接层均声称同时提供试卷与公开参考答案，实体完整性另按本报告状态判定。`,
  `- 实体采集结果：${downloadedRecords.length} 条为 \`downloaded\`，${linkedRecords.length} 条仍为 \`verified_link\`；已归档 ${(downloadedBytes / 1024 / 1024).toFixed(2)} MiB。`,
  `- ${entityNotAcquiredRecords.length} 条已尝试但未取得实体，${entityPartialRecords.length} 条仅取得不完整证据；逐项原因写入 \`entity_missing_reason\`，未尝试记录 ${records.filter((record) => record.entity_acquisition_status === "not_attempted").length} 条。`,
  "- 下载实体仅保存在私有学术归档中；`rights_status=permission_required` 不因下载而改变，公开 API 仍只能使用元数据和来源链接。",
  "- 本清单与 `gaokao.official.jsonl` 严格分层；`official_url` 仅为兼容现有 schema 的来源页字段，不表示该页面是政府官网。每条另有 `canonical_source`、`canonical_url` 和 `cross_check_urls`。",
  "- 每条记录都保留 `official_manifest_status_unchanged=true`；二次来源绝不覆盖 official 清单中的 `unavailable` 事实。",
  "",
  "## 核验规则",
  "",
  "1. 中央权威媒体的明确真题与答案汇总/单题页可作为权威来源；仍尽量增加独立索引或考试主管部门的卷名与科目核验。",
  "2. 中国教育在线来源必须同时有教育部、教育部教育考试院、省级考试院或权威媒体页面核对年份、卷种或科目身份。",
  "3. 仅收录页面明确同时链接真题和公开参考答案的槽位；仅有试卷、仅有解析、答案缺失的槽位不登记。",
  "4. 公开参考答案不等于内部评分细则或阅卷尺度；本层不宣称答案为官方评分标准。",
  "",
  "## 明确排除",
  "",
  "- 网盘、夸克盘及其他需要转存的分享链接。",
  "- 培训机构回忆题、考后估分答案、模拟卷、适应性测试。",
  "- 泄露或来源不明的评分细则、阅卷口径与内部材料。",
  "- 页面中没有公开参考答案链接的试卷槽位。",
  "",
  renderCountTable("按年份", "year"),
  renderCountTable("按卷种", "paper_family", (value) => families[value]?.label ?? value),
  renderCountTable("按科目", "subject", (value) => subjectLabels[value] ?? value),
  renderCountTable("按发布方", "publisher"),
  "## 实体采集失败原因",
  "",
  "| 原因代码 | 条目数 |",
  "|---|---:|",
  ...[...failureReasonCounts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([reason, count]) => `| ${reason} | ${count} |`),
  "",
  "## 覆盖边界",
  "",
  "- 2017 已补入人民网年度索引明确列出的卷种与科目；2025、2026 仍为严格证据阈值下的部分覆盖，不以数量补齐未知槽位。",
  "- 2020—2024 的上海卷、北京卷或天津卷若汇总页缺试卷或缺答案，即使互联网上存在转载，也不登记。",
  "- 缺失只说明本轮二次核验未达到纳入阈值，不修改官方层状态，也不证明材料绝对不存在。",
  "- 2026 年仍可能出现后续补充；未来增量必须沿用同一交叉核验与版权边界。",
  "",
  "## 主要证据入口",
  "",
  `- 2017 人民网汇总：${people2017}`,
  `- 2018 人民网汇总：${people2018}`,
  `- 2019 人民网汇总：${people2019}`,
  `- 2020 中国教育在线汇总：${eol2020}`,
  `- 2021 中国教育在线汇总：${eol2021}`,
  `- 2022 中国教育在线汇总：${eol2022}`,
  `- 2023 中国教育在线汇总：${eol2023}`,
  `- 2024 中国教育在线汇总：${eol2024}`,
  `- 2025 中国教育在线汇总：${eol2025}`,
  "- 2026 使用条目级页面；每条均在 manifest 中保存对应权威媒体或主管部门交叉核验链接。",
  "",
  "## 合规与产品接入",
  "",
  "- 数据库可读取卷种、年份、地区、科目、发布方、核验等级、实体校验状态与来源链接；不得通过公开接口返回试题、答案、私有路径或归档文件。",
  "- 若未来获得明确再发布许可，应新建授权状态和私有归档记录，不应原地把本层 `permission_required` 改成可公开。",
  "- 评分标准与阅卷尺度应继续由官方基础层的公开制度材料建模，不把公开参考答案冒充评分细则。",
  "",
].join("\n");

mkdirSync(path.dirname(manifestPath), { recursive: true });
mkdirSync(path.dirname(reportPath), { recursive: true });
writeFileSync(manifestPath, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
writeFileSync(reportPath, report, "utf8");

console.log(`Wrote ${records.length} records to ${path.relative(workspaceRoot, manifestPath)}`);
console.log(`Wrote report to ${path.relative(workspaceRoot, reportPath)}`);
