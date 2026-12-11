# 方法论三 Agent：LLM 网络故障与备用 Provider 运行手册

> 记录时间：2026-07-26（Asia/Shanghai）  
> 当前状态：`open`，仅记录方案；尚未创建或写入任何国外 Provider 密钥，尚未切换生产配置。  
> 适用范围：`Extractor → Fusion → Reviewer` 方法论分析链，不改变现有试卷解析和 AI 助教的智谱配置。

> Codex 临时路径：2026-07-26 已用三个 Codex 子 Agent 完成高三数学数列单节点 canary，并正确停在 `human_review_required`。这验证了三角色与讨论门禁，不表示本文件的外部 Provider 网络问题已解决，也不替代可重复执行、可微批持久化的正式 pipeline。

## 1. 问题

方法论数列 canary 已通过本地 readiness，但使用现有智谱配置进行真实模型调用时，两个 Extractor 均因网络连接失败而关闭：

- Node `fetch`：`UND_ERR_CONNECT_TIMEOUT`；
- `curl`：连接 `open.bigmodel.cn:443` 时 TLS/SSL 握手失败；
- Pipeline 正确返回 `extractor_failed_closed`；
- Fusion、Reviewer 未启动；
- `methodology_analysis_*` 未写入；
- 产品未接入任何伪造结果。

失败证据见：

- `reports/methodology-analysis-canary-result-2026-07-26.json`
- `reports/methodology-risk-remediation-and-canary-2026-07-26.md`

## 2. 当前网络可达性快照

2026-07-26 在当前 VPN 网络下进行无密钥 TLS 探测：

| Provider | API 域名 | 结果 | 解释 |
|---|---|---|---|
| Groq | `api.groq.com` | TLS 成功，HTTP 404 | 未携带有效方法/密钥时的预期响应，说明网络路径可达 |
| OpenRouter | `openrouter.ai` | TLS 成功，HTTP 200 | 网络路径可达 |
| Gemini | `generativelanguage.googleapis.com` | TLS 成功，HTTP 404 | 无密钥探测的预期响应，说明网络路径可达 |
| Cloudflare | `api.cloudflare.com` | TLS 成功，HTTP 400 | 无认证探测的预期响应，说明网络路径可达 |
| 智谱 | `open.bigmodel.cn` | TLS 握手失败/连接超时 | 当前方法论 canary 的外部阻塞项 |

该表只证明当时的网络路径，不证明账号、密钥、额度、模型权限或真实推理已经验证；网络和免费额度都可能变化，切换前必须重新实测。

## 3. 当前推荐

首选 Groq，理由：

1. 提供 OpenAI-compatible `chat/completions`；
2. 现有 `scripts/methodology-agents/model-adapter.mjs` 可以通过专用环境变量切换，无需影响其他模型链；
3. 当前网络探测成功；
4. 免费计划可用于小规模 canary；
5. 可在 Groq Data Controls 中启用 Zero Data Retention。

当前候选模型为 `qwen/qwen3.6-27b`。模型 ID、免费限额和可用性必须以切换当天 Groq Console 为准。

备用顺序：

1. OpenRouter 的固定免费模型；避免使用随机 `openrouter/free` 作为正式可复现分析模型；
2. Gemini 免费层，仅限公开、去标识化候选证据；免费层数据使用条款不适合学生敏感数据；
3. Cloudflare Workers AI，适合后续云端部署，但需 Account ID 与专用 API Token。

官方入口：

- Groq API 与限额：<https://console.groq.com/docs/openai>、<https://console.groq.com/docs/rate-limits>
- Groq 数据控制：<https://console.groq.com/docs/your-data>
- OpenRouter 免费模型：<https://openrouter.ai/pricing>
- Gemini OpenAI 兼容层：<https://ai.google.dev/gemini-api/docs/openai>
- Cloudflare Workers AI：<https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/>

## 4. 计划配置

只给方法论 Agent 增加以下变量，不覆盖通用 `LLM_*` 和试卷链变量：

```dotenv
METHODOLOGY_AGENT_API_KEY=<secret>
METHODOLOGY_AGENT_API_MODE=chat_completions
METHODOLOGY_AGENT_BASE_URL=https://api.groq.com/openai/v1
METHODOLOGY_AGENT_MODEL=qwen/qwen3.6-27b
METHODOLOGY_AGENT_PROVIDER_LABEL=groq
```

安全要求：

- 真实密钥只进入被 Git 忽略的 `apps/web/.env.local` 或进程环境；
- 不在聊天、README、HANDOFF、报告、测试 fixture、日志或提交中写入密钥；
- 首次切换仅使用公开教师简介 canary，不发送学生试卷、OCR 正文、身份信息或授权受限文本；
- 正式处理学生数据前另做跨境、隐私、数据保留和供应商条款审核。

## 5. 切换与验收步骤

1. 用户在 Groq Console 创建 API Key，并通过隐藏输入方式写入本机私有环境。
2. 重新测试 `api.groq.com:443` 和一个最小无敏感数据模型请求。
3. 运行现有数列 canary：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd run methodology:agents:run -- `
  --input "..\..\data\methodology\analysis-canary\g3-math-sequences-public-description-2026-07-26.json" -- `
  --output "..\..\reports\methodology-analysis-canary-result-2026-07-26.json" -- `
  --execute --max-discussion-rounds 2
```

4. 检查验收条件：

- `execution=three_agent_pipeline_completed`；
- Extractor、Fusion、Reviewer 均有合同校验通过的输出；
- 输出只能是 `candidate_academic_review_required` 或 `human_review_required`；
- 没有自动 `approved`；
- 没有跨教师、跨节点或 metadata-only 方法步骤；
- 429/超时/无效 JSON 均失败关闭且不产生 resolution。

5. Canary 通过后才允许开发 D1 微批持久化和候选产品预览；人工教研、版权、隐私审核之前不得进入正式推荐、学习计划或 AI tutor。

## 6. 未解决事项

- 用户尚未确认最终 Provider；
- Groq 密钥尚未配置；
- 免费额度不适合直接运行全量 10,961 条 inventory；
- 当前 Pipeline 仍需实现微批、速率限制退避、游标、幂等写库和断点续跑；
- 国外 Provider 的 VPN 可达性及跨境数据边界需要在每次正式运行前复核。
