# 高三九科差异化知识图谱数据说明

本目录保存高三普通高考知识图谱的版本化源数据。数学、语文先行版本 `g3-gaokao-math-chinese-knowledge-graph-v1` 继续作为历史发布保留；当前聚合版本为 `g3-gaokao-all-subjects-knowledge-graph-v1`，覆盖语文、数学、英语、物理、化学、生物、历史、地理、思想政治九科。

当前版本用于产品效果、数据结构和匹配管线验收，状态为 `candidate_academic_review_required`。它不是官方完整考纲，也不是已经批准的正式学习推荐。

## 源数据边界

- `g3-math-chinese-v1.mjs`：数学、语文先行本体；
- `g3-sciences-v1.mjs`：物理、化学、生物本体；
- `g3-language-humanities-v1.mjs`：英语、历史、地理、思想政治本体；
- `g3-all-subjects-v1.mjs`：九科顺序、版本、组织档案和统一发布入口；
- `generated/g3-all-subjects-methodology-matches.jsonl`：当前生成的九科候选匹配事件；旧两科生成文件保留为历史产物；
- `generated/g3-all-subjects-methodology-review-data.json`：完整待审图谱/方法候选，只供仓库内审阅与测试，不放入 `apps/web/public`；
- `apps/web/public/product/g3-knowledge-graph-data.js`：学生公开静态投影，只含 `recommendationStatus=approved` 的方法与教师资源；当前批准项 0，因此相应数组为空。

九科共享根节点、父域、细分节点、包含边、学习顺序边和节点详情契约，但不共享一套通用占位节点。每个细分节点都需要学习目标、题型或任务、方法步骤、易错点和匹配关键词。

## 当前图谱范围

| 学科 | 组织方式 | 父域 | 细分节点 | 总节点 | 总边 |
|---|---|---:|---:|---:|---:|
| 数学 | 知识点为主，结合题型与参数变化 | 12 | 66 | 79 | 143 |
| 语文 | 试卷题目任务为主，结合文本证据与表达 | 8 | 51 | 60 | 109 |
| 英语 | 语言基础与听、读、写考试任务双线 | 10 | 56 | 67 | 121 |
| 物理 | 物理模型与规律为主，结合过程、实验和题型 | 16 | 105 | 122 | 225 |
| 化学 | 物质与反应体系为主，结合实验、流程和计算 | 15 | 106 | 122 | 226 |
| 生物 | 生命概念与机制为主，结合实验探究和材料分析 | 13 | 95 | 109 | 202 |
| 历史 | 时序与专题双线，结合史料实证、历史解释和题型 | 10 | 59 | 70 | 127 |
| 地理 | 自然、人文、区域系统结合地图图表与过程分析 | 10 | 60 | 71 | 129 |
| 思想政治 | 课程模块与核心概念结合材料逻辑和规范论证 | 9 | 55 | 65 | 118 |
| 合计 | 九科差异化 | 103 | 653 | 765 | 1,400 |

总节点还包括 9 个学科根节点。1,400 条边由 756 条父子包含边和 644 条有向无环学习顺序边组成；每个非根节点恰有一条包含边，所有节点都可从本学科根节点到达。

前端加载当前发布定义的全部 765 个节点，不用抽样替代。当前采用 GitNexus 简化视觉：暗色画布，学科根节点居中，父域大圆沿外圈分布，细分知识/题型/任务小圆围绕父域成簇；灰线表示从属，黄线表示父节点学习顺序，青线表示子节点学习顺序。有向线按节点半径截短，箭头停在目标圆外，方向不会被节点遮住。滚轮以 `0.00065` 的低灵敏度按鼠标指针缩放，按钮步长为 `0.12`，按住左键拖动画布。桌面视口最大高度为 295px，移动端为 230px，约为旧版一半。

浏览器实测数学科显示 1 个根节点、12 个父域和 66 个子节点，11 条父节点顺序边、54 条子节点顺序边和 78 条包含边；一次 `delta=120` 的滚轮事件只改变约 8.1%，且不带动页面滚动。其他学科共用相同展示合同，但节点数量、组织轴和路线仍按各科数据分别生成。

## 方法论候选匹配

当前九科匹配使用用户指定教师近十年账号范围事件和通用方法论候选：

| 口径 | 当前值 |
|---|---:|
| 全局唯一“账号范围 × 视频”事件 | 10,961 |
| 学科归属 | 11,863 |
| 全局唯一 BV | 10,942 |
| 当前教师清单候选匹配 | 13,663 |
| 当前通用方法论精选内容匹配 | 99 |
| 学科根节点待细分归属 | 5,818 |
| 已批准匹配 | 0 |

“账号范围事件”“学科归属”和“唯一 BV”是三个不同分母。一条账号范围事件可因跨学科教师或内容产生多个学科归属；同一 BV 也可能出现在多个账号范围。任何一种情况都不能冒充新的全局唯一视频。
当前有 451 条事件同时归属 3 科；另有 16 组跨账号重复 BVID，形成 19 条额外账号范围关系。这两类复用在 JSON/Markdown 报告中分别统计。

三 Agent 工作计划使用“学科 × 教师 × 视频”口径重新枚举：10,961 个账号范围事件形成 12,392 个学科教师分配，涉及 10,942 个唯一平台内容 ID、13,663 条当前匹配、22 名教师和 9 科。当前 10,961 个事件全部只有元数据级证据，可支持具体方法步骤的事件为 0；因此不能把已有标题和节点匹配写成教师方法论结论。

匹配按以下证据顺序执行：已有专题引用、教师清单已有粗知识点、公开标题与节点别名；证据不足时保留在相应学科根节点，标为待细分。5,818 条待细分归属没有被删除，也不会为了提高具体节点覆盖率而猜测。共享别名无法由复合短语消歧时会保留全部低置信候选及相同的 `candidate_node_ids`，不会再按局部路线顺序静默猜一个。

同一节点内按真实 `published_at` 从新到旧生成 `recency_rank`。用户指定教师的 `highest` 采集优先级、发布时间新旧与推荐批准状态彼此独立；当前教师和通用内容匹配的 `approved` 都为 0。

## 数据库与当前快照

正式迁移链当前到 `0045`，下一编号为 `0046`：

- `0039_g3_knowledge_methodology_graph.sql`：建立 `knowledge_graph_releases`、`knowledge_graph_release_nodes`、`knowledge_graph_release_edges`、`knowledge_methodology_inventory_match_events` 和 `knowledge_methodology_content_match_events`；
- `0040_g3_all_subject_organization_profiles.sql`：为每个发布增加 `organization_profile` 和 `organization_label`，显式保存九科组织差异；
- `0041_g3_matcher_snapshots.sql`：允许通用内容保留根节点待分类匹配，增加只追加 `knowledge_methodology_matcher_snapshots`、`knowledge_methodology_matcher_activation_events`，以及 `knowledge_methodology_current_matcher_snapshots`、`knowledge_methodology_current_inventory_matches`、`knowledge_methodology_current_content_matches` 三个 current 视图。
- `0042_g3_matcher_snapshot_indexes.sql`：增加 `(release_id, matcher_version, …)` 复合索引，避免只追加历史增长后 current 视图和激活完整性检查扫描整科历史。
- `0043_methodology_multi_agent_analysis.sql`：在方法论域增加 7 张只追加分析表，保存三 Agent 的管线、运行、状态、证据链接、候选输出、有界讨论和最终候选/人工复核决定；它不改变 `0039–0042` 的图谱节点、边或 matcher 当前投影。
- `0044_reconcile_legacy_exam_assignment_seeds.sql`：完成历史试卷分配 seed 对账，不改变图谱/方法论表数；
- `0045_methodology_analysis_evidence_and_gate_status.sql`：升级 v2 证据收据、证据/产品双门禁及 current gate 视图，不增加方法论表数。

图谱/匹配对象不计入方法论表数。`0034–0038` 建立 23 张 `methodology_*` 表，`0043` 再增加 7 张 `methodology_analysis_*` 表，方法论域现为 30 张表。匹配事件、matcher 快照和 Agent 分析事件都保留只追加历史，禁止覆盖或删除。

当前快照和历史累计必须分开读取：

- 历史事件表保留所有曾生成的 matcher 版本，包括旧错误 v1/v2 行；
- 只有匹配行数完整、且不比当前快照更旧的快照可以追加激活事件；
- current matcher 视图为每个发布选择最新激活快照；
- current inventory/content 视图只连接该快照的 `matcher_version`；
- 因此旧错误行仍可审计，但不会进入当前 13,663 / 99 统计或产品读取。

## 生成与本地导入

从 `D:\PhD\AI教育\apps\web` 执行：

```powershell
npm.cmd run knowledge-graph:g3:build
npm.cmd run knowledge-graph:g3:import:local
```

`knowledge-graph:g3:build` 生成并校验学生公开 `approved`-only 投影、仓库内完整审阅投影、九科 JSONL 匹配、matcher 快照、统计报告和待导入 SQL，不修改 D1。`knowledge-graph:g3:import:local` 应用 `0039–0042`，以稳定 ID 向本地 D1 写入候选发布并只追加匹配快照；候选图谱元数据可幂等纠错，已批准图谱发生冲突时必须新建 release。`npm.cmd run db:migrate:local` 另行应用到 `0045`；当前数列 canary 已写入 1 pipeline、3 runs、3 states、2 evidence、4 outputs、1 discussion 和 1 resolution，`integrity_check=ok`、外键违规 0。

查看界面时继续使用固定端口 `8788`：

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 8788
```

保持终端开启，然后打开 `http://localhost:8788/product/`。

当前结构验证已经通过：

- 学科集合正好为九科；
- 节点 ID 在九科范围唯一，边端点全部存在；
- 包含边数等于总节点数减 9 个学科根节点；
- 所有节点可达，学习顺序无环；
- 不含“核心概念 / 基本方法 / 典型应用”通用占位节点；
- 当前匹配全部保持 candidate，批准数为 0；
- 本地 D1 `integrity_check=ok`、外键违规 0。

详细架构见[高三九科知识图谱与方法论匹配设计](../../docs/G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md)，当前逐科统计见[高三全学科知识图谱 / 方法论匹配报告](../../reports/g3-all-subjects-knowledge-graph-2026-07-24.md)。

## 审核边界

- 九科节点、父子关系、先后路线、题型/任务标签和方法匹配都须经过对应学科教研审核；
- 当前版本不得称为“官方完整考纲”“全部高三知识已经完成”或“正式推荐”；
- 图谱完整载入只表示发布数据全部进入页面，不表示课程正文、题库、地区卷或评分细则已经全部取得；
- 不因匹配成功而复制视频、字幕、评论或受限正文；
- 后续修订通过新发布和新 matcher 快照保留历史，不覆盖旧版本。
