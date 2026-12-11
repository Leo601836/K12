# 高中三赛道智能教与学系统

**语言 / Language：** [简体中文](#中文) | [English](#english)

<details open>
<summary id="中文">简体中文</summary>

# 高中三赛道智能教与学系统

> **最新项目说明（2026-12-11）**：本仓库包含面向中国 K–12、重点服务高中与高考的 AI 教与学平台源码、数据合同、迁移、测试和项目文档。当前可运行的是本地阶段 0.5 验证版；不要把它描述成已通过生产验收的公网教育服务。最近完成补弱清单到逐点学习的空间向量匹配修复，以及综合测评题池补齐；新卡、练习、测评均为 `demo_only` 平台合成内容。测试用匿名本机会话与本地 D1/R2，不包含真实学生账号或真实试卷文件。

## 快速启动

1. 安装 Node.js `22.13+`。
2. 在 `apps/web/` 复制 `.env.example` 为本机 `.env.local`，仅在本机配置所需模型密钥；不要提交 `.env.local`、`.dev.vars` 或真实用户数据。
3. 在 `apps/web/` 执行 `npm ci`，再执行 `npm run dev -- --host 127.0.0.1 --port 8788`。
4. 保持终端运行，浏览器打开 <http://127.0.0.1:8788/product/>。本地迁移会由启动脚本自动应用。

建议提交前检查：在 `apps/web/` 执行 `npm run lint`、`npm run build` 和 `npm test`。真实模型验收、正式题库教研审核、地区评分依据和公网生产门禁仍须独立完成。

公开仓库不包含本机 `.env.local`、密钥、D1/R2 数据库、Wrangler 状态、日志、缓存或备份；上传前应再次核对 Git 忽略状态。

> **2026-11-01 0.4.0独立云授权修复完成**：已在用户选择的Supabase Yang LI组织部署独立授权服务，新加坡区域实际报价0美元/月。保留11条原许可、4个设备绑定、15条防重放记录和原截止时间，兼容原P24/S24且不转发旧Sites访问凭据。本机原发码菜单已切到新服务；用户已确认中国无VPN环境下，补丁后授权成功、安装依赖并保持终端运行后高三页面正常显示。21项真实云协议、28项诊断、16项完整运行、15项源码HTTP及依赖预检通过，安全检查无告警。完整45文件及16文件累计补丁已上传main提交`8c09a33`，远端大小和SHA-256全匹配，保留最新目录删除提交30f1d68及原根README。核心加密包、产权标记、70份原迁移不变，真实密钥不进GitHub，额外核心源码密钥不进云授权。新增一键启动处理首次缺少依赖。见[迁移与交付报告](reports/supabase-license-migration-2026-11-01.md)、[本机发码](docs/OWNER_LICENSE_ISSUANCE.md)和[最新交接](HANDOFF.md)。

> **2026-11-01 授权启动排查与完整重传检查点**：已按用户追加要求将0.3.1完整发行目录与10文件诊断补丁重新上传至原私有GitHub的AI-Education/，提交`c84cc9e`；远端35文件大小与SHA-256全部一致，保留删除提交0844c09和根README。修正“保存许可”提示，区分入口403、许可异常、版本与设备限制，新增不占用设备名额、不取得解密密钥的脱敏诊断工具。21项诊断、31项协议、8项配置和正式HTTPS授权后的16项完整运行检查通过；独立测试许可已吊销，对方许可未绑定或延期。产品/源码加密包及额外核心源码加密保持原样，真实密钥和私人码未上传。**受影响使用者在中国无VPN、电脑已关闭，未取得其响应正文，故障原因和中国直连仍待该电脑复测，不能据此宣告403已解决。** 见[排查与上传报告](reports/license-startup-403-2026-11-01.md)和[最新交接](HANDOFF.md)。

> **2026-10-31 双组人工许可交付检查点**：已按用户最终选择取消跨仓库链接、保留完整本机运行并接受逆向可能。0.3.0把产品P24与非核心源码S24分开签发，从所有者生成登记时起固定24小时，到期必须重新发码，不能自动续期。新版私有授权服务已部署，GitHub提交`31956b8`的31个远端文件归档SHA-256全部一致；保留用户删除旧目录的历史，原根README不改。109个加密产品文件、10个获准源码文件、96个额外加密的核心源码文件、产权说明和来源指纹已交付。31项协议、12项加密、8项配置、本地/正式16项产品自检、15项源码HTTP、原全栈D1及真实到期/浏览器验证通过；151张表数据保留，无真实模型调用。私密密钥、私人许可码和用户数据未上传，核心源码密钥不进入服务端可发放映射。见[交付报告](reports/dual-license-delivery-2026-10-31.md)、[本机发码说明](docs/OWNER_LICENSE_ISSUANCE.md)与[最新交接](HANDOFF.md)。

> **2026-10-31 24 小时在线授权交付检查点**：已按用户选择部署私有授权服务并上传新版至 GitHub，提交 `d21979a`；21 个远端文件下载后逐项 SHA-256 与本机一致，保留远端 README 删除，启动说明放入 `docs/RUNNING.md`。每次启动在线核验、最长 24 小时许可、自动续期及到期停服已验收，本地学习数据保留。24 项协议、7 项配置、16 项本地运行、原全栈 D1 回归、正式 HTTPS 再次 16 项运行及真实吊销拒绝均通过；50 秒签名许可停服后 151 张表完整保留。108 个内部运行文件与前版摘要一致，所有真实凭据、原始核心源码和学生数据未上传；私人激活文件独立保管。旧包无法远程追回，真实模型、课程教研及公网产品生产验收边界不变。见[交付报告](reports/github-online-authorization-2026-10-31.md)和[最新交接](HANDOFF.md)。

> **2026-10-31 GitHub 强化加密交付检查点**：用户已授权验证后直接上传，无需再次确认。94 个自有模块本地混淆后重新构建并以 AES-256-GCM 加密，完整平台、高三页面、后端、图谱和 70 份迁移保留在 108 个运行文件中。18 个白名单文件已上传到私有仓库 `Xaaa06/GRP202626/AI-Education/`，提交 `5a3aaed`；下载远端归档逐项 SHA-256 核验一致，原仓库 README 不变。所有真实密钥、原始源码、研究流程和真实用户数据均未上传，解锁文件单独保留本机。强化版 16 项自检、原全栈 D1 回归、浏览器与隐藏输入工具检查通过；真实模型及公网生产未在本轮验收。见[上传结果](reports/github-encrypted-upload-2026-10-31.md)与[当前交接](HANDOFF.md)。

> **2026-10-20 PDF 解析修复检查点**：OCR 合成探针实际为 `429 / 1113`（余额或资源包不足），现归为 `provider_quota_exhausted`，不再误导等待冷却。本机采用 `pdf_text_layer → glm-4-flash-250414`。用户明确同意后，原 7 页试卷真实重试成功：19 题、解析版本 1、提取得分合计 `92/150`，约 81 秒；原 Chrome 刷新后结果与复核提醒仍在，旧失败卡消失。所有题保持待人工校正，公式/图形/批注仍须对照原件。发送确认已改为页面内对话框，保留取消与显式确认。最终 Node `284/284`，lint、build、Cron 与 D1 E2E 通过。扫描 OCR 资源不足和生产门禁未解除。见[修复报告](reports/ocr-fix-2026-10-20.md)。

> **2026-10-20 LLM 修复检查点（文本）**：本机最终切换为同账户 `glm-4-flash-250414`，原 `glm-4.7-flash` 保留注释回退。已补全助教 Schema、纠正 Schema 被复述成答案的问题、按模型发送兼容参数，并增加助教失败问题保留与刷新后冷却。真实页面助教成功；独立合成试卷的真实分析 HTTP 接口返回 `201 / succeeded`、一次请求、证据与 `7/10` 总分正确。最终 Node `276/276`，lint、build、Cron、全栈 D1 E2E 通过。PDF/图片 OCR 和用户原试卷没有本轮完整重跑，不能据此解除既有 OCR 或生产发布门禁。见[修复与验收报告](reports/llm-fix-2026-10-20.md)。

> **2026-10-20 LLM 运行核查**：已恢复本机 `127.0.0.1:8788` 服务并验证界面可以发起真实请求，但智谱最小文本探针返回 HTTP `429 / 1302`（账户限流），浏览器助教调用返回 `429 / provider_overloaded`（平台过载）。真实 Provider 当前仍为 **NO-GO**；健康接口 `configured` 和本地不限次都不代表上游可用。定向回归 `55/55` 通过，未修改模型配置或发布状态。打开页面还触发了现有 24 小时匿名数据过期清理；本次未保留完整恢复快照。详见[核查记录](reports/llm-call-check-2026-10-20.md)。

> **2026-09-09 最新权威检查点**：正式迁移已到 `0066_grading_auxiliary_expansion_2026_09_09.sql`，下一编号是 `0067`。9 个候选范围继续全部批准进入受保护内部版本，后续合同有效候选自动适用且不设数量上限；公网发布仍放在全部内容、审核、隐私与容量验收之后。
>
> **评卷资料最新状态**：辅助研究库累计 212 条唯一公开链接，其中官方一手 69、学校/教研及非一手转载 71、商业题库 42、社区 30。2026-09-09 本批新增 10 条，识别历史重复 1 条并隔离 2 条；累计拒绝项 30 条、重复项 3 条均未获内部批准。31/31 地区都有研究线索，但合法公开、可正式用于产品的数学逐题评分细则仍为 `0/31`，区域风格保持 `SAFE_FALLBACK_ONLY`。
>
> **高一与上线顺序**：全国化全量审计为 `READY_FOR_G1`，高一数学 5 主题、14 节点候选演示为 `READY_FOR_CANDIDATE_DEMO`。这只代表内部候选流程可运行，仍不是正式课程或掌握结论。公网发布继续严格放在全部内容、教研/权利、真实 Provider、真实 Cloudflare/D1/身份和外部容量验收完成之后的最后一步。
>
> **容量与验证**：当前迁移/Schema 对应的 100,000 个不同本机合成主体复验 runId 为 `1304dc27-0c68-4618-9afe-d6bd88ba8459`，吞吐 `2144.47 bundles/s`，数据库 `274.68 MiB`，隔离、删除和恢复均通过；它不是 10 万真人或公网容量证明。全量自动化为 `270 total / 270 pass / 0 fail / 0 skip`，Build、TypeScript/ESLint、完整本地迁移、Cron 和师生学校 D1 E2E 通过；真实外部生产验收仍为 `BLOCKED`。
>
> 详细数据见[无上限采集计划](reports/official-source-research/grading-acquisition-unbounded-plan-2026-08-28.md)、[本轮153条去重增量](reports/official-source-research/grading-auxiliary-expansion-merged-2026-08-28.md)、[内部批准记录](reports/internal-preview-owner-approval-2026-08-28.md)和[全国个性化缺口审计](reports/nationwide-personalization-gap-audit-2026-08-28.md)。

> **2026-08-28 此前全国化与个性化实现检查点（历史，已被上方最新检查点取代）**：用户要求的第 1–5 项工程底座已经完成，第 6 项全量审计仍有 5 个真实资料/生产门禁未通过，所以流程已按约定停止，第 7 项高一数学保持 `PAUSED`，没有开始实现。下方河南固定切片记录只保留为历史工程证据，不代表全国产品、地方正式评分或正式课程已经完成。
>
> 正式 migration 链现到 `0060_grading_content_digest_binding.sql`，下一编号为 `0061`。`0051–0060` 已覆盖：可点击查看的逐轮学习档案；个人成长档案与成长 Agent；全国通用和 31 个省级地区选择；评分资料/Profile/比较 Agent；高三继续套题或单/多知识点专项训练；专项主题缺口 Agent；生产主体隔离与可追溯删除；跨租户一致性；只追加人工审核事件；评分内容摘要绑定和“最新决定生效”。Tutor 也会先从分析、计划、循环或目标反查同一份服务端试卷，再决定地区、年份和卷型，冲突或越权时失败关闭。
>
> 地方评分只在“卷型为一手官方核验、来源/关联/Profile 已人工批准、年级/学科/年份/卷型完全匹配且唯一”时形成地区候选上下文；任何条件不足都回退全国通用。它始终只用于教学提示，`formalScoring=false`、`humanReviewRequired=true`。全国调研目前是 **31/31 个资料槽位**，其中含缺失/公开不可得，不能称为 31/31 数据覆盖；共有 96 条候选记录、53 个唯一政府或官方链接，能精确支持 2026 官方卷型的地区仅 3/31，可公开使用的逐题评分细则 0，产品批准 Profile 0。
>
> **成长与专项阈值**：少于 3 个可比的可评分轮次时默认 `entry=110 分 / exit=80%`；达到至少 3 轮后，Agent 才可依据个人历史在 `entry 105–120 / exit 75%–88%` 内调整。判断始终使用严格 `>`，等于阈值不通过；每个专项 program 冻结阈值、理由、证据轮次和版本，并始终保持 `formalMastery=false`。未知或缺少审核内容的专项主题不会生成测评，只会写入待分类/内容缺口。
>
> **100,000 人边界**：本机合成 v2 已用 100,000 个不同主体通过隔离、查询、删除、恢复与完整性验证；最终 runId 为 `74ae10f9-070f-4fc0-a00c-e58bc8aa80ac`，插入耗时 48.382 秒、数据库 273.98 MiB，删除 100 个主体后业务数据和两类限流桶残留均为 0，随机墓碑 100，`integrity_check=ok`、外键违规 0。这只证明当前本机合成机制，不等于已有 10 万用户或生产环境已支持，也不要求采集 10 万名真人。真实身份/OIDC、Cloudflare D1/R2 并发与配额、备份删除传播、未成年人同意与隐私合规、真实 SLO/成本及外部部署验收保留为最后阶段，在内容、教研、资料/权利与 Provider 验收完成前不执行。
>
> **当时的最终验证（历史）**：`npm.cmd run lint`、production build、Cron、full-stack D1 E2E 和本地 D1 `0054–0060` 应用均通过；Node 当时为 `216 total / 215 pass / 0 fail / 1 Windows 软链接能力跳过`。当时第 6 步为 `BLOCKED / G1 PAUSED`，其历史背景见 [`reports/nationwide-personalization-gap-audit-2026-08-27.md`](reports/nationwide-personalization-gap-audit-2026-08-27.md)；当前 2026-08-28 审计已重跑为 `READY_FOR_G1 / UNLOCKED`，以本文顶部和当前报告为准。真实 OCR 的 `provider_overloaded` NO-GO 未改变。

> **2026-08-12 高三数学补弱清单全量修复检查点**：本轮只修改并验收阶段 0.5 固定切片 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。截图中的 `finding-3 / finding-8 暂无题卡` 不是数据缺失：本地 D1 已有 10 张完整 `demo_only / platform_synthesis_draft` 卡、30 道梯度练习、31 道综合题、19 道整卷题和 80 条逐步解析；根因是匹配器只读取 finding 摘要，没有读取该 finding 已验证的原文引用与对应确认题干。匹配现在先使用摘要，无法唯一判定时才加入“该 finding 自己的已验证 quote + 被引用确认题干”，并继续保持歧义即拒绝，不使用无关兜底卡。对用户现有 paper `24` 的 19/19 confirmed 题目只读复核结果为 8/8 唯一命中：`complex / approximation / derivative_parameter_discussion / ellipse / monotonicity / telescoping_sequence_sum / probability_expectation_order / conic_eccentricity_distinction`。
>
> 产品入口已改为一次 `POST /api/remediation/cycles`：草稿计划激活、`study_plan.activate` 审计、cycle、顺序 targets 与 `remediation.cycle.create` 审计在同一 D1 batch 中提交；任何匹配或写入失败都不留下 active/no-cycle 半状态。既有 active/no-cycle 计划可直接重试补建周期且不会重复写激活审计。页面把读取错误和动作错误分开保存，失败卡不会被自动刷新抹掉，并提供唯一的“重新建立逐点补弱周期”显式重试；忙碌状态阻止重复点击。没有新增 migration、没有改写现有卡片或用户分析，正式链仍到 `0050`，下一编号仍为 `0051`。
>
> 最终验证：lint 通过；production build 通过；Node `193 total / 192 pass / 0 fail / 1 个 Windows 软链接权限跳过`；Cron 通过；full-stack D1 E2E 通过。E2E 已覆盖“合法但无匹配内容返回 422 后计划仍 draft、版本不变、cycle/targets/两类审计均为 0”“草稿一次请求原子激活并创建 2 个目标”“历史 active/no-cycle 恢复且不重复激活审计”。应用内浏览器的新匿名会话可正常加载 `/product/`，顶部显示“本地测试：不限制”，页面无加载错误；该新会话不含用户原匿名会话的 paper `24`，因此仍需用户在原页面刷新后点击一次显式重试完成可见结果验收。演示卡仍不是正式课程、官方评分规则或正式掌握证据；此前真实 OCR Provider 过载 NO-GO 也未被本修复改变。

> **2026-08-11 OCR 连通性与当前验收检查点**：页面最初的 `provider_unavailable` 已定位为启动本地网站的进程没有外网权限；在允许外网的正常 PowerShell 中重新启动 `127.0.0.1:8788` 后，同一份桌面批改版 PDF 已能到达智谱，但真实 `accept:live prepare` 在约 52 秒后返回 HTTP `429` / `provider_overloaded`（智谱原始码 `1305`）。这是智谱平台临时过载，不是学生答案、PDF、顶部本地不限次额度或 token 不足。原网络不可达问题已经越过，但本轮真实 OCR 仍为 **NO-GO**；必须等待页面倒计时后显式重试，历史 PASS 和 `/api/health` 的 configured 状态都不能替代本轮成功证据。启动、错误区分与桌面批改版复验命令见 [`apps/web/README.md`](apps/web/README.md#ocr-本地故障排查与真实验收)。
>
> 本轮可见浏览器只验收了明确的失败恢复界面：用户现有 Chrome 匿名会话中的试卷 `24` 刷新后，诊断页持续显示 `provider_unavailable` 失败卡、固定错误码，并且全页只有一个启用的“重新解析试卷”按钮。这证明失败状态不会被刷新抹掉且重试入口唯一，不是 OCR GO，也不替代后续真实 Provider 成功证据、完整浏览器流程、窄屏或键盘验收。
>
> 新失败链的安全观测性已补齐：上游即使不是 HTTP 429，只要经过 Provider 边界归一化为限流/过载稳定码，也会进入安全冷却；新建 `paper_extract` 失败记录保存经过净化的 provider、model 和 stage 标识。已有历史记录中的 `pending` 保持原样，不事后回填，避免制造并不存在的历史来源。当前工程基线为 lint、production build、Cron 与 full-stack D1 E2E 通过；Node `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`，本轮最终定向验证 `51/51`。

> **2026-08-11 高三数学详细教学与逐步解析检查点**：阶段 0.5 范围仍严格固定为 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。10 张补弱卡已补为每卡 `7–9` 条可执行方法步骤和至少 1 道原创例题；例题按 `5–7` 步展开，并给出最终答案、自检方法和常见陷阱。30 道逐点练习与 31 道综合测验题均新增固定五段解析（目标识别、方法选择、分步推导、答案核对、易错提醒）；19 道完整卷题逐题新增审题、方法、推导、答案/评分点核对与易错点，选择题含选项辨析，解答题覆盖既有 Demo rubric。
>
> 页面现在按“知识讲解 → 方法步骤 → 跟例题走一遍 → 常见错误 → 易/中/高练习”展示。逐点练习提交后在原题下方立即展开逐步订正；综合测验和完整卷只在提交后返回解析，错题默认展开、正确题可展开查看，作答前的题目 DTO 不含标准答案、短解析或逐步解析。`0050_detailed_remediation_methodology_and_explanations.sql` 用两张 append-only sidecar 表保存 10 条卡片详情和 `80=30+31+19` 条题后解析，旧卡与旧题没有被改写；三类作答/试卷实例保存解析快照，后续改版不会改写历史答卷。
>
> 正式 migration 链当前到 `0050`，下一编号为 `0051`。本地 D1 已核对为 10 条卡片详情、80 条解析详情、最少 7 条方法步骤、每卡至少 1 例、外键异常 0。production build、lint、Cron 与 full-stack D1 E2E 均通过；Node 自动化 `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`。这些内容仍为 `demo_only / platform_synthesis_draft`，不是教师方法、真题、预测卷、官方答案/评分细则或正式掌握证据；真实浏览器完整流程、窄屏/键盘、解答题教研与真实学生样本质量验收仍未完成。

> **2026-08-11 高三数学两级测验检查点**：阶段 0.5 范围继续固定为 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。逐点学习提交后在原位置显示判题结果，不再把页面滚回开头。全部薄弱点完成后先进入覆盖本轮目标的混合题型综合测验；每个薄弱点进入一题，任意组合至少包含一道填空或解答等非单选题，并在题池允许时尽量覆盖单选、多选、填空和解答题。综合测验提交后不结束本轮，而是在同页直接生成 `19` 题、`150` 分、`120` 分钟的完整结构演示卷（`8` 单选、`3` 多选、`3` 填空、`5` 解答）。只有完整卷提交后，未满分题才按内容卡进入下一轮；完整卷全对才写入 `demo_completed`。
>
> `0049_two_stage_remediation_assessment.sql` 新增两级测验状态、混合题型与分值/响应/评分快照、完整卷模板和独立题池、完整卷实例与提交记录。当前内容为 `10` 张 Demo 补弱卡、`30` 道梯度练习、`31` 道独立综合测验题和 `19` 道完整卷题目。完整卷是平台原创合成的全国一卷结构演示，只覆盖现有 10 类补弱卡；不是高考真题、预测卷、官方答案、河南官方评分细则或完整高三数学题库。解答题步骤给分只用于本地 Demo 状态机，仍需教研与人工评卷审核。
>
> 正式 migration 链当前到 `0050`，下一编号为 `0051`。最终工程验证为 production build 通过；Node 自动化 `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`；Cron 与 full-stack D1 E2E 通过；10 张卡的 1,023 种非空组合全部通过“每目标一题且至少一道非单选题”验证。待审教师方法、三 Agent `pending_review / internal_preview` 候选仍未进入学生题目、计划、公开目录或 Tutor。真实浏览器完整流程、窄屏、键盘与真实学生样本质量验收仍未完成，不能据此宣布阶段 0.5 整体退出。

> **2026-08-10 高三数学补弱 v2 当前检查点**：阶段 0.5 仍只验收 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。补弱清单直接由已通过结构与证据校验的 `analysis.findings` 生成，每个薄弱点保留原题证据、知识/方法类型、优先级和纠偏建议；启动后服务端一次只开放一个薄弱点，按“知识讲解 → 方法步骤 → 常见错误 → 易/中/高考三层练习”推进。三层均已尝试后，本地 Demo 才允许记为 `demo_mastered` 并解锁下一点；该状态无论正误都只是测试流程完成，**不是正式掌握、成绩预测或已审核课程结论**。
>
> 全部薄弱点完成后，系统从独立综合测评题池为每个薄弱点随机抽取一题，不直接复用刚展示的梯度练习；提交后只把答错薄弱点写入下一轮，全部正确则关闭当前计划并允许上传下一份试卷继续循环。当前数据库有 10 张 `demo_only / platform_synthesis_draft` 高三数学演示卡、30 道易中高梯度练习和 20 道独立综合题；其中当前 `92/150` 样卷的 8 个薄弱点均可唯一匹配，**但这不代表高三数学全部知识点、全部考题、正式题库或正式评卷内容已完成**。所有教师方法与三 Agent 候选仍是 `pending_review / internal_preview`，未进入这些演示卡、学生计划、公开目录或 Tutor。
>
> 正式 migration 链当前到 `0048_preserve_legacy_plan_status.sql`，下一编号为 `0049`：`0046` 建立 findings 驱动的逐点补弱循环，`0047` 增加与梯度练习分离的独立综合测评题池，`0048` 保留旧计划状态兼容并补齐两个演示主题。正式化前仍有 P2：生成真正未见过的题目变体、用持久化曝光记录排除本轮及历史已展示题目，以及把现有版本 CAS 后的多表写入收进同一事务窗口。
>
> 当前工程验证基线：production build 通过；Node 自动化 `176 total / 175 pass / 0 fail / 1 个 Windows 软链接权限跳过`；Cron 通过；full-stack D1 E2E 通过。浏览器插件接管 localhost 被安全策略自动拒绝，本轮未完成真实浏览器实测，**不能写成浏览器验收通过**。

> **2026-08-10 `invalid_output / duplicate_key` 修复与真实复验检查点**：用户对 `26.4` 的最新失败运行 `37cca4ba-ddee-4754-81e9-0bed8121d17d` 已确认完成两次智谱请求并正常 `stop`，最终因模型修复候选在 `strengths / findings / nextSteps` 至少一组重复内部 key 而被严格拒绝，不是本地额度、Token 截断或 Provider 过载。现在仅在新 Provider 输出边界要求第 n 项精确使用 `strength-n / finding-n / step-n`，Schema、首次提示和 repair 同步约束 `sourceFindingKeys`；通用历史报告契约不变，服务端不改写模型 key、分析内容或证据。使用原 `26.4` 的 19 条已确认题目在隔离匿名会话完成真实复验：run `f18befb0-27ae-4954-8eda-25c9f145bb8a` 一次 Provider 请求、约 27 秒成功，报告为 `92/150`、4 个优点、8 个问题、4 个下一步和 18 条归属/题号/原文均通过的证据引用。

> **2026-08-10 本机测试临时不限制检查点**：按用户当前测试要求，仅对 `localhost / 127.0.0.1 / IPv6 loopback` 暂停解析、诊断与 AI 助教的本地次数门禁，顶部显示“本地测试：不限制”。公网 URL 仍执行原有分钟/北京时间自然日限流；模型 Provider 的繁忙、账户限制、超时、结构与证据校验全部保留，不把失败伪装成成功。本次不删除既有额度桶、不新增 migration，也不触发模型；需要恢复时只需关闭中央本机测试开关。

> **2026-08-10 诊断报告尝试额度可见性检查点**：范围仍严格限定为阶段 0.5 的 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。受限模式的 `paper.analysis` 本地尝试额度仍为每分钟 `2` 次、每个北京时间自然日 `10` 次；本机临时不限制模式会改为明确显示“不限制”。共享网络层不公开其他会话的精确用量；该状态不是智谱账户余额，也不能据此判断 Provider 侧是否仍可调用。
>
> 额度状态由固定只读接口 `GET /api/ai/quota` 返回；刷新或多次读取不会扣减次数，也不会触发模型请求。此次可见性更新没有增加 D1 migration。

> **2026-08-10 高三数学试卷诊断全量修复**：本轮只处理阶段 0.5 的 `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷`。桌面测试批改卷已逐页核对 7 页、19 题：题号、逐题得分和满分一致，总分保持 `92/150`；已通过产品人工确认接口修复 8 道题内的 9 个数据库文本字段（共 10 处非等价内容问题）及 19 个错误物理页码，当前 19/19 均为 `confirmed`，旧分析全部保留审计但标为 stale。
>
> Provider 边界按智谱当前[错误码](https://docs.bigmodel.cn/cn/api/api-code)、[限流说明](https://docs.bigmodel.cn/cn/api/rate-limit)和[结构化输出](https://docs.bigmodel.cn/cn/guide/capabilities/struct-output)执行：`1302 → provider_account_rate_limit`、`1305 → provider_overloaded`、其他 429 → `provider_rate_limit`，只有 1305 自动重试并尊重 `Retry-After`、截止时间和带抖动退避；没有把 `json_schema` 误当作智谱支持的响应格式，仍使用 `json_object` 加本地严格校验。失败/成功审计升级为安全 v3 元数据，记录 request id、token、`finish_reason` 和输出长度，不保存候选原文或学生内容。
>
> 分析契约不再让模型回传题号、长 UUID 或逐字抄写数学原文：每次请求生成 `item-1` 形式的临时题目标识，并把已确认字段切成最多 480 字的连续证据片段；模型只选择 `evidenceId`，服务器再还原真实 item id、题号、字段和原文，并继续执行未知证据、字段、连续引用、发现键和计划回链校验。分析输入另有 `64,000` 个源字符和 `192` 个证据片段的整份硬预算，超限会在模型调用、限流计数和运行记录创建前明确返回 422；证据分块与修复候选截断均避免切开 Unicode 代理对。前端已开放“原文件页码”人工校正；旧失败在新请求进行中不会继续显示；Provider 冷却改为按 paper id 隔离，1302/1305/普通 429 分别显示，倒计时不会自动发起请求。
>
> 当前验证：此前定向诊断/传输/UI 回归 `46/46`、本机不限次/额度/诊断定向 `39/39`、key 契约定向 `18/18` 仍作为对应旧链路的历史证据；最新仓库基线为 lint、production build、Cron、full-stack D1 E2E 通过，Node 自动化 `192 total / 191 pass / 0 fail / 1 个 Windows 软链接权限跳过`，本轮最终定向 `51/51`。现有 Chrome 匿名会话已完成 paper `24` 的持久失败卡、固定错误码和唯一“重新解析试卷”按钮可见验收，但这只是 UI 重试链路，不是 OCR 或完整浏览器 GO。受限版额度条此前完成 `1280px / 720px / 390px` 布局核验；当前实时 `GET /api/ai/quota` 返回 `limitMode=unlimited_local`。真实问题链已逐层定位且始终 fail-closed；更广泛的真实浏览器/键盘和学生样本质量验收仍未完成，阶段 0.5 不能仅凭本次技术复验宣布整体退出。

> **2026-08-09 高三数学完整效果预览**：新增受保护的 `/internal/g3-math-complete-preview`，一次展示 12 个模块、66 个子知识点的三 Agent 平台综合候选、2026 河南全国一卷 19 个题号的结构化分析和训练性评分表达。题干、官方答案、官方逐题评分细则当前覆盖均为 0，界面和机器数据明确显示缺口；所有内容仍是 `candidate_academic_review_required / pending_review / internal_preview`，不是正式课程、正式判卷或学生推荐。

> **2026-08-09 阶段 0.5 范围决定**：当前开发、内容修正、演示和反馈结果固定聚焦 `高三 / 普通高考 / 数学 / 河南`。其他范围暂不参与本轮验收，既有九科候选数据继续保留但不作为阶段 0.5 演示结果。待高三数学通过真实闭环及内容审核并转为正式后，其他范围只恢复为明确标注的填充示例，不能冒充正式课程、掌握结果或推荐。

> **2026-08-09 河南数学卷型最新核验**：2026 河南继续实行“3+1+2”，数学属于全国统考科目；河南本地权威媒体的当年试卷评析明确称为高考数学 I 卷。阶段 0.5 当前固定考试版本升级为 `2026 / 河南 / 全国一卷`。制度依据与具体卷型证据分层记录，河南自主组织命题仅指选择性考试科目；卷型仍须逐年复核。统一登记见 [`docs/HENAN_GAOKAO_MATH_EXAM_CONTEXT.md`](docs/HENAN_GAOKAO_MATH_EXAM_CONTEXT.md)。

> 2026-07-28 可教学方法检查点：三个 Codex 子 Agent 已分别完成数列方法提取、学生教学映射和独立数学审校，并把共识写成[机器可读运行产物](data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json)与[落地报告](reports/codex-three-agent-g3-math-sequences-teaching-2026-07-28.md)。受保护的 [`/internal/methodology-student-preview`](http://localhost:8788/internal/methodology-student-preview) 现在实际展示“六步做题流程 + 8 条选法规则 + 5 张子知识点方法卡 + 25 个考点 + 5 个完整例子”，并呈现技巧、自检、易错点和适用边界；教师证据分支与平台新编教学综合分区显示。新增算法全部是 `platform_synthesis / candidate_academic_review_required / pending_review`，不归因给教师，不进入公开学生产品、目录、学习计划或 Tutor。公开 `/product/` 仍只下发 `approved` 方法/资源，当前批准数为 0。

> 2026-07-27 方法论历史检查点：该日正式 migration 到 `0045`、下一编号预期为 `0046`。两个 `link_only` 最小公开证据包和三 Agent 数列单节点结果只进入内部人工审阅，最终仍为 `human_review_required / pending_review`，没有进入学生端、公开 catalog、学习计划或 Tutor。当前迁移与产品事实以本文顶部 2026-08-28 检查点为准；见[运行记录](data/methodology/analysis-runs/codex-g3-math-sequences-20260727.json)和[报告](reports/codex-three-agent-g3-math-sequences-2026-07-27.md)。
> 证据边界：赵礼显公开简介只支持“构造数列求通项”下的“例题练习→同类题迁移”活动顺序；一数公开分P只支持课程顺序和方法标签，年级保持 `unknown`。两者没有共同的内部算法证据，因此 Fusion 只保留教师署名互补分支，统一步骤、选择规则、自检、常见错误和反例均为空。证据 ready 不等于授权、教研或推荐通过。
> 外部 LLM 网络问题仍按[LLM Provider 备用运行手册](docs/METHODOLOGY_LLM_PROVIDER_FALLBACK.md)记录；本次使用 Codex 三 Agent，没有配置国外 API 密钥，也没有声称正式 Provider 管线已恢复。

> 该历史内容检查点的状态：**考试基础数据库首轮建库与 `0044` 重建漂移整改已完成；当时正式 migration 链到 `0050`、下一编号 `0051`，方法论域为 30 张表。通用方法论池为 142 条待审公开链接、公开 catalog 批准项 0；用户指定教师 V3 的 10,961 条账号范围 inventory（10,942 个唯一 BV）均为 `highest`、无质量分级、`pending_review`，不能称为逐条核验后的高中教学视频。全量 Provider 工作计划的 method-ready 分母为 0；另有一个明确隔离的两证据包 Codex 单节点 canary 写入 D1，只供内部人工审核。当前迁移和全国产品状态以本文顶部 2026-08-28 检查点为准。**  
> `高三 / 普通高考 / 数学 / 河南 / 2026 全国一卷` 已接入真实本地 API、D1、R2、试卷解析/分析，以及 findings 清单 → 逐点知识/方法 → 易中高练习 → 混合题型综合测验 → 19 题完整结构卷 → 整卷错题回补循环；档案和受控上下文 AI 助教继续保留。当前学习内容仍是 10 张平台合成演示卡，不是完整高三数学正式内容；其他年级、赛道、学科与地区仍是明确标注的扩展原型。
> 2026-07-25 全面审查、确定性修复、当前风险和下次优先顺序见[全面审查与下次交接报告](reports/comprehensive-handoff-audit-2026-07-25.md)。

本项目面向中国高中教育，先建设平台自营的普通高考、强基计划、学科竞赛三条学生产品线；学生产品验证后再建设教师端、学校端，最后才扩展机构、博主和外部教育服务平台。

> **正式平台入口与独立测试入口**：`apps/web` 现已包含宣传首页、找服务、平台自营、我的学习以及“需求 → 匹配 → 服务单 → 履约 → 结果验收/纠偏 → 评价/申诉”的自营服务底座，根路径进入 `/platform/`；`test` 继续作为 Cookie、D1/R2、本地存储和密钥配置都隔离的验收副本。它借鉴东东电竞整合垂直服务行业的机制，不复制其视觉或电竞业务。当前只展示真实自营供给，外部机构/博主保持空状态；只有高三普通高考河南数学可创建真实服务单，其余 8 个数学目录入口仍为预览。第三方入驻、交易结算和公网发布仍为 NO-GO，不因平台壳已晋升正式版而提前完成。

## 高三九科差异化知识图谱检查点（2026-07-24）

`高三 / 普通高考` 候选图谱已从数学、语文先行切片扩展到语文、数学、英语、物理、化学、生物、历史、地理、思想政治九科。九科共享同一发布、路线和交互契约，但按学科特点采用不同组织轴，不用一套通用占位小点冒充完整内容：

| 学科 | 组织方式 | 节点 | 边 |
|---|---|---:|---:|
| 数学 | 知识点为主，结合题型与参数变化 | 79 | 143 |
| 语文 | 试卷题目任务为主，结合文本证据与表达 | 60 | 109 |
| 英语 | 语言基础与听、读、写考试任务双线 | 67 | 121 |
| 物理 | 物理模型与规律为主，结合过程、实验和题型 | 122 | 225 |
| 化学 | 物质与反应体系为主，结合实验、流程和计算 | 122 | 226 |
| 生物 | 生命概念与机制为主，结合实验探究和材料分析 | 109 | 202 |
| 历史 | 时序与专题双线，结合史料实证、历史解释和题型 | 70 | 127 |
| 地理 | 自然、人文、区域系统结合地图图表与过程分析 | 71 | 129 |
| 思想政治 | 课程模块与核心概念结合材料逻辑和规范论证 | 65 | 118 |
| 合计 | 九科差异化 | 765 | 1,400 |

当前发布包含 9 个学科根节点、103 个父域和 653 个细分节点；756 条父子包含边把全部 765 个节点载入图谱，644 条有向无环学习顺序边表达“先学 → 后学”。前端采用简化版 GitNexus 式暗色径向圆形布局：根节点居中、父域大圆环绕、细分知识/题型/任务小圆聚类，包含关系、父节点学习顺序和子节点学习顺序使用可区分的直线/箭头。鼠标滚轮以指针位置为中心缓速缩放，连续缩放常数为 `0.00065`，单次 `delta=120` 约变化 8.1%，缩放按钮步长为 `0.12`；按住左键可拖动画布。桌面图谱窗口高度上限为 `295px`，约为旧版一半，移动端为 `230px`。节点详情继续显示学习目标、题型或任务、方法步骤、易错点和待审内容，同节点内容按真实发布日期从新到旧排列。

当前九科数据脚本为 14,333,972 字节（13.67 MiB，gzip 约 1.35 MiB），并在首屏同步加载 11,946 个方法/视频对象；这会拖慢首次打开。下一实现应按当前学科加载节点/边，再按节点懒加载方法内容，并增加产物大小预算。

方法论匹配口径已经同步扩展到九科：

- 10,961 条全局唯一“账号范围 × 视频”事件，对应 11,863 条学科归属和 10,942 个全局唯一 BV；同一事件可因跨学科教师或内容进入多个学科，但不会冒充多个唯一视频；
- 当前匹配器快照包含 13,663 条教师清单候选匹配和 99 条通用方法论精选内容匹配，`approved=0`；
- 其中 5,818 条学科归属因公开标题和既有粗标签证据不足，保留在对应学科根节点等待细分，没有为了提高覆盖率被猜测匹配或删除；451 条清单事件同时归属三科，另有 16 组跨账号重复 BVID（19 条额外账号范围关系），均单独统计。

`0039_g3_knowledge_methodology_graph.sql` 建立 5 张版本化图谱/匹配表；`0040_g3_all_subject_organization_profiles.sql` 为每个发布增加学科组织档案与可读标签；`0041_g3_matcher_snapshots.sql` 增加只追加 matcher 快照、快照激活事件以及 `knowledge_methodology_current_*` 当前视图；`0042_g3_matcher_snapshot_indexes.sql` 为只追加 matcher 快照查询增加复合索引；`0043_methodology_multi_agent_analysis.sql` 增加 7 张 `methodology_analysis_*` 只追加分析表；`0044` 对账历史试卷 seed；`0045` 增加 v2 证据收据和证据/产品双门禁；`0046–0048` 建立并加固阶段 0.5 高三数学补弱循环，`0049` 增加混合综合测验与 19 题完整结构卷两级状态，`0050` 增加只追加详细教学/解析 sidecar 与解析快照；`0051–0060` 增加学习轮次/成长、全国评分候选与审核、专项训练、生产主体与删除、主题缺口、全国调研暂存、隐私级联、租户一致性、只追加审核事件和内容摘要绑定；`0061` 增加专项主题覆盖与候选缺口队列；`0062` 增加高一数学候选 program、盘点、轮次、冻结检测与 Agent 证据；`0063` 增加仅供研究的评卷辅助资料线索和地区映射；`0064` 建立无数量上限的受保护内部批准策略；`0065` 追加 153 条去重后的评卷研究链接。正式迁移链当前到 `0065`，下一个编号为 `0066`。九科仍统一使用 `g3-all-subject-methodology-matcher-v3`；匹配历史与当前投影严格分开：历史上生成的旧错误 v1/v2 行不更新、不删除，仍留在只追加事件表中，但 current 视图只连接每个发布最新激活 matcher 快照对应的版本，因此旧行不会进入当前 13,663 / 99 口径。2026-07-24 最终本地导入后的历史统计仍只是 dated snapshot，不能替代 current 口径。

本地预览继续使用固定端口 `8788`：在 `apps/web` 运行 `npm.cmd run dev -- --host 127.0.0.1 --port 8788`，保持终端开启，然后访问 `http://localhost:8788/product/`。

普通高考本轮范围是上述九科；信息学属于后续学科竞赛专属图谱，不在九科完成数中。页面已把信息学标为“竞赛赛道待建设”，不会再把 0 节点状态误写成“路线已建立”。

从 `apps/web` 生成或导入：

```powershell
npm.cmd run knowledge-graph:g3:build
npm.cmd run knowledge-graph:g3:import:local
```

九科生成验证已通过：学科集合、节点 ID、边端点、全节点可达、包含边数量、学习顺序无环、全字段非空、无通用占位节点、歧义候选保留、匹配状态和批准数均符合契约；本地 D1 回读保持 `integrity_check=ok`、外键违规 0。实际页面逐科载入数与正式数据完全一致，滚轮缩放、左键拖动、节点详情和 390px 窄屏适配已实测；匿名会话清理的 `RESTRICT` 顺序问题也已修复，定时清理与全栈 D1 E2E 重新通过。当前数据快照见[九科图谱报告](reports/g3-all-subjects-knowledge-graph-2026-07-24.md)，本次完整实施/验收明细见[九科实施验收报告](reports/g3-all-subjects-implementation-validation-2026-07-24.md)，结构与取舍见[九科图谱设计](docs/G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md)。

这些节点、路线和匹配仍是 `candidate_academic_review_required`：它们用于数据契约和产品效果验收，不是官方完整考纲，也不能在九个学科逐点教研审核前写成正式推荐。详细数据口径见[高三九科知识图谱数据说明](data/knowledge-graph/README.md)。

## 方法论三 Agent 分析检查点（2026-07-24）

本轮建立了三个相互制衡的方法论分析角色：

- `extractor`：按学科、教师和视频逐项读取可追溯证据，提炼方法目标、步骤、适用条件、反例、限制和证据缺口；每个视频都必须有结果或明确的证据不足状态；
- `fusion`：在同一学科、同一知识节点上比较不同教师方法的优势、短板、适用场景和冲突，再形成可回溯的综合候选；粉丝数、播放量和互动量不得用于判断方法优劣；
- `reviewer`：在看到前两个 Agent 的结论前，独立从原始证据走完提炼与融合流程，再与前两者比较；不一致时进入有界讨论，仍不能收敛则转为 `human_review_required`，不得强行生成一致结论。

所有 Agent 只能复现有证据支撑的方法结构，禁止模仿教师身份、声音、口头禅或独特表达；所有输出固定为 `candidate`，不能自动进入推荐。正式模型请求会携带输出合同；讨论后的 extractor/fusion 完整结果必须重新通过原始输入合同，三方证据 ID 也必须命中本轮原始证据白名单，不能用共同虚构引用制造一致。当前工作计划覆盖 10,961 条库存事件、10,942 个唯一视频、12,392 条学科—教师分配、13,663 条当前匹配、22 位教师和 9 个学科，但正式库存只保存标题、公开元数据和候选匹配，方法步骤证据可用数为 0，所以本轮只完成分析合同、工作计划与数据库底座，没有调用模型伪造教师方法。执行入口为 `methodology:agents:plan` 与 `methodology:agents:run`，完整边界见[方法论多 Agent 分析规范](docs/METHODOLOGY_MULTI_AGENT_ANALYSIS.md)。

2026-07-26 的 v1 手工编排运行保留为历史，不写 D1。2026-07-27 的 v2 运行增加一数的 15 个公开分P标题作为第二个最小证据包：Extractor 保留两条不同粒度的教师分支；Fusion 在先锁定基线后确认 5/5 主张有引用，但两位教师没有可证明的共同内部算法，因此只做节点级“教师署名互补分支”，统一步骤、选择规则、自检、常见错误和反例保持空；Reviewer 盲审后没有发现越界主张。1 轮讨论只确认 `internal_preview` 是受保护人工审阅可见性，不是学生产品或推荐。最终为 `resolved_after_discussion / evidence ready / internal_preview / human_review_required`。该运行不改变全量库存 method-ready=0，不代表外部 Provider 恢复、高三数学全科完成或内容已获权利/教研批准。

## 当前最重要的产品原则

- 每个阶段交付的功能必须真实可用，不能以“完整界面”代替“完整能力”；
- 从最小 MVP 到全面产品使用同一数据模型和业务闭环，后续阶段逐步云端化、扩赛道、扩年级、扩学科和扩角色；
- 高一从知识节点和长期成长出发，高三从试卷、失分证据和短周期结果出发；
- 知识图谱支持直接滚轮缩放、左键拖动和渐进展开，但节点状态必须来自真实内容与学习证据；
- 旧的全站多年级/多赛道静态路线仍有 302 个大节点，其中只有 27 个有专门小点、其余 275 个使用通用回退；它与本轮已完整载入的高三九科 765 节点候选发布不是同一数据集，不能用九科图谱完成来反推全部年级、赛道或课程正文已经填充；
- 当前五步学习流程只能由服务端按顺序解锁；自报流程进度、任务完成、单题正确和掌握必须使用不同口径；
- 普通高考、强基计划和学科竞赛使用不同目标、流程和证据标准；
- 所有 AI 分析、推荐和掌握判断必须有证据、可回溯、可纠正；
- 模型、数据库、存储或网络失败时显示真实失败，不用静态文案、随机结果或本地假状态兜底；
- 教师端按用户当前要求后置，学校端和第三方平台更晚进入；
- 平台推荐先看需求匹配、供给者资质、真实履约和结果验收；浏览量、点赞、收藏只作为去重防刷后的弱信号，不能把热门等同于适合。
- 方法论资料按学科、知识点、专题和公开讲师组织；热度、评论数量等聚合指标只辅助发现，必须与教研正确性、方法质量和真实学生学习证据分开。
- 方法论 Agent 只能输出证据支持的结构化候选，禁止身份、声音、口头禅和独特措辞模仿；证据不足时必须停止在缺口状态，独立复核仍有分歧时转人工审核。
- 通用方法论首轮窗口固定为 2023-07-22 至 2026-07-22；用户指定教师视频独立使用北京时间滚动近十年窗口。两者之后都只追加新观察、不因窗口滚动删除旧历史。
- 用户主动指定的教师及其范围内高中教学视频全部使用 `highest` 采集优先级，不按高/中/低质量筛选；同一知识点按真实发布日期越新越靠前，但推荐状态仍须独立人工审核。
- 同名候选先排除不同人物、错误学科/学段、无关内容和未证实的转载/资料号，再在相容候选中选择同一观察时点公开粉丝数最多者；候选、粉丝快照、观察时间和排除原因必须留档。粉丝数只用于身份消歧，不是质量分或推荐批准。

## 最新阶段顺序

1. **原型阶段（已完成基线）**：冻结界面语言、信息架构和关键流程；不计为阶段 0.5。
2. **阶段 0.5（当前）: 本地真实可用学生 MVP**：高三/普通高考/数学/单一地区切片，完成真实试卷上传、解析校正、LLM 分析、报告、计划、学习、复测、AI 追问、持久化和删除。
3. **阶段 1：内容、资料与真实 Provider 验收（非公网）**：先在本地或隔离验收环境补齐平台自营内容、逐项教研审核、地区/卷型/评分资料审核及所有拟开放 OCR/LLM 路径的真实 Provider 成功与失败恢复证据。
4. **阶段 2：自有学生三赛道产品**：在上述门禁内扩展高一/高三、高二填充、普通高考/强基/竞赛、数学优先及更多地区和学科；每个开放范围分别完成内容、权利、资料和教研审核。
5. **阶段 3：教师端（非公网受控验收）**：完成备—教—练—评—补、班级任务、人工纠正和教师方法库。
6. **阶段 4：学校端（非公网受控验收）**：组织租户、权限、聚合、审计和学校试点。
7. **阶段 5：教育服务平台（非公网沙箱验收）**：验证机构、博主等供给者的服务发布、匹配、下单、履约、结果验收、评价/申诉、版权审核、结算和退出机制；不提前开放第三方公网入驻。
8. **阶段 6（最后）：公网部署、外部生产验收、公开上线与商业化**：只有前述内容建设、教研审核、资料/权利审核、真实 Provider 验收和各角色闭环全部通过后，才配置真实 Cloudflare D1/R2、OIDC、监控、备份和生产安全，在真实部署环境完成 10 万不同主体的合成负载容量验收及外部生产验收，再按中国境内网站/App、教育、生成式 AI、未成年人、数据和支付要求公开发布或收费。该容量验收不是要求收集 10 万名真人数据。

详细门槛见[发展路线图](docs/ROADMAP.md)和[阶段 0.5 本地 MVP](docs/STAGE_0_5_LOCAL_MVP.md)。旧[阶段 0.5 界面计划](docs/STAGE_0_5_UI_FRAMEWORK.md)仅保留为历史说明。

## 阶段 0.5 固定最小切片

- 学生端；
- 高三；
- 普通高考；
- 数学；
- 一个确认过的地区/卷型版本；
- 流程：上传试卷 → 解析与校正 → LLM 分析 → 诊断 → 计划 → 专项学习/练习 → 复测 → 学习记录与 AI 追问。

阶段 0.5 必须通过本地服务运行，不支持把双击静态 HTML 当作完整产品。结构化数据存入本地 D1，原始文件存入本地 R2，真实多模态模型只能由服务端调用。刷新和服务重启后必须恢复数据。

阶段 0.5 不要求教师端、学校端、全部年级、全部赛道、全部学科或公网发布；没有完成的入口应隐藏或明确标记为未开放。

## 当前已具备的工程底座

代码位于 [`apps/web`](apps/web)，目前可复用：

- vinext/Worker 全栈入口；
- Drizzle schema、本地 D1 migration 和匿名 HttpOnly 会话；
- 知识节点、内容、题目、作答、进度、班级任务、审计和 `ai_runs` 等表；
- 服务端规则判题、练习记录和部分内容目录 API；
- 支持 Responses 与 OpenAI-compatible Chat Completions 的真实文字 LLM 网关；
- 结构化输出验证、超时、失败关闭、限流和运行追踪；
- 教师/学校合成数据 API 与纵向测试，供后续阶段复用。
- 本地私有 R2 binding、受控的 JPG/PNG/PDF 上传与文件读取；
- `paper_cases`、`paper_assets`、`paper_items`、`paper_analyses`、`study_plans`、`study_plan_items` 数据表与 migration；
- 会话所有权校验、文件 MIME/魔数/大小/数量限制、哈希、审计、级联删除和过期清理；
- `GET/POST /api/papers`、`GET/DELETE /api/papers/:id` 和私有文件读取 API；
- 真实视觉解析、人工校正/确认、证据分析与失败关闭 API；
- 可编辑/启动/完成的学习计划、完成证据和学习时间线 API；
- 固定切片学生页面中的上传、私有预览、诊断、计划、审核题练习、不同题再测和 AI 助教接线；
- 覆盖 D1/R2 上传、读取、重启恢复和删除的本地 E2E。
- 可缩放知识图谱前端内核，以及由 D1 `stage_progress` 支撑的五步顺序解锁 API；
- 平台目录、需求、服务单、结果轮次、反馈/申诉、履约证据绑定和 `0009–0015` 正式迁移；
- `0016` 显式知识边/平台分类，`0017–0031` 建立考试基础资料库，`0032–0033` 统一十五年存档窗口并增加只追加历史，`0034–0045` 建立并加固方法论、九科图谱、三 Agent 账本与证据/产品双门禁，`0046–0050` 建立补弱、两级测验与详细解析，`0051–0060` 建立学习轮次、成长/专项/评分 Agent、全国调研暂存、生产主体与删除、租户一致性和评分审核完整性，`0061` 建立专项主题覆盖与缺口队列，`0062` 建立高一数学候选证据链，`0063` 建立非产品/非正式评分的辅助研究线索库，`0064` 建立连续内部批准策略，`0065` 追加去重后的研究链接；正式版下一迁移编号为 `0066`；
- 精确年级目录隔离：没有对应年级内容时返回未开放，不再跨年级回退；
- 正式版/测试版同步检查 `scripts/check-product-sync.mjs`。

2026-07-25 历史 v1 纵向检查点中，用户逐题核对并确认去标识化，真实 `continue` 完成当时的试卷分析、补弱计划、专项练习、再测、学习档案、上下文 AI 助教和数据库回读并取得 `PASS`。该记录继续证明旧链路，不替代 2026-08-10 补弱 v2 的真实浏览器人工验收；当前验收以本文顶部的 v2 检查点为准。

这些结果证明固定切片的工程纵向闭环真实可用，但仍不等于阶段 0.5 已整体退出。剩余门槛是：

- 在真实浏览器完成上传、人工校正、分析、计划、练习、再测、AI 助教、刷新/重启恢复和删除流程；
- 完成桌面、窄屏和键盘可用性验收；
- 用一份去标识化的真实学生作答样卷做产品质量验收；合成样卷只能验证工程链路，不能替代真实质量判断；
- 用户审核结果并明确同意进入阶段 1。

无密钥、超时、限流、上游失败或无法安全归一化的输出仍必须失败关闭，不返回模拟解析、模拟分析或模拟 AI 回答。

## 考试基础数据库

基础资料层已经按普通高考、强基计划、五大学科竞赛，以及全国/31 个省级分区、资料类别和来源状态建库。北京时间 2026-07-25 重新生成的审计快照包含 8,667 条采集记录、10,323 条不可变采集版本、478 条来源文档、223 个唯一实体文件（594,826,336 字节）和 8,364 条强基分省标准状态。正式本地 D1 当前有 597 条高考卷种映射（441 条已核验、156 条未决）；`0044_reconcile_legacy_exam_assignment_seeds.sql` 已使干净 migration + import 重建同为 597，原 31 行历史 seed 漂移已消除。强基真实值共 211 条，其中 143 条来自官方 PDF、68 条来自一手官方公示页，另有 8,153 条“入口已核验但数值未完整公开”的状态观察。

这组数字不表示“所有试卷都已取得”：高考当前 57 个实体主要是考纲/局部预览、课程标准和官方命题分析，326 条分科候选只属于已核验链接。7,472 个预期资料槽表示数据库覆盖矩阵，不能当成 7,472 份文件；竞赛 98 张化学来源页和高考 16 张考纲局部预览仍待 OCR。未公开、付费、受版权限制或内部使用的答案/评分尺度继续保留缺失状态，不使用二手回忆题填充。

- 数据口径与表结构：[考试基础资料库](docs/FOUNDATION_EXAM_CORPUS.md)
- 采集、审计、导入命令：[基础资料采集区说明](data/foundation/README.md)
- 最新统计：`reports/foundation/database-statistics.json`
- 文件审计：`reports/foundation/acquisition-audit.json`
- 公开 API：`GET /api/foundation/sources`（不返回本地路径、对象键、SHA-256 或受限原文）

基础库每日只追加协议已实现，但当前没有独立的 03:30 Codex 自动任务；现有 03:00 自动任务只覆盖用户指定教师视频。协议存在不能写成基础库调度已经启用。

## 教学方法资料库

方法论域使用独立的 `methodology_*` 表和 `data/methodology/` 文件边界，不与考纲、试卷、答案和评分资料混写。通用矩阵首轮范围固定为北京时间 2023-07-22 至 2026-07-22；用户指定教师视频使用独立滚动近十年窗口，当前为 2016-07-24 至 2026-07-24。此后只追加新内容、新观察、新指标和新审核版本，旧历史不因窗口滚动删除。

当前可审计快照：

- `0034_methodology_database.sql` 建立 13 张基础表，`0035_methodology_review_events.sql` 增加 3 张在线检查/标签审核事件表，`0036_methodology_user_priority_targeting.sql` 增加 3 张用户指定教师优先级、身份消歧和内容定位事件表，`0037_methodology_detailed_labels.sql` 增加细粒度标签字段，`0038_methodology_teacher_video_inventory.sql` 增加 4 张教师视频只追加事件表，`0043_methodology_multi_agent_analysis.sql` 增加 7 张分析流水线、运行、状态、证据、输出、讨论和最终决议表，`0045_methodology_analysis_evidence_and_gate_status.sql` 升级证据收据与最终门禁但不增表；方法论域合计仍为 30 张；`0039–0042` 的图谱/匹配表属于独立域，不改变这个计数；
- 10 个学科、302 个路线大点、906 个 leaf、8,154 个适用查询单元；906 个 leaf 中只有 81 个为 `curated`，其余 825 个为 `fallback_generated` 占位小点，绝不能称为教研完整知识点；
- 142 条人工公开链接候选：B站 63、抖音 9、网页 70；
- 112 个公开署名讲师或机构、134 个候选教学方法标签、96 个唯一主要叶子专题；其中整体法/隔离法的两个标签已登记为同一规范方法家族的不同范围变体；
- 142 条全部为 `pending_review`，教学内容审核完成 0、`approved=0`、公开 catalog 0；
- 抖音匿名公开页没有稳定提供所需聚合指标，因此 9 条抖音记录的指标全部为 `NULL`，不是 0；
- 未下载视频，未保存字幕/转写、原评论、网页或帖子全文，也未保存学生 PII。

以下 screening 与质量带只记录 2026-07-22 通用方法论候选池的历史口径，不适用于当前用户指定教师视频 V3 总合同；V3 中承继自 V2 的滚动十年、无质量准入规则同样禁止用这些质量带过滤清单。9 份 screened manifest 共 118 条：`high=87`、`medium=31`；平台为 B站 52、网页 66、抖音 0；来源权威类型为官方机构 25、同行评审期刊 38、教育研究网站 3、平台创作者 52。`screening` 只表示旧通用候选进入人工复核的前置门禁，不等于教研批准、正式推荐或学习效果证据。原 `public-link-pilot.jsonl` 的 24 条为 `unscreened` legacy pending 数据，不作为中高质推荐。

2026-07-22 扩充批次在旧快照上新增 65 条严格候选：B站 16、权威网页 49，`high=44`、`medium=21`，覆盖 10 学科和 51 个主要知识小点。B站研究池二审 69 条，保留 16、隔离 53；详细记录见 [`reports/methodology-expansion-2026-07-22.md`](reports/methodology-expansion-2026-07-22.md)。

2026-07-23 用户指定教师优先批次是 V2 生效前的历史快照：当时写入 18 条最高优先指令、18 条身份解析事件，并按旧候选门禁新增 32 条 B站候选、为 6 条既有内容补标签。该批的 `high/medium` 与隔离结论不再构成教师视频采集准入条件；自 2026-07-24 起，窗口内高中教学视频不得因播放量、方法证据或质量分数排除。历史明细见 [`reports/methodology-user-priority-2026-07-23.md`](reports/methodology-user-priority-2026-07-23.md)。

2026-07-24 用户将指定教师采集口径升级为“滚动近十年、范围内高中教学视频不做质量分级、全部最高采集优先级、同知识点按真实发布日期新者优先”，并新增历史“定哥”、地理“羊羊的地理教室”“安迎老师”、政史地“刘勖文老师”。随后 V3 又加入“相容候选中公开粉丝数最高”的账号消歧规则：22 个原始姓名共比较 66 个 B站候选，21 个既有范围 UID 全部保持不变，并追加 24 条粉丝快照身份事件。两轮后续公开面重试累计只追加 67 条账号范围事件（“一化儿”2 条、黄夫人 65 条），其中 1 条黄夫人事件的 `BV1XbrYY4E35` 已存在于石油账号范围，因此净增 66 个唯一 BV；当前共有 10,961 条账号范围清单事件和 10,942 个唯一 BV 号。真实发布日期覆盖 10,961 / 10,961，4,910 条事件映射到候选知识点，生成 6,379 条同知识点新旧排序事件。抖音公开面审计找到 17 名的可核验或候选作者表面、4 名间接证据、1 名未找到精确作者页，但 22 名均无法稳定分页枚举近十年视频。以后用户新增的每位教师都自动继承 V3 口径，先追加原名、学科与身份事件，再进入下一次每日滚动范围。逐教师数量和公开表面缺口见 [`reports/methodology-teacher-video-inventory-2026-07-24.md`](reports/methodology-teacher-video-inventory-2026-07-24.md)，本轮粉丝核验和增量见 [`reports/methodology-teacher-follower-match-2026-07-24.md`](reports/methodology-teacher-follower-match-2026-07-24.md)。

本地 D1 当前实际加载专题 1,208、查询单元 8,154、通用内容候选 142、讲师/机构 112、方法标签 134、指标快照 142、质量审核 166、导入运行 12、查询执行 265、唯一执行单元 111、在线检查事件 321、专题映射审核事件 200、方法映射审核事件 150；教师优先级/身份事件为 42 / 66，教师视频范围/运行/清单/排序历史事件分别为 21 / 25 / 10,961 / 7,509。按每个知识点最大 `computed_at` 读取的当前完整排序快照为 6,379 条，排名错位 0。策略违规 0，通用候选和教师视频批准项均为 0。只追加策略保留旧评分、旧范围和旧事件，不覆盖、不删除。

三 Agent 工作计划从正式库存派生出 10,961 条事件、10,942 个唯一视频、12,392 条学科—教师分配和 13,663 条当前节点匹配，覆盖 22 位教师、9 个学科。这里的 12,392 是分析任务分配，不替代图谱统计中的 11,863 条学科归属。全量 inventory 不保存视频/音频、字幕/转写、帖子全文、原评论或人工方法标注，其 Provider 工作计划 method-ready 仍为 0。另行隔离的 `g3-math-sequences` v2 canary 使用两个最小公开证据包，已写入 1/3/3/2/4/1/1 行分析账本；它只支持学习活动/课程顺序和公开方法标签，最终仍为 `human_review_required`，不能被计作全量库存已可分析或学生推荐。

2026-07-25 审查发现，高中范围分类中至少 57 条标题明确含“初中”，其中 18 条已有知识点映射并形成 61 条 current 候选匹配；这些项目仍为 `pending_review`，尚未进入公开推荐，但说明 10,961 条只能称为账号范围初筛 inventory。分类器、更正事件和 current 投影必须先修复，再生成下一版 matcher。三 Agent 还存在 Fusion 空节点隔离、证据权利门禁复用和单批输出规模风险，真实证据接入前必须按[全面审查报告](reports/comprehensive-handoff-audit-2026-07-25.md)完成 P0。

`GET /api/methodology/catalog` 强制只返回内容推荐状态及最新专题/方法审核事件均为 `approved` 的记录，不能通过查询参数读取候选或已拒绝记录。因此当前 D1 虽有 142 条候选，公开 catalog 仍为空。

当前通用唯一执行查询单元只覆盖 111 / 8,154（1.3613%）。教师视频清单覆盖 21 个已解析 B站公开账号，但其中 9 个存在计数、分页或风控缺口，且尚未形成抖音和其他平台的等价清单；两者都不覆盖私密、已删、隐藏、去索引或平台算法未展示的内容。匿名公开表面只用于最小元数据研究清单；生产级完整性承诺和产品投影仍需匹配用途的官方 API scope 或书面授权。

可从 `apps/web` 执行：

```powershell
npm.cmd run methodology:matrix
npm.cmd run methodology:import
npm.cmd run methodology:import:local
npm.cmd run methodology:priority:integrate
npm.cmd run methodology:priority:import
npm.cmd run methodology:priority:import:local
npm.cmd run methodology:priority:report
npm.cmd run methodology:teacher-videos:daily:prepare
npm.cmd run methodology:teacher-videos:import
npm.cmd run methodology:teacher-videos:import:local
npm.cmd run methodology:stats
npm.cmd run methodology:agents:plan
npm.cmd run methodology:agents:run
npm.cmd run methodology:evidence:verify -- --input ../../data/methodology/evidence/2026-07-27/g3-math-sequences-public-evidence.json
npm.cmd run methodology:codex:import
npm.cmd run methodology:codex:import:local
npm.cmd run knowledge-graph:g3:build
npm.cmd run knowledge-graph:g3:import:local
```

其中 `methodology:import`、`methodology:priority:import`、`methodology:teacher-videos:import` 和 `methodology:codex:import` 都只生成并校验只追加 SQL；对应的 `:local` 命令才应用 D1。正式本地迁移已推进到 `0065`，下一编号 `0066`；`methodology:agents:plan/run` 是正式 Provider 工作流，证据或配置不足时失败关闭。`methodology:codex:import` 只接受固定 Codex 单节点运行，校验证据哈希、三角色、Reviewer 独立性与发布门禁，不能当作任意模型输出导入器；这些候选没有进入补弱 v2 学生流。教师视频每日运行见[每日增量协议](docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md)，最新统计见 `reports/methodology-stats.json`，详细边界见[方法论数据库规范](docs/METHODOLOGY_DATABASE.md)、[多 Agent 分析规范](docs/METHODOLOGY_MULTI_AGENT_ANALYSIS.md)和[采集区说明](data/methodology/README.md)。

项目根目录已提供隐藏输入脚本 `scripts/set-zhipu-api-key.ps1` 和纯文本说明 `智谱API密钥配置说明.txt`。脚本只更新本机 `.env.local` 中唯一的密钥行，并在限流盐为空时使用安全随机数自动生成 `LLM_RATE_LIMIT_SALT`；不会回显密钥或创建明文备份。真实密钥不得发送到聊天。

### 智谱 API 接入（阶段 0.5）

- 沿用封存版 provider：智谱开放平台，Base URL 为 `https://open.bigmodel.cn/api/paas/v4`；
- 通用文本与 AI 助教使用 `glm-4.7-flash`；
- JPG/PNG 视觉解析使用 `glm-4.6v-flash`；仅在明确的 `1305` 平台过载时有限退避，持续过载可受控降级到 `glm-ocr → glm-4.7-flash` 并强制人工复核；
- PDF 先调用 `glm-ocr` 的 `/layout_parsing`，再由结构化分析链处理 OCR 结果；
- 历史真实密钥没有保留在当前项目中，不能恢复。只在本机 `.env.local` 的 `LLM_API_KEY` 中填写新建或现有密钥，绝不要把真实密钥发到聊天、写进文档或提交到仓库。

当前加固边界：

- 发往模型的请求不包含试卷标题或原始文件名；
- 用户点击“开始解析”前，必须明确确认材料已去标识化，并同意对应图片、PDF/OCR 内容发送给智谱；
- OCR 单次文本和整次解析累计文本默认都限制为 `90000` 字符，整份解析总时限默认 `180` 秒；
- 提取、分析和 AI 助教分别执行服务端限流；
- 仅对智谱 `1305` 平台过载最多退避重试两次；账户限额、欠费、权限和未分类 429 不自动重试；
- 试卷提取与分析使用 6 分钟 D1 运行租约；进程中断后可超时接管，旧请求迟到时无权覆盖新结果；
- 智谱适配拒绝 `json_schema` override，不把不兼容配置继续发送给上游；
- 网络错误、认证失败、超时或无效响应都稳定失败关闭，不写入模拟成功结果；
- 本地 `/api/health` 的模型状态只表示“已配置”，不表示凭据或真实调用“已验证”。

## 本地工程运行

首次接入真实模型时，在 `apps/web` 内使用已有 `.env.local`；若该文件不存在，再复制 `.env.example` 为 `.env.local`。非密钥配置沿用上面的智谱方案，用户只在本机填写 `LLM_API_KEY`；`.env.local` 已被 Git 忽略，不要把密钥发到聊天、写进文档、提交到仓库或写进 HTML。至少需要：

- `LLM_API_KEY`：用户本机填写的智谱服务端密钥；
- `LLM_RATE_LIMIT_SALT`：本机限流哈希盐；
- 智谱 Base URL、API 模式、provider 标签及文本/视觉/OCR 模型配置。

日常开发和直接查看当前代码，使用固定端口启动：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd run dev -- --host 127.0.0.1 --port 8788
```

打开 `http://127.0.0.1:8788/`。`localhost` 与 `127.0.0.1` 都指向本机；显式 `--port 8788` 是为了固定端口，避免工具自动换端口。启动器会自动应用本地 D1 migration，终端必须保持运行。

启动时若出现 `Missing required secrets`，基础数据库和普通页面仍可运行；真实解析、分析和 AI 助教只有在本机服务端模型配置完整且凭据有效时才可用。不要把密钥贴到聊天或写入文档。

需要验证不可变生产构建快照时使用：

```powershell
cd "D:\PhD\AI教育\apps\web"
npm.cmd ci
npm.cmd run build
npm.cmd run start -- --host 127.0.0.1 --port 8788
```

`npm.cmd ci` 用于首次或干净环境安装锁定依赖；已经安装且 `package-lock.json` 未变化时可跳过。`dist` 不进入仓库，所以首次生产快照启动或代码更新后必须先构建。`dev` 和 `start` 启动器都会应用本地 migration；`npm.cmd run db:migrate:local` 仅在需要显式预处理数据库时单独运行。

等待终端显示 `Ready` 后打开 `http://127.0.0.1:8788/`。必须保持该终端运行；关闭终端后浏览器会显示 `ERR_CONNECTION_REFUSED`。双击 HTML 只能看静态外壳，不能使用数据库、文件和 LLM。

质量命令：

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd test
```

## 数据、隐私与合规边界

- 阶段 0.5 只使用去标识化测试试卷，不录入真实姓名、学校、班级、学号、手机号、监护关系或其他可识别未成年人信息；
- 上传只把文件保存到本地私有 R2，结构化数据保存在本地 D1；当用户主动触发解析、分析或 AI 功能时，对应图片、PDF/OCR 内容或受控上下文会发送给智谱 API 处理，因此模型推理不是完全离线；
- 触发 AI 前必须提示数据将由智谱处理，并提供删除原文件和全部派生数据的能力；
- 密钥只保存在服务端私有环境，不进入浏览器、静态包、仓库或日志；
- D1 保存结构化元数据，R2 保存私有文件；不把大文件塞进数据库；
- 地区评分规则、强基政策、竞赛规则、题目答案和正式内容必须有来源、年份、版本与审核状态；
- 当前不得公开收费、招收真实学生或开展真实学校试点。

中国境内发布门槛见[合规基线](docs/CHINA_LAUNCH_COMPLIANCE.md)。

## 文档入口

| 文档 | 用途 |
|---|---|
| [阶段 0.5 本地 MVP](docs/STAGE_0_5_LOCAL_MVP.md) | 当前功能范围、数据流、API、实施步骤和退出条件 |
| [发展路线图](docs/ROADMAP.md) | 从原型、本地 MVP、内容/资料/Provider 验收到三赛道、教师、学校、平台，最后才做公网生产的顺序 |
| [项目交接](HANDOFF.md) | 当前状态、不可丢失决策、阻塞项和下一步 |
| [产品蓝图](docs/PRODUCT_BLUEPRINT.md) | 产品定位、赛道、年级、图谱、角色和平台边界 |
| [MVP PRD](docs/MVP_PRD.md) | 详细需求和证据标准；阶段编号以本 README 与路线图为准 |
| [领域与数据架构](docs/DOMAIN_ARCHITECTURE.md) | 数据分域、权限、审计与迁移原则；阶段编号以新路线图为准 |
| [首批数学内容规格](docs/FIRST_MATH_CONTENT_SPEC.md) | 数学内容、题目、证据与教研审核标准 |
| [平台自营高中内容下一工作流](docs/SELF_OWNED_HIGH_SCHOOL_CONTENT_PLAN.md) | 缩放/顺序解锁完成后的内容建设顺序、数据库计划、验收与所需材料 |
| [考试基础资料库](docs/FOUNDATION_EXAM_CORPUS.md) | 高考、强基和五大学科竞赛的覆盖口径、分区、来源权利、数据库与当前缺口 |
| [基础资料采集区说明](data/foundation/README.md) | manifest 状态、文件审计、提取、只追加导入、每日增量、统计和重试规则 |
| [基础资料库每日更新](docs/FOUNDATION_DAILY_UPDATE.md) | 官方来源发现、锁、候选格式、原子合并、版本留存、失败恢复和运行报告 |
| [教学方法资料库规范](docs/METHODOLOGY_DATABASE.md) | 通用三年基线、用户教师滚动十年清单、30 张方法论域表、专题矩阵、在线检查、标签审核、覆盖口径及合规边界 |
| [方法论多 Agent 分析规范](docs/METHODOLOGY_MULTI_AGENT_ANALYSIS.md) | extractor、fusion、独立 reviewer 的证据合同、分歧讨论、候选边界、运行与存储口径 |
| [教师视频每日增量](docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md) | 用户指定教师最高优先、无质量分级、同知识点新者优先、只追加采集与失败恢复 |
| [教学方法资料采集区](data/methodology/README.md) | 公开链接试点、矩阵与 manifest 布局、只追加导入、统计命令和当前缺口 |
| [高三九科知识图谱设计](docs/G3_ALL_SUBJECT_KNOWLEDGE_GRAPH_DESIGN.md) | 九科差异化本体、匹配证据、全节点投影、交互和验证契约 |
| [高三九科图谱数据说明](data/knowledge-graph/README.md) | 当前 765 节点/1,400 边、matcher 快照、只追加历史和审核边界 |
| [中国境内发布合规基线](docs/CHINA_LAUNCH_COMPLIANCE.md) | 网站、教育、未成年人、数据和 AI 的 Go / No-Go 清单 |

## 当前下一步

1. 把 31 个地区的 2026 卷型映射从二手核验逐项补为一手官方证据；不能用 31/31 资料槽位冒充数据覆盖。
2. 合法取得可公开使用的地方/全国评卷流程、评分参考或样卷，由人工在 live D1 完成来源、关联和 Profile 审核；产品继续在未批准时回退全国通用。
3. 补齐拟开放年级、赛道、学科和专项的内容，并完成教师/教研、题目权利、方法论和真实学生样本质量审核；10 张 Demo 卡和高一 14 节点 candidate demo 都不能代表正式内容完成。
4. 在本地或隔离验收环境逐条关闭真实 OCR/LLM Provider 门禁；当前 HTTP `429` / 智谱 `1305` 仍为 NO-GO，旧 Provider PASS 不能替代当前成功证据。
5. 在不提供公网用户入口的前提下，继续验收自营学生三赛道、教师、学校和教育服务平台闭环；候选链接、标题匹配和页面可见都不能替代正式批准。
6. 持续重跑第 6 步审计，分别记录内容、地区评分和最终公网生产门禁；高一数学 candidate demo 的 `READY_FOR_CANDIDATE_DEMO` 不自动放行任何正式范围。
7. **最后才做公网生产**：配置真实 Cloudflare D1/R2、身份/OIDC、监控、备份与删除传播、未成年人同意/隐私及 SLO/成本；在外部环境完成 10 万不同合成主体的生产负载和并发验收后，才申请公开上线。本机 10 万合成通过不能写成公网支持，也不要求采集 10 万名真人数据。

迁移维护状态：正式 migration 当前到 `0065`、下一编号 `0066`；独立 `test` 迁移链仍不得创建冲突编号。

### 2026-11-01：0.5.0 不限设备与一键启动修复

已取消P24/S24设备数量和目录绑定限制；原签发时起24小时、在线核验、吊销与产品/源码分权保留。修复启动报错后窗口消失，桌面指定目录高三页HTTP200。完整47文件与累计补丁已上传并逐文件回读校验，提交1200b93。详见[本轮报告](reports/unlimited-devices-startup-2026-11-01.md)。

</details>

<details>
<summary id="english">English</summary>

## English

# Three-Track AI Teaching and Learning System for Senior High School

> **Latest project status (2026-12-11):** This repository contains the source code, data contracts, migrations, tests, and project documentation for an AI teaching and learning platform for Chinese K–12 education, with a focus on senior high school and the Gaokao. The runnable build is currently a local Stage 0.5 validation version; it must not be described as a production-approved public education service. Recent work fixed spatial-vector matching from the weakness list to point-by-point learning and filled the comprehensive assessment question pool. New cards, exercises, and assessments are synthetic platform content marked `demo_only`. Tests use anonymous local sessions and local D1/R2; they contain no real student accounts or real exam files.

## Quick start

1. Install Node.js `22.13+`.
2. In `apps/web/`, copy `.env.example` to a local `.env.local` and configure any required model credentials locally. Do not commit `.env.local`, `.dev.vars`, or real user data.
3. In `apps/web/`, run `npm ci`, then `npm run dev -- --host 127.0.0.1 --port 8788`.
4. Keep the terminal running and open <http://127.0.0.1:8788/product/> in a browser. The startup script applies local migrations automatically.

Before submitting changes, run `npm run lint`, `npm run build`, and `npm test` from `apps/web/`. Real-model validation, academic review of production question banks, regional scoring evidence, and public-production gates still require separate completion.

The public repository excludes local `.env.local` files, credentials, D1/R2 databases, Wrangler state, logs, caches, and backups. Recheck Git ignore status before uploading.

### Historical delivery checkpoints

> **2026-11-01: 0.4.0 standalone cloud licensing fix.** A standalone licensing service was deployed to the Supabase Yang LI organization selected by the user; the actual Singapore-region price was USD 0/month. The 11 original licenses, 4 device bindings, 15 replay-prevention records, and original expiry dates were retained. It remains compatible with P24/S24 and does not forward old Sites access credentials. The local issuance menu now uses the new service. The user confirmed that, in China without a VPN, the patched high-school page worked after installing dependencies and keeping the terminal running. Checks passed: 21 real-cloud protocol checks, 28 diagnostics, 16 complete runs, 15 source-code HTTP checks, dependency preflight, and security checks. The complete 45-file release and cumulative 16-file patch were uploaded to `main` in commit `8c09a33`; remote sizes and SHA-256 hashes matched. The latest directory deletion commit `30f1d68` and original root README were retained. Core encrypted packages, ownership markers, and 70 original migrations were unchanged. Real keys were not committed or included in cloud licensing. A one-click startup path was added for first-time dependency installation. See the [migration and delivery report](reports/supabase-license-migration-2026-11-01.md), [local license issuance guide](docs/OWNER_LICENSE_ISSUANCE.md), and [latest handoff](HANDOFF.md).

> **2026-11-01: license startup investigation and complete re-upload checkpoint.** At the user's further request, the complete 0.3.1 release directory and a 10-file diagnostics patch were re-uploaded to `AI-Education/` in the original private GitHub repository, commit `c84cc9e`; all 35 remote file sizes and SHA-256 hashes matched. The prior deletion commit `0844c09` and root README were retained. The “save license” message was corrected to distinguish entry-point 403, license errors, version limits, and device limits. A redacted diagnostic tool was added; it consumes no device slot and obtains no decryption key. Checks passed: 21 diagnostics, 31 protocol checks, 8 configuration checks, and 16 complete runs after formal HTTPS licensing. The standalone test license was revoked; the other party's license was neither bound nor extended. Product/source encrypted packages and additional core-source encryption were unchanged; real keys and private codes were not uploaded. **The affected user's computer in China, without a VPN, was off and no response body was obtained. The cause and direct-connect behavior remain to be retested on that computer; the 403 must not be declared resolved.** See the [investigation and upload report](reports/license-startup-403-2026-11-01.md) and [latest handoff](HANDOFF.md).

> **2026-10-31: dual-group manual license delivery checkpoint.** Per the user's final choice, cross-repository links were removed, full local operation was retained, and the possibility of reverse engineering was accepted. Version 0.3.0 issues product P24 and non-core source S24 separately; each license lasts 24 hours from owner registration and requires a new code after expiry, with no automatic renewal. The new private licensing service was deployed. The 31-file remote archive in GitHub commit `31956b8` matched SHA-256 file by file; the user's deletion of the old directory was retained and the original root README was unchanged. Delivered: 109 encrypted product files, 10 approved source files, 96 additionally encrypted core-source files, ownership documentation, and provenance fingerprints. Checks passed: 31 protocol, 12 encryption, 8 configuration, 16 local/formal product self-checks, 15 source HTTP checks, full-stack D1, and real expiry/browser checks. All 151 tables were preserved; no real model was called. Private keys, license codes, and user data were not uploaded; core-source keys are not present in the server's issuable mapping. See the [delivery report](reports/dual-license-delivery-2026-10-31.md), [owner issuance guide](docs/OWNER_LICENSE_ISSUANCE.md), and [latest handoff](HANDOFF.md).

> **2026-10-31: 24-hour online licensing delivery checkpoint.** At the user's request, the private licensing service and updated version were deployed to GitHub in commit `d21979a`; each of 21 downloaded remote files matched the local SHA-256. The remote README deletion was retained, and startup instructions were placed in `docs/RUNNING.md`. Online verification at every startup, licenses lasting at most 24 hours, automatic renewal, and shutdown at expiry were validated; local learning data was retained. Checks passed: 24 protocol, 7 configuration, 16 local runs, the original full-stack D1 regression, another 16 runs with formal HTTPS, and real revocation rejection. After a 50-second signed license was stopped, all 151 tables remained intact. The 108 internal runtime files matched the prior digest. Real credentials, original core source, and student data were not uploaded; the private activation file remains separately stored. The old package cannot be remotely retrieved. Real-model, curriculum-review, and public-production gates remain unchanged. See the [delivery report](reports/github-online-authorization-2026-10-31.md).

> **2026-10-31: GitHub encrypted delivery checkpoint.** The user had authorized upload after verification. Ninety-four owned modules were locally obfuscated, rebuilt, and encrypted with AES-256-GCM. The complete platform, senior-high pages, backend, graph, and 70 migrations remained in 108 runtime files. Eighteen allowlisted files were uploaded to the private repository `Xaaa06/GRP202626/AI-Education/`, commit `5a3aaed`; SHA-256 hashes of each downloaded remote file matched. The original repository README was unchanged. Real keys, original source, research workflows, and real user data were not uploaded; the unlock file remains local. The hardened build's 16 self-checks, original full-stack D1 regression, browser, and hidden-input checks passed. Real-model and public-production readiness were not validated in this round. See the [upload report](reports/github-encrypted-upload-2026-10-31.md) and [current handoff](HANDOFF.md).

> **2026-10-20: PDF parsing repair checkpoint.** The OCR synthetic probe returned `429 / 1113` (insufficient balance or resource package), now classified as `provider_quota_exhausted` rather than a cooldown. The local path is `pdf_text_layer → glm-4-flash-250414`. After the user's explicit consent, a real retry on the original seven-page exam succeeded: 19 questions, extraction version 1, total extracted score `92/150`, in about 81 seconds. After refreshing Chrome, the result and review reminder remained and the old failure card disappeared. All questions remain pending human correction; formulas, diagrams, and annotations still need comparison with the original. The send confirmation is now an in-page dialog with explicit confirm and cancel. Final Node checks were `284/284`; lint, build, Cron, and D1 E2E passed. Scanned-document OCR resource and production gates remain unresolved. See the [repair report](reports/ocr-fix-2026-10-20.md).

> **2026-10-20: text LLM repair checkpoint.** The local setup now uses `glm-4-flash-250414` from the same account, with the former `glm-4.7-flash` retained as a commented fallback. The tutor schema was completed, the issue where the schema was repeated as an answer was corrected, model-compatible parameters are sent, and failed tutor questions persist with cooldown after refresh. The real page tutor succeeded. A real analysis HTTP request on an independent synthetic exam returned `201 / succeeded` with one request, correct evidence, and a `7/10` total. Final Node checks were `276/276`; lint, build, Cron, and full-stack D1 E2E passed. PDF/image OCR and the user's original exam were not fully rerun, so existing OCR and production gates are not cleared. See the [repair and validation report](reports/llm-fix-2026-10-20.md).

> **2026-10-20: LLM runtime check.** The local service at `127.0.0.1:8788` was restored and the UI could initiate a real request, but the Zhipu minimal text probe returned HTTP `429 / 1302` (account rate limit), and the browser tutor call returned `429 / provider_overloaded` (platform overload). The real provider remains **NO-GO**; `configured` in the health endpoint and unlimited local attempts do not prove upstream availability. Targeted regression passed `55/55`; model configuration and release status were unchanged. Opening the page also triggered existing 24-hour anonymous-data expiry cleanup; no complete recovery snapshot was retained this round. See the [runtime check](reports/llm-call-check-2026-10-20.md).

> **2026-09-09: latest authoritative checkpoint.** Formal migrations reached `0066_grading_auxiliary_expansion_2026_09_09.sql`; the next number is `0067`. All nine candidate scopes remain approved for a protected internal version. Future candidates with valid contracts apply automatically without a numerical cap. Public release remains after all content, review, privacy, and capacity gates.
>
> **Latest grading-material status:** The auxiliary research library contains 212 unique public links: 69 official first-party sources, 71 school/teaching-research or other secondary reposts, 42 commercial question banks, and 30 community links. This 2026-09-09 batch added 10 links, identified one historical duplicate, and isolated two; the cumulative 30 rejected items and 3 duplicates have no internal approval. All 31 regions have research leads, but legally public, product-usable, question-level mathematics marking schemes remain `0/31`; regional style remains `SAFE_FALLBACK_ONLY`.
>
> **Grade 10 and release order:** The nationwide full audit is `READY_FOR_G1`; the Grade 10 mathematics candidate demo has 5 topics and 14 nodes and is `READY_FOR_CANDIDATE_DEMO`. This only means the internal candidate workflow runs; it is not a formal course or mastery conclusion. Public release remains the final step after content, teaching review/rights, real provider, real Cloudflare/D1/identity, and external capacity validation.
>
> **Capacity and validation:** On the current migrations/schema, a recheck with 100,000 distinct local synthetic subjects used runId `1304dc27-0c68-4618-9afe-d6bd88ba8459`, throughput `2144.47 bundles/s`, and database size `274.68 MiB`; isolation, deletion, and recovery passed. This is not proof of 100,000 real people or public capacity. Full automation was `270 total / 270 pass / 0 fail / 0 skip`; build, TypeScript/ESLint, full local migrations, Cron, and teacher/student/school D1 E2E passed. Real external production validation remains `BLOCKED`.
>
> See the [unbounded acquisition plan](reports/official-source-research/grading-acquisition-unbounded-plan-2026-08-28.md), [deduplicated batch of 153](reports/official-source-research/grading-auxiliary-expansion-merged-2026-08-28.md), [internal approval record](reports/internal-preview-owner-approval-2026-08-28.md), and [nationwide personalization gap audit](reports/nationwide-personalization-gap-audit-2026-08-28.md).

> **2026-08-28: earlier nationwide and personalization checkpoint (historical; superseded above).** Engineering foundations for requested items 1–5 were complete, but the full audit in item 6 still had five real material/production gates outstanding. The workflow therefore stopped as agreed, and item 7, Grade 10 mathematics, remained `PAUSED` and was not implemented. The Henan fixed-slice notes below are historical engineering evidence only; they do not show that the nationwide product, regional formal scoring, or formal curriculum is complete.
>
> The formal migration chain then reached `0060_grading_content_digest_binding.sql`; next was `0061`. Migrations `0051–0060` covered clickable round-by-round learning history; learner growth profiles and a growth agent; nationwide and 31-region selection; scoring sources/profiles/comparison agent; continuation with full papers or one/multiple knowledge-point practice for senior-high students; a topic-gap agent; production-subject isolation and traceable deletion; cross-tenant consistency; append-only human-review events; scoring-content digest binding and latest-decision-wins. The tutor also looked up the same server-side exam from the analysis, plan, loop, or goal before deciding region, year, and paper type; conflicts or unauthorized access fail closed.
>
> Regional scoring context is available only when the paper type has first-party official verification, its source/link/profile have human approval, and grade, subject, year, and paper type match uniquely. Any missing condition falls back to national-general context. It is teaching guidance only: `formalScoring=false` and `humanReviewRequired=true`. The nationwide study had **31/31 research slots**, including missing/unavailable items; this is not 31/31 data coverage. It had 96 candidate records and 53 unique government or official links. Only 3/31 regions had evidence precisely supporting the 2026 official paper type; publicly usable question-level marking schemes were 0 and product-approved profiles were 0.
>
> **Growth and topic thresholds:** With fewer than 3 comparable, scoreable rounds, defaults are `entry=110 points / exit=80%`. At 3 or more rounds, an agent may adjust from personal history within `entry 105–120 / exit 75%–88%`. Comparisons always use strict `>`; equality does not pass. Each topic program freezes its thresholds, rationale, evidence rounds, and version, and always keeps `formalMastery=false`. Unknown or unreviewed topics do not generate tests; they are recorded as pending classification/content gaps.
>
> **100,000-subject boundary:** Local synthetic v2 passed isolation, query, deletion, recovery, and integrity validation with 100,000 distinct subjects. Final runId was `74ae10f9-070f-4fc0-a00c-e58bc8aa80ac`; insert time was 48.382 seconds and database size 273.98 MiB. After deleting 100 subjects, no business data or either rate-limit bucket remained; there were 100 random tombstones, `integrity_check=ok`, and zero foreign-key violations. This proves only the local synthetic mechanism, not 100,000 existing users or production capacity, and does not require collecting data from 100,000 real people. Real identity/OIDC, Cloudflare D1/R2 concurrency and quotas, backup deletion propagation, minors' consent/privacy compliance, real SLO/cost, and external deployment validation remain for the final stage; they will not proceed before content, teaching, source/rights, and provider validation.
>
> **Validation at that time (historical):** `npm.cmd run lint`, production build, Cron, full-stack D1 E2E, and local D1 migrations `0054–0060` passed. Node reported `216 total / 215 pass / 0 fail / 1 Windows symlink-capability skip`. Item 6 was then `BLOCKED / G1 PAUSED`; see [`reports/nationwide-personalization-gap-audit-2026-08-27.md`](reports/nationwide-personalization-gap-audit-2026-08-27.md) for historical context. The 2026-08-28 audit later reran as `READY_FOR_G1 / UNLOCKED`, as reflected in the top checkpoint and current report. The real OCR `provider_overloaded` NO-GO was unchanged.

> **2026-08-12: full repair checkpoint for the Grade 12 mathematics weakness list.** This round modified and validated only the Stage 0.5 fixed slice `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. The screenshot's “no card yet” for `finding-3 / finding-8` was not missing data: local D1 already held 10 complete `demo_only / platform_synthesis_draft` cards, 30 graduated exercises, 31 comprehensive questions, 19 full-paper questions, and 80 step-by-step explanations. The matcher read only the finding summary and ignored its verified source quote and corresponding confirmed question stem. Matching now tries the summary first; only when it cannot decide uniquely does it add that finding's own verified quote and cited confirmed question stem. Ambiguity still means rejection; unrelated fallback cards are not used. A read-only recheck of all 19/19 confirmed questions in the user's paper `24` found 8/8 unique matches: `complex / approximation / derivative_parameter_discussion / ellipse / monotonicity / telescoping_sequence_sum / probability_expectation_order / conic_eccentricity_distinction`.

> **2026-08-11: OCR connectivity and current validation checkpoint.** The initial page error `provider_unavailable` was traced to the local website process having no external-network access. After restarting `127.0.0.1:8788` from normal PowerShell with network access, the same desktop-marked PDF could reach Zhipu, but real `accept:live prepare` returned HTTP `429 / provider_overloaded` (Zhipu code `1305`) after about 52 seconds. This is a temporary Zhipu platform overload, not a student answer, PDF, local unlimited-attempt quota, or token-limit issue. The network reachability issue was cleared, but real OCR in this round remains **NO-GO**. Wait for the page countdown and retry explicitly; historical PASS results and `/api/health`'s `configured` status do not prove success in this run. Startup and error-differentiation steps are in [`apps/web/README.md`](apps/web/README.md#ocr-本地故障排查与真实验收).

> **2026-08-11: detailed Grade 12 mathematics instruction and worked solutions checkpoint.** The Stage 0.5 scope remained `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. Ten weakness cards gained 7–9 actionable method steps and at least one original example each. Every example is explained in 5–7 steps, with a final answer, self-check, and common traps. Thirty point-by-point exercises and 31 comprehensive questions gained a fixed five-part explanation (identify the goal, choose the method, derive step by step, verify the answer, flag common errors). Each of the 19 full-paper questions gained problem reading, method, derivation, answer/rubric verification, and pitfalls; multiple-choice items include option analysis, and open-response questions use the existing demo rubric.

> **2026-08-11: two-level assessment checkpoint for Grade 12 mathematics.** Stage 0.5 remained limited to `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. After a point-by-point answer is submitted, grading appears in place; the page no longer scrolls back to the top. After all weak points are completed, a mixed-format comprehensive test covering the current goals appears first, with one question per weak point. Any combination includes at least one non-single-choice item (such as fill-in or open response), and covers single choice, multiple choice, fill-in, and open response when the pool allows. Submitting this comprehensive test does not end the round; on the same page it directly generates a full-paper demo of `19` questions, `150` points, and `120` minutes (`8` single-choice, `3` multiple-choice, `3` fill-in, `5` open-response). Only after the full paper is submitted do non-perfect items continue to another content-card round; a fully correct paper records `demo_completed`.

> **2026-08-10: current Grade 12 mathematics weakness-learning v2 checkpoint.** Stage 0.5 still validates only `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. The weakness list is generated directly from `analysis.findings` that passed structure and evidence checks. Each weak point retains original-question evidence, knowledge/method type, priority, and corrective advice. After learning starts, the server opens one weak point at a time: concept explanation → method steps → common errors → easy/medium/Gaokao-level exercises. Only after all three levels have been attempted may the local demo record `demo_mastered` and unlock the next point. Regardless of correctness, this is only completion of the test workflow, **not formal mastery, score prediction, or an approved curriculum conclusion**.

> **2026-08-10: `invalid_output / duplicate_key` repair and real recheck checkpoint.** The user's latest failed run on `26.4`, `37cca4ba-ddee-4754-81e9-0bed8121d17d`, was confirmed to have completed two Zhipu requests and stopped normally. It was strictly rejected because the model repair candidate repeated at least one internal key in a group among `strengths / findings / nextSteps`; this was not a local quota, token truncation, or provider overload. The new provider-output boundary now requires item n to use exactly `strength-n / finding-n / step-n`; the schema, initial prompt, and repair also constrain `sourceFindingKeys`. The generic historical report contract is unchanged; the server does not rewrite model keys, analysis, or evidence. A real recheck used the original 19 confirmed questions from `26.4` in an isolated anonymous session: run `f18befb0-27ae-4954-8eda-25c9f145bb8a` succeeded after one provider request in about 27 seconds. The report was `92/150`, with 4 strengths, 8 findings, 4 next steps, and 18 evidence citations whose ownership, question number, and original text all passed.

> **2026-08-10: temporary unlimited local testing checkpoint.** At the user's request, attempt limits for parsing, diagnostics, and AI tutoring were paused only for `localhost / 127.0.0.1 / IPv6 loopback`; the page header says “Local testing: unlimited.” Public URLs retain their minute/Beijing-calendar-day limits. Provider overload, account limits, timeouts, structure checks, and evidence checks remain in force; failures are not represented as success. Existing quota buckets were not deleted, no migration was added, and no model call was triggered. Close the central local-testing switch to restore the previous local limits.

> **2026-08-10: diagnostic-report attempt-quota visibility checkpoint.** Scope remained limited to the Stage 0.5 slice `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. In restricted mode, the local `paper.analysis` attempt quota remains 2 per minute and 10 per Beijing calendar day. Temporary unlimited local testing is shown explicitly as “unlimited.” The shared network layer does not expose another session's exact usage. This is not the Zhipu account balance and does not establish provider availability. Quota state comes from the fixed read-only endpoint `GET /api/ai/quota`; refresh or repeated reads do not consume attempts or trigger a model call. No D1 migration was added.

> **2026-08-10: full repair checkpoint for Grade 12 mathematics exam diagnosis.** This round handled only the Stage 0.5 slice `Grade 12 / General Gaokao / Mathematics / Henan / 2026 National Paper I`. The desktop-marked exam was checked page by page: 7 pages and 19 questions, with matching question numbers, per-question scores, and maxima; total remains `92/150`. Through the product's human-confirmation interface, 9 database text fields across 8 questions (10 non-equivalent content issues) and 19 incorrect physical page numbers were repaired; all 19/19 items are now `confirmed`, while old analyses remain for audit and are marked stale.
>
> The provider boundary follows Zhipu's current error codes, rate-limit guidance, and structured-output behavior: `1302 → provider_account_rate_limit`, `1305 → provider_overloaded`, other 429 responses → `provider_rate_limit`. Only 1305 is automatically retried, respecting `Retry-After`, deadlines, and jittered backoff. `json_schema` is not incorrectly treated as a supported Zhipu response format; `json_object` plus strict local validation is used. Success/failure audits use safe v3 metadata, recording request ID, tokens, `finish_reason`, and output length, but not candidate text or student content.
>
> The analysis contract no longer asks the model to return question numbers, long UUIDs, or verbatim mathematical text. Each request creates temporary identifiers such as `item-1` and splits confirmed fields into contiguous evidence snippets of at most 480 characters. The model selects only an `evidenceId`; the server restores the real item ID, question number, field, and original text, then checks unknown evidence, fields, continuity, finding keys, and plan links. Analysis input has a hard budget of 64,000 source characters and 192 evidence snippets for the entire exam; over-budget requests return 422 before model invocation, quota counting, or run creation. Evidence chunking and repair-candidate truncation avoid splitting Unicode surrogate pairs. The UI allows manual correction of original-file page numbers; old failures are hidden while a new request is in progress; provider cooldown is isolated by paper ID; 1302, 1305, and ordinary 429 are displayed separately, and the countdown does not automatically issue a request.
>
> Prior targeted diagnosis/transport/UI regression `46/46`, local unlimited/quota/diagnosis regression `39/39`, key-contract regression `18/18`, and the latest baseline of lint, production build, Cron, and full-stack D1 E2E passed. Node automation was `192 total / 191 pass / 0 fail / 1 Windows symlink-permission skip`; this round's final targeted check was `51/51`. The existing anonymous Chrome session verified visibility of the persistent failure card, fixed error code, and single “Retry exam parsing” button for paper 24. This verifies the UI retry path only, not OCR or a full browser GO. The restricted-mode quota bar had previously been checked at 1280px / 720px / 390px; current `GET /api/ai/quota` returns `limitMode=unlimited_local`. The real issue chain was localized layer by layer and remains fail-closed; broader real-browser/keyboard and student-sample quality validation is still incomplete, so Stage 0.5 cannot be declared complete based only on this technical recheck.


[Back to Chinese / 返回中文](#中文)

</details>
