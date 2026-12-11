# 智胜高中 AI Web 工程说明

> **2026-10-20 当前本机 PDF 修复**：`1113` 额度不足已与限流区分，默认 PDF 使用 `pdf_text_layer → glm-4-flash-250414`。用户授权后原 7 页试卷真实解析成功：19 题、版本 1、提取得分 `92/150`，约 81 秒；原 Chrome 刷新后结果与文字层复核提醒保留。发送确认采用页面内 dialog，保留显式确认、取消和 Esc。最终 Node `284/284`，lint、build、Cron 与 D1 E2E 通过；所有题仍需人工校正，扫描 OCR 和生产门禁未解除。见[报告](../../reports/ocr-fix-2026-10-20.md)。

> **2026-08-28 最新权威检查点（覆盖下方同日及更早历史状态）**：正式迁移已到 `0063_grading_auxiliary_reference_leads.sql`，下一编号 `0064`。`GET/POST /api/g1-math/path` 与 G1 学生端 candidate demo 已接通，覆盖 5 主题、14 节点盘点、“继续新知识/先检查旧知识”、候选检测与高三桥接；审计为 `READY_FOR_CANDIDATE_DEMO`。14 节点内容仍待教师审核，所有响应保持候选、非正式课程和非掌握边界；`0063` 的评卷辅助资料强制非产品、非正式评分。
>
> 区域风格为 `SAFE_FALLBACK_ONLY`：生产可用官方精确映射 `0/31`，待审候选 `3/31`，合法公开逐题评分细则 `0/31`。最新 100,000 主体本机合成压测 runId `6e8d7ab5-0af3-45d1-b2cf-db9e1645becc`，吞吐 `2222.43 bundles/s`，数据库 `274.33 MiB`；这不是公网容量结论。公网仍受真实 Cloudflare D1/R2、OIDC、人工审核、版权/授权和正式证据阻断，OCR HTTP `429` / 智谱 `1305` 仍为 **NO-GO**。
>
> 最新全量 Node 测试为 `250 total / 249 pass / 0 fail / 1 Windows symlink capability skip`；真实本地页面已走通 3 个高一学习包、旧轮安全不可用提示和新轮冻结教学内容回看，未提交检测无答案泄漏，页面控制台无错误。它不替代真实 Provider 或生产环境验收。

> **2026-08-27 初始实现检查点（历史，当前以紧随其后的 2026-08-28 检查点为准）**：学生端现可选择“全国通用”或 31 个省级地区，并按 `地区 + 年份` 读取可追溯的卷型映射；没有地区时使用全国通用回退，有地区时也只有已批准的公开地区量规才可进入产品，当时 6 个评分 Profile 均为 `pending_review`，因此不会伪装成地方正式评分。学习记录已按每轮学习成包并支持进入轮次详情；个人成长 Agent 保存路径、下一步和证据边界。高三专项入口不再固定 110 分/80%：少于 3 个可比轮次时使用默认 `110 / 80%`，达到至少 3 轮后在 `105–120 / 75%–88%` 内自适应，并始终使用严格大于、逐专项冻结理由与证据、`formalMastery=false`。
>
> **2026-08-28 此前全国化与个性化最终检查点（历史，已被本文顶部最新检查点取代）**：正式迁移链当前到 `0060_grading_content_digest_binding.sql`，下一编号 `0061`。`0051–0060` 已建立学习轮次/成长、全国评分候选与比较 Agent、高三专项、生产主体与删除、专项主题缺口、全国调研 staging、隐私级联、跨租户一致性、只追加审核事件和内容摘要绑定。第 6 步审计仍为 `BLOCKED`，高一数学第 7 步保持 `PAUSED`；不能把已有高一图谱/页面写成已完成。
>
> 地方评分上下文只有在一手官方卷型、来源/关联/Profile 已人工批准，并且年级/学科/年份/卷型精确且唯一时才出现；任何不满足都回退全国通用，且始终 `formalScoring=false / humanReviewRequired=true`。Tutor 会从 analysis/plan/cycle/target 反查同一条服务端试卷链，客户端不能覆盖试卷的地区、年份和卷型。全国调研已有 31/31 个资料槽位、96 条候选、53 个唯一政府/官方 URL，但槽位含缺失/公开不可得；精确 2026 官方卷型候选仅 3/31，可公开逐题评分细则 0，产品批准 Profile 0。
>
> **2026-08-28 最终验证**：`npm.cmd run lint`、production build、Cron、full-stack D1 E2E 和本地 D1 `0054–0060` 应用均通过；Node `216 total / 215 pass / 0 fail / 1 Windows 符号链接能力跳过`。本轮没有新增可见浏览器人工验收；历史 OCR Provider 的 `provider_overloaded` NO-GO 未改变。权威差距快照见 [`reports/nationwide-personalization-gap-audit-2026-08-28.md`](../../reports/nationwide-personalization-gap-audit-2026-08-28.md)。

> **2026-08-12 补弱清单故障修复与全量验证**：paper `24` 的 `finding-3 / finding-8` 失败来自 matcher 未读取各 finding 已验证的 quote 与确认题干，不是题卡缺失。当前实现只在摘要无法唯一匹配时补充对应 finding 的受控证据上下文，并继续歧义即拒绝；真实本地 D1 回放为 19 条 confirmed 题、10 张 eligible Demo 卡、8/8 finding 唯一映射。前端草稿启动改为单次 cycle POST，服务端以一个 D1 batch 原子提交计划激活、两类审计、周期和顺序目标；失败后保留显式错误及“重新建立逐点补弱周期”按钮，既有 active/no-cycle 也可直接恢复。未新增 migration/seed，正式链仍到 `0050`。
>
> 最终命令 `npm.cmd test` 已通过：production build；Node `193 total / 192 pass / 0 fail / 1 Windows 软链接权限跳过`；Cron；full-stack D1 E2E。另行 `npm.cmd run lint` 通过。E2E 明确检查 unmatched 422 的零半状态回滚、draft 单请求原子提交、幂等读取与 active/no-cycle 恢复。打开 `http://127.0.0.1:8788/product/` 后，在原匿名会话进入“补弱清单”，刷新页面并点击一次“重新建立逐点补弱周期”；不需要重新解析或重新生成诊断报告。若当前服务不是 8788，请按下方本地启动命令重启后再刷新。

当前处于阶段 0.5 历史切片收尾与全国化/个性化新路线的资料门禁阶段。`public/product/index.html` 已开放全国地区选择、轮次档案和高三专项流程；但内容与真实 Provider 的纵向证据仍主要来自河南固定切片，不能据此宣称全国课程或地方评分已经完成。按 2026-08-10 用户测试要求，loopback 本机暂时使用 `unlimited_local`，公开 host 仍保留限流，Provider 与输出校验不变。考试基础库已进入本地 D1，但存在明确的待下载、公开不可得和待 OCR 缺口；完整阶段退出仍需浏览器/窄屏与真实学生样本质量验收。最新一次真实 OCR 验收状态见下方 2026-08-11 检查点，历史 PASS 不能覆盖当前 NO-GO。

> **2026-08-11 OCR 连通性与真实验收检查点**：最初页面显示的 `provider_unavailable` 已定位为启动网站的本地进程没有可用外网权限；从正常、允许访问外网的 PowerShell 重新启动 `127.0.0.1:8788` 后，同一份桌面批改版 PDF 已能到达智谱。随后真实 `accept:live prepare` 在约 52 秒后返回 HTTP `429` / `provider_overloaded`（智谱原始码 `1305`）。这表示智谱平台临时过载，不是学生答案、PDF、顶部“本地测试：不限制”额度或 token 不足。当前真实 OCR 纵向验收仍为 **NO-GO**；必须等待页面倒计时结束后由用户显式重试，不能写成 OCR 已通过。
>
> 本轮可见浏览器验收限定在用户现有 Chrome 匿名会话的试卷 `24`：刷新诊断页后，持久 `provider_unavailable` 失败卡和固定错误码仍在，全页仅有一个启用的“重新解析试卷”按钮。该结果只证明失败状态持久化与唯一显式重试链路可见可用，不是 OCR GO，也不等于完整浏览器、窄屏或键盘验收完成。
>
> Provider 错误冷却按归一化稳定码生效：即使上游 HTTP 状态不是 429，只要被安全归一化为限流/过载错误，前端仍进入冷却而不会立即重复提交。新建 `paper_extract` 失败审计保存净化后的 provider、model 和 stage；已有历史 `pending` 记录不回填，避免伪造历史归属。当前验证为 lint、production build、Cron 与 full-stack D1 E2E 通过；Node `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`，最终定向验证 `51/51`。

> **2026-08-11 详细教学内容更新**：固定切片的 10 张补弱卡已增加 7–9 步方法和至少 1 道含 5–7 步、自检、答案、陷阱的原创例题；30 道梯度练习、31 道混合综合题和 19 道完整卷题均增加逐步题后解析。页面在逐点练习提交后原地展开解析；综合题和整卷只在提交后显示，未提交题目接口不下发答案或解析。migration 当前到 `0050`、下一编号 `0051`；新增 10 条卡详情和 80 条解析详情均保存在 append-only sidecar，三类作答实例保存版本快照，旧题没有被改写。
>
> 当前验证：production build、lint、Cron 和 full-stack D1 E2E 通过；Node `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`。本地 D1 为 10 卡详情、80 解析详情（30+31+19）、最少 7 步方法、每卡至少 1 例、外键异常 0。所有内容继续是 `demo_only / platform_synthesis_draft`，不等于教师方法、正式课程、真题、预测卷、官方评分或正式掌握。

> **2026-08-11 两级测验更新**：逐点练习提交现在保持当前视口并原地显示结果。全部目标完成后先做混合综合测验；每个目标一题，任意目标组合至少含一道填空或解答等非单选题，题池允许时尽量覆盖四类题型。提交后同页直接生成 `19` 题、`150` 分完整结构演示卷。综合测验只提供反馈并解锁完整卷，不能创建下一轮或完成计划；完整卷提交后才按未满分内容卡回流，完整卷全对才结束 Demo。新增完整卷固定为 `8+3+3+5` 题型结构，解答题使用训练性分步响应和 Demo 评分点。
>
> migration 当前到 `0050`，下一编号 `0051`。当前共有 10 张 Demo 卡、10 条详细卡片 sidecar、30 道梯度练习、31 道独立综合测验题、19 道完整卷题目和对应 80 条逐题解析。最终验证为 Node `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`、Cron 与 full-stack D1 E2E 通过；1,023 种非空卡片组合全部保证至少一道非单选题。新增内容全部是 `demo_only / platform_synthesis_draft`，不是高考真题、预测卷、官方评分规则或完整正式题库；教师方法与三 Agent 待审内容仍未接入学生流。

> **2026-08-10 高三数学补弱 v2 当前检查点**：当前产品仍只验收 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。补弱清单逐条读取已校验 `analysis.findings` 及其题目证据；激活后服务端只开放当前薄弱点，并依次返回知识讲解、方法步骤、常见错误和易/中/高考三层练习。三层全部尝试后，本机 Demo 才允许写入 `demo_mastered`；无论正误，该状态只表示演示流程完成，不是正式掌握、成绩预测或已审核课程。
>
> 全部薄弱点完成后，综合验证从与梯度练习分离的独立测评题池为每个目标随机抽题；提交后仅错题目标进入下一轮，全部正确则结束当前计划并允许上传下一份试卷。当前有 10 张 `demo_only / platform_synthesis_draft` 卡、30 道梯度练习和 20 道独立综合题；当前 `92/150` 样卷的 8 个薄弱点均可唯一匹配，但这不是完整高三数学知识库、正式题库或正式评卷内容。教师方法、三 Agent canary 与所有 `pending_review / internal_preview` 候选未进入学生卡片、计划、公开目录或 Tutor。
>
> migration 当前到 `0048`，下一编号 `0049`。正式化前 P2：未见题变体、跨轮次已曝光题排除，以及版本 CAS 与后续多表写入的事务收口。最新工程基线为 production build 通过、Node `176 total / 175 pass / 0 fail / 1 个 Windows 软链接权限跳过`、Cron 通过、full-stack D1 E2E 通过。浏览器插件接管 localhost 被安全策略自动拒绝，本轮未完成真实浏览器实测，不能写成浏览器验收通过。

完整产品范围见根目录[阶段 0.5 本地 MVP](../../docs/STAGE_0_5_LOCAL_MVP.md)和[发展路线图](../../docs/ROADMAP.md)。

## 目录

- `public/product/index.html`：固定切片真实学生端与其他切片扩展原型；
- `app/page.tsx`：全栈根入口；
- `app/api/`：匿名体验、试卷、解析/分析、计划、学习记录、练习和 AI API；
- `app/api/foundation/sources/route.ts`：考试基础资料覆盖、来源、实体、卷种与强基分省值查询；
- `db/schema.ts`：D1 schema；
- `drizzle/`：migration；
- `lib/session.ts`：匿名 HttpOnly 会话；
- `lib/llm/`：真实 LLM 网关与结构化响应验证；
- `worker/`：Cloudflare Worker；
- `tests/`、`scripts/`：构建、迁移和纵向测试。

## 当前产品边界

全国地区选择和卷型上下文已经进入学生端，但正式内容、真实试卷链和 Provider 验收仍只有历史 `高三 / 普通高考 / 数学 / 河南` 切片提供较完整证据；其他地区必须显示通用回退或资料不足，不得沿用河南规则。高一、高二、其他赛道和学科仍是扩展原型。模型未配置时 AI 输入禁用；`/api/health` 显示 configured 只代表变量齐全，不代表凭据或真实调用已经验证。

不能通过双击 HTML 使用完整产品。真实 MVP 必须通过本地 HTTP 服务运行，以便使用同源 API、HttpOnly Cookie、D1、R2 和服务端 LLM。

当前前端静态路线共 302 个大节点，其中 27 个有专门编写的小点，另 275 个使用通用小点回退。它们证明路线结构和展开交互存在，不代表全部课程正文、题库、评分点或 D1 发布内容已经填充。

## 本地运行

日常开发和直接查看当前代码：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd run dev -- --hostname 127.0.0.1 --port 8788
```

生产构建快照预览：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd ci
npm.cmd run build
npm.cmd run start -- --ip 127.0.0.1 --port 8788
```

首次或干净环境必须先安装锁定依赖；`dist` 不提交到仓库，生产快照在代码更新后必须重新构建。`dev` 和 `start` 启动器都会自动应用本地 D1 migration；`npm.cmd run db:migrate:local` 只用于显式预处理。依赖已存在且锁文件未变化时可跳过 `npm.cmd ci`。

等待 `Ready` 后打开 `http://127.0.0.1:8788/`。`localhost` 与 `127.0.0.1` 都是本机地址；固定 `--port 8788` 可避免自动选用其他端口。必须保持终端运行。

启动时的 `Missing required secrets` 警告不影响基础数据库查询和普通页面；它表示对应兼容变量或 AI 配置尚未提供。真实试卷解析、分析和 AI 助教仍必须使用有效的本机服务端密钥，不能用静态结果降级冒充成功。

### OCR / LLM 本地故障排查与真实验收

2026-10-20 最新 PDF 配置为 `PAPER_PDF_INPUT_MODE=pdf_text_layer`：使用锁定的 `unpdf@1.9.1` 在服务端读取每一页文字，再由文本模型结构化转录。任何一页无可用文字、文件损坏或超过页数/文字预算时明确失败，不截断或悄悄丢页。图形、特殊公式和手写批注可能无法进入文字层，页面会显示持久复核提醒，必须对照原件补齐后人工确认。本模式下不自动降级到付费 OCR；原接口完整保留，只有管理员确认账户有可用资源后才手动改回 `zhipu_layout_ocr`。用户已明确授权，原 7 页试卷经此路径成功提取 19 题；这仍不替代逐题人工核对。

2026-10-20 晚间已修复文本调用：最终模型为同一账户的 `glm-4-flash-250414`，原 4.7 编码保留为注释回退。助教现在发送完整 Schema，并明确区分 Schema 约束与结果数据；旧模型不发送不支持的 thinking 参数。页面真实助教和合成确认题目的真实分析 HTTP 路由均成功，后者返回 `201 / succeeded`，一次请求、2 个有效引用、总分 `7/10`。最终 Node `276/276`、lint、build、Cron 和 D1 E2E 通过；详见[修复报告](../../reports/llm-fix-2026-10-20.md)。

下午首次核查曾得到 HTTP `429 / 1302` 和 `429 / provider_overloaded`，证据继续保留在[历史核查报告](../../reports/llm-call-check-2026-10-20.md)。本次文本成功不覆盖 PDF/图片 OCR 或用户原试卷的完整纵向验收。健康接口 `ready / configured` 仍只表示基础设施及配置；新匿名会话仍会执行既有 24 小时过期清理，核查前应保留所需诊断快照。

`GET /api/health` 中 `paperVision configured` 只说明变量已经读取，不会探测当前进程能否访问智谱。遇到试卷解析失败时先按稳定错误码区分：

| 页面/报告错误 | 含义与处理 |
|---|---|
| `provider_quota_exhausted`（智谱 `1113`，上游可能同时返回 HTTP `429`） | 余额或资源包不足；本地公开为 `503`，不提供 `Retry-After`，不自动重试。等待倒计时不能恢复；检查账户资源，或使用已验证的带文字层 PDF 路径。 |
| `pdf_text_layer_unavailable` | 至少一页文字层不可用、文件损坏或加密；原件保留。扫描件可上传清晰页面图片，但仍需视觉模型可用；或由管理员配置有资源的 OCR。 |
| `provider_unavailable` | 本地服务进程无法连接 Provider。若密钥和配置存在，常见原因是进程运行在无外网或受限沙箱中；停止该进程，在允许访问外网的普通 PowerShell 中重新执行本节的 `npm.cmd run dev` 命令，再显式重试。只点“刷新状态”不会重新发起 OCR。 |
| `provider_account_rate_limit`（HTTP `429` / 智谱 `1302`） | 当前账户触发上游调用速率限制。本站本地不限次不能解除它；检查智谱账户限制状态，按冷却提示等待后显式重试。不要并发提交或通过清除本地计数反复调用。 |
| `provider_rate_limit` | 上游返回其他 HTTP `429`，现有响应未提供可归类为账户限流或平台过载的业务码；不能单凭此码认定为 `1302` 或 `1305`。 |
| `provider_overloaded`（本次为 HTTP `429` / 智谱 `1305`） | 请求已经到达智谱，但平台当前过载。按页面倒计时等待后显式重试；这不是答案内容、PDF 文件、本地不限次额度或 token 额度问题。不要通过循环刷新或并发提交绕过冷却。 |

使用桌面批改版做当前真实 `prepare` 验收：

```powershell
cd "D:\PhD\AI教育\apps\web"
$TestPaper = Join-Path ([Environment]::GetFolderPath("Desktop")) "2026全国一卷数学模拟卷_测试答卷_批改版.pdf"
npm.cmd run accept:live -- prepare --base-url http://127.0.0.1:8788 --file "$TestPaper" --privacy-accepted --title "2026全国一卷数学模拟卷 OCR 网络修复验收" --exam-year 2026 --paper-type "校内高考模拟卷"
```

只有文件已去标识化时才能使用 `--privacy-accepted`。`NEEDS_HUMAN_CONFIRMATION` 才表示真实 OCR 已完成并进入人工核对；`NO_GO`、`paper_extract_failed`、HTTP 429 或任何稳定错误码都不能记为通过。2026-08-11 当前批改版 PDF 的实跑结果是 HTTP 429 / `provider_overloaded`，因此仍是 NO-GO。

## 当前可复用后端

| 路由 | 当前用途 |
|---|---|
| `GET /api/health` | D1、R2 与 LLM 配置状态；LLM configured 不等于已真实验证 |
| `GET/PATCH/DELETE /api/demo/state` | 匿名 profile 与体验上下文 |
| `GET /api/catalog` | 已发布数学节点/单元/题目样板 |
| `POST /api/practice/attempts` | 服务端规则判题与作答记录 |
| `GET /api/ai/quota` | 固定只读的当前匿名会话 `paper.analysis` 本地尝试快照；重复读取不扣次数 |
| `POST /api/ai/tutor` | 真实文字 LLM、限流和运行追踪 |
| `GET/POST /api/papers` | 当前会话的试卷列表与安全 multipart 上传 |
| `GET/DELETE /api/papers/:id` | 试卷、解析/分析/计划聚合读取与完整删除 |
| `GET /api/papers/:id/assets/:assetId` | 所有者限定的私有 R2 文件读取 |
| `GET/POST/PATCH /api/papers/:id/extract` | 真实视觉解析、人工校正和版本确认 |
| `GET/POST /api/papers/:id/analysis` | 确认版本上的真实证据分析 |
| `GET/POST/PATCH /api/study-plans` 等 | 计划生成、编辑、启动与完成证据 |
| `GET/POST /api/remediation/cycles`、`GET /api/remediation/cycles/:id` | 从 analysis findings 建立/恢复逐点补弱周期与锁定队列 |
| `POST /api/remediation/targets/:id/attempts`、`.../mastery` | 服务端判定易中高练习；仅 Demo 完成策略解锁下一点 |
| `POST /api/remediation/cycles/:id/mocks`、`POST /api/remediation/mocks/:id/submissions` | 每目标一题的混合综合测验；提交只判卷并生成完整卷，不结束周期 |
| `POST /api/remediation/full-exams/:id/submissions` | 提交 19 题、150 分完整结构卷；按未满分内容卡进入下一轮或结束 Demo |
| `GET /api/learning-records` | 当前会话的持久化学习时间线与最近 100 个轮次包；返回 `nextRoundCursor` |
| `GET /api/learning-records?beforeRound=...` | 按安全游标继续加载更早轮次；第 101 轮以前仍可从页面发现 |
| `GET /api/learning-records?roundId=...` | 当前会话按轮次成包的冻结详情与事件历史；覆盖套题、专项和高一候选内容，未提交不返回答案，禁止跨会话读取 |
| `GET /api/exam-context` | 全国通用或 31 地区的年份/卷型上下文；证据不足时显式回退 |
| `GET /api/grading-context` | 只读已批准评分 Profile；当前候选资料不会进入正式评分 |
| `GET/POST /api/growth/profile` | 当前会话成长路径、下一步与自适应阈值证据快照 |
| `GET/POST /api/specialization` | 高三专项选择、服务端题目快照与判分；阈值逐 program 冻结 |
| `GET /api/foundation/sources` | 可按 `region/track/type/year/yearFrom/yearTo` 查询；区分覆盖、链接证据、实体文件、卷种映射和强基真实分省值 |
| `GET /api/internal/methodology/analysis-candidates` | 默认关闭且需认证的候选方法人工审阅；只读 `internal_preview`，不代表批准或推荐 |
| `GET/POST /api/spaces` 等 | 后续教师/学校阶段可复用的合成组织 API |

内部方法论审阅页面为 `/internal/methodology-preview`，默认返回 404。仅在本机 `.env.local` 显式设置 `METHODOLOGY_INTERNAL_REVIEW_ENABLED=1` 后启用，并二选一配置：受信部署认证头加 `METHODOLOGY_INTERNAL_REVIEWER_EMAILS` 白名单，或至少 48 字符且具有足够字符多样性的 `METHODOLOGY_INTERNAL_REVIEW_TOKEN`。不要在可伪造认证头的服务器上启用 `METHODOLOGY_INTERNAL_TRUST_AUTH_HEADERS=1`；token 只能通过 `Authorization: Bearer ...` 发送，不得放进 URL、文档、客户端变量或浏览器存储。页面/API 均为 `no-store`、`noindex`，且只显示 `product_gate_status=internal_preview` 的人工审核候选。

现有 `/api/ai/tutor` 只支持短文本和固定审核数学上下文，不是试卷视觉分析接口。

## 考试基础资料导入与查询

正式版迁移链当前到 `0063`：`0016–0045` 建立并加固平台分类、考试资料、方法论、九科图谱、三 Agent 分析账本和证据/产品双门禁；`0046–0050` 建立历史河南 Demo 的逐点补弱、独立测评、完整结构卷和详细解析；`0051` 建立学习轮次包、事件与个人成长档案；`0052` 建立全国/地区公开评分资料、审批门禁、比较 Agent 账本和缺口表；`0053` 建立带自适应阈值快照的高三专项 program、主题和服务端测评；`0054` 建立 provider 范围伪名主体、会话归属和删除生命周期；`0055` 建立专项主题缺口 Agent 账本；`0056` 建立全国官方资料候选 staging；`0057` 补齐按主体删除的级联链；`0058` 加固专项跨租户归属；`0059` 建立不可变内容和只追加人工审核事件；`0060` 把审核决定绑定到不可替换的 SHA-256 内容摘要并以最新决定为准；`0061` 建立专项主题内容覆盖与缺口队列；`0062` 建立高一数学候选 program、盘点、轮次、冻结检测与 Agent 证据链；`0063` 建立只供研究、不可进入产品或正式评分的评卷辅助资料线索与地区映射。下一正式迁移编号为 `0064`。独立 `test` 副本仍停在 `0015`，同步前不要在测试副本生成冲突迁移。

当前审计快照：

- 8,667 条采集记录、10,323 条不可变采集版本、478 条来源文档；
- 223 个唯一实体文件、228 条记录—实体关联，共 594,826,336 字节；
- 竞赛 136 个实体、高考 57 个实体、强基 30 个实体；
- 正式本地 D1 与干净 migration + import 重建现在都为 597 条当前规范高考卷种地区映射，其中 441 条已核验、156 条显式未决；`0044_reconcile_legacy_exam_assignment_seeds.sql` 已消除原 628 对 597 的 31 行历史 seed 漂移；
- 7,472 个预期资料槽：竞赛 377、高考 2,415、强基 4,680；
- 8,364 条强基分省状态，其中 143 条为官方 PDF 实值、68 条为一手官方网页实值、8,153 条为“入口已核验但数值未完整公开”的状态观察；
- 114 个图片实体仍为 `ocr_required`，包括 98 张竞赛来源图和 16 张高考考纲局部预览页。

`verified_link`、`unavailable` 和占位状态不能计作实体文件或真实分数。高考 57 个实体目前不含完整高考试卷、答案或逐题评分细则；2015—2016 的 16 张考纲图片只是局部预览，2 个 `official_analysis_sample` 也只是样张。

从本目录运行：

```powershell
npm.cmd run foundation:audit
npm.cmd run foundation:collect -- --private-archive
npm.cmd run foundation:extract
npm.cmd run foundation:import
npm.cmd run foundation:stats
```

详细口径见根目录[`data/foundation/README.md`](../../data/foundation/README.md)和[`docs/FOUNDATION_EXAM_CORPUS.md`](../../docs/FOUNDATION_EXAM_CORPUS.md)。统计以 `reports/foundation/database-statistics.json` 和 `reports/foundation/acquisition-audit.json` 的生成时间戳为准。

## 阶段 0.5 当前进度

2026-08-11 当前链路为“试卷中心 → 诊断报告 → 补弱清单 → 逐点学习 → 混合题型综合测验 → 19 题完整结构卷”。清单直接由 `analysis.findings` 与 evidence refs 生成；每个 finding 保持独立目标，不按概括性 `nextSteps` 合并。服务端维护当前/锁定/`demo_mastered` 状态，刷新不能越级；练习答案由服务端判定，前端不持有标准答案。第一关从独立题池按目标抽题且保证不全为单选，提交后只生成完整卷；第二关完整卷提交后才按未满分内容卡创建下一周期或结束 Demo。

这仍是本地演示闭环：10 张卡、30 道梯度练习、31 道独立综合题和 19 道完整卷题只覆盖当前示例 finding 类型；`demo_mastered` 或完整卷全对都不构成正式掌握。教师方法候选保持隔离。正式化前还要生成题目变体、记录并排除全部已曝光题目，以及关闭 CAS 后续写入仍可能跨事务的窗口。

2026-08-10 已在固定切片 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷` 的产品顶部增加“诊断报告尝试额度”状态条。按当前测试决定，loopback 本机返回 `unlimited_local` 并显示“本地测试：不限制”；公开 host 的受限模式仍为每分钟 `2` 次、每个北京时间自然日 `10` 次。Provider 过载/账户限制、超时、结构与证据校验不被绕过。固定只读 `GET /api/ai/quota` 支持页面加载、聚焦或人工刷新，多次读取不扣次数且不会触发模型；既有额度桶不删除，本次更新没有 D1 migration。

2026-08-10 最新真实 `26.4` 失败已定位为 `duplicate_key`，不是额度或 token：模型两轮均正常完成，但修复候选重复了内部分析 key。新的 Provider 边界按数组位置强制 `strength-n / finding-n / step-n`，Schema、首轮提示和 repair 同步 `sourceFindingKeys`；通用历史报告校验保持兼容，系统不改写模型候选。相同 19 条 confirmed 数据的隔离真实复验 run `f18befb0-27ae-4954-8eda-25c9f145bb8a` 一次请求成功，生成 `92/150`、4/8/4 条结构和 18 条完整证据引用。

2026-08-10 已修复诊断结果可见性、结构化输出和上游过载三条链路。页面持续显示 `analysis_failed`、固定公开错误码和唯一重试入口；成功时定位报告。模型输出使用唯一 JSON 对象提取，必须先以 `null` 提供两个必填总分并通过完整契约，之后才由服务端写入权威值；系统不改写 key、sourceFindingKeys、itemId、题号、证据字段或连续原文，优点/问题/建议限制为 0–4/1–8/1–4。分析与修复共享 `PAPER_ANALYSIS_TOTAL_TIMEOUT_MS`（默认 180 秒）和最多 3 次真实 HTTP 请求：正常首次返回无效结构时保留一次严格修复；若连续发生平台过载，首轮可软借用第三次请求，第三次结果仍无效时直接安全失败，不再超预算修复。Provider 边界明确区分 `1302 → provider_account_rate_limit`、`1305 → provider_overloaded` 和其他 429 → `provider_rate_limit`；只有 1305 退避重试，未知或恶意码折叠为 `provider_error`。失败审计只保存固定公开码、稳定原因码、净化身份和实际计数。前端冷却按 paper id 隔离，当前标签页刷新后保留服务端截止时间；额度耗尽、短时额度或共享网络受限也会统一禁用所有诊断入口，倒计时和额度刷新均不会自动 POST。顺序 key 契约修复后，已使用相同 19 条 confirmed 数据完成一次真实 provider 复验并成功生成报告。

阶段 0.5 当前实现候选包含：

- R2 binding 与文件存储 helper；
- `paper_cases`、`paper_assets`、`paper_items`、`paper_analyses`；
- `study_plans`、`study_plan_items`；
- `remediation_cycles`、`remediation_targets`、尝试、内容卡、梯度练习、独立测评题、综合卷与提交记录；
- 试卷上传、私有读取和删除 API；
- D1/R2 纵向测试、过期清理和完整删除。

历史 v1 已通过有效本机凭据、去标识化合成 PDF/PNG 真实提取，以及人工确认后的分析—计划—练习—再测—档案—上下文助教—持久化回读。当前 v2 的 build、Node、Cron 与 full-stack D1 E2E 已通过；浏览器插件因安全策略拒绝接管 localhost，仍需真实浏览器全流程、窄屏/键盘可用性和一份去标识化真实学生作答样卷的产品质量验收。

## LLM 配置

阶段 0.5 沿用封存版的智谱 provider 与 Base URL：`https://open.bigmodel.cn/api/paas/v4`。用户已通过隐藏输入脚本在本机 `apps/web/.env.local` 配置有效密钥；不要把真实密钥发到聊天、写进文档或提交到仓库。

当前模型链：

| 能力 | 智谱模型/接口 |
|---|---|
| AI 助教与文本结构化分析 | 当前 `glm-4-flash-250414`；原 `glm-4.7-flash` 保留注释回退 |
| JPG/PNG 视觉解析 | `glm-4.6v-flash`；当前仍观察到平台过载，`pdf_text_layer` 配置下不会自动调用付费 OCR |
| 带文字层 PDF 解析 | `unpdf` 本地逐页读取 → `glm-4-flash-250414`；待人工校正 |
| 原 PDF 文档 OCR（可手动恢复） | `PAPER_PDF_INPUT_MODE=zhipu_layout_ocr`，`glm-ocr / POST /layout_parsing`；当前账户 `1113`，尚未恢复 |

### 智谱请求加固

- 模型请求不发送 `paper.title` 或用户上传时的原始文件名，只发送完成解析所需的最小材料与内部引用；
- 用户点击解析前，前端必须取得“材料已去标识化且将发送给智谱”的明确确认；
- OCR 单次返回文本上限和整次解析累计 OCR 文本上限默认均为 `90000` 字符；
- 一整份试卷解析从开始到结束的总时限默认是 `180000 ms`（180 秒），不是每个文件各自无限续时；
- 提取、分析和 AI 助教三个入口均有独立的服务端限流；分钟与每日额度分别使用固定公开码，按北京时间窗口返回真实 `retryAfterSeconds` 与 `Retry-After`；
- 顶部“诊断报告尝试额度”在 loopback 本机明确显示 `unlimited_local / 本地测试：不限制`；公开 host 仍显示当前匿名会话的 `paper.analysis` 本地计数（`2/分钟`、`10/北京时间自然日`），且两种状态都不代表智谱账户余额；
- 仅对归一化后的 `provider_overloaded` 执行最多两次、受总请求预算、超时和 deadline 约束的带抖动退避；尊重 provider `Retry-After`，超过 1 小时的提示不自动重试，账户限额、欠费、权限或未分类错误不重试；
- 分析页把 429/过载冷却作为 `paper.analysis` 动作级状态，刷新和切换试卷均不能绕过；倒计时只解禁按钮，不会自动调用模型；
- 试卷提取与分析使用 6 分钟 D1 运行租约和 `activeRunId` 所有权校验；中断任务可超时接管，旧请求不能迟到写回；
- 智谱 Chat Completions 不接受项目侧 `json_schema` override；检测到该 override 时在本地拒绝请求，不继续发往智谱；
- 网络失败、认证失败、超时、限流或无效响应使用稳定错误状态失败关闭，不创建伪造的成功记录；
- `/api/health` 只检查本地配置是否存在。模型能否真实调用，仍必须用有效密钥和去标识化图片/PDF样本完成纵向验收。

密钥只存在服务端私有环境：

| 变量 | 说明 |
|---|---|
| `LLM_API_KEY` | 服务端密钥；也兼容 `OPENAI_API_KEY` |
| `LLM_API_MODE` | `responses` 或经验证的 `chat_completions` |
| `LLM_BASE_URL` | 模型服务地址 |
| `LLM_MODEL` | 实际可用模型 ID |
| `LLM_PROVIDER_LABEL` | 运行记录中的提供方 |
| `LLM_RATE_LIMIT_SALT` | 限流哈希秘密 |

试卷视觉和 OCR 模型变量已经在 `.env.example` 中列出。优先使用已有、被 Git 忽略的 `.env.local`；若缺失再从 `.env.example` 复制。启动脚本会读取它，系统环境变量优先于文件值。通常只需补入 `LLM_API_KEY`，试卷链复用同一服务端凭据；不要把真实密钥写入 `.env.example`、HTML、文档或仓库。

本机密钥已有真实文本调用通过的历史证据；历史去标识化 PDF 和 PNG 也曾完成真实上传、模型提取与 D1 写入。2026-07-25 的旧版练习/再测 `continue` 纵向 `PASS` 保留为历史 v1 证据，不替代当前补弱 v2 的真实浏览器人工验收，也不覆盖 2026-08-11 批改版 PDF 因智谱 1305 平台过载得到的 NO-GO。无密钥、超时、限流、上游失败或无法验证的响应仍会失败关闭，不产生模拟结果。

## 10 万用户本机合成验证

`0054` 把身份主体与浏览器会话分开：外部身份只允许保存带服务端密钥的 provider 范围伪名摘要，禁止直接保存明文或对手机号、邮箱、账号做可枚举的普通哈希；一个主体可拥有多个会话，匿名 Demo 仍是一会话一主体。`DELETE /api/data-rights/erase` 只从当前已认证会话反查自己的主体，删除该主体所有会话、学习数据、试卷对象和限流记录，并把原 provider 与摘要替换为不可关联的随机墓碑；删除后仅保留不含学习内容和外部身份关联键的最小化 append-only 生命周期证据。

2026-08-28 本机合成 v2 使用当前 64 个迁移执行 100,000 个不同主体；最终 runId 为 `74ae10f9-070f-4fc0-a00c-e58bc8aa80ac`，migration SHA-256 为 `e28c78afb713fc002c847fa21397e93cbba65cbbf19969cc59fad03bd276c8a0`。结果为：273.98 MiB；插入 48.382 秒、2,066.89 个主体包/秒；学习会话/轮次/成长查询 P95 分别为 0.075/0.059/0.056 ms；删除 100 个主体后业务、token 限流桶和 session-id 限流桶残留均为 0，随机不可关联墓碑 100；SQLite `integrity_check=ok` 且外键违规 0。

这只证明当前本机 SQLite 合成机制与删除链，`localSynthetic=true / externalProduction=false`。内容、教师/教研、地区/评分资料与权利及真实 Provider 门禁先完成；最后的公网生产阶段才在真实 Cloudflare D1/R2 环境完成身份/OIDC、100,000 个不同合成主体的并发/配额、备份删除传播、未成年人同意与隐私、真实 SLO/成本和监控告警验收。不能写成“已支持 10 万生产用户”，也不得采集 10 万名真人压测。

复现命令：

```powershell
npm.cmd run production:verify:100k
```

证据见根目录[`reports/production-readiness/README.md`](../../reports/production-readiness/README.md)。这些结果只证明当前机器上的合成 SQLite/D1 兼容模式完整性，不代表真实 OAuth/OIDC、Cloudflare D1 配额与并发、真实成本/SLO、云端备份删除传播、R2 实网或未成年人隐私法律审核已经完成。

## 质量检查

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd test
```

当前工程基线：lint、production build、Cron D1/R2 清理与 full-stack D1 E2E 通过；Node 自动化 `250 total / 249 pass / 0 fail / 1 Windows 符号链接能力跳过`；正式迁移链已验证到 `0063`。真实本地页面已验证 3 个高一学习包、旧轮安全不可用提示、新轮冻结教学内容和未提交答案隐藏，控制台无错误；这仍不是 OCR 或全产品浏览器 GO。阶段退出前仍需真实 Provider 成功、完整产品浏览器流程、键盘/窄屏和真实学生样本质量判断。

考试基础库另外通过 8 项定向契约、每日合并和导入测试、TypeScript/ESLint 和生产构建；统一采集审计为 0 错误、114 条待 OCR 警告（98 张竞赛来源图、16 张高考考纲局部预览）。后续任何采集、OCR 或映射变化都必须重新执行 `foundation:audit`、`foundation:import` 和 `foundation:stats`。

## 安全边界

- 只接受规定的 JPG、PNG、PDF，并验证 MIME、魔数、大小、页数和配额；
- 文件使用随机私有对象键，不公开原文件名；
- D1 保存元数据，R2 保存文件；
- D1/R2 在阶段 0.5 为本地私有存储；只有用户主动触发解析、分析或 AI 功能时，对应图片、PDF/OCR 内容或受控上下文才发送给智谱，因此模型推理不是完全离线；
- 所有写入验证同源、会话所有权和状态机；
- 不把真实学生身份信息发送给模型；
- 所有派生数据与原文件支持完整删除；
- 不用静态内容冒充模型或数据库成功。
# 2026-12-10 补弱清单到逐点学习失败修复

本地故障来自当前试卷的“空间向量/法向量夹角” finding 没有阶段 0.5 演示卡；另一个指数不等式参数边界 finding 的锚点也未覆盖 `e^x` 证据。新增 `0067_spatial_vector_angle_remediation.sql`，增加 1 张 `demo_only` 原创演示卡及易/中/高 3 道练习；`0068_spatial_vector_angle_details.sql` 追加卡片与练习的逐步解析。匹配器新增经确认题目证据的锚点，没有放宽无证据 finding 的拒绝规则。本地 D1 已应用 `0067` 和 `0068`，健康接口返回 ready；补弱合同及内容注册表定向测试 7/7 通过，TypeScript/ESLint 通过。新增内容仅为平台合成演示材料，需教研审阅，不构成正式掌握认定。

# 2026-12-11 综合测试生成失败修复

复现发现 `/api/remediation/cycles/:id/mocks` 对新加入的空间向量卡返回 `409`：卡片原先只有梯度练习，没有 `independent_comprehensive` 测评题，系统按设计拒绝复用做过的练习题。新增 `0069_spatial_vector_comprehensive_assessment.sql`，追加一题含客观评分规则的独立解答题和逐步解析；本地迁移已成功应用。页面再次点击“生成本轮综合测验”后成功显示覆盖 8 个薄弱点的混合试卷，共 3 类题型。内容仍是 `demo_only` 平台合成材料。补弱与注册表定向测试 7/7 通过。

