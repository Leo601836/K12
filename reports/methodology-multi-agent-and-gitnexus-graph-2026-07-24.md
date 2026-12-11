# GitNexus 简化知识图谱与三 Agent 方法论分析实施报告

日期：2026-07-24  
状态：代码与本地数据库检查点完成；方法结论仍为 `candidate_academic_review_required`

## 1. 本次任务范围

本次只处理两个相互连接的目标：

1. 将高三九科知识图谱改成[官方 GitNexus](https://github.com/abhigyanpatwari/GitNexus)风格的简化阅读界面，同时保留本项目全部知识节点，并显式区分父节点之间、子节点之间的学习顺序。
2. 建立三个可编排的方法论分析 Agent：逐教师逐视频提炼、同科同节点融合、独立复核与分歧讨论；为运行和结果增加只追加数据库合同。

没有在本次任务中下载视频、字幕、评论或帖子全文，也没有把公开视频标题、播放量、粉丝数或知识点粗匹配当成方法步骤证据。

## 2. 知识图谱更新

### 2.1 视觉与布局

- 使用暗色径向画布、阶段色节点簇、细线关系和右下紧凑控制栏。
- 学科根节点位于中心；父节点使用半径 31 的大圆沿外圈分布；子节点使用半径 14 的小圆围绕父节点成簇；根节点半径为 46。
- 灰色直线表示 `contains`，黄色箭头线表示父节点之间的 `learning_sequence`，青色箭头线表示子节点之间的 `learning_sequence`；有向边按两端节点半径截短，箭头停在目标圆外，不会被节点覆盖。
- 前端数据源没有抽样，仍载入九科全部 765 个节点、756 条包含边和 644 条有向无环学习顺序边。

### 2.2 缩放、拖动和窗口

- 鼠标滚轮直接缩放，速率降为 `0.00065`，单事件增量限制为 `±160`。
- 缩放按钮步长由 `0.20` 降为 `0.12`。
- 左键拖动画布保持可用；滚轮缩放会阻止图谱区域内的页面误滚动。
- 桌面视口改为 `height:min(32vh,295px)`、`min-height:250px`，相对旧版 `64vh/590px/500px` 约缩短一半。
- 移动端视口改为 `230px`、最小 `210px`。
- 全图适配同时考虑可用宽度和高度。

### 2.3 浏览器实测

在 `http://localhost:8788/product/` 的高三数学页面实测：

| 项目 | 结果 |
|---|---:|
| 根节点 | 1 |
| 父节点 | 12 |
| 子节点 | 66 |
| 节点合计 | 79 |
| 父节点学习顺序线 | 11 |
| 子节点学习顺序线 | 54 |
| 包含线 | 78 |
| 1440px 桌面环境视口高度 | 288px |
| 一次 `delta=120` 的缩放倍率 | 约 1.0813 |
| 缩放时页面纵向位置 | 不变 |

桌面浏览器实测通过。移动端高度和布局由 CSS/产品合同测试覆盖；本轮没有把移动端浏览器现场截图写成已完成的人工视觉验收。

## 3. 三个方法论分析 Agent

### Agent 1：逐教师逐视频提炼

- 输入按学科、教师和视频分区。
- 每条输入视频必须在结果中保留；证据不足时输出具体缺口，不能静默丢弃。
- 只有获授权字幕片段、公开简介/章节或具有 `authorized_analysis` 权利记录的人工教研标注可以支持具体方法步骤。
- 输出包括知识节点、问题信号、前置条件、顺序步骤、选择规则、自检、常见错误、适用范围、限制和证据引用。

### Agent 2：同科同节点融合

- 读取 Agent 1 的正式 `videos[].methodology_candidates[]` 结构。
- 对同一学科、同一知识节点的不同教师进行融合。
- 分别记录证据支持的特长、限制和适用条件，再生成不变核心、条件分支、步骤、选择矩阵、自检、反例、教师归因和保留分歧。
- 粉丝数、播放量、点赞、评论和热度不得用于判断教学优劣、取舍方法或提高置信度。
- 少于两位有证据教师或证据覆盖不足时直接返回 `human_review_required`。

### Agent 3：独立复核与讨论

- 第一次调用只接收原始证据、知识节点和中性上下文，不接收 Agent 1/2 的结论。
- 独立完成提炼与融合后，才比较前两阶段的主张、步骤顺序、适用条件、限制和证据引用。
- 不一致时开启有界讨论，逐轮记录各方保留、修正、证据和剩余分歧。
- 收敛后仍只生成候选；未在轮次上限内收敛则转人工复核，不能投票或自动批准。
- 正式模型请求携带输出合同；讨论后的 extractor/fusion 完整结果会再次经过各自原始输入合同，三方所有证据 ID 还会对照本轮原始证据白名单。共同生成同一虚构引用不能形成一致。

三个 Agent 统一执行：

```text
method_structure_without_identity_or_voice_imitation
```

即只允许抽象有证据的方法结构，不得模仿教师身份、声音、口头禅、独特措辞或表演风格。

## 4. 当前方法论数据统计

`reports/methodology-agent-work-plan-2026-07-24.json` 的当前快照：

| 口径 | 数量 |
|---|---:|
| 正式教师视频清单事件 | 10,961 |
| 学科 × 教师 × 视频分配 | 12,392 |
| 唯一平台内容 ID | 10,942 |
| 当前知识图谱匹配事件 | 13,663 |
| 用户指定教师 | 22 |
| 学科 | 9 |
| 学科教师分区 | 24 |
| 可支持具体方法步骤的清单事件 | 0 |
| 只有元数据级证据的清单事件 | 10,961 |
| 最早发布时间 | 2017-08-05 |
| 最新发布时间 | 2026-07-24 |
| 清单快照哈希 | `6022e2869984e7b5` |

`12,392` 是“学科 × 用户原名 × 视频”工作分配，不是唯一视频数；同一账号内容在多个学科或多个用户原名范围中出现时会形成多个分析任务，但唯一平台内容仍只计一次。

## 5. 数据库更新

新增迁移 `0043_methodology_multi_agent_analysis.sql`，正式迁移链当前到 `0043`，下一编号为 `0044`。新增 7 张只追加表：

1. `methodology_analysis_pipelines`
2. `methodology_analysis_agent_runs`
3. `methodology_analysis_agent_state_events`
4. `methodology_analysis_agent_evidence_links`
5. `methodology_analysis_agent_output_events`
6. `methodology_analysis_agent_discussion_events`
7. `methodology_analysis_agent_resolution_events`

迁移还增加：

- Reviewer 与 Extractor/Fusion 双向独立键约束；
- 元数据证据不能标记为支持方法步骤的检查；
- 授权字幕片段和人工教研标注若支持方法步骤，必须使用 `authorized_analysis` 权利状态；
- 所有模型输出固定为候选状态和统一风格政策；
- `resolved_after_discussion` 必须存在讨论事件；
- 未解决分歧必须进入 `human_review_required`；
- 7 张表全部禁止 `UPDATE` 和 `DELETE`。

本地迁移结果：

| 检查 | 结果 |
|---|---:|
| 新增分析表 | 7 |
| 分析相关触发器 | 18 |
| `PRAGMA integrity_check` | `ok` |
| 外键违规 | 0 |
| 当前分析管线记录 | 0 |

当前记录为 0 是预期结果：正式视频库还没有能支持具体方法步骤的证据，本轮没有运行真实模型，也没有写入伪造的 Agent 结论。

## 6. 编排与运行方式

从 `D:\PhD\AI教育\apps\web` 执行：

```powershell
# 查看全库工作计划，不调用模型
npm.cmd run methodology:agents:plan

# 校验一份管线输入，只生成执行计划
npm.cmd run methodology:agents:run -- --input <input.json>

# 只有存在合规方法证据并配置服务端模型时才真正运行
npm.cmd run methodology:agents:run -- --input <input.json> --execute
```

编排器会先检查证据：如果全批次只有标题、公开指标和知识点匹配，则在模型调用前停止，状态为 `human_review_required`。真实运行顺序固定为 Agent 1 → Agent 2 → Agent 3。

## 7. 验证结果

- 最终图谱、三 Agent、正式适配器、编排与分析基础设施定向测试：34 / 34 通过。
- 方法论数据库与编排回归：20 / 20 通过。
- TypeScript 与 ESLint：通过。
- 生产构建：通过。
- `0043` 本地 schema：初始迁移 38 条命令成功，随后补齐 1 条受限证据权利触发器，总计 39 条定义均已落地。
- 完整 `npm test`：122 项中 121 通过、0 失败、1 项因当前 Windows 环境不允许创建测试软链接而按预期跳过；定时 D1 清理 smoke test、生产构建与师生学校全栈 D1 E2E 均通过。
- 完整测试首轮曾发现 2 个旧“23 张方法论表”断言未更新；已改为当前 30 张，并将 `0038` 历史测试固定在迁移 `0038`，最终全套复跑通过。

## 8. 未解决缺口

1. 10,961 个正式视频事件没有字幕、完整描述、章节文本或人工教研标注，不能生成真实教师方法步骤。
2. 公开账号清单仍有平台分页/风控缺口，不能声称全网或平台穷尽。
3. 三 Agent 的收敛结果仍需学科教研、版权和隐私审核后才能进入推荐层。
4. Agent 输出尚未真实写入 7 张分析表；当前只完成 schema、编排、验证和证据门禁。
5. 本轮只完成桌面浏览器现场交互实测；移动端仍需后续人工视觉验收。

## 9. 本次涉及文件

核心前端：

- `apps/web/public/product/index.html`
- `apps/web/public/product/product-learning-core.js`
- `apps/web/public/product/product-learning.css`
- `apps/web/tests/product-learning-contract.test.mjs`

Agent 与数据合同：

- `scripts/methodology-agents/contracts.mjs`
- `scripts/methodology-agents/model-adapter.mjs`
- `scripts/methodology-agents/extractor-agent.mjs`
- `scripts/methodology-agents/fusion-agent.mjs`
- `scripts/methodology-agents/reviewer-agent.mjs`
- `scripts/methodology-agent-pipeline.mjs`
- `scripts/methodology-agent-work-plan.mjs`
- `reports/methodology-agent-work-plan-2026-07-24.json`

数据库与测试：

- `apps/web/drizzle/0043_methodology_multi_agent_analysis.sql`
- `apps/web/db/schema.ts`
- `apps/web/tests/methodology-agent-infrastructure.test.mjs`
- `apps/web/tests/methodology-agent-pipeline.test.mjs`
- `apps/web/tests/methodology-extractor-agent.test.mjs`
- `apps/web/tests/methodology-fusion-agent.test.mjs`
- `apps/web/tests/methodology-reviewer-agent.test.mjs`
- `apps/web/tests/methodology-database.test.mjs`
- `apps/web/package.json`
- `apps/web/.env.example`

文档：

- `README.md`
- `HANDOFF.md`
- `docs/G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md`
- `data/knowledge-graph/README.md`
- `docs/METHODOLOGY_DATABASE.md`
- `docs/METHODOLOGY_MULTI_AGENT_ANALYSIS.md`
- `reports/methodology-multi-agent-and-gitnexus-graph-2026-07-24.md`
