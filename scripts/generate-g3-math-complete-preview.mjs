import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import graph from "../data/knowledge-graph/g3-math-chinese-v1.mjs";

const math = graph.subjects.math;
const questionRows = [
  [1,"单项选择",5,"统计","中位数",["数据分析","数学运算"],"easy"],
  [2,"单项选择",5,"平面向量","线性表示",["数学运算","符号转换"],"easy"],
  [3,"单项选择",5,"集合","交集",["抽象概括","符号转换"],"easy"],
  [4,"单项选择",5,"函数与导数","曲线切线",["数学运算","导数基本应用"],"easy"],
  [5,"单项选择",5,"解析几何","两抛物线焦点距离",["数学运算","坐标表示"],"easy_medium"],
  [6,"单项选择",5,"函数与导数","利用导数求含参最值",["逻辑推理","数学运算"],"medium"],
  [7,"单项选择",5,"数列","等差数列与一百零八塔情境",["数学建模","信息提取","开放探究"],"challenging"],
  [8,"单项选择",5,"概率统计","离散随机变量、期望与空间点集",["数据分析","对称性","抽象理解"],"challenging"],
  [9,"多项选择",6,"复数","模、共轭与运算",["数学运算"],"easy"],
  [10,"多项选择",6,"立体几何","二面角与空间位置关系",["直观想象","逻辑推理"],"medium_high"],
  [11,"多项选择",6,"解析几何","直线与三个圆的位置关系、弦长",["直观想象","代数运算"],"challenging"],
  [12,"填空",5,"解析几何","双曲线标准方程与离心率",["数学运算"],"easy"],
  [13,"填空",5,"三角函数","周期性与单调性",["数学运算","逻辑推理"],"medium"],
  [14,"填空",5,"数列","等比数列性质与最值",["构造转化","逻辑推理"],"challenging"],
  [15,"解答",13,"立体几何","线面平行证明、点到平面距离",["空间想象","几何推理"],"medium"],
  [16,"解答",15,"解三角形","正余弦定理与几何分析",["数学运算","转化"],"medium"],
  [17,"解答",15,"概率统计","离散随机变量与概率生活情境",["数学建模","概率语言","论证"],"medium_high"],
  [18,"解答",17,"解析几何","椭圆综合",["坐标法","几何转化","三角化简"],"medium_high"],
  [19,"解答",17,"函数与集合","函数性质与集合新定义",["信息解读","分类讨论","探究论证"],"high"],
];

const questions = questionRows.map(([number,type,score,module,focus,competencies,difficulty]) => ({
  number,type,score,module,focus,competencies,difficulty,
  content_status: "topic_level_analysis_only",
  prompt: null,
  official_answer: null,
  official_scoring_points: null,
  evidence_level: number === 13 || number === 17 ? "expert_secondary_pending_detail_review" : "expert_secondary",
  boundary: "未收录可授权题干、官方答案或官方逐题评分细则；不得据此自动判卷。",
}));

const domains = math.domains.map((domain) => ({
  id: domain.id,
  title: domain.title,
  phase: domain.phase,
  summary: domain.summary,
  questionTypes: domain.questionTypes,
  workflow: domain.methodSteps,
  pitfalls: domain.pitfalls,
  knowledgePoints: domain.children.map((node) => ({
    id: node.id,
    title: node.title,
    objective: node.objective,
    aliases: node.aliases,
    questionTypes: node.questionTypes,
    method: node.method,
    analysisTemplate: {
      recognitionSignals: node.aliases,
      targetAndConstraints: `先明确“${node.objective}”中的目标量、定义域与隐含条件。`,
      primaryMethod: node.method,
      outputSteps: ["翻译题面对象与条件", "选择保持结构的表示或工具", "逐步推导并标记关键条件", "回代、验边界并按题意作答"],
      selfChecks: ["定义域、端点与符号是否完整", "特殊值或退化情形是否遗漏", "结论是否回到原变量和原问题"],
      pitfalls: node.pitfalls?.length ? node.pitfalls : domain.pitfalls,
      boundary: "平台三 Agent 综合候选；不是教师原话、官方解法或正式推荐。",
    },
  })),
}));

const output = {
  schemaVersion: "g3-math-complete-internal-preview-v1",
  generatedAt: "2026-08-09T00:00:00+08:00",
  scope: { grade:"g3", track:"gaokao", subject:"mathematics", region:"河南", year:2026, paper:"全国一卷" },
  status: { content:"candidate_academic_review_required", recommendation:"pending_review", productGate:"internal_preview", studentFacingEligible:false, publicationEligible:false },
  agents: [
    { role:"knowledge_method_analyst", coverage:"12父域、66子知识点", contribution:"把知识节点转换为识别信号、首选方法、步骤、自检、易错和适用边界。" },
    { role:"paper_structure_analyst", coverage:"2026全国I卷19题", contribution:"按题号标记题型、分值、模块、能力和难度；不复制未授权题干。" },
    { role:"scoring_boundary_reviewer", coverage:"整卷评分表达", contribution:"区分官方评分依据、公开评析与平台候选规则，阻止把推断写成官方阅卷细则。" },
  ],
  coverage: { rootNodes:1, parentDomains:domains.length, knowledgePoints:domains.reduce((n,d)=>n+d.knowledgePoints.length,0), paperQuestions:questions.length, officialQuestionTexts:0, officialAnswerKeys:0, officialQuestionRubrics:0 },
  paperProfile: {
    durationMinutes:120, totalScore:150, questionCount:19,
    sections:[{type:"单项选择",range:"1-8",score:40},{type:"多项选择",range:"9-11",score:18},{type:"填空",range:"12-14",score:15},{type:"解答",range:"15-19",score:77}],
    style:["回归课程标准和教材主干","反套路、反机械刷题","强调多想少算与概念本质","强化数学语言翻译、现场思考和开放探究"],
    evidenceBoundary:"结构与逐题标签来自公开权威评析及二级原卷结构核对；不是官方答案或评分细则。",
  },
  scoringStyle: {
    officialRubricAvailable:false,
    publicOfficialFact:"数学主观题参考答案并非唯一解法；正式评卷通过试评完善评分细则并识别等价正确解法。",
    safePrinciples:["客观题只展示题型和分值，不推断多选少选给分规则。","解答题把条件转译、关键定理或公式、核心推导、分类边界、结论回扣拆成可观察训练证据，但不写官方步骤分。","等价解法只在前提、逐步逻辑、定义域或参数范围和结论均经人工教研复核后列为可接受变体。","步骤跳跃、定义域遗漏、分类不全、符号或单位错误记录为诊断标签，不自动冒充正式扣分。"],
    perQuestionFields:["score_points_candidate","required_conditions","accepted_variants_pending_review","error_codes","partial_credit_candidate","expression_requirements","checks"],
    boundary:"以下为平台依据公开评卷流程构建的训练性评分建议，不是河南省2026年高考官方评分细则；官方试题、参考答案和评分参考依法按国家秘密管理，平台不能采集或推断内部细则。",
  },
  questions,
  domains,
  sources:[
    {level:"official_policy",url:"https://jyt.henan.gov.cn/2025/01-23/3116696.html",supports:"河南新高考全国统考科目制度"},
    {level:"official_2026_rule",url:"https://gaokao.haedu.cn/501/553/2026/0427/151635.html",supports:"2026河南考试制度及试题、参考答案、评分参考保密边界"},
    {level:"authoritative_local_media",url:"https://news.dahe.cn/2026/06-08/2095896.html",supports:"2026河南数学全国I卷、19题与试卷风格"},
    {level:"authoritative_exam_analysis_reprint",url:"https://news.sina.com.cn/s/2026-06-07/doc-iniaqtnn6293474.shtml",supports:"教育部教育考试院专家评析与试题结构特征"},
    {level:"official_public_scoring_process",url:"https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260623_1441388.html",supports:"等价解法和试评完善评分细则的公开事实"}
  ]
};

const destination = path.resolve("data/methodology/analysis-runs/g3-math-complete-preview-20260809.json");
await mkdir(path.dirname(destination), { recursive: true });
await writeFile(destination, `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(JSON.stringify(output.coverage));
