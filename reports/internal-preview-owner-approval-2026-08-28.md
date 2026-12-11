# 内部版本全量所有者批准记录

> 记录时间：2026-08-28（Asia/Shanghai）  
> 当前策略：`owner-internal-preview-continuous-v1`  
> 决定：`owner_approved_for_internal_preview`  
> 适用范围：受保护内部预览和内部研究，不是正式产品批准。

## 结论

产品所有者已批准全部合同有效候选进入受保护内部版本。策略采用 `continuous_candidate_scope`，没有候选数量上限；以后新增的候选只要通过数据合同校验，且仍处于候选、待审或内部预览状态，就自动获得相同的内部预览批准。

以下内容永远不会自动获批：`rejected`、`rejected_lead`、`quarantined`、`blocked`、`rights_denied`、`privacy_blocked`、`removed`、`missing`、`not_publicly_available`、`unavailable`，以及任何合同校验失败的记录。

## 当前九个连续范围

| 范围 | 当前可核对数量 | 内部状态 |
| --- | ---: | --- |
| 高一数学候选学习路线 | 14 个单元 | 所有者已批准内部预览 |
| 高三数学完整效果候选 | 66 个知识点 | 所有者已批准内部预览 |
| 方法论三 Agent 分析候选 | 5 张数列方法卡 | 所有者已批准内部预览 |
| 教师方法论资料清单候选 | 11,863 条学科归属事件 | 所有者已批准内部研究预览 |
| 高三九科知识图谱候选 | 765 个节点 | 所有者已批准内部预览 |
| 高三数学补弱演示候选 | 10 张方法卡 | 所有者已批准内部预览 |
| 专项训练内容缺口候选 | 当前静态种子 0，后续队列自动适用 | 所有者已批准内部预览策略 |
| 全国评卷研究库存候选 | 50 条有效候选；另 46 条缺失、不可得或拒绝项不批准 | 所有者已批准内部研究预览 |
| 地方评卷辅助资料候选 | 202 条唯一链接（基础 49 + 本轮去重新增 153） | 所有者已批准内部研究预览 |

这些范围有交叉，不能相加成唯一内容总数。

## 不随本次批准改变的门禁

- `humanReviewRequired=true`
- `productEligible=false`
- `formalCourse=false`
- `formalMastery=false`
- `formalScoring=false`
- `publicCatalogEligible=false`
- `publicLaunchApproved=false`
- 教研审核状态不变。
- 来源权利与转载授权状态不变。
- 公开 `/product`、公开方法论目录、学习计划、Tutor 和公网发布均没有接入本批准层。

## 实现与验证

- `0064` 建立版本化连续策略、只追加批准事件和当前状态视图。
- 数据库触发器禁止修改或删除旧策略与事件；策略调整必须新增版本。
- 统一纯函数只允许合同有效候选进入内部预览，并拒绝缺失、隔离、拒绝、阻断和任何正式/公开升级请求。
- `/internal/methodology-preview`、`/internal/methodology-student-preview`、`/internal/g3-math-complete-preview` 已显示“内部所有者已批准预览”。
- 新增受保护状态接口 `/api/internal/preview-approvals`；沿用内部审阅身份或令牌门禁。
- 评卷资料扩充定向测试：14/14 通过；实际执行 0064 current view 的审批审计测试：2/2 通过。
- 全量自动化：269 项，268 项通过、0 失败、1 项因当前 Windows 不允许创建测试软链接而跳过。
- production build、TypeScript、ESLint、完整本地迁移、定时清理和师生学校 D1 E2E：通过。
- 本地真实浏览器验收：三个内部预览页面均返回 200 并可见“内部所有者已批准预览”及“不是正式发布/推荐”边界；公开 `/product/` 返回 200，未出现内部所有者批准提示，也未接入内部批准状态。
- 内部批准审计脚本：通过，9/9 范围为当前所有者内部预览批准，地方评卷范围观察到 202 条，所有正式与公开标志为 0。

## 仍需后续完成

内部预览批准解决的是“内部版本是否可以全部查看和研究”，没有替代数学教师审核、来源授权、地方正式评分资料验证、真实学生验收或最后的公网上线验收。
