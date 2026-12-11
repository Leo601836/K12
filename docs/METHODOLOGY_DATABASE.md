# 高中教学方法资料库方法论与交接规范

> 状态：V1 数据契约、`0034–0038` 方法论采集、`0039–0042` 高三九科图谱/匹配、`0043` 三 Agent 账本、`0045` v2 证据/产品双门禁、Codex 单节点导入、原始审计页与受保护学生界面预演已实现；正式应用 migration 链当前到 `0048`，下一编号 `0049`  

> **2026-08-10 补弱 v2 产品隔离检查点**：高三数学学生补弱链只使用已校验 `analysis.findings` 及 10 张 `demo_only / platform_synthesis_draft` 平台演示卡，按知识/方法、易中高练习、独立综合验证和错题回补推进；当前 `92/150` 样卷的 8 个薄弱点均可唯一匹配。它没有读取、复制或晋级本资料库中的教师方法、三 Agent canary、`pending_review` 或 `internal_preview` 候选；公开 catalog 批准项仍为 0。`demo_mastered` 只是三层练习均已尝试后的本机演示状态，不是正式掌握，也不能证明高三数学全部内容完成。
>
> `0046–0048` 属于阶段 0.5 补弱域，不增加 30 张 `methodology_*` 表：`0046` 建立 findings 驱动循环，`0047` 建立与练习分离的独立综合题池，`0048` 处理旧计划兼容并补充演示主题。正式化前仍需未见题变体、已曝光题持久化排除和 CAS 多表写入事务收口。当前工程基线为 production build 通过、Node `176 total / 175 pass / 0 fail / 1 个 Windows 软链接权限跳过`、Cron 与 full-stack D1 E2E 通过；浏览器插件因安全策略拒绝接管 localhost，本轮未完成真实浏览器实测。

> 2026-07-28 教学综合边界：第二轮三个 Codex 子 Agent 将数列方法提取、教学映射和独立审校收口为 [`../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json`](../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json)。它为 5 个子知识点建立 25 个考点映射、六步做题流程、选法规则、步骤、技巧、自检、易错点、边界和例子。所有具体算法均为 `platform_synthesis`，不是教师证据扩写，也未写入公开目录或真实学生进度。内部 API 只在现有 current `internal_preview` gate 和固定未批准状态成立时附加该投影；学术、权利/留存、年级和推荐人工门禁仍全部保留。

> 2026-07-28 历史产品边界：`/internal/methodology-student-preview` 只把 `internal_preview` 决议投影为无学习动作的内部审阅页，固定 `pending_review / studentFacing=false / publication=false`；公开投影只携带 `approved` 方法/教师资源。当时预计下一编号 `0046` 用于 resolution→output 显式冻结，但该编号后来用于补弱循环，该冻结要求并未因此完成，仍需未来独立 migration 处理。
> 基线日期：2026-07-27  
> 数据范围：通用矩阵为 2023-07-22 至 2026-07-22；用户指定教师清单为滚动近十年，当前 2016-07-24 至 2026-07-24；此后按日只追加  
> 适用对象：高中专题教学内容、教学方法、来源证据、质量审核与查询覆盖审计

正式 `apps/web` migration 链当前到 `0048`，下一正式编号为 `0049`。`0039–0042` 建立版本化九科知识图谱、matcher 快照与 current 视图；这些 `knowledge_*` 对象不计入方法论表。`0043` 新增 7 张只追加的 `methodology_analysis_*` 表，使方法论域由 23 张增加到 **30 张 `methodology_*` 表**；`0044` 对账历史试卷分配 seed，`0045` 升级分析证据与决议门禁；`0046–0048` 建立并加固独立的补弱演示域，均不改变方法论表数或候选发布状态。

## 1. 先读结论

教学方法资料库不是“把全网视频和帖子下载下来”的内容仓库。它保存可追溯的最小来源元数据、版本观察、专题与方法映射、分维度质量审核、查询执行证据和缺口状态，并把允许公开的链接投影给产品层。

本资料库必须同时遵守以下边界：

- 通用方法论首轮历史基线固定为北京时间 **2023-07-22 00:00:00 至 2026-07-22 23:59:59.999**；用户指定教师清单使用独立的滚动近十年发现窗口，当前为 **2016-07-24 00:00:00 至 2026-07-24 23:59:59.999**。两类历史事件都只追加，旧记录不因窗口滚动删除。
- “尽量拿全”只表示预注册查询矩阵在各来源允许的获取方式和声明深度内已执行并留痕，**不表示全网穷尽**，也不覆盖私密、已删除、未索引或平台算法没有展示的内容。
- B站、抖音没有与本用途相符的获批官方 API 或书面授权时，只能使用匿名公开页面/列表表面做候选发现并保存最小元数据；禁止登录凭证、验证码绕过、访问控制规避和媒体批量下载。匿名公开表面的结果不能升级为平台级完整性承诺。
- 不保存视频、音频、网页全文、帖子全文、字幕、自动语音转写、原评论、弹幕、头像或学生个人信息。
- 搜索结果摘要只用于发现候选，不是内容正确性、版权许可或来源真实性的证据。
- 所有教学质量结论必须区分热度、反馈、教研、方法、时效、证据和风险；未通过教研人工审核的内容一律保持 `pending_review`。
- `NULL` 表示未知、未取得或不适用，绝不自动转成数值 `0`、否定事实或最低分。

## 2. 固定时间基线

首轮回填窗口含 1,097 个北京时间日历日、37 个自然月，并划分为 13 个可审计季度桶：

1. `2023-Q3-partial`：2023-07-22 至 2023-09-30；
2. `2023-Q4`；
3. `2024-Q1` 至 `2024-Q4`；
4. `2025-Q1` 至 `2025-Q4`；
5. `2026-Q1`、`2026-Q2`；
6. `2026-Q3-partial`：2026-07-01 至 2026-07-22。

候选必须同时保存 `published_at` 和 `published_at_precision`。精度枚举建议为 `instant`、`day`、`month`、`year`、`unknown`。只有能够证明发布时间落在基线窗口内的记录，才能计入时间覆盖；日期未知的候选可以保留，但必须进入日期缺口，不能臆造为窗口内内容。

2026-07-22 以后，每日任务使用上次成功游标并回看 72 小时，以捕获延迟索引或迟到发布。回看产生的重复候选通过稳定身份和观察哈希幂等处理，不覆盖历史观察。

### 2.1 当前固定矩阵快照

仓库当前已有 [`data/methodology/matrix/summary.json`](../data/methodology/matrix/summary.json) 及对应 JSONL。生成脚本对下列值做硬性漂移检查：

| 项目 | 当前值 |
|---|---:|
| 矩阵版本 | `methodology-matrix-v1` |
| 来源注册表版本 | `methodology-sources-v1` |
| 学科 | 10 |
| 路线大点 | 302 |
| 叶子小点 | 906 |
| 有专门小点的大点 | 27 |
| `curated` 教研定制 leaf | 81 |
| `fallback_generated` 占位 leaf | 825 |
| 来源通道 | 3 |
| 查询意图 | 3 |
| 适用查询单元 | 8,154 |

8,154 等于 906 个叶子小点 × 3 个来源通道 × 3 个查询意图。B站与抖音的声明深度均为每个查询人工检查 5 条，网页通道为逐来源审核 3 条。当前三个意图是概念讲解、方法策略、易错/反例。

该快照只是 V1 发现矩阵，不是“全部教学内容已覆盖”的证明：

- 906 个 leaf 中当前只有 81 个标记为 `curated`；其余 825 个是 `fallback_generated` 通用占位小点，尚未完成逐点教研编目，必须保持候选状态，绝不能称为教研完整知识点；
- 当前专题的 `knowledge_node_id` 尚未绑定正式 D1 知识节点；
- 当前查询单元是 `expected`，不代表已经执行或取得内容；
- 当前只覆盖普通高考路线和三个意图，尚未覆盖本规范要求的完整内容槽位、强基/竞赛、课程教材版本及适用地区维度；
- 后续矩阵只能通过新版本扩展，不能悄悄改写 `methodology-matrix-v1` 后继续沿用旧覆盖分母。

### 2.2 当前公开链接试点快照

截至 2026-07-24，`0034` 已实现 13 张基础表，`0035` 增加 3 张检查/审核事件表，`0036` 增加 3 张教师优先级/身份/内容定位事件表，`0037` 增加细粒度标签字段，`0038` 增加 4 张教师视频范围/运行/清单/新旧排序事件表，`0043` 再增加 7 张三 Agent 分析事件表；方法论域现合计 **30 张 `methodology_*` 表**。`0039–0042` 另建版本化知识图谱、学科组织档案、匹配事件、matcher 快照、激活事件、当前视图和快照索引，不计入这 30 张表。当前 10 份 legacy/screened manifest 继续保留，近十年教师视频使用独立的 [`data/methodology/teacher-videos/`](../data/methodology/teacher-videos/) 边界。当前统计见 [`reports/methodology-stats.json`](../reports/methodology-stats.json)：

| 项目 | 当前值 |
|---|---:|
| 公开链接候选 | 142 |
| B站 / 抖音 / 网页 | 63 / 9 / 70 |
| 公开署名讲师或机构 | 112 |
| 候选教学方法标签 | 134 |
| 唯一主要叶子专题 | 96 |
| 已执行唯一查询单元 / 全部适用查询单元 | 111 / 8,154（1.3613%） |
| `pending_review` | 142 |
| 已完成教学内容审核 | 0 |
| 可发布推荐 | 0 |

以下 screening、质量带、播放/收藏阈值和 retain/quarantine 结论只记录 V2 采集规则生效前的通用候选池历史，不参与当前用户指定教师视频 V3 总合同的采集准入；V3 中承继自 V2 的滚动十年、无质量准入规则禁止调用这些字段过滤清单。9 份 screened manifest 共 118 条：候选质量带为 `high=87`、`medium=31`；平台为 B站 52、网页 66、抖音 0；来源权威类型为官方机构 25、同行评审期刊 38、教育研究网站 3、平台创作者 52。`screening` 只是旧通用候选进入人工复核的前置门禁，**不等于教研批准、推荐批准或学习效果证据**，也不会改变 `pending_review`。

2026-07-22 扩充批次在旧快照上新增 65 条严格候选：B站 16、权威网页 49，`high=44`、`medium=21`。B站研究池二审 69 条，保留 16、隔离 53；隔离项没有进入正式 manifest 或 D1。逐条讲师、大小知识点、方法步骤和证据见 [`reports/methodology-expansion-2026-07-22.md`](../reports/methodology-expansion-2026-07-22.md)，二审和方法同族关系见 [`data/methodology/reviews/`](../data/methodology/reviews/)。

2026-07-23 用户指定教师批次已写入 18 条 `highest` 指令，解析出 17 个唯一公开账号；新增 32 条严格 B站候选（`high=26`、`medium=6`），另对 6 条既有内容只补阶段标签，当前形成 38 条 `candidate` 内容定位映射。只追加历史为 39 条事件，其中 1 条用于把溯源状态移出教学标签；统计按每个“内容×教师指令”的最新事件计算当前分布。34 条链接因方法证据不足或需要补充核验而进入正式隔离/延后审计，不进入内容 manifest 或 D1 内容表。年级、复习轮次、内容角色、细粒度标签和逐条证据见 [`reports/methodology-user-priority-2026-07-23.md`](../reports/methodology-user-priority-2026-07-23.md)。

2026-07-24 新口径追加 24 条学科指令，当前共有 22 个唯一用户指定姓名、21 个公开账号；“一化/杰哥”共享同一 UID，“刘勖文老师”保留用户原文，公开账号解析为“刘勖雯政史地”。V3 对 22 个原名比较 66 个 B站候选，按“人物/学科/高中学段相容候选中公开粉丝数最高”复核，21 个范围 UID 均无需切换，并追加 24 条身份事件。两轮公开面重试累计新增 67 条账号范围事件、净增 66 个唯一 BV 后，近十年共有 10,961 条“账号范围 × 视频”清单事件，对应 10,942 个唯一 BV 号；全部 `highest`、`grading_mode=none`、`pending_review`。真实发布时间 10,961 / 10,961，4,910 条事件有候选知识点，形成 6,379 条新旧排序事件。12 个账号完成所选公开表面分页，9 个仍有平台计数或风控缺口；抖音 22 名公开面审计均未取得稳定十年分页。详见 [`reports/methodology-teacher-video-inventory-2026-07-24.md`](../reports/methodology-teacher-video-inventory-2026-07-24.md) 和 [`reports/methodology-teacher-follower-match-2026-07-24.md`](../reports/methodology-teacher-follower-match-2026-07-24.md)。

10,942 个唯一 BV 号中有 16 组出现在多个账号范围，形成 19 条额外账号关联；新增 `BV1XbrYY4E35` 同时位于石油与黄夫人范围，因此黄夫人的 65 条新增账号事件只净增 64 个唯一 BV。所有按教师、学科、年份和阶段的统计都按清单事件计数，不能误写成全局唯一视频数。结构化账号投稿计数差额 623、跨公开表面差异 222 和 601 条“已检查但未进入清单”均是首轮基线审计快照；两轮重试新增 67 条只追加事件没有回写旧统计。旧 601 条仍缺逐条历史排除台账，不能声称已经逐条证明范围外。

原 `public-link-pilot.jsonl` 的 24 条为 `unscreened` legacy pending 数据，只保留为管线历史与待审候选，不得纳入“中高质候选推荐”口径。当前 142 条都是候选，不是近三年全网内容集。抖音匿名公开页没有稳定提供聚合指标，因此抖音任一指标非 `NULL` 的指标行数为 0，不能解释为 0 播放或低热度。所有 manifest 只保存公开链接、标题、发布时间、公开讲师名、允许取得的聚合指标和人工短摘要；下载视频、字幕/转写、原评论、网页/帖子全文和学生 PII 均为 0。

本地 D1 已实际加载：`methodology_topics=1,208`、`methodology_query_cells=8,154`、旧内容候选 142、讲师/机构 112、候选方法标签 134、指标快照 142、质量审核 166、在线检查事件 321、专题映射审核事件 200、方法映射审核事件 150、导入运行 12、查询执行 265、唯一已执行查询单元 111；教师优先级/身份事件为 42 / 66，内容定位历史事件 39、当前映射 38；教师视频范围/运行/清单/排序历史事件为 21 / 25 / 10,961 / 7,509，当前完整排序快照为 6,379、排名错位 0。旧内容候选和教师视频清单均 `approved=0`。只追加策略保留旧版本和旧事件，不做覆盖或删除。

`0043` 已建立三 Agent 分析账本，但没有把目录元数据伪装成教学方法。全量 Provider 工作计划快照为：10,961 个 inventory events、10,942 个唯一平台原生内容 ID、12,392 个“学科 × 教师 × 清单事件”分配、13,663 个当前 matcher 事件、22 位教师、9 个学科；发布时间从 2017-08-05 到 2026-07-24，快照哈希为 `6022e2869984e7b5`。其中 method-ready 清单事件仍为 **0**，metadata-only 为 **10,961**；标题、公开热度、粉丝数和已有候选匹配不能支持具体讲法。

2026-07-27 另为 `g3-math-sequences` 单节点建立了两个隔离的 v2 最小公开证据包，并用三个独立 Codex 子 Agent 完成运行。证据只支持赵礼显的“例题练习→同类题迁移”学习活动顺序，以及一数的数列课程顺序/公开方法标签；一数年级保持 `unknown`，没有证据支持内部算法、选择规则、自检、错误或效果。当前 D1 分析表为 1 pipeline、3 runs、3 states、2 evidence、4 outputs、1 discussion、1 resolution；最终为 `human_review_required / pending_review`，仅进入默认关闭的认证内部人工审阅队列。该两包不能回写为全量 inventory method-ready，也不能外推为高三数学全科完成。

生产级、平台级完整采集仍受来源许可约束：当前教师清单使用匿名公开账号归档、列表或精确作者搜索表面，保存最小元数据并明确分页/计数缺口；取得匹配的官方 API scope 或书面授权前，不得声称平台穷尽，也不得把内部候选自动投影为推荐。

## 3. 方法论域与现有数据库的边界

`methodology_*` 是独立采集、分析与审核域，共 **30 张表**：`0034` 的 13 张基础表、`0035` 的 3 张检查/审核事件表、`0036` 的 3 张教师优先级/身份/内容定位事件表、`0038` 的 4 张教师视频事件表，以及 `0043` 的 7 张三 Agent 分析事件表；`0037` 只增加字段，`0045` 只升级两张分析表及触发器。`0039–0042` 属于知识图谱域，`0046–0048` 属于补弱演示域，均不纳入 30 张方法论表计数。方法论候选不能因补弱流程存在而自动进入学生产品，也不能复用考试基础库的 manifest 或写入 `data/foundation/inbox/`、`exam_*` 表。

现有产品表按以下方式引用：

- `knowledge_nodes` 和 `knowledge_node_edges` 继续承担正式知识节点与先修路线真值；`methodology_topics` 只保存采集矩阵所需的专题版本和映射标识。
- `content_units` 只保存平台自营、原创或已经取得相应授权并完成教研审核的正式教学内容；不得复制外部平台正文。
- `platform_resources` 可在未来接收通过审核的链接型资源投影，但不能承担来源观察、查询覆盖、版权状态和质量版本的原始账本。
- `exam_*` 继续负责考纲、试卷、答案、评分资料和地区年度映射；教学视频、教学帖子与方法研究不得混入考试资料域。

```mermaid
flowchart LR
    SR["methodology_source_registry"] --> CR["methodology_creators"]
    SR --> CI["methodology_content_items"]
    IR["methodology_ingestion_runs"] --> QE["methodology_query_executions"]
    QC["methodology_query_cells"] --> QE
    QE --> CI
    CI --> CO["methodology_content_observations"]
    CI --> CTL["methodology_content_topic_links"]
    TP["methodology_topics"] --> CTL
    CI --> CML["methodology_content_method_links"]
    MT["methodology_methods"] --> CML
    CI --> MS["methodology_metric_snapshots"]
    CI --> QA["methodology_quality_assessments"]
    CI --> CCE["methodology_content_check_events"]
    CTL --> TLRE["methodology_topic_link_review_events"]
    CML --> MLRE["methodology_method_link_review_events"]
```

## 4. 三十张表的数据契约

### 4.1 `0034` 的 13 张基础表

| 序号 | 表名 | 单一职责 | 稳定身份或唯一约束 |
|---:|---|---|---|
| 1 | `methodology_source_registry` | 登记站点、平台、获取许可、条款和检查节奏 | `source_id`；规范化平台或域名唯一 |
| 2 | `methodology_creators` | 保存必要的公开创作者/机构最小身份 | `creator_id`；`source_id + native_creator_id` 可空唯一 |
| 3 | `methodology_ingestion_runs` | 记录回填或每日运行的边界、版本、结果与错误 | `run_id` |
| 4 | `methodology_topics` | 保存版本化专题层级和知识节点引用 | `topic_id + taxonomy_version` |
| 5 | `methodology_content_items` | 保存外部内容的稳定身份与当前服务状态 | `content_item_id`；优先 `source_id + native_content_id` 唯一 |
| 6 | `methodology_content_observations` | 追加保存每次合法观察到的最小元数据版本 | `observation_id`；`content_item_id + metadata_hash + observed_at` |
| 7 | `methodology_content_topic_links` | 保存内容与专题的用途映射和审核 | `content_item_id + topic_id + relation_type + link_version` |
| 8 | `methodology_methods` | 保存教学/学习方法定义与版本 | `method_id + method_version` |
| 9 | `methodology_content_method_links` | 保存内容体现何种方法及其证据 | `content_item_id + method_id + link_version` |
| 10 | `methodology_metric_snapshots` | 保存经授权取得的公开聚合指标快照 | `metric_snapshot_id` |
| 11 | `methodology_quality_assessments` | 保存七维评分、风险门禁与人工审核版本 | `assessment_id` |
| 12 | `methodology_query_cells` | 保存预注册查询矩阵及声明深度 | `query_cell_id + matrix_version` |
| 13 | `methodology_query_executions` | 保存每个矩阵单元的实际执行、零结果和缺口 | `query_execution_id`；`run_id + query_cell_id + attempt_no` 唯一 |

`0034` 的 13 张基础表继续保持明确所有权。`0035` 没有改写这些历史表，而是为每日在线可用性检查和 `candidate → approved/rejected` 审核轨迹增加三张事件表；以后再扩表仍需先说明为什么现有基础表或事件表不能承载该需求。

### 4.2 `methodology_source_registry`

最低字段：

- `source_id`、`source_name`、`source_kind`、`platform_code`、`canonical_domain`；
- `authority_level`：官方/教研/出版社、学校/教师、独立创作者、匿名或转载；
- `acquisition_mode`：`approved_api`、`manual_public_link`、`permitted_web_fetch`、`rss`；
- `automation_status`：`allowed`、`manual_only`、`blocked_pending_approval`、`disabled`；
- `terms_url`、`terms_hash`、`terms_checked_at`、`robots_checked_at`；
- `approved_scope`、`retention_rule`、`rate_limit_rule`、`check_cadence`；
- `active_from`、`active_to`、`review_status`。

不得在此表保存 API 密钥、cookie、二维码登录状态或其他凭证。开放平台存在并不自动代表允许建设可搜索资料库；`approved_scope` 必须与实际用途一致。

### 4.3 `methodology_creators`

只保存发现、去重和署名所需的公开信息：

- `creator_id`、`source_id`、`native_creator_id`、`public_display_name`、`public_profile_url`；
- `creator_kind`、`public_verification_status`、`first_seen_at`、`last_seen_at`；
- `privacy_review_status`、`serving_state`。

不缓存头像，不推断真实姓名、年龄、任职学校、联系方式或地理位置。学生、评论者、弹幕用户和观看者不得进入本表。即便用户名公开，也只能在当前明确目的所需的合理范围内使用。

### 4.4 `methodology_ingestion_runs`

最低字段：

- `run_id`、`run_type`（`baseline_backfill` 或 `daily_incremental`）；
- `window_start`、`window_end`、`matrix_version`、`source_registry_version`；
- `started_at`、`completed_at`、`status`、`append_only`；
- `candidate_count`、`new_item_count`、`new_observation_count`、`duplicate_count`；
- `query_completed_count`、`query_zero_result_count`、`query_blocked_count`；
- `error_summary`、`report_path`、`previous_success_run_id`。

运行报告不可覆盖。失败运行保留错误、候选哈希和已完成查询执行记录，但不得切换产品层的当前可见投影。

### 4.5 `methodology_topics`

专题必须从大点展开到可审计小点：

- `topic_id`、`parent_topic_id`、`taxonomy_version`、`subject`、`grade_stage`、`track`；
- `title`、`aliases_json`、`topic_level`、`knowledge_node_id`；
- `curriculum_version_id`、`textbook_edition_id`、`region_scope`；
- `active_from`、`active_to`、`review_status`。

推荐层级为学科 → 模块/大点 → 小点 → 微技能/题型/易错边界。大点覆盖率必须由活动叶子小点汇总，不能因为存在一个综合来源就标记整个大点完成。

### 4.6 `methodology_content_items`

本表只保存内容身份与最小目录元数据：

- `content_item_id`、`source_id`、`creator_id`、`native_content_id`；
- `canonical_url`、`original_url`、`content_type`、`title`；
- `published_at`、`published_at_precision`、`language`、`duration_seconds`；
- `ownership_mode`：`self_owned`、`licensed`、`external_link`；
- `rights_status`、`privacy_status`、`evidence_level`、`serving_state`；
- `first_seen_at`、`last_seen_at`、`current_observation_id`。

允许保存的摘要必须是审核者自行撰写的短事实摘要，不得复制原简介或正文。`content_type=video` 仅说明链接目标类型，不表示视频文件已进入数据库。

### 4.7 `methodology_content_observations`

每次观察均不可变，最低字段包括：

- `observation_id`、`content_item_id`、`run_id`、`observed_at`；
- `observation_type`：`discovered`、`metadata_changed`、`availability_changed`、`removed_at_source`、`rights_hold`、`privacy_removed`；
- `metadata_hash`、`title_snapshot`、`published_at_snapshot`、`availability_status`；
- `rights_status_snapshot`、`privacy_status_snapshot`、`terms_hash`；
- `supersedes_observation_id`、`review_note`。

观察记录不得包含网页正文、字幕、评论、原始 API 大包或受限制载荷。相同 URL 或原生 ID 发生变化时新增观察，而不是改写旧观察。

### 4.8 `methodology_content_topic_links`

最低字段：

- `content_item_id`、`topic_id`、`relation_type`；
- `relation_type` 建议包含 `explains`、`example_of`、`counterexample_of`、`practice_for`、`prerequisite_support`、`revision_for`；
- `mapping_confidence`、`mapping_source`、`review_status`、`reviewed_by`、`reviewed_at`；
- `evidence_note`、`link_version`、`valid_from`、`valid_to`。

模型可以提出候选映射，但不能将自身置信度当作教研批准。当前未经人工审核的映射保持 `candidate`，不得改变正式知识图谱。

### 4.9 `methodology_methods`

方法实体描述“如何教、如何学”，不复制某个内容来源：

- `method_id`、`method_version`、`name`、`method_family`；
- `definition`、`applicable_stage`、`applicable_subjects_json`；
- `prerequisites_json`、`expected_outcomes_json`、`contraindications_json`；
- `evidence_summary`、`review_status`、`active_from`、`active_to`。

示例方法族包括概念辨析、先修补缺、 worked example、反例教学、错因诊断、检索练习、间隔复习和迁移练习。名称可以中英文混用，但定义与适用边界必须中文可读。

### 4.10 `methodology_content_method_links`

最低字段：

- `content_item_id`、`method_id`、`link_version`；
- `method_role`、`evidence_note`、`application_stage`；
- `mapping_confidence`、`review_status`、`reviewed_by`、`reviewed_at`。

“标题出现某方法词”不足以证明内容实际采用该方法。当前未审链接保持 `candidate`。

### 4.11 `methodology_metric_snapshots`

只保存经平台批准 API、书面授权或站点明确许可取得的公开聚合指标：

- `metric_snapshot_id`、`content_item_id`、`observed_at`、`acquisition_mode`；
- `view_count`、`like_count`、`favorite_count`、`share_count`、`comment_count`；
- `source_metric_schema_version`、`normalization_context_json`、`evidence_level`。

所有数值字段可为 `NULL`。没有权限取得、平台不提供或本次失败都必须写成 `NULL` 并记录原因，不能写成 `0`。只保存评论数量等获准聚合值，不保存原评论、评论者身份、情感分析语料或弹幕。

### 4.12 `methodology_quality_assessments`

质量审核必须保存七个独立维度，不以一个总分替代：

| 维度 | 建议字段 | 含义 | 主要限制 |
|---|---|---|---|
| 热度 | `popularity_score` | 在同平台、同发布时间与同类内容中的相对触达 | 跨平台不可直接比较；无授权指标时为 `NULL` |
| 反馈 | `feedback_score` | 允许使用的聚合互动所反映的接受度 | 不抓取或分析原评论；不得等同学习效果 |
| 教研 | `instructional_score` | 正确性、课标一致性、年级与赛道适用性 | 只能由有责任人的人工教研审核给出 |
| 方法 | `method_score` | 教学步骤、可迁移性、例证与练习设计 | 需结合已审核的方法映射 |
| 时效 | `freshness_score` | 与现行课标、教材、考试范围和发布日期的一致性 | “新”不自动等于“正确” |
| 证据 | `evidence_score` | 来源可追溯、论据充分、交叉核验程度 | 搜索摘要或单一标题命中不得高分 |
| 风险 | `risk_score` | 版权、隐私、错误、营销、未成年人及平台条款风险 | 0 表示已确认低风险，100 表示高风险；未知为 `NULL` |

最低其他字段：`assessment_id`、`content_item_id`、`rubric_version`、`assessor_type`、`assessor_id`、`assessed_at`、`instructional_review_status`、`rights_gate_status`、`privacy_gate_status`、`quality_status`、`risk_flags_json`、`review_note`。

评分规则：

- 每个维度建议使用 0—100，但缺失不插补，不把 `NULL` 纳入平均，也不以 0 代替未知。
- V1 不要求生成单一综合分；产品优先展示分维度结论和审核状态。
- 热度和反馈只能辅助发现，不能证明内容正确或有效。
- 教研、版权或隐私复核没有全部通过时，推荐状态与质量审核状态必须为 `pending_review`。
- `rights_gate_status` 或 `privacy_gate_status` 未通过时，即使教研分高也不得发布。
- 严重事实错误、侵权、未成年人隐私或平台条款风险是阻断项，不能用其他高分抵消。

### 4.13 `methodology_query_cells`

每个查询单元必须在执行前注册：

- `query_cell_id`、`matrix_version`、`topic_id`、`content_intent`；
- `grade_stage`、`track`、`curriculum_version_id`、`textbook_edition_id`；
- `region_code`、`source_id` 或 `source_lane`、`time_bucket`；
- `query_variant`、`query_text`、`acquisition_mode`；
- `applicability_status`、`not_applicable_reason`；
- `declared_depth_type`、`declared_depth_value`、`priority`、`review_status`。

只有经审核的 `not_applicable` 单元可从覆盖分母排除。无结果、受条款阻断、登录/付费、人工深度未完成和日期未知都不是 `not_applicable`。

### 4.14 `methodology_query_executions`

最低字段：

- `query_execution_id`、`run_id`、`query_cell_id`、`attempt_no`；
- `started_at`、`completed_at`、`execution_mode`、`status`；
- `cursor_before`、`cursor_after`、`pages_or_results_examined`、`depth_reached`；
- `result_count`、`new_item_count`、`duplicate_count`；
- `outcome`：`completed_with_results`、`completed_zero_results`、`blocked_by_terms`、`manual_depth_limited`、`login_required`、`paid`、`temporary_failure`、`date_unknown`；
- `gap_reason`、`retry_after`、`evidence_note`。

零结果是有效的查询执行证据，但不能增加专题内容槽位覆盖。403、验证码或反爬响应必须记为阻断，不得切换代理、cookie 或非官方接口继续。

### 4.15 `0035` 三张只追加事件表

`methodology_content_check_events` 保存每天对已登记公开链接的在线可用性检查：内容、导入运行、检查时间、公开表面、`available/unavailable/restricted/not_found/unknown/error` 状态及最小证据。每次检查新增事件，不更新或删除旧事件；“旧的不删除”因此同时覆盖链接曾经可用、后来受限或消失的历史。

`methodology_topic_link_review_events` 保存每条“内容观察—知识点—关系类型”的审核决策，`methodology_method_link_review_events` 保存每条“内容观察—方法”的审核决策。两表都只允许追加 `candidate`、`approved` 或 `rejected` 事件，并记录审核者类型、理由和时间：

- 新发现映射先追加 `candidate`；
- 人工教研通过时再追加 `approved`，不得覆写原候选；
- 判断不适用或错误时追加 `rejected`，仍保留此前候选/批准历史；
- 当前有效状态由同一映射的最新事件决定；同一时间冲突必须失败，不允许靠行顺序猜测；
- 自动模型只能产生候选，不能自行产生可公开的 `approved`。

三表均由数据库触发器禁止 `UPDATE` 和 `DELETE`。当前 D1 有在线检查事件 321、专题映射审核事件 200、方法映射审核事件 150。事件数可以高于 142 条内容，因为旧内容在扩充时发生重评、追加检查和标签复核；这正是只追加历史的预期结果，不是重复内容总量。

### 4.16 `0036–0037` 用户指定教师优先级与高考阶段标签

`0036_methodology_user_priority_targeting.sql` 增加三张只追加事件表：

- `methodology_teacher_priority_events` 原样保存用户指定姓名、学科和 `highest` 优先级；
- `methodology_teacher_identity_events` 保存公开账号消歧结果、平台 ID、证据和置信度；同名候选先验证教师主体、学科、高中学段和原创/授权关系，再在相容候选中选择公开粉丝数最多者。证据必须保留所有候选的粉丝数或 `unavailable`、观察时间、来源和入选/排除理由；粉丝数只用于身份消歧，不是质量分或批准。别名可解析到同一账号，但不得重复创建内容实体；
- `methodology_content_targeting_events` 保存 `gaokao` 赛道、`g1/g2/g3/all/unknown` 年级阶段、`daily/first_round/second_round/third_round/sprint/unknown` 复习轮次及标准内容角色。

`0037_methodology_detailed_labels.sql` 在内容定位事件上增加 `detailed_labels_json`，用于写作结构、真题复盘、限时策略、分层训练、系统课程等细粒度公开标签。年级与复习轮次必须有公开证据；没有证据时保留 `unknown`。三表均由触发器禁止 `UPDATE` 和 `DELETE`，当前 D1 事件数分别为 42、66、39；内容定位当前映射 38，所有当前事件仍为 `candidate`，自动批准数为 0。

### 4.17 `0038` 用户指定教师近十年视频清单

`0038_methodology_teacher_video_inventory.sql` 增加四张只追加表：

- `methodology_teacher_video_scope_events`：保存用户指定姓名数组、学科数组、公开账号、滚动十年窗口、`highest`、`grading_mode=none` 和新旧排序政策；
- `methodology_teacher_video_collection_runs`：保存每次公开表面分页数、观察数、窗口内清单数、完成状态和 `gap_reason`；
- `methodology_teacher_video_inventory_events`：保存 BV 号、链接、标题、真实发布时间、公开聚合指标、候选知识点、年级、轮次、权利/隐私边界和 `pending_review`；
- `methodology_topic_recency_priority_events`：同一 `topic_key` 内按真实 `published_at` 倒序，最新为 `recency_rank=1`。

采集优先级、新旧排序和推荐状态互相独立。用户指定内容都可以是 `highest`，但仍不代表高质量或已批准。`0038` 四表均拒绝 `UPDATE` 和 `DELETE`；当前历史事件数 21 / 25 / 10,961 / 7,509，排序当前快照 6,379，策略违规为 0。

### 4.18 `0039–0042` 高三九科差异化知识图谱匹配

`0039_g3_knowledge_methodology_graph.sql` 建立 5 张版本化基础表：

- `knowledge_graph_releases`：记录按学科发布的版本、范围和教研审核状态；
- `knowledge_graph_release_nodes`：保存发布内的学科根节点、父域和细分知识/题型/任务节点；
- `knowledge_graph_release_edges`：保存父子包含关系与“先学 → 后学”顺序关系；
- `knowledge_methodology_inventory_match_events`：只追加保存教师视频清单事件与图谱节点的候选匹配；
- `knowledge_methodology_content_match_events`：只追加保存通用方法论内容与图谱节点的候选匹配。

`0040_g3_all_subject_organization_profiles.sql` 在每个图谱发布上增加 `organization_profile` 和 `organization_label`。当前高三普通高考发布覆盖九科，每科采用自己的主组织轴：

| 学科 | 组织方式 | 节点 | 边 |
|---|---|---:|---:|
| 数学 | 知识点为主，结合题型与参数变化 | 79 | 143 |
| 语文 | 试卷题目任务为主，结合文本证据与表达 | 60 | 109 |
| 英语 | 语言基础与听、读、写考试任务双线 | 67 | 121 |
| 物理 | 物理模型与规律为主，结合过程、实验和题型 | 122 | 225 |
| 化学 | 物质与反应体系为主，结合实验、流程和计算 | 122 | 226 |
| 生物 | 生命概念与机制为主，结合实验探究和材料分析 | 109 | 202 |
| 历史 | 时序与专题双线，结合史料实证、历史解释和题型 | 70 | 127 |
| 地理 | 自然、人文、区域系统结合地图图表与过程分析 | 71 | 129 |
| 思想政治 | 课程模块与核心概念结合材料逻辑和规范论证 | 65 | 118 |
| 合计 | 九科差异化 | 765 | 1,400 |

765 个节点由 9 个学科根节点、103 个父域和 653 个细分节点组成；756 条包含边确保所有非根节点都进入图谱，644 条有向无环顺序边表达学习路线。前端必须加载发布定义的全部节点，用大圆表示父域、小圆表示细分节点，支持滚轮指针缩放与左键拖动。

全局 10,961 条唯一“账号范围 × 视频”事件对应 11,863 条学科归属和 10,942 个唯一 BV。当前 matcher 快照生成 13,663 条教师清单候选匹配和 99 条通用方法论精选内容匹配，批准项均为 0；5,818 条证据不足的学科归属保留在相应学科根节点待细分，不得猜测或删除。451 条事件同时归属 3 科；16 组跨账号重复 BVID 形成 19 条额外账号范围关系，跨学科复用与跨账号重复必须分别报告。

`0041_g3_matcher_snapshots.sql` 同时允许通用内容保留 `screened_manifest_scope_pending_classification` 根节点候选，并新增只追加的 `knowledge_methodology_matcher_snapshots` 和 `knowledge_methodology_matcher_activation_events`。只有匹配行数完整且不比当前快照更旧的快照可以激活；当前读取使用：

- `knowledge_methodology_current_matcher_snapshots`：每个发布只选最新激活的 matcher 快照；
- `knowledge_methodology_current_inventory_matches`：只暴露最新快照版本的教师清单匹配；
- `knowledge_methodology_current_content_matches`：只暴露最新快照版本的通用内容匹配。

事件历史与当前产品投影必须分开统计。历史上生成的旧错误 v1/v2 匹配行按只追加规则继续保留，不能 `UPDATE` 或 `DELETE`；current 视图通过每个发布最新快照的 `matcher_version` 排除这些旧行。2026-07-24 最终本地导入后，`g3-all-subject-methodology-matcher-v3` 的当前投影为 13,663 / 99，历史事件表累计为 46,048 / 358，另有 20 个 matcher 快照与 20 个激活事件；历史累计会随以后追加快照继续增长，不能当作当前产品数量。`0042` 的复合索引保证 current 读取和激活完整性核查无需扫描整科历史。所有节点、边和匹配仍为 `candidate_academic_review_required`，不能称为官方完整考纲或正式推荐。详细结构见 [`G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md`](G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md)，当前数据报告见 [`../reports/g3-all-subjects-knowledge-graph-2026-07-24.md`](../reports/g3-all-subjects-knowledge-graph-2026-07-24.md)。

### 4.19 `0043` 三 Agent 方法论分析账本

`0043_methodology_multi_agent_analysis.sql` 增加以下 7 张只追加表：

| 表 | 职责 |
|---|---|
| `methodology_analysis_pipelines` | 固定学科、知识图谱发布、教师范围、inventory 快照哈希、证据政策与候选状态 |
| `methodology_analysis_agent_runs` | 保存 extractor、fusion、reviewer 的版本、输入哈希、模型标识、作用域和独立性键 |
| `methodology_analysis_agent_state_events` | 追加记录 `queued/started/completed/failed/needs_human_review` 状态 |
| `methodology_analysis_agent_evidence_links` | 把每项分析结论绑定到清单事件、内容、知识节点和证据定位 |
| `methodology_analysis_agent_output_events` | 保存逐视频提炼、教师画像、学科融合、独立复核和结论比较候选 |
| `methodology_analysis_agent_discussion_events` | 保存不一致时的有界、逐轮、带证据讨论 |
| `methodology_analysis_agent_resolution_events` | 保存一致、讨论后解决或未解决的最终候选决议 |

所有表都有 `UPDATE`、`DELETE` 拒绝触发器；`methodology_analysis_current_agent_states` 只投影每次 Agent 运行的最新状态事件。reviewer 的 `independence_key` 必须与 extractor、fusion 不同，且该约束对先插入 reviewer 或后插入 reviewer 两种顺序都成立。`resolved_after_discussion` 必须存在真实讨论事件；未解决的 Agent 分歧只能写入 `human_review_required`。一致或讨论后收敛也不会自动批准：没有其他阻断时最多为 `candidate_academic_review_required`；若学术主张、权利/留存或年级边界仍未决，则合法且应保持 `human_review_required`。

执行顺序固定为：

1. extractor 按“学科 × 教师 × 视频 × 知识节点”读取证据，逐视频提炼并按教师批次保留结果、适用条件、局限与证据缺口；当前 v1 不在 extractor 内静默合并视频；
2. fusion 按“学科 × 知识节点”比较各教师的特长、局限和证据覆盖，保留分歧，形成组合候选，不选“最像某位教师”的表达；
3. reviewer 先仅依据原始证据独立走完提炼与融合，再读取前两者输出逐条比较；存在实质不一致时发起最多配置轮数的讨论，超过上限仍不一致则转人工复核。

正式适配器会把输出合同送入模型请求。讨论产生的新 extractor/fusion 结果必须重新通过各自原始输入合同，且三方引用的每个证据 ID 都必须存在于本轮原始证据白名单；共同引用同一个虚构 ID 不能形成一致结论。

三者都必须执行 `method_structure_without_identity_or_voice_imitation`：只提取有证据的步骤、决策规则、适用条件、检查点与常见失误，禁止冒充讲师、复刻身份、声音、口头禅、招牌措辞或其他可识别表达。用户指定教师的 `highest` 只决定采集优先级；粉丝数只用于同名账号身份消歧，播放、点赞、收藏、评论等热度只用于描述公开反馈，**均不得用于判断教学优劣、融合权重或自动批准**。

证据门禁在代码与数据库中同时执行。`public_title`、`public_metadata`、`existing_topic_match` 不能把 `supports_method_steps` 设为真；字幕片段与人工标注必须记录 `rights_class=authorized_analysis`。v2 可以用 `link_only + public_non_personal_learning_content` 的公开简介/分P支持其字面可见的学习活动或课程顺序，但不得升级成未公开的内部算法、适用条件、选择规则、自检、错误或效果。全量 Provider 清单仍没有 method-ready 证据；当前 D1 非零行只来自下述隔离 Codex canary。完整 Agent 合同、输入示例、运行命令和失败关闭行为见 [`METHODOLOGY_MULTI_AGENT_ANALYSIS.md`](METHODOLOGY_MULTI_AGENT_ANALYSIS.md)。

### 4.20 `0045` v2 证据收据与双门禁

`0045_methodology_analysis_evidence_and_gate_status.sql` 保留 legacy v1 行并增加：

- `source_observed_at`、原文/摘要/观察三组完整 SHA-256、`authorized`、`authorization_basis` 与三类隐私标签；
- `link_only` 证据的 `digest_receipt_only` 和 `raw_artifact_retained=false` 约束；
- `evidence_gate_status=legacy_unverified/pending/ready/blocked` 与 `product_gate_status=blocked/internal_preview/publication_review_ready` 两条独立状态轴；
- v2 evidence-ready 触发器，要求全部输出证据引用解析到同 pipeline、同发布、同节点的 v2 证据；
- 继续拒绝 `UPDATE` 和 `DELETE`，并允许“讨论后语义收敛但仍需人工审核”的 `resolved_after_discussion + human_review_required`。

`evidence_gate_status=ready` 只证明证据收据、引用和范围完整性，不证明版权/许可、教研准确性、年级归属或推荐资格。`product_gate_status=internal_preview` 只允许受保护人工审阅；当前实现默认关闭，使用可信认证邮箱白名单或 48+ 字符高熵服务端 token，禁用 URL/query token 和浏览器持久化，并返回 `no-store/noindex`。公开方法 catalog 仍只读取批准记录；学生产品、学习计划与 tutor 均不读取分析候选。

## 5. 预注册查询矩阵

矩阵单元定义为：

```text
专题叶子 × 内容意图 × 学段/复习阶段 × 赛道 × 课程/教材版本
× 适用地区 × 来源通道 × 时间桶 × 查询变体
```

维度必须通过适用规则裁剪，而不是无条件做笛卡尔积。例如，全国通用概念讲解默认只创建 `CN` 单元；只有地方教研、地区教材适用、地方卷型或评分分析才展开省级地区。

每个活动叶子专题至少审计以下内容槽位：

1. 课标或课程锚点；
2. 先修知识和学习路线；
3. 概念讲解；
4. 例题或方法；
5. 易错、反例或边界；
6. 练习或诊断。

实验、评分点、竞赛拓展按专题适用性增加。一个内容项可以支撑多个槽位，但每条专题关系必须独立审核。

建议查询变体：

```text
“{小点}” “高中{学科}” (讲解 OR 例题 OR 易错)
“{小点}” (“高一” OR “高二” OR “高三”) “{教材版本}”
“{小点}” (前置知识 OR 知识网络 OR 学习路径)
“{小点}” (典型题 OR 评分点 OR 失分原因 OR 错因)
“{小点}” (误区 OR 反例 OR 易混)
“{小点}” (实验 OR 演示 OR 探究)
“{小点}” “{省份}” “{年份}” (教研 OR 公开课 OR 一轮 OR 二轮 OR 专题)
```

B站与抖音查询只能通过人工平台内检索或获批官方 API 执行。人工执行必须预先声明检查结果条数或页数；平台排序变化意味着该深度只能描述本次操作，不能推断全平台覆盖。

## 6. 覆盖指标与诚实表述

### 6.1 必报指标

```text
查询执行覆盖率 = 完成到声明合法深度的适用查询单元数 / 全部适用查询单元数
来源新鲜度 = 在各自 SLA 内完成检查的启用来源数 / 全部启用来源数
专题槽位覆盖率 = 已通过审核的专题内容槽位数 / 全部适用专题内容槽位数
教研审核率 = 已完成教研审核的唯一内容项数 / 待审核唯一内容项数
可发布链接率 = 权利、隐私和教研均通过的链接型内容项数 / 唯一内容项数
```

这些指标必须同时按学科、叶子专题、地区、季度、来源通道和执行模式分组。禁止只给一个总体百分比掩盖整类缺口。

### 6.2 分母规则

- `completed_zero_results` 计入查询执行覆盖率的已执行分子，但不计入专题槽位覆盖。
- `blocked_by_terms`、`manual_depth_limited`、`login_required`、`paid` 和失败重试仍留在适用分母，并单独显示数量。
- 只有预先审核且有原因的 `not_applicable` 才从适用分母排除。
- `NULL` 不计作 0，也不能自动计作未发生。例如 `view_count=NULL` 表示不知道，不表示无人观看。
- 分母、`matrix_version`、统计生成时间和时间范围必须与每份报告一起发布。

### 6.3 可以和不可以说的话

可以说：

> 截至 2026-07-22，查询矩阵 v1 在登记来源及各来源声明深度内执行 X/Y 个适用单元；发现 N 个唯一链接，其中 M 个完成教研审核，B 个受平台条款阻断。统计不覆盖私密、已删、未索引或算法未展示内容，不代表全网完整。

不可以说：

- “B站和抖音教学视频已经全部拿全”；
- “没有搜索结果，所以该专题没有内容”；
- “有链接，所以视频、字幕和全文已入库”；
- “热度高，所以教学有效”；
- “没有取得指标，所以播放量是 0”。

回填完成后可隔 7 天重跑。连续两轮无新增，只能表述为“在登记来源和声明深度内达到操作饱和”，不能升级为全网穷尽。

### 6.4 公开目录门禁

`GET /api/methodology/catalog` 是产品可见投影，不是内部候选浏览器。接口必须强制要求内容推荐状态为 `approved`，并只返回最新专题映射审核事件和最新方法映射审核事件均为 `approved` 的关系；客户端传入其他审核状态也不能绕过该门禁。`candidate`、`pending_review`、`rejected`、权利/隐私未通过或最新在线检查不可用的内容一律不进入公开目录。

因此当前 D1 虽已加载 142 条内容，公开 catalog 的批准内容仍为 0；这不是查询故障，而是审核门禁按设计生效。118 条 screened 候选和用户最高优先队列都不能绕过 `approved` 门禁。

## 7. 平台、版权和隐私边界

### 7.1 来源获取规则

| 来源 | 无额外授权时允许 | 获得匹配授权后 | 始终禁止 |
|---|---|---|---|
| B站 | 人工核验公开链接与最小元数据 | 获批官方 API 的明确 scope 内读取 | 爬虫、非官方 API、cookie/验证码绕过、批量下载、字幕/弹幕/评论采集 |
| 抖音 | 人工核验公开链接与最小元数据 | 获批官方 API 的明确 scope 内读取 | 爬虫、垂直搜索、镜像、登录凭证、批量下载、评论/用户图谱采集 |
| 普通网页 | 条款与 robots 均允许时抓取必要元数据；否则人工链接 | 明确开放许可范围内保存获准字段 | 绕过登录、付费、验证码、反爬或校内访问 |
| 自营/书面授权内容 | 按内部审核状态保存 | 按合同范围使用 | 超出许可用途、期限或地域继续公开 |

robots 允许只解决自动访问的一部分问题，不等于取得复制、改编、训练或再发布许可。公开可访问也不等于可以镜像。

### 7.2 永不进入本域的数据

- 视频、音频、截图集合、封面缓存、课件或网页/帖子全文；
- 字幕、ASR/OCR 全文、原评论、弹幕、评论者或观看者标识；
- 登录 cookie、访问令牌、二维码状态、账号密码或绕过风控所需数据；
- 学生姓名、账号、作业、答案、学校、班级、联系方式、位置、人脸、声音或其他学生个人信息；
- 为内容去重而非法取得的媒体文件或文本指纹。

如果未来业务确实需要保存某类正文或媒体，必须另立版权、隐私、安全和存储评审，不得默默扩大本规范。

### 7.3 合规复核入口

以下官方页面是 2026-07-22 制定本边界时的复核入口，条款变化后应更新 `methodology_source_registry.terms_hash` 和检查时间，不能把本次结论永久化：

- [B站用户协议](https://www.bilibili.com/blackboard/user-rule-linux.html?night=1&padding=0)
- [B站开放平台开发者协议](https://open.bilibili.com/agreement/developer-service)
- [抖音用户协议](https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448)
- [抖音开放平台开发者协议](https://open.douyin.com/platform/resource/docs/operation-standard/agreement-protocol)
- [中华人民共和国著作权法](https://www.npc.gov.cn/c2/c30834/202011/t20201119_308796.html)
- [中华人民共和国个人信息保护法](https://www.npc.gov.cn/npc/c2/c30834/202108/t20210820_313088.html)
- [未成年人网络保护条例](https://www.miit.gov.cn/jgsj/zfs/xzfg/art/2023/art_60743e5d87b349099d24fdd54d77d8ab.html)

这些链接用于工程与合规复核，不替代针对实际主体、部署地区、商业模式和授权合同的法律审查。

## 8. 去重、版本与删除例外

### 8.1 去重

- 平台内容优先使用 `(source_id, native_content_id)` 作为稳定身份。
- 普通网页使用规范化 `canonical_url`；保留 `original_url`，去除 fragment 和已知跟踪参数，但不得把内容不同的 URL 粗暴合并。
- 同平台同原生 ID 是精确重复；跨平台同一作品、转载或语义近似只建立关系或聚类标记，不删除成员来源记录。
- 本域不保存媒体正文，因此不为外部视频计算文件 SHA-256；使用允许保存的元数据生成 `metadata_hash`。
- 标题、创作者、时长和发布时间只能产生近重复候选，不能未经人工确认自动合并。

### 8.2 双状态模型

采集历史与服务状态必须分开：

- 采集历史只追加：旧 `content_observations`、`query_executions`、`metric_snapshots` 和 `quality_assessments` 不因新版本或日常窗口变化删除。
- 服务状态可收紧：`active` 可以经新观察变为 `rights_hold`、`removed_at_source`、`withdrawn` 或 `privacy_removed`，并立即停止公开、嵌入和推荐。

“旧的不删除”指不做常规淘汰，不能覆盖版权和隐私义务。如果误存了禁止内容、收到有效隐私删除请求、授权撤回或版权下架通知，必须物理删除依法不得继续保存的正文、文件或个人信息。历史账本只保留不含个人信息和受保护表达的 tombstone，例如随机内部 ID、处置时间、原因类别和运行 ID。

## 9. 每日只追加运行协议

通用方法论矩阵建议复用 `foundation:daily` 的工程模式，但使用独立锁、独立 inbox、独立 schema 和独立报告：

1. 取得 `methodology-daily` 独占锁，冻结 `matrix_version`、来源注册表版本和条款快照；
2. 从上次成功游标回看 72 小时，首次运行从 2023-07-22 回填；
3. 优先检查允许自动访问的官方 API、RSS 和网页来源；
4. 通用 B站/抖音候选在未获批产品级 API 时生成 `manual_check_due`，由人工按声明深度核验；
5. 候选先进入不可变 inbox，完成 URL/原生 ID、时间和来源规范化；
6. 权利与隐私门禁先于正文提取、模型标签和产品发布；本域默认没有正文提取；
7. 每次在线核验都追加一条 `methodology_content_check_events`；可用性变化不覆盖旧事件；
8. 新专题/方法标签先追加 `candidate` 审核事件，人工教研决定再追加 `approved` 或 `rejected`，保留完整决策历史；
9. 幂等写入稳定内容项，追加观察、指标、映射、检查和审核版本；
10. 全批验证通过后才切换产品可见投影；公开 catalog 强制只读取最新审核为 `approved` 的内容与关系；
11. 生成覆盖、质量、权利、隐私、在线状态和缺口统计；
12. 最近内容高频复查，历史链接按周或月抽查，无需每天重刷三年全部对象。

网络失败遵守 `Retry-After`；408、429 和 5xx 只做有限指数退避。403、验证码或平台风控记为 `blocked_by_terms`，不切换代理、cookie 或非官方通道。

用户指定教师视频使用独立日任务：每天生成北京时间滚动十年范围，逐个已解析 B站公开账号检查匿名公开列表/搜索表面，只保存最小元数据，再向 `0038` 四张事件表追加范围、运行、清单和同知识点新旧排序事件。每个账号都必须记录分页完成度、平台计数差额和风控缺口；不得绕过登录、验证码或访问控制，也不得把该研究清单投影为正式推荐。可执行协议见 [`METHODOLOGY_TEACHER_VIDEO_DAILY.md`](METHODOLOGY_TEACHER_VIDEO_DAILY.md)。

## 10. 可执行操作命令

以下脚本和 `package.json` 命令已经实现，从 `D:\PhD\AI教育\apps\web` 执行：

```powershell
cd "D:\PhD\AI教育\apps\web"

# 生成/校验固定 V1 预注册矩阵；不访问受限平台，也不导入数据库
npm.cmd run methodology:matrix

# 校验 matrix + manifests，并生成 tmp/methodology-import.sql；不修改 D1
npm.cmd run methodology:import

# 应用本地 0034–0038 migrations，并以幂等、只追加方式导入本地 D1
npm.cmd run methodology:import:local

# 整合用户指定教师批次，并生成/应用最高优先级、身份与阶段标签事件
npm.cmd run methodology:priority:integrate
npm.cmd run methodology:priority:import
npm.cmd run methodology:priority:import:local

# 生成逐教师、逐内容和详细标签报告
npm.cmd run methodology:priority:report

# 准备当日滚动十年范围，并校验/应用教师公开视频清单
npm.cmd run methodology:teacher-videos:daily:prepare
npm.cmd run methodology:teacher-videos:import
npm.cmd run methodology:teacher-videos:import:local

# 输出分母透明的覆盖、质量、风险、NULL、教师清单和缺口统计
npm.cmd run methodology:stats

# 生成高三九科差异化图谱、完整前端投影、当前 matcher 快照、匹配事件和待导入 SQL；不修改 D1
npm.cmd run knowledge-graph:g3:build

# 应用 0039–0042 并以稳定 ID 导入高三九科图谱、候选匹配和当前快照
npm.cmd run knowledge-graph:g3:import:local

# 汇总正式教师清单、当前知识点匹配和可用分析证据；只生成工作计划，不调用模型
npm.cmd run methodology:agents:plan

# 校验单个分析输入并输出执行计划；不调用模型
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json"

# 仅在输入含 method-ready 授权证据且已配置模型时执行三 Agent
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json" --execute

# 校验当前 v2 最小公开证据包
npm.cmd run methodology:evidence:verify -- --input "..\..\data\methodology\evidence\2026-07-27\g3-math-sequences-public-evidence.json"

# 固定 Codex v2 运行：先 dry-run 生成 SQL；显式 :local 才应用 D1
npm.cmd run methodology:codex:import
npm.cmd run methodology:codex:import:local
```

本地界面继续使用固定端口 `8788`：运行 `npm.cmd run dev -- --host 127.0.0.1 --port 8788` 后访问 `http://localhost:8788/product/`。

当前行为：

- `methodology:matrix` 生成稳定 `query_cell_id`，写出适用/N/A 原因、合法获取方式和声明深度，并在矩阵漂移时失败。
- `methodology:import`、`methodology:priority:import` 和 `methodology:teacher-videos:import` 是 dry-run/SQL 生成步骤，对应的 `:local` 命令才应用本地 `0034–0038` migrations 和 D1 数据；导入器拒绝 `--replace`、`--prune` 和 `--delete`，并通过稳定 ID 保持重放幂等。
- `methodology:stats` 必须显示所有分母、`NULL` 数、零值数、阻断数和矩阵版本；不得把未知值默认填零。
- `knowledge-graph:g3:build` 只生成并校验九科候选图谱、完整前端投影、matcher 快照、匹配事件和 SQL；`knowledge-graph:g3:import:local` 才应用 `0039–0042` 并写入本地 D1。事件表保留全部历史，产品与统计读取 `0041` current 视图，`0042` 为相关读取与完整性检查提供复合索引；两类匹配均不能绕过 `approved` 门禁。
- `methodology:agents:plan` 扫描正式教师清单、当前 matcher 和可选授权证据，按学科与教师分区并输出快照哈希；不调用模型、不写 D1。`methodology:agents:run --input ...` 默认只做输入规范化、证据就绪检查和计划输出；加 `--execute` 才可能调用三 Agent。没有 method-ready 证据时，即使带 `--execute` 也在模型前失败关闭。该正式 Provider runner 仍不自动持久化。另有 `methodology:evidence:verify` 和固定 `methodology:codex:import(:local)` 只处理当前 v2 Codex 单节点产物；当前分析表已由该路径写入 1/3/3/2/4/1/1 行，不能解释为全量 Provider 已运行。
- legacy 通用候选工具 `methodology:curate-bilibili` 逐 ID 消费独立二审结论，只让 `retain` 进入后续准备；`methodology:prepare-expansion` 对旧 B站 `high` 候选强制执行播放量不少于 100,000 且收藏量不少于 1,500，并拒绝只有专题、没有显式方法步骤/框架的记录；`methodology:expansion-report` 输出可读审计清单。这些质量门禁禁止用于 `teacher-videos` 范围或清单。
- 筛选/扩充命令处理仓库中已核验的公开链接 manifest；独立教师视频采集器只处理已解析账号的匿名公开最小元数据。两类命令都不会绕过平台限制，也不代表已经执行完 8,154 个查询单元或穷尽全部平台内容。

## 11. 验收门槛

### 数据与覆盖

- [x] `0034` 已定义 13 张基础表，`0035` 已定义 3 张检查/审核事件表，`0036` 已定义 3 张用户教师优先级/身份/内容定位事件表，`0037` 增加细粒度标签，`0038` 已定义 4 张教师视频范围/运行/清单/新旧排序事件表，`0043` 已定义 7 张三 Agent 分析只追加表；合计 30 张 `methodology_*` 表均有稳定主键、时间字段、必要唯一约束及历史不可变触发器；
- [x] `0039` 已定义 5 张版本化图谱/匹配表，`0040` 已增加九科组织档案，`0041` 已增加只追加 matcher 快照、激活事件和 current 视图，`0042` 已增加快照复合索引；这些 `knowledge_*` 对象不计入 30 张 `methodology_*` 表。当前九科快照为 765 节点、1,400 边、13,663 条教师候选匹配、99 条通用内容匹配、批准项 0，并与历史只追加累计值分开；
- [x] 三 Agent 全量 Provider 工作计划已覆盖 10,961 个清单事件、10,942 个唯一原生 ID、12,392 个学科教师分配、13,663 个当前 matcher 事件、22 位教师和 9 个学科，快照哈希为 `6022e2869984e7b5`；method-ready 为 0、metadata-only 为 10,961。隔离 Codex 数列 canary 另有 2 个 v2 证据包和 1/3/3/2/4/1/1 行 D1 事件，两种分母必须分开；
- [x] 基线窗口、矩阵版本和当前适用规则可重放；
- [ ] 每个活动叶子专题均有内容槽位期望，缺失也有显式状态；
- [ ] 零结果、N/A、条款阻断、人工深度限制、登录/付费和日期未知没有混写；
- [x] 当前统计明确区分 `NULL` 与数值 0。

### 内容、质量与合规

- [x] 通用 B站/抖音候选继续走 `manual_public_link`；教师视频采集器只访问匿名公开账号表面并保存最小元数据，不绕过登录、验证码、访问控制或风控；
- [x] 当前 manifest、教师视频清单与导入路径没有视频、音频、全文、字幕、原评论、弹幕、头像、学生 PII 或登录凭证；
- [x] 七维评分独立保存，热度与反馈不冒充教学效果；
- [x] 当前 142 条内容保持 `pending_review`，专题/方法/阶段映射以 `candidate` 事件起始，当前 `approved=0`；其中 screened 118 条只是中高质候选，旧 24 条仍是 unscreened legacy pending；
- [x] 当前 10,961 条账号范围清单事件（10,942 个唯一 BV 号）全部为 `highest`、`grading_mode=none`、`pending_review`，批准项为 0；同知识点排序只使用真实发布日期新旧，不使用质量带或热度；
- [x] 三 Agent 输出始终保持 `candidate_academic_review_required`；未收敛分歧转 `human_review_required`，并禁止身份、声音、口头禅或特色措辞模仿；粉丝与热度不参与教学优劣判断；
- [x] 公开 catalog 强制只返回内容与最新映射审核均为 `approved` 的记录，调用方不能请求候选绕过门禁；
- [ ] 权利、隐私或严重错误风险可以阻断发布，不会被其他高分抵消；
- [ ] 下架与隐私删除流程在保留非个人 tombstone 的同时停止公开。

### 运行与恢复

- [x] 教师视频日任务已使用稳定清单事件 ID 幂等写入，新的运行只追加观察；通用矩阵的 72 小时回看仍待运行级验收；
- [ ] 导入失败不产生半批产品可见数据；
- [x] 历史观察、专题/方法链接、指标、质量审核、查询执行、在线检查、标签审核和教师视频四类事件默认只追加且不可覆盖；
- [x] `0043` 七张分析表拒绝 `UPDATE/DELETE`，reviewer 独立性双向受约束，`resolved_after_discussion` 必须有讨论证据，未解决结论必须进入人工复核；
- [x] `0045` v2 证据收据、证据/产品双门禁、固定 Codex 导入器和默认关闭的内部审阅入口已通过幂等、哈希漂移、越权提升与访问控制测试；
- [x] 教师视频采集器将 403、412、验证码或平台风控记为缺口，不包含绕过逻辑；
- [x] `methodology:matrix`、基础导入、用户优先批次整合/导入/报告、教师视频滚动范围/导入和 `methodology:stats` 已实现，方法论数据库契约测试覆盖矩阵、导入幂等、优先级/身份/阶段事件、`0038`、`NULL` 和不可变约束。
- [x] 高三九科图谱生成验证已覆盖九科学科集合、全局节点 ID、边端点、包含边数量、全节点可达、学习顺序无环、无通用占位节点、当前 matcher 版本和批准状态；D1 `integrity_check=ok`、外键违规 0。

## 12. 实施顺序

1. 已冻结 `methodology-matrix-v1`、`methodology-sources-v1` 和通用内容固定三年基线；
2. 已通过 `0034–0045` 建立并加固方法论、九科图谱、三 Agent 账本、历史 seed 对账及 v2 证据/产品门禁；`0046–0048` 另行建立并加固阶段 0.5 补弱演示域，不改变候选审核状态。当前正式 migration 到 `0048`，下一编号为 `0049`；
3. 已实现矩阵生成、人工公开链接 manifest、用户指定教师优先整合、滚动十年账号范围、公开视频最小元数据规范化、只追加导入和统计，以及三 Agent 工作计划、输入门禁、顺序执行和独立复核框架；另完成一个两证据包 Codex 数列 canary、显式 D1 导入与内部审阅页面；
4. 已加载 B站 63、抖音 9、网页 70，共 142 条通用公开链接候选；另加载 21 个 B站公开账号的 10,961 条账号范围清单事件（10,942 个唯一 BV 号），全部 `highest`、不做质量分级并保持 `pending_review`；
5. 下一步先完成数列 canary 的学术、权利/留存、年级边界与推荐人工审核；全量 Provider 工作流继续取得逐视频 method-ready 证据后再运行。同时逐单元执行 8,154 个通用查询，补齐 9 个未完整账号及抖音/其他公开平台缺口，并对 `0039–0042` 的高三九科节点、学习顺序、根节点待细分项和当前匹配逐项完成教研、版权和隐私审核；不得将当前清单表述为全网穷尽；
6. 继续扩展每日在线检查与 `candidate → approved/rejected` 人工审核事件，并完成受控下架、隐私删除和失败恢复的运行级验收；
7. 以后每位用户新增教师都自动继承滚动近十年、无质量分级、`highest` 和同知识点新者优先规则：先追加原名/学科优先事件和身份事件，再加入下一次每日运行；匿名公开表面只用于内部研究清单，取得匹配的官方 API scope 或书面授权前不得升级为平台级完整性承诺或产品投影。

目录级交接说明见 [`data/methodology/README.md`](../data/methodology/README.md)。
