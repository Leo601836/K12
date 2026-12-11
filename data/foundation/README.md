# 考试基础资料采集区

本目录保存高考、强基计划和五大学科竞赛的可审计采集清单。公开可访问不等于允许公开镜像；实体文件只用于内部校验，网站公开接口不得暴露 `local_path`、`object_key` 或受限原文。

## 目录

- `manifests/*.official.jsonl`：逐条官方来源及缺失状态。
- `manifests/*.secondary-verified.jsonl`：通过索引和交叉证据核验的二级来源链接；不等于实体已下载。
- `raw/<track>/`：允许采集的实体文件，不直接对外发布。
- `extracted/<track>/`：从 PDF 等实体提取的内部检索文本和结构化辅助文件。
- `quarantine/`：技术下载成功但缺页、完整性未确认或不满足正式入库条件的隔离文件。
- `acquisitions/`：实体采集候选、逐件完整性复核和状态记录。
- `mappings/`：全国卷—省份映射、强基分省实值等可追溯结构化映射。
- `manifest.schema.json`：清单字段与枚举约束。
- `expectations/competition.jsonl`：不依赖采集清单的 377 个竞赛人工期望槽，覆盖 2012—2026，防止整年或整类漏写后“自证完整”。
- `inbox/`：每日官方来源发现的候选暂存区；候选必须先经安全合并和全量审计，不能直接覆盖正式清单。
- `reports/foundation/acquisition-audit.json`：统一审计输出。

## 状态定义

- `downloaded`：实体文件已保存，且文件大小、类型和 SHA-256 已校验。
- `verified_link`：清单声明的来源链接已按该 manifest 的证据规则核验，但未取得可审计实体；在 `*.official.jsonl` 中指官方链接，在 `*.secondary-verified.jsonl` 中指完成双源核验的索引证据。
- `unavailable`：官方明确不公开、尚未发布、需登录/付费，或在官方站点未找到。
- `download_failed`：应可公开下载，但本次网络或服务器响应失败，需要重试。
- `not_applicable`：制度上不存在该年度资料，例如2020年起已取消独立年度高考考纲。

`access_status` 必须说明公开边界；`missing_reason` 在 `unavailable` 或 `download_failed` 时必填。第三方转载、培训机构回忆题、估分答案和泄露评分细则不能进入 `*.official.jsonl`。

## 当前可审计快照

> 交接日期：2026-07-25。动态数字以报告中的 `generatedAt` / `generated_at` 为准；采集变化后必须重新生成统计。

| 项目 | 当前值 | 解释 |
|---|---:|---|
| 采集记录 | 8,667 | 包含下载、链接核验、公开不可得和制度上不适用等全部状态；另有 10,323 条不可变历史版本 |
| 来源文档 | 478 | 本地 D1 中去重后的来源页面/文档元数据；其中 464 个唯一来源 URL 来自本轮导入 |
| 唯一实体文件 | 223 | 594,826,336 字节；相同来源 URL 与 SHA 只计一次 |
| 记录—实体关联 | 228 | 一个实体可支撑多个采集语义记录 |
| 高考卷种地区映射 | 正式 D1 597；干净重建 628 | 当前规范映射为 441 条已核验、155 条历史证据缺口、1 条来源冲突；额外 31 条只在完整 migration 重建结果中出现，正式本地 D1 当前并未另保留，属于待对账的环境重建漂移 |
| 预期资料槽 | 7,472 | 竞赛 377、高考 2,415、强基 4,680；槽位状态不等于实体数量 |
| 强基分省状态 | 8,364 | 143 条官方 PDF 实值、68 条一手官方网页实值、8,153 条“数值未完整公开”状态观察 |

赛道实体分布：

- 学科竞赛：136 个唯一文件；其中 98 张化学竞赛来源页属于 10 个完整材料组，但正文仍为 `ocr_required`；
- 普通高考：57 个唯一文件，包括 24 个年度考纲文件、16 张 2015—2016 考纲局部预览页、1 份课程标准、14 份 2014—2016 官方命题分析和 2 份后续官方分析样张；完整试卷、答案、评分参考不能据此写成已取得；
- 强基计划：30 个官方 PDF；143 条真实分省数值来自其中 4 份官方文件，另有 68 条来自 4 个一手官方公示页，不能把数值条数写成文件数。

强基校测试卷、答案和详细评分细则分别有 267 个有效高校×年度槽，共 801 个槽；当前均无官方公开实体，不能用培训机构回忆材料填补。

五大学科竞赛的独立期望矩阵已扩为 377 个槽；“matched”只表示没有漏建期望和状态记录，不表示 377 份实体都已下载。错误、警告和待 OCR 数量必须以最新统一审计为准。

按 223 个唯一实体统计，提取状态为 89 个 `text_extracted`、20 个 `archive_validated` 和 114 个 `ocr_required`；按 228 条下载记录关联统计则有 94 条 `text_extracted`。来源质量检查另有 117 条来源文档缺少发布日期；它们保留真实空值，不臆造日期。

## 审计

在仓库根目录执行：

```powershell
node scripts/foundation-audit.mjs
```

只有 `downloaded` 且通过文件审计的记录，才计入“实体文件已拿到”。

`downloaded` 也不自动等于“完整试卷”。样稿、节选或单页分析必须使用带有 `sample` / `excerpt` 语义的 `artifact_type`，并填写 `content_scope` 与 `completeness`；它们不得回填完整试卷、完整答案或评分标准的期望槽位。相同 SHA-256 的内容即使关联多个证据记录，也只计为一个唯一实体内容。

## 高考覆盖口径（双层）

高考资料采用两层覆盖口径，两层不能合并解释为一个“总体资料完整率”：

1. **官方 coarse 完整包（expected）**：API 的 `coverage` 来自 `exam_expected_artifacts`，按省份、年度和粗粒度资料类型记录官方完整包的预期状态。界面或统计中的 `expectedStatus` 只表示这一层的状态，不代表该省该年所有分科试卷、答案、评分标准等资料的总体完整率。
2. **分科 secondary evidence**：`gaokao.secondary-verified.jsonl` 用于补充分科来源索引和交叉核验证据。其 `verified_link` 只表示索引链接已核验，不表示原始试卷、答案或评分文件已经下载，也不得计入实体文件数量。

API 将这两层分别放在 `coverage` 和 `acquisitionEvidence` 中；实体下载情况单独以 `entityFiles` / `exam_source_assets` 为准。只有状态为 `downloaded` 且通过实体文件审计时，才能表述为“资料文件已获取”。

## 重试下载与导入本地数据库

从 `apps/web` 执行。通用 collector 只处理 manifest 中已有且允许公开下载的项目；它不能把 `verified_link` 网页自动变成完整试卷，也不会绕过登录、付费、验证码、保密或版权限制。

```powershell
npm.cmd run foundation:collect -- --private-archive
npm.cmd run foundation:extract
npm.cmd run foundation:audit
npm.cmd run foundation:import
npm.cmd run foundation:stats
```

`--private-archive` 允许把公开可下载但仅授权内部使用的资料保存到私有 `raw` 目录；它不会改变对外版权状态。导入脚本会先应用数据库迁移，再以只追加方式把来源页面、实体附件、采集状态和观察版本写入本地 D1。一个来源页面可对应多个 `exam_source_assets`，因此压缩包、附件集合和同一 URL 的不同 SHA 版本都不会被错误折叠或删除。

## 数据库完整性

- 每条 manifest 记录逐条写入 `exam_acquisition_records`；`unavailable`、`not_applicable` 等负面证据不会因来源文档去重而丢失。
- 可验证来源页写入 `exam_source_documents`，下载实体写入 `exam_source_assets`；三者分别表达“采集观察”“来源页面”“实际文件”。
- `mappings/gaokao-paper-assignments.jsonl` 按年份、31 个省级地区和科目范围写入 `exam_paper_assignments`；全国共享卷种仍只保存一份来源，通过映射关联省份。
- 跨年份复用的规则、考纲和来源页通过 `exam_document_cycles` 保存多对多适用年份；API 的年份筛选不再把无年份文档错误扩散到所有年份。
- 三个赛道的首个存档基线统一为 2012—2026。强基制度实际始于 2020 年：2012—2019 按 39 校逐项记为 `not_applicable`，2020—2021 为首批 36 校，2022—2026 为 39 校，并只为实际参与年度关联 31 个省级分区的标准状态。`registry_verified_values_unavailable` 只表示官方入口已核验而逐省数值未公开，绝不等于零分、无招生或已取得录取线。
- `exam_acquisition_record_versions` 保留逐次观察；默认导入不删除旧采集记录、来源文档、实体资产、关联、卷种映射或历史版本。
- 公开 API 只返回汇总、卷种映射和公开来源元数据，不返回本地路径、对象键、SHA-256 或受限原文。
- 强基 PDF 逐行复核值和一手官方公示页值统一通过 `qiangjiProvinceValues` 返回学校、省份、年份、专业/范围、分数类型与官方来源；`qiangjiProvinceStandards` 仍只负责状态汇总。两者都不会返回本地文件路径或 SHA-256。

生成并查看全量数据库统计：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd run foundation:stats
```

统计同时写入仓库根目录 `reports/foundation/database-statistics.json`；统一审计写入 `reports/foundation/acquisition-audit.json`。从本文件点击可查看[数据库统计](../../reports/foundation/database-statistics.json)和[统一审计](../../reports/foundation/acquisition-audit.json)。

## 当前交接阻塞与恢复顺序

1. `gaokao.secondary-verified.jsonl` 有 326 条分科试卷/答案候选链接，但尚无完整实体导入；当前网络审批额度要求 2026-07-25 12:59 后重试，禁止切换通道绕过。
2. 2024 全国甲卷语文探针缺最后一页，保存在 `quarantine/gaokao/2024/`，不进入 `raw`、manifest `downloaded` 或实体统计。
3. 先为 98 张竞赛来源页配置可审计 OCR，写回提取状态并复核页序；不得仅凭文件存在声称正文已填充。
4. 继续采集后依次执行 `foundation:audit`、`foundation:extract`、`foundation:import`、`foundation:stats`，再运行基础库契约和导入测试。
5. 公开不可得、付费、受版权限制或考试机构内部使用的材料保留真实缺失状态；不使用回忆题、估分答案、缺页包或样张补齐权威槽位。

## 每日增量更新

每日更新的完整协议见 [`docs/FOUNDATION_DAILY_UPDATE.md`](../../docs/FOUNDATION_DAILY_UPDATE.md)。默认建议在北京时间 03:30 执行：先建立锁和清单基线，再从一手官方入口发现候选，安全合并后执行提取、全量审计、只追加导入和统计。任何失败都会恢复正式清单基线；旧清单、旧实体和旧数据库版本均不删除。

截至 2026-07-25，这只是已实现的运行协议，尚未建立独立的基础库 Codex 每日自动任务；当前自动任务只有 03:00 的教师视频增量。启用 03:30 基础库任务属于下一次需用户确认的外部调度变更。
