# live D1 评分资料最小人工审核包

状态：pending_human_review

本包有 11 个来源审核任务。它只把候选资料整理成可执行的来源审核输入，不包含任何预设批准决定，不会写入 live D1，也不会使资料进入产品。

| 分区 | 证据深度 | 年度属性 | 内容摘要指纹 | 状态 |
|---|---|---|---|---|
| partition-national | detailed_cross_region_process | 2026 | a1b8c24d7751… | pending |
| partition-hebei | limited_process | 2026 | 2270c0f8174a… | pending |
| partition-hubei | review_boundary_only | 2026 | 33ca5a5b2b9b… | pending |
| partition-hubei | historical_math_detailed | 历史 | 688d94623279… | pending |
| partition-guangdong | review_boundary_only | 2026 | f8e89e7751d8… | pending |
| partition-guangxi | detailed_policy_process | 2026 | ac78d3f5af22… | pending |
| partition-hainan | detailed_policy_process | 2026 | 544166695225… | pending |
| partition-hainan | review_boundary_only | 2026 | 8c5f0a5b202a… | pending |
| partition-guizhou | detailed_policy_process | 2026 | 77b8e2e7c245… | pending |
| partition-qinghai | detailed_public_process | 2026 | 78fe820173eb… | pending |
| partition-qinghai | review_boundary_only | 2026 | 0ecd2fe6aa29… | pending |

## 最小执行顺序

1. 人工打开原始页面，核对发布主体、公开可访问性、年份、支持/不支持的主张和权利边界。
2. 以 pending_review 和全零 digest 插入 grading_standard_sources。
3. 按 JSON 包给出的 canonicalPayload 复算 SHA-256，并且只绑定一次。
4. 追加 grading_standard_review_events；reviewer_ref 必须能追溯到真人，reason 必须写明证据范围和权利判断。
5. 只有在事件写入后，才可把来源状态改为人工决定；事件和来源内容均不可修改或删除。
6. 来源批准不等于 Profile 批准。地区 Profile、Profile-source 链接、精确卷型映射和 product_eligible 必须分别审核。

## 仍然阻断产品化的事实

- 本包没有任何公开可用的数学逐题评分细则或评卷样卷。
- 吉林仍没有通过本轮定向官方检索的2026普通高考评卷流程新来源。
- 湖北2024数学详细流程只属于历史背景，不能提升为2026规则。
- 教育部中央平台转载页在批准前仍须由人工确认原发布主体和持续可访问性。

机器可读任务、规范化字段、摘要和事件模板见同目录 JSON 文件。
