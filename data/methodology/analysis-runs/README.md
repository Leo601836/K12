# 方法论三 Agent 分析运行库

本目录保存可追溯的三 Agent 分析运行产物。文件进入本目录只表示完成了一次候选分析或失败审计；是否写入 D1、能否进入受保护内部预览、是否通过教研/权利/隐私审核和是否允许推荐，必须读取各自独立门禁，不能互相推导。

## 运行约束

- 每次运行固定记录输入、知识节点、教师、inventory event、evidence ID、三个 Agent 的独立/顺序关系、讨论修订、最终门禁和产品处置。
- Extractor 只能从 `supports_method_steps=true` 的允许证据提取方法；标题、热度、粉丝数、发布日期和知识图谱匹配不能补写步骤。
- Fusion 至少需要两位具有证据关联方法主张的独立教师；不足时 `fusedMethod` 的实质数组必须为空。
- Reviewer 必须先锁定原始证据盲审基线，再查看 Extractor/Fusion 输出；分歧只允许有界讨论。
- 所有结果最多为 `candidate_academic_review_required`；未满足门禁时为 `human_review_required`，不得自动生成 `approved`、`recommended` 或 `publication_ready`。
- Codex 子 Agent 手工编排运行与外部 Provider 驱动的正式 pipeline 必须分开标记，不能互相冒充。

## 当前运行

| 运行 | 范围 | 三 Agent | 融合 | 产品 | D1 |
|---|---|---|---|---|---|
| [`codex-g3-math-sequences-20260727.json`](codex-g3-math-sequences-20260727.json) | 高考数学 / 数列，单节点 canary | 已完成，含盲审基线和 1 轮有界讨论 | 仅教师署名互补分支；无统一内部算法 | 默认关闭的认证内部审阅队列；非学生端 | 已写入：1 pipeline / 3 runs / 3 states / 2 evidence / 4 outputs / 1 discussion / 1 resolution |
| [`codex-g3-math-sequences-20260726.json`](codex-g3-math-sequences-20260726.json) | 高三数学 / 数列 / 构造数列求通项 | 历史 v1 手工编排，含 1 轮讨论 | `human_review_required` | 未接入 | 未写入 |

当前 v2 运行使用两个 `link_only` 最小证据包；只持久化 URL、定位器、摘要、长度和 SHA-256 收据，不保留原始简介/API 响应、联系方式、视频、音频、字幕或评论。`evidence_gate_status=ready` 仅表示证据收据和引用完整性通过，不代表内容已获分析授权；最终仍为 `human_review_required`、`pending_review`。

当前详细说明见 [`reports/codex-three-agent-g3-math-sequences-2026-07-27.md`](../../../reports/codex-three-agent-g3-math-sequences-2026-07-27.md)，历史 v1 说明见 [`reports/codex-three-agent-g3-math-sequences-2026-07-26.md`](../../../reports/codex-three-agent-g3-math-sequences-2026-07-26.md)。
