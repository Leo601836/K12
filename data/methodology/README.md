# 教学方法资料采集区

本目录是 `methodology_*` 数据域的文件交换边界。V1 专题与查询矩阵、10 份共 142 条公开链接候选 manifest、`0034–0038` 采集 migrations、用户指定教师优先队列、10,961 条近十年“账号范围 × 视频”初筛 inventory 事件（10,942 个唯一 BV 号）、只追加导入、在线检查/审核事件、三 Agent 分析底座、v2 证据收据与 Codex 单节点运行库均已实现。完整方法论、30 张表的数据字典、覆盖公式和验收门槛见 [`docs/METHODOLOGY_DATABASE.md`](../../docs/METHODOLOGY_DATABASE.md)。

正式 `apps/web` migration 链当前到 `0045`，下一正式编号为 `0046`；独立测试副本仍停在 `0015`，是否同步不由本目录隐式决定。

## 不可破坏的边界

- 通用方法论矩阵首轮基线固定为北京时间 **2023-07-22 至 2026-07-22**；用户指定教师视频使用独立的滚动近十年窗口，当前基线为 **2016-07-24 至 2026-07-24**。两者后续都只追加，旧记录不因窗口滚动删除。
- 覆盖只表示预注册查询矩阵在登记来源、合法获取方式和声明深度内完成，不声称全网穷尽。
- 通用方法论候选和产品级采集在没有与本用途相符的获批官方 API 或书面授权时，只允许人工核验公开链接并保存最小元数据。用户指定教师视频清单可以使用不绕过登录、验证码或风控的匿名公开表面记录最小元数据，但必须逐账号保存分页、平台计数和风控缺口，不能据此承诺平台穷尽。
- 不保存视频、音频、网页/帖子全文、字幕、ASR/OCR 全文、原评论、弹幕、头像、登录凭证或学生 PII。
- `NULL` 是未知、未取得或不适用，不能转成数值 0。
- 未通过教研人工审核的内容、专题映射和方法映射一律为 `pending_review`。
- 日常采集历史只追加；版权下架、授权撤回和隐私删除可以停止服务并删除依法不得继续保存的数据，只保留不含个人信息或受保护表达的 tombstone。

## 数据域：基础 13 表 + 事件 10 表 + 分析 7 表

`0034` 包含以下 13 张基础表：

1. `methodology_source_registry`
2. `methodology_creators`
3. `methodology_ingestion_runs`
4. `methodology_topics`
5. `methodology_content_items`
6. `methodology_content_observations`
7. `methodology_content_topic_links`
8. `methodology_methods`
9. `methodology_content_method_links`
10. `methodology_metric_snapshots`
11. `methodology_quality_assessments`
12. `methodology_query_cells`
13. `methodology_query_executions`

`0035` 增加以下 3 张只追加事件表：

14. `methodology_content_check_events`：保存每次在线可用性检查，不覆盖旧状态；
15. `methodology_topic_link_review_events`：保存知识点标签的 `candidate → approved/rejected` 审核历史；
16. `methodology_method_link_review_events`：保存教学方法标签的 `candidate → approved/rejected` 审核历史。

三张事件表均由触发器禁止 `UPDATE` 和 `DELETE`。模型只能形成 `candidate`；只有责任明确的人工审核才能追加 `approved`，错误或不适用时追加 `rejected`。当前有效状态取同一关系的最新事件，但历史事件永久保留。

`0036` 再增加 3 张只追加事件表：

17. `methodology_teacher_priority_events`：保存用户主动指定的教师名、学科和最高优先级；
18. `methodology_teacher_identity_events`：保存公开账号消歧、平台 ID、证据和置信度；
19. `methodology_content_targeting_events`：保存高考赛道、年级阶段、复习轮次、内容角色和证据。

`0037` 为第 19 张表增加 `detailed_labels_json`，不新增第 20 张表。三张用户优先事件表同样禁止 `UPDATE` 和 `DELETE`；教师优先级只影响检索与复核顺序，不能自动批准内容。

`0038` 增加 4 张用户指定教师视频只追加表：

20. `methodology_teacher_video_scope_events`：账号、滚动十年窗口、无质量分级和最高采集优先级；
21. `methodology_teacher_video_collection_runs`：逐账号分页、观察总数、完成状态和缺口；
22. `methodology_teacher_video_inventory_events`：公开视频最小元数据、候选知识点、年级与轮次；
23. `methodology_topic_recency_priority_events`：同知识点内按真实发布时间倒序的新旧排序。

当前四表分别为 21、25、10,961、7,509 条历史事件；排序表按每个知识点最大 `computed_at` 推导出的当前完整快照为 6,379 条、排名错位 0。策略违规为 0；全部清单仍是 `pending_review`。

`0043` 增加 7 张三 Agent 只追加分析表：

24. `methodology_analysis_pipelines`；
25. `methodology_analysis_agent_runs`；
26. `methodology_analysis_agent_state_events`；
27. `methodology_analysis_agent_evidence_links`；
28. `methodology_analysis_agent_output_events`；
29. `methodology_analysis_agent_discussion_events`；
30. `methodology_analysis_agent_resolution_events`。

全量 Provider 工作计划的 method-ready inventory 仍为 0。`0045` 没有增加第 31 张表，而是升级证据链接与最终决议的 v2 收据、授权/隐私字段和证据/产品双门禁。当前七表已由隔离 Codex 数列 canary 只追加写入 1 pipeline、3 runs、3 states、2 evidence、4 outputs、1 discussion、1 resolution；这些行不代表全量 inventory 已可分析。

## Codex 三 Agent 运行库

[`analysis-runs/`](analysis-runs/) 保存可审计运行产物。2026-07-26 v1 手工编排运行保留为未持久化历史；2026-07-27 v2 运行使用两个 `link_only` 最小公开证据包和三个独立 Codex 子 Agent分析高考数学“数列”单节点。赵礼显只支持“例题练习→同类题迁移”活动顺序；一数只支持课程顺序和公开方法标签，年级保持 `unknown`。Fusion 仅保留教师署名互补分支，不生成共同内部算法；Reviewer 盲审后经 1 轮语义讨论，最终为 `resolved_after_discussion / evidence ready / internal_preview / human_review_required / pending_review`。该 v2 运行已写入正式本地 D1，但只允许默认关闭、认证的内部人工审阅，不改变全量 inventory method-ready=0。

2026-07-28 第二轮运行 [`analysis-runs/codex-g3-math-sequences-teaching-20260728.json`](analysis-runs/codex-g3-math-sequences-teaching-20260728.json) 不再把教师公开标签冒充完整方法，而是由“方法提取 / 教学映射 / 独立审校”三个 Codex 子 Agent 另行建立平台教学候选。它把 5 张方法卡挂到数列 5 个直接子节点和 25 个考点，包含六步流程、选法、步骤、技巧、自检、易错、边界和例子；`g3-math-sequence-proof` 明确为 `teacherEvidenceCoverage=none`。该文件是受保护学生界面预演的唯一平台综合源，状态仍为 `candidate_academic_review_required / pending_review`，没有追加为教师证据或公开批准内容。

运行库不是产品目录。任何单教师研究候选在学科教研、版权、隐私和证据溯源完成前都不能进入 `GET /api/methodology/catalog`、学习计划或 AI tutor。

考试考纲、试卷、答案和评分资料继续进入 `data/foundation/` 与 `exam_*` 域。外部教学链接不得写入 foundation 的四个 manifest。

## 当前矩阵快照

[`matrix/summary.json`](matrix/summary.json) 当前固定：

- `matrix_version=methodology-matrix-v1`；
- `source_registry_version=methodology-sources-v1`；
- 10 个学科、302 个路线大点、906 个叶子小点；
- 27 个大点下共有 81 个 `curated` 教研定制 leaf；其余 825 个 leaf 是 `fallback_generated` 通用占位小点；
- B站、抖音、网页 3 个来源通道；
- 概念讲解、方法策略、易错/反例 3 个查询意图；
- 8,154 个适用查询单元。

这些单元当前是待执行期望，不是已采集内容。906 个 leaf 中只有 81 个是 `curated`，825 个 `fallback_generated` 小点未完成逐点教研审核，`knowledge_node_id` 也尚未绑定正式知识节点，因此不得据此声称存在 906 个教研完整知识点、全部学习路径或全部教学内容已经入库。

## 当前公开链接候选与 screening

当前 10 份 manifest 共 142 条唯一公开链接：

- [`manifests/public-link-pilot.jsonl`](manifests/public-link-pilot.jsonl)：原始 24 条 `unscreened` legacy pending 管线试点；
- [`manifests/screened-bilibili-expansion-2026-07-22.jsonl`](manifests/screened-bilibili-expansion-2026-07-22.jsonl)：新增 4 条 B站 screened 候选；
- [`manifests/screened-web-expansion-2026-07-22.jsonl`](manifests/screened-web-expansion-2026-07-22.jsonl)：新增 17 条网页 screened 候选；
- `screened-bilibili-humanities-v2-2026-07-22.jsonl`、`screened-bilibili-stem-v2-2026-07-22.jsonl`：首批二审保留的 5 条 B站候选；
- `screened-web-official-expansion-v2-2026-07-22.jsonl`：20 条权威网页候选；
- `screened-bilibili-humanities-wave3-2026-07-22.jsonl`、`screened-bilibili-stem-wave3-2026-07-22.jsonl`：第二批二审保留的 11 条 B站候选；
- `screened-web-official-wave3-2026-07-22.jsonl`：29 条权威网页候选；
- [`screened-bilibili-user-priority-2026-07-23.jsonl`](manifests/screened-bilibili-user-priority-2026-07-23.jsonl)：用户指定教师最高优先批次新增的 32 条严格 B站候选。

当前总量口径：

- B站 63、抖音 9、网页教学帖子 70；
- 112 个公开署名讲师或机构、134 个候选教学方法标签、96 个唯一主要叶子专题；
- 142 条均为 `pending_review`，已完成教学内容审核 0、`approved=0`、公开 catalog 0；
- 唯一已执行查询单元为 111 / 8,154（1.3613%），状态仍是 `manual_depth_limited`；
- 抖音匿名公开页未稳定提供聚合互动指标，抖音任一指标非 `NULL` 的指标行数为 0；
- 下载视频 0、字幕或转写 0、原评论 0、复制帖子/网页全文 0、学生反馈样本和 PII 0。

screened 候选共 118 条：`high=87`、`medium=31`；平台为 B站 52、网页 66、抖音 0；来源权威类型为官方机构 25、同行评审期刊 38、教育研究网站 3、平台创作者 52。`screening` 只属于通用 legacy 候选池的历史质量门禁，不适用于现行用户指定教师 V3 inventory；它不是教研批准、推荐批准或学习效果证明，也不改变 `pending_review`。原始 24 条 legacy 数据未通过本轮 screening，必须继续标为 `unscreened` pending，不能被表述为中高质推荐。

2026-07-22 扩充批次新增 65 条严格候选：B站 16、权威网页 49，`high=44`、`medium=21`。B站二审 69 条，保留 16、隔离 53；详细标签和讲师见 [`reports/methodology-expansion-2026-07-22.md`](../../reports/methodology-expansion-2026-07-22.md)，审计结论与同族方法映射见 [`reviews/`](reviews/)。

2026-07-23 用户指定教师批次新增 32 条严格 B站候选（`high=26`、`medium=6`），另对 6 条既有内容只补标签；18 个指定名解析为 17 个唯一公开账号。教师优先级/身份事件为 18 / 18；内容定位当前映射 38、只追加历史事件 39（含 1 条细标签纠正）。34 条链接因方法证据不足或待补核验而写入 [`reviews/user-priority-discovery-quarantine-2026-07-23.jsonl`](reviews/user-priority-discovery-quarantine-2026-07-23.jsonl)，不进入内容 manifest 或 D1 内容表。逐条报告见 [`reports/methodology-user-priority-2026-07-23.md`](../../reports/methodology-user-priority-2026-07-23.md)。

以上质量带和隔离是滚动十年政策生效前的历史口径，不得用于过滤用户指定教师视频。2026-07-24 V3 当前登记 22 个用户原名、24 条学科指令、21 个 B站公开账号、10,961 条账号范围清单事件和 10,942 个唯一 BV 号；22 个原名已完成粉丝数优先账号核验，全部现有范围 UID 保持不变。全部清单为 `highest`、`grading_mode=none`、`pending_review`。抖音公开面审计覆盖 22 / 22 个原名，但 22 个均没有稳定公开十年分页，因此抖音逐视频新增为 0。详见 [`teacher-videos/`](teacher-videos/)。

这 10,961 条是账号公开表面的初筛 inventory，不是已逐条核验的高中教学全集。2026-07-25 审查发现：在 `classification=high_school_teaching` 中，仅标题明确含“初中”的最窄集合就有 57 条，其中 18 条已有候选知识点映射；现有 matcher 对它们形成 61 条 current 候选匹配。修复分类器并追加范围更正事件、重建 matcher 之前，不得把该分类计数描述为“全部高中视频”。完整证据与修复顺序见 [`reports/comprehensive-handoff-audit-2026-07-25.md`](../../reports/comprehensive-handoff-audit-2026-07-25.md)。

统计报告为 [`reports/methodology-stats.json`](../../reports/methodology-stats.json)。本地 D1 已实际加载：专题 1,208、查询单元 8,154、通用内容 142、讲师/机构 112、方法标签 134、指标快照 142、质量审核 166、导入运行 12、查询执行 265、唯一执行单元 111、在线检查事件 321、专题映射审核事件 200、方法映射审核事件 150；教师优先级/身份事件为 42 / 66，教师视频范围/运行/清单/排序历史事件为 21 / 25 / 10,961 / 7,509，当前完整排序快照为 6,379。质量审核和检查/审核事件高于内容总量，是因为旧内容发生重评、追加在线检查和标签复核；旧评分和旧事件按只追加原则保留，不覆盖、不删除。

`GET /api/methodology/catalog` 只公开内容推荐状态及其最新专题/方法审核事件均为 `approved` 的记录；调用方不能通过查询参数请求 `candidate`、`pending_review` 或 `rejected`。因此当前数据库已有 142 条候选，但公开 catalog 仍为 0 条。

## 允许的候选字段

未来 inbox 中每行候选至少应包含：

```json
{
  "candidate_id": "stable-candidate-id",
  "source_id": "registered-source-id",
  "acquisition_mode": "manual_public_link",
  "native_content_id": null,
  "canonical_url": "https://example.invalid/public-item",
  "original_url": "https://example.invalid/public-item?tracking=value",
  "title": "公开页面标题",
  "creator_id": null,
  "published_at": null,
  "published_at_precision": "unknown",
  "observed_at": "2026-07-22T12:00:00+08:00",
  "query_cell_id": "matrix-cell-id",
  "topic_ids": ["topic-id"],
  "metadata_hash": "lowercase-sha256-of-allowed-metadata",
  "rights_status": "link_only",
  "privacy_status": "minimum_metadata_only",
  "review_status": "pending_review"
}
```

该示例 URL 仅为格式占位。候选不得附带正文、媒体文件、字幕、评论、cookie、访问令牌或学生信息。`published_at=null` 不能改写为当天日期，也不能计入时间覆盖。

## 文件布局

当前实际文件布局：

```text
data/methodology/
├── README.md
├── priority/       # 用户指定教师、身份和当前/历史内容定位事件
├── reviews/        # B站二审、方法同族及正式隔离/延后审计
├── matrix/         # 已生成的 V1 专题与预注册查询矩阵
│   ├── knowledge-points.jsonl
│   ├── query-cells.jsonl
│   └── summary.json
└── manifests/      # 1 份 legacy + 9 份 screened，共 142 条
```

隔离项写入 `reviews/*quarantine*.jsonl` 的最小公开元数据审计，不进入内容 manifest。以后如建立 inbox 或 processed，也只能保存本规范允许的最小元数据。本规范不允许建立 `raw/video/`、`transcripts/`、`comments/` 或学生数据目录。

## 通用矩阵每日流程

以下 72 小时回看流程只适用于通用方法论矩阵；用户指定教师滚动十年清单使用 [`docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md`](../../docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md) 的独立账号范围、逐条排除和只追加协议。

1. 冻结来源注册表和查询矩阵版本；
2. 读取上次成功游标并回看 72 小时；
3. 检查允许自动访问的来源；B站/抖音未获批 API 时只创建人工检查待办；
4. 把最小元数据候选写入 inbox；
5. 校验来源、日期、权利、隐私、稳定 ID 和哈希；
6. 每次在线核验追加 `methodology_content_check_events`，可用性变化不改写旧事件；
7. 新知识点/方法标签先追加 `candidate` 事件，人工审核后追加 `approved` 或 `rejected`，不覆盖旧决策；
8. 幂等创建内容项并追加观察、查询执行、指标、检查和审核版本；
9. 未通过全部门禁的内容保持 `pending_review`，公开 catalog 只读取最新审核为 `approved` 的内容与关系；
10. 生成分母透明的覆盖、质量、风险、在线状态、`NULL` 和缺口统计；
11. 失败批次留在隔离区，不发布半批数据。

查询 0 结果应保存为 `completed_zero_results`。403、验证码和反爬应保存为 `blocked_by_terms`，不能切换代理、cookie 或非官方 API 绕过。

## 质量记录

`methodology_quality_assessments` 必须分别保存：

- 热度 `popularity_score`；
- 反馈 `feedback_score`；
- 教研 `instructional_score`；
- 方法 `method_score`；
- 时效 `freshness_score`；
- 证据 `evidence_score`；
- 风险 `risk_score`。

任一字段都可以为 `NULL`。风险分越高表示风险越大；未知风险为 `NULL`，不是 0。热度和反馈只用于发现，不能代替教研正确性或学习效果。教研、版权或隐私复核没有全部通过时，推荐状态与质量审核状态必须为 `pending_review`。

## 覆盖统计

最低必须输出：

- 查询执行覆盖率；
- 来源新鲜度；
- 专题叶子内容槽位覆盖率；
- 教研审核率；
- 可发布链接率；
- 0 结果、N/A、条款阻断、人工深度限制、登录/付费、日期未知、权利待审和隐私待审数量；
- 所有指标的分母、矩阵版本、生成时间和 `NULL` 数。

`not_applicable` 只有经过审核且写明原因时才可退出覆盖分母。零结果可以算查询已执行，但不能算专题内容已覆盖。

## 可执行操作命令

从 `apps/web` 执行：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd run methodology:matrix
npm.cmd run methodology:import
npm.cmd run methodology:import:local
npm.cmd run methodology:priority:integrate
npm.cmd run methodology:priority:import
npm.cmd run methodology:priority:import:local
npm.cmd run methodology:priority:report
npm.cmd run methodology:teacher-videos:daily:prepare
npm.cmd run methodology:teacher-videos:import
npm.cmd run methodology:teacher-videos:import:local
npm.cmd run methodology:teacher-videos:recency
npm.cmd run methodology:stats
npm.cmd run methodology:agents:plan
npm.cmd run methodology:agents:run
npm.cmd run methodology:evidence:verify -- --input "..\..\data\methodology\evidence\2026-07-27\g3-math-sequences-public-evidence.json"
npm.cmd run methodology:codex:import
npm.cmd run methodology:codex:import:local
```

`methodology:matrix` 重建并校验固定矩阵；`methodology:import` 全批校验后只生成 `tmp/methodology-import.sql`；`methodology:import:local` 应用 `0034–0038` 并幂等导入本地 D1；`methodology:priority:*` 整合、校验、导入用户指定教师事件并生成明细报告；`methodology:teacher-videos:*` 准备滚动十年范围、校验视频清单、只追加写入四张 `0038` 事件表并重算同知识点新旧排序；`methodology:stats` 重写矩阵、试点、教师清单与实际 D1 统计快照；`methodology:agents:plan/run` 是全量 Provider 路径，method-ready=0 时失败关闭。`methodology:evidence:verify` 校验 v2 最小证据包；`methodology:codex:import` 只为固定 v2 Codex 单节点运行生成并核验只追加 SQL，`:local` 才备份并应用 D1。Fusion 节点隔离和统一权利门禁已整改；全量大分区的微批/断点续跑仍未完成。导入器拒绝替换、删除、裁剪和发布提升，统计明确区分 `NULL` 与 0。

本轮还增加了 `methodology:curate-bilibili`、`methodology:prepare-expansion` 和 `methodology:expansion-report`。前者要求每个 B站发现项都有独立二审决定并只输出 `retain`；第二个执行时间窗、矩阵、URL/原生 ID、来源、质量带和指标门禁；第三个生成逐条讲师、大小知识点、方法步骤、证据和链接清单。三者都不自动批准候选。

上述筛选/扩充命令只处理已经进入 manifest 的人工公开链接，不会自动抓取 B站或抖音；独立的教师视频采集器只枚举已解析 B站账号的匿名公开最小元数据。两者执行成功都不等于完成全部 8,154 个查询单元，也不等于拿到私密、已删、隐藏、去索引或其他平台内容。

## 下一位实施者的开始顺序

1. 先运行上述命令并检查 `reports/methodology-stats.json` 与用户优先批次报告，确认固定分母、身份和事件数没有漂移；
2. 按 906 个叶子专题和三个内容意图继续执行人工查询，并为零结果、受限或未完成深度留下显式执行状态；
3. 对候选逐条进行教学内容、版权和隐私审核，以只追加事件记录 `candidate → approved/rejected`；内容审核前保持 `pending_review`；
4. 为 825 个通用回退叶子完成逐点教研编目，并绑定正式 `knowledge_node_id`；
5. 按 [`docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md`](../../docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md) 处理每日运行、失败恢复、下架和 NULL 统计；优先补 9 个未完整账号的公开表面缺口；
6. 只有取得匹配的官方 API scope 或书面授权后，才把匿名公开表面采集升级为平台级完整性承诺或产品投影。

## 用户指定教师优先队列（0036）

用户主动提供的教师或账号名进入 [`priority/`](priority/) 最高优先队列。`0036_methodology_user_priority_targeting.sql` 增加三张只追加事件表：

17. `methodology_teacher_priority_events`：保存用户原始指定姓名与最高优先指令；
18. `methodology_teacher_identity_events`：保存公开账号消歧结果与证据；
19. `methodology_content_targeting_events`：保存高考赛道、年级阶段、复习轮次和内容角色。

同名或别名教师可以共享同一公开账号实体，但不得重复创建账号范围；当前“一化/杰哥”共享“一化儿”UID。`highest` 是采集顺序，不自动改变 `pending_review`。V3 对用户指定教师不设置中高质采集门槛；同名账号只在人物、学科和高中学段相容候选中比较公开粉丝数，且粉丝数不构成质量分。身份、范围、版权、隐私和人工教研审核仍不可绕过。完整词表和任务汇报规则见 [`docs/USER_PRIORITY_TEACHER_POLICY.md`](../../docs/USER_PRIORITY_TEACHER_POLICY.md)。

`0037_methodology_detailed_labels.sql` 在内容阶段事件上增加 `detailed_labels_json`，保留写作结构、真题复盘、限时策略、分层训练等细粒度公开标签；它不新增内容表，也不改变只追加语义。

从 `apps/web` 执行：

```powershell
npm.cmd run methodology:priority:import
npm.cmd run methodology:priority:import:local
npm.cmd run methodology:priority:report
npm.cmd run methodology:teacher-videos:daily:prepare
npm.cmd run methodology:teacher-videos:import
npm.cmd run methodology:teacher-videos:import:local
```

优先级导入与视频清单导入都先生成并校验追加式 SQL，带 `:local` 的命令才应用本地 D1。视频清单、逐账号覆盖与统计见 [`teacher-videos/`](teacher-videos/) 和 [`reports/methodology-teacher-video-inventory-2026-07-24.md`](../../reports/methodology-teacher-video-inventory-2026-07-24.md)。导入器拒绝 `--replace`、`--prune` 与 `--delete`，并拒绝错误时间窗、质量分级、非最高优先级、自动批准或错误新旧排序。
