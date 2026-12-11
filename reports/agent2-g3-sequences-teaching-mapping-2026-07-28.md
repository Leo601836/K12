# Agent 2：高三数学“数列”学生教学映射设计

- 日期：2026-07-28
- 角色：教学映射 Agent（只读审查后形成设计）
- 范围：真实学生产品 `/product/`、数列知识图谱、内部方法论学生预演、三 Agent 数列 canary 与现有 D1/Drizzle 数据结构
- 本次变更：只新增本报告；未修改产品代码、数据库、学生目录或方法论审核状态

## 1. 结论先行

数列方法论最合适的学生落点不是一个孤立的“老师方法库”，而是嵌入现有高三闭环：

> 试卷失分证据 → 知识/方法诊断 → 数列子节点补弱任务 → 方法卡 → 例题拆解 → 同类与迁移练习 → 独立再测 → 证据记录

当前三 Agent 结果**还不能进入真实学生页面**。它只证明了 `g3-math-sequences` 父节点下存在两条互补、需保留署名的候选分支：

1. 赵礼显：例题练习后做同类题的“学习活动顺序”；
2. 一数：从数列基础到通项、求和的“课程顺序与公开方法标签”。

它没有证明统一解题算法、方法选择规则、自检点、常见错误或学习效果；一数来源的年级仍为 `unknown`。因此，下文把“可直接由现有证据支持的展示”和“需要教研新编并审核的教学内容”严格分开。

## 2. 已核对的真实产品边界

### 2.1 学生流程

`apps/web/public/product/index.html` 的高三高考数学实际导航为：

1. 试卷中心
2. 诊断报告
3. 补弱计划
4. 专项训练
5. 再测验证

高三高考数学作答必须绑定当前 `paperId + analysisId + studyPlanId + pathKey`。现有后端要求学习计划先完成，再允许专项练习；独立再测又要求同一试卷、分析、计划下先有一次正确的非再测练习。再测的服务端提示等级固定记录为 0，但这只表示平台未提供提示，不表示学生一定没有使用外部帮助。

### 2.2 学生图谱与内部预演

- 学生知识图谱当前把节点目标、题型、方法步骤和易错点明确标为“候选、待教研审核”。
- 学生端方法与教师资源只显示 `approved`；待审核候选保持内部隔离。
- `/internal/methodology-student-preview` 是受保护的学生界面同构预演，展示 Extractor、Fusion、Reviewer 及候选分支，不是学生发布页。
- 当前 canary 状态为 `evidenceGateStatus=ready`、`productGateStatus=internal_preview`、`finalStatus=human_review_required`、`recommendationStatus=pending_review`，还需学术主张、权利与留存、年级边界、推荐批准四道人工门。

## 3. 学生信息架构

### 3.1 三个入口，共用一个节点学习页

| 入口 | 学生看到什么 | 进入条件 | 用途 |
| --- | --- | --- | --- |
| 诊断报告 | “本题主要卡在：数列 → 某子节点 → 某考点/错误类型” | 有可追溯试题、原作答和分析 finding | 主入口，解释为什么学 |
| 补弱计划 | 一条绑定具体节点和方法卡版本的任务 | 学生确认并启动计划 | 执行入口，控制顺序与完成证据 |
| 知识图谱节点详情 | 节点目标、方法路径和已批准资源 | 内容与关联均已批准 | 自主探索入口，不替代试卷诊断 |

三个入口都进入同一个“节点学习页”，避免图谱、计划和训练各自维护一份不一致的方法内容。

### 3.2 节点学习页的五个区块

| 区块 | 必须展示 | 不应展示/不应声称 |
| --- | --- | --- |
| 1. 为什么学 | 来源试题、失分证据、目标节点、待解决考点 | 仅凭标签生成确定性诊断 |
| 2. 方法路径 | 已批准的方法卡；入口条件、适用任务、预计用时 | 待审核教师候选、教师排名、虚假的“最优方法” |
| 3. 例题拆解 | 先作答、逐步揭示、每步产物、自检点、失效条件 | 直接展示答案、把公开视频标题扩写成算法 |
| 4. 练习与自检 | 同构练习、变式迁移、混合选法、独立再测 | 单题正确即宣称“已掌握” |
| 5. 证据记录 | 练习/再测时间、题目版本、提示、作答与结果 | 仅凭页面停留时长或自报完成给掌握率 |

### 3.3 学生操作路径

```mermaid
flowchart LR
  A["试卷题目与原作答"] --> B["诊断到数列子节点和考点"]
  B --> C["生成并确认补弱计划任务"]
  C --> D["打开已批准的方法卡"]
  D --> E["先尝试例题，再逐步揭示"]
  E --> F["完成同构练习"]
  F --> G["完成不同表征或混合选法练习"]
  G --> H["独立再测"]
  H --> I["记录证据；通过或回到明确缺口"]
```

按当前 API 约束，计划中的全部任务完成后才进入专项训练。若将来希望“每学完一张方法卡立刻练一道”，必须先调整计划完成与练习准入契约，不能只改前端按钮。

## 4. 现有五个子节点的教学映射

下表中的“现有三 Agent 可支持”只表示来源证据可支持的课程/活动外壳；“待教研编写”不是本次分析结果，批准前不得进入学生目录。

| 节点 ID / 名称 | 图谱中的考点名称 | 现有三 Agent 可支持的候选外壳 | 应建设的方法卡 | 当前映射结论 |
| --- | --- | --- | --- | --- |
| `g3-math-sequence-recurrence` 概念、递推与通项 | 数列递推、数列通项、`an` 与 `Sn`、递推公式 | 一数课程顺序中的“数列概念与表示”“和与通项关系、An 与 Sn 混搭”；公开标签“累加法、累乘法” | `Sn` 与 `an` 关系、递推展开/累加、递推连乘/累乘等分别成卡；每卡补入口条件、边界和反例 | **候选关联**。来源只在父节点完成分析，必须逐条教研确认后才能下挂 |
| `g3-math-arithmetic-geometric` 等差与等比数列 | 等差数列、等比数列、前 n 项和 | 一数课程顺序中的等差、等比概念及前 n 项和 | 等差基本量、等比基本量、性质选择、前 n 项和边界分别成卡 | **候选关联**。课程章节顺序不等于解题算法 |
| `g3-math-sequence-transformation` 构造新数列与特征结构 | 构造数列、递推变形、特征根、数列取倒数 | 赵礼显“构造数列例题 → 同类题”学习活动；一数公开标签“待定系数与换元法” | 构造等差/等比新数列、待定系数、换元、取倒数等分别成卡 | **最接近现有证据，但仍是候选关联**。不得由标题补写内部算法 |
| `g3-math-sequence-sum` 错位、裂项与分组求和 | 错位相减、裂项相消、分组求和、数列求和 | 一数公开标签“错位相减、裂项相消、倒序相加、分组求和” | 每种求和方法独立成卡，并增加结构识别、首尾展开、适用/失效条件和校验 | **候选关联**。方法名已出现，具体步骤与选法规则尚无证据 |
| `g3-math-sequence-proof` 单调、最值与不等式证明 | 数列单调性、数列最值、数列不等式、数学归纳法 | 无 | 相邻项比较、作差/作商、归纳法等需另立证据与教研任务 | **不得从当前 canary 映射**，学生端保持“暂无已批准方法” |

父节点为 `g3-math-sequences`（数列）。`g3-math-sequence-model`（数列与递推模型）位于另一个应用建模域，不属于上述五个直接子节点，本轮不延伸映射。

## 5. 方法卡数据字段

建议把批准后的学生方法卡实现为 `contentUnits.unitType = "method_card_v1"`；一张卡只有一个主要 `nodeId`，跨节点复用通过审核后的关联显示，不能复制出多个失去版本一致性的正文。

| 字段组 | 必填字段 | 说明 |
| --- | --- | --- |
| 身份与版本 | `methodCardId`、`version`、`title`、`subject`、`gradeStages`、`track`、`revisionRounds` | 版本不可静默覆盖；高三高考为 `math/g3/gaokao` |
| 审核与发布 | `academicReviewStatus`、`rightsReviewStatus`、`gradeBoundaryStatus`、`recommendationStatus`、`publishedAt` | 四门全部通过才进入学生 catalog |
| 教学定位 | `primaryNodeId`、`examPointKeys[]`、`questionTypes[]`、`prerequisiteNodeIds[]`、`learningObjective` | 考点键必须稳定，不靠中文模糊匹配 |
| 识别与选择 | `methodKind`、`triggerCues[]`、`applicability[]`、`nonApplicability[]`、`selectionReason` | 这是当前 canary 缺失最多的部分，必须由教研新编并审核 |
| 执行步骤 | `steps[]` | 每步含 `stepId`、`studentPrompt`、`mathAction`、`expectedArtifact`、`selfCheck` |
| 错误与边界 | `pitfalls[]`、`counterexamples[]`、`boundaryChecks[]` | 不能只给口号式“注意计算” |
| 例题与训练 | `workedExampleQuestionId`、`analogousQuestionIds[]`、`transferQuestionIds[]`、`retestQuestionId` | 题目均需已发布且绑定相同节点/路径；再测应为不同表征的新题 |
| 证据与归因 | `sourceEvidenceRefs[]`、`sourceAttributions[]`、`supportBoundary`、`reviewRationaleRef` | 区分“来源支持”与“平台教研新编”；教师署名不等于推荐 |
| 体验参数 | `estimatedMinutes`、`hintPolicy`、`revealPolicy`、`accessibilityText` | 独立再测不提供平台提示；公式需可读文本 |

### 5.1 与现有表的关系

- `methodologyTopics.knowledgeNodeId` 已能把方法论主题挂到知识节点。
- `methodologyContentTopicLinks`、`methodologyContentMethodLinks` 及各自 review events 用于保存来源—主题/方法关联及审核历史。
- `methodologyMethods` 已有 `stepsJson`、`pitfallsJson`、`applicabilityJson`、`rubricJson`、`status`、`version`，可承载审核前的方法候选。
- `methodologyContentItems.approvedContentUnitId` 是候选来源批准后进入学生内容的自然桥梁。
- `contentUnits` 和 `questions` 只有 `published` 项会被 `/api/catalog` 返回，适合作为最后一道学生发布边界。
- `studyPlanItems` 当前没有 `nodeId/contentUnitId/questionId`，只有标题、说明、finding key 与文本证据。正式实施时建议增加显式资源关系（优先独立关联表），不要把多个 ID 塞进可编辑文本。
- `attempts + productAttemptContexts` 已能绑定题目、路径、试卷、分析和计划；方法卡学习事件需要单独的、可审计的事件或关系，但不能替代练习/再测证据。

### 5.2 考点关联键建议

当前考点主要存在于 `knowledgeGraphReleaseNodes.aliasesJson`，没有独立考点实体。第一阶段可在方法卡内使用稳定键，并由教研审核其显示名与节点归属：

- `sequence.recurrence.general_term`
- `sequence.recurrence.an_sn`
- `sequence.arithmetic_geometric.arithmetic`
- `sequence.arithmetic_geometric.geometric`
- `sequence.sum.staggered_subtraction`
- `sequence.sum.telescoping`
- `sequence.sum.grouping`
- `sequence.proof.monotonicity`
- `sequence.proof.induction`

不要用标题关键词自动批准关联。自动匹配最多生成 `candidate`，最终以 append-only review event 决定。

## 6. 例题步骤展示

例题区采用“先作答、后揭示”，而不是一屏展示完整解答：

1. **任务卡**：只显示题目、目标考点和 60–120 秒首次尝试区。
2. **结构识别**：让学生先选择或写出“已知结构、要求目标、关键限制”。
3. **方法选择**：展示所选方法及为什么适用；同时给出至少一个不适用方法及原因。
4. **逐步执行**：每次只展开一步；学生先填写该步产物，再对照审核答案。
5. **边界校验**：首项、下标范围、分母/公比条件、首尾项等单独检查。
6. **同类迁移**：数字变化但结构相同，验证是否会执行。
7. **不同表征迁移**：把递推、`Sn`、文字条件或图表表征互换，验证是否会识别与选法。

以“概念、递推与通项”卡为例，页面骨架可显示“明确递推起点 → 判断可直接展开还是要构造/换元 → 得到候选通项 → 代回递推并核对首项”。这只是待教研审核的教学模板，不是当前三 Agent 证据支持的教师算法。

## 7. 练习与自检

### 7.1 训练梯度

| 层级 | 目标 | 平台记录 | 通过后的下一步 |
| --- | --- | --- | --- |
| A 结构识别 | 从题干识别目标节点/考点 | 选择与简短理由 | 进入方法卡或回到前置知识 |
| B 同构练习 | 按方法完成同结构题 | 答案、过程、提示等级、用时 | 进入近迁移 |
| C 近迁移 | 数值、问法或局部结构变化 | 同上 | 进入混合选法 |
| D 混合选法 | 在 2–4 种已学方法中选择并说明原因 | 方法选择理由 + 完整作答 | 进入独立再测 |
| E 独立再测 | 不提供平台提示的新题、不同表征 | `evidenceType=independent_retest` | 记录通过；失败回到明确缺口 |

现有后端只要求“一次正确专项练习 → 一次正确无平台提示再测”即可推进阶段。学生界面不得据此展示精确掌握率；可表述为“本轮证据已满足/仍缺少”，并保留后续复测入口。

### 7.2 五个节点的自检清单（均需教研审核）

| 节点 | 学生提交前自检 |
| --- | --- |
| 概念、递推与通项 | 是否单独处理首项；`Sn-S(n-1)` 的使用范围是否从 `n≥2` 开始；通项是否代回前几项/原递推 |
| 等差与等比数列 | 公差/公比及基本量是否明确；公比或分母的特殊条件是否处理；通项与求和公式的 `n` 范围是否一致 |
| 构造新数列与特征结构 | 新数列初项是否算对；变换是否可逆；还原原数列时是否漏掉条件或解 |
| 错位、裂项与分组求和 | 错位后的下标是否对齐；首项、末项和剩余项是否完整写出；裂项是否真的逐项相消 |
| 单调、最值与不等式证明 | 比较量符号条件是否成立；归纳起点是否验证；归纳假设是否在 `n→n+1` 中被真实使用 |

这些清单来自知识图谱候选内容和教学映射设计，不得伪装成三 Agent 已提取出的教师结论。

### 7.3 失败后的回流

- **不会概念/公式**：回到前置知识卡。
- **未识别结构**：回到触发特征对比题。
- **选法错误**：回到方法选择矩阵；若矩阵尚未批准，只展示人工可选路径，不自动推荐。
- **执行错误**：定位到具体 `stepId`，只补该步及一题同构练习。
- **边界/书写错误**：回到自检点和反例，不重学整张卡。
- **独立再测错误**：本轮不通过，保留原证据，生成新版本补弱任务；不得覆盖失败记录。

## 8. 当前两条候选分支在学生页的正确形态

### 8.1 审核前（当前）

只在受保护的内部预演中显示：

- “例题 → 同类题”候选活动顺序，署名赵礼显；
- “概念 → 等差/等比 → 通项 → 求和”候选课程顺序与方法标签，署名一数；
- 明示两条分支互补、不能合成为统一算法；
- 明示一数年级待确认和四道人工门；
- 所有开始学习、加入计划、开始训练按钮保持不可用。

### 8.2 全部审核通过后

学生看到的应是平台审核后的方法卡与学习路径，而不是“三 Agent 分析报告”。来源归因放在“内容依据”折叠区；如果某张卡包含平台教研补写内容，必须清楚区分“公开来源支持的范围”和“平台新编且已审核的范围”。

## 9. 实施顺序与验收标准

### 9.1 建议实施顺序

1. 教研先审父节点两条分支，确认哪些章节/标签可下挂到五个子节点；`g3-math-sequence-proof` 暂不从本 canary 获得内容。
2. 为一个最小子节点建立首张完整方法卡，建议从 `g3-math-sequence-transformation` 的一个单一方法开始，但不得由公开视频标题自动生成算法。
3. 配套一题例题、一题同构练习、一题不同表征迁移和一题独立再测，全部经过内容审核。
4. 在内部学生同构预览中验证诊断 → 计划 → 卡片 → 练习 → 再测的关联与边界。
5. 完成学术、权利/留存、年级、推荐四门后，才把批准的 `contentUnit/question` 发布到学生 catalog。
6. 小流量验证证据链和回流逻辑；任何 gate 回退时立即从学生 catalog 撤下，但保留历史审核与作答事件。

### 9.2 验收标准

- 诊断 finding、计划 item、方法卡、练习题和再测题能追溯到同一知识节点与版本。
- 五个子节点没有用字符串模糊匹配产生“已批准”关联。
- `g3-math-sequence-proof` 不因“同属数列”而继承当前 canary 内容。
- 一数来源在年级确认前不被标为“高三专属”。
- 学生端不出现 `pending_review`、`human_review_required` 或内部证据明细。
- 学生端只读取已批准方法与已发布题目；接口不会暴露答案规则。
- 例题必须先尝试后揭示，方法卡必须包含适用/不适用条件与逐步自检。
- 计划自报完成不等于掌握；专项练习和独立再测留下独立数据库证据。
- 单次正确不显示确定性掌握百分比，只显示本轮证据状态。
- 审核被撤回或内容版本变化后，新学生流量不再获取旧卡，历史证据仍可审计。

## 10. 未解决缺口

1. 当前三 Agent 只分析父节点，五个子节点映射仍需逐条学术审核。
2. 一数来源的年级边界尚未确认。
3. 当前证据没有统一方法步骤、选法矩阵、自检、常见错误和反例；这些必须新编、审核，不能由模型自行补齐后直接发布。
4. `studyPlanItems` 缺少显式内容/节点/题目关系，实际落地前需补数据契约。
5. 当前计划要求整份计划完成后才能专项练习；若要卡片与练习交错，需要后端闭环设计变更。
6. 本轮只读设计未核验正式 D1 中是否已有可直接复用的已发布数列方法卡和题组；实施前应以正式库快照再次核对。

## 11. 核对依据

- `apps/web/public/product/index.html`
- `apps/web/app/internal/methodology-student-preview/methodology-student-preview-client.tsx`
- `apps/web/app/api/internal/methodology/analysis-candidates/route.ts`
- `apps/web/app/api/catalog/route.ts`
- `apps/web/app/api/practice/attempts/route.ts`
- `apps/web/app/api/learning-paths/progress/route.ts`
- `apps/web/app/api/study-plans/route.ts`
- `apps/web/db/schema.ts`
- `data/knowledge-graph/g3-math-chinese-v1.mjs`
- `data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json`
- `docs/METHODOLOGY_MULTI_AGENT_ANALYSIS.md`
- `docs/USER_PRIORITY_TEACHER_POLICY.md`

