# 高考分省用卷映射（2012—2026）

生成时间：2026-07-19T21:44:00+08:00  
范围：中国大陆31个省级行政区；按年度、地区和科目范围记录适用卷种。  
输出：`data/foundation/mappings/gaokao-paper-assignments.jsonl`

## 结果

- 共 597 条映射记录，覆盖 2012—2026 每年 31/31 个省级行政区。
- 已核验 441 条；明确 unknown 156 条。
- ID 与 `(year, region_code, subject_scope)` 组合均唯一。
- 本任务只写 `data/foundation/mappings/` 和本报告；未把省份映射复制进任何 manifest。

## 年度覆盖

| 年份 | 映射行 | 覆盖省份 | unknown |
|---:|---:|---:|---:|
| 2012 | 31 | 31/31 | 31 |
| 2013 | 31 | 31/31 | 31 |
| 2014 | 31 | 31/31 | 31 |
| 2015 | 31 | 31/31 | 31 |
| 2016 | 31 | 31/31 | 31 |
| 2017 | 34 | 31/31 | 0 |
| 2018 | 33 | 31/31 | 0 |
| 2019 | 33 | 31/31 | 0 |
| 2020 | 34 | 31/31 | 0 |
| 2021 | 42 | 31/31 | 0 |
| 2022 | 42 | 31/31 | 0 |
| 2023 | 48 | 31/31 | 1 |
| 2024 | 56 | 31/31 | 0 |
| 2025 | 60 | 31/31 | 0 |
| 2026 | 60 | 31/31 | 0 |

## 卷种分布（映射行计数）

| paper_family | 名称 | 行数 |
|---|---|---:|
| beijing | 北京卷 | 10 |
| guangdong_english_listening_speaking | 广东英语听说考试卷 | 10 |
| hainan | 海南卷 | 3 |
| jiangsu | 江苏卷 | 4 |
| national_1 | 全国一卷 | 22 |
| national_2 | 全国二卷 | 34 |
| national_a | 全国甲卷 | 19 |
| national_b | 全国乙卷 | 32 |
| national_comprehensive | 全国文理综合卷 | 4 |
| national_i | 全国卷I | 39 |
| national_ii | 全国卷II | 44 |
| national_iii | 全国卷III | 19 |
| new_curriculum_i | 新课标I卷 | 19 |
| new_curriculum_ii | 新课标II卷 | 20 |
| new_curriculum_integrated | 新课标文理综合卷 | 10 |
| new_gaokao_i | 新高考全国I卷 | 15 |
| new_gaokao_ii | 新高考全国II卷 | 7 |
| provincial_selection | 省级或经省级授权的选择性考试卷 | 103 |
| shandong | 山东卷 | 1 |
| shanghai | 上海卷 | 10 |
| tianjin | 天津卷 | 10 |
| unknown | 未知 | 156 |
| zhejiang | 浙江卷 | 6 |

## 建模规则

1. 2012—2016只登记 `paper_family=unknown`、`verification_status=historical_source_gap`；在逐省一手证据补齐前禁止猜测。
2. 老高考省份在同一卷种覆盖语文、数学、英语、文综、理综时合并为一行。
3. 新高考省份拆成语文/数学/英语全国卷与省级选择性考试卷两行；`provincial_selection` 包含省级自主命题或由省级考试机构采用的联合命题。
4. 广东英语笔试与英语听说考试分开；听说考试单列 `guangdong_english_listening_speaking`。
5. 海南在2017—2019年拆成语数英全国II卷与六门海南卷；2020年起按新高考共同科目与省级选择科目拆分。
6. 山东2017年拆成山东语文/数学与全国I卷外语/文理综合；2018年起不沿用该拆分。
7. 西藏2017年采用全国II卷，2018年起改用全国III卷；按年度来源分别登记，不跨年外推。
8. 含 `english` 的 subject_scope 只表示英语，不把它外推为日语、俄语、德语、法语或西班牙语。

## 2023 特别处理

- 2023 是课程标准切换期，代码中单独声明全部分组，没有复用2022或2024数组。
- 山西、吉林、黑龙江、安徽、云南拆为新课标II语数英与新课标文理综合卷。
- 浙江从2023年起语数英改用新课标I卷，选择科目仍在省级命题体系。
- 公开来源对西藏2023年分科卷种存在冲突，因此仅保留一条 `paper_family=unknown`、`verification_status=unknown_source_conflict` 的记录；不从作文卷名或2024规则倒推。

## 2024 特别处理

- 河南：语数英新课标I卷，文理综合新课标综合卷。
- 山西、云南、新疆：语数英新课标II卷，文理综合新课标综合卷。
- 西藏：语文新课标II卷；数学、英语、理科综合全国甲卷；文科综合按新课标综合卷登记。

## 2025 与 2026

- 两个年份分别绑定各自年度来源。2026 使用2026真题入口与教育部2026命题报道交叉核验，不把2025当作唯一依据。
- 全国一卷适用11省，其他已进入新高考的全国二卷省份拆分共同科目与省级选择科目。
- 新疆、西藏在本窗口内仍分别记录全国二卷语数英与全国文理综合卷。

## 证据与边界

- 优先采用教育部、教育部教育考试院、省级考试机构或其授权发布渠道；年度汇总不足时，按 secondary_verified 的独立来源交叉核验规则登记。
- `source_url` 是该行的主证据入口；`cross_check_urls` 保存独立核验来源。
- 本映射不覆盖民族语文、备用卷、补考卷、听力重考和非英语小语种的细分卷种；这些不能从普通英语卷种推断。
- `unknown` 不代表材料不存在，只代表本轮在冲突证据下拒绝猜测。

## 年度主证据入口

- 2017：https://gaokao.eol.cn/shan_dong/dongtai/201706/t20170607_1522994.shtml
- 2018：https://edu.people.com.cn/n1/2018/0608/c1053-30046807.html
- 2019：https://www.eol.cn/e_html/gk/gkst/2019.shtml
- 2020：https://gaokao.eol.cn/e_html/gk/gkst/2020st.shtml
- 2021：https://gaokao.eol.cn/e_html/gk/gkst/2021st.shtml
- 2022：https://gaokao.eol.cn/e_html/gk/gkst/2022st.shtml
- 2023：https://gaokao.eol.cn/e_html/gk/gkst/2023st.shtml
- 2024：https://gaokao.eol.cn/e_html/gk/gkst/2024st.shtml
- 2025：https://gaokao.eol.cn/e_html/gk/gkst/2025st.shtml
- 2026：https://www.eol.cn/e_html/gk/gkst/index.shtml
