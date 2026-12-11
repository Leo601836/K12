# 五大学科竞赛基础数据库采集报告

生成时间：2026-07-22T10:55:13.114Z

## 结论

- 独立期望矩阵：377 个语义槽位；本地竞赛审计匹配 377/377。这里的“匹配”包括已下载、已核验链接、明确未公开和制度性不适用，不等于全部实体已经下载。
- Manifest 共 527 条：429 条材料/状态记录，另有 98 条官方原始页图资产。
- 本地实体：141 条 downloaded 记录引用 136 个唯一文件；其中 38 个是非页图文件，98 个是页图文件。5 条生物评分记录复用对应官方试卷或答案文件，因此记录数大于唯一文件数。
- 化学图片源严格按“10 个完整材料组 / 98 个页图资产”双口径统计；98 张图不代表 98 份试卷。每个父记录无 local_path，完整材料由同一 asset_group_id 下连续的 asset_index 子记录共同组成。
- 当前 Manifest 全部标记为 provenance_level=official_primary；本轮没有把培训机构、题库转载或来源不明资料纳入基础库，也没有把 NOI test_data 当作答案或评分标准。

## 状态总览（不含页图子资产）

| 学科 | 总计 | downloaded | verified_link | unavailable | download_failed | not_applicable |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| biology | 83 | 15 | 37 | 31 | 0 | 0 |
| chemistry | 83 | 3 | 34 | 46 | 0 | 0 |
| informatics | 113 | 25 | 26 | 32 | 0 | 30 |
| mathematics | 75 | 0 | 20 | 55 | 0 | 0 |
| physics | 75 | 0 | 44 | 31 | 0 | 0 |

### 按年份

| 年份 | 总计 | downloaded | verified_link | unavailable | download_failed | not_applicable |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2012 | 26 | 0 | 6 | 18 | 0 | 2 |
| 2013 | 26 | 0 | 6 | 18 | 0 | 2 |
| 2014 | 26 | 0 | 6 | 18 | 0 | 2 |
| 2015 | 26 | 0 | 9 | 15 | 0 | 2 |
| 2016 | 26 | 0 | 11 | 13 | 0 | 2 |
| 2017 | 25 | 0 | 11 | 12 | 0 | 2 |
| 2018 | 26 | 0 | 13 | 11 | 0 | 2 |
| 2019 | 25 | 0 | 9 | 14 | 0 | 2 |
| 2020 | 29 | 0 | 17 | 10 | 0 | 2 |
| 2021 | 26 | 0 | 13 | 11 | 0 | 2 |
| 2022 | 30 | 3 | 14 | 11 | 0 | 2 |
| 2023 | 29 | 3 | 13 | 11 | 0 | 2 |
| 2024 | 36 | 11 | 13 | 10 | 0 | 2 |
| 2025 | 41 | 17 | 12 | 10 | 0 | 2 |
| 2026 | 32 | 9 | 8 | 13 | 0 | 2 |

### 期望矩阵语义槽位

| 语义类型 | 槽位 | 已匹配 | 未匹配 |
| --- | ---: | ---: | ---: |
| rules | 75 | 75 | 0 |
| syllabus | 75 | 75 | 0 |
| paper | 77 | 77 | 0 |
| answer | 75 | 75 | 0 |
| scoring_standard | 75 | 75 | 0 |

## 化学官方页图材料组

中国化学会页面以逐页 JPG 发布且页面声明版权限制。本库按 permission_required 保存私有研究归档；父记录仍为 verified_link，不声称存在独立 PDF。

| 材料组（父记录） | 年份 | 类型 | 页数 | 父记录状态 | 页面索引 |
| --- | ---: | --- | ---: | --- | --- |
| [comp-chem-2022-prelim1-answer](https://www.chemsoc.org.cn/notice/a4883.html) | 2022 | answer_key | 12 | verified_link | 1–12（连续） |
| [comp-chem-2022-prelim1-paper](https://www.chemsoc.org.cn/notice/a4867.html) | 2022 | question_paper | 4 | verified_link | 1–4（连续） |
| [comp-chem-2022-prelim2-answer](https://www.chemsoc.org.cn/notice/a4918.html) | 2022 | answer_key | 9 | verified_link | 1–9（连续） |
| [comp-chem-2022-prelim2-paper](https://www.chemsoc.org.cn/notice/a4905.html) | 2022 | question_paper | 4 | verified_link | 1–4（连续） |
| [comp-chem-2023-prelim-answer](https://www.chemsoc.org.cn/notice/a5459.html) | 2023 | answer_key | 12 | verified_link | 1–12（连续） |
| [comp-chem-2023-prelim-paper](https://www.chemsoc.org.cn/notice/a5452.html) | 2023 | question_paper | 6 | verified_link | 1–6（连续） |
| [comp-chem-2024-prelim-answer](https://www.chemsoc.org.cn/notice/a6107.html) | 2024 | answer_key | 15 | verified_link | 1–15（连续） |
| [comp-chem-2024-prelim-paper](https://www.chemsoc.org.cn/notice/a6093.html) | 2024 | question_paper | 8 | verified_link | 1–8（连续） |
| [comp-chem-2025-prelim-answer](https://www.chemsoc.org.cn/notice/a6899.html) | 2025 | answer_key | 19 | verified_link | 1–19（连续） |
| [comp-chem-2025-prelim-paper](https://www.chemsoc.org.cn/notice/a6890.html) | 2025 | question_paper | 9 | verified_link | 1–9（连续） |

## 已下载的非页图材料记录

同一路径可被多个语义记录合法复用，例如生物官方答案表同时承载答案与逐题分值。

| ID | 学科 | 年份 | 阶段 | 类型 | 本地路径 | 来源 |
| --- | --- | ---: | --- | --- | --- | --- |
| comp-biology-2022-league-answer | biology | 2022 | national_league | answer_key | data/foundation/raw/competition/2022/comp-biology-2022-league-answer.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202305/t20230525_586193.html) |
| comp-biology-2022-league-paper | biology | 2022 | national_league | question_paper | data/foundation/raw/competition/2022/comp-biology-2022-league-paper.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202305/t20230525_586193.html) |
| comp-biology-2022-league-scoring | biology | 2022 | national_league | scoring_guide | data/foundation/raw/competition/2022/comp-biology-2022-league-answer.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202305/t20230525_586193.html) |
| comp-biology-2023-league-answer | biology | 2023 | national_league | answer_key | data/foundation/raw/competition/2023/comp-biology-2023-league-answer.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2024/art_f5fe44f36762455fb9f8f99b9e0bf2e2.html) |
| comp-biology-2023-league-paper | biology | 2023 | national_league | question_paper | data/foundation/raw/competition/2023/comp-biology-2023-league-paper.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2024/art_f5fe44f36762455fb9f8f99b9e0bf2e2.html) |
| comp-biology-2023-league-scoring | biology | 2023 | national_league | scoring_guide | data/foundation/raw/competition/2023/comp-biology-2023-league-answer.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2024/art_f5fe44f36762455fb9f8f99b9e0bf2e2.html) |
| comp-biology-2024-league-answer | biology | 2024 | national_league | answer_key | data/foundation/raw/competition/2024/comp-biology-2024-league-answer.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202405/t20240521_586284.html) |
| comp-biology-2024-league-paper | biology | 2024 | national_league | question_paper | data/foundation/raw/competition/2024/comp-biology-2024-league-paper.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202405/t20240521_586284.html) |
| comp-biology-2024-league-scoring | biology | 2024 | national_league | scoring_guide | data/foundation/raw/competition/2024/comp-biology-2024-league-answer.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202405/t20240521_586284.html) |
| comp-biology-2025-league-answer | biology | 2025 | national_league | answer_key | data/foundation/raw/competition/2025/comp-biology-2025-league-answer.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2025/art_b153fd076f3f4fe282acfc333c4d4ab6.html) |
| comp-biology-2025-league-paper | biology | 2025 | national_league | question_paper | data/foundation/raw/competition/2025/comp-biology-2025-league-paper.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2025/art_b153fd076f3f4fe282acfc333c4d4ab6.html) |
| comp-biology-2025-league-scoring | biology | 2025 | national_league | scoring_guide | data/foundation/raw/competition/2025/comp-biology-2025-league-paper.pdf | [官方来源](https://www.czs.org.cn/swjs/lsstxz/art/2025/art_b153fd076f3f4fe282acfc333c4d4ab6.html) |
| comp-biology-2026-league-answer | biology | 2026 | national_league | answer_key | data/foundation/raw/competition/2026/comp-biology-2026-league-answer.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202605/t20260518_838211.html) |
| comp-biology-2026-league-paper | biology | 2026 | national_league | question_paper | data/foundation/raw/competition/2026/comp-biology-2026-league-paper.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202605/t20260518_838211.html) |
| comp-biology-2026-league-scoring | biology | 2026 | national_league | scoring_guide | data/foundation/raw/competition/2026/comp-biology-2026-league-paper.pdf | [官方来源](https://www.botany.org.cn/swxjs/swxls/202605/t20260518_838211.html) |
| comp-chem-2025-final-weight | chemistry | 2025 | national_final | scoring_framework | data/foundation/raw/competition/2025/comp-chem-2025-final-weight.pdf | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2026-implementation-rules | chemistry | 2026 | all | competition_rules | data/foundation/raw/competition/2026/comp-chem-2026-implementation-rules.pdf | [官方来源](https://www.chemsoc.org.cn/notice/a6988.html) |
| comp-chem-2026-work-rules | chemistry | 2026 | all | work_regulations | data/foundation/raw/competition/2026/comp-chem-2026-work-rules.pdf | [官方来源](https://www.chemsoc.org.cn/notice/a6988.html) |
| comp-informatics-2024-noi-day1-paper | informatics | 2024 | NOI | question_paper | data/foundation/raw/competition/informatics/2024/noi/noi-2024-day1.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-day2-paper | informatics | 2024 | NOI | question_paper | data/foundation/raw/competition/informatics/2024/noi/noi-2024-day2.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-fraction-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-fraction.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-graphee-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-graphee.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-mountain-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-mountain.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-richest-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-richest.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-set-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-set.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2024-noi-tree-data | informatics | 2024 | NOI | test_data | data/foundation/raw/competition/informatics/2024/noi/noi-2024-tree.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml) |
| comp-informatics-2025-noi-day1-paper | informatics | 2025 | NOI | question_paper | data/foundation/raw/competition/informatics/2025/noi/noi-2025-day1.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-day2-paper | informatics | 2025 | NOI | question_paper | data/foundation/raw/competition/informatics/2025/noi/noi-2025-day2.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-defense-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-defense.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-robot-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-robot.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-sequence-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-sequence.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-set-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-set.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-ternary-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-ternary.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noi-tree-data | informatics | 2025 | NOI | test_data | data/foundation/raw/competition/informatics/2025/noi/noi-2025-tree.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml) |
| comp-informatics-2025-noip-candy-data | informatics | 2025 | NOIP | test_data | data/foundation/raw/competition/informatics/2025/noip/noip-2025-candy.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-12-15/854083.shtml) |
| comp-informatics-2025-noip-paper | informatics | 2025 | NOIP | question_paper | data/foundation/raw/competition/informatics/2025/noip/noip-2025-day1.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-12-15/854083.shtml) |
| comp-informatics-2025-noip-query-data | informatics | 2025 | NOIP | test_data | data/foundation/raw/competition/informatics/2025/noip/noip-2025-query.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-12-15/854083.shtml) |
| comp-informatics-2025-noip-sale-data | informatics | 2025 | NOIP | test_data | data/foundation/raw/competition/informatics/2025/noip/noip-2025-sale.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-12-15/854083.shtml) |
| comp-informatics-2025-noip-tree-data | informatics | 2025 | NOIP | test_data | data/foundation/raw/competition/informatics/2025/noip/noip-2025-tree.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-12-15/854083.shtml) |
| comp-informatics-2026-winter-binary-data | informatics | 2026 | winter_camp | test_data | data/foundation/raw/competition/informatics/2026/winter-camp/noi-winter-camp-2026-binary.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml) |
| comp-informatics-2026-winter-game-data | informatics | 2026 | winter_camp | test_data | data/foundation/raw/competition/informatics/2026/winter-camp/noi-winter-camp-2026-game.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml) |
| comp-informatics-2026-winter-paint-data | informatics | 2026 | winter_camp | test_data | data/foundation/raw/competition/informatics/2026/winter-camp/noi-winter-camp-2026-paint.zip | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml) |
| comp-informatics-2026-winter-paper | informatics | 2026 | winter_camp | question_paper | data/foundation/raw/competition/informatics/2026/winter-camp/noi-winter-camp-2026-statement.pdf | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml) |

## 已核验但未作为独立文件下载的记录

verified_link 记录仅表示官方页面或下载链接已经核验。化学材料组的本地实体位于其页图子记录；CPhO 规则 PDF 的链接与版本已核验，但本地采集器超时，因此没有虚报 downloaded。

| ID | 学科 | 年份 | 阶段 | 类型 | 说明 | 来源 |
| --- | --- | ---: | --- | --- | --- | --- |
| comp-biology-2015-answer-history | biology | 2015 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2015-paper-history | biology | 2015 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2016-answer-history | biology | 2016 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/index_3.html) |
| comp-biology-2016-paper-history | biology | 2016 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/index_3.html) |
| comp-biology-2016-rules-history | biology | 2016 | national_league | implementation_rules | 官方年度通知记载组织、考试和实施要求；这是年度实施规则，不冒充跨年度总章程。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201512/t20151208_584945.html) |
| comp-biology-2016-scoring-history | biology | 2016 | national_league | scoring_guide | 官方答案表或试卷给出逐题分值/客观题赋分规则，可作为联赛客观题评分证据；不表述为主观阅卷完整手册。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/index_3.html) |
| comp-biology-2016-syllabus-history | biology | 2016 | national_league | syllabus | 官方年度通知载有当届考试范围或命题口径；不外推到全国决赛。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201512/t20151208_584945.html) |
| comp-biology-2017-answer-history | biology | 2017 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2017-paper-history | biology | 2017 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2017-scoring-history | biology | 2017 | national_league | scoring_guide | 官方答案表或试卷给出逐题分值/客观题赋分规则，可作为联赛客观题评分证据；不表述为主观阅卷完整手册。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2018-answer-history | biology | 2018 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201805/t20180524_584950.html) |
| comp-biology-2018-paper-history | biology | 2018 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201805/t20180524_584950.html) |
| comp-biology-2018-rules-history | biology | 2018 | national_league | implementation_rules | 官方年度通知记载组织、考试和实施要求；这是年度实施规则，不冒充跨年度总章程。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201801/t20180117_584948.html) |
| comp-biology-2018-scoring-history | biology | 2018 | national_league | scoring_guide | 官方答案表或试卷给出逐题分值/客观题赋分规则，可作为联赛客观题评分证据；不表述为主观阅卷完整手册。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201805/t20180524_584950.html) |
| comp-biology-2018-syllabus-history | biology | 2018 | national_league | syllabus | 官方年度通知载有当届考试范围或命题口径；不外推到全国决赛。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201801/t20180117_584948.html) |
| comp-biology-2019-answer-history | biology | 2019 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2019-paper-history | biology | 2019 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2020-answer-history | biology | 2020 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2020-paper-history | biology | 2020 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2020-rules-history | biology | 2020 | national_league | implementation_rules | 官方年度通知记载组织、考试和实施要求；这是年度实施规则，不冒充跨年度总章程。 | [官方来源](https://www.botany.org.cn/swxjs/swxjs_56644/202009/t20200902_584965.html) |
| comp-biology-2020-scoring-history | biology | 2020 | national_league | scoring_guide | 官方答案表或试卷给出逐题分值/客观题赋分规则，可作为联赛客观题评分证据；不表述为主观阅卷完整手册。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2020-syllabus-history | biology | 2020 | national_league | syllabus | 官方年度通知载有当届考试范围或命题口径；不外推到全国决赛。 | [官方来源](https://www.botany.org.cn/swxjs/swxjs_56644/202009/t20200902_584965.html) |
| comp-biology-2020-answer-b-history | biology | 2020 | national_league_b | answer_key | 2020年官方页面的B卷补充答案单独登记。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2020-paper-b-history | biology | 2020 | national_league_b | question_paper | 2020年官方页面同时公开A卷和B卷补充材料；本记录防止B卷被年度主记录吞并。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2020-scoring-b-history | biology | 2020 | national_league_b | scoring_guide | B卷官方答案表包含客观题赋分信息；不是主观阅卷手册。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/202009/t20200902_584955.html) |
| comp-biology-2021-answer-history | biology | 2021 | national_league | answer_key | 全国中学生生物学竞赛委员会或承办学会官方历史页面；未采用培训机构解析。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2021-paper-history | biology | 2021 | national_league | question_paper | 官方历史栏目或学会页面公开的联赛试题；只覆盖national_league，不外推到官方未公开的national_final。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2022-rules | biology | 2022 | all | competition_charter | 中国动物学会官方历史章程；2025新版明确自实施之日起废止过去版本，因此该版本可覆盖2022年度。 | [官方来源](https://czs.ioz.cas.cn/xwdt/xhtz/201612/t20161212_357210.html) |
| comp-biology-2022-syllabus | biology | 2022 | all | syllabus | 官方页面明确发布时间为2021-06-02；截至2022年度未见后续修订，作为同一有效版本跨年关联，不声称为2022年新发布。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html) |
| comp-biology-2023-rules | biology | 2023 | all | competition_charter | 中国动物学会官方历史章程；2025新版明确自实施之日起废止过去版本，因此该版本可覆盖2023年度。 | [官方来源](https://czs.ioz.cas.cn/xwdt/xhtz/201612/t20161212_357210.html) |
| comp-biology-2023-syllabus | biology | 2023 | all | syllabus | 官方页面明确发布时间为2021-06-02；截至2023年度未见后续修订，作为同一有效版本跨年关联，不声称为2023年新发布。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html) |
| comp-biology-2024-rules | biology | 2024 | all | competition_charter | 中国动物学会官方历史章程；2025新版明确自实施之日起废止过去版本，因此该版本可覆盖2024年度。 | [官方来源](https://czs.ioz.cas.cn/xwdt/xhtz/201612/t20161212_357210.html) |
| comp-biology-2024-syllabus | biology | 2024 | all | syllabus | 官方页面明确发布时间为2021-06-02；截至2024年度未见后续修订，作为同一有效版本跨年关联，不声称为2024年新发布。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html) |
| comp-biology-2025-implementation | biology | 2025 | all | implementation_rules | 实施细则自发布之日起执行并废止旧版；关联同日发布的官方章程，公开考试组织、内容比例和成绩计算框架。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_4087ad9db4f848aaad7758d556531581.html) |
| comp-biology-2025-syllabus | biology | 2025 | all | syllabus | 官网迁移后的URL含2025路径，但页面明确发布时间为2021-06-02；按有效版本关联到2025，不把路径年份当作发布日期。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html) |
| comp-biology-2026-charter | biology | 2026 | all | competition_charter | 当前站章程入口；关联仍在官网公开的2025实施细则。章程明确全国竞赛试题及国家队选拔试题不公开。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2026/art_79b86eb0485247b88bca203984378cd2.html) |
| comp-biology-2026-syllabus | biology | 2026 | all | syllabus | 截至2026-07-19未发现后续修订；按2021发布的同一有效版本关联到2026。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html) |
| comp-chem-2012-answer-history | chemistry | 2012 | preliminary | answer_key | 中国化学会CChO官方索引明确列出第26届初赛答案；当前未取得稳定的独立文章URL，故保留索引级官方入口。 | [官方来源](https://www.chemsoc.org.cn/ccho/) |
| comp-chem-2012-paper-history | chemistry | 2012 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/notice/a591.html) |
| comp-chem-2013-answer-history | chemistry | 2013 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/library/copy/72.html) |
| comp-chem-2013-paper-history | chemistry | 2013 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/library/copy/72.html) |
| comp-chem-2014-answer-history | chemistry | 2014 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/library/copy/73.html) |
| comp-chem-2014-paper-history | chemistry | 2014 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/library/copy/73.html) |
| comp-chem-2015-answer-history | chemistry | 2015 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/library/copy/74.html) |
| comp-chem-2015-paper-history | chemistry | 2015 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/library/copy/74.html) |
| comp-chem-2016-answer-history | chemistry | 2016 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/notice/a978.html) |
| comp-chem-2016-paper-history | chemistry | 2016 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/ccho/a975.html) |
| comp-chem-2017-answer-history | chemistry | 2017 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/ccho/a1103.html) |
| comp-chem-2017-paper-history | chemistry | 2017 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/ccho/a1099.html) |
| comp-chem-2018-answer-history | chemistry | 2018 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/library/copy/77.html) |
| comp-chem-2018-paper-history | chemistry | 2018 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/library/copy/77.html) |
| comp-chem-2019-answer-history | chemistry | 2019 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/notice/a3393.html) |
| comp-chem-2019-paper-history | chemistry | 2019 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/notice/a3380.html) |
| comp-chem-2020-answer-history | chemistry | 2020 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/notice/a3821.html) |
| comp-chem-2020-paper-history | chemistry | 2020 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/notice/a3811.html) |
| comp-chem-2021-answer-history | chemistry | 2021 | preliminary | answer_key | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口。 | [官方来源](https://www.chemsoc.org.cn/notice/a4496.html) |
| comp-chem-2021-paper-history | chemistry | 2021 | preliminary | question_paper | 中国化学会官方页面以逐页图片或资料库阅读器公开；版权限制下只登记入口，不把页面虚构为已下载PDF。 | [官方来源](https://www.chemsoc.org.cn/notice/a4486.html) |
| comp-chem-2022-rules | chemistry | 2022 | all | competition_rules | 中国化学会2026-01-13通知明确旧章程、管理条例和实施细则于当日同时废止；故旧官方文件可作为2022年度在效制度证据，不反推其最初生效日期。 | [官方来源](https://www.chemsoc.org.cn/library/copy/534.html) |
| comp-chem-2022-prelim1-answer | chemistry | 2022 | preliminary_first_sitting | answer_key | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 12 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a4883.html) |
| comp-chem-2022-prelim1-paper | chemistry | 2022 | preliminary_first_sitting | question_paper | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 4 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a4867.html) |
| comp-chem-2022-prelim2-answer | chemistry | 2022 | preliminary_second_sitting | answer_key | 2022年特殊考试安排的第二次考试；官方页声明未经授权不得转载。 The complete official source is archived as 9 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a4918.html) |
| comp-chem-2022-prelim2-paper | chemistry | 2022 | preliminary_second_sitting | question_paper | 2022年特殊考试安排的第二次考试；官方页声明未经授权不得转载。 The complete official source is archived as 4 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a4905.html) |
| comp-chem-2023-rules | chemistry | 2023 | all | competition_rules | 中国化学会2026-01-13通知明确旧章程、管理条例和实施细则于当日同时废止；故旧官方文件可作为2023年度在效制度证据，不反推其最初生效日期。 | [官方来源](https://www.chemsoc.org.cn/library/copy/534.html) |
| comp-chem-2023-prelim-answer | chemistry | 2023 | preliminary | answer_key | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 12 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a5459.html) |
| comp-chem-2023-prelim-paper | chemistry | 2023 | preliminary | question_paper | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 6 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a5452.html) |
| comp-chem-2024-rules | chemistry | 2024 | all | competition_rules | 中国化学会2026-01-13通知明确旧章程、管理条例和实施细则于当日同时废止；故旧官方文件可作为2024年度在效制度证据，不反推其最初生效日期。 | [官方来源](https://www.chemsoc.org.cn/library/copy/534.html) |
| comp-chem-2024-prelim-answer | chemistry | 2024 | preliminary | answer_key | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 15 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a6107.html) |
| comp-chem-2024-prelim-paper | chemistry | 2024 | preliminary | question_paper | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 8 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a6093.html) |
| comp-chem-2025-rules | chemistry | 2025 | all | competition_rules | 2025修订文件直到2026-01-13才印发实施；2025赛事年度仍关联旧章程、管理条例和实施细则，不能把2026生效的新规则倒填到2025。 | [官方来源](https://www.chemsoc.org.cn/library/copy/534.html) |
| comp-chem-2025-prelim-answer | chemistry | 2025 | preliminary | answer_key | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 19 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a6899.html) |
| comp-chem-2025-prelim-paper | chemistry | 2025 | preliminary | question_paper | 官方通知以图片展示并声明未经授权不得转载，故只保留链接。 The complete official source is archived as 9 ordered child page assets. The parent has no standalone PDF or local_path and must not be reported as a downloaded file. | [官方来源](https://www.chemsoc.org.cn/notice/a6890.html) |
| comp-informatics-2012-test-data-history | informatics | 2012 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2012-11-19/710415.shtml) |
| comp-informatics-2013-test-data-history | informatics | 2013 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2013-11-18/710416.shtml) |
| comp-informatics-2014-test-data-history | informatics | 2014 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2014-11-17/710417.shtml) |
| comp-informatics-2015-test-data-history | informatics | 2015 | NOIP | test_data | NOI官方历史索引明确列出2015测试数据；当前使用索引级入口，未伪造独立文件路径。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2016-test-data-history | informatics | 2016 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2016-11-29/710420.shtml) |
| comp-informatics-2018-test-data-history | informatics | 2018 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2018-11-20/710421.shtml) |
| comp-informatics-2020-rules-history | informatics | 2020 | all | competition_rules | CCF/NOI官方竞赛规则页；用于2020年后规则口径，不倒推为更早年度版本。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2020-test-data-history | informatics | 2020 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2020-12-08/718239.shtml) |
| comp-informatics-2021-rules-history | informatics | 2021 | all | competition_rules | CCF/NOI官方竞赛规则页；用于2020年后规则口径，不倒推为更早年度版本。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2021-test-data-history | informatics | 2021 | NOIP | test_data | 官方测试/评测数据入口；这是程序判分材料，不参与answer_key或人工scoring_guide语义匹配。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2021-11-30/750843.shtml) |
| comp-informatics-2022-rules | informatics | 2022 | all | competition_rules | NOI官网当前条例条规入口仍提供该竞赛条例；按同一有效版本关联到2022，不声称为年度新发布。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2022-syllabus | informatics | 2022 | all | syllabus | NOI官网说明该大纲于2021年首次发布；2023修订版发布前，该版本覆盖2022年度。 | [官方来源](https://www.noi.cn/xw/2021-04-02/724387.shtml) |
| comp-informatics-2022-noip-data | informatics | 2022 | NOIP | test_data_and_scoring_reference | 测试数据是程序竞赛判分依据；该页未标明可镜像许可，因此只保留官方入口。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2022-12-06/780970.shtml) |
| comp-informatics-2023-rules | informatics | 2023 | all | competition_rules | NOI官网当前条例条规入口仍提供该竞赛条例；按同一有效版本关联到2023，不声称为年度新发布。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2023-syllabus | informatics | 2023 | all | syllabus | NOI官网明确为2023修订版；覆盖2023年度。 | [官方来源](https://www.noi.cn/xw/2023-03-15/788060.shtml) |
| comp-informatics-2023-noip-analysis | informatics | 2023 | NOIP | competition_analysis | 作为题目难度和成绩分布的官方背景，不替代逐题评分数据。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2024-04-11/817161.shtml) |
| comp-informatics-2023-noip-data | informatics | 2023 | NOIP | test_data_and_scoring_appeal | 官方说明测试数据、成绩查询和申诉边界；未标明可镜像许可。 | [官方来源](https://www.noi.cn/xw/2023-11-27/798451.shtml) |
| comp-informatics-2024-rules | informatics | 2024 | all | competition_rules | NOI官网当前条例条规入口仍提供该竞赛条例；按同一有效版本关联到2024，不声称为年度新发布。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2024-syllabus | informatics | 2024 | all | syllabus | 2025修订版发布前，官方2023修订版覆盖2024年度；不声称为2024年新发布。 | [官方来源](https://www.noi.cn/xw/2023-03-15/788060.shtml) |
| comp-informatics-2024-noip-analysis | informatics | 2024 | NOIP | competition_analysis | 提供官方难度与成绩分布背景，不等于逐题评分细则。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2025-06-16/844463.shtml) |
| comp-informatics-2024-noip-data | informatics | 2024 | NOIP | test_data_and_scoring_appeal | 官方页未标明可镜像许可，故未下载到本地库。 | [官方来源](https://www.noi.cn/xw/2024-12-06/835762.shtml) |
| comp-informatics-2025-rules | informatics | 2025 | all | competition_rules | NOI官网当前条例条规入口仍提供该竞赛条例；按同一有效版本关联到2025，不声称为年度新发布。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2025-syllabus | informatics | 2025 | all | syllabus | 现行官方知识范围与能力要求入口。 | [官方来源](https://www.noi.cn/xw/2025-04-18/841584.shtml) |
| comp-informatics-2025-noip-scoring-policy | informatics | 2025 | NOIP | provincial_award_and_scoring_policy | 全国统一入口含各省获奖划线与成绩口径；不是人工阅卷尺度。 | [官方来源](https://www.noi.cn/xw/2025-12-13/854070.shtml) |
| comp-informatics-2026-rules | informatics | 2026 | all | competition_rules | 截至2026-07-19，NOI官网条例条规入口仍以该条例为全国系列活动规则依据。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2026-syllabus | informatics | 2026 | all | syllabus | 截至2026-07-19使用官方2025修订版大纲，未发现另行发布的2026版。 | [官方来源](https://www.noi.cn/xw/2025-04-18/841584.shtml) |
| comp-math-2017-rules-history | mathematics | 2017 | all | competition_rules | 中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2017-syllabus-history | mathematics | 2017 | all | syllabus_and_competition_structure | 官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2018-rules-history | mathematics | 2018 | all | competition_rules | 中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2018-syllabus-history | mathematics | 2018 | all | syllabus_and_competition_structure | 官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2019-rules-history | mathematics | 2019 | all | competition_rules | 中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2019-syllabus-history | mathematics | 2019 | all | syllabus_and_competition_structure | 官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2020-rules-history | mathematics | 2020 | all | competition_rules | 中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2020-syllabus-history | mathematics | 2020 | all | syllabus_and_competition_structure | 官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2021-rules-history | mathematics | 2021 | all | competition_rules | 中国数学会官方页面说明竞赛组织、考试次数与晋级结构；这是跨年通用说明，不声称为该年度新发布版本。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2021-syllabus-history | mathematics | 2021 | all | syllabus_and_competition_structure | 官方页面给出竞赛结构和知识范围；作为当年可核验的通用入口，不把页面发布日期改写成年度大纲发布日期。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2022-rules | mathematics | 2022 | all | rules | 中国科协上位条例明确适用于数学等五项学科竞赛；中国数学会公开栏目未发现独立可核验的年度竞赛章程，因此以该上位规则覆盖本年度 rules，不把竞赛简介冒充规则。 | [官方来源](https://sj.cast.org.cn/cms_files/filemanager/583933374/attach/20256/43dc8ba78073467aaa356761196f7b04.pdf?fileName=%E4%B8%AD%E5%9B%BD%E7%A7%91%E5%8D%8F%E5%85%A8%E5%9B%BD%E5%AD%A6%E4%BC%9A%E7%AE%A1%E7%90%86%E6%94%BF%E7%AD%96%E6%96%87%E4%BB%B6%E6%B1%87%E7%BC%96.pdf) |
| comp-math-2022-syllabus | mathematics | 2022 | all | syllabus_and_competition_structure | 官方通用入口；页面含历史性大纲引用，不视为2022年新发布考纲。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2023-rules | mathematics | 2023 | all | rules | 中国科协上位条例明确适用于数学等五项学科竞赛；中国数学会公开栏目未发现独立可核验的年度竞赛章程，因此以该上位规则覆盖本年度 rules，不把竞赛简介冒充规则。 | [官方来源](https://sj.cast.org.cn/cms_files/filemanager/583933374/attach/20256/43dc8ba78073467aaa356761196f7b04.pdf?fileName=%E4%B8%AD%E5%9B%BD%E7%A7%91%E5%8D%8F%E5%85%A8%E5%9B%BD%E5%AD%A6%E4%BC%9A%E7%AE%A1%E7%90%86%E6%94%BF%E7%AD%96%E6%96%87%E4%BB%B6%E6%B1%87%E7%BC%96.pdf) |
| comp-math-2023-syllabus | mathematics | 2023 | all | syllabus_and_competition_structure | 官方通用入口；页面含历史性大纲引用，不视为2023年新发布考纲。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2024-rules | mathematics | 2024 | all | rules | 中国科协上位条例明确适用于数学等五项学科竞赛；中国数学会公开栏目未发现独立可核验的年度竞赛章程，因此以该上位规则覆盖本年度 rules，不把竞赛简介冒充规则。 | [官方来源](https://sj.cast.org.cn/cms_files/filemanager/583933374/attach/20256/43dc8ba78073467aaa356761196f7b04.pdf?fileName=%E4%B8%AD%E5%9B%BD%E7%A7%91%E5%8D%8F%E5%85%A8%E5%9B%BD%E5%AD%A6%E4%BC%9A%E7%AE%A1%E7%90%86%E6%94%BF%E7%AD%96%E6%96%87%E4%BB%B6%E6%B1%87%E7%BC%96.pdf) |
| comp-math-2024-syllabus | mathematics | 2024 | all | syllabus_and_competition_structure | 官方通用入口；页面含历史性大纲引用，不视为2024年新发布考纲。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2025-rules | mathematics | 2025 | all | rules | 中国科协上位条例明确适用于数学等五项学科竞赛；中国数学会公开栏目未发现独立可核验的年度竞赛章程，因此以该上位规则覆盖本年度 rules，不把竞赛简介冒充规则。 | [官方来源](https://sj.cast.org.cn/cms_files/filemanager/583933374/attach/20256/43dc8ba78073467aaa356761196f7b04.pdf?fileName=%E4%B8%AD%E5%9B%BD%E7%A7%91%E5%8D%8F%E5%85%A8%E5%9B%BD%E5%AD%A6%E4%BC%9A%E7%AE%A1%E7%90%86%E6%94%BF%E7%AD%96%E6%96%87%E4%BB%B6%E6%B1%87%E7%BC%96.pdf) |
| comp-math-2025-syllabus | mathematics | 2025 | all | syllabus_and_competition_structure | 官方通用入口；页面含历史性大纲引用，不视为2025年新发布考纲。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-math-2026-rules | mathematics | 2026 | all | rules | 截至2026-07-19未发现中国数学会另行公开的可核验竞赛章程；以仍在官方制度汇编中的中国科协上位条例覆盖 rules。 | [官方来源](https://sj.cast.org.cn/cms_files/filemanager/583933374/attach/20256/43dc8ba78073467aaa356761196f7b04.pdf?fileName=%E4%B8%AD%E5%9B%BD%E7%A7%91%E5%8D%8F%E5%85%A8%E5%9B%BD%E5%AD%A6%E4%BC%9A%E7%AE%A1%E7%90%86%E6%94%BF%E7%AD%96%E6%96%87%E4%BB%B6%E6%B1%87%E7%BC%96.pdf) |
| comp-math-2026-syllabus | mathematics | 2026 | all | syllabus_and_competition_structure | 官方通用入口；截至2026-07-19未见逐年新版完整考纲。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/79.html) |
| comp-physics-2012-syllabus-history | physics | 2012 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2012-answer-history | physics | 2012 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1140.htm) |
| comp-physics-2012-paper-history | physics | 2012 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1140.htm) |
| comp-physics-2013-syllabus-history | physics | 2013 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2013-answer-history | physics | 2013 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1139.htm) |
| comp-physics-2013-paper-history | physics | 2013 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1139.htm) |
| comp-physics-2014-syllabus-history | physics | 2014 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2014-answer-history | physics | 2014 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1138.htm) |
| comp-physics-2014-paper-history | physics | 2014 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1138.htm) |
| comp-physics-2015-syllabus-history | physics | 2015 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2015-answer-history | physics | 2015 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1137.htm) |
| comp-physics-2015-paper-history | physics | 2015 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1137.htm) |
| comp-physics-2015-scoring-history | physics | 2015 | annual_collection | scoring_guide | 官方年度页含部分实验项目评分标准；仅记录公开部分，不声称覆盖全部试题。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1137.htm) |
| comp-physics-2016-syllabus-history | physics | 2016 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2016-answer-history | physics | 2016 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1136.htm) |
| comp-physics-2016-paper-history | physics | 2016 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1136.htm) |
| comp-physics-2017-syllabus-history | physics | 2017 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2017-answer-history | physics | 2017 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1135.htm) |
| comp-physics-2017-paper-history | physics | 2017 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1135.htm) |
| comp-physics-2017-scoring-history | physics | 2017 | annual_collection | scoring_guide | 官方年度页含部分实验项目评分标准；仅记录公开部分，不声称覆盖全部试题。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1135.htm) |
| comp-physics-2018-syllabus-history | physics | 2018 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2018-answer-history | physics | 2018 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1134.htm) |
| comp-physics-2018-paper-history | physics | 2018 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1134.htm) |
| comp-physics-2019-syllabus-history | physics | 2019 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2019-answer-history | physics | 2019 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1264.htm) |
| comp-physics-2019-paper-history | physics | 2019 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1264.htm) |
| comp-physics-2020-syllabus-history | physics | 2020 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2020-answer-history | physics | 2020 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1308.htm) |
| comp-physics-2020-paper-history | physics | 2020 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1308.htm) |
| comp-physics-2021-rules-history | physics | 2021 | all | competition_charter | 官方规则栏目和章程PDF均已核验；当前环境未能稳定下载，故保持verified_link。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2021-syllabus-history | physics | 2021 | all | syllabus | 官方通用内容提要入口；未把通用页面虚构为当年新发布的年度版。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2021-answer-history | physics | 2021 | annual_collection | answer_key | 官方年度页汇集相应解答附件；本记录指向完整年度集合页而非第三方解析。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1309.htm) |
| comp-physics-2021-paper-history | physics | 2021 | annual_collection | question_paper | 官方年度页汇集初赛、复赛/决赛理论或实验试题；页面内为多个附件，未伪造单一PDF路径。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1309.htm) |
| comp-physics-2021-scoring-history | physics | 2021 | annual_collection | scoring_guide | 官方实验题附件含参考解答与评分标准；仅代表公开的实验部分，不外推为全年度完整阅卷手册。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1309.htm) |
| comp-physics-2022-rules | physics | 2022 | all | competition_rules | 官方章程目录同时保留2021第三次修订版与2025第四次修订版；本版本覆盖2022年度。 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2022-syllabus | physics | 2022 | all | syllabus | 官方通用内容范围入口。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2023-rules | physics | 2023 | all | competition_rules | 官方章程目录同时保留2021第三次修订版与2025第四次修订版；本版本覆盖2023年度。 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2023-syllabus | physics | 2023 | all | syllabus | 官方通用内容范围入口。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2024-rules | physics | 2024 | all | competition_rules | 官方章程目录同时保留2021第三次修订版与2025第四次修订版；本版本覆盖2024年度。 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2024-syllabus | physics | 2024 | all | syllabus | 官方通用内容范围入口。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2025-rules | physics | 2025 | all | competition_rules | 可公开访问不等于授权镜像，因此仅保留链接。 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2025-syllabus | physics | 2025 | all | syllabus | 官方通用内容范围入口。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |
| comp-physics-2026-rules | physics | 2026 | all | competition_rules | 截至2026-07-19，官方章程页所列现行版本为2025年第四次修订。 官方PDF正文与适用版本已通过独立网页索引核验；本机采集器连接 cpho.pku.edu.cn 超时，故保持 verified_link，不声称实体已落盘。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2026-syllabus | physics | 2026 | all | syllabus | 2026采集使用当前官方内容提要入口。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1042.htm) |

## 逐项缺口及理由

以下仅列 unavailable/download_failed；每条必须有 missing_reason。2026 年尚未到发布节点的记录与官方明确不公开的记录均保留原始状态，不用推测性内容补齐。

| ID | 学科 | 年份 | 阶段 | 类型 | 状态 | 缺口理由 | 来源 |
| --- | --- | ---: | --- | --- | --- | --- | --- |
| comp-biology-2012-rules-history | biology | 2012 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2012-syllabus-history | biology | 2012 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2012-answer-history | biology | 2012 | national_league | answer_key | unavailable | 当前官方历史下载栏目未找到该年度公开原件；未使用第三方转载补齐。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2012-paper-history | biology | 2012 | national_league | question_paper | unavailable | 当前官方历史下载栏目未找到该年度公开原件；未使用第三方转载补齐。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2012-scoring-history | biology | 2012 | national_league | scoring_guide | unavailable | 当前官方历史下载栏目未公开该年度评分细则或阅卷尺度。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2013-rules-history | biology | 2013 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2013-syllabus-history | biology | 2013 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2013-answer-history | biology | 2013 | national_league | answer_key | unavailable | 当前官方历史下载栏目未找到该年度公开原件；未使用第三方转载补齐。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2013-paper-history | biology | 2013 | national_league | question_paper | unavailable | 当前官方历史下载栏目未找到该年度公开原件；未使用第三方转载补齐。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2013-scoring-history | biology | 2013 | national_league | scoring_guide | unavailable | 当前官方历史下载栏目未公开该年度评分细则或阅卷尺度。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2014-rules-history | biology | 2014 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html) |
| comp-biology-2014-syllabus-history | biology | 2014 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html) |
| comp-biology-2014-answer-history | biology | 2014 | national_league | answer_key | unavailable | 官方活动报告证明当届试卷与答案曾向各省分发并审定，但当前页面未公开可下载的试卷或答案原件。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html) |
| comp-biology-2014-paper-history | biology | 2014 | national_league | question_paper | unavailable | 官方活动报告证明当届试卷与答案曾向各省分发并审定，但当前页面未公开可下载的试卷或答案原件。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html) |
| comp-biology-2014-scoring-history | biology | 2014 | national_league | scoring_guide | unavailable | 当前官方历史下载栏目未公开该年度评分细则或阅卷尺度。 | [官方来源](https://www.botany.org.cn/swxjs/swxls/201511/t20151115_584944.html) |
| comp-biology-2015-rules-history | biology | 2015 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2015-syllabus-history | biology | 2015 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2015-scoring-history | biology | 2015 | national_league | scoring_guide | unavailable | 官方历史页公开试题和答案，但本轮未核验到独立完整评分细则；不把答案自动等同于评分标准。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2017-rules-history | biology | 2017 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2017-syllabus-history | biology | 2017 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2019-rules-history | biology | 2019 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2019-syllabus-history | biology | 2019 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2019-scoring-history | biology | 2019 | national_league | scoring_guide | unavailable | 官方历史页公开试题和答案，但本轮未核验到独立完整评分细则；不把答案自动等同于评分标准。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2021-rules-history | biology | 2021 | all | implementation_rules | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整规则版本。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2021-syllabus-history | biology | 2021 | all | syllabus | unavailable | 当前官方历史档案未提供可与该年度精确对应的完整大纲原件。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2021-scoring-history | biology | 2021 | national_league | scoring_guide | unavailable | 官方历史页公开试题和答案，但本轮未核验到独立完整评分细则；不把答案自动等同于评分标准。 | [官方来源](https://www.czs.org.cn/swjs/lsstxz/index.html) |
| comp-biology-2022-final-materials | biology | 2022 | national_final | question_answer_scoring_status | unavailable | 官方公开档案未找到2022年全国赛完整试题、答案与评分细则。 | [官方来源](https://www.czs.org.cn/swjs/swls/index.html) |
| comp-biology-2023-final-materials | biology | 2023 | national_final | question_answer_scoring_status | unavailable | 官方公开档案未找到2023年全国赛完整试题、答案与评分细则。 | [官方来源](https://www.czs.org.cn/swjs/swls/index.html) |
| comp-biology-2024-final-materials | biology | 2024 | national_final | question_answer_scoring_status | unavailable | 官方公开档案未找到2024年全国赛完整试题、答案与评分细则。 | [官方来源](https://www.czs.org.cn/swjs/swls/index.html) |
| comp-biology-2025-final-materials | biology | 2025 | national_final | question_answer_scoring_status | unavailable | 现行章程明确全国竞赛试题及国家队选拔试题不公开；公开站点亦未提供答案和逐题评分表。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2026/art_79b86eb0485247b88bca203984378cd2.html) |
| comp-biology-2026-final-materials | biology | 2026 | national_final | question_answer_scoring_status | unavailable | 章程明确全国竞赛试题及国家队选拔试题不公开；逐题答案与阅卷表亦未公开。 | [官方来源](https://www.czs.org.cn/swjs/gkjssxz/art/2026/art_79b86eb0485247b88bca203984378cd2.html) |
| comp-chem-2012-rules-history | chemistry | 2012 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2012-syllabus-history | chemistry | 2012 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2012-scoring-history | chemistry | 2012 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/ccho/) |
| comp-chem-2013-rules-history | chemistry | 2013 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2013-syllabus-history | chemistry | 2013 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2013-scoring-history | chemistry | 2013 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/library/copy/72.html) |
| comp-chem-2014-rules-history | chemistry | 2014 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2014-syllabus-history | chemistry | 2014 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2014-scoring-history | chemistry | 2014 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/library/copy/73.html) |
| comp-chem-2015-rules-history | chemistry | 2015 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2015-syllabus-history | chemistry | 2015 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2015-scoring-history | chemistry | 2015 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/library/copy/74.html) |
| comp-chem-2016-rules-history | chemistry | 2016 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2016-syllabus-history | chemistry | 2016 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2016-scoring-history | chemistry | 2016 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/notice/a978.html) |
| comp-chem-2017-rules-history | chemistry | 2017 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2017-syllabus-history | chemistry | 2017 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2017-scoring-history | chemistry | 2017 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/ccho/a1103.html) |
| comp-chem-2018-rules-history | chemistry | 2018 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2018-syllabus-history | chemistry | 2018 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2018-scoring-history | chemistry | 2018 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/library/copy/77.html) |
| comp-chem-2019-rules-history | chemistry | 2019 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2019-syllabus-history | chemistry | 2019 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2019-scoring-history | chemistry | 2019 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/notice/a3393.html) |
| comp-chem-2020-rules-history | chemistry | 2020 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2020-syllabus-history | chemistry | 2020 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2020-scoring-history | chemistry | 2020 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/notice/a3821.html) |
| comp-chem-2021-rules-history | chemistry | 2021 | all | work_regulations | unavailable | 中国化学会资料库可证明存在历史制度文件，但未给出可与该年度精确对应的版本及生效区间。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2021-syllabus-history | chemistry | 2021 | all | syllabus | unavailable | 中国化学会当前公开资料库未提供可与该年度精确对应、无需登录即可核验的基本要求原件。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2021-scoring-history | chemistry | 2021 | preliminary | scoring_guide | unavailable | 官方公开页提供参考答案，但未提供可独立核验的完整逐题评分细则或阅卷尺度；不把答案等同于评分手册。 | [官方来源](https://www.chemsoc.org.cn/notice/a4496.html) |
| comp-chem-2022-syllabus | chemistry | 2022 | all | syllabus | unavailable | 官方制度文件将《中国化学奥林匹克基本要求》列为命题依据，但中国化学会当前公开资料库未提供可核验的2022版全文或版本页；不以第三方转载补位。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2022-final-materials | chemistry | 2022 | national_final | question_answer_scoring_status | unavailable | 官方公开通知与资料库公开区未找到该年决赛完整试题、答案和评分细则。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2022-prelim-scoring | chemistry | 2022 | preliminary | scoring_guide | unavailable | 公开通知仅提供题目与参考答案；资料库完整答卷需会员访问，未见公开逐题评分细则。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2023-syllabus | chemistry | 2023 | all | syllabus | unavailable | 官方制度文件将《中国化学奥林匹克基本要求》列为命题依据，但中国化学会当前公开资料库未提供可核验的2023版全文或版本页；不以第三方转载补位。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2023-final-materials | chemistry | 2023 | national_final | question_answer_scoring_status | unavailable | 官方公开通知与资料库公开区未找到该年决赛完整试题、答案和评分细则。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2023-prelim-scoring | chemistry | 2023 | preliminary | scoring_guide | unavailable | 公开答案不是完整评分细则；官方资料库完整答卷需会员访问。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2024-syllabus | chemistry | 2024 | all | syllabus | unavailable | 官方制度文件将《中国化学奥林匹克基本要求》列为命题依据，但中国化学会当前公开资料库未提供可核验的2024版全文或版本页；不以第三方转载补位。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2024-final-materials | chemistry | 2024 | national_final | question_answer_scoring_status | unavailable | 官方公开通知与资料库公开区未找到该年决赛完整试题、答案和评分细则。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2024-prelim-scoring | chemistry | 2024 | preliminary | scoring_guide | unavailable | 公开答案不是完整评分细则；官方资料库完整答卷需会员访问。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2025-syllabus | chemistry | 2025 | all | syllabus | unavailable | 官方制度文件将《中国化学奥林匹克基本要求》列为命题依据，但中国化学会当前公开资料库未提供可核验的2025版全文或版本页；不以第三方转载补位。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2025-final-materials | chemistry | 2025 | national_final | question_answer_scoring_status | unavailable | 除总分折算占比外，公开区未找到完整决赛试题、答案和逐题评分细则。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2025-prelim-scoring | chemistry | 2025 | preliminary | scoring_guide | unavailable | 公开答案不是完整评分细则；官方资料库完整答卷需会员访问。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2026-syllabus | chemistry | 2026 | all | syllabus | unavailable | 2026现行工作条例明确以《中国化学奥林匹克基本要求》为命题依据，但通知及公开资料库未附可独立核验的基本要求全文；不将实施细则本身冒充考纲。 | [官方来源](https://www.chemsoc.org.cn/notice/a6988.html) |
| comp-chem-2026-prelim-answer | chemistry | 2026 | preliminary | answer_key | unavailable | 截至2026-07-19，2026年初赛参考答案尚未在官方站点发布。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2026-prelim-paper | chemistry | 2026 | preliminary | question_paper | unavailable | 截至2026-07-19，2026年初赛试题尚未在官方站点发布。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-chem-2026-scoring | chemistry | 2026 | preliminary | scoring_guide | unavailable | 截至2026-07-19，2026年逐题评分细则尚未在官方站点发布。 | [官方来源](https://www.chemsoc.org.cn/library/p42/all) |
| comp-informatics-2012-rules-history | informatics | 2012 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2012-syllabus-history | informatics | 2012 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2012-paper-history | informatics | 2012 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2012-11-19/710415.shtml) |
| comp-informatics-2013-rules-history | informatics | 2013 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2013-syllabus-history | informatics | 2013 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2013-paper-history | informatics | 2013 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2013-11-18/710416.shtml) |
| comp-informatics-2014-rules-history | informatics | 2014 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2014-syllabus-history | informatics | 2014 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2014-paper-history | informatics | 2014 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2014-11-17/710417.shtml) |
| comp-informatics-2015-rules-history | informatics | 2015 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2015-syllabus-history | informatics | 2015 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2015-paper-history | informatics | 2015 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2016-rules-history | informatics | 2016 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2016-syllabus-history | informatics | 2016 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2016-paper-history | informatics | 2016 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2016-11-29/710420.shtml) |
| comp-informatics-2017-rules-history | informatics | 2017 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2017-syllabus-history | informatics | 2017 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2017-paper-history | informatics | 2017 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2018-rules-history | informatics | 2018 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2018-syllabus-history | informatics | 2018 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2018-paper-history | informatics | 2018 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2018-11-20/710421.shtml) |
| comp-informatics-2019-rules-history | informatics | 2019 | all | competition_rules | unavailable | NOI现行规则页未提供可与该年度精确对应的完整历史版本，故不以现行规则倒填。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2019-syllabus-history | informatics | 2019 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2019-paper-history | informatics | 2019 | NOIP | question_paper | unavailable | NOI官方历年资料栏目未列出2019年NOIP题面包，本轮未找到可核验的官方公开原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2020-syllabus-history | informatics | 2020 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2020-paper-history | informatics | 2020 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2020-12-08/718239.shtml) |
| comp-informatics-2021-syllabus-history | informatics | 2021 | all | syllabus | unavailable | NOI当前公开的能力/知识范围版本无法与该年度精确对应；未找到可核验的年度历史大纲原件。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_3.shtml) |
| comp-informatics-2021-paper-history | informatics | 2021 | NOIP | question_paper | unavailable | 官方历年页提供测试数据或年度索引，但本轮未核验到可独立登记的正式题面原件；测试数据另列，不冒充题面。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2021-11-30/750843.shtml) |
| comp-informatics-2022-noip-paper | informatics | 2022 | NOIP | question_paper | unavailable | 该官方页提供测试数据，但本次未发现独立、带明确镜像许可的正式题面包。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/2022-12-06/780970.shtml) |
| comp-informatics-2023-noip-paper | informatics | 2023 | NOIP | question_paper | unavailable | 官方公开区找到2023测试数据、申诉通知和题目分析，但未找到可独立核验的NOIP 2023正式题面包。 | [官方来源](https://www.noi.cn/zxzy/lnzl/index_2.shtml) |
| comp-informatics-2026-noi-main-status | informatics | 2026 | NOI | question_and_test_data_status | unavailable | 截至2026-07-19，官方历年资料栏目尚未发布NOI 2026全国赛完整题面和测试数据。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/index.shtml) |
| comp-informatics-2026-noip-status | informatics | 2026 | NOIP | question_and_test_data_status | unavailable | 截至2026-07-19，NOIP 2026尚未发布正式题面、测试数据与获奖/评分口径。 | [官方来源](https://www.noi.cn/zxzy/lnzl/jszl/index.shtml) |
| comp-math-2012-rules-history | mathematics | 2012 | all | competition_rules | unavailable | 中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2012-syllabus-history | mathematics | 2012 | all | syllabus_and_competition_structure | unavailable | 中国数学会当前公开档案未提供该年度可核验的大纲原件。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2012-answer-history | mathematics | 2012 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2012-paper-history | mathematics | 2012 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2012-scoring-history | mathematics | 2012 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2013-rules-history | mathematics | 2013 | all | competition_rules | unavailable | 中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2013-syllabus-history | mathematics | 2013 | all | syllabus_and_competition_structure | unavailable | 中国数学会当前公开档案未提供该年度可核验的大纲原件。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2013-answer-history | mathematics | 2013 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2013-paper-history | mathematics | 2013 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2013-scoring-history | mathematics | 2013 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2014-rules-history | mathematics | 2014 | all | competition_rules | unavailable | 中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2014-syllabus-history | mathematics | 2014 | all | syllabus_and_competition_structure | unavailable | 中国数学会当前公开档案未提供该年度可核验的大纲原件。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2014-answer-history | mathematics | 2014 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2014-paper-history | mathematics | 2014 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2014-scoring-history | mathematics | 2014 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2015-rules-history | mathematics | 2015 | all | competition_rules | unavailable | 中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2015-syllabus-history | mathematics | 2015 | all | syllabus_and_competition_structure | unavailable | 中国数学会当前公开档案未提供该年度可核验的大纲原件。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2015-answer-history | mathematics | 2015 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2015-paper-history | mathematics | 2015 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2015-scoring-history | mathematics | 2015 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2016-rules-history | mathematics | 2016 | all | competition_rules | unavailable | 中国数学会现行历史栏目未提供可与该年度精确对应的完整规则版本；未用第三方转载补齐。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2016-syllabus-history | mathematics | 2016 | all | syllabus_and_competition_structure | unavailable | 中国数学会当前公开档案未提供该年度可核验的大纲原件。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2016-answer-history | mathematics | 2016 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2016-paper-history | mathematics | 2016 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2016-scoring-history | mathematics | 2016 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2017-answer-history | mathematics | 2017 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2017-paper-history | mathematics | 2017 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2017-scoring-history | mathematics | 2017 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2018-answer-history | mathematics | 2018 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2018-paper-history | mathematics | 2018 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2018-scoring-history | mathematics | 2018 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2019-answer-history | mathematics | 2019 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2019-paper-history | mathematics | 2019 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2019-scoring-history | mathematics | 2019 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2020-answer-history | mathematics | 2020 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2020-paper-history | mathematics | 2020 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2020-scoring-history | mathematics | 2020 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2021-answer-history | mathematics | 2021 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方竞赛档案未找到该年度标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2021-paper-history | mathematics | 2021 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方竞赛档案未找到该年度正式试卷下载；未采用题库或培训机构转载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2021-scoring-history | mathematics | 2021 | national_high_school_mathematics_league | scoring_guide | unavailable | 中国数学会官方竞赛档案未公开该年度逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/12.html) |
| comp-math-2022-league-answer | mathematics | 2022 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方赛事页面未找到标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/954.html) |
| comp-math-2022-league-paper | mathematics | 2022 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方赛事页面仅公开结果，未找到正式试卷下载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/954.html) |
| comp-math-2022-league-scoring | mathematics | 2022 | national_high_school_mathematics_league | scoring_guide | unavailable | 官方页面未公开逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/954.html) |
| comp-math-2023-league-answer | mathematics | 2023 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方赛事页面未找到标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1120.html) |
| comp-math-2023-league-paper | mathematics | 2023 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方赛事页面仅公开结果，未找到正式试卷下载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1120.html) |
| comp-math-2023-league-scoring | mathematics | 2023 | national_high_school_mathematics_league | scoring_guide | unavailable | 官方页面未公开逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1120.html) |
| comp-math-2024-league-answer | mathematics | 2024 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方赛事页面未找到标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1252.html) |
| comp-math-2024-league-paper | mathematics | 2024 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方赛事页面仅公开结果，未找到正式试卷下载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1252.html) |
| comp-math-2024-league-scoring | mathematics | 2024 | national_high_school_mathematics_league | scoring_guide | unavailable | 官方页面未公开逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1252.html) |
| comp-math-2025-league-answer | mathematics | 2025 | national_high_school_mathematics_league | answer_key | unavailable | 中国数学会官方赛事页面未找到标准答案。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1356.html) |
| comp-math-2025-league-paper | mathematics | 2025 | national_high_school_mathematics_league | question_paper | unavailable | 中国数学会官方赛事页面仅公开结果，未找到正式试卷下载。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1356.html) |
| comp-math-2025-league-scoring | mathematics | 2025 | national_high_school_mathematics_league | scoring_guide | unavailable | 官方页面未公开逐题评分细则或阅卷尺度。 | [官方来源](https://www.cms.org.cn/Home/comp/comp_details/id/1356.html) |
| comp-math-2026-league-answer | mathematics | 2026 | national_high_school_mathematics_league | answer_key | unavailable | 截至2026-07-19，2026年标准答案尚未在官方站点发布。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/11.html) |
| comp-math-2026-league-paper | mathematics | 2026 | national_high_school_mathematics_league | question_paper | unavailable | 截至2026-07-19，2026年赛事试卷尚未在官方站点发布。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/11.html) |
| comp-math-2026-league-scoring | mathematics | 2026 | national_high_school_mathematics_league | scoring_guide | unavailable | 截至2026-07-19，2026年评分细则尚未在官方站点发布。 | [官方来源](https://www.cms.org.cn/Home/comp/comp/cid/11.html) |
| comp-physics-2012-rules-history | physics | 2012 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2012-scoring-history | physics | 2012 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1140.htm) |
| comp-physics-2013-rules-history | physics | 2013 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2013-scoring-history | physics | 2013 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1139.htm) |
| comp-physics-2014-rules-history | physics | 2014 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2014-scoring-history | physics | 2014 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1138.htm) |
| comp-physics-2015-rules-history | physics | 2015 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2016-rules-history | physics | 2016 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2016-scoring-history | physics | 2016 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1136.htm) |
| comp-physics-2017-rules-history | physics | 2017 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2018-rules-history | physics | 2018 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2018-scoring-history | physics | 2018 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1134.htm) |
| comp-physics-2019-rules-history | physics | 2019 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2019-scoring-history | physics | 2019 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1264.htm) |
| comp-physics-2020-rules-history | physics | 2020 | all | competition_charter | unavailable | 官方规则栏目未提供可与该年度精确对应的完整历史章程原件；2021版虽列出历次修订年份，但不据此回填旧版全文。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2020-scoring-history | physics | 2020 | annual_collection | scoring_guide | unavailable | 官方年度页公开试题与解答，但本轮未发现覆盖全部项目的独立评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1053/1308.htm) |
| comp-physics-2022-answer | physics | 2022 | national_competition | answer_key | unavailable | 官方历年试题与解答栏目未找到2022官方解答。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2022-paper | physics | 2022 | national_competition | question_paper | unavailable | 官方历年试题与解答栏目当前最晚仅列至2021年，未找到2022正式试题。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2022-scoring | physics | 2022 | national_competition | scoring_guide | unavailable | 官方实施通知未附逐题评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/info/1033/1305.htm) |
| comp-physics-2023-answer | physics | 2023 | national_competition | answer_key | unavailable | 官方历年试题与解答栏目未找到2023官方解答。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2023-paper | physics | 2023 | national_competition | question_paper | unavailable | 官方历年试题与解答栏目当前最晚仅列至2021年，未找到2023正式试题。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2023-scoring | physics | 2023 | national_competition | scoring_guide | unavailable | 官方章程页未公开2023逐题评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2024-answer | physics | 2024 | national_competition | answer_key | unavailable | 官方历年试题与解答栏目未找到2024官方解答。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2024-paper | physics | 2024 | national_competition | question_paper | unavailable | 官方历年试题与解答栏目当前最晚仅列至2021年，未找到2024正式试题。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2024-scoring | physics | 2024 | national_competition | scoring_guide | unavailable | 官方章程页未公开2024逐题评分细则或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2025-answer | physics | 2025 | national_competition | answer_key | unavailable | 官方历年试题与解答栏目未找到2025官方解答。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2025-paper | physics | 2025 | national_competition | question_paper | unavailable | 官方历年试题与解答栏目当前最晚仅列至2021年，未找到2025正式试题。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2025-scoring | physics | 2025 | national_competition | scoring_guide | unavailable | 2025章程说明统一命题与评分组织，但未公开逐题评分表或阅卷尺度。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |
| comp-physics-2026-answer | physics | 2026 | national_competition | answer_key | unavailable | 截至2026-07-19，2026年官方解答尚未发布。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2026-paper | physics | 2026 | national_competition | question_paper | unavailable | 截至2026-07-19，2026年正式试题尚未在官方站点发布。 | [官方来源](https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm) |
| comp-physics-2026-scoring | physics | 2026 | national_competition | scoring_guide | unavailable | 截至2026-07-19，2026年逐题评分细则尚未发布。 | [官方来源](https://cpho.pku.edu.cn/gywm/jszc.htm) |

## 制度性不适用

NOI 官方以测试数据、评测器和申诉流程进行机器判题，不存在可等同于主观题参考答案或人工阅卷评分细则的独立文档，因此这些槽位明确记为 not_applicable。test_data、scoring_framework、test_data_and_scoring_reference 均不参与 answer/scoring_standard 语义别名匹配。

| ID | 年份 | 类型 | 原因 | 来源 |
| --- | ---: | --- | --- | --- |
| comp-informatics-2012-answer-history | 2012 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2012-scoring-history | 2012 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2013-answer-history | 2013 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2013-scoring-history | 2013 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2014-answer-history | 2014 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2014-scoring-history | 2014 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2015-answer-history | 2015 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2015-scoring-history | 2015 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2016-answer-history | 2016 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2016-scoring-history | 2016 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2017-answer-history | 2017 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2017-scoring-history | 2017 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2018-answer-history | 2018 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2018-scoring-history | 2018 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2019-answer-history | 2019 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2019-scoring-history | 2019 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2020-answer-history | 2020 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2020-scoring-history | 2020 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2021-answer-history | 2021 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立answer_key；测试数据另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2021-scoring-history | 2021 | scoring_guide | NOI采用自动评测与申诉流程，不存在可等同于主观题人工阅卷尺度的独立scoring_guide；不把测试数据冒充评分手册。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2022-answer-not-applicable | 2022 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立 answer_key；测试数据和评分口径另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2022-scoring-not-applicable | 2022 | scoring_guide | NOI条例说明程序设计竞赛通过程序输出与测试数据评测，不按解题过程人工给分；test_data、scoring_reference、score_review_policy 独立入库。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2023-answer-not-applicable | 2023 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立 answer_key；测试数据和评分口径另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2023-scoring-not-applicable | 2023 | scoring_guide | NOI条例说明程序设计竞赛通过程序输出与测试数据评测，不按解题过程人工给分；test_data、scoring_reference、score_review_policy 独立入库。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2024-answer-not-applicable | 2024 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立 answer_key；测试数据和评分口径另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2024-scoring-not-applicable | 2024 | scoring_guide | NOI条例说明程序设计竞赛通过程序输出与测试数据评测，不按解题过程人工给分；test_data、scoring_reference、score_review_policy 独立入库。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2025-answer-not-applicable | 2025 | answer_key | 程序设计竞赛以测试数据、标准输出和评测程序判分，不存在可等同于纸笔标准答案的独立 answer_key；测试数据和评分口径另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2025-scoring-not-applicable | 2025 | scoring_guide | NOI条例说明程序设计竞赛通过程序输出与测试数据评测，不按解题过程人工给分；test_data、scoring_reference、score_review_policy 独立入库。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2026-answer-not-applicable | 2026 | answer_key | 竞赛尚未举行不改变程序竞赛的资料形态：传统纸笔 answer_key 不适用；未来发布的测试数据与评分口径须另列。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |
| comp-informatics-2026-scoring-not-applicable | 2026 | scoring_guide | 竞赛尚未举行不改变程序化评测形态：传统逐题人工评分表不适用；未来 test_data、scoring_reference、score_review_policy 须独立登记。 | [官方来源](https://www.noi.cn/gynoi/tlgd/2020-07-07/710424.shtml) |

## 关键边界

- 生物 2022–2026 联赛试卷和答案来自中国植物学会/中国动物学会官方页面；这不代表全国决赛材料已经公开。决赛缺口仍逐项保留。
- 2022–2024 生物答案表含逐题分值，因此答案文件可同时作为评分证据；2025–2026 试卷首页含部分得分规则。没有把它们表述成独立的完整评分手册。
- 数学与物理没有用非授权转载填补官方站点缺口。化学页图受 permission_required 约束；NOI 开放材料按其原许可和官方发布方式保存。
- 本报告只审计 competition 范围。全局抽取、导入、统计和跨赛道审计应在所有代理合并后统一执行。

## 本地一致性结果

- downloaded 记录：141
- 唯一被引用文件：136
- raw/competition 实际文件：136（生成报告前的本地校验为零孤儿文件）
- 化学材料组：10
- 化学页图资产：98
- 期望槽位：377；匹配：377；未匹配：0

## 2012–2021 历史扩充审计

- 本轮新增 261 条全国竞赛历史记录：verified_link 101、unavailable 140、not_applicable 20。
- 一手来源域名共 7 个：cpho.pku.edu.cn、czs.org.cn、www.botany.org.cn、www.chemsoc.org.cn、www.cms.org.cn、www.czs.org.cn、www.noi.cn。只登记中国数学会、CPhO、 中国化学会、全国中学生生物学竞赛委员会/承办学会和NOI/CCF官方来源。
- verified_link 仅表示官方页面或页面内附件已核验，不表示实体已经落盘。当前网络环境未能稳定批量下载历史附件，因此这些记录的 local_path、byte_size、sha256 均保持为空。
- 物理年度页通常同时承载多阶段试题和解答；化学历史材料多为版权受限的逐页图片/资料库阅读器；生物仅登记公开的全国联赛材料；NOI测试数据与传统纸笔答案、人工阅卷细则严格分开。
- 无法从官方站点取得的年度原件逐项保留 unavailable 与 missing_reason；没有用题库、培训机构或来源不明转载制造“已拿全”。

| 学科 | 总计 | downloaded | verified_link | unavailable | download_failed | not_applicable |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| biology | 53 | 0 | 27 | 26 | 0 | 0 |
| chemistry | 50 | 0 | 20 | 30 | 0 | 0 |
| informatics | 58 | 0 | 10 | 28 | 0 | 20 |
| mathematics | 50 | 0 | 10 | 40 | 0 | 0 |
| physics | 50 | 0 | 34 | 16 | 0 | 0 |

