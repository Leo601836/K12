# 方法论风险整改与三 Agent canary 报告

> 时间：2026-07-26（Asia/Shanghai）  
> 状态：本地安全整改部分完成；真实三 Agent 结果与产品接入被模型端点网络阻塞，未伪造结果。

## 本次范围与动作

1. 复核 597/628 重建漂移、教师视频学段污染、Fusion 节点隔离、method-ready 权利门禁、执行规模与产品接入边界。
2. 新增 `0044_reconcile_legacy_exam_assignment_seeds.sql`，仅删除 `0021` 引入、已被 registry 逐行投影取代的 31 条 2023 粗粒度三科 bundle 种子。
3. 修复采集分类器：初中/中考/小学等学段词优先；混合学段进入 `pending_classification`；仅学科名或“讲解”不再构成高中证据。研究清单规范化不再无条件写 `high_school_teaching`。
4. 修复 Fusion：空 `knowledge_node_ids` 不得匹配任意节点；正式 Extractor 输出只能从 `videos[].methodology_candidates` 读取方法。
5. 收紧工作计划的 method-ready 统计：授权字幕/人工标注必须同时满足授权、rights basis、`authorized_analysis`，并且 evidence inventory ID 必须存在于当前库存。
6. 使用 agent-reach/B站公开详情获取两个数列视频的公开简介，建立可追溯 canary 输入与计划。
7. 使用本地模型配置启动三 Agent；两个 Extractor 均因模型端点连接超时失败关闭，Fusion 与 Reviewer 未启动，D1 未写入。

## 验证结果

- `0044` 本地迁移成功；正式重建统计与 registry 均为 597，原 31 行漂移消除。
- `foundation:stats` 通过，`paper_assignments=597`。
- 三 Agent 安全专项测试 16/16 通过。
- Python 分类脚本 `py_compile` 通过。
- TypeScript/ESLint 通过，生产 build 通过。
- 完整测试最终为 124 项：123 通过、0 失败、1 个 Windows 软链接权限跳过；build、Cron 与全栈 D1 E2E 同时通过。

## Canary 结果边界

- 输入：`g3-math-sequences`，赵礼显与一数各 1 个公开视频。
- readiness：2 位教师、2 个 inventory、1 个 method-ready、1 个 metadata-only。
- 执行结果：`extractor_failed_closed`；模型端点连接超时，未产生三 Agent 分析输出。
- 不得把计划文件、失败记录或公开标题写成方法论结果；不得接入 catalog、学习计划或 AI tutor。

## 尚未完成

1. 对既有至少 57 条学段误标追加 correction/exclusion 事件并重建 matcher。
2. 实现三 Agent 微批、稳定游标、幂等 D1 持久化和断点续跑。
3. 网络恢复后重新执行 canary并写入 `methodology_analysis_*`。
4. 新建候选预览 API 与产品独立候选区。
5. 拆分 13.67 MiB 首屏图谱资产并懒加载。

## 文件更新

详见本次任务最终报告；本报告与 `README.md`、`HANDOFF.md` 同步维护。
