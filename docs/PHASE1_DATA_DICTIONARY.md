# 历史阶段一数据字典（待按新阶段扩展）

> 状态：现有 D1 底座参考；尚未包含阶段 0.5 必需的试卷文件、解析、分析报告和个人计划数据  
> 版本：0.3  
> 最后更新：2026-07-17  
> 适用范围：现有匿名/合成 D1 表；新阶段编号和新增数据以新版路线图及后续 migration 为准

> 当前口径：阶段 0.5 使用本地 D1 + R2 完成真实学生 MVP；随后先完成全部拟开放内容、教师/教研、地区/评分资料与权利及真实 Provider 验收。云端、公网和外部生产验收统一放在最后阶段。本文正文中的“阶段 1”均是 2026-07-17 历史数据边界，只供复用，不是当前执行顺序，也不能作为新阶段的完整验收数据字典。

## 1. 目的与强制边界

本字典定义阶段 1 D1 数据库中允许出现的数据、字段语义、所有权和保留边界。实际 Drizzle schema、迁移、种子、API 契约和本文必须同步变更；出现不一致时不得以文档或前端显示掩盖真实数据库行为。

当前 `apps/web/db/schema.ts` 已定义本字典列出的 17 张表。`drizzle/0000_faithful_juggernaut.sql`、`0001_track_content_units.sql` 和 `0001_profile_subject.sql` 分别覆盖基础 schema/种子、赛道内容扩展与 profile 学科上下文；本地 D1 数据路径已经接入会话、目录、任务、作答、AI 运行和聚合 API。目标远端 D1 尚无 migration 实际应用记录，因此不得把“schema 已实现”写成“远端数据库已验收”。两个增量文件虽然同为 `0001_` 前缀，但文件名唯一；已经应用到任何环境后不得改名，后续生成 migration 从 `0002_` 开始。

阶段 1 只允许：

- 匿名应用会话；
- 学生、教师、学校三种**体验身份**；
- 虚构姓名、合成班级、合成组织、合成学习任务；
- 经项目方准备的数学内容和专门构造的数学作答；
- 模型运行、限流和审计所需的最小技术元数据。

阶段 1 禁止存储真实姓名、手机号、邮箱、学校、班级、学号、证件、精确地址、监护关系、支付信息、真实未成年人画像或从真实学校获得的原始学习记录。`experience_role`、`space_members.role` 只控制 Demo 体验，不构成生产身份、组织关系或授权证明。

当前 Cloudflare D1 与配置的外部 LLM provider 调用链尚未获准用于中国大陆正式未成年人生产环境。旧阶段 1 的“公网可访问”只是历史技术演示设想，当前不执行；最终公网阶段仍须重新完成生产验收，不能改变这一限制。

## 2. 数据分级与保留

| 级别 | 阶段一示例 | 处理要求 |
|---|---|---|
| P0 公开/合成 | 发布的合成知识节点、合成题面 | 可用于 Demo；仍需版本和审核状态 |
| P1 匿名体验 | 会话偏好、合成作答、任务进度 | 仅按匿名会话访问；会话过期后级联清理 |
| P2 运行受限 | AI 请求/响应、token、错误、限流桶、审计元数据 | 仅服务端；不得进入公开静态资源或通用日志 |
| 禁止 | 真实个人身份、真实学校名册、真实未成年人记录 | 阶段 1 不得采集、导入或推断 |

默认保留基线：匿名会话最多 24 小时；会话过期后删除 `app_sessions` 并级联删除所属 profile、space、进度、作答和 AI 运行正文。代码已配置 Worker 每小时第 17 分钟执行清理，创建新会话时也会做惰性补偿清理；去除正文且无法回溯个人的最低限度审计元数据最多保留 30 天，限流桶最多保留 2 天。合成内容种子可长期保留，但必须标识版本和审核状态。当前公网 trigger 尚无实际运行证据；部署后必须验证定时触发器生效并留下一次清理记录。

## 3. 标识与通用约定

- 业务 ID 使用不可预测的随机 ID；不得把手机号、邮箱、姓名或顺序号编码进 ID。
- 时间字段统一使用 Unix 秒并按 UTC 存储，界面按用户时区显示。
- 所有 `*_json` 字段必须有版本化 schema、服务端大小上限和解析失败处理；不得保存密钥、令牌或未声明字段。
- `token_hash` 保存 32 字节随机会话令牌的 SHA-256，原始令牌只存在于 HttpOnly Cookie；`code_hash` 保存规范化一次性邀请码的 SHA-256，明文只在创建响应中显示一次；原始令牌和邀请码均不入库。
- `rate_limit_buckets.subject_hash` 只保存限流主体的派生值：AI 的 IP 主体必须使用 `SHA-256(LLM_RATE_LIMIT_SALT + ":" + IP)`，会话主体使用既有会话哈希；原始 IP 不入库。`LLM_RATE_LIMIT_SALT` 必须是独立服务端秘密，缺失时公网 AI 接口失败关闭。
- D1 是任务、进度、作答、AI 运行和报告证据的权威来源；`localStorage` 不得作为权威学习状态。
- 报告为服务端按规则生成的读模型，不把前端硬编码百分比写回数据库。

## 4. 表级数据字典

### 4.1 会话与体验身份

#### `app_sessions`

| 字段 | 约束 | 含义与控制 |
|---|---|---|
| `id` | PK, text | 匿名会话内部 ID |
| `token_hash` | unique, required | HttpOnly 会话令牌哈希；原始令牌不得入库 |
| `status` | required | `active`、`revoked` 或 `expired` |
| `consent_version` | required | 公网 Demo 数据说明/同意文本版本，不代表监护人同意 |
| `last_seen_at` | required | 最近有效请求时间 |
| `expires_at` | required, indexed | 自动失效和清理时间 |
| `created_at` | required | 创建时间 |

#### `profiles`

| 字段组 | 含义与控制 |
|---|---|
| `id`, `session_id` | 每个会话唯一 profile；会话删除时级联删除 |
| `experience_role` | `student`、`teacher`、`school`；仅为体验身份 |
| `onboarding_completed` | 首次身份引导是否完成 |
| `grade`, `track`, `subject`, `region` | Demo 学习上下文；值必须使用服务端白名单。阶段 1 学科白名单为 `math`、`physics`、`chemistry`，当前只有 `math` 有已发布内容 |
| `compact_mode` | 非敏感界面偏好 |
| `display_name` | 只能使用“体验用户”或合成姓名，不接受真实姓名输入 |
| `created_at`, `updated_at` | 创建和修改时间 |

### 4.2 合成组织空间

#### `spaces`

`id`、`owner_session_id`、`kind`、`name`、`status`、`created_at`、`updated_at`。`kind` 可表示个人、合成班级或合成学校空间；名称必须来自合成种子或明确标识为体验名称。阶段 1 不创建真实学校租户。

#### `space_members`

复合主键为 `space_id + session_id`；`role` 和 `status` 表示合成空间中的体验关系，`joined_at` 记录加入时间。它不能证明真实任教、入班或学校授权。

#### `invites`

| 字段组 | 含义与控制 |
|---|---|
| `id`, `space_id`, `created_by_session_id` | 邀请及所属合成空间 |
| `code_hash` | 邀请码哈希；原码只在创建时显示一次 |
| `role`, `max_uses`, `use_count` | 体验角色和使用上限 |
| `expires_at`, `revoked_at`, `created_at` | 过期、撤销和创建时间 |

阶段 1 邀请只能连接匿名体验会话，不得用于导入真实班级名册。

### 4.3 内容、节点与题目

#### `knowledge_nodes`

`id`、`grade`、`track`、`subject`、`title`、`summary`、`target_standard`、`prerequisites_json`、`status`、`version`、`created_at`、`updated_at`。学生掌握状态不写入本表；同一节点在不同年级/赛道下的目标标准必须可区分。

#### `content_units`

`id`、`node_id`、`title`、`unit_type`、`content_json`、`rubric_json`、`review_status`、`version`、`created_at`、`updated_at`。只有允许发布状态的版本才能进入学生页面或 LLM 上下文；AI 不得绕过 `review_status` 发布新内容。

阶段一目录 API 当前只投影已发布节点、单元和题目样板；它不是完整内容管理后台，也不表示今日任务、图谱说明和全部六阶段文案已经从前端静态内容迁入 D1。

#### `questions`

| 字段 | 含义与控制 |
|---|---|
| `id`, `node_id`, `content_unit_id` | 题目与节点/学习单元关系 |
| `kind`, `prompt`, `options_json` | 题型、题面和选项 |
| `answer_rule_json` | **仅服务端可读**的判定规则；禁止在未提交前发送给浏览器或 LLM 代替规则判定 |
| `explanation`, `hints_json` | 经审核解析和分级提示 |
| `evidence_type` | 本题可产生的证据类型 |
| `review_status`, `version` | 审核和版本；未审核题不得进入公网体验 |
| `created_at`, `updated_at` | 创建和修改时间 |

### 4.4 学习、任务与证据

#### `task_progress`

复合主键 `session_id + task_key`；`task_key` 使用 `grade:track:subject:task`；`completed`、`completion_mode`、`updated_at`。前端“完成”按钮必须写入本表并可读回；用户自标完成不能自动等同掌握。

#### `stage_progress`

复合主键 `session_id + path_key + stage_id`；`path_key` 使用 `grade:track:subject`；保存 `completed`、阶段性 `response_text` 和 `updated_at`。`response_text` 阶段 1 只允许专门构造的数学回答，并随会话过期删除。物理和化学未发布审核内容前不得创建学习阶段证据。

#### `tasks`

`id`、`space_id`、`creator_session_id`、`node_id`、`title`、`instructions`、`evidence_target`、`audience`、`status`、`due_at`、`created_at`、`updated_at`。教师体验身份创建任务时写入本表；成功提示只能在事务成功后出现。

#### `task_assignments`

复合主键 `task_id + session_id`；保存 `status`、`completed_at`、`updated_at`。阶段 1 只分配给匿名/合成会话；教师列表不得出现真实学生。

教师发布任务时为班级内现有学生体验成员创建 assignment；学生后续兑换邀请码入班时，系统为其补齐该班级仍为 `published` 的任务。重复分配必须幂等，失败不得在前端显示成功。

#### `attempts`

| 字段 | 含义与控制 |
|---|---|
| `id`, `session_id`, `task_id`, `question_id` | 作答及关联记录 |
| `question_key`, `path_key` | 稳定题目标识和 `grade:track:subject` 年级/赛道/学科路径；服务端拒绝跨赛道或跨学科提交 |
| `answer`, `reasoning` | 合成答案和可选理由；禁止个人信息，随会话清理 |
| `is_correct` | 由服务端答案规则计算；LLM 不得直接写入 |
| `hint_level`, `duration_seconds` | 提示层级和有效用时 |
| `result_json` | 版本化规则结果、评分点或错误码；不保存密钥 |
| `created_at` | 提交时间 |

学生班级任务提交必须带真实 `task_id`，并同步更新当前会话对应的 `task_assignments.status/completed_at`；教师和学校聚合只能读取数据库中已存在的成员、assignment 和 attempt。

#### `progress_claims`

复合主键 `session_id + node_id`；`status`、`evidence_count`、`missing_evidence_json`、`rule_version`、`updated_at`。结论必须由版本化规则从真实 D1 证据派生；AI 只能提供候选解释，不能直接改变本表状态。

### 4.5 AI、限流与审计

#### `ai_runs`

| 字段 | 含义与控制 |
|---|---|
| `id`, `session_id` | AI 运行和匿名会话 |
| `purpose`, `context_id` | 允许的业务用途与关联检查点/作答 |
| `prompt_version`, `content_version` | 提示词和审核内容版本 |
| `provider`, `model` | 实际模型提供方和模型标识，不得写“mock”后返回成功 |
| `status` | `pending`、`succeeded`、`refused`、`failed`、`timed_out` 等真实状态 |
| `request_text` | 最小必要的合成数学输入；禁止系统提示、密钥和个人信息 |
| `response_json` | 通过服务端 schema 校验后的结构化输出；界面必须显示 AI 标识 |
| `error_code` | 稳定失败码；失败不得产生学习完成或掌握证据 |
| `input_tokens`, `output_tokens`, `latency_ms` | 成本与性能指标 |
| `created_at` | 调用时间 |

#### `rate_limit_buckets`

复合主键 `subject_hash + action + bucket`；`request_count` 和 `updated_at` 用于会话/IP 哈希级别限流。不得存储原始 IP。限流计数失败时 AI 高成本接口应失败关闭。

#### `audit_events`

`id`、可空 `session_id`、`action`、`resource_type`、`resource_id`、`outcome`、`metadata_json`、`created_at`。仅记录谁以哪个匿名会话、对哪个资源、执行何种操作及结果；不复制完整答案、AI 提示词、模型密钥或令牌。

## 5. 读写与所有权矩阵

| 数据 | 写入者 | 允许读取者 | 不变量 |
|---|---|---|---|
| 会话/profile | 会话服务 | 当前匿名会话 | Cookie 原令牌永不入库 |
| 内容/题目 | 迁移与审核种子 | 发布读模型；答案规则仅服务端 | 未审核版本不得发布 |
| 学习进度/作答 | 当前匿名会话的服务端 API | 当前会话；合成教师空间的受限聚合 | 不信任客户端正误或完成分数 |
| 教师任务 | 合成教师体验会话 | 所属合成空间成员 | 数据库失败不显示成功 |
| 掌握声明 | 规则服务 | 当前会话和允许的合成聚合 | LLM 无直接写权限 |
| AI 运行 | AI 网关 | 当前会话的最小反馈、运维聚合 | 结构校验失败记失败，不返回伪成功 |
| 审计 | 服务端 | 受限运维 | 追加优先，不含敏感正文 |

## 6. 报告与派生字段

学生报告、教师提交统计和学校聚合卡片由服务端查询真实表生成，不另存一套前端常量。至少显示数据截至时间和证据数；样本不足时显示“证据不足”，不得用随机或硬编码百分比补齐。

阶段 1 的学校体验只能聚合合成空间。即使数据来自真实 D1 查询，也必须标注“合成组织体验数据”，不能包装为真实学校效果。

## 7. 数据删除与恢复验收

1. 撤销或过期会话后，不再允许读写；
2. 清理任务删除 `app_sessions` 后，级联记录按 schema 删除；
3. 保留的匿名审计不包含正文或可恢复身份的字段；
4. 删除前后记录数、失败重试和错误均留最小审计；
5. 本地、预览和公网 D1 环境分离，迁移先在非生产环境验证；
6. 阶段 1 备份仅包含匿名/合成数据，不得作为以后真实生产库种子。

当前代码已具备 24 小时过期字段、级联关系、定时清理处理器和新会话惰性清理；本节验收只有在目标远端 D1 和公网 cron 上实际执行后才算通过。

## 8. 变更规则

新增表或字段前必须说明处理目的、数据级别、来源、可见范围、保留期限、删除方式、是否进入 LLM、是否进入日志和是否可能识别个人。涉及真实身份、真实学校或真实未成年人数据的变更不得作为阶段 1 小改动合入，必须返回后续阶段完成数据、法律和安全评审。
