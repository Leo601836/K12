import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = "data/foundation/manifests/gaokao.official.jsonl";
const archiveIndexPath =
  "data/foundation/extracted/gaokao/2020/gaokao-cn-2020-curriculum_standard-all.entries.json";
const pdfPath = "tmp/pdfs/high-school-math-curriculum-standard-2017-2020.pdf";
const outputPath =
  "data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json";
const reportPath = "reports/g1-math-candidate-route-2026-08-28.md";
const manifestRecordId = "gaokao-cn-2020-curriculum_standard-all";
const expectedPdfSha256 =
  "cc4d3a20daa09f5185037e93fbacd58f7df1147392e3dae4bf261c3700ba4195";
const builtAt = "2026-08-28T15:00:00+08:00";

const themes = [
  theme("g1-math-theme-01-preparatory", 1, "预备知识", [14, 18], [22, 26]),
  theme("g1-math-theme-02-functions", 2, "函数", [18, 24], [26, 32]),
  theme("g1-math-theme-03-geometry-algebra", 3, "几何与代数", [25, 30], [33, 38]),
  theme("g1-math-theme-04-probability-statistics", 4, "概率与统计", [30, 34], [38, 42]),
  theme("g1-math-theme-05-modeling-inquiry", 5, "数学建模活动与数学探究活动", [34, 36], [42, 44]),
];

const units = [
  unit({
    id: "g1-math-required-01-sets",
    order: 1,
    themeId: themes[0].id,
    title: "集合",
    printedPages: [15],
    pdfPages: [23],
    evidenceSummary: "课程标准在集合单元中覆盖集合表示、基本关系、并交补运算与 Venn 图。",
    prerequisites: [],
    externalPrerequisites: ["能读写整数、区间和基本代数符号"],
    objectives: [
      "能在自然语言、图形语言与符号语言之间转换集合信息。",
      "能判断包含、相等关系，并完成并集、交集和补集运算。",
      "能用 Venn 图检查分类是否遗漏或重复。",
    ],
    methods: [
      "先明确全集、研究对象和元素判定条件。",
      "再选列举法、描述法或图示法表达集合。",
      "按元素是否同时或至少属于一个集合完成交、并运算。",
      "最后用边界值和 Venn 图复核结果。",
    ],
    example: problem(
      "example",
      "设全集 U={-2,-1,0,1,2,3}，A={x∈U｜-1≤x<3}，B={-1,1,3}。求 A∩B 与 U 中 A 的补集。",
      ["由条件列出 A={-1,0,1,2}。", "共同元素为 -1、1。", "从 U 中去掉 A 的元素，剩下 -2、3。"],
      "A∩B={-1,1}，∁_U A={-2,3}",
    ),
    exercises: [
      problem("easy", "用列举法表示小于 5 的正偶数组成的集合。", ["依次检查 1、2、3、4。"], "{2,4}"),
      problem(
        "medium",
        "某班 30 人中，18 人参加数学社，12 人参加编程社，5 人同时参加。至少参加一个社团的有多少人？",
        ["使用容斥：18+12-5。"],
        "25 人",
      ),
      problem(
        "gaokao_candidate",
        "已知 A={1,2}，B={x∈R｜1≤x≤a}。若 A⊆B，求实数 a 的取值范围。",
        ["A 的两个元素都要属于 B。", "元素 2∈B 给出 a≥2；此时 1 也属于 B。"],
        "a≥2",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-02-common-logic",
    order: 2,
    themeId: themes[0].id,
    title: "常用逻辑用语",
    printedPages: [15, 16],
    pdfPages: [23, 24],
    evidenceSummary: "课程标准覆盖必要、充分、充要条件，全称量词、存在量词及命题否定。",
    prerequisites: [prerequisite("g1-math-required-01-sets", "required", "用集合包含关系检查条件范围")],
    externalPrerequisites: ["能判断简单陈述的真假"],
    objectives: [
      "能区分必要条件、充分条件与充要条件。",
      "能正确使用全称量词、存在量词并写出命题否定。",
      "能用集合包含或反例检查条件关系。",
    ],
    methods: [
      "把条件 p、结论 q 分别翻译成对象范围。",
      "检查 p⇒q 与 q⇒p 是否分别成立。",
      "否定量词命题时交换量词并否定结论。",
      "对不成立的方向给出一个明确反例。",
    ],
    example: problem(
      "example",
      "在实数范围内，p：x>2，q：x²>4。判断 p 是 q 的什么条件。",
      ["若 x>2，则 x²>4，所以 p⇒q。", "取 x=-3，有 q 成立但 p 不成立，所以 q⇒p 不成立。"],
      "p 是 q 的充分不必要条件",
    ),
    exercises: [
      problem("easy", "写出命题“∀x∈R，x²+1>0”的否定。", ["全称量词改为存在量词，结论取否定。"], "∃x∈R，x²+1≤0"),
      problem(
        "medium",
        "若 p：x>1 是 q：x>m 的充分条件，求 m 的取值范围。",
        ["需要 (1,+∞)⊆(m,+∞)。", "左端点关系给出 m≤1。"],
        "m≤1",
      ),
      problem(
        "gaokao_candidate",
        "p：x²-2x≤0，q：x∈[a,a+2]。若 p 是 q 的充分条件，求 a。",
        ["p 的解集为 [0,2]。", "长度同为 2 的闭区间满足 [0,2]⊆[a,a+2]，只能完全重合。"],
        "a=0",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-03-equality-inequality",
    order: 3,
    themeId: themes[0].id,
    title: "相等关系与不等关系",
    printedPages: [16, 17],
    pdfPages: [24, 25],
    evidenceSummary: "课程标准要求理解等式与不等式性质，并掌握基本不等式及简单最值应用。",
    prerequisites: [
      prerequisite("g1-math-required-01-sets", "required", "用解集表达不等关系"),
      prerequisite("g1-math-required-02-common-logic", "recommended", "判断等价变形条件"),
    ],
    externalPrerequisites: ["会做整式变形与一元一次不等式"],
    objectives: [
      "能在满足条件时进行等式和不等式的等价变形。",
      "能使用基本不等式解决简单最值问题。",
      "能说明取等条件，避免只有界而没有最值。",
    ],
    methods: [
      "先写清变量范围与每一步变形条件。",
      "识别和、积、平方等适用结构。",
      "使用基本不等式给出界。",
      "单独验证取等条件是否能在题设中实现。",
    ],
    example: problem(
      "example",
      "当 x>0 时，求 x+4/x 的最小值。",
      ["由基本不等式 x+4/x≥2√(x·4/x)=4。", "当 x=4/x，即 x=2 时取等。"],
      "最小值为 4，在 x=2 时取得",
    ),
    exercises: [
      problem("easy", "解不等式 2x-3<5。", ["两边加 3 后除以正数 2。"], "x<4"),
      problem(
        "medium",
        "正数 a、b 满足 a+b=10，求 ab 的最大值。",
        ["由 (a+b)²≥4ab，得 ab≤25。", "a=b=5 时取等。"],
        "最大值 25",
      ),
      problem(
        "gaokao_candidate",
        "若 x²-2ax+a+2≥0 对一切实数 x 成立，求 a 的取值范围。",
        ["二次项系数为正，需判别式不大于 0。", "4a²-4(a+2)≤0，即 (a-2)(a+1)≤0。"],
        "-1≤a≤2",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-04-quadratic-function-view",
    order: 4,
    themeId: themes[0].id,
    title: "从函数观点看一元二次方程和一元二次不等式",
    printedPages: [17],
    pdfPages: [25],
    evidenceSummary: "课程标准把二次函数零点、方程实根和一元二次不等式解集联系起来。",
    prerequisites: [prerequisite("g1-math-required-03-equality-inequality", "required", "先掌握不等式与解集")],
    externalPrerequisites: ["了解初中二次函数图像与判别式"],
    objectives: [
      "能从二次函数图像判断方程实根个数。",
      "能用图像在 x 轴上方或下方的位置写出不等式解集。",
      "能在函数、方程和不等式三种语言之间转换。",
    ],
    methods: [
      "把方程或不等式左边记为二次函数 f(x)。",
      "求零点或用判别式判断零点数量。",
      "结合开口方向画出符号草图。",
      "按 f(x) 的正负读取区间并检查端点。",
    ],
    example: problem(
      "example",
      "解不等式 x²-5x+6≤0。",
      ["对应函数零点为 2、3，且抛物线开口向上。", "函数在两零点之间不大于 0，并包含端点。"],
      "x∈[2,3]",
    ),
    exercises: [
      problem("easy", "方程 x²+2x+5=0 有几个实根？", ["判别式 Δ=4-20=-16<0。"], "0 个"),
      problem(
        "medium",
        "解不等式 (x-1)(x+3)>0。",
        ["零点为 -3、1，二次项系数为正。", "函数在两侧为正。"],
        "(-∞,-3)∪(1,+∞)",
      ),
      problem(
        "gaokao_candidate",
        "关于 x 的方程 x²-2ax+1=0 有两个不同的正实根，求 a 的取值范围。",
        ["两个不同实根要求 Δ=4a²-4>0。", "根和 2a>0、根积 1>0，结合得到 a>1。"],
        "a>1",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-05-function-concept-properties",
    order: 5,
    themeId: themes[1].id,
    title: "函数概念与性质",
    printedPages: [19, 20],
    pdfPages: [27, 28],
    evidenceSummary: "课程标准覆盖函数概念、表示、定义域与单调性、最值、奇偶性和周期性等性质。",
    prerequisites: [prerequisite("g1-math-required-01-sets", "required", "定义域和值域使用集合语言")],
    externalPrerequisites: ["了解变量依赖和初中函数图像"],
    objectives: [
      "能从变量依赖关系建立函数，并确定定义域。",
      "能用解析式、表格和图像表示函数。",
      "能用图像或定义判断单调性、最值与奇偶性。",
    ],
    methods: [
      "先确定自变量允许取值，写出定义域。",
      "选择解析式、表格或图像表达对应关系。",
      "按区间比较函数值，判断单调和最值。",
      "用 f(-x) 与 f(x) 的关系检查奇偶性并回看定义域对称性。",
    ],
    example: problem(
      "example",
      "求函数 f(x)=√(2-x)+1/(x+1) 的定义域，并求 f(0)。",
      ["根式要求 x≤2，分母要求 x≠-1。", "代入 x=0 得 √2+1。"],
      "定义域为 (-∞,-1)∪(-1,2]，f(0)=√2+1",
    ),
    exercises: [
      problem("easy", "已知 f(x)=2x+1，求 f(3)。", ["把 x=3 代入解析式。"], "7"),
      problem(
        "medium",
        "求 f(x)=x²-4x+5 在区间 [0,3] 上的值域。",
        ["配方得 f(x)=(x-2)²+1。", "最小值为 1；比较端点得最大值 f(0)=5。"],
        "[1,5]",
      ),
      problem(
        "gaokao_candidate",
        "函数 f(x)=x+a/x 在 [1,2] 上单调递增，求 a 的取值范围。",
        ["对 1≤x₁<x₂≤2，f(x₂)-f(x₁)=(x₂-x₁)(1-a/(x₁x₂))。", "要始终不小于 0；x₁x₂ 可无限接近 1，因此 a≤1，且该条件也充分。"],
        "a≤1",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-06-power-exponential-logarithmic",
    order: 6,
    themeId: themes[1].id,
    title: "幂函数、指数函数、对数函数",
    printedPages: [20, 21],
    pdfPages: [28, 29],
    evidenceSummary: "课程标准覆盖幂、指数、对数的概念与运算，以及典型图像、单调性和互为反函数关系。",
    prerequisites: [prerequisite("g1-math-required-05-function-concept-properties", "required", "用函数语言研究图像与性质")],
    externalPrerequisites: ["掌握整数指数幂和根式运算"],
    objectives: [
      "能进行基本指数与对数运算并说明定义条件。",
      "能根据底数判断指数函数、对数函数的单调性。",
      "能利用图像和换元解决简单方程或实际增长问题。",
    ],
    methods: [
      "先检查底数、真数和变量范围。",
      "用同底化、换元或对数运算化简。",
      "借助单调性筛选或验证解。",
      "把答案代回原式检查定义域。",
    ],
    example: problem(
      "example",
      "解方程 2^(x+1)=8。",
      ["把 8 写成 2³。", "同底且底数不为 1，所以 x+1=3。"],
      "x=2",
    ),
    exercises: [
      problem("easy", "计算 log₂8。", ["2³=8。"], "3"),
      problem(
        "medium",
        "解方程 log₂(x-1)+log₂(x+1)=3。",
        ["定义域要求 x>1。", "合并为 log₂(x²-1)=3，得 x²=9。", "只保留 x=3。"],
        "x=3",
      ),
      problem(
        "gaokao_candidate",
        "解方程 2^x+2^(-x)=5/2。",
        ["令 t=2^x>0，则 t+1/t=5/2。", "化为 2t²-5t+2=0，得 t=2 或 1/2。"],
        "x=1 或 x=-1",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-07-trigonometric-functions",
    order: 7,
    themeId: themes[1].id,
    title: "三角函数",
    printedPages: [21, 22],
    pdfPages: [29, 30],
    evidenceSummary: "课程标准覆盖角与弧度、三角函数概念和性质、同角关系、恒等变换及简单应用。",
    prerequisites: [prerequisite("g1-math-required-05-function-concept-properties", "required", "从函数视角理解周期、单调和最值")],
    externalPrerequisites: ["了解直角三角形中的锐角三角比"],
    objectives: [
      "能在角度制与弧度制之间转换。",
      "能用单位圆理解正弦、余弦、正切的定义与性质。",
      "能使用同角关系和基本恒等变换解决问题。",
    ],
    methods: [
      "先统一角度单位并确定角所在象限。",
      "在单位圆或函数图像上判断符号和范围。",
      "选用同角、诱导或和差关系化简。",
      "对方程在指定区间内逐一列解并验重。",
    ],
    example: problem(
      "example",
      "求 sin75° 的精确值。",
      ["写成 sin(45°+30°)。", "用和角公式得到 √2/2·√3/2+√2/2·1/2。"],
      "(√6+√2)/4",
    ),
    exercises: [
      problem("easy", "把 150° 化为弧度。", ["乘以 π/180。"], "5π/6"),
      problem(
        "medium",
        "已知 sinα=3/5，且 α 在第二象限，求 cosα 与 tanα。",
        ["由平方关系得 |cosα|=4/5。", "第二象限余弦为负，再求正切。"],
        "cosα=-4/5，tanα=-3/4",
      ),
      problem(
        "gaokao_candidate",
        "在 [0,2π) 内解方程 2sin²x-3sinx+1=0。",
        ["因式分解得 (2sinx-1)(sinx-1)=0。", "分别求 sinx=1/2 与 sinx=1 的区间内解。"],
        "x=π/6、π/2、5π/6",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-08-function-applications",
    order: 8,
    themeId: themes[1].id,
    title: "函数应用",
    printedPages: [22, 23],
    pdfPages: [30, 31],
    evidenceSummary: "课程标准覆盖二分法求近似解，以及用函数模型描述和解决现实问题。",
    prerequisites: [
      prerequisite("g1-math-required-05-function-concept-properties", "required", "选择并解释函数模型"),
      prerequisite("g1-math-required-06-power-exponential-logarithmic", "recommended", "比较线性、指数与对数增长"),
      prerequisite("g1-math-required-07-trigonometric-functions", "recommended", "处理周期变化模型"),
    ],
    externalPrerequisites: ["能从文字题中识别变量与单位"],
    objectives: [
      "能用函数零点与二分法得到方程近似解区间。",
      "能根据情境选择线性、二次或指数等模型。",
      "能解释参数、检验结果并说明模型限制。",
    ],
    methods: [
      "定义自变量、因变量、单位和有效范围。",
      "选择模型并用已知条件确定参数。",
      "计算或借助图像寻找结果。",
      "回到情境检查量纲、范围和合理性。",
    ],
    example: problem(
      "example",
      "用二分法把方程 x³+x-1=0 在 [0,1] 内的根缩小到长度为 1/4 的区间。",
      ["f(0)<0、f(1)>0。", "f(1/2)<0，根在 [1/2,1]。", "f(3/4)>0，根在 [1/2,3/4]。"],
      "根所在区间可取 [1/2,3/4]",
    ),
    exercises: [
      problem("easy", "某服务费用模型为 C(x)=50+3x，使用量 x=10 时费用是多少？", ["代入 x=10。"], "80"),
      problem(
        "medium",
        "某培养物初始数量为 100，每小时增长 20%。3 小时后按模型 N(t)=100·1.2^t 估计数量。",
        ["代入 t=3，计算 100×1.728。"],
        "172.8",
      ),
      problem(
        "gaokao_candidate",
        "某产品售出 x 件的收入 R(x)=40x-x²，成本 C(x)=10x+100，0≤x≤30。求利润最大值及对应销量。",
        ["利润 P(x)=R(x)-C(x)=-x²+30x-100。", "配方得 P(x)=-(x-15)²+125。"],
        "x=15 时最大利润为 125",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-09-plane-vectors",
    order: 9,
    themeId: themes[2].id,
    title: "平面向量及其应用",
    printedPages: [25, 26],
    pdfPages: [33, 34],
    evidenceSummary: "课程标准覆盖向量概念与运算、基本定理、坐标表示、数量积及解三角形应用。",
    prerequisites: [prerequisite("g1-math-required-07-trigonometric-functions", "recommended", "数量积与解三角形使用三角关系")],
    externalPrerequisites: ["掌握平面直角坐标系和基本平面几何"],
    objectives: [
      "能理解向量的几何与代数表示并完成线性运算。",
      "能用坐标和数量积判断平行、垂直与夹角。",
      "能用向量方法解决简单几何或物理问题。",
    ],
    methods: [
      "选择合适原点和基底，把几何关系坐标化。",
      "把目标向量写成已知向量的线性组合。",
      "用坐标运算或数量积处理长度和角度。",
      "把计算结果还原为几何结论并检查方向。",
    ],
    example: problem(
      "example",
      "已知向量 a=(1,2)，b=(3,-1)，求 2a-b 与 a·b。",
      ["2a=(2,4)，逐坐标减去 b。", "数量积为 1×3+2×(-1)。"],
      "2a-b=(-1,5)，a·b=1",
    ),
    exercises: [
      problem("easy", "求向量 (3,4) 的模。", ["计算 √(3²+4²)。"], "5"),
      problem(
        "medium",
        "若向量 (1,λ) 与 (2,-1) 垂直，求 λ。",
        ["垂直时数量积为 0：2-λ=0。"],
        "λ=2",
      ),
      problem(
        "gaokao_candidate",
        "在平面直角坐标系中，A(0,0)、B(4,0)、C(1,3)，点 P 满足 AP=(1/2)AB+(1/3)AC。求 PB。",
        ["AB=(4,0)，AC=(1,3)，所以 AP=(7/3,1)。", "P=(7/3,1)，再用两点距离公式求 PB。"],
        "PB=√34/3",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-10-complex-numbers",
    order: 10,
    themeId: themes[2].id,
    title: "复数",
    printedPages: [26, 27],
    pdfPages: [34, 35],
    evidenceSummary: "课程标准覆盖复数概念、代数表示与四则运算，并把几何意义列为基础内容。",
    prerequisites: [prerequisite("g1-math-required-03-equality-inequality", "recommended", "从实数系与方程求解过渡到数系扩充")],
    externalPrerequisites: ["会进行实数与整式的四则运算"],
    objectives: [
      "能解释引入复数的需要并识别实部、虚部。",
      "能进行复数代数形式的四则运算。",
      "能把复数与复平面中的点联系起来。",
    ],
    methods: [
      "把复数写成 a+bi 并标出实部和虚部。",
      "按整式规则展开，再用 i²=-1 化简。",
      "比较复数相等时分别比较实部和虚部。",
      "需要几何解释时映射到点 (a,b)。",
    ],
    example: problem(
      "example",
      "计算 (1+2i)(3-i)。",
      ["展开得 3-i+6i-2i²。", "用 i²=-1 化简。"],
      "5+5i",
    ),
    exercises: [
      problem("easy", "计算 i²。", ["使用虚数单位的定义。"], "-1"),
      problem(
        "medium",
        "若 z+z̄=6，z-z̄=4i，求 z。",
        ["设 z=a+bi，则 2a=6、2bi=4i。"],
        "z=3+2i",
      ),
      problem(
        "gaokao_candidate",
        "复数 z 为实数，且 |z-(1+i)|=√2，求 z。",
        ["令 z=x∈R，则 (x-1)²+1=2。", "解得 x-1=±1。"],
        "z=0 或 z=2",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-11-solid-geometry-intro",
    order: 11,
    themeId: themes[2].id,
    title: "立体几何初步",
    printedPages: [27, 28, 29],
    pdfPages: [35, 36, 37],
    evidenceSummary: "课程标准覆盖基本立体图形、空间点线面位置关系、平行垂直性质与简单度量。",
    prerequisites: [],
    externalPrerequisites: ["掌握初中平面几何、勾股定理及常见几何体"],
    objectives: [
      "能识别基本空间图形并画出直观图。",
      "能用规范语言描述点、线、面的位置关系。",
      "能证明简单平行或垂直命题并计算基本体积、距离或角。",
    ],
    methods: [
      "先画直观图并标出已知关系。",
      "把空间结论转化为可使用的线线或线面关系。",
      "选择基本事实、定理或截面完成论证。",
      "度量问题再构造直角三角形并检查单位。",
    ],
    example: problem(
      "example",
      "一个长方体的长、宽、高分别为 2、3、4，求其体对角线长度。",
      ["底面对角线为 √(2²+3²)=√13。", "体对角线为 √(13+4²)。"],
      "√29",
    ),
    exercises: [
      problem("easy", "圆柱底面半径为 2、高为 3，求体积。", ["使用 V=πr²h。"], "12π"),
      problem(
        "medium",
        "一个球内切于棱长为 2 的正方体，求球的体积。",
        ["球直径等于正方体棱长，所以半径为 1。", "代入 V=4πr³/3。"],
        "4π/3",
      ),
      problem(
        "gaokao_candidate",
        "在棱长为 2 的正方体 ABCD-A₁B₁C₁D₁ 中，求直线 AC₁ 与平面 ABCD 所成角的正弦值。",
        ["AC₁ 在底面的投影为 AC。", "AC=2√2，CC₁=2，AC₁=2√3。", "所成角正弦为 CC₁/AC₁。"],
        "√3/3",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-12-probability",
    order: 12,
    themeId: themes[3].id,
    title: "概率",
    printedPages: [31],
    pdfPages: [39],
    evidenceSummary: "课程标准覆盖随机事件与概率、古典概型、频率估计以及事件独立性。",
    prerequisites: [prerequisite("g1-math-required-01-sets", "required", "事件的并、交、互斥使用集合语言")],
    externalPrerequisites: ["会进行分数运算与简单计数"],
    objectives: [
      "能建立样本空间并表示随机事件。",
      "能在等可能前提下计算古典概型概率。",
      "能区分互斥与独立，并解释频率和概率的关系。",
    ],
    methods: [
      "先列清试验、样本点和是否等可能。",
      "用集合表示目标事件及其并、交、补关系。",
      "选择计数、加法、乘法或独立性公式计算。",
      "检查概率是否位于 [0,1] 并用情境解释。",
    ],
    example: problem(
      "example",
      "同时抛掷两枚均匀硬币，恰有一枚正面朝上的概率是多少？",
      ["四个等可能结果为 正正、正反、反正、反反。", "有利结果有 2 个。"],
      "1/2",
    ),
    exercises: [
      problem("easy", "掷一枚均匀六面骰子，点数大于 4 的概率是多少？", ["有利点数为 5、6，共 2 个。"], "1/3"),
      problem(
        "medium",
        "袋中有 3 个红球、2 个蓝球，不放回连续取 2 球，两球都是红球的概率是多少？",
        ["第一次红球概率 3/5，第二次在已取红球条件下为 2/4。", "相乘得 3/10。"],
        "3/10",
      ),
      problem(
        "gaokao_candidate",
        "事件 A、B 相互独立，P(A)=1/2，P(B)=1/3。求 A、B 中恰有一个发生的概率。",
        ["恰有一个发生分为 A∩B̄ 与 Ā∩B。", "由独立性得 1/2×2/3+1/2×1/3。"],
        "1/2",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-13-statistics",
    order: 13,
    themeId: themes[3].id,
    title: "统计",
    printedPages: [31, 32, 33],
    pdfPages: [39, 40, 41],
    evidenceSummary: "课程标准覆盖数据来源、抽样、统计图表，以及用样本估计总体的集中和离散特征。",
    prerequisites: [prerequisite("g1-math-required-12-probability", "recommended", "理解抽样随机性与统计推断的不确定性")],
    externalPrerequisites: ["会计算平均数并读取基础图表"],
    objectives: [
      "能根据实际问题选择合适的数据获取与抽样方法。",
      "能选择统计图表并计算集中趋势、离散程度和百分位数。",
      "能用样本估计总体，并说明结论的不确定性。",
    ],
    methods: [
      "先明确总体、样本、变量和数据来源。",
      "检查抽样方法是否可能产生系统偏差。",
      "选择图表和数字特征描述中心、波动与形状。",
      "从样本推向总体时写出适用范围和不确定性。",
    ],
    example: problem(
      "example",
      "数据 2、4、4、6、9 的平均数和中位数分别是多少？",
      ["总和为 25，除以 5 得平均数 5。", "排序后中间的第三个数为 4。"],
      "平均数 5，中位数 4",
    ),
    exercises: [
      problem("easy", "求数据 70、80、90 的平均数。", ["三数之和除以 3。"], "80"),
      problem(
        "medium",
        "两个年级分别有 40 人和 60 人，按人数比例分层抽取 20 人，应各抽多少人？",
        ["两层占比为 40% 和 60%。", "分别用 20 乘相应比例。"],
        "8 人和 12 人",
      ),
      problem(
        "gaokao_candidate",
        "甲组数据为 68、70、72、74、76，乙组为 70、71、72、73、74。比较两组平均水平和稳定性。",
        ["两组平均数都为 72。", "甲组方差为 8，乙组方差为 2。", "平均水平相同，乙组波动更小。"],
        "两组平均水平相同，乙组更稳定",
      ),
    ],
  }),
  unit({
    id: "g1-math-required-14-modeling-inquiry",
    order: 14,
    themeId: themes[4].id,
    title: "数学建模活动与数学探究活动",
    printedPages: [34, 35, 36],
    pdfPages: [42, 43, 44],
    evidenceSummary: "课程标准给出从现实情境提出问题、建模求解、检验改进的过程，并要求完成课题研究。",
    prerequisites: [
      prerequisite("g1-math-required-08-function-applications", "required", "用函数建立、求解和检验模型"),
      prerequisite("g1-math-required-13-statistics", "recommended", "用数据支持模型与结论"),
    ],
    externalPrerequisites: ["能整理资料、说明假设并撰写简短报告"],
    objectives: [
      "能从现实情境中提出可计算、可检验的问题。",
      "能说明假设、变量、参数并建立数学模型。",
      "能求解、检验、修正模型并交流研究结果。",
    ],
    methods: [
      "描述情境并把模糊问题改写为明确问题。",
      "提出假设，定义变量、参数和有效范围。",
      "建立模型并计算或模拟结果。",
      "用数据或常识检验结果，不合实际时返回修改模型。",
      "整理过程、限制与结论，形成可复核报告。",
    ],
    example: problem(
      "example",
      "一张 20 cm×14 cm 的长方形纸板，四角各剪去边长 x cm 的正方形后折成无盖盒。建立体积模型，并求 x=2 时的体积。",
      ["盒底长为 20-2x，宽为 14-2x，高为 x。", "有效范围为 0<x<7。", "代入 x=2 得 16×10×2。"],
      "V(x)=x(20-2x)(14-2x)，0<x<7；V(2)=320 cm³",
    ),
    exercises: [
      problem(
        "easy",
        "出租车前 3 km 收 10 元，超过部分每千米 2 元。写出 x≥3 时费用模型并求 7 km 费用。",
        ["超过里程为 x-3。", "费用 C(x)=10+2(x-3)。"],
        "C(x)=2x+4，C(7)=18 元",
      ),
      problem(
        "medium",
        "水箱初有 200 L 水，每分钟流入 8 L、流出 3 L。建立 t 分钟后的水量模型，并求达到 300 L 的时间。",
        ["净流入速度为 5 L/min。", "V(t)=200+5t，令 V=300。"],
        "V(t)=200+5t，20 分钟",
      ),
      problem(
        "gaokao_candidate",
        "一座抛物线拱门关于 y 轴对称，地面端点为 (-4,0)、(4,0)，最高点为 (0,8)。建立拱顶模型，并求能通过的高度不低于 4 的最大水平宽度。",
        ["设 y=8+ax²，代入 (4,0) 得 a=-1/2。", "解 8-x²/2≥4，得 |x|≤2√2。", "左右边界距离为 4√2。"],
        "y=8-x²/2（-4≤x≤4），最大宽度 4√2",
      ),
    ],
  }),
];

const manifestRecord = readJsonLines(manifestPath).find(
  (record) => record.id === manifestRecordId,
);
assert(manifestRecord, `missing manifest record ${manifestRecordId}`);
assert(
  manifestRecord.publisher === "中华人民共和国教育部" &&
    manifestRecord.official_url ===
      "https://www.moe.gov.cn/srcsite/A26/s8001/202006/t20200603_462199.html" &&
    manifestRecord.collection_status === "downloaded",
  "manifest record is not the expected official downloaded archive",
);
const actualPdfSha256 = sha256(readFileSync(resolve(workspaceRoot, pdfPath)));
assert(actualPdfSha256 === expectedPdfSha256, "local math curriculum PDF digest changed");
const archiveEntries = JSON.parse(
  readFileSync(resolve(workspaceRoot, archiveIndexPath), "utf8"),
);
const mathArchiveEntry = archiveEntries.find(
  (entry) => entry.bytes === 10_450_629 && entry.crc32 === "6f020a0c",
);
assert(mathArchiveEntry, "math PDF member is missing from the official archive index");

validateThemesAndUnits(themes, units);

const route = {
  schemaVersion: "g1-math-candidate-route-v1",
  routeId: "g1-gaokao-math-required-candidate-route-v1",
  title: "高一数学候选课程路线（必修 5 主题 14 单元）",
  builtAt,
  scope: {
    grade: "g1",
    track: "gaokao",
    subject: "math",
    region: "CN",
    curriculumCategory: "required",
    routeKind: "candidate_route",
  },
  governance: {
    academicReviewStatus: "pending_academic_review",
    productEligible: false,
    formalCourse: false,
    officialSemesterArrangement: false,
    officialUnitDependencyClaim: false,
    masteryConclusion: false,
    studentProgressWritable: true,
    studentProgressScope: "self_reported_candidate_preview_only",
    publicRecommendationEligible: false,
    g1ProductImplementationStatus: "candidate_preview_wired",
    boundaryNotice:
      "本数据包是根据国家课程标准内容范围整理的项目候选路线。14 个单元名称与主题归属来自标准；路线顺序、先修关系、目标、方法、例题和练习均为待学术审核的项目草案，不是教育部规定的学期编排、正式课程、考试结论或学生掌握结论。",
  },
  sourceBasis: {
    archiveManifest: {
      manifestPath,
      recordId: manifestRecord.id,
      title: manifestRecord.title,
      publisher: manifestRecord.publisher,
      officialUrl: manifestRecord.official_url,
      downloadUrl: manifestRecord.download_url,
      publishedAt: manifestRecord.published_at,
      archiveSha256: manifestRecord.sha256,
      rightsStatus: manifestRecord.rights_status,
    },
    extractedMathPdf: {
      path: pdfPath,
      sha256: actualPdfSha256,
      pageCount: 188,
      archiveIndexPath,
      archiveEntryByteSize: mathArchiveEntry.bytes,
      archiveEntryCrc32: mathArchiveEntry.crc32,
      pageOffsetRule: "本数据包所引课程标准印刷页 13—36 对应 PDF 页 21—44（PDF 页=印刷页+8）。",
    },
    visualReview: {
      status: "visually_checked",
      reviewedAt: builtAt,
      printedPages: range(13, 36),
      pdfPages: range(21, 44),
      renderedPageDirectory: "tmp/pdfs/g1-route-standard-pages",
      tableEvidence: {
        printedPages: [13, 14],
        pdfPages: [21, 22],
        finding: "表 1 可视确认 5 个必修主题、14 个单元和 8 学分 144 课时建议。",
      },
      useBoundary: "仅作结构和页码核对；学习目标均为短句转述，题目与解析为项目原创草案。",
    },
  },
  routeDesign: {
    sequenceStatus: "project_authored_candidate_sequence",
    prerequisiteStatus: "project_authored_candidate_inference",
    adaptiveUseStatus: "candidate_demo_wired",
    detailInteractionStatus: "candidate_preview_wired",
  },
  summary: {
    themeCount: themes.length,
    unitCount: units.length,
    unitCountByTheme: Object.fromEntries(
      themes.map((candidate) => [
        candidate.id,
        units.filter((entry) => entry.themeId === candidate.id).length,
      ]),
    ),
    originalExampleCount: units.length,
    originalExerciseDraftCount: units.length * 3,
    difficultyLevels: ["easy", "medium", "gaokao_candidate"],
  },
  themes,
  units,
};

route.integrity = {
  algorithm: "sha256",
  canonicalization: "JSON.stringify before integrity field",
  payloadSha256: sha256(JSON.stringify(route)),
};

write(outputPath, `${JSON.stringify(route, null, 2)}\n`);
write(reportPath, renderReport(route));

process.stdout.write(
  `${JSON.stringify({
    status: "ok",
    routeId: route.routeId,
    themes: route.summary.themeCount,
    units: route.summary.unitCount,
    examples: route.summary.originalExampleCount,
    exerciseDrafts: route.summary.originalExerciseDraftCount,
    academicReviewStatus: route.governance.academicReviewStatus,
    productEligible: route.governance.productEligible,
    outputs: [outputPath, reportPath],
  })}\n`,
);

function theme(id, order, title, printedPages, pdfPages) {
  return {
    id,
    order,
    title,
    academicReviewStatus: "pending_academic_review",
    productEligible: false,
    standardBasis: {
      manifestRecordId,
      printedPages,
      pdfPages,
      evidenceType: "official_curriculum_standard_structure",
    },
  };
}

function unit(candidate) {
  return {
    id: candidate.id,
    order: candidate.order,
    themeId: candidate.themeId,
    title: candidate.title,
    academicReviewStatus: "pending_academic_review",
    productEligible: false,
    formalCourse: false,
    officialSemesterArrangement: false,
    masteryConclusion: false,
    recommendationStatus: "pending_academic_review",
    standardBasis: {
      manifestRecordId,
      printedPages: candidate.printedPages,
      pdfPages: candidate.pdfPages,
      evidenceType: "official_curriculum_standard_paraphrase",
      evidenceSummary: candidate.evidenceSummary,
      contentCopiedVerbatim: false,
      visuallyChecked: true,
    },
    prerequisites: candidate.prerequisites,
    externalPrerequisites: candidate.externalPrerequisites,
    clickableDetail: {
      label: `查看“${candidate.title}”候选详情`,
      action: "open_candidate_detail",
      href: `${reportPath}#${candidate.id}`,
      payloadEmbeddedInJson: true,
      publicProductEnabled: false,
      productWiringStatus: "not_wired",
    },
    learningObjectives: candidate.objectives,
    methodSteps: candidate.methods,
    originalExample: candidate.example,
    practiceDrafts: candidate.exercises,
  };
}

function prerequisite(nodeId, strength, rationale) {
  return {
    nodeId,
    strength,
    rationale,
    relationshipStatus: "pending_academic_review",
    officialDependencyClaim: false,
  };
}

function problem(level, prompt, solutionSteps, answer) {
  return {
    level,
    origin: "project_authored_original_draft",
    copiedFromCurriculumStandard: false,
    officialGaokaoItem: false,
    academicReviewStatus: "pending_academic_review",
    productEligible: false,
    prompt,
    solutionSteps,
    answer,
    difficultyBoundary:
      level === "gaokao_candidate"
        ? "仅表示项目拟定的高考衔接候选难度，不是高考真题或官方难度认定。"
        : "项目拟定难度，待教师审核。",
  };
}

function validateThemesAndUnits(candidateThemes, candidateUnits) {
  assert(candidateThemes.length === 5, "expected exactly five required themes");
  assert(candidateUnits.length === 14, "expected exactly fourteen required units");
  const expectedCounts = [4, 4, 3, 2, 1];
  const themeIds = new Set(candidateThemes.map((candidate) => candidate.id));
  const unitIds = new Set(candidateUnits.map((candidate) => candidate.id));
  assert(themeIds.size === candidateThemes.length, "duplicate theme id");
  assert(unitIds.size === candidateUnits.length, "duplicate unit id");
  for (const [index, candidateTheme] of candidateThemes.entries()) {
    assert(candidateTheme.order === index + 1, "theme order is not contiguous");
    assert(
      candidateUnits.filter((candidate) => candidate.themeId === candidateTheme.id).length ===
        expectedCounts[index],
      `unexpected unit count for ${candidateTheme.id}`,
    );
  }
  for (const [index, candidate] of candidateUnits.entries()) {
    assert(candidate.order === index + 1, "unit order is not contiguous");
    assert(themeIds.has(candidate.themeId), `unknown theme ${candidate.themeId}`);
    assert(candidate.standardBasis.printedPages.length > 0, "missing printed page basis");
    assert(
      candidate.standardBasis.pdfPages.every(
        (page, pageIndex) => page === candidate.standardBasis.printedPages[pageIndex] + 8,
      ),
      `page offset mismatch for ${candidate.id}`,
    );
    assert(candidate.learningObjectives.length >= 2, `too few objectives for ${candidate.id}`);
    assert(candidate.methodSteps.length >= 3, `too few method steps for ${candidate.id}`);
    assert(candidate.originalExample.level === "example", `missing example for ${candidate.id}`);
    assert(
      candidate.practiceDrafts.map((entry) => entry.level).join("|") ===
        "easy|medium|gaokao_candidate",
      `difficulty drafts incomplete for ${candidate.id}`,
    );
    for (const relation of candidate.prerequisites) {
      const target = candidateUnits.find((entry) => entry.id === relation.nodeId);
      assert(target && target.order < candidate.order, `invalid prerequisite for ${candidate.id}`);
    }
  }
}

function renderReport(routeData) {
  const rows = routeData.units
    .map((candidate) => {
      const themeTitle = routeData.themes.find((entry) => entry.id === candidate.themeId).title;
      const prerequisiteTitles = candidate.prerequisites.length
        ? candidate.prerequisites
            .map((entry) => routeData.units.find((unitEntry) => unitEntry.id === entry.nodeId)?.title)
            .join("、")
        : "无路线内硬先修（另见外部先修）";
      return `| ${candidate.order} | [${escapeTable(candidate.title)}](#${candidate.id}) | ${themeTitle} | ${candidate.standardBasis.printedPages.join("、")} | ${prerequisiteTitles} | \`${candidate.academicReviewStatus}\` |`;
    })
    .join("\n");
  const detailSections = routeData.units
    .map(
      (candidate) => `\n<a id="${candidate.id}"></a>\n\n### ${candidate.order}. ${candidate.title}\n\n- 标准依据：课程标准印刷页 ${candidate.standardBasis.printedPages.join("、")}（PDF 页 ${candidate.standardBasis.pdfPages.join("、")}）；${candidate.standardBasis.evidenceSummary}\n- 候选先修：${candidate.prerequisites.length ? candidate.prerequisites.map((entry) => `${routeData.units.find((unitEntry) => unitEntry.id === entry.nodeId)?.title}（${entry.strength}）`).join("、") : "无路线内硬先修"}\n- 学习目标：${candidate.learningObjectives.join("；")}\n- 方法步骤：${candidate.methodSteps.join(" → ")}\n- 原创例题：${candidate.originalExample.prompt} 答案：${candidate.originalExample.answer}\n- 三层草案：${candidate.practiceDrafts.map((entry) => `${entry.level}：${entry.prompt}`).join("；")}\n- 状态：\`pending_academic_review\`；\`productEligible=false\`；已接入候选预览，可记录学生自报状态和演示测验，但不产生正式掌握结论。\n`,
    )
    .join("");
  return `# 高一数学候选课程路线数据包\n\n> 生成日期：2026-08-28\n> 状态：\`pending_academic_review\`，\`productEligible=false\`。\n\n## 结论边界\n\n本数据包完整列出教育部《普通高中数学课程标准（2017 年版 2020 年修订）》必修部分表 1 中的 5 个主题、14 个单元。单元名称与主题归属有课程标准依据；候选顺序、先修关系、学习目标、方法步骤、例题和练习是项目原创草案。它不是教育部规定的高一学期编排，不是正式课程，也不表示学生已经掌握。当前已接入产品候选预览：可保存学生自报的“学过/未学/待确认”状态、运行演示诊断并给出候选下一步，但所有结果仍是演示状态，不得作为正式掌握或成绩预测。\n\n## 来源与核对\n\n- 官方清单：\`${routeData.sourceBasis.archiveManifest.recordId}\`，发布者为中华人民共和国教育部。\n- 官方页面：<${routeData.sourceBasis.archiveManifest.officialUrl}>\n- 本地数学课程标准 PDF：\`${routeData.sourceBasis.extractedMathPdf.path}\`，SHA-256 \`${routeData.sourceBasis.extractedMathPdf.sha256}\`。\n- 已把 PDF 页 21—44 渲染并逐页可视核对；其中印刷页 13—14 的表 1 明确列出 5 个主题与 14 个单元，印刷页 15—36 提供各单元内容、教学提示和学业要求。\n- 课程标准内容只做短句转述；本包的 14 个例题与 42 个分层练习均为项目原创草案。\n\n## 全量单元状态\n\n| 顺序 | 单元 | 主题 | 标准印刷页 | 候选先修 | 状态 |\n| ---: | --- | --- | --- | --- | --- |\n${rows}\n\n## 详情\n${detailSections}\n## 审核最小清单\n\n- 数学教师逐节点检查标准映射、先修合理性、题意、答案与解析。\n- 对 \`gaokao_candidate\` 仅审核“衔接候选难度”，不得改写成真题或官方难度。\n- 审核通过前，不得把任何节点、题目或关系写入正式课程、正式掌握结论或公开推荐链；产品只可保存自报/演示状态。\n`;
}

function readJsonLines(relativePath) {
  return readFileSync(resolve(workspaceRoot, relativePath), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function write(relativePath, content) {
  const target = resolve(workspaceRoot, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function escapeTable(value) {
  return value.replaceAll("|", "\\|");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
