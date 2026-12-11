# 全国化、个人成长与高一数学候选闭环完成报告（2026-08-28）

## 结论

用户提出的 1–7 项需求已完成本地候选 Demo 的工程闭环，并通过真实页面验收；地方正式评分、正式课程、面向 10 万用户规模的公网生产容量与真实 Provider 仍受外部证据、人工审核、账号和合规门禁约束，系统保持安全回退，不伪造完成。容量压测只使用不同合成主体，不要求也不得采集 10 万名真人作为压测材料。

## 已完成

1. **每轮一个学习包**：试卷循环、专项训练、高一新知识和高一旧知识检查都写入 `learning_rounds`；学习档案按轮次展示并可点击。列表每页最多 100 轮并提供安全游标继续加载，因此第 101 轮以前也能从页面发现；指定旧轮次仍按 `roundId + sessionId` 独立读取。
2. **所有轮次内容可回看**：套题循环可回看该轮冻结的讲解、分层练习、综合检测和完整套题；专项训练可回看主题、阈值与冻结检测；高一可回看本轮冻结的目标、方法、原创例题和检测。所有类型都只在提交后返回作答、候选答案和解析；旧数据缺少冻结快照时明确显示 `unavailable`，不拿当前内容猜历史。
3. **全国地区与安全回退**：支持全国通用和 31 个省级地区。没有已批准的一手卷型、全国/地区 Profile 与来源时，自动使用全国通用候选标准；已接入统一 `loadProductGradingContext` 门禁，未来只有全部审批通过的资料才能影响讲解和训练规划，且永不用于正式判分。
4. **地方/全国评卷数据库与分析 Agent**：来源、Profile、比较 Agent、研究清单和产品门禁已建立；未审核材料不会进入学生产品。
5. **个人成长数据库与 Agent**：保存用户档案、学习轮次、证据与阈值来源；高三分流门槛默认 110 分、专项退出默认 80%，在证据充分后分别在 105–120 分、75%–88% 范围内自适应，比较均为严格大于。
6. **高三专项训练**：支持继续套题、学生输入专项、AI 建议专项和多主题组合；79 个数学节点都有明确可用/缺口状态，缺题或缺方法时进入补充队列并停止自动推进。
7. **高一数学候选路线**：5 主题、14 个必修单元在同页展示；支持点开目标、方法、课程标准页、原创例题和三层练习，学生逐项标记学过/没学过，然后选择继续新知识或先检查旧知识。练习由服务端冻结题目并判定；失败回到补讲，全部形成候选练习证据后只建立高三衔接候选，不冒充正式升段。
8. **路线版本保护**：候选路线摘要变化时，旧 program、旧盘点、旧轮次只读保留；高一路线状态的读取和写入返回 `409 route_snapshot_mismatch`，禁止旧进度串入新路线。学习档案接口独立可读，仍能打开旧轮次；正式换版必须提升 `routeId/schemaVersion`。
9. **容量基线**：当前 `0065` 迁移与 Schema 对应的本机 100,000 个不同合成主体验证通过，runId `1304dc27-0c68-4618-9afe-d6bd88ba8459`，吞吐 `2144.47 subject bundles/s`，数据库 `274.68 MiB`，租户隔离、删除和恢复检查通过。
10. **内部批准与无上限资料增量**：9 个连续候选范围已全部获得受保护内部预览批准，未来合同有效候选自动适用且不设数量上限；评卷辅助研究库累计 202 条唯一链接（基础 49、本轮去重新增 153），31/31 地区均有研究线索。拒绝、隔离、权利禁止、重复与合同失败项不批准，正式评分与产品启用仍为 0。

## 真实页面验收

- 上下文：高一 / 普通高考 / 数学 / 江苏 / 2026。
- 江苏没有已批准地区证据时，页面明确显示“全国通用候选回退”。
- 完成 14 个单元盘点：1 个“学过”、13 个“没学过”。
- 创建并提交第 1 轮“旧知识检查”，服务端判定 `1/1`、正确率 `100%`、严格高于 `80%`。
- 创建第 2 轮“新知识学习”，生成 easy / medium / gaokao_candidate 三层冻结题面。
- 学习档案最初显示 2 个可点击学习包。第 1 轮可回看题目、作答、判定和解析；第 2 轮未提交，因此没有返回候选答案或解析。
- 升级后再次创建第 3 轮：档案可回看本轮冻结的学习目标、方法步骤、原创例题与候选例题答案；其检测仍未提交，所以检测答案与解析继续隐藏。第 2 轮因产生于快照功能之前，明确显示“旧轮次没有冻结教学快照，系统不会使用当前路线猜测历史内容”。页面控制台 `error/warn` 为 0。

## 验证结果

- 构建：通过，`/api/g1-math/path` 与 `/api/learning-records` 均进入构建产物。
- 全量 Node：`269 total / 268 pass / 0 fail / 1 skip`；跳过项仅为当前 Windows 无法创建测试软链接。
- 定时 D1 清理：通过。
- 全栈 D1 教师/学生/学校 E2E：通过。
- TypeScript + ESLint：通过。
- 高一专项审计：`READY_FOR_CANDIDATE_DEMO`，`failedCount=0`。
- 全国化审计：`READY_FOR_G1 / UNLOCKED`，硬门禁失败 `0`；区域个性化仍为 `SAFE_FALLBACK_ONLY`，公网为 `BLOCKED`。

## 仍需外部补充，不能伪造为已完成

1. **正式地区证据**：生产可用的一手官方精确卷型映射 `0/31`；待审一手候选 `3/31`；公开逐题评分细则 `0/31`；已批准产品 Profile `0`。因此当前地方特性只能安全回退。
2. **高一学术审核**：14 个节点的项目编排、目标、方法、原创例题与练习均为 `pending_academic_review`、`productEligible=false`，不能称正式课程或正式掌握。
3. **高一到高三正式套题**：当前只生成 `g3_bridge_candidate`。在没有已审核的高考难度整卷题库、版权/授权和教研批准前，不自动生成伪高考卷，也不自动正式升段。
4. **面向 10 万用户规模的公网生产容量**：本机合成基线不等于生产验收。公网前必须在真实部署环境用不同合成主体完成身份与多租户、Cloudflare D1/R2、OIDC、真实工作负载容量、监控告警、备份恢复、隐私与合规验收；不得以 10 万名真人作为压测材料。该项已写入 `HANDOFF.md` 和 `docs/ROADMAP.md` 的强制 TODO，公网上线仍是最后阶段。
5. **外部环境**：当前缺少 Cloudflare/API/OIDC 的 7 项配置，Wrangler 未认证；外部验证器保持只读且 `acceptedExternalEnvironment=false`。
6. **真实 OCR**：真实 Provider 仍返回 HTTP `429` / 智谱 `1305`，所以 OCR 生产验收仍是 **NO-GO**。

## 本轮文件变更

- 来源真相：`README.md`、`HANDOFF.md`、`apps/web/README.md`、`docs/ROADMAP.md`、`docs/NATIONWIDE_PERSONAL_GROWTH_ARCHITECTURE_AND_ACCEPTANCE.md`、`docs/NATIONWIDE_DATA_GAP_GATE_AND_G1_PAUSE.md`、`docs/PRODUCTION_EXTERNAL_ACCEPTANCE_RUNBOOK.md`、`docs/SPECIALIZATION_TAXONOMY_COVERAGE_AND_CANDIDATE_QUEUE.md`。
- 数据库：`apps/web/drizzle/0051_learning_rounds_and_growth.sql` 至 `0065_grading_auxiliary_expansion.sql`，以及 `apps/web/db/schema.ts`；其中 `0063` 建立辅助研究线索，`0064` 建立连续内部批准策略，`0065` 追加 153 条去重研究链接，下一编号为 `0066`。
- 运行接口：`apps/web/app/api/learning-records/route.ts`、`growth/profile/route.ts`、`exam-context/route.ts`、`grading-context/route.ts`、`specialization/route.ts`、`g1-math/path/route.ts`、`data-rights/erase/route.ts`、`internal/specialization/content-candidates/route.ts`，并同步加固 Tutor、试卷分析、邀请兑换、学习进度和平台目录接口。
- Agent 与规则：`apps/web/lib/growth/*`、`grading-comparison/agent.ts`、`grading-context.ts`、`specialization.ts`、`specialization-topic-agent.ts`、`specialization-taxonomy-coverage.ts`、`g1-math-path-agent.ts`、`exam-context.ts`、`product-learning.ts`、`session.ts` 与 Tutor 来源链。
- 学生端：`apps/web/public/product/index.html`、`product-learning-core.js`、`product-learning.css`。
- 数据与研究：`data/foundation/sources/gaokao-2026-*`、`data/knowledge-graph/generated/g1-math-candidate-route-v1.pending.json`、`reports/official-source-research/*`、`reports/production-readiness/*`、`reports/specialization-readiness/*`。
- 生成、审计与测试：`scripts/build-g1-math-candidate-route.mjs`、`build-grading-process-supplement.mjs`、`build-nationwide-grading-research-inventory.mjs`、`build-grading-auxiliary-research.mjs`、`build-grading-acquisition-plan.mjs`、`build-grading-auxiliary-expansion.mjs`、`build-grading-auxiliary-expansion-migration.mjs`、`internal-preview-owner-approval-audit.mjs`、`internal-preview-policy-sql-verifier.mjs`、`build-specialization-taxonomy-coverage.mjs`、两项 gap audit、两项生产 readiness verifier；`apps/web/tests/` 中对应全国评分、成长、专项、内部批准、资料扩充、隐私、100k、高一、学习档案、Tutor 与 UI 合同，以及 `apps/web/scripts/test-e2e.mjs`。
- 最终报告：`reports/nationwide-personalization-and-g1-completion-2026-08-28.md`、两项 G1 报告、2026-08-28 全国化审计 JSON/Markdown；2026-08-27 审计文件保留为历史对照，没有删除。

## 主要事实来源

- 高一课程范围：教育部《普通高中课程方案和语文等学科课程标准（2017年版2020年修订）》；本项目只采用数学必修内容的 5 主题、14 单元范围，不把它解释为官方高一学期顺序。
- 工程审计：`reports/g1-math-candidate-flow-audit-2026-08-28.md`、`reports/nationwide-personalization-gap-audit-2026-08-28.md`。
- 容量与外部环境：`reports/production-readiness/README.md`、`reports/production-readiness/external-environment-preflight.json`。
