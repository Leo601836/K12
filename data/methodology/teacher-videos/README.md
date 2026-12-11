# 用户指定教师视频清单

本目录保存用户主动指定教师的公开高中教学视频清单。它是方法论候选库存，不是已批准推荐目录。

## 当前基线

- 政策：`user-priority-teacher-policy-v3`
- 当前基线窗口：北京时间 `2016-07-24 00:00:00` 至 `2026-07-24 23:59:59.999`；以后按运行日滚动十年
- 用户指定姓名：22
- 学科指令：24（刘勖文老师对应政治、历史、地理三条）
- 已解析 B站公开账号：21（一化与杰哥复用同一账号）
- B站账号范围清单事件：10,961
- 唯一 BV 号：10,942
- 跨账号重复：16 组联合/重复投稿，对应 19 条额外账号关联
- 同知识点当前完整排序快照：6,379；D1 只追加排序历史事件：7,509
- 采集优先级：全部 `highest`
- 质量分级：全部 `none`
- 推荐状态：全部 `pending_review`

当前统计以 [`reports/methodology-teacher-video-inventory-stats.json`](../../../reports/methodology-teacher-video-inventory-stats.json) 和 [`reports/methodology-stats.json`](../../../reports/methodology-stats.json) 为准。

## 文件布局

- `scopes.jsonl`：公开账号、用户原名、学科和优先指令的基线注册表；
- `runs/YYYY-MM-DD/scopes.jsonl`：当天滚动十年窗口的账号范围事件；
- `runs/YYYY-MM-DD/bilibili-observed-*.jsonl/json`：当天匿名公开表面的原始观察、排除和运行摘要；
- `runs/YYYY-MM-DD/bilibili-inventory.jsonl`：与全部既有正式清单去重后的当天只追加增量；
- `runs/YYYY-MM-DD/bilibili-exclusions.jsonl`：当天明确范围外、日期未知或缺稳定内容 ID 的逐条排除台账；
- `runs/YYYY-MM-DD/bilibili-summary.json`：逐账号分页、可见总数和缺口。
- `platform-audits/YYYY-MM-DD/douyin-account-surfaces.jsonl`：抖音作者候选、身份状态、公开证据和可枚举性审计；未取得稳定十年分页时不得写入视频清单。
- `platform-audits/YYYY-MM-DD/bilibili-follower-matches.jsonl`：B站同名候选、公开粉丝快照、观察时间、学科/学段兼容性和选择/排除原因。
- `runs/YYYY-MM-DD-follower-refresh/`：粉丝核验后的账号缺口重试、原始观察页、去重增量和逐条排除台账。
- `runs/2026-07-24-follower-refresh-remaining/`：黄夫人、金晶和安迎老师的后续公开面复核；保留完整观察、零增量运行和 65 条只追加增量。

基线运行位于 `runs/2026-07-24/`。后续运行必须新建日期目录，不能覆盖旧日期。

## 数据边界

清单只保存 BV 号、公开链接、标题、真实发布时间、时长、公开聚合指标、候选学科/知识点/年级/复习轮次和审计字段。不保存视频、音频、字幕、评论正文、弹幕、头像、联系方式、Cookie、登录凭证或学生个人信息。

“全部”只表示本次所用匿名公开账号归档、公开列表或精确作者搜索表面能够枚举的高中教学视频。私密、删除、隐藏、付费、地区限制、去索引、平台风控阻断及其他平台内容不在已获取声明内。账号级差额必须写入 `gap_reason`。

10,961 是“账号范围 × 视频”的清单事件数，不是全局唯一视频数；去重后为 10,942 个唯一 BV 号。当前有 16 组跨账号重复，形成 19 条额外账号关联；新增的 `BV1XbrYY4E35` 同时出现在石油与黄夫人范围。结构化账号投稿计数差额 623 和跨表面差异 222 都是首轮基线审计快照，不能直接当作当前缺失量。两轮重试累计新增 67 条清单事件：一化/杰哥 2 条、黄夫人 65 条；因为上述跨账号重复，分别净增 2 与 64 个唯一 BV，合计净增 66 个唯一 BV。旧统计没有被覆盖。黄夫人本轮已完整分页 14 页、公开观察 670 条，当前完成账号增至 12 个。上述历史差异可能含非高中、已删、隐藏、受限、去索引或平台统计口径差异，不能解释为同数量缺失高中视频。旧基线另有 601 条“已检查但未进入清单”的聚合计数，逐条历史排除台账仍待补建。

2026-07-24 抖音公开面审计覆盖 22 / 22 个用户原名：17 个找到可核验或候选作者表面，4 个只有间接证据，1 个未找到精确作者页；22 个均没有稳定公开游标可证明近十年完整分页，因此抖音逐视频新增为 0。详见 [`platform-audits/2026-07-24/`](platform-audits/2026-07-24/)。

## 只追加与新旧排序

`0038_methodology_teacher_video_inventory.sql` 增加四张只追加表：

1. `methodology_teacher_video_scope_events`
2. `methodology_teacher_video_collection_runs`
3. `methodology_teacher_video_inventory_events`
4. `methodology_topic_recency_priority_events`

所有表都由触发器拒绝 `UPDATE` 和 `DELETE`。每天可追加新的范围、运行、观察和排序事件；旧事件不删除。同一 `topic_key` 内使用真实 `published_at` 倒序，最新为 `recency_rank=1`。新旧排序不是质量评分，也不自动批准推荐。

## 运行入口

在 `apps/web`：

```powershell
npm.cmd run methodology:teacher-videos:daily:prepare
npm.cmd run methodology:teacher-videos:import
npm.cmd run methodology:teacher-videos:import:local
npm.cmd run methodology:stats
```

公开采集命令和失败恢复见 [`docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md`](../../../docs/METHODOLOGY_TEACHER_VIDEO_DAILY.md)。导入器拒绝替换、删除、非十年滚动窗口、质量分级、非最高采集优先级、自动批准及错误的新旧排序。
