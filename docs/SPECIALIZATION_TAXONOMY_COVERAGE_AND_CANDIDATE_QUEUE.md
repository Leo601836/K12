# 专项 taxonomy 覆盖与候选审核队列

更新时间：2026-08-28

## 当前结论

高三普通高考数学 taxonomy 共 79 个节点，其中 66 个是可训练知识点。系统现在为全部 79 个节点生成明确覆盖状态；当前 66 个可训练节点仍全部禁止作为正式产品内容，已批准可用数量为 0。

这解决的是“系统是否知道哪里缺内容、缺口能否进入可审核流程”，不是用自动生成内容替代教研批准。

## 缺口处理

学生手工输入或 AI 推荐的主题如果缺少完整训练内容、独立检测题，或无法唯一对应 taxonomy：

1. 专项服务保持 `pending_content` 或 `pending_classification`，不生成检测；
2. 记录学生会话内的内容缺口；
3. 生成一个不含教学主张、题目、答案或评分标准的候选编写 brief；
4. 将 brief 写入内部人工审核队列；
5. 候选表永久保持 `product_eligible=0`，后续即使通过内容集成审核，也必须另行建立正式、版本化的产品内容包。

内部队列 API 为 `/api/internal/specialization/content-candidates`，复用默认关闭的内部审核认证。它不是学生接口。

## 覆盖证据

运行：

```powershell
cd apps/web
npm.cmd run specialization:taxonomy:coverage
```

生成：

- `reports/specialization-readiness/g3-math-taxonomy-coverage.json`
- `reports/specialization-readiness/g3-math-taxonomy-coverage.md`

报告通过只表示 79/79 节点都有显式状态、所有未批准节点都安全阻断、候选队列已经接通。`publicationReady=false` 仍是正常且必须保留的结果，直到真实教研、题目、评分、权利和产品审核全部完成。

## 数据库

迁移 `0061_specialization_taxonomy_coverage_and_candidate_queue.sql` 新增：

- 不可修改的 taxonomy 覆盖快照与逐节点状态；
- 动态的 `specialization_taxonomy_coverage_current` 视图；
- 候选 brief 队列与追加式事件；
- 会话、专项包、主题和缺口一致性触发器；
- 正常操作禁止修改或删除，验证后的用户数据删除仍可沿会话级联执行。

任何 Demo 卡、候选映射、空 brief 或待审核事件都不构成正式课程、正式题库、评分细则或掌握结论。
