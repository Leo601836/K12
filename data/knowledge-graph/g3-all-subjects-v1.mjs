import mathChinese from "./g3-math-chinese-v1.mjs";
import sciences from "./g3-sciences-v1.mjs";
import languageHumanities from "./g3-language-humanities-v1.mjs";

const organizationLabels = {
  math: "知识点为主，结合题型与参数变化",
  chinese: "试卷题目任务为主，结合文本证据与表达",
  english: "语言基础与听、读、写考试任务双线",
  physics: "物理模型与规律为主，结合过程、实验和题型",
  chemistry: "物质与反应体系为主，结合实验、流程和计算",
  biology: "生命概念与机制为主，结合实验探究和材料分析",
  history: "时序与专题双线，结合史料实证、历史解释和题型",
  geography: "自然、人文、区域系统结合地图图表与过程分析",
  politics: "课程模块与核心概念结合材料逻辑和规范论证",
};

const nodeKinds = {
  math: { domain: "knowledge_domain", child: "knowledge_point" },
  chinese: { domain: "question_domain", child: "question_task" },
  english: { domain: "language_skill_domain", child: "language_task" },
  physics: { domain: "physical_model_domain", child: "model_question_point" },
  chemistry: { domain: "chemical_system_domain", child: "reaction_question_point" },
  biology: { domain: "biological_mechanism_domain", child: "inquiry_question_point" },
  history: { domain: "historical_theme_domain", child: "evidence_question_task" },
  geography: { domain: "geographic_system_domain", child: "spatial_analysis_task" },
  politics: { domain: "political_module_domain", child: "material_reasoning_task" },
};

const subjectSources = {
  math: mathChinese,
  chinese: mathChinese,
  english: languageHumanities,
  physics: sciences,
  chemistry: sciences,
  biology: sciences,
  history: languageHumanities,
  geography: languageHumanities,
  politics: languageHumanities,
};

const subjectOrder = [
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
];
const matcherAlgorithmVersion = "g3-all-subject-methodology-matcher-v3";

const subjects = Object.fromEntries(
  subjectOrder.map((subject) => {
    const source = subjectSources[subject];
    const value = source.subjects[subject];
    if (!value) throw new Error(`missing G3 subject taxonomy: ${subject}`);
    return [
      subject,
      {
        ...value,
        version: source.version,
        sourceBasis: source.sourceBasis,
        reviewBoundary: source.reviewBoundary,
        matcherVersion: matcherAlgorithmVersion,
        organizationLabel: organizationLabels[subject],
        nodeKinds: nodeKinds[subject],
      },
    ];
  }),
);

const teachers = Object.fromEntries(
  subjectOrder.map((subject) => [
    subject,
    [...(subjectSources[subject].teachers?.[subject] ?? [])],
  ]),
);

export default {
  version: "g3-gaokao-all-subjects-knowledge-graph-v1",
  generatedFor: "2026-07-24",
  grade: "g3",
  track: "gaokao",
  status: "candidate_academic_review_required",
  exhaustiveClaim: false,
  sourceBasis: [
    "高三九科差异化教研候选分类源",
    "用户指定教师滚动近十年公开可枚举视频清单",
    "项目内通用方法论 manifests、粗知识点映射与细粒度候选标签",
  ],
  reviewBoundary:
    "本版本用于产品、数据契约和学习路线验收；九科节点、边及方法论匹配均须经过对应学科教研审核后才能成为正式推荐。",
  teachers,
  matcherAlgorithmVersion,
  subjects,
};
