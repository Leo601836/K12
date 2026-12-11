# 2026 高考数学西部与中南 16 地官方资料候选报告

观察日期：2026-08-28  
范围：河南、湖北、湖南、广东、广西、海南、重庆、四川、贵州、云南、西藏、陕西、甘肃、青海、宁夏、新疆。

## 结论

本轮没有在任何一个地区的 2026 省级官方一手文件中找到“本地区数学明确使用全国一卷或全国二卷”的直接表述，因此精确卷型确认数为 **0/16**，现有项目映射不得因本报告升级为官方来源。

共形成 **51 条**逐项记录，涉及 **25 个不重复官方域名链接**。其中 23 个链接可作为一手或有限的一手候选，2 个跨地区政府转载页只保留为追查原文的线索，未作为广东、贵州本地官方证据采用。公开的 2026 数学逐题评分参考、给分样卷或题目级评分细则仍为 **0/16**。

## 检索方法与命令

本轮先完整读取并执行 `agent-reach` 的 `SKILL.md`、`references/search.md` 和 `references/web.md`。使用的检索命令/模板如下：

```text
mcporter call exa.web_search_exa query="<地区> 2026 高考 数学 全国卷 评卷 评分标准 site:<官方域名>" numResults=8 --output json
web.search_query: "site:<省政府/教育厅/教育考试院域名> <地区> 2026 普通高考 数学 全国统考 全国一卷 全国二卷"
web.search_query: "site:<省政府/教育厅/教育考试院域名> <地区> 2026 高考 评卷 网上评卷 评分参考 样卷 答题规范 成绩复核"
web.open: 对命中的官方页面或 PDF 逐一打开核对标题、发布主体、日期和正文边界
```

Exa 首次在受限网络中返回 `EACCES 198.18.0.25:443`，获准重试后可用，但结果主要是媒体、培训机构或聚合站。按照任务规则，这些结果全部排除，随后以官方域名定向检索和原页面核验为主。每个地区至少分别执行了卷型/命题归属与评卷/评分资料两组查询。

## 可用程度

- 精确“全国一卷/全国二卷”省级一手确认：0 个地区。
- 能证明“全国统考科目”或“教育部教育考试院命制”等较粗层级的地区：只能按下表逐条使用，均不能升级成卷号映射。
- 直接且较具体的本地评卷流程候选：河南、重庆、四川、云南、甘肃、新疆，共 6 地。
- 只找到评卷时间、年度计划或预算基础设施：湖南、西藏、陕西、宁夏，共 4 地。
- 本地评卷流程完全缺失：湖北、广西、海南、青海，共 4 地。
- 广东、贵州各有 1 条跨地区政府转载线索，但不作为本地官方证据采用。
- 公开逐题评分细则或评卷样卷：0 地。
- 明确写出评分资料保密：重庆、四川；另有湖南、甘肃、新疆公开了成绩复核或答卷访问边界，但仍未公开题目级评分材料。

## 使用边界

1. `marking_process` 只说明答卷怎样扫描、分发、复评和质检，不能直接转换成“当地给分更宽/更严”。
2. `answering_guidance` 只可用于规范答题与扫描识别提醒，不能当作评分标准。
3. `item_scoring_reference_or_sample` 标为 `missing`、`confidential_not_publicly_usable` 或 `official_access_boundary_no_public_item_rubric` 时，不得用媒体、教辅、往年材料或其他省份资料补位。
4. 所有候选均为 `pending_review` 边界，未取得内容再发布、训练或推荐批准。
5. 本轮没有修改共享 mapping、manifest 或 schema。

## 逐项候选与缺口

JSON 文件是结构化事实源；下表逐条镜像其字段。

| 地区 | artifact_type | source_title / source_url / publisher | published_at / observed_at | evidence_excerpt | proposed_provenance / status | rights/review boundary | selection_reason |
|---|---|---|---|---|---|---|---|
| CN-41 / 河南 | `math_paper_assignment` | [河南省2026年普通高等学校招生工作规定](https://xcoss.henan.gov.cn/typtfile/20260427/cc9d5c1a332341f0a7d9223f54f0cf62.pdf)；河南省教育厅／河南省教育考试院 | 2026-04-27 / 2026-08-28 | 该官方招生文件覆盖2026年高考组织与评卷，但本轮可检索内容未给出河南数学对应全国一卷或全国二卷的明确表述。 | `official_primary_partial` / `exact_paper_family_missing` | 只能证明官方招生与评卷制度存在；不得据此把河南映射为全国一卷或全国二卷，全文仍需人工复核。 | 保留为已检查的省级一手总则，同时明确卷型映射缺口。 |
| CN-41 / 河南 | `marking_process` | [河南省教育考试院网上评卷技术服务项目](https://zhoukou.zfcg.henan.gov.cn/cmsweb81e27e/henan/cgxx/cggg/webinfo/2025/12/10/1892787.htm)；河南省政府采购网／河南省教育考试院 | 2025-12-10 / 2026-08-28 | 项目服务期覆盖2026年高考数学，公开范围包括答题卡设计扫描、客观题评分、主观题网上评阅、复核、数据分析和人员培训，AI仅作辅助质检。 | `official_primary` / `candidate_pending_review` | 属于政府采购流程与技术能力证据，不是学科评分尺度或逐题给分标准；采购材料中的保密内容不得外推。 | 目前找到的河南2026数学网上评卷最具体官方过程证据。 |
| CN-41 / 河南 | `item_scoring_reference_or_sample` | 未找到2026河南高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 官方检索只找到评卷制度和技术服务信息，未找到可公开使用的数学逐题评分细则、标准答案给分表或评卷样卷。 | `missing` / `missing_official_2026_evidence` | 不得以采购需求、媒体报道或往年材料代替2026逐题评分依据。 | 显式记录缺口，防止流程证据被误当作评分细则。 |
| CN-42 / 湖北 | `math_paper_assignment` | [省教育厅关于做好2026年普通高等学校招生工作的通知](https://jyt.hubei.gov.cn/zfxxgk/zc_GK2020/qtzdgkwj_GK2020/202605/t20260522_5942186.shtml)；湖北省教育厅 | 2026-05-22 / 2026-08-28 | 官方通知页面可确认2026招生文件存在，但正文主要以图片附件呈现；本轮可检索文本不能确认数学为全国一卷还是全国二卷。 | `official_primary_partial` / `exact_paper_family_missing_manual_ocr_needed` | 不能从通知标题或二手检索摘要推断具体卷型；如后续OCR附件，仍须人工核对原图。 | 作为湖北省级一手政策入口保留，并标注当前机器可读限制。 |
| CN-42 / 湖北 | `answering_guidance` | [2026年高考温馨提示（三）：规范答题，避免失分](https://www.hbea.edu.cn/html/2026-05/15866.html)；湖北省教育考试院 | 2026-06-04 / 2026-08-28 | 数学使用A3答题卡；选择题用2B铅笔，非选择题用0.5毫米黑色签字笔，并必须在题号对应区域内作答。 | `official_primary` / `candidate_pending_review` | 仅可用于答题规范、扫描可识别性和失分风险提示，不代表数学评分尺度或逐题给分规则。 | 2026湖北官方且数学指向明确的答题规范。 |
| CN-42 / 湖北 | `marking_process` | 未找到2026湖北高考数学公开评卷流程 | — / 2026-08-28 | 本轮官方域名检索找到答题规范和招生通知，但未找到可核验的2026数学网上评卷组织、复评阈值或质检流程说明。 | `missing` / `missing_official_2026_evidence` | 不得把答题卡规范反推为评卷流程。 | 区分考生答题规则与后台评卷过程。 |
| CN-42 / 湖北 | `item_scoring_reference_or_sample` | 未找到2026湖北高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 官方公开页面未提供数学逐题评分细则、样卷或给分示例。 | `missing` / `missing_official_2026_evidence` | 不得用答题规范、媒体解读或历年参考答案替代。 | 显式保留评分资料缺口。 |
| CN-43 / 湖南 | `math_paper_assignment` | [湖南省教育厅关于做好2026年普通高等学校招生工作的通知](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzcfg/202606/t20260609_33997105.html)；湖南省教育厅／湖南省教育考试院 | 2026-06-02 / 2026-08-28 | 官方招生通知已核到，但本轮公开文本没有明确写出湖南数学采用全国一卷或全国二卷。 | `official_primary_partial` / `exact_paper_family_missing` | 不得从考试科目或制度名称推断全国卷编号。 | 保留湖南2026招生总则入口并明确卷型证据不足。 |
| CN-43 / 湖南 | `marking_process` | [湖南2026年高考顺利收官](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202606/t20260610_33997420.html)；湖南省教育考试院 | 2026-06-09 / 2026-08-28 | 官方信息确认6月9日启动扫描评卷、预计6月21日结束，但没有披露双评阈值或学科给分细节。 | `official_primary_partial` / `process_schedule_only` | 只能作为评卷时间和环节存在性证据，不能生成湖南评分风格。 | 2026湖南官方评卷时间证据。 |
| CN-43 / 湖南 | `item_scoring_reference_or_sample` | [关于印发《湖南省2026年普通高等学校招生全国统一考试成绩复核实施办法》的通知](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzcfg/202605/t20260527_33987521.html)；湖南省教育考试院 | 2026-05-27 / 2026-08-28 | 成绩复核只核身份、扫描完整性、漏评、分数合成和等级转换，不重新评阅，也不审查评分宽严。 | `official_primary` / `official_access_boundary_no_public_item_rubric` | 这是复核边界而非逐题评分细则；不得据此推断评分尺度，答卷与评分材料访问仍受考试管理限制。 | 官方直接说明考生可申请复核的范围和不可触及部分。 |
| CN-44 / 广东 | `math_paper_assignment` | [广东省2026年普通高校招生统一考试报名工作规定](https://eea.gd.gov.cn/attachment/0/594/594256/4776227.pdf)；广东省教育考试院 | 2025-11 / 2026-08-28 | 官方报名规定说明语文、数学、外语属于统一高考科目，但没有给出数学对应全国一卷或全国二卷。 | `official_primary_partial` / `national_unified_scope_confirmed_exact_family_missing` | 只可证明科目制度，不可把统一高考等同于某一全国卷编号。 | 广东2026考试科目的一手制度证据。 |
| CN-44 / 广东 | `marking_process` | [“广东夏季高考将用AI批卷”不实](https://zrzyt.xizang.gov.cn/dt/tttj/202605/t20260529_542814.html)；西藏自治区自然资源厅（转引广东省教育考试院说明） | 2026-05-29 / 2026-08-28 | 官方政府转载页称AI用于辅助监考而非评卷；主观题由两名教师独立评阅，超过阈值进入第三评，并设随机质量抽查。 | `official_government_republication` / `lead_only_not_accepted_without_direct_local_source` | 不是广东本地原始页面；只作线索候选，纳入产品前必须找到并核对广东省教育考试院原文。它仍是流程证据，不是逐题评分标准。 | 只保留为追查广东原文的线索；当前不计入可采用的官方评卷证据。 |
| CN-44 / 广东 | `item_scoring_reference_or_sample` | 未找到2026广东高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 公开信息只涉及人员评阅和质量控制，没有数学逐题给分表或样卷。 | `missing` / `missing_official_2026_evidence` | 第三评和抽查机制不能替代题目级评分依据。 | 防止把流程机制误写成广东数学评分风格。 |
| CN-45 / 广西 | `math_paper_assignment` | [广西2026年普通高校招生考试报名公告](https://jyt.gxzf.gov.cn/zfxxgk/fdzdgknr/tzgg_58179/t26056211.shtml)；广西壮族自治区教育厅 | 2025-10-16 / 2026-08-28 | 公告明确2026采用3+1+2，语文、数学、外语为三门全国统考科目；未写明数学全国一卷或全国二卷。 | `official_primary_partial` / `national_unified_scope_confirmed_exact_family_missing` | 可证明全国统考属性，不能证明全国卷编号。 | 广西2026数学命题层级的直接官方证据。 |
| CN-45 / 广西 | `marking_process` | 未找到2026广西普通高考数学公开评卷流程 | — / 2026-08-28 | 广西官方域名检索未找到2026普通高考数学扫描、双评、复评或质检流程说明。 | `missing` / `missing_official_2026_evidence` | 不得以报名制度或非官方报道补足评卷流程。 | 显式记录流程缺口。 |
| CN-45 / 广西 | `item_scoring_reference_or_sample` | 未找到2026广西高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 本轮官方公开检索没有发现题目级评分资料。 | `missing` / `missing_official_2026_evidence` | 不得从全国统考属性推断广西本地评分尺度。 | 保留最关键的数据缺口。 |
| CN-46 / 海南 | `math_paper_assignment` | 未找到2026海南高考数学卷型归属官方一手证据 | — / 2026-08-28 | 海南省考试局、教育厅和政府域名的本轮检索未发现明确写出数学全国一卷或全国二卷的2026文件。 | `missing` / `missing_official_2026_evidence` | 不能用媒体卷型表或教辅信息代替。 | 没有达到官方一手证据门槛。 |
| CN-46 / 海南 | `marking_process` | 未找到2026海南普通高考数学公开评卷流程 | — / 2026-08-28 | 本轮只见预算或其他考试信息，未发现2026普通高考数学评卷组织和质量控制官方说明。 | `missing` / `missing_official_2026_evidence` | 预算项目和其他考试不能替代普通高考数学流程证据。 | 避免跨考试类型误用。 |
| CN-46 / 海南 | `item_scoring_reference_or_sample` | 未找到2026海南高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 官方公开来源未提供数学逐题评分标准、样卷或给分示例。 | `missing` / `missing_official_2026_evidence` | 不得将往年资料标为2026，亦不得从其他地区迁移评分细则。 | 清楚标明无公开官方资料。 |
| CN-50 / 重庆 | `math_paper_assignment` | [重庆市教育委员会关于印发重庆市2026年普通高等学校招生工作实施办法的通知](https://admin.cq.gov.cn/zwgk/zfxxgkzl/fdzdgknr/zdmsxx/jy/zyzc/202604/t20260430_15710749.html)；重庆市教育委员会／重庆市人民政府 | 2026-04-30 / 2026-08-28 | 实施办法明确全国统考试卷、参考答案和评分参考由教育部教育考试院命制，但没有写明重庆数学对应全国一卷或全国二卷。 | `official_primary_partial` / `national_command_attribution_confirmed_exact_family_missing` | 可证明命题归属，不可推断具体全国卷编号。 | 重庆2026命题归属最直接的一手制度证据。 |
| CN-50 / 重庆 | `marking_process` | [重庆近126万份高考试卷怎样打分：实时监控，主观题严格实行“四评制”](https://www.cq.gov.cn/ywdt/jrcq/202606/t20260614_15751727.html)；重庆市人民政府 | 2026-06-14 / 2026-08-28 | 答题卡扫描切割后加密随机分发；主观题先双评，超阈值进入三评，仍有分歧时由专家四评，并有第三方监督和实时质检。 | `official_primary` / `candidate_pending_review` | 可用于流程建模，但不能把四评机制解释成题目级评分尺度。 | 16地中信息最完整的2026本地官方评卷过程证据之一。 |
| CN-50 / 重庆 | `item_scoring_reference_or_sample` | [重庆市2026年普通高等学校招生工作实施办法](https://admin.cq.gov.cn/zwgk/zfxxgkzl/fdzdgknr/zdmsxx/jy/zyzc/202604/t20260430_15710749.html)；重庆市教育委员会／重庆市人民政府 | 2026-04-30 / 2026-08-28 | 文件明确全国统考评分参考在启用后一定期限内属于国家秘密，重庆据此制定的评分细则也按国家秘密管理。 | `official_primary` / `confidential_not_publicly_usable` | 不得搜集、复制、训练或展示未公开评分参考与本地评分细则；只能使用官方主动公开的流程性信息。 | 官方明确给出不可得原因和保密边界。 |
| CN-51 / 四川 | `math_paper_assignment` | [关于做好我省2026年普通高校招生工作的通知](https://www.sceea.cn/Html/202604/Newsdetail_4767.html)；四川省教育考试院 | 2026-04 / 2026-08-28 | 官方招生工作通知说明全国统考及省级评卷安排，但本轮可检索内容没有明确四川数学对应全国一卷或全国二卷。 | `official_primary_partial` / `exact_paper_family_missing` | 不得从全国统考字样推断具体卷号。 | 四川2026招生和评卷总则的一手入口。 |
| CN-51 / 四川 | `marking_process` | [关于做好我省2026年普通高校招生工作的通知](https://www.sceea.cn/Html/202604/Newsdetail_4767.html)；四川省教育考试院 | 2026-04 / 2026-08-28 | 文件规定网上评卷由省级招生考试机构组织，评卷点依据答案、评分参考和考生实际作答制定细则并强化质量管理。 | `official_primary` / `candidate_pending_review` | 这只是组织原则；未公开的评分细则不能进入数据库，亦不能据此声称已掌握四川评分风格。 | 四川2026评卷组织与评分细则形成方式的直接官方说明。 |
| CN-51 / 四川 | `answering_guidance` | [2026年普通高考考场规则](https://www.sceea.cn/Html/202605/Newsdetail_4803.html)；四川省教育考试院 | 2026-05 / 2026-08-28 | 所有答案写在答题卡指定区域，选择题使用2B铅笔，非选择题使用0.5毫米黑色签字笔，作图和修改需符合扫描要求。 | `official_primary` / `candidate_pending_review` | 仅作考场答题和扫描规范，不是学科评分参考。 | 2026四川官方答题规范。 |
| CN-51 / 四川 | `item_scoring_reference_or_sample` | [关于做好我省2026年普通高校招生工作的通知](https://www.sceea.cn/Html/202604/Newsdetail_4767.html)；四川省教育考试院 | 2026-04 / 2026-08-28 | 文件说明全国统考评分参考和四川形成的评分细则按国家秘密管理，省级相关评分参考在规定期限内不得公开。 | `official_primary` / `confidential_not_publicly_usable` | 不得采集或训练未公开评分参考、评分细则和评卷样卷；仅保留公开制度摘要。 | 官方明确解释为何题目级评分材料不可公开获取。 |
| CN-52 / 贵州 | `math_paper_assignment` | 未找到2026贵州高考数学卷型归属官方一手证据 | — / 2026-08-28 | 贵州省招生考试院、教育厅和政府官方域名检索未找到明确写出数学全国一卷或全国二卷的2026文件。 | `missing` / `missing_official_2026_evidence` | 不得用媒体、教辅或全国卷分省表补足。 | 官方一手证据门槛未满足。 |
| CN-52 / 贵州 | `marking_process` | [你的试卷怎么打分](https://www.xizang.gov.cn/xwzx_406/bmkx/202606/t20260623_546632.html)；西藏自治区人民政府（转载新华社，内容涉及贵州评卷点） | 2026-06-23 / 2026-08-28 | 政府转载内容称贵州师范大学评卷点实行封闭管理、盲评、多评和分级质量控制。 | `official_government_republication` / `lead_only_not_accepted_without_direct_local_source` | 不是贵州本地考试主管部门原文，只能作为检索线索；产品使用前必须找到贵州官方原始发布。它不提供数学逐题给分标准。 | 只保留为追查贵州原文的线索；新华社转载不能替代贵州考试主管部门一手证据。 |
| CN-52 / 贵州 | `item_scoring_reference_or_sample` | 未找到2026贵州高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 转载的评卷流程没有题目级评分细则，贵州本地官方域名也未检到公开样卷。 | `missing` / `missing_official_2026_evidence` | 盲评和质量控制机制不能被转换成贵州评分风格参数。 | 明确流程和评分内容的边界。 |
| CN-53 / 云南 | `math_paper_assignment` | [云南省2026年普通高校招生报名工作规定](https://www.ynzs.cn/upload/files/2025/10/6821112d8c3a63f0.pdf)；云南省招生考试院 | 2025-10 / 2026-08-28 | 规定明确语文、数学、外语为三门全国统考科目，但没有标明云南数学对应全国一卷或全国二卷。 | `official_primary_partial` / `national_unified_scope_confirmed_exact_family_missing` | 只可证明全国统考属性，不能确认具体卷型。 | 云南2026科目设置的省级一手证据。 |
| CN-53 / 云南 | `marking_process` | [我省举办高考“评卷开放日”活动](https://www.yn.gov.cn/hdjl/msgq/202606/t20260617_327932.html)；云南省人民政府 | 2026-06-17 / 2026-08-28 | 全科网上评卷，约175万份答卷采用2+1+1评卷办法，设置双评差值阈值、六项监控指标和多层质量检查。 | `official_primary` / `candidate_pending_review` | 可用于云南评卷流程与质量控制建模，但不包含数学题目级给分规则。 | 云南2026本地官方且细节较完整的评卷流程证据。 |
| CN-53 / 云南 | `item_scoring_reference_or_sample` | 未找到2026云南高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 评卷开放日公开的是流程和质量监控，没有公布数学逐题给分表、样卷或评判示例。 | `missing` / `missing_official_2026_evidence` | 不得从2+1+1流程推断具体答案得分尺度。 | 防止流程证据被误用为评分细则。 |
| CN-54 / 西藏 | `math_paper_assignment` | 未找到2026西藏高考数学卷型归属官方一手证据 | — / 2026-08-28 | 西藏自治区政府、教育厅和教育考试院官方域名检索未发现明确写出数学全国一卷或全国二卷的2026文件。 | `missing` / `missing_official_2026_evidence` | 不能使用媒体或教辅分省卷型表替代。 | 未达到一手证据标准。 |
| CN-54 / 西藏 | `marking_process` | [我区2026年普通高考成绩拟于6月25日公布](https://www.xizang.gov.cn/zmhd/hygq/202606/t20260610_544826.html)；西藏自治区人民政府 | 2026-06-10 / 2026-08-28 | 官方信息确认网上评卷于6月9日开始，但没有公布具体复评机制或数学评分规则。 | `official_primary_partial` / `process_schedule_only` | 只能证明网上评卷及时间，不能形成西藏评分风格。 | 目前唯一可核的西藏2026普通高考评卷官方信息。 |
| CN-54 / 西藏 | `item_scoring_reference_or_sample` | 未找到2026西藏高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 官方页面只公开评卷时间和成绩安排，没有数学评分细则或样卷。 | `missing` / `missing_official_2026_evidence` | 不得从评卷开始时间推断评分做法。 | 明确资料不可得状态。 |
| CN-61 / 陕西 | `math_paper_assignment` | 未找到2026陕西高考数学卷型归属官方一手证据 | — / 2026-08-28 | 陕西省教育考试院、教育厅和政府官方域名检索未找到明确写出数学全国一卷或全国二卷的2026文件。 | `missing` / `missing_official_2026_evidence` | 工作计划中的命题或考试组织表述不能替代数学卷型对应关系。 | 没有满足精确卷型一手证据条件。 |
| CN-61 / 陕西 | `marking_process` | [陕西省教育考试院关于印发2026年工作要点的通知](https://www.sneea.cn/info/1251/17255.htm)；陕西省教育考试院 | 2026 / 2026-08-28 | 年度工作要点提出严密组织网上评卷并完善质量监控，但没有给出2026高考数学的具体扫描、复评阈值或人员规则。 | `official_primary_partial` / `planning_evidence_only` | 只可作为年度组织计划，不可当作已经执行完成的数学评卷流程。 | 陕西官方仅找到的2026网上评卷相关计划性信息。 |
| CN-61 / 陕西 | `item_scoring_reference_or_sample` | 未找到2026陕西高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 年度工作要点不含题目级评分材料，其他官方页面也未检到公开评分样卷。 | `missing` / `missing_official_2026_evidence` | 不得把质量监控目标转写成陕西评分尺度。 | 区分规划文件和可执行评分依据。 |
| CN-62 / 甘肃 | `math_paper_assignment` | [关于做好2026年甘肃省普通高校招生工作的通知](https://www.ganseea.cn/html/gaokaogaozhao/1884.html)；甘肃省教育考试院 | 2026-05 / 2026-08-28 | 文件覆盖全国统考和甘肃评卷安排，但本轮可检索文本没有明确数学全国一卷或全国二卷。 | `official_primary_partial` / `exact_paper_family_missing` | 不得从全国统考科目或评卷单位反推卷号。 | 甘肃2026招生工作的一手总则。 |
| CN-62 / 甘肃 | `marking_process` | [关于做好2026年甘肃省普通高校招生工作的通知](https://www.ganseea.cn/html/gaokaogaozhao/1884.html)；甘肃省教育考试院 | 2026-05 / 2026-08-28 | 省教育厅领导、省教育考试院组织管理和质检，兰州大学、西北师范大学、西北民族大学承担相关科目网上评卷；评卷点依据评分参考和实际作答制定细则。 | `official_primary` / `candidate_pending_review` | 公开的是组织与原则，不是逐题给分细则；不能由承评学校推断评分宽严。 | 甘肃2026评卷责任分工和流程的一手证据。 |
| CN-62 / 甘肃 | `answering_guidance` | [2026年甘肃省普通高校招生统一考试考生注意事项](https://www.ganseea.cn/shouyegonggao/1874.html)；甘肃省教育考试院 | 2026-06-06 / 2026-08-28 | 考生须按题号在答题卡指定区域作答，超出区域或使用不合规方式作答无效。 | `official_primary` / `candidate_pending_review` | 仅属于答题与扫描规范，不是数学内容评分尺度。 | 甘肃2026官方考生答题规范。 |
| CN-62 / 甘肃 | `item_scoring_reference_or_sample` | [关于做好2026年甘肃省普通高校招生工作的通知](https://www.ganseea.cn/html/gaokaogaozhao/1884.html)；甘肃省教育考试院 | 2026-05 / 2026-08-28 | 成绩复核不重新评卷、不审查评分宽严，答题卡不向考生展示；公开文件未附数学逐题评分细则。 | `official_primary` / `official_access_boundary_no_public_item_rubric` | 可用于说明复核边界，不能声称评分细则公开可得。 | 甘肃官方明确区分成绩复核与重新评阅。 |
| CN-63 / 青海 | `math_paper_assignment` | 未找到2026青海高考数学卷型归属官方一手证据 | — / 2026-08-28 | 青海省教育考试网、教育厅和政府官方域名检索未找到明确写出数学全国一卷或全国二卷的2026文件。 | `missing` / `missing_official_2026_evidence` | 不得用媒体或教辅信息替代。 | 未达到官方一手证据门槛。 |
| CN-63 / 青海 | `marking_process` | 未找到2026青海普通高考数学公开评卷流程 | — / 2026-08-28 | 本轮官方检索未发现2026普通高考数学网上评卷、双评复评或质量控制说明。 | `missing` / `missing_official_2026_evidence` | 不得从其他省份复制评卷机制并标注为青海。 | 显式保留地方流程缺口。 |
| CN-63 / 青海 | `item_scoring_reference_or_sample` | 未找到2026青海高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 没有发现公开数学逐题评分标准、给分样卷或可核验的地方评分尺度资料。 | `missing` / `missing_official_2026_evidence` | 缺失时应回退到已审核的统一规则，不能制造地方差异。 | 防止无证据的地方化。 |
| CN-64 / 宁夏 | `math_paper_assignment` | [宁夏回族自治区普通高中学业水平选择性考试科目等级赋分办法](https://jyt.nx.gov.cn/zwgk/zfxxgkml/zdgkwj/202605/t20260521_5246662.html)；宁夏回族自治区教育厅 | 2026-05-21 / 2026-08-28 | 文件说明2026年3+1+2及选择性考试等级赋分，但数学属于统一高考，不在该等级赋分办法的卷型说明范围；不能确认全国一卷或全国二卷。 | `official_primary_partial` / `scheme_context_only_exact_family_missing` | 选择性考试赋分规则不得套用到数学原始分或数学卷型。 | 保留宁夏2026考试制度背景，同时明确它不能回答数学卷型问题。 |
| CN-64 / 宁夏 | `marking_process` | [宁夏回族自治区教育厅2026年部门预算](https://jyt.nx.gov.cn/zwgk/zfxxgkml/czzj/czyjsjsgjf/202603/P020260310574301227642.pdf)；宁夏回族自治区教育厅 | 2026-03-10 / 2026-08-28 | 预算材料列有网上评卷服务，能够证明基础设施投入，但没有普通高考数学评卷步骤、复评阈值或质量规则。 | `official_primary_partial` / `infrastructure_evidence_only` | 预算项目不能替代实际执行流程或学科评分标准。 | 目前宁夏2026官方域名内与网上评卷最直接的制度线索。 |
| CN-64 / 宁夏 | `item_scoring_reference_or_sample` | 未找到2026宁夏高考数学官方逐题评分参考或评卷样卷 | — / 2026-08-28 | 等级赋分办法针对选择性考试，预算只证明服务采购；两者都不是数学题目级评分资料。 | `missing` / `missing_official_2026_evidence` | 不得把等级赋分公式或预算信息转换为数学评分规则。 | 避免跨科目、跨计分制度误用。 |
| CN-65 / 新疆 | `math_paper_assignment` | [新疆维吾尔自治区2026年普通高校招生工作规定](https://www.xjzk.gov.cn/c/2026-05-06/495190.shtml)；新疆维吾尔自治区教育考试院 | 2026-05-06 / 2026-08-28 | 规定明确语文、数学、外语等统考科目以及国家通用语言文字试卷组织要求，但未写明数学对应全国一卷或全国二卷。 | `official_primary_partial` / `national_exam_scope_confirmed_exact_family_missing` | 可证明统考科目和语言要求，不可确认全国卷编号。 | 新疆2026招生制度的直接官方来源。 |
| CN-65 / 新疆 | `marking_process` | [新疆维吾尔自治区2026年普通高校招生工作规定](https://www.xjzk.gov.cn/c/2026-05-06/495190.shtml)；新疆维吾尔自治区教育考试院 | 2026-05-06 / 2026-08-28 | 自治区招生委员会统一组织评卷，评卷单位和教师按参考答案、评分参考及实际作答制定执行细则，并接受质量监督。 | `official_primary` / `candidate_pending_review` | 可用于组织流程，不代表公开取得了执行细则，也不能据此量化新疆评分宽严。 | 新疆2026评卷组织与细则形成方式的一手证据。 |
| CN-65 / 新疆 | `item_scoring_reference_or_sample` | [新疆2026年普通高考成绩拟于6月24日上午12时公布](https://www.xjzk.gov.cn/c/2026-06-22/495340.shtml)；新疆维吾尔自治区教育考试院 | 2026-06-22 / 2026-08-28 | 成绩复核仅查身份、漏评和漏统分，不重新评卷；评分宽严不属复核范围，答题卡按国家秘密管理、不向考生展示。 | `official_primary` / `official_access_boundary_no_public_item_rubric` | 不得采集或展示答题卡、未公开评分细则；复核规则不能替代逐题评分依据。 | 新疆官方明确说明资料访问和成绩复核边界。 |

## 后续建议

第一优先级不是把二手“全国一卷/二卷分省表”写入正式映射，而是继续追查教育部教育考试院或省级考试院的直接卷型说明。第二优先级是找到广东、贵州的本地原始评卷发布，替换当前仅作线索的转载页。对明确保密的评分参考应停止采集；产品可以使用公开流程与答题规范，但地方评分风格必须继续保持“证据不足，不启用”。

