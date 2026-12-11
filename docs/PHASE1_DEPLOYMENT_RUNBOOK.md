# 历史公网 Demo 部署手册（不再代表当前阶段顺序）

> 状态：旧运行参考，不再是当前阶段执行基线  
> 版本：0.2  
> 最后更新：2026-07-17  
> 适用范围：`apps/web` vinext/Cloudflare Worker + D1 的历史运行与部署步骤

> 当前口径：阶段 0.5 先完成本地真实闭环；随后先补齐全部拟开放内容、教师/教研审核、地区/评分资料与权利审核，并完成当前真实 Provider 验收。HTTPS、远端 D1/R2、OIDC、外部 10 万容量和公网发布已移到最后阶段。本文正文中的“阶段 1”“当前”和公网步骤均是 2026-07-17 历史快照，只供复用部署与安全检查项，执行以新版[阶段 0.5 文档](STAGE_0_5_LOCAL_MVP.md)和[发展路线图](ROADMAP.md)为准。

## 1. 何时使用本手册

历史上用于阶段 1 的首次本地启动、D1 migration、构建、Sites 公网发布、健康检查、故障处理、回滚、密钥轮换和数据清理；当前不得按此顺序提前发布。

本手册不授权接入真实学生、教师、学校、班级、监护关系或收费。Cloudflare D1 与配置的外部 LLM provider 当前只用于匿名/合成数据技术 Demo，未获准用于中国大陆正式未成年人生产环境。

### 当前执行快照

截至 2026-07-17，代码和本地数据路径已经具备：

- vinext/Worker 统一构建入口、D1 schema、三份 migration 和发布内容目录；
- 24 小时匿名会话、每小时第 17 分钟 Worker 清理和新会话惰性清理；
- 发布目录、学习进度、规则判题、任务、学生提交、教师/学校聚合 API；
- 教师建班/邀请码、学生跨匿名会话入班/接收任务/提交的三身份闭环；
- 真实 LLM provider 网关、结构化校验、`ai_runs`、超时、失败关闭和 `LLM_RATE_LIMIT_SALT` 保护。

以下外部步骤尚未执行或没有证据，因此阶段 1 仍为 No-Go：

- `.openai/hosting.json` 当前只有逻辑 D1 binding，尚无已验收公网项目/URL；
- migration 尚未在目标远端 D1 实际应用；
- 尚未注入真实 provider/model/key 完成 LLM 成功契约验收；
- 公网 cron 尚未证明实际触发并完成清理；
- 尚未生成完整验收证据包。

## 2. 架构与产物

```text
浏览器 HTML/React
  → vinext API / Cloudflare Worker
      → D1 binding: DB
      → 真实 LLM provider（服务端密钥）
```

正式入口：

- 页面：`app/page.tsx`；
- API：`app/api/**/route.ts`；
- Worker：`worker/index.ts`；
- 构建：`vite.config.ts` + `scripts/run-vinext.mjs`；
- schema：`db/schema.ts`；
- migration：`drizzle/*.sql`；
- 托管声明：`.openai/hosting.json`，D1 逻辑 binding 为 `DB`，R2 暂为 `null`。

旧静态样板构建已经删除。阶段 1 公网交付必须使用 `vite.config.ts`、vinext、真实 API/D1/LLM 和本手册规定的验收路径。

## 3. 权限与前置条件

- Node.js `>=22.13.0` 和 npm；
- 对目标 Sites 项目和 D1 的发布权限；
- 创建/更新托管运行值的权限；
- 一个已核验存在、部署账户确实可访问的 LLM 模型和 API Key；
- 匿名/合成测试数据；
- 发布和回滚负责人；
- 若使用独立域名或中国大陆境内资源，完成当次托管形态所需的 ICP、公安联网及其他适用性核验。

不要把源仓库写凭证、Sites 临时凭证、模型密钥或 D1 管理凭证写入命令历史、远程 URL、Git 配置、日志或本文。

## 4. 环境变量

以 `apps/web/.env.example` 和 `lib/runtime-env.ts` 为代码事实来源，文档与代码须同步。

| 变量 | 要求 | 说明 |
|---|---|---|
| `LLM_API_KEY` | 公网必填 | 首选服务端模型密钥；兼容 `OPENAI_API_KEY`，但只保留一个权威值 |
| `LLM_API_MODE` | 必填 | `responses` 或经实际供应商验证的 `chat_completions` |
| `LLM_BASE_URL` | 必填 | 真实供应商 API 根地址，不含末尾 `/` 也可 |
| `LLM_MODEL` | 必填 | 已验证存在且账户有权限的真实模型 ID；不得依赖未经确认的默认值 |
| `LLM_PROVIDER_LABEL` | 必填 | 写入 `ai_runs` 和 UI provenance 的稳定提供方标识 |
| `LLM_RATE_LIMIT_SALT` | 公网必填 | 长随机服务端秘密，用于生成不可逆 IP 限流哈希；不得复用 API Key |

强制规则：

- 密钥不得使用 `VITE_` 或 `NEXT_PUBLIC_` 前缀；
- 本地私有环境文件不得提交；
- 托管环境通过 Sites 运行值/秘密管理注入，不写入 `.openai/hosting.json`；
- 变更 provider、base URL、mode 或 model 时执行一次真实 LLM 契约测试；
- 模型未配置或模型 ID 无效时服务应 degraded/失败关闭，不提供静态 AI 结果。

## 5. 首次本地启动

在 `apps/web` 执行：

```powershell
npm ci
npm run db:migrate:local
npm run dev
```

`npm run dev` 也会在启动前调用本地 migration 准备逻辑。使用终端实际打印的 Local URL，不假设固定端口。

启动后检查：

1. `GET <LOCAL_URL>/api/health`；
2. `database` 必须为 `ready`；
3. 未配置模型时 `status=degraded`、`llm=not_configured` 是正确失败，不是完成状态；
4. 配置真实模型后 `status=ready`；
5. 首次页面请求产生匿名 HttpOnly 会话，刷新后 D1 profile 可恢复；
6. 不要用阶段 0.5 的独立 `product/index.html` 验证 API；API 必须通过统一全栈构建与本地服务验收。

### 本地数据位置

本地 runner 使用项目内 `.wrangler/state` 保存 Miniflare/D1 状态，并自动生成 `.wrangler/zhijing-local.json`。这些是本地运行状态，不提交为生产数据或正式种子。

## 6. Schema 与 migration 变更

当前基线 migration 为 `0000_faithful_juggernaut.sql`、`0001_track_content_units.sql` 和 `0001_profile_subject.sql`；三者已在本地数据路径和构建产物中使用，但尚无目标远端 D1 的应用记录。两个增量文件的 `0001_` 前缀相同但文件名唯一；不得重命名已经应用的 migration，后续生成文件从 `0002_` 开始。以下步骤既适用于首次远端应用，也适用于后续 schema 变更。

1. 先修改 `db/schema.ts`；
2. 生成 migration：

```powershell
npm run db:generate
```

3. 人工检查新 SQL：表名、外键、索引、默认值、删除行为、种子是否仅为合成数据；
4. 禁止在同一历史 migration 中静默改写已经部署的 SQL；
5. 在干净的本地 D1 和已有本地 D1 上分别应用：

```powershell
npm run db:migrate:local
```

6. 运行测试，确认 migration 和审核种子可完整执行；
7. 构建后确认 migration 被复制到 `dist/.openai/drizzle/`；
8. 由 Sites 部署流程对真实 D1 应用打包 migration，并保留结果。

阶段 1 数据虽然是匿名/合成数据，也不执行未经检查的破坏性迁移。需要删除/重建时先确认目标确为 Demo D1，避免误操作其他环境。

## 7. 发布前检查

在 `apps/web` 执行：

```powershell
npm run lint
npm run build
npm test
```

`npm test` 包含 `wrangler.cron-test.json` 驱动的真实本地 D1 计划清理冒烟，以及独立匿名会话驱动的建班、邀请、分配、提交、教师/学校聚合、目录练习和安全失败 HTTP 纵向测试。专用配置绕开 Cloudflare Workers SDK 对“Vite 重定向配置 + 静态资源”本地 scheduled 测试端点的[已知问题](https://github.com/cloudflare/workers-sdk/issues/9882)，但执行的仍是同一份 `dist/server/index.js` 和同一个本地 D1。这些只是本地证据；公网 cron 和公网纵向闭环仍必须另行留存实际运行记录。

检查部署产物：

- `dist/server/index.js` 存在；
- 静态资源存在；
- `dist/.openai/hosting.json` 存在且仅含项目 ID（创建后）、逻辑 `d1: "DB"` 和 `r2: null`；
- `dist/.openai/drizzle/` 包含最新 migration；
- HTML/JS/source map 不含 LLM 密钥、原始会话令牌、D1 凭证或 `answer_rule_json`；
- `.env`、`.wrangler/state` 和临时发布包未进入部署源；
- API contract 与[阶段一验收规范](PHASE1_ACCEPTANCE.md)一致。

构建成功不等于功能通过。还必须在真实 D1/LLM 环境完成端到端验证。

## 8. Sites 公网发布

当前尚未完成首次公网发布，也没有可以用于验收的公网 URL；本节全部步骤仍是阶段一退出工作，不能因本地构建成功而跳过。

### 首次发布

1. 在 Sites 创建阶段 1 项目，选择公开部署前确认用户已经授权公网发布；
2. 将返回的 `project_id` 写入 `.openai/hosting.json`，保留 `d1: "DB"`、`r2: null`；
3. 在 Sites 运行环境配置真实 `LLM_*` 秘密/变量；不得写入源代码或 hosting JSON；
4. 提交已经完成第 7 节验证的精确源版本；
5. 使用 Sites 打包流程打包 `dist/`、hosting metadata 和 Drizzle migrations；
6. 保存版本并部署该精确构建；
7. 等待部署状态明确成功或失败，不根据“已提交”推断成功；
8. 记录部署 URL、构建版本、migration 结果和验收时间。

### 后续发布

- 复用已有 `project_id`，不要重复创建站点；
- 只有源代码、运行配置或 migration 变化时重新构建；
- schema 变化必须包含新的 migration；
- 运行值变化需记录变更人、原因和验证结果；
- 不把临时源凭证写入远程 URL 或持久 Git 配置。

## 9. 发布后冒烟

按顺序验证：

1. `GET /api/health`：D1 ready，LLM configured；
2. 新会话完成身份引导，刷新后从 D1 恢复；
3. `GET /api/catalog` 不返回 `answer_rule_json`；
4. 学生提交一次构造的数学作答，得到服务端规则结果和 D1 attempt ID；
5. 以不含个人信息的固定输入调用 `/api/ai/tutor`，确认真实 provider/model、结构化反馈和 `ai_runs.succeeded`；
6. 教师创建合成班级和一次性邀请码；在第二个隔离浏览器会话中以学生体验身份兑换并加入；
7. 教师发布任务，学生会话读取任务并提交；刷新两端后 assignment、attempt 和提交统计均从远端 D1 读回；
8. 学校总览显示同一合成空间的真实 D1 成员/任务/提交聚合、样本数和数据时间；
9. 无效/过期邀请码、自邀、无密钥/无效模型、429、超长输入、个人信息输入和 D1 异常不产生成功证据；
10. 390px 和键盘核心流程无阻断；
11. 页面持续显示匿名/合成 Demo 与 AI/合规边界；
12. 等待公网 cron 至少成功运行一次，核对过期会话、两天限流桶和 30 天最小审计清理结果。

冒烟失败时停止向用户宣布完成，进入第 12 节故障处理。

## 10. 监控与日常检查

阶段 1 最低检查项：

- `/api/health` 可用性；
- D1 请求错误率和 migration 状态；
- `ai_runs` 的 succeeded/failed/timed_out/refused 比例、provider/model、token 和时延；
- 429 数量和 `rate_limit_buckets` 增长；
- API 4xx/5xx，不记录完整输入正文；
- 会话过期和清理结果；
- 每日 LLM 用量/成本是否超过内部预算；
- 页面是否仍显示 AI 标识和数据禁止项。

不得把完整数学作答、AI 提示词、密钥、Cookie、邀请码、原始 IP 或内部答案规则写入通用日志。

## 11. 数据清理

- 匿名会话默认最多保留 24 小时；
- 会话过期后删除 `app_sessions`，按外键级联清理 profile、space、进度、attempt 和 AI 正文；
- 无正文且无法回溯个人的最低限度审计最多保留 30 天；
- 合成内容种子可保留，但必须有版本和 Demo 审核状态；
- Worker cron 每小时第 17 分钟清理过期会话、两天前限流桶和 30 天前最小审计；创建新会话时另做惰性补偿清理；
- 公网部署后必须验证 cron trigger 存在且至少成功运行一次，不能只根据源代码推断清理已生效；
- 每次清理记录数量、结果和错误，不复制被删正文；
- 清理实现和实际保留期限须与[阶段一数据字典](PHASE1_DATA_DICTIONARY.md)一致。

## 12. 故障处理

| 现象 | 首查 | 处理 | 禁止 |
|---|---|---|---|
| `/api/health` 503 | D1 binding、migration、Worker 错误 | 停止写入验收，恢复 binding/迁移后重测 | 切回静态数组冒充在线 |
| LLM not configured | 托管运行值是否存在 | 配置真实密钥和显式模型，再做契约测试 | 返回预写 AI 文本 |
| LLM 401/403/404 | Key、base URL、model、地区/账户权限 | 使用供应商允许且账户可访问的配置 | 规避地区或账户政策 |
| LLM 429 | 本平台桶、供应商配额 | 尊重 Retry-After，降低请求，核对成本 | 无限自动重试 |
| LLM timeout/5xx | provider、网络、20 秒超时 | 保留输入，记 failed/timed_out，允许用户稍后重试 | 写入掌握证据或假成功 |
| schema invalid | provider 模式和 prompt/schema | 记 invalid_output，修复契约后再发布 | 直接渲染未经验证原文 |
| 写入后刷新丢失 | API 是否成功、session Cookie、D1 环境 | 查 request/run/attempt ID，修复持久化 | 用 localStorage 补回并称成功 |
| 统计异常 | 合成空间作用域、查询、样本数 | 重算并显示证据不足/数据时间 | 随机或手填百分比 |
| 疑似个人信息 | 请求和 `ai_runs` 最小记录 | 停止处理、删除相关会话、审查过滤与日志 | 继续发送到模型 |

高风险事件（密钥泄露、跨会话访问、答案规则泄露、真实个人信息进入 D1/LLM）立即关闭相关入口、轮换密钥/令牌、保存最小审计并通知负责人。

## 13. 回滚

### 应用回滚

1. 确认上一版本与当前 D1 schema 兼容；
2. 通过 Sites 重新部署上一已验证版本；
3. 保持当前运行密钥，不把旧密钥写回源代码；
4. 重跑健康和三身份最低冒烟；
5. 记录回滚原因、版本和结果。

### 数据库回退

D1 migration 采用向前修复优先。不要通过删除库、覆盖 migration 或手工改生产行来伪造回滚。若新 schema 与旧应用不兼容：

1. 暂停相关写接口；
2. 确认目标为阶段 1 Demo D1；
3. 先导出/备份匿名合成数据和 migration 状态；
4. 发布兼容性修复 migration 或兼容应用版本；
5. 验证引用、行数、会话和 AI 运行状态；
6. 再恢复流量。

## 14. 密钥轮换

1. 在供应商创建新 Key 并限制用途/额度；
2. 在 Sites 更新 `LLM_API_KEY`；
3. 用固定合成数学输入完成真实调用；
4. 确认 `ai_runs` provider/model 正确且无 Key 泄露；
5. 撤销旧 Key；
6. 记录轮换时间、负责人和验证结果。

若怀疑泄露，先撤销旧 Key 和关闭 AI 入口，再调查；不要等待完整原因确认。

## 15. 阶段一交付与交接

发布后按[阶段一验收规范](PHASE1_ACCEPTANCE.md)生成证据包。只有全部 P0 通过、无模拟成功路径、数据范围仍为匿名/合成且用户审核后，才可宣布阶段 1 完成并继续顺延后的阶段。

当前交接结论为 **No-Go**：本地实现已就绪，但公网 URL、远端 D1 migration、真实凭据 LLM 成功记录和公网 cron 清理记录均缺失。

正式未成年人、学校数据、真实账号、收费或中国大陆正式运营均不属于本手册的授权范围，必须重新进行架构、安全、数据和合规 Go / No-Go。
