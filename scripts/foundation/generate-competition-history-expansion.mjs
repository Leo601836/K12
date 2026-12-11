import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(
  workspaceRoot,
  "data",
  "foundation",
  "manifests",
  "competition.official.jsonl",
);
const generatorTag = "competition-national-2012-2021-v1";
const retrievedAt = "2026-07-22T00:00:00+08:00";
const historyYears = Object.freeze(Array.from({ length: 10 }, (_, index) => 2012 + index));

const programs = Object.freeze({
  mathematics: Object.freeze({
    idPrefix: "comp-math",
    program: "全国中学生数学奥林匹克竞赛",
    publisher: "中国数学会",
  }),
  physics: Object.freeze({
    idPrefix: "comp-physics",
    program: "全国中学生物理竞赛",
    publisher: "全国中学生物理竞赛委员会",
  }),
  chemistry: Object.freeze({
    idPrefix: "comp-chem",
    program: "中国化学奥林匹克",
    publisher: "中国化学会",
  }),
  biology: Object.freeze({
    idPrefix: "comp-biology",
    program: "全国中学生生物学竞赛",
    publisher: "全国中学生生物学竞赛委员会",
  }),
  informatics: Object.freeze({
    idPrefix: "comp-informatics",
    program: "全国青少年信息学奥林匹克竞赛",
    publisher: "中国计算机学会",
  }),
});

const mathArchive = "https://www.cms.org.cn/Home/comp/comp/cid/12.html";
const mathStructure = "https://www.cms.org.cn/Home/comp/comp_details/id/79.html";
const physicsArchive = "https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm";
const physicsSyllabus = "https://cpho.pku.edu.cn/info/1033/1042.htm";
const physicsRules = "https://cpho.pku.edu.cn/gywm/jszc.htm";
const physicsRules2021Pdf = "https://cpho.pku.edu.cn/quanguozhongxueshengwulijingsaizhangcheng-2021nian5yuedisancixiudingban.pdf";
const chemistryArchive = "https://www.chemsoc.org.cn/library/p42/all";
const biologyArchive = "https://www.czs.org.cn/swjs/lsstxz/index.html";
const noiHistoryArchive = "https://www.noi.cn/zxzy/lnzl/index_3.shtml";
const noiRules = "https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml";

const physicsYearPages = Object.freeze({
  2012: "https://cpho.pku.edu.cn/info/1053/1140.htm",
  2013: "https://cpho.pku.edu.cn/info/1053/1139.htm",
  2014: "https://cpho.pku.edu.cn/info/1053/1138.htm",
  2015: "https://cpho.pku.edu.cn/info/1053/1137.htm",
  2016: "https://cpho.pku.edu.cn/info/1053/1136.htm",
  2017: "https://cpho.pku.edu.cn/info/1053/1135.htm",
  2018: "https://cpho.pku.edu.cn/info/1053/1134.htm",
  2019: "https://cpho.pku.edu.cn/info/1053/1264.htm",
  2020: "https://cpho.pku.edu.cn/info/1053/1308.htm",
  2021: "https://cpho.pku.edu.cn/info/1053/1309.htm",
});

const chemistryPages = Object.freeze({
  2012: Object.freeze({
    paper: "https://www.chemsoc.org.cn/notice/a591.html",
    answer: "https://www.chemsoc.org.cn/ccho/",
  }),
  2013: Object.freeze({
    paper: "https://www.chemsoc.org.cn/library/copy/72.html",
    answer: "https://www.chemsoc.org.cn/library/copy/72.html",
  }),
  2014: Object.freeze({
    paper: "https://www.chemsoc.org.cn/library/copy/73.html",
    answer: "https://www.chemsoc.org.cn/library/copy/73.html",
  }),
  2015: Object.freeze({
    paper: "https://www.chemsoc.org.cn/library/copy/74.html",
    answer: "https://www.chemsoc.org.cn/library/copy/74.html",
  }),
  2016: Object.freeze({
    paper: "https://www.chemsoc.org.cn/ccho/a975.html",
    answer: "https://www.chemsoc.org.cn/notice/a978.html",
  }),
  2017: Object.freeze({
    paper: "https://www.chemsoc.org.cn/ccho/a1099.html",
    answer: "https://www.chemsoc.org.cn/ccho/a1103.html",
  }),
  2018: Object.freeze({
    paper: "https://www.chemsoc.org.cn/library/copy/77.html",
    answer: "https://www.chemsoc.org.cn/library/copy/77.html",
  }),
  2019: Object.freeze({
    paper: "https://www.chemsoc.org.cn/notice/a3380.html",
    answer: "https://www.chemsoc.org.cn/notice/a3393.html",
  }),
  2020: Object.freeze({
    paper: "https://www.chemsoc.org.cn/notice/a3811.html",
    answer: "https://www.chemsoc.org.cn/notice/a3821.html",
  }),
  2021: Object.freeze({
    paper: "https://www.chemsoc.org.cn/notice/a4486.html",
    answer: "https://www.chemsoc.org.cn/notice/a4496.html",
  }),
});

const biologySources = Object.freeze({
  2012: Object.freeze({ evidence: biologyArchive }),
  2013: Object.freeze({ evidence: biologyArchive }),
  2014: Object.freeze({ evidence: "https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html" }),
  2015: Object.freeze({ page: biologyArchive }),
  2016: Object.freeze({
    page: "https://www.botany.org.cn/swxjs/swxls/index_3.html",
    notice: "https://www.botany.org.cn/swxjs/swxls/201512/t20151208_584945.html",
    answerDownload: "https://www.botany.org.cn/swxjs/swxls/201605/P020250623506500799727.pdf",
  }),
  2017: Object.freeze({
    page: biologyArchive,
    paperDownload: "https://www.czs.org.cn/upload/confile/protect/P0201705/P020170523/P020170523446147108132.pdf",
  }),
  2018: Object.freeze({
    page: "https://www.botany.org.cn/swxjs/swxls/201805/t20180524_584950.html",
    notice: "https://www.botany.org.cn/swxjs/swxls/201801/t20180117_584948.html",
    paperDownload: "https://www.botany.org.cn/swxjs/swxls/201805/P020250623506545733928.pdf",
  }),
  2019: Object.freeze({ page: biologyArchive }),
  2020: Object.freeze({
    page: "https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html",
    notice: "https://www.botany.org.cn/swxjs/swxjs_56644/202009/t20200902_584965.html",
    paperDownload: "https://www.botany.org.cn/swxjs/swxls/202009/P020250623506611143944.pdf",
    answerDownload: "https://www.botany.org.cn/swxjs/swxls/202009/P020250623506611376053.pdf",
    paperBDownload: "https://www.botany.org.cn/swxjs/swxls/202009/P020250623506611431371.pdf",
    answerBDownload: "https://www.botany.org.cn/swxjs/swxls/202009/P020250623506611628554.pdf",
  }),
  2021: Object.freeze({
    page: biologyArchive,
    paperDownload: "https://czs.org.cn/upload/confile/protect/P0202209/P020220908/P020220908542182426589.pdf",
  }),
});

const noiTestDataPages = Object.freeze({
  2012: "https://www.noi.cn/zxzy/lnzl/jszl/2012-11-19/710415.shtml",
  2013: "https://www.noi.cn/zxzy/lnzl/jszl/2013-11-18/710416.shtml",
  2014: "https://www.noi.cn/zxzy/lnzl/jszl/2014-11-17/710417.shtml",
  2015: noiHistoryArchive,
  2016: "https://www.noi.cn/zxzy/lnzl/jszl/2016-11-29/710420.shtml",
  2018: "https://www.noi.cn/zxzy/lnzl/jszl/2018-11-20/710421.shtml",
  2020: "https://www.noi.cn/zxzy/lnzl/jszl/2020-12-08/718239.shtml",
  2021: "https://www.noi.cn/zxzy/lnzl/jszl/2021-11-30/750843.shtml",
});

const existingRecords = await readJsonl(manifestPath);
const preservedRecords = existingRecords.filter((record) => record.history_expansion_version !== generatorTag);
const generatedRecords = [
  ...buildMathematicsRecords(),
  ...buildPhysicsRecords(),
  ...buildChemistryRecords(),
  ...buildBiologyRecords(),
  ...buildInformaticsRecords(),
].sort(compareRecords);

assertGeneratedShape(generatedRecords, preservedRecords);
const outputRecords = [...preservedRecords, ...generatedRecords];
const serialized = `${outputRecords.map((record) => JSON.stringify(record)).join("\n")}\n`;

if (process.argv.includes("--check")) {
  if (!existsSync(manifestPath)) {
    console.error(`Missing competition manifest: ${path.relative(workspaceRoot, manifestPath)}`);
    process.exitCode = 1;
  } else if (await readFile(manifestPath, "utf8") !== serialized) {
    console.error(`Stale competition history expansion: ${path.relative(workspaceRoot, manifestPath)}`);
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(summary(generatedRecords, outputRecords), null, 2));
  }
} else {
  await writeFile(manifestPath, serialized, "utf8");
  console.log(JSON.stringify(summary(generatedRecords, outputRecords), null, 2));
}

function buildMathematicsRecords() {
  const config = programs.mathematics;
  const records = [];
  for (const year of historyYears) {
    const genericPageApplies = year >= 2017;
    records.push(genericPageApplies
      ? verified(config, year, "all", "competition_rules", "rules", `${year}年全国高中数学联赛组织规则（官方通用说明）`, mathStructure, {
          published_at: "2017-03-15",
          notes: "中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。",
        })
      : unavailable(config, year, "all", "competition_rules", "rules", `${year}年全国高中数学联赛规则（官方公开状态）`, mathArchive,
          "中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。"));
    records.push(genericPageApplies
      ? verified(config, year, "all", "syllabus_and_competition_structure", "syllabus", `${year}年全国高中数学联赛知识范围与竞赛结构（官方通用说明）`, mathStructure, {
          published_at: "2017-03-15",
          notes: "官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。",
        })
      : unavailable(config, year, "all", "syllabus_and_competition_structure", "syllabus", `${year}年全国高中数学联赛大纲（官方公开状态）`, mathArchive,
          "中国数学会当前公开档案未提供该年度可核验的大纲原件。"));
    records.push(unavailable(config, year, "national_high_school_mathematics_league", "question_paper", "paper", `${year}年全国高中数学联赛试卷（官方公开状态）`, mathArchive,
      "中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。"));
    records.push(unavailable(config, year, "national_high_school_mathematics_league", "answer_key", "answer", `${year}年全国高中数学联赛答案（官方公开状态）`, mathArchive,
      "中国数学会官方竞赛档案未找到该年度标准答案。"));
    records.push(unavailable(config, year, "national_high_school_mathematics_league", "scoring_guide", "scoring", `${year}年全国高中数学联赛评分标准与阅卷尺度（官方公开状态）`, mathArchive,
      "中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。"));
  }
  return records;
}

function buildPhysicsRecords() {
  const config = programs.physics;
  const records = [];
  const scoringYears = new Set([2015, 2017, 2021]);
  for (const year of historyYears) {
    const yearPage = physicsYearPages[year];
    records.push(year === 2021
      ? verified(config, year, "all", "competition_charter", "rules", "全国中学生物理竞赛章程（2021年5月第三次修订版）", physicsRules, {
          download_url: physicsRules2021Pdf,
          published_at: "2021-05-01",
          access_status: "public_download",
          notes: "官方规则栏目和章程PDF均已核验；当前环境未能稳定下载，故保持verified_link。",
        })
      : unavailable(config, year, "all", "competition_charter", "rules", `${year}年全国中学生物理竞赛章程（官方公开状态）`, physicsRules,
          "官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。"));
    records.push(verified(config, year, "all", "syllabus", "syllabus", `${year}年全国中学生物理竞赛内容提要（官方通用入口）`, physicsSyllabus, {
      notes: "官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。",
    }));
    records.push(verified(config, year, "annual_collection", "question_paper", "paper", `${year}年全国中学生物理竞赛试题汇总（官方页面）`, yearPage, {
      access_status: "public_download",
      rights_status: "permission_required",
      completeness: "official_collection_page",
      notes: "官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。",
    }));
    records.push(verified(config, year, "annual_collection", "answer_key", "answer", `${year}年全国中学生物理竞赛解答汇总（官方页面）`, yearPage, {
      access_status: "public_download",
      rights_status: "permission_required",
      completeness: "official_collection_page",
      notes: "官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。",
    }));
    records.push(scoringYears.has(year)
      ? verified(config, year, "annual_collection", "scoring_guide", "scoring", `${year}年全国中学生物理竞赛公开评分标准（官方页面）`, yearPage, {
          access_status: "public_download",
          rights_status: "permission_required",
          completeness: "partial",
          notes: year === 2021
            ? "官方实验题附件含参考解答与评分标准；仅代表公开的实验部分，不外推为全年度完整阅卷手册。"
            : "官方年度页含部分实验项目评分标准；仅记录公开部分，不声称覆盖全部试题。",
        })
      : unavailable(config, year, "annual_collection", "scoring_guide", "scoring", `${year}年全国中学生物理竞赛评分标准与阅卷尺度（官方公开状态）`, yearPage,
          "官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。"));
  }
  return records;
}

function buildChemistryRecords() {
  const config = programs.chemistry;
  const records = [];
  for (const year of historyYears) {
    const sources = chemistryPages[year];
    records.push(unavailable(config, year, "all", "work_regulations", "rules", `${year}年中国化学奥林匹克竞赛条例（官方公开状态）`, chemistryArchive,
      "中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。"));
    records.push(unavailable(config, year, "all", "syllabus", "syllabus", `${year}年中国化学奥林匹克基本要求（官方公开状态）`, chemistryArchive,
      "中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。"));
    records.push(verified(config, year, "preliminary", "question_paper", "paper", `${year}年中国化学奥林匹克（初赛）试题（官方页面）`, sources.paper, {
      rights_status: "permission_required",
      notes: "中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。",
    }));
    records.push(verified(config, year, "preliminary", "answer_key", "answer", `${year}年中国化学奥林匹克（初赛）参考答案（官方页面）`, sources.answer, {
      rights_status: "permission_required",
      notes: year === 2012
        ? "中国化学会CChO官方索引明确列出第26届初赛答案；当前未取得稳定的独立文章URL，故保留索引级官方入口。"
        : "中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。",
    }));
    records.push(unavailable(config, year, "preliminary", "scoring_guide", "scoring", `${year}年中国化学奥林匹克（初赛）评分标准与阅卷尺度（官方公开状态）`, sources.answer,
      "官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。", {
        rights_status: "permission_required",
      }));
  }
  return records;
}

function buildBiologyRecords() {
  const config = programs.biology;
  const records = [];
  const publicYears = new Set([2015, 2016, 2017, 2018, 2019, 2020, 2021]);
  const publicScoringYears = new Set([2016, 2017, 2018, 2020]);
  const annualNoticeYears = new Set([2016, 2018, 2020]);
  for (const year of historyYears) {
    const source = biologySources[year];
    const evidence = source.page ?? source.evidence ?? biologyArchive;
    records.push(annualNoticeYears.has(year)
      ? verified(config, year, "national_league", "implementation_rules", "rules", `${year}年全国中学生生物学联赛实施通知（官方页面）`, source.notice, {
          notes: "官方年度通知记载组织、考试和实施要求；这是年度实施规则，不冒充跨年度总章程。",
        })
      : unavailable(config, year, "all", "implementation_rules", "rules", `${year}年全国中学生生物学竞赛规则（官方公开状态）`, evidence,
          "当前官方历史档案未提供可与该年度精确对应的完整规则版本。"));
    records.push(annualNoticeYears.has(year)
      ? verified(config, year, "national_league", "syllabus", "syllabus", `${year}年全国中学生生物学联赛考试范围（官方年度通知）`, source.notice, {
          notes: "官方年度通知载有当届考试范围或命题口径；不外推到全国决赛。",
        })
      : unavailable(config, year, "all", "syllabus", "syllabus", `${year}年全国中学生生物学竞赛大纲（官方公开状态）`, evidence,
          "当前官方历史档案未提供可与该年度精确对应的完整大纲原件。"));

    if (publicYears.has(year)) {
      records.push(verified(config, year, "national_league", "question_paper", "paper", `${year}年全国中学生生物学联赛试题（官方页面）`, source.page, {
        download_url: source.paperDownload ?? null,
        access_status: source.paperDownload ? "public_download" : "public_page_only",
        rights_status: "permission_required",
        notes: "官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。",
      }));
      records.push(verified(config, year, "national_league", "answer_key", "answer", `${year}年全国中学生生物学联赛标准答案（官方页面）`, source.page, {
        download_url: source.answerDownload ?? null,
        access_status: source.answerDownload ? "public_download" : "public_page_only",
        rights_status: "permission_required",
        notes: "全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。",
      }));
      records.push(publicScoringYears.has(year)
        ? verified(config, year, "national_league", "scoring_guide", "scoring", `${year}年全国中学生生物学联赛公开赋分规则（官方材料）`, source.page, {
            download_url: source.answerDownload ?? source.paperDownload ?? null,
            access_status: (source.answerDownload ?? source.paperDownload) ? "public_download" : "public_page_only",
            rights_status: "permission_required",
            completeness: "objective_item_scoring",
            notes: "官方答案表或试卷给出逐题分值/客观题赋分规则，可作为联赛客观题评分证据；不表述为主观阅卷完整手册。",
          })
        : unavailable(config, year, "national_league", "scoring_guide", "scoring", `${year}年全国中学生生物学联赛评分标准与阅卷尺度（官方公开状态）`, source.page,
            "官方历史页公开试题和答案，但本轮未核验到独立完整评分细则；不把答案自动等同于评分标准。", {
              rights_status: "permission_required",
            }));
    } else {
      const reason = year === 2014
        ? "官方活动报告证明当届试卷与答案曾向各省分发并审定，但当前页面未公开可下载的试卷或答案原件。"
        : "当前官方历史下载栏目未找到该年度公开原件；未使用第三方转载补齐。";
      records.push(unavailable(config, year, "national_league", "question_paper", "paper", `${year}年全国中学生生物学联赛试题（官方公开状态）`, evidence, reason));
      records.push(unavailable(config, year, "national_league", "answer_key", "answer", `${year}年全国中学生生物学联赛答案（官方公开状态）`, evidence, reason));
      records.push(unavailable(config, year, "national_league", "scoring_guide", "scoring", `${year}年全国中学生生物学联赛评分标准与阅卷尺度（官方公开状态）`, evidence,
        "当前官方历史下载栏目未公开该年度评分细则或阅卷尺度。"));
    }
  }

  const source2020 = biologySources[2020];
  records.push(verified(config, 2020, "national_league_b", "question_paper", "paper-b", "2020年全国中学生生物学联赛B卷补充试题（官方PDF）", source2020.page, {
    download_url: source2020.paperBDownload,
    access_status: "public_download",
    rights_status: "permission_required",
    notes: "2020年官方页面同时公开A卷和B卷补充材料；本记录防止B卷被年度主记录吞并。",
  }));
  records.push(verified(config, 2020, "national_league_b", "answer_key", "answer-b", "2020年全国中学生生物学联赛B卷补充答案（官方PDF）", source2020.page, {
    download_url: source2020.answerBDownload,
    access_status: "public_download",
    rights_status: "permission_required",
    notes: "2020年官方页面的B卷补充答案单独登记。",
  }));
  records.push(verified(config, 2020, "national_league_b", "scoring_guide", "scoring-b", "2020年全国中学生生物学联赛B卷公开赋分规则（官方答案表）", source2020.page, {
    download_url: source2020.answerBDownload,
    access_status: "public_download",
    rights_status: "permission_required",
    completeness: "objective_item_scoring",
    notes: "B卷官方答案表包含客观题赋分信息；不是主观阅卷手册。",
  }));
  return records;
}

function buildInformaticsRecords() {
  const config = programs.informatics;
  const records = [];
  for (const year of historyYears) {
    records.push(year >= 2020
      ? verified(config, year, "all", "competition_rules", "rules", `${year}年NOI系列活动规则（官方规则页）`, noiRules, {
          published_at: "2020-07-07",
          notes: "CCF/NOI官方竞赛规则页；用于2020年后规则口径，不倒推为更早年度版本。",
        })
      : unavailable(config, year, "all", "competition_rules", "rules", `${year}年NOI系列活动规则（官方公开状态）`, noiRules,
          "NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。"));
    records.push(unavailable(config, year, "all", "syllabus", "syllabus", `${year}年NOI竞赛大纲（官方公开状态）`, noiHistoryArchive,
      "NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。"));
    records.push(unavailable(config, year, "NOIP", "question_paper", "paper", `${year}年NOIP题面（官方公开状态）`, noiTestDataPages[year] ?? noiHistoryArchive,
      year === 2019
        ? "NOI官方历年资料栏目未列出2019年NOIP题面包，本轮未找到可核验的官方公开原件。"
        : "官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。"));
    records.push(notApplicable(config, year, "all", "answer_key", "answer", `${year}年NOI系列传统纸笔答案文件（不适用）`, noiRules,
      "程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。"));
    records.push(notApplicable(config, year, "all", "scoring_guide", "scoring", `${year}年NOI系列传统人工阅卷细则（不适用）`, noiRules,
      "NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。"));
  }

  for (const [yearText, officialUrl] of Object.entries(noiTestDataPages)) {
    const year = Number(yearText);
    records.push(verified(config, year, "NOIP", "test_data", "test-data", `NOIP ${year}测试数据（官方入口）`, officialUrl, {
      access_status: "public_download",
      rights_status: "link_only",
      notes: year === 2015
        ? "NOI官方历史索引明确列出2015测试数据；当前使用索引级入口，未伪造独立文件路径。"
        : "官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。",
    }));
  }
  return records;
}

function baseRecord(config, year, stage, artifactType, idSuffix, title, officialUrl, status, overrides = {}) {
  const id = `${config.idPrefix}-${year}-${idSuffix}-history`;
  return {
    id,
    track: "competition",
    program: config.program,
    year,
    region_code: "CN",
    institution_code: null,
    subject: Object.entries(programs).find(([, value]) => value === config)?.[0] ?? null,
    stage,
    artifact_type: artifactType,
    title,
    publisher: config.publisher,
    official_url: officialUrl,
    download_url: null,
    published_at: null,
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: status,
    local_path: null,
    mime_type: null,
    byte_size: null,
    sha256: null,
    retrieved_at: status === "verified_link" || status === "not_applicable" ? retrievedAt : null,
    missing_reason: null,
    notes: null,
    provenance_level: "official_primary",
    history_expansion_version: generatorTag,
    ...overrides,
  };
}

function verified(config, year, stage, artifactType, idSuffix, title, officialUrl, overrides = {}) {
  return baseRecord(config, year, stage, artifactType, idSuffix, title, officialUrl, "verified_link", overrides);
}

function unavailable(config, year, stage, artifactType, idSuffix, title, officialUrl, missingReason, overrides = {}) {
  return baseRecord(config, year, stage, artifactType, idSuffix, title, officialUrl, "unavailable", {
    access_status: "not_found_on_official_site",
    rights_status: "unknown",
    missing_reason: missingReason,
    ...overrides,
  });
}

function notApplicable(config, year, stage, artifactType, idSuffix, title, officialUrl, notes) {
  return baseRecord(config, year, stage, artifactType, idSuffix, title, officialUrl, "not_applicable", { notes });
}

function assertGeneratedShape(generated, preserved) {
  if (generated.length !== 261) {
    throw new Error(`Competition history record count changed: expected 261, got ${generated.length}`);
  }
  const combined = [...preserved, ...generated];
  const ids = new Set(combined.map((record) => record.id));
  if (ids.size !== combined.length) throw new Error("Competition manifest IDs are not unique after history expansion");

  const semanticArtifacts = new Set(["competition_rules", "competition_charter", "work_regulations", "implementation_rules", "syllabus", "syllabus_and_competition_structure", "question_paper", "answer_key", "scoring_guide"]);
  for (const subject of Object.keys(programs)) {
    for (const year of historyYears) {
      const annual = generated.filter((record) => record.subject === subject && record.year === year && semanticArtifacts.has(record.artifact_type));
      if (annual.length < 5) throw new Error(`Missing base semantic records for ${subject}/${year}: ${annual.length}`);
    }
  }

  const officialHosts = new Set([
    "www.cms.org.cn",
    "cpho.pku.edu.cn",
    "www.chemsoc.org.cn",
    "www.czs.org.cn",
    "czs.org.cn",
    "www.botany.org.cn",
    "www.noi.cn",
  ]);
  for (const record of generated) {
    if (record.track !== "competition" || record.region_code !== "CN" || record.provenance_level !== "official_primary") {
      throw new Error(`Invalid provenance scope: ${record.id}`);
    }
    const urls = [record.official_url, record.download_url].filter(Boolean);
    if (urls.some((url) => !officialHosts.has(new URL(url).hostname))) {
      throw new Error(`Non-official host in ${record.id}`);
    }
    if (record.collection_status === "downloaded" || record.local_path || record.sha256 || record.byte_size) {
      throw new Error(`History generator must not claim an undownloaded entity: ${record.id}`);
    }
    if (record.collection_status === "unavailable" && !record.missing_reason) {
      throw new Error(`Unavailable record lacks missing_reason: ${record.id}`);
    }
    if (["verified_link", "not_applicable"].includes(record.collection_status) && !record.retrieved_at) {
      throw new Error(`Verified record lacks retrieval audit time: ${record.id}`);
    }
  }
}

function compareRecords(left, right) {
  return left.subject.localeCompare(right.subject, "en")
    || left.year - right.year
    || left.stage.localeCompare(right.stage, "en")
    || left.artifact_type.localeCompare(right.artifact_type, "en")
    || left.id.localeCompare(right.id, "en");
}

function summary(generated, allRecords) {
  return {
    manifest: path.relative(workspaceRoot, manifestPath).replaceAll(path.sep, "/"),
    history_years: `${historyYears[0]}-${historyYears.at(-1)}`,
    generated_records: generated.length,
    generated_statuses: Object.fromEntries([...countBy(generated, (record) => record.collection_status).entries()].sort()),
    generated_by_subject: Object.fromEntries([...countBy(generated, (record) => record.subject).entries()].sort()),
    manifest_records: allRecords.length,
  };
}

function countBy(input, keyFunction) {
  const counts = new Map();
  for (const value of input) {
    const key = keyFunction(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

async function readJsonl(filePath) {
  return (await readFile(filePath, "utf8"))
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}
