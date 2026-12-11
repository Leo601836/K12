# 高考二级来源实体完整性校验

校验时间：2026-07-19  
对象：`gaokao-secondary-2024-national_a-chinese`

## 技术校验

- 年份、卷型、科目：2024 年、全国甲卷、语文，条目页标题与正文均匹配。
- 已遍历 18 个试卷 CMS 分页和 11 个“试题及答案”CMS 分页。
- 去重后取得 20 个正文图片资产，隔离 ZIP 共 50 个条目、12,185,802 字节。
- ZIP CRC、整体 SHA-256、文件大小和内部目录索引均通过；SHA-256 为 `c696c30a8ac0848c6e75be80f35bcea85dddd42a96bae70d6c52798f4cb175d9`。
- 试卷首页显示“2024 年普通高等学校招生全国统一考试（全国甲卷）语文”，试卷末页包含第 23 题作文，身份与首末页顺序通过视觉抽检。

## 完整性失败

答案序列最后一张正文图片明确标注“第11页/共12页”，但公开条目只提供到该页，未提供第 12 页。因此该来源不能证明参考答案文档完整，不能登记为完整的 `paper_and_reference_answer` 实体。

处理结果：

- manifest 保持 `collection_status=verified_link`。
- `entity_acquisition_status=partial_evidence`。
- 逐项原因写入 `entity_missing_reason`。
- 部分证据保存在 `data/foundation/quarantine/gaokao/2024/gaokao-secondary-2024-national_a-chinese.partial.zip`，不在 `raw` 资产目录中，也不计入实体下载统计。

## 后续准入规则

采集器默认把技术抓取成功但尚未完成印刷页连续性复核的包放入 `quarantine`。只有 `data/foundation/acquisitions/gaokao-secondary-completeness-reviews.jsonl` 存在 `status=complete`，并同时记录 `reviewed_at`、`method` 和 `evidence`，记录才允许转为 `downloaded`。

## 外部阻塞

继续公开来源采集时，网络审批系统返回本次 Codex 用量上限，提示 2026-07-25 12:59 后重试；按审批要求未切换通道绕过。因此本轮只完成上述端到端探针和离线完整性规则，未将其余 325 条链接冒充为实体文件。
