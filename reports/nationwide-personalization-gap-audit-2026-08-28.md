# 全国个性化学习全量缺口审计（2026-08-28）

> **G1 gate=BLOCKED**；高一数学=PAUSED；地区风格=SAFE_FALLBACK_ONLY；公开上线=BLOCKED。仍有 1 个 G1 门槛未通过，第 7 条继续暂停。

## 高一启动门槛

| 门槛 | 状态 | 判定口径 |
|---|---:|---|
| nationwide_paper_mapping_safe_fallback | PASS | 31 地区映射槽位必须完整；未达到一手官方唯一映射时，地区评卷功能必须失败关闭并回退全国通用标准。 |
| official_grading_evidence_resolved_ledger | PASS | 每个全国/地区评卷资料槽位必须明确记录为合法公开可用或经核验不可得；不得要求或猜补内部保密细则。 |
| grading_product_fail_closed | PASS | 只有内容摘要一致且来源、关联和档案均经审核的公开流程背景才可进入产品；否则必须回退且禁止正式判分。 |
| feature_foundations | PASS | 学习轮次、成长 Agent、自适应阈值和专项服务端判分基础必须全部存在。 |
| no_henan_runtime_hard_lock | PASS | 面向用户的运行时代码不得继续把地区固定为河南。 |
| arbitrary_topic_safe_resolution | PASS | 任意主题必须映射到显式知识节点状态；未审核内容进入候选队列并保持 pending，不得套用河南 Demo 或伪造可用内容。 |
| local_100k_architecture_evidence | BLOCKED | 与当前 migration/schema/harness 摘要一致的 10 万本地合成、隔离和删除证据必须通过；真实云环境验收单列为公开上线门槛。 |

## 与高一开发分开的门槛

地区风格只有在一手卷型和 live D1 人工批准同时满足时才启用；未满足地区保持全国通用回退。公开上线还必须完成真实云环境验收。

| 门槛 | 状态 | 判定口径 |
|---|---:|---|
| official_primary_paper_precision | BLOCKED | 要在全部 31 地区启用卷型相关地方风格，必须逐地区具备唯一的一手官方卷型证据。 |
| live_grading_profile_approval | BLOCKED | 地区差异功能只可使用 live D1 中经不可变审核事件和内容摘要绑定的产品档案。 |
| external_100k_identity_privacy_acceptance | BLOCKED | 公开上线前必须在真实 Cloudflare/D1/身份环境完成 10 万容量、跨用户隔离、保留删除和运维验收。 |

## 关键数值

- 2026 数学映射槽位：31/31，31 行，无重复=是；当前生产映射中一手官方精确映射=0/31；另有待人工审核的一手官方精确候选=3/31（不能启用产品）。
- 地区评分安全门：只接受唯一 `verified_official_source` 卷型=PASS；否则全国通用回退。
- 评卷资料 availability ledger=PASS；公开链接只作为流程背景，不是逐题评分细则。
- 评卷候选来源 10 条；live D1 queried=false；产品安全门=PASS；地区档案启用=PENDING。
- 正式全国调研主库存：31/31 地区、96 行；逐题公开评分细则 0/31。
- 独立地方评卷辅助研究库：累计 202 条唯一链接（基础 49，本轮扩充 153），直接/多地区线索 31 个地区，加上原库存湖北去重引用后研究可见 31/31；累计内部批准 202（本轮显式标记 153），正式评分权威=0，产品可用=0。两套账本用途不同，不得相加成一个总数。
- 任意专项主题：79/79 个分类节点有显式状态；缺口队列=PASS；已批准可发布=0。
- 面向 10 万用户规模的容量：本地不同合成主体=BLOCKED；外部预检=blocked；真实环境验收=PENDING。这不是 10 万名真人数据或公网支持证明。

## 2026 官方资料槽位

“已解析”表示每个槽位都明确为合法公开可用或经核验不可得。不可得不等于已取得资料，也不能激活地区评分风格。

| artifact | 已解析/总数 | 公开可用 | 明确不可得 | 省级公开覆盖 |
|---|---:|---:|---:|---:|
| local_scoring_rules | 32/32 | 0 | 32 | 0/31 |
| marking_process | 32/32 | 2 | 30 | 1/31 |
| scoring_reference | 32/32 | 0 | 32 | 0/31 |

## 地方评卷辅助研究（透明统计，不启用产品）

冻结基础库存完整性=PASS；扩充库存完整性=PASS；202 条累计记录全部 pending review=是。直接或多地区线索覆盖 31 个地区，湖北既有引用继续去重保留；商业聚合页自称的 31 地区不计入直接证据。内部所有者批准只允许受保护预览，不会解除教研、权利、正式评分或公网门禁。

| 来源层级 | 记录数 |
|---|---:|
| commercial_question_bank | 42 |
| community | 30 |
| official_primary | 68 |
| school_or_teaching_research | 62 |

这组数据只用于继续研究和人工审核。它不会改变地区个性化的 `SAFE_FALLBACK_ONLY`，也不会改变公网上线的 `BLOCKED`。

## 已建工程基础

| 能力 | 状态 | 当前证据 |
|---|---:|---|
| learningRoundDatabase | PASS | learning_rounds and append-only round events |
| clickableRoundHistoryApi | PASS | round list plus roundId detail contract |
| learnerGrowthDatabaseAndAgent | PASS | growth path, next-step and learning-style candidate agent |
| adaptiveThresholdAgent | PASS | bounded 105-120 score and 75%-88% accuracy thresholds with minimum evidence |
| specializationDatabase | PASS | specialized path, one-or-many topics and assessment persistence |
| serverSideSpecializationJudgement | PASS | server-derived eligibility and strict final-assessment judgement |
| specializationContentGapAgent | PASS | candidate topic classification plus persisted human-review content gap queue |

自适应范围为进入专项 105–120 分、专项最终检测 75%–88%，证据不足 3 轮时回退 110 分/80%。它只控制学习路径，不构成正式掌握或成绩预测。

## 河南强锁扫描

- 未发现运行时河南强锁信号。

## 仍需继续补充但已分流的事项

### GAP-PAPER-PROVENANCE-2026-MATH

影响：regional_personalization_activation

范围：2026 mathematics / 31 province-level regions

现状：31 region mappings are secondary_verified; 0 are official_primary.

下一证据：Continue province/exam-authority primary-source collection and human review. Until then, the strict runtime gate keeps regional style disabled and uses the national fallback.

### GAP-MANIFEST-LOCAL_SCORING_RULES

影响：regional_personalization_for_unapproved_evidence

范围：2026 local_scoring_rules

现状：0/31 province-level regions have publicly usable evidence; 32 of 32 national-plus-region slots are explicitly unavailable. The availability ledger itself is complete.

下一证据：Keep explicit unavailable/confidential status; use only lawfully public, human-approved evidence and never infer internal rubrics.

### GAP-MANIFEST-MARKING_PROCESS

影响：regional_personalization_for_unapproved_evidence

范围：2026 marking_process

现状：1/31 province-level regions have publicly usable evidence; 30 of 32 national-plus-region slots are explicitly unavailable. The availability ledger itself is complete.

下一证据：Continue official public-process collection and human review.

### GAP-MANIFEST-SCORING_REFERENCE

影响：regional_personalization_for_unapproved_evidence

范围：2026 scoring_reference

现状：0/31 province-level regions have publicly usable evidence; 32 of 32 national-plus-region slots are explicitly unavailable. The availability ledger itself is complete.

下一证据：Keep explicit unavailable/confidential status; use only lawfully public, human-approved evidence and never infer internal rubrics.

### GAP-GRADING-REGISTRY-APPROVAL

影响：regional_personalization_activation

范围：national and regional grading profiles

现状：The formal nationwide research inventory has 31/31 region slots and 96 rows for information only; the independent auxiliary research ledger has 202 unique pending-review links. Candidate exact 2026 assignment evidence covers 3/31 regions; public item-level rubric evidence covers 0/31; live D1 queried=false; 0059-0060 formal approval integrity=true. 0064 grants protected internal preview only and 0065 appends research links; neither grants product approval.

下一证据：In the real environment, query live D1, require matching append-only review events and bound content digests, and complete lawful academic/product review. No profile is self-approved by this audit.

### BACKLOG-SPECIALIZATION-CONTENT-REVIEW

影响：publication_of_unapproved_topic_content

范围：G3 mathematics taxonomy and arbitrary topic candidates

现状：79/79 taxonomy nodes have an explicit state; approved product-ready count is 0. Missing content is safely queued and cannot enter the product before review.

下一证据：Continue topic-by-topic content acquisition, layered exercise authoring and human academic approval; this backlog does not block G1 engineering because the fail-closed queue is complete.

### GAP-100K-LOCAL-ARCHITECTURE

影响：g1、public_launch

范围：100k local architecture evidence

现状：The local synthetic 100k evidence is missing, failing, from different runs, or stale relative to the current migrations, harness or schema.

下一证据：`reports/production-readiness/100k-capacity-plan.json: current_code_digest_mismatch`、`reports/production-readiness/multi-user-isolation-acceptance.json: current_code_digest_mismatch`、`reports/production-readiness/retention-deletion-acceptance.json: current_code_digest_mismatch`、`reports/production-readiness/100k-load-test.json: current_code_digest_mismatch`

### GAP-100K-EXTERNAL-PRODUCTION-ACCEPTANCE

影响：public_launch

范围：future public multi-user Cloudflare/D1 service

现状：External preflight status=blocked; remoteChecksAttempted=false; acceptedExternalEnvironment=false.

下一证据：`reports/production-readiness/external-environment-preflight.json: acceptedExternalEnvironment=true only after real authenticated checks`、`reports/production-readiness/100k-capacity-plan.json: productionDeploymentStatus=accepted_external_environment after real deployment review`、`reports/production-readiness/multi-user-isolation-acceptance.json: productionDeploymentStatus=accepted_external_environment after real deployment review`、`reports/production-readiness/retention-deletion-acceptance.json: productionDeploymentStatus=accepted_external_environment after real deployment review`、`reports/production-readiness/100k-load-test.json: productionDeploymentStatus=accepted_external_environment after real deployment review`

## 面向 10 万用户规模的容量证据

- `reports/production-readiness/100k-capacity-plan.json`：本地合成=BLOCKED；当前代码摘要=不匹配；同次运行=是；外部生产验收=PENDING；原因=current_code_digest_mismatch
- `reports/production-readiness/multi-user-isolation-acceptance.json`：本地合成=BLOCKED；当前代码摘要=不匹配；同次运行=是；外部生产验收=PENDING；原因=current_code_digest_mismatch
- `reports/production-readiness/retention-deletion-acceptance.json`：本地合成=BLOCKED；当前代码摘要=不匹配；同次运行=是；外部生产验收=PENDING；原因=current_code_digest_mismatch
- `reports/production-readiness/100k-load-test.json`：本地合成=BLOCKED；当前代码摘要=不匹配；同次运行=是；外部生产验收=PENDING；原因=current_code_digest_mismatch

本地 runId：1304dc27-0c68-4618-9afe-d6bd88ba8459。外部预检：`reports/production-readiness/external-environment-preflight.json`。

## 结论

仍有 1 个 G1 门槛未通过，第 7 条继续暂停。 当前不能声称地区风格已经覆盖全国，也不能公开上线；这两类门槛继续失败关闭，且不会由脚本自我批准。

重跑命令：`node scripts/nationwide-personalization-gap-audit.mjs`。只有 G1 门槛为 BLOCKED 时脚本才返回退出码 2；外部上线未验收不会伪装成已通过。
