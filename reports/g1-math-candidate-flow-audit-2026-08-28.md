# 高一数学候选学习闭环审计（2026-08-28）

> gate=`READY_FOR_CANDIDATE_DEMO`。这只判断本地候选 Demo 的工程闭环，不是正式课程、正式掌握、地方正式评分或公网验收。

| 检查 | 状态 | 说明 |
|---|---:|---|
| official_scope_candidate_package | PASS | 5 主题、14 单元齐全，并保持待学术审核、非正式课程、非掌握结论。 |
| candidate_content_complete | PASS | 每个节点都有候选目标、方法、原创例题与三层练习；全部不可直接发布。 |
| database_and_tenant_boundary | PASS | 0062 与 Drizzle schema 覆盖盘点、节点进度、循环、题目快照、提交、Agent 和缺口队列。 |
| path_agent_and_adaptive_threshold | PASS | 候选路径 Agent 使用 75%–88% 自适应范围、服务端快照判题和候选高三桥接。 |
| api_complete_and_session_scoped | PASS | GET/四动作 POST、会话所有权、逐轮学习包及客户端判分字段拒绝均已接入。 |
| learning_round_packages_are_replayable | PASS | 高一轮次进入真实学习档案；旧轮可点开，提交前隐藏答案，提交后回看题目、作答、判定、解析与补讲。 |
| unsubmitted_answers_not_exposed | PASS | 未提交题目 DTO 经服务端清洗；答案和解析只在提交结果中返回。 |
| student_ui_complete_and_fail_closed | PASS | 同页知识图、详情、盘点、双路径、测验反馈和窄屏布局已接入；失败时只显示安全空态。 |
| contract_tests_present | PASS | 内容、API/数据库、学生端与学习档案均有独立合同测试文件。 |

## 边界

- 课程与题目：`pending_academic_review`，`productEligible=false`。
- 学生状态：只保存自报和候选练习证据，`formalMastery=false`。
- 地区：缺少正式证据时使用全国通用候选回退，不启用地方正式评分。
- 公网上线：本审计不批准公网；仍需真实身份、云端 D1/R2、隐私、运维和人工验收。

重跑命令：`node scripts/g1-math-candidate-flow-audit.mjs`。
