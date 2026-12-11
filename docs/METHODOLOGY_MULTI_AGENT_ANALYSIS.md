# 三 Agent 教学方法论分析规范

> 状态：正式 Provider 管线 `methodology-multi-agent-pipeline-v1`、`0043` 分析账本和 `0045` v2 证据/产品双门禁已实现；正式应用 migration 链当前到 `0048`  
> 基线日期：2026-07-27  
> 当前结论：全量正式 inventory 的 method-ready 分母仍为 0；另有一个明确隔离的两证据包 Codex v2 单节点 canary 已完成三 Agent、写入 D1，并只进入默认关闭的认证内部人工审阅队列  
> 边界：canary 最终为 `human_review_required`、`pending_review`；不是高三数学全科分析，不是外部 Provider 恢复，不是学术/权利审核或学生推荐  
> 下一 migration：`0049`

> **2026-08-10 补弱 v2 学生流隔离检查点**：当前高三数学补弱清单直接由已校验 `analysis.findings` 与题目证据驱动，知识/方法卡来自 10 张独立的 `demo_only / platform_synthesis_draft` 平台演示卡；当前 `92/150` 样卷的 8 个薄弱点均可唯一匹配。易中高三层练习、独立综合验证和错题回补均未读取三 Agent 输出。`demo_mastered` 只表示三层均已尝试后的本机 Demo 状态，不是正式掌握。教师方法、canary、`internal_preview` 和全部 `pending_review` 候选仍禁止进入学生卡、学习计划、公开目录或 Tutor。
>
> `0046` 建立补弱循环，`0047` 将综合验证与练习题池分离，`0048` 保留旧计划状态兼容并补充演示主题；三者不批准任何方法论候选，也不证明高三数学全部知识点或考题已完成。正式化前 P2 为未见题变体、已曝光题持久化排除和 CAS 多表写入事务收口。当前工程基线为 production build 通过、Node `176 total / 175 pass / 0 fail / 1 个 Windows 软链接权限跳过`、Cron 与 full-stack D1 E2E 通过；浏览器插件因安全策略拒绝接管 localhost，本轮未完成真实浏览器实测。

## 1. 目标与非目标

该管线把用户最高优先级教师的公开视频清单与高三九科知识图谱对齐，在有足够证据时完成三层分析：

1. 逐学科、逐教师、逐视频提炼可迁移的方法结构；
2. 在同一学科和知识节点内融合不同教师的长处、适用条件与局限；
3. 由独立复核 Agent 从原始证据重新走完流程，再比较前两阶段结论；不一致时进行有界讨论，仍不收敛则交给人工。

“输出和讲师一样的方法论”在本系统中只表示：可以输出证据支持的步骤结构、判断规则、适用条件、检查点、常见错误和练习方式。它不表示、也不允许：

- 冒充讲师本人；
- 模仿讲师身份、声音、语气、口头禅、招牌措辞或其他可识别表达；
- 用标题、粉丝、播放、点赞、收藏、评论或知识点匹配臆造具体讲法；
- 将 Agent 结果自动批准为教学推荐、正式教案或学习效果结论。

统一样式政策固定为：

```text
method_structure_without_identity_or_voice_imitation
```

## 2. 当前工作计划快照

工作计划由 `scripts/methodology-agent-work-plan.mjs` 从正式教师视频 inventory 和当前知识图谱 matcher 投影生成。2026-07-24 快照如下：

| 项目 | 数值 |
|---|---:|
| inventory events | 10,961 |
| unique native content IDs | 10,942 |
| subject-teacher assignments | 12,392 |
| current match events | 13,663 |
| teachers | 22 |
| subjects | 9 |
| method-ready inventory events | 0 |
| metadata-only inventory events | 10,961 |
| oldest published date | 2017-08-05 |
| newest published date | 2026-07-24 |
| inventory snapshot hash | `6022e2869984e7b5` |

`subject-teacher assignments` 是“清单事件被分配到某学科和用户指定教师”的计数，不是全局唯一视频数。跨学科归属、共享账号名和跨账号重复必须保留，不能把 12,392 写成独立视频数量。

当前 10,961 条正式清单记录只有标题、发布日期、公开聚合元数据、账号身份和知识点候选匹配，没有获得授权的逐视频内容证据。因此，全量 Provider 工作计划口径仍为：

- method-ready 为 0；
- metadata-only 为 10,961；
- 正式 Provider 模型调用为 0；
- 不得从现有目录元数据生成具体方法步骤。

工作计划快照见 [`../reports/methodology-agent-work-plan-2026-07-24.json`](../reports/methodology-agent-work-plan-2026-07-24.json)。

这与 2026-07-27 的 Codex v2 canary 不冲突：canary 为两条指定 inventory event 单独建立 `link_only` 最小公开证据包，只允许公开简介中的学习活动顺序和公开分P中的课程顺序/方法标签，不把它们回写成全量 inventory 已 method-ready。该隔离运行现已在 D1 写入 1 / 3 / 3 / 2 / 4 / 1 / 1 行 pipeline、runs、states、evidence、outputs、discussion、resolution；详见第 8.1 节。

## 3. 三个 Agent 的职责

### 3.1 Agent 1：extractor

实现：[`../scripts/methodology-agents/extractor-agent.mjs`](../scripts/methodology-agents/extractor-agent.mjs)

作用域是“学科 × 教师 × 视频 × 知识节点”。它必须：

1. 保留每条输入 inventory event；不能因质量判断、证据不足或重复而静默丢弃；
2. 对每个视频输出一条提炼或一条明确的证据缺口；
3. 只从 method-ready 证据提取方法步骤、决策条件、检查点、适用题型、前置知识、局限与常见错误；
4. 按教师批次保留同一知识点的逐视频候选和差异，供 fusion 形成教师级比较；当前 extractor v1 不静默合并视频，也不单独生成“教师画像”结论；
5. 记录每个结论使用的证据 ID、覆盖率、置信度和未知项；
6. 对只有标题/元数据的记录输出 `insufficient_evidence`，不能补写“可能的讲法”。

Agent 1 的“教师方法画像”是研究候选，不是对教师人格、教学能力或教学质量的评价。它也不产生讲师风格文案。

### 3.2 Agent 2：fusion

实现：[`../scripts/methodology-agents/fusion-agent.mjs`](../scripts/methodology-agents/fusion-agent.mjs)

作用域是“学科 × 知识节点”。输入为 Agent 1 的多教师结果。它必须：

1. 逐项比较各教师方法的证据覆盖、适用条件、优势、局限与冲突；
2. 只合并能够共同成立或可以按情境分支的方法；
3. 对互斥结论保留分歧，不以多数票、粉丝数或热度强行合并；
4. 输出组合后的步骤、选择规则、诊断检查点、分层练习与失败回退；
5. 说明每个融合部分来自哪些证据和教师候选，以及哪些内容尚待人工判断；
6. 保持 `candidate_academic_review_required`。

这里的“最好”指在指定知识节点和学习情境下，证据覆盖更完整、条件更明确、内部冲突更少的组合候选。它不是“最热门教师”或“平均播放最高教师”，也不是对教师进行排名。

### 3.3 Agent 3：reviewer

实现：[`../scripts/methodology-agents/reviewer-agent.mjs`](../scripts/methodology-agents/reviewer-agent.mjs)

reviewer 必须执行独立复核：

1. 第一阶段只接收原始证据、知识节点和任务范围，不查看 extractor 或 fusion 结论；
2. 独立完成原始证据提炼与学科融合，不复用前两阶段措辞或结论；
3. 固化独立结论后，才接收 Agent 1 和 Agent 2 的输出；
4. 按 claim 逐条比较证据、适用条件、方法步骤和未知项；
5. 一致时写入 `consistent`；
6. 实质不一致时，按 `disagreement_key` 向 extractor/fusion 发起有证据引用的讨论；
7. 在最大轮数内收敛时写入 `resolved_after_discussion`；
8. 超过最大轮数仍不一致时写入 `unresolved + human_review_required`。

默认最大讨论轮数为 2，可通过 `--max-discussion-rounds` 设置为 1–10。讨论只处理已识别的分歧，不允许在讨论阶段无边界扩展任务、补造证据或用措辞折中掩盖事实冲突。

正式模型请求必须携带机器可读输出合同。每轮讨论返回后，extractor 与 fusion 的完整结果会重新经过各自的原始输入合同校验；三方全部证据引用还会与本轮 `rawEvidence` ID 白名单核对。任一结果缺视频、跨教师引用、破坏候选边界、引用不存在的证据或不满足原 Agent 合同，都不能进入 `resolved_after_discussion`，只能保留先前有效状态并继续讨论或转人工。

当前 runner 的“独立”首先由输入上下文隔离保证；写入 D1 时还必须使用与 extractor/fusion 不同的 `independence_key`。迁移对 reviewer 先写或后写两种顺序都执行独立性约束。若未来要求独立模型供应商或独立模型族，应在运行编排层增加第二套 provider 配置，不能仅更换 prompt 就声称模型独立。

## 4. 顺序、分歧和门禁

```mermaid
flowchart TD
    E["原始证据与 inventory"] --> G{"有 method-ready 证据？"}
    G -- "否" --> H["模型调用前停止<br/>human_review_required"]
    G -- "是" --> A1["Agent 1<br/>逐视频/教师提炼"]
    A1 --> A2["Agent 2<br/>按学科与知识节点融合"]
    E --> A3I["Agent 3 独立流程<br/>暂不查看 A1/A2"]
    A3I --> C["逐 claim 比较"]
    A2 --> C
    A1 --> C
    C --> D{"结论一致？"}
    D -- "是" --> K["Agent 证据解释已收敛"]
    D -- "否" --> Q["有界讨论"]
    Q --> R{"达到证据一致？"}
    R -- "是" --> K
    R -- "否/超限" --> M["human_review_required<br/>分歧未解决"]
    K --> B{"仍有阻断性学术/权利/年级问题？"}
    B -- "是" --> M2["human_review_required<br/>Agent 已收敛但人工问题未决"]
    B -- "否" --> CAND["candidate_academic_review_required"]
    CAND --> P["教研 + 版权 + 隐私人工门禁"]
    M --> P
    M2 --> P
```

任何 Agent 都不能写入 `approved`、`recommended` 或 `publication_ready=true`。Agent 一致或讨论后收敛只说明证据解释层已收敛；若仍有阻断性的学术主张、权利/留存或年级边界问题，最终状态可以且应保持 `human_review_required`。没有这类阻断时最多也只是 `candidate_academic_review_required`，仍要通过教研、版权和隐私人工复核。未解决的 Agent 分歧则必须进入 `human_review_required`，不能被总分、热度或多数票覆盖。

## 5. 证据合同

### 5.1 不能支撑具体方法步骤

以下证据只能用于身份、目录、范围和候选知识点定位：

- `public_title`；
- `public_metadata`；
- `existing_topic_match`；
- 粉丝数、播放量、点赞、收藏、投币、评论数、分享数等公开聚合指标；
- 搜索摘要、账号简介或平台排序；
- 同一知识点内的发布时间新旧排序。

粉丝数只用于同名账号身份消歧；公开热度和反馈只描述可观察传播/反馈，二者都不得判断教学优劣、决定融合权重或绕过人工审核。发布日期只用于同知识点 recency rank，不是教学质量分。

### 5.2 可以支撑方法步骤

`supports_method_steps=true` 只允许用于：

| evidence class | 最低要求 |
|---|---|
| `authorized_transcript_segment` | 明确授权、仅保留完成分析所需的最小片段或定位信息，记录 rights basis |
| `public_chapter` | 创作者公开的章节/分P结构，能直接证明方法顺序或结构 |
| `public_description` | 创作者公开简介中明确写出的步骤、规则或适用条件 |
| `human_annotation` | 教研人员基于合法可访问内容撰写的非抄录式结构化标注；必须记录 `authorized_analysis` 权利状态 |

授权字幕仅限必要片段，不表示允许保存整份字幕或 ASR。不得保存视频、音频、帖子全文、原评论、弹幕或学生个人信息。每个证据包必须绑定：

- 稳定 `id`；
- `inventory_event_id`；
- 知识节点；
- 证据类型和最小文本/定位；
- 来源 URL；
- `supports_method_steps`；
- `authorized` 与 `rights_basis`（授权字幕片段和人工教研标注必填）；这两类证据写入数据库时还必须使用 `rights_class=authorized_analysis`；
- 权利类别、隐私类别和稳定摘要哈希。

如果证据只证明“该视频讲某知识点”，它不能被升级为“该教师使用某具体方法”。

## 6. 输入文件

`methodology:agents:run` 接收一个 JSON 对象。最小结构示例：

```json
{
  "inputVersion": "methodology-agent-pipeline-input-v1",
  "subject": "math",
  "knowledgeGraphReleaseId": "g3-math-release-id",
  "knowledgeNode": {
    "id": "math-node-id",
    "title": "函数单调性"
  },
  "knowledgeNodes": [
    {
      "id": "math-node-id",
      "title": "函数单调性"
    }
  ],
  "teachers": [
    {
      "teacher": {
        "suppliedName": "用户指定教师原名"
      },
      "inventoryEvents": [
        {
          "id": "inventory-event-id",
          "subjects": ["math"],
          "native_content_id": "platform-native-id",
          "title": "公开标题",
          "canonical_url": "https://example.invalid/video"
        }
      ],
      "evidencePackets": [
        {
          "id": "evidence-id",
          "inventory_event_id": "inventory-event-id",
          "type": "human_annotation",
          "text": "经授权访问后形成的非抄录式教研方法标注",
          "source_url": "https://example.invalid/video",
          "supports_method_steps": true,
          "authorized": true,
          "rights_basis": "user_provided_authorized",
          "rights_class": "authorized_analysis"
        }
      ]
    }
  ],
  "knownConflicts": []
}
```

要求：

- `subject` 必须是 `chinese/math/english/physics/chemistry/biology/history/geography/politics` 之一；
- 每个教师批次至少有一条 inventory event；
- inventory event 的 `subjects` 必须包含当前 `subject`；
- evidence packet 只能引用同一教师批次内的 inventory event；
- 同一输入内教师名、inventory event ID 和知识节点 ID 不得冲突；
- 若没有 method-ready 证据，可以运行计划检查，但不能产生具体方法分析。

## 7. 运行命令

从 `D:\PhD\AI教育\apps\web` 执行：

```powershell
cd "D:\PhD\AI教育\apps\web"

# 扫描正式清单和当前 matcher，输出全量工作计划；不调用模型，不写 D1
npm.cmd run methodology:agents:plan

# 把工作计划写到指定路径
npm.cmd run methodology:agents:plan -- --output "..\..\reports\methodology-agent-work-plan.json"

# 可选：加入逐行 JSON 的授权证据包重新计算 method-ready 分母
npm.cmd run methodology:agents:plan -- --evidence-file "..\..\data\methodology\authorized-evidence.jsonl"

# 校验单个输入，输出计划；默认不调用模型
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json"

# 输出计划或结果到文件
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json" --output "..\..\reports\methodology-agent-result.json"

# 有 method-ready 证据且模型配置完整时才执行三 Agent
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json" --execute

# 可显式限制讨论轮数
npm.cmd run methodology:agents:run -- --input "..\..\path\to\methodology-agent-input.json" --execute --max-discussion-rounds 2
```

直接调用脚本时，等价形式为：

```powershell
node "../../scripts/methodology-agent-work-plan.mjs"
node "../../scripts/methodology-agent-pipeline.mjs" --input "..\..\path\to\methodology-agent-input.json"
node "../../scripts/methodology-agent-pipeline.mjs" --input "..\..\path\to\methodology-agent-input.json" --execute
```

即本项目的核心命令是：

```text
methodology:agents:plan
methodology:agents:run --input ... [--execute]
```

`methodology:agents:plan --evidence-file` 使用 JSONL，每行至少包含 camelCase 字段：

```json
{"inventoryEventId":"inventory-event-id","evidenceClass":"human_annotation","supportsMethodSteps":true,"authorized":true,"rightsBasis":"user_provided_authorized","rightsClass":"authorized_analysis"}
```

该文件只用于重算全量工作计划的 method-ready 分母；具体证据文本、权利和节点绑定仍必须放入第 6 节所述的单次 pipeline 输入并通过完整校验。

### 7.1 模型配置

只有 `--execute` 且证据就绪时才读取模型环境变量：

```text
METHODOLOGY_AGENT_API_KEY
METHODOLOGY_AGENT_MODEL
METHODOLOGY_AGENT_BASE_URL       # 可选，默认 https://api.openai.com/v1
METHODOLOGY_AGENT_API_MODE       # 可选：responses 或 chat_completions
METHODOLOGY_AGENT_PROVIDER_LABEL # 可选
```

兼容回退变量为 `LLM_API_KEY`、`OPENAI_API_KEY`、`LLM_MODEL`、`LLM_BASE_URL`、`LLM_API_MODE` 和 `LLM_PROVIDER_LABEL`。密钥只能放在环境变量或本地 secrets 文件中，不能写入输入、报告、日志或 D1。

### 7.2 失败关闭

- 没有 method-ready 证据：`stopped_before_model_call`；
- 任一教师 extractor 失败：停止 fusion，返回 `extractor_failed_closed`；
- reviewer 讨论后仍不收敛：`human_review_required`；
- 默认运行没有 `--execute`：只输出 `planned_not_run`；
- 正式 Provider runner 的输出不会自动写 D1，`persistence` 保持 `not_applied` 或 `analysis_output_not_applied`。

因此，`--execute` 不是批准，也不是数据库写入开关。2026-07-27 新增的 Codex v2 导入器只接受固定版本、no-external-LLM、单节点且证据哈希匹配的运行产物；它不是通用 Provider 输出导入器，并拒绝把候选提升为 `publication_review_ready`。应用仍必须显式使用 `methodology:codex:import:local`。

## 8. `0043` 数据库设计

migration：[`../apps/web/drizzle/0043_methodology_multi_agent_analysis.sql`](../apps/web/drizzle/0043_methodology_multi_agent_analysis.sql)

`0043` 新增 7 张只追加表，使方法论域从 23 张增加到 30 张：

| 表 | 关键内容 | 关键门禁 |
|---|---|---|
| `methodology_analysis_pipelines` | 学科、图谱发布、教师范围、快照哈希、证据政策 | 状态固定为候选 |
| `methodology_analysis_agent_runs` | Agent 角色、版本、scope、输入哈希、模型、独立性键 | reviewer 与前两者独立性键不得相同 |
| `methodology_analysis_agent_state_events` | 运行状态历史 | current view 只读最新事件 |
| `methodology_analysis_agent_evidence_links` | inventory/content/node 与证据定位 | 元数据证据不能支持方法步骤 |
| `methodology_analysis_agent_output_events` | 提炼、画像、融合、独立复核、比较 | 状态和样式政策固定 |
| `methodology_analysis_agent_discussion_events` | 分歧键、轮次、发言与证据 | 发言者和目标不能相同 |
| `methodology_analysis_agent_resolution_events` | 一致性与最终候选状态 | 讨论后解决必须有讨论；未解决必须人工 |

七表都用触发器拒绝 `UPDATE` 和 `DELETE`。修正、重跑、模型变更或人工结论必须追加新 pipeline/run/event，不得覆盖旧结果。`methodology_analysis_current_agent_states` 只是运行状态的当前投影，不删除历史。

`0043` 表的当前本地状态已经被下述 v2 canary 追加，不再是全 0。旧“全 0”只代表 2026-07-24 初始快照。

### 8.1 `0045` v2 证据完整性与产品门禁（历史 migration，门禁继续有效）

migration：[`../apps/web/drizzle/0045_methodology_analysis_evidence_and_gate_status.sql`](../apps/web/drizzle/0045_methodology_analysis_evidence_and_gate_status.sql)

`0045` 不增加方法论表数，而是升级证据链接与最终决议：

- legacy v1 行原样迁移并标记 `legacy_v1 / legacy_unverified / blocked`；
- v2 证据必须保存来源观察时间、原文/摘要/观察三组完整 SHA-256、授权事实与依据、隐私类别和最小来源定位器；
- `link_only` 包只允许 `digest_receipt_only`，原始公开文本、完整 API 响应、联系方式、媒体、字幕与评论不得留存；
- `evidence_gate_status` 与 `product_gate_status` 分离；证据 ready 只表示同 pipeline、同发布、同节点的输出引用可完整解析到 v2 证据，不代表获得授权或学术通过；
- `internal_preview` 只允许默认关闭、认证、`no-store` 的人工审阅队列；`human_review_required` 可以在该队列中可见，但仍禁止学生端、公开 catalog、发布和推荐。

当前 Codex v2 canary 状态：

```text
methodology_analysis_pipelines                    1
methodology_analysis_agent_runs                   3
methodology_analysis_agent_state_events           3
methodology_analysis_agent_evidence_links         2
methodology_analysis_agent_output_events          4
methodology_analysis_agent_discussion_events      1
methodology_analysis_agent_resolution_events      1
agreement_status                                  resolved_after_discussion
evidence_gate_status                              ready
product_gate_status                               internal_preview
final_status                                      human_review_required
```

正式 inventory 和 matcher 仍保存在原有只追加表中。当前 2 个证据链接只属于 `g3-math-sequences` 单节点 canary，不能外推为全量工作计划的 method-ready 数量。

## 9. 可审计性与审核责任

每次未来的真实运行至少要报告：

- pipeline、Agent、prompt、contract 和模型版本；
- 学科、知识节点、教师范围和 inventory 快照哈希；
- inventory 分母、method-ready 分母、metadata-only 分母；
- 每条视频是否提炼成功或为何证据不足；
- 各结论使用的证据 ID、覆盖率与未知项；
- fusion 保留的教师差异和未解决冲突；
- reviewer 独立结论、比较结果、讨论轮次和最终状态；
- 教研、版权、隐私审核是否完成；
- D1 实际新增行数和未持久化原因。

人工教研审核者负责判断方法是否准确、适用且不会误导学生；版权审核者负责确认分析和引用范围；隐私审核者负责确认没有学生个人信息或不必要的创作者个人信息。Agent 一致不能替代这些责任。

## 10. 实现与测试索引

- 工作计划：[`../scripts/methodology-agent-work-plan.mjs`](../scripts/methodology-agent-work-plan.mjs)
- 总编排器：[`../scripts/methodology-agent-pipeline.mjs`](../scripts/methodology-agent-pipeline.mjs)
- 共享合同：[`../scripts/methodology-agents/contracts.mjs`](../scripts/methodology-agents/contracts.mjs)
- 模型适配：[`../scripts/methodology-agents/model-adapter.mjs`](../scripts/methodology-agents/model-adapter.mjs)
- Agent 1：[`../scripts/methodology-agents/extractor-agent.mjs`](../scripts/methodology-agents/extractor-agent.mjs)
- Agent 2：[`../scripts/methodology-agents/fusion-agent.mjs`](../scripts/methodology-agents/fusion-agent.mjs)
- Agent 3：[`../scripts/methodology-agents/reviewer-agent.mjs`](../scripts/methodology-agents/reviewer-agent.mjs)
- v2 证据完整性：[`../scripts/methodology-evidence-integrity.mjs`](../scripts/methodology-evidence-integrity.mjs)
- Codex v2 显式导入：[`../scripts/methodology-import-codex-analysis-run.mjs`](../scripts/methodology-import-codex-analysis-run.mjs)
- 当前运行：[`../data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json`](../data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json)
- 内部审阅 API：[`../apps/web/app/api/internal/methodology/analysis-candidates/route.ts`](../apps/web/app/api/internal/methodology/analysis-candidates/route.ts)
- 基础设施测试：[`../apps/web/tests/methodology-agent-infrastructure.test.mjs`](../apps/web/tests/methodology-agent-infrastructure.test.mjs)
- 编排测试：[`../apps/web/tests/methodology-agent-pipeline.test.mjs`](../apps/web/tests/methodology-agent-pipeline.test.mjs)
- 三 Agent 测试：[`../apps/web/tests/methodology-extractor-agent.test.mjs`](../apps/web/tests/methodology-extractor-agent.test.mjs)、[`../apps/web/tests/methodology-fusion-agent.test.mjs`](../apps/web/tests/methodology-fusion-agent.test.mjs)、[`../apps/web/tests/methodology-reviewer-agent.test.mjs`](../apps/web/tests/methodology-reviewer-agent.test.mjs)
- v2 完整性/导入/内部预览测试：[`../apps/web/tests/methodology-evidence-integrity.test.mjs`](../apps/web/tests/methodology-evidence-integrity.test.mjs)、[`../apps/web/tests/methodology-codex-analysis-import.test.mjs`](../apps/web/tests/methodology-codex-analysis-import.test.mjs)、[`../apps/web/tests/internal-methodology-preview.test.mjs`](../apps/web/tests/internal-methodology-preview.test.mjs)

方法论数据库总契约见 [`METHODOLOGY_DATABASE.md`](METHODOLOGY_DATABASE.md)。
