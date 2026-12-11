# 强基计划基础资料采集报告（统一存档窗口与制度实际窗口）

生成日期：2026-07-22

## 结论

- 统一存档窗口为 2012—2026；强基计划制度窗口为 2020—2026，不把 2019 年及以前自主招生改名为强基计划。
- 2012—2019 共 312 个“学校×年份”和 2808 条“学校×年份×材料类型”全部标为 not_applicable，reason_code=program_not_established_before_2020。
- 2020—2021 只有首批 36 校适用；东北大学、湖南大学、西北农林科技大学自 2022 年加入。两年共 6 个“学校×年份”明确标为 not_applicable，而不是缺失。
- 2020—2021 的 72 个适用“学校×年份”中，已定位 65 个完整官方招生简章详情，另有 2 个高校官方摘要、5 个仅能确认发布事实的官方索引。索引页没有被冒充成完整正文。
- 全窗口共 5304 条强基材料记录；状态统计：downloaded=30，not_applicable=2862，unavailable=849，verified_link=1563。
- 官方未公开的完整校测试卷、配套标准答案、逐题评分细则/内部改卷尺度共 801 条，全部明确 unavailable；未使用考生回忆题、培训机构材料或泄露材料补洞。

## 年度来源覆盖

- 39 校 × 2012—2026 共 585 个年度来源槽位：full_official_brochure=260，not_applicable=318，official_index_only=5，official_summary_only=2。
- 逐年、逐校来源映射：`data/foundation/mappings/qiangji-annual-source-coverage.jsonl`。
- 首批 36 校与 2022 年新增 3 校依据阳光高考官方说明：https://gaokao.chsi.com.cn/gkxx/qjjh/202403/20240301/2293259678-4.html
- 2020—2021 尚未取得独立完整详情的项目保留为 official_summary_only 或 official_index_only，并附证据说明；不以商业转载替代。

## 已结构化的真实分数

- 本轮从北京理工大学 2020、中国农业大学 2020、吉林大学 2021、国防科技大学 2021 的官方公示页结构化 68 条真实分省/分专业数值，写入 `data/foundation/mappings/qiangji-2020-2021-official-page-facts.jsonl`。
- 原有可哈希回链的官方 PDF 分省标准仍保留 143 条真实数值，写入 `data/foundation/mappings/qiangji-province-standards.jsonl`；本轮没有把网页值伪装成已下载 PDF 值。
- 分省入围高考分、综合录取分、综合成绩折算公式、逐题评分细则是不同指标，数据库不得混列。

## 培养方案与校测信息

- 每个适用“学校×年份”均建立招生简章、校测科目与形式、考务安排、综合成绩公式、分省标准、培养方案章节、试卷、答案、详细评分细则 9 类槽位。
- 培养方案章节只标为章节级概要；高校另发的逐专业培养方案 PDF 继续作为 supplementary_training_plan 独立附件，不用概要冒充完整附件。
- 招生简章通常公开笔试/面试/体育测试形式、时间窗口和综合成绩权重，但这不等于完整命题大纲、试卷、答案或内部面试量表。

## 实体与版权核验

- 当前 downloaded=30。生成器对每个落盘 PDF 校验非零字节、`%PDF-` 文件签名并重算 SHA-256；HTML 错误页不会被标为 downloaded。
- 下载实体及已有提取文本位于 `data/foundation/raw/qiangji` 与 `data/foundation/extracted/qiangji`。高校网页和附件版权归原发布机构，默认对外提供结构化事实、短摘要和官方原链，不镜像公开传播整份材料。
- 山东大学验证码保护、404/502 或网络不可达项目保留逐项失败原因，不绕过访问控制。
