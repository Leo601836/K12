import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mappingPath = path.join(
  workspaceRoot,
  "data",
  "foundation",
  "mappings",
  "gaokao-paper-assignments.jsonl",
);
const reportPath = path.join(
  workspaceRoot,
  "reports",
  "foundation",
  "gaokao-paper-assignments.md",
);
const generatedAt = "2026-07-19T21:44:00+08:00";

const provinces = [
  ["CN-11", "北京"],
  ["CN-12", "天津"],
  ["CN-13", "河北"],
  ["CN-14", "山西"],
  ["CN-15", "内蒙古"],
  ["CN-21", "辽宁"],
  ["CN-22", "吉林"],
  ["CN-23", "黑龙江"],
  ["CN-31", "上海"],
  ["CN-32", "江苏"],
  ["CN-33", "浙江"],
  ["CN-34", "安徽"],
  ["CN-35", "福建"],
  ["CN-36", "江西"],
  ["CN-37", "山东"],
  ["CN-41", "河南"],
  ["CN-42", "湖北"],
  ["CN-43", "湖南"],
  ["CN-44", "广东"],
  ["CN-45", "广西"],
  ["CN-46", "海南"],
  ["CN-50", "重庆"],
  ["CN-51", "四川"],
  ["CN-52", "贵州"],
  ["CN-53", "云南"],
  ["CN-54", "西藏"],
  ["CN-61", "陕西"],
  ["CN-62", "甘肃"],
  ["CN-63", "青海"],
  ["CN-64", "宁夏"],
  ["CN-65", "新疆"],
].map(([code, name]) => ({ code, name }));

const codeByName = Object.fromEntries(provinces.map(({ code, name }) => [name, code]));
const nameByCode = Object.fromEntries(provinces.map(({ code, name }) => [code, name]));

const familyLabels = {
  national_i: "全国卷I",
  national_ii: "全国卷II",
  national_iii: "全国卷III",
  new_gaokao_i: "新高考全国I卷",
  new_gaokao_ii: "新高考全国II卷",
  national_a: "全国甲卷",
  national_b: "全国乙卷",
  new_curriculum_i: "新课标I卷",
  new_curriculum_ii: "新课标II卷",
  new_curriculum_integrated: "新课标文理综合卷",
  national_1: "全国一卷",
  national_2: "全国二卷",
  national_comprehensive: "全国文理综合卷",
  provincial_selection: "省级或经省级授权的选择性考试卷",
  beijing: "北京卷",
  tianjin: "天津卷",
  shanghai: "上海卷",
  jiangsu: "江苏卷",
  zhejiang: "浙江卷",
  shandong: "山东卷",
  hainan: "海南卷",
  guangdong_english_listening_speaking: "广东英语听说考试卷",
  unknown: "未知",
};

const sources = {
  2017: {
    url: "https://gaokao.eol.cn/shan_dong/dongtai/201706/t20170607_1522994.shtml",
    title: "中国教育在线：2017年各省市高考用卷",
    crossChecks: [
      "https://edu.people.com.cn/n1/2017/0607/c1053-29323991.html",
      "https://gaokao.chsi.com.cn/gkxx/zybk/zyybk/201606/20160602/1536091609.html",
      "https://gaokao.chsi.com.cn/gkxx/zc/ss/201703/20170327/1593258750-8.html",
      "https://gaokao.chsi.com.cn/gkxx/zc/ss/201706/20170607/1609428408-3.html",
    ],
  },
  2018: {
    url: "https://edu.people.com.cn/n1/2018/0608/c1053-30046807.html",
    title: "人民网：2018年全国各地高考试题及参考答案汇总",
    crossChecks: [
      "https://www.eol.cn/e_html/gk/gkst/2018st.shtml",
      "https://gaokao.eol.cn/news/201806/t20180608_1606682.shtml",
      "https://edu.people.com.cn/n1/2018/0612/c367001-30052638.html",
    ],
  },
  2019: {
    url: "https://www.eol.cn/e_html/gk/gkst/2019.shtml",
    title: "中国教育在线：2019年高考真题及适用地区",
    crossChecks: ["https://edu.people.com.cn/n1/2019/0608/c116076-31125588.html"],
  },
  2020: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2020st.shtml",
    title: "中国教育在线：2020年高考真题及适用地区",
    crossChecks: [
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202007/t20200708_470703.html",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202007/t20200709_470963.html",
    ],
  },
  2021: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2021st.shtml",
    title: "中国教育在线：2021年高考真题及适用地区",
    crossChecks: [
      "https://gaokao.neea.edu.cn/html1/category/21123/683-1.htm",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202012/t20201231_508263.html",
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202106/t20210608_536476.html",
    ],
  },
  2022: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2022st.shtml",
    title: "中国教育在线：2022年高考真题及适用地区",
    crossChecks: [
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202206/t20220608_635595.html",
      "https://edu.people.com.cn/n1/2022/0607/c1053-32440586.html",
    ],
  },
  2023: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2023st.shtml",
    title: "中国教育在线：2023年高考真题、适用地区与过渡卷",
    crossChecks: [
      "https://www.moe.gov.cn/jyb_xwfb/s5147/202306/t20230608_1063303.html",
      "https://dxs.moe.gov.cn/zx/a/jj/230608/1843040.shtml",
    ],
  },
  2024: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2024st.shtml",
    title: "中国教育在线：2024年高考真题及分科适用地区",
    crossChecks: [
      "https://gaokao.eol.cn/news/202406/t20240607_2615074.shtml",
      "https://fx.xwapp.moe.gov.cn/article/202406/6662b2a3813bc8035af97f50.html",
      "https://edu.people.com.cn/n1/2024/0608/c1006-40253175.html",
    ],
  },
  2025: {
    url: "https://gaokao.eol.cn/e_html/gk/gkst/2025st.shtml",
    title: "中国教育在线：2025年全国一卷、全国二卷适用地区",
    crossChecks: [
      "https://www.moe.gov.cn/fbh/live/2022/54835/mtbd/202209/t20220915_661438.html",
      "https://edu.people.com.cn/n1/2025/0606/c1006-40495759.html",
      "https://edu.people.com.cn/n1/2025/0609/c1006-40496699.html",
    ],
  },
  2026: {
    url: "https://www.eol.cn/e_html/gk/gkst/index.shtml",
    title: "中国教育在线：2026年全国一卷、全国二卷适用地区",
    crossChecks: [
      "https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260608_1439853.html",
      "https://edu.people.com.cn/n1/2026/0607/c1006-40735381.html",
    ],
  },
};

const historicalSourceGap = {
  url: "https://gjzwfw.www.gov.cn/col/col1491/",
  title: "国家政务服务平台：各省教育考试机构官方入口目录（2012—2016历史卷型待逐省核验）",
  crossChecks: [
    "https://www.moe.gov.cn/srcsite/zsdwxxgk/201205/t20120504_135374.html",
  ],
};

const scopes = {
  oldAll: "chinese_mathematics_english_humanities_comprehensive_science_comprehensive",
  newCommon: "chinese_mathematics_english",
  newSelection: "physics_history_chemistry_biology_politics_geography",
  zhejiangSelection: "physics_history_chemistry_biology_politics_geography_technology",
  selfAll: "chinese_mathematics_english_and_local_exam_subjects",
  gdOldWritten: "chinese_mathematics_english_written_humanities_comprehensive_science_comprehensive",
  gdNewWritten: "chinese_mathematics_english_written",
  gdAudio: "english_listening_speaking",
  comprehensive: "humanities_comprehensive_science_comprehensive",
};

const records = [];

function add({
  year,
  region,
  subjectScope,
  paperFamily,
  source = sources[year],
  provenanceLevel = "secondary_verified",
  verificationStatus = "verified",
  missingReason = null,
  evidenceNote = null,
  crossCheckUrls = source?.crossChecks ?? [],
}) {
  const regionCode = region.startsWith("CN-") ? region : codeByName[region];
  if (!regionCode) throw new Error(`Unknown region: ${region}`);
  if (!familyLabels[paperFamily]) throw new Error(`Unknown paper family: ${paperFamily}`);
  if (!source?.url) throw new Error(`Missing source: ${year}/${region}/${subjectScope}`);
  const scopeSlug = subjectScope.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  records.push({
    id: `gaokao-paper-assignment-${year}-${regionCode.toLowerCase()}-${scopeSlug}`,
    year,
    region_code: regionCode,
    region_name: nameByCode[regionCode],
    subject_scope: subjectScope,
    paper_family: paperFamily,
    paper_family_label: familyLabels[paperFamily],
    source_url: source.url,
    source_title: source.title,
    cross_check_urls: [...new Set(crossCheckUrls)],
    provenance_level: provenanceLevel,
    verification_status: verificationStatus,
    missing_reason: missingReason,
    evidence_note: evidenceNote,
    foreign_language_scope:
      subjectScope.includes("english")
        ? "本行外语范围仅指英语；不从英语卷种外推日语、俄语、德语、法语或西班牙语。"
        : null,
    snapshot_at: generatedAt,
  });
}

function addOldGroup(year, regions, paperFamily, options = {}) {
  for (const region of regions) {
    add({ year, region, subjectScope: scopes.oldAll, paperFamily, ...options });
  }
}

function addSelfGroup(year, regions) {
  const familyByRegion = {
    北京: "beijing",
    天津: "tianjin",
    上海: "shanghai",
    江苏: "jiangsu",
    浙江: "zhejiang",
  };
  for (const region of regions) {
    add({
      year,
      region,
      subjectScope: scopes.selfAll,
      paperFamily: familyByRegion[region],
      evidenceNote: "语文、数学、英语及本地高考/选考科目按当年本省市命题体系登记。",
    });
  }
}

function addNewGroup(year, regions, paperFamily) {
  for (const region of regions) {
    add({
      year,
      region,
      subjectScope: scopes.newCommon,
      paperFamily,
      evidenceNote: "语文、数学、英语使用对应全国卷。",
    });
    add({
      year,
      region,
      subjectScope: region === "浙江" ? scopes.zhejiangSelection : scopes.newSelection,
      paperFamily: "provincial_selection",
      evidenceNote: "选择性考试科目由省级考试机构命题，或由省级考试机构采用经授权的联合命题卷。",
    });
  }
}

function addGuangdong(year, paperFamily, newMode) {
  add({
    year,
    region: "广东",
    subjectScope: newMode ? scopes.gdNewWritten : scopes.gdOldWritten,
    paperFamily,
    evidenceNote: "英语全国卷听力部分不计入该行；广东另行组织英语听说考试。",
  });
  if (newMode) {
    add({
      year,
      region: "广东",
      subjectScope: scopes.newSelection,
      paperFamily: "provincial_selection",
      evidenceNote: "物理、历史及再选科目按广东省选择性考试命题体系登记。",
    });
  }
  add({
    year,
    region: "广东",
    subjectScope: scopes.gdAudio,
    paperFamily: "guangdong_english_listening_speaking",
    evidenceNote: "广东英语听说考试单独组织、单独命题。",
  });
}

// 2012—2016：当前证据不足以逐省、逐科可靠还原卷型，只登记显式历史缺口。
// 不从2017年的卷种分布、作文题名或第三方题库反向推断。
for (let year = 2012; year <= 2016; year += 1) {
  for (const { code } of provinces) {
    add({
      year,
      region: code,
      subjectScope: "all_gaokao_subjects",
      paperFamily: "unknown",
      source: historicalSourceGap,
      provenanceLevel: "official_primary",
      verificationStatus: "historical_source_gap",
      missingReason: "截至当前一手来源核验，尚未取得足以逐省、逐科确认2012—2016年卷型的稳定历史证据；禁止用2017年及以后卷型倒推。",
      evidenceNote: "仅登记历史来源缺口；paper_family=unknown，不表示当年没有试卷，也不表示各省使用相同卷种。",
    });
  }
}

// 2017：山东、海南均存在明确的科目级拆分。
addSelfGroup(2017, ["北京", "天津", "上海", "江苏", "浙江"]);
addOldGroup(2017, ["河北", "山西", "安徽", "福建", "江西", "河南", "湖北", "湖南"], "national_i");
addGuangdong(2017, "national_i", false);
add({ year: 2017, region: "山东", subjectScope: "chinese_mathematics", paperFamily: "shandong", evidenceNote: "2017年山东语文、数学仍为本省命题。" });
add({ year: 2017, region: "山东", subjectScope: "english_humanities_comprehensive_science_comprehensive", paperFamily: "national_i", evidenceNote: "2017年山东外语、文综、理综由教育部命题并采用全国卷I。" });
add({ year: 2017, region: "海南", subjectScope: scopes.newCommon, paperFamily: "national_ii", evidenceNote: "海南语文、数学、英语采用全国卷II。" });
add({ year: 2017, region: "海南", subjectScope: scopes.newSelection, paperFamily: "hainan", evidenceNote: "海南政治、历史、地理、物理、化学、生物自主命题。" });
addOldGroup(2017, ["内蒙古", "辽宁", "吉林", "黑龙江", "重庆", "西藏", "陕西", "甘肃", "青海", "宁夏", "新疆"], "national_ii");
addOldGroup(2017, ["广西", "四川", "贵州", "云南"], "national_iii");

// 2018、2019：山东已全科使用全国卷I；海南仍为语数英全国II、其余本省命题。
for (const year of [2018, 2019]) {
  addSelfGroup(year, ["北京", "天津", "上海", "江苏", "浙江"]);
  addOldGroup(year, ["河北", "山西", "安徽", "福建", "江西", "山东", "河南", "湖北", "湖南"], "national_i");
  addGuangdong(year, "national_i", false);
  addOldGroup(year, ["内蒙古", "辽宁", "吉林", "黑龙江", "重庆", "陕西", "甘肃", "青海", "宁夏", "新疆"], "national_ii");
  addOldGroup(year, ["广西", "四川", "贵州", "云南", "西藏"], "national_iii");
  add({ year, region: "海南", subjectScope: scopes.newCommon, paperFamily: "national_ii", evidenceNote: "海南语文、数学、英语采用全国卷II。" });
  add({ year, region: "海南", subjectScope: scopes.newSelection, paperFamily: "hainan", evidenceNote: "海南六门选考科目自主命题。" });
}

// 2020：山东、海南进入新高考；其余省份必须按2020当年卷种记录。
addSelfGroup(2020, ["北京", "天津", "上海", "江苏", "浙江"]);
addOldGroup(2020, ["河北", "山西", "安徽", "福建", "江西", "河南", "湖北", "湖南"], "national_i");
addGuangdong(2020, "national_i", false);
addOldGroup(2020, ["内蒙古", "辽宁", "吉林", "黑龙江", "重庆", "陕西", "甘肃", "青海", "宁夏", "新疆"], "national_ii");
addOldGroup(2020, ["广西", "四川", "贵州", "云南", "西藏"], "national_iii");
addNewGroup(2020, ["山东"], "new_gaokao_i");
addNewGroup(2020, ["海南"], "new_gaokao_ii");

// 2021、2022：两年来源分别登记，避免只凭相邻年份外推。
for (const year of [2021, 2022]) {
  addSelfGroup(year, ["北京", "天津", "上海", "浙江"]);
  addOldGroup(year, ["广西", "四川", "贵州", "云南", "西藏"], "national_a");
  addOldGroup(year, ["山西", "内蒙古", "吉林", "黑龙江", "安徽", "江西", "河南", "陕西", "甘肃", "青海", "宁夏", "新疆"], "national_b");
  addNewGroup(year, ["河北", "江苏", "福建", "山东", "湖北", "湖南"], "new_gaokao_i");
  addGuangdong(year, "new_gaokao_i", true);
  addNewGroup(year, ["辽宁", "海南", "重庆"], "new_gaokao_ii");
}

// 2023：单独建模，绝不套用2022或2024。五个“新课标老高考”省份按统考三科和综合卷拆开。
addSelfGroup(2023, ["北京", "天津", "上海"]);
addNewGroup(2023, ["河北", "江苏", "浙江", "福建", "山东", "湖北", "湖南"], "new_curriculum_i");
addGuangdong(2023, "new_curriculum_i", true);
addNewGroup(2023, ["辽宁", "海南", "重庆"], "new_curriculum_ii");
for (const region of ["山西", "吉林", "黑龙江", "安徽", "云南"]) {
  add({ year: 2023, region, subjectScope: scopes.newCommon, paperFamily: "new_curriculum_ii", evidenceNote: "2023年统考语文、数学、英语采用新课标II卷。" });
  add({ year: 2023, region, subjectScope: scopes.comprehensive, paperFamily: "new_curriculum_integrated", evidenceNote: "2023年文科综合、理科综合采用新课标综合卷。" });
}
addOldGroup(2023, ["内蒙古", "江西", "河南", "陕西", "甘肃", "青海", "宁夏", "新疆"], "national_b");
addOldGroup(2023, ["广西", "四川", "贵州"], "national_a");
add({
  year: 2023,
  region: "西藏",
  subjectScope: "all_exam_subjects",
  paperFamily: "unknown",
  verificationStatus: "unknown_source_conflict",
  missingReason: "公开来源对2023年西藏语数外和文理综合的卷种拆分存在互相矛盾的表述；在找到可核验的一手分科目录前不选边。",
  evidenceNote: "刻意保留 unknown；不得从2023作文卷名、2024分科规则或相邻省份外推。",
  crossCheckUrls: [
    ...sources[2023].crossChecks,
    "https://gaokao.eol.cn/xi_zang/dongtai/202306/t20230607_2430993.shtml",
  ],
});

// 2024：新高考省份、过渡省份和西藏分科规则均按2024来源单独记录。
addSelfGroup(2024, ["北京", "天津", "上海"]);
addNewGroup(2024, ["河北", "江苏", "浙江", "安徽", "福建", "江西", "山东", "湖北", "湖南"], "new_curriculum_i");
addGuangdong(2024, "new_curriculum_i", true);
addNewGroup(2024, ["辽宁", "吉林", "黑龙江", "广西", "海南", "重庆", "贵州", "甘肃"], "new_curriculum_ii");
add({ year: 2024, region: "河南", subjectScope: scopes.newCommon, paperFamily: "new_curriculum_i", evidenceNote: "2024年河南语数英使用新课标I卷。" });
add({ year: 2024, region: "河南", subjectScope: scopes.comprehensive, paperFamily: "new_curriculum_integrated", evidenceNote: "2024年河南文理综合使用新课标综合卷。" });
for (const region of ["山西", "云南", "新疆"]) {
  add({ year: 2024, region, subjectScope: scopes.newCommon, paperFamily: "new_curriculum_ii", evidenceNote: "2024年语数英使用新课标II卷。" });
  add({ year: 2024, region, subjectScope: scopes.comprehensive, paperFamily: "new_curriculum_integrated", evidenceNote: "2024年文理综合使用新课标综合卷。" });
}
addOldGroup(2024, ["内蒙古", "四川", "陕西", "青海", "宁夏"], "national_a");
add({ year: 2024, region: "西藏", subjectScope: "chinese", paperFamily: "new_curriculum_ii", evidenceNote: "2024年西藏语文使用新课标II卷。" });
add({ year: 2024, region: "西藏", subjectScope: "mathematics_english_science_comprehensive", paperFamily: "national_a", evidenceNote: "2024年西藏数学、英语和理科综合使用全国甲卷。" });
add({ year: 2024, region: "西藏", subjectScope: "humanities_comprehensive", paperFamily: "new_curriculum_integrated", evidenceNote: "2024年西藏文科综合按新课标综合卷登记。" });

// 2025、2026：分别使用各自年度页面；不把2025规则作为2026的唯一依据。
for (const year of [2025, 2026]) {
  addSelfGroup(year, ["北京", "天津", "上海"]);
  addNewGroup(year, ["河北", "江苏", "浙江", "安徽", "福建", "江西", "山东", "河南", "湖北", "湖南"], "national_1");
  addGuangdong(year, "national_1", true);
  addNewGroup(year, ["山西", "内蒙古", "辽宁", "吉林", "黑龙江", "广西", "海南", "重庆", "四川", "贵州", "云南", "陕西", "甘肃", "青海", "宁夏"], "national_2");
  for (const region of ["西藏", "新疆"]) {
    add({ year, region, subjectScope: scopes.newCommon, paperFamily: "national_2", evidenceNote: `${year}年语文、数学、英语使用全国二卷。` });
    add({ year, region, subjectScope: scopes.comprehensive, paperFamily: "national_comprehensive", evidenceNote: `${year}年仍按老高考模式使用全国文理综合卷。` });
  }
}

records.sort((a, b) =>
  a.year - b.year ||
  a.region_code.localeCompare(b.region_code) ||
  a.subject_scope.localeCompare(b.subject_scope),
);

function validate() {
  const errors = [];
  const ids = new Set();
  const composites = new Set();
  for (const record of records) {
    if (ids.has(record.id)) errors.push(`duplicate id: ${record.id}`);
    ids.add(record.id);
    const composite = `${record.year}|${record.region_code}|${record.subject_scope}`;
    if (composites.has(composite)) errors.push(`duplicate assignment: ${composite}`);
    composites.add(composite);
    if (!nameByCode[record.region_code]) errors.push(`unknown region code: ${record.region_code}`);
    if (record.year < 2012 || record.year > 2026) errors.push(`year out of range: ${record.year}`);
    if (!record.source_url?.startsWith("https://")) errors.push(`invalid source URL: ${record.id}`);
    if (record.paper_family === "unknown" && !record.missing_reason) errors.push(`unknown missing reason: ${record.id}`);
    if (record.verification_status === "verified" && record.paper_family === "unknown") errors.push(`verified unknown: ${record.id}`);
  }
  for (let year = 2012; year <= 2026; year += 1) {
    const covered = new Set(records.filter((record) => record.year === year).map((record) => record.region_code));
    if (covered.size !== 31) errors.push(`${year}: covered ${covered.size}/31 regions`);
    for (const { code } of provinces) if (!covered.has(code)) errors.push(`${year}: missing ${code}`);
  }
  const historicalGapRows = records.filter((record) => record.verification_status === "historical_source_gap");
  if (historicalGapRows.length !== 5 * 31) {
    errors.push(`expected 155 historical source gap rows for 2012—2016, got ${historicalGapRows.length}`);
  }
  if (historicalGapRows.some((record) => record.year < 2012 || record.year > 2016 || record.paper_family !== "unknown" || !record.missing_reason)) {
    errors.push("historical source gap rows must be 2012—2016 unknown mappings with missing_reason");
  }
  const conflictRows = records.filter((record) => record.verification_status === "unknown_source_conflict");
  if (conflictRows.length !== 1 || conflictRows[0].year !== 2023 || conflictRows[0].region_code !== "CN-54" || conflictRows[0].paper_family !== "unknown") {
    errors.push("expected exactly one explicit source-conflict row: 2023/CN-54");
  }
  if (!records.some((record) => record.year === 2023 && record.paper_family === "new_curriculum_integrated")) {
    errors.push("2023 transition mapping is missing new_curriculum_integrated");
  }
  if (errors.length > 0) throw new Error(`Mapping validation failed:\n${errors.join("\n")}`);
}

validate();

function countBy(recordsToCount, field) {
  const counts = new Map();
  for (const record of recordsToCount) counts.set(record[field], (counts.get(record[field]) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => String(a).localeCompare(String(b), "zh-CN", { numeric: true }));
}

const yearRows = [];
for (let year = 2012; year <= 2026; year += 1) {
  const annual = records.filter((record) => record.year === year);
  yearRows.push({
    year,
    rows: annual.length,
    regions: new Set(annual.map((record) => record.region_code)).size,
    unknown: annual.filter((record) => record.paper_family === "unknown").length,
  });
}

const report = [
  "# 高考分省用卷映射（2012—2026）",
  "",
  `生成时间：${generatedAt}  `,
  "范围：中国大陆31个省级行政区；按年度、地区和科目范围记录适用卷种。  ",
  "输出：`data/foundation/mappings/gaokao-paper-assignments.jsonl`",
  "",
  "## 结果",
  "",
  `- 共 ${records.length} 条映射记录，覆盖 2012—2026 每年 31/31 个省级行政区。`,
  `- 已核验 ${records.filter((record) => record.verification_status === "verified").length} 条；明确 unknown ${records.filter((record) => record.paper_family === "unknown").length} 条。`,
  "- ID 与 `(year, region_code, subject_scope)` 组合均唯一。",
  "- 本任务只写 `data/foundation/mappings/` 和本报告；未把省份映射复制进任何 manifest。",
  "",
  "## 年度覆盖",
  "",
  "| 年份 | 映射行 | 覆盖省份 | unknown |",
  "|---:|---:|---:|---:|",
  ...yearRows.map(({ year, rows, regions, unknown }) => `| ${year} | ${rows} | ${regions}/31 | ${unknown} |`),
  "",
  "## 卷种分布（映射行计数）",
  "",
  "| paper_family | 名称 | 行数 |",
  "|---|---|---:|",
  ...countBy(records, "paper_family").map(([family, count]) => `| ${family} | ${familyLabels[family]} | ${count} |`),
  "",
  "## 建模规则",
  "",
  "1. 2012—2016只登记 `paper_family=unknown`、`verification_status=historical_source_gap`；在逐省一手证据补齐前禁止猜测。",
  "2. 老高考省份在同一卷种覆盖语文、数学、英语、文综、理综时合并为一行。",
  "3. 新高考省份拆成语文/数学/英语全国卷与省级选择性考试卷两行；`provincial_selection` 包含省级自主命题或由省级考试机构采用的联合命题。",
  "4. 广东英语笔试与英语听说考试分开；听说考试单列 `guangdong_english_listening_speaking`。",
  "5. 海南在2017—2019年拆成语数英全国II卷与六门海南卷；2020年起按新高考共同科目与省级选择科目拆分。",
  "6. 山东2017年拆成山东语文/数学与全国I卷外语/文理综合；2018年起不沿用该拆分。",
  "7. 西藏2017年采用全国II卷，2018年起改用全国III卷；按年度来源分别登记，不跨年外推。",
  "8. 含 `english` 的 subject_scope 只表示英语，不把它外推为日语、俄语、德语、法语或西班牙语。",
  "",
  "## 2023 特别处理",
  "",
  "- 2023 是课程标准切换期，代码中单独声明全部分组，没有复用2022或2024数组。",
  "- 山西、吉林、黑龙江、安徽、云南拆为新课标II语数英与新课标文理综合卷。",
  "- 浙江从2023年起语数英改用新课标I卷，选择科目仍在省级命题体系。",
  "- 公开来源对西藏2023年分科卷种存在冲突，因此仅保留一条 `paper_family=unknown`、`verification_status=unknown_source_conflict` 的记录；不从作文卷名或2024规则倒推。",
  "",
  "## 2024 特别处理",
  "",
  "- 河南：语数英新课标I卷，文理综合新课标综合卷。",
  "- 山西、云南、新疆：语数英新课标II卷，文理综合新课标综合卷。",
  "- 西藏：语文新课标II卷；数学、英语、理科综合全国甲卷；文科综合按新课标综合卷登记。",
  "",
  "## 2025 与 2026",
  "",
  "- 两个年份分别绑定各自年度来源。2026 使用2026真题入口与教育部2026命题报道交叉核验，不把2025当作唯一依据。",
  "- 全国一卷适用11省，其他已进入新高考的全国二卷省份拆分共同科目与省级选择科目。",
  "- 新疆、西藏在本窗口内仍分别记录全国二卷语数英与全国文理综合卷。",
  "",
  "## 证据与边界",
  "",
  "- 优先采用教育部、教育部教育考试院、省级考试机构或其授权发布渠道；年度汇总不足时，按 secondary_verified 的独立来源交叉核验规则登记。",
  "- `source_url` 是该行的主证据入口；`cross_check_urls` 保存独立核验来源。",
  "- 本映射不覆盖民族语文、备用卷、补考卷、听力重考和非英语小语种的细分卷种；这些不能从普通英语卷种推断。",
  "- `unknown` 不代表材料不存在，只代表本轮在冲突证据下拒绝猜测。",
  "",
  "## 年度主证据入口",
  "",
  ...Object.entries(sources).map(([year, source]) => `- ${year}：${source.url}`),
  "",
].join("\n");

mkdirSync(path.dirname(mappingPath), { recursive: true });
mkdirSync(path.dirname(reportPath), { recursive: true });
writeFileSync(mappingPath, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
writeFileSync(reportPath, report, "utf8");

console.log(`Wrote ${records.length} assignments to ${path.relative(workspaceRoot, mappingPath)}`);
console.log(`Wrote report to ${path.relative(workspaceRoot, reportPath)}`);
