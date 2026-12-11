# Codex 三 Agent 高考数学“数列”v2 运行报告

> 执行日期：2026-07-27（Asia/Shanghai）  
> 范围：`gaokao / math / g3-math-sequences` 单节点 canary  
> 结论：工程证据门禁通过并进入受保护的内部人工审阅队列；学术、权利/留存、年级边界和推荐审核均未完成，学生端与公开 catalog 均未接入。

## 1. 本次任务范围

本次只验证高考数学“数列”节点的方法论证据、三个独立 Codex Agent、只追加 D1 账本与内部审阅产品边界。它不代表高三数学全科完成，不代表两位教师的方法已完成内容级复核，也不代表可以推荐给学生。运行没有调用外部 LLM API。

## 2. 最小公开证据包

| 用户指定教师 | inventory event | 公开来源 | 证据支持的最窄结论 | 年级边界 |
|---|---|---|---|---|
| 赵礼显 | `methodology-teacher-video-inventory-b4b8e3390bb99db10fa2` | `BV1JmYKznErg` 公开简介，观察于 `2026-07-26T16:07:13.4161486Z` | “构造数列求通项”主题下，先练习若干例题，再迁移到同类题 | `g3` |
| 一数 | `methodology-teacher-video-inventory-28ee682a3a781f0f8a71` | `BV1cE411E7mx` 15 个公开分P标题，观察于 `2026-07-26T16:11:03.9270242Z` | 从基础、等差/等比到通项与求和的课程顺序及公开方法标签 | `unknown`，不得补成高三 |

证据文件为 [`../data/methodology/evidence/2026-07-27/g3-math-sequences-public-evidence.json`](../data/methodology/evidence/2026-07-27/g3-math-sequences-public-evidence.json)。两包均为 `link_only`：原始公开文本只在观察时用于计算哈希，项目只保留 URL、最小定位器、摘要、字符数和 SHA-256 收据；未保存完整 API 响应、推广联系方式、视频、音频、字幕、转写、评论或弹幕。

这些公开字段没有证明内部代数算法、适用条件、选择/切换规则、自检点、易错点、学习效果或教师优劣。

## 3. 三 Agent 方法论结果

- Extractor 为赵礼显保留 `construct_sequence_example_to_analogous_transfer` 学习活动序列，置信度 `7200 bps`；为一数保留 `sequence_course_foundations_to_general_term_and_summation` 课程编排，置信度 `8200 bps`。
- Fusion 在读取 Extractor 输出前锁定基线。两位教师都有可引用公开证据，但证据粒度不同，5/5 条实际主张均有引用；因此只允许 `teacher_attributed_complementary_branches_only`，不允许方法级共同不变量融合。
- `invariantCore`、`unifiedSteps`、`selectionMatrix`、`selfChecks`、`commonErrors` 和 `counterexamples` 均保持空数组，未用标题或常识补写。
- Reviewer 在读取上游结果前锁定盲审基线，复核 2/2 教师与 5/5 主张，没有发现越界主张。
- 一轮有界讨论只解决“受保护内部预览是否属于产品门禁”的语义：它仅表示默认关闭、认证、`no-store` 的人工审阅队列，不表示学术批准、学生可见、发布批准或教师/资源推荐。

最终状态为：

```text
agreement_status       = resolved_after_discussion
evidence_gate_status   = ready
product_gate_status    = internal_preview
final_status           = human_review_required
recommendation_status  = pending_review
allowed_use            = protected_internal_review_queue_only
```

## 4. 方法论分析库与产品应用

`0045_methodology_analysis_evidence_and_gate_status.sql` 在保留 legacy v1 行的同时，为 v2 证据增加观察时间、完整 SHA-256、授权依据、隐私类别和只留摘要收据约束，并把证据门禁与产品门禁拆开。`evidence_gate_status=ready` 需要本 pipeline、同发布、同节点的输出引用全部解析到 v2 证据；所有分析表继续拒绝 `UPDATE` 和 `DELETE`。

显式导入器 [`../scripts/methodology-import-codex-analysis-run.mjs`](../scripts/methodology-import-codex-analysis-run.mjs) 只接受该 no-external-LLM v2 Codex 运行，校验证据哈希、三角色唯一性、Reviewer 独立性和禁止发布升级；生成稳定 ID 的 `ON CONFLICT(id) DO NOTHING` 只追加 SQL，并在应用前备份本地 D1。

正式本地 D1 已写入：

| 对象 | 行数 |
|---|---:|
| pipeline | 1 |
| agent runs | 3 |
| state events | 3 |
| evidence links | 2 |
| output events | 4 |
| discussion events | 1 |
| resolution events | 1 |

外键违规为 0；迁移链当前到 `0045`。应用前备份为 `apps/web/work/backups/pre-methodology-analysis-2026-07-26T16-39-54.108Z.sqlite`，大小 122,437,632 字节。

产品侧新增 `/internal/methodology-preview` 与内部候选 API。入口默认关闭；只有显式启用后，受信认证邮箱白名单或至少 48 字符的高熵服务端 token 才可访问。token 只允许在 `Authorization` header 中传递，不进入 URL、浏览器存储或客户端包；响应与页面均 `no-store`、`noindex`。公开 catalog、学生产品、学习计划和 AI tutor 不读取这些候选。

2026-07-28 现场复核进一步将客户端令牌改为“请求开始时复制到局部变量并立即清空受控输入状态”，避免密码字段值继续留在 DOM；旧现场临时令牌已轮换失效。定向内部预览测试 2/2、完整 lint 与修复后页面载入验收均通过，且候选载入后令牌不在 DOM 中。

同日新增 `/internal/methodology-student-preview`，将同一受保护候选转换为服务端白名单学生视图：页面使用高三普通高考真实五步导航，依次展示 Extractor、Fusion、Reviewer、两条教师署名分支、缺失能力与发布门禁；不返回或渲染 pipeline/output/evidence ID、SHA、locator、来源 URL、置信分或原始 JSON。它是“学生界面同构的内部审阅预演”，不是学生端发布。API 改读 `methodology_analysis_current_gate_statuses`，并限定输出角色/类型、候选状态、字符串/数组预算和 Reviewer 合同；未知或错配输出会让该候选失效关闭。

公开学生图谱资源同时改为构建期 `approved`-only 方法投影。当前批准项为 0，`apps/web/public/product/g3-knowledge-graph-data.js` 从 14,333,972 字节降至 1,042,912 字节，`pending_review` 字符串为 0；完整 14,333,939 字节候选审阅数据保存在非公开 `data/knowledge-graph/generated/g3-all-subjects-methodology-review-data.json`。知识图谱节点/路线本身仍是候选，公开页明确标注“待教研审核”，未冒充批准课程。

## 5. 验证结果

- 当前完整方法论/数据库/导入/内部预览测试集合 57/57 通过。
- `npm.cmd run lint` 通过。
- `npm.cmd run build` 通过，并生成内部 API 和内部预览路由。
- 本地 D1 外键检查为 0；同一运行重复导入行数不增长。
- 8790 端到端检查：缺少凭据 `401`、错误凭据 `403`、正确凭据 `200`；返回 1 个内部候选，边界为 `internal_candidates_only_not_approved_or_recommended`；页面响应含 `Cache-Control: no-store, must-revalidate` 与 `X-Robots-Tag: noindex, nofollow, noarchive`。
- 响应未泄露联系方式、原始文本、字幕或评论。

## 6. 未解决门禁

1. 教研人员逐条审核两项公开主张的准确性、适用范围和措辞。
2. 权利/留存审核确认公开元数据的分析与内部展示范围。
3. 确认一数内容的年级边界；证据不足前保持 `unknown`。
4. 推荐审核未通过前，保持 `pending_review`、`human_review_required`，不得接入学生端、公开 catalog、计划或 tutor。
5. 本轮只覆盖“数列”一个节点；高三数学其余节点仍未完成同等级分析。
6. `produced_at + created_at <= resolution.created_at` 只能阻止通常的决议后输出混入；正式扩展前仍应在 `0046` 增加只追加的 `resolution_id → output_id` 冻结清单或输出集合哈希。

## 7. 主要新增或更新文件

- 证据与运行：`data/methodology/evidence/2026-07-27/`、`data/methodology/analysis-canary/`、`data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json`
- 完整性与导入：`scripts/methodology-evidence-integrity.mjs`、`scripts/methodology-import-codex-analysis-run.mjs`
- 数据库：`apps/web/drizzle/0045_methodology_analysis_evidence_and_gate_status.sql`、`apps/web/db/schema.ts`
- 内部产品：`apps/web/lib/internal-methodology-access.ts`、`apps/web/app/api/internal/methodology/analysis-candidates/`、`apps/web/app/internal/methodology-preview/`
- 测试：`apps/web/tests/methodology-evidence-integrity.test.mjs`、`apps/web/tests/methodology-codex-analysis-import.test.mjs`、`apps/web/tests/internal-methodology-preview.test.mjs` 及更新后的基础设施测试
- 配置与说明：`apps/web/.env.example`、`apps/web/package.json`、根 README、Web README、方法论文档与 HANDOFF

本项目目录当前仍不是可用 Git 仓库；本次不能提供可靠 `git diff`，所以用上述运行产物、D1 行数、备份和测试结果作为交接证据。恢复 Git 基线仍是后续大改前的工程风险整改项。
