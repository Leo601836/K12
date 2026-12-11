# 方法论候选二审记录

这里保存对已发现候选的二次证据审计。审计只使用公开标题、简介、作者、分集元数据和聚合指标，不下载或保存视频、字幕、转写、原评论或学生个人信息。

`retain` 表示主题映射与公开方法证据足以进入 `pending_review` 候选池；它不代表教学内容已经审看、教师资质已经核验、学习效果已经证明或内容可以公开推荐。`quarantine` 表示候选仍保留在研究暂存区，但不会写入正式 manifest 或本地 D1。

本轮 B 站硬门槛：

- `high`：播放量至少 100,000 且收藏量至少 1,500，并且公开标题或简介能直接支撑所存方法框架。
- `medium`：达到准备脚本中的中质触达与互动门槛，并满足同样的方法证据要求。
- 仅有专题名称、课程时长或高热度，不能反推出具体步骤；主题过窄、年级不符、整卷泛讲、主要为营销、纯答案或超出普通高中范围时进入隔离区。

`exclusion_checks.marketing=false` 的含义是“未触发以营销为主的排除条件”，并不表示简介中绝对没有讲义、课程或账号提示。出现导流但主体仍是可核验教学内容时保留风险说明，最终是否采用仍由人工内容与版权审核决定。

当前审计文件：

- `bilibili-humanities-secondary-audit-2026-07-22.json`
- `bilibili-stem-secondary-audit-2026-07-22.json`
- `bilibili-humanities-wave3-secondary-audit-2026-07-22.json`
- `bilibili-stem-wave3-secondary-audit-2026-07-22.json`
- `method-family-aliases-2026-07-22.json`：记录跨内容的同族方法变体，避免把近重复标签当成独立方法家族。
