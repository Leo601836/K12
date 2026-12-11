# 全国个性化学习全量缺口审计（2026-08-27）

> **gate=BLOCKED**。第 7 条“完善高一数学”当前为 **PAUSED**。本次有 5 个硬门槛未通过，因此必须先停在第 6 条，不得把高一标记为已解锁。

## 硬门槛

| 门槛 | 状态 | 判定口径 |
|---|---:|---|
| paper_mapping_official_provenance | BLOCKED | 31 地区数学卷型必须齐全且逐地区达到 official_primary。 |
| official_grading_manifest | BLOCKED | 31 地区公开可用的评卷流程/评分资料槽位必须达到门槛；不可得资料不得猜补。 |
| grading_registry_approval | BLOCKED | 地区覆盖、人工批准且 product_eligible 的评分档案必须达标，并关闭公开数据缺口。 |
| feature_foundations | PASS | 学习轮次、成长 Agent、自适应阈值和专项服务端判分基础必须全部存在。 |
| no_henan_runtime_hard_lock | PASS | 面向用户的运行时代码不得继续把地区固定为河南。 |
| arbitrary_topic_data | BLOCKED | 任意用户输入主题必须有已审核内容，或明确保持阻断，不能悄悄套用河南 Demo。 |
| production_100k_readiness | BLOCKED | 必须具备 10 万用户容量、跨用户隔离、保留/删除和压测的独立验收证据。 |

## 关键数值

- 2026 数学卷型映射：31/31 个省级地区，31 行，无重复地区：是。
- provenance：`{"secondary_verified":31}`；其中 official_primary=0，secondary_verified=31。所以“地区都有一条映射”已经满足，但“最新一手官方逐地区核验”没有满足。
- 新评分来源登记：官方公开链接元数据 10 条，其中 2026 年 9 条；覆盖 5/31 个省级地区，另有全国层来源 3 条。
- 评分候选档案 seed：6 个；approved=0，product_eligible=0。本审计没有连接 live D1，不能把 migration seed 当成线上审批状态。
- 任意专项主题：当前详细方法卡 10 张；服务端会把没有匹配内容的主题保留为 pending_content/pending_classification，这是正确的失败关闭，但也证明任意主题内容尚未补齐。
- 10 万用户：容量、隔离、保留/删除、压测四类独立验收证据均未形成完整通过集。

## 2026 官方 manifest：可用与缺失

“可用”仅表示公开链接可作为流程/边界上下文，不表示获得正式逐题评分参考或地方内部评分细则。

| artifact | 槽位 | 公开可用 | unavailable | 省级地区公开可用覆盖 |
|---|---:|---:|---:|---:|
| local_scoring_rules | 32/32 | 0 | 32 | 0/31 |
| marking_process | 32/32 | 2 | 30 | 1/31 |
| scoring_reference | 32/32 | 0 | 32 | 0/31 |

## 已建工程基础

| 能力 | 状态 | 当前证据 |
|---|---:|---|
| learningRoundDatabase | PASS | learning_rounds and append-only round events |
| clickableRoundHistoryApi | PASS | round list plus roundId detail contract |
| learnerGrowthDatabaseAndAgent | PASS | growth path, next-step and learning-style candidate agent |
| adaptiveThresholdAgent | PASS | bounded 105-120 score and 75%-88% accuracy thresholds with minimum evidence |
| specializationDatabase | PASS | specialized path, one-or-many topics and assessment persistence |
| serverSideSpecializationJudgement | PASS | server-derived eligibility and strict final-assessment judgement |

这些 PASS 只说明数据库、API 或服务端判分基础存在，不等于全国数据、教研审批、浏览器验收或 10 万用户上线验收已经完成。自适应范围当前为进入专项 105–120 分、专项最终检测 75%–88%，证据不足 3 轮时回退 110 分/80%；它只控制 Demo 路径，不代表正式掌握。

## 河南强锁残留

扫描范围仅含面向运行时的 `apps/web/app`、`apps/web/lib`、`apps/web/public/product`、`apps/web/public/platform`，排除历史 migration、测试、文档和固定 Demo 数据。

- 未发现运行时河南强锁信号。

## 未解决缺口

### GAP-PAPER-PROVENANCE-2026-MATH

范围：2026 mathematics / 31 province-level regions

现状：31 region mappings are secondary_verified; 0 are official_primary.

解除门槛所需证据：Province/exam-authority primary sources and dated per-region approval records.

### GAP-MANIFEST-LOCAL_SCORING_RULES

范围：2026 local_scoring_rules

现状：0/31 province-level regions have publicly usable evidence; 32 of 32 national-plus-region slots are unavailable.

解除门槛所需证据：Keep unavailable/confidential status; use only lawfully public, human-approved evidence and never infer internal rubrics.

### GAP-MANIFEST-MARKING_PROCESS

范围：2026 marking_process

现状：1/31 province-level regions have publicly usable evidence; 30 of 32 national-plus-region slots are unavailable.

解除门槛所需证据：Continue official public-process collection and human review.

### GAP-MANIFEST-SCORING_REFERENCE

范围：2026 scoring_reference

现状：0/31 province-level regions have publicly usable evidence; 32 of 32 national-plus-region slots are unavailable.

解除门槛所需证据：Keep unavailable/confidential status; use only lawfully public, human-approved evidence and never infer internal rubrics.

### GAP-GRADING-REGISTRY-APPROVAL

范围：national and regional grading profiles

现状：5/31 regions have initial 2026 public metadata; approved profile seeds=0; open checked-in gaps=9.

解除门槛所需证据：Complete lawful regional coverage, academic review and product-eligibility approval without reconstructing confidential rules.

### GAP-ARBITRARY-SPECIALIZATION-CONTENT

范围：student-entered or AI-selected G3 mathematics topics

现状：The service correctly preserves unmatched user topics as pending_content/pending_classification, but the checked-in registry has only a finite demo card set and cannot prove approved content for every arbitrary topic.

解除门槛所需证据：Approved topic taxonomy, content cards, layered exercises and final assessments with a visible pending-content fallback for every uncovered topic.

### GAP-100K-PRODUCTION-READINESS

范围：future public multi-user service

现状：No complete accepted evidence set for 100k capacity, user isolation, retention/deletion and load testing.

解除门槛所需证据：`reports/production-readiness/100k-capacity-plan.json`、`reports/production-readiness/multi-user-isolation-acceptance.json`、`reports/production-readiness/retention-deletion-acceptance.json`、`reports/production-readiness/100k-load-test.json`

## 10 万用户验收证据约定

以下文件不是占位 TODO，而是未来必须由独立验证产生、且 status 为 passed/accepted 的结构化证据：

- `reports/production-readiness/100k-capacity-plan.json`：缺失或未通过
- `reports/production-readiness/multi-user-isolation-acceptance.json`：缺失或未通过
- `reports/production-readiness/retention-deletion-acceptance.json`：缺失或未通过
- `reports/production-readiness/100k-load-test.json`：缺失或未通过

## 结论

当前结论保持 **gate=BLOCKED**。先完成一手卷型证据、合法公开评分资料覆盖与人工审批、任意专项主题内容门禁、河南运行时强锁清理，以及 10 万用户四类独立验收；完成后重新运行：

`node scripts/nationwide-personalization-gap-audit.mjs`

脚本在 BLOCKED 时返回退出码 2，以实际打断第 7 条流程；如只需刷新阻断快照，可显式加 `--allow-blocked`。
