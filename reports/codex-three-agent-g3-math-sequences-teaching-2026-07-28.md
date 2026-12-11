# Codex 三 Agent 高考数学“数列”可教学方法落地报告

> 日期：2026-07-28（Asia/Shanghai）  
> 范围：`gaokao / g3 / math / g3-math-sequences` 父节点及 5 个直接子节点  
> 当前状态：`candidate_academic_review_required / internal_preview / human_review_required / pending_review`  
> 产品边界：仅用于受保护的学生界面同构预演，不是实际学生发布、正式课程或推荐

## 1. 本次任务范围

用户要求的不只是展示 Extractor、Fusion、Reviewer 的过程，而是展示可教给学生的具体分析结果，例如数列题的识别信号、做题步骤、技巧、自检和易错点，并把这些结果挂到知识点和考点上。

本次用三个 Codex 子 Agent 独立完成方法提取、教学映射和数学审校，再由主 Agent 合并为机器可读候选并接入 `/internal/methodology-student-preview`。没有调用外部 LLM API，没有修改教师证据原文，也没有把候选升级为批准内容。

## 2. 三 Agent 结果

| Agent | 独立任务 | 产出 | 主结论 |
|---|---|---|---|
| Agent 1 · 方法提取 | 建立数列解题方法体系 | [`agent1-g3-sequences-method-extraction-2026-07-28.md`](agent1-g3-sequences-method-extraction-2026-07-28.md) | 现有图谱可组织通项、等差等比、构造、求和、单调最值和证明；完整算法必须标为 `platform_synthesis`，不能归因给教师 |
| Agent 2 · 教学映射 | 映射到学生闭环、知识点和考点 | [`agent2-g3-sequences-teaching-mapping-2026-07-28.md`](agent2-g3-sequences-teaching-mapping-2026-07-28.md) | 应进入“诊断 → 计划 → 方法卡 → 同构/迁移练习 → 独立再测”闭环；当前只允许内部预演 |
| Agent 3 · 独立审校 | 检查数学正确性、边界、反例与误导风险 | [`agent3-g3-sequences-independent-review-2026-07-28.md`](agent3-g3-sequences-independent-review-2026-07-28.md) | 必须显式处理 `n=1 / q=1 / p=1`、零项、分母、符号和整数下标，并使用“初值 + 原递推”或“首项 + 相邻和差”自检 |

三方共识是：项目原有“先判断结构 → 求通项或构造 → 选择求和”的三步提示方向正确，但信息不足，不能单独作为学生可执行的方法卡。

## 3. 实际形成的教学结果

机器可读运行产物为 [`../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json`](../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json)，包含：

- 1 套统一六步流程：定边界 → 列关系 → 证结构 → 选工具 → 拆特例 → 双重自检；
- 8 条题面信号—方法—检查规则；
- 5 张知识点方法卡，挂载 25 个去重考点；
- 25 个可执行步骤、12 条技巧、15 条自检、15 条易错点、10 条适用边界；
- 5 个完整例子，覆盖 `S_n` 求通项、等差基本量、一次递推构造、裂项求和、部分和最值。

五张卡分别挂到：

1. `g3-math-sequence-recurrence`：概念、递推与通项；
2. `g3-math-arithmetic-geometric`：等差与等比数列；
3. `g3-math-sequence-transformation`：构造新数列与特征结构；
4. `g3-math-sequence-sum`：错位、裂项与分组求和；
5. `g3-math-sequence-proof`：单调、最值与不等式证明。

第五张卡明确保存 `teacherEvidenceCoverage=none`：它是平台独立数学候选，不从现有教师 canary 继承任何方法主张。

## 4. 教师证据与平台综合的边界

现有教师证据仍只支持两项窄结论：

- “构造数列求通项”主题下，先练例题再做同类迁移的活动顺序；
- 从数列基础到通项、求和的公开课程顺序与方法标签。

本轮新增的内部算法、选法矩阵、自检、易错点、反例、例题和子节点映射全部标为 `platform_synthesis`，不署名给教师。页面将“本轮平台三 Agent 可教学结果”和“教师公开证据审查链”分区展示，避免混淆来源。

## 5. 产品应用

- 受保护 API 在 current `internal_preview` gate、三角色/输出合同和固定未批准状态都成立时，才附加平台教学投影；
- 投影只适用于 `kg-release-g3-gaokao-math-v1 / g3-math-sequences`，其他节点不会误用；
- 学生同构预览新增三 Agent 结论、六步流程、选法矩阵、五张可展开方法卡、完整例题和训练梯度；
- 每张卡可见知识点 ID 对应的中文知识点、考点、题型、技巧、自检、易错点与边界；
- 公开 `/product/`、公开方法目录、学习计划和 AI Tutor 没有接入该运行产物；所有真实学生动作仍关闭。

## 6. 验证结果

- 新候选数据/投影合同测试：2/2 通过；
- 方法论、导入、证据、Agent 与内部预览测试：59/59 通过；
- 知识图谱与产品学习合同测试：14/14 通过；
- `npm.cmd run lint` 通过；
- `npm.cmd run build` 通过，构建识别内部 API 与 `/internal/methodology-student-preview`；
- 本地 `8788` 受保护页面实测：显示 5 张知识点方法卡、8 条选法规则和完整六步流程；凭据提交后已从输入框清除，未显示审计元数据或真实学生动作，页面明确标注“未发布/不构成推荐”，浏览器控制台错误为 0。

上述结果证明结构、边界、编译和隔离契约满足当前工程要求，不等于学术批准、学生效果验证或推荐批准。

## 7. 未解决缺口

1. 5 张卡仍需具名数学教研逐条审核公式、课程范围、措辞、例题与考点绑定。
2. 权利/留存、年级边界和推荐审批仍未完成。
3. 当前只是数列单父节点及 5 个子节点，不代表高三数学全科完成。
4. `studyPlanItems` 尚无显式方法卡/知识点/题目关系；正式发布前需补充可审计关联。
5. 当前真实闭环要求整份计划完成后才能进入专项练习；若要“学一张卡立即练一题”，需另行调整后端准入合同。
6. 正式迁移 `0046` 仍需建立 `resolution_id → output_id` 冻结清单或输出集合哈希；本轮没有借教学投影绕过该缺口。
7. 没有真实学生样本证明六步流程能提高迁移或成绩，不能展示确定性掌握率或提分承诺。

## 8. 本次新增或更新文件

- 三 Agent 报告：`reports/agent1-*`、`reports/agent2-*`、`reports/agent3-*`；
- 机器可读结果：`data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json`；
- 内部 API：`apps/web/app/api/internal/methodology/analysis-candidates/route.ts`；
- 学生教学预览：`apps/web/app/internal/methodology-student-preview/methodology-student-preview-client.tsx` 与 CSS；
- 测试：`apps/web/tests/internal-methodology-teaching-candidate.test.mjs`；
- 同步说明：根 `README.md`、`HANDOFF.md`、`docs/METHODOLOGY_DATABASE.md`、`data/methodology/README.md` 和 `apps/web/public/product/README.md`。
