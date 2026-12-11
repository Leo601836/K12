# 用户指定教师与高考方法论标签规范

版本：`user-priority-teacher-policy-v3`  
生效日期：2026-07-24

## 1. 优先级语义

用户主动给出的教师姓名或账号名一律登记为 `highest`，并优先执行账号消歧、完整翻页、内容归类和教研复核。对已指定和以后新增的教师统一采用以下采集口径：

- 不凭相同昵称直接合并账号；
- 从每个已确认公开账号枚举近 10 年公开投稿；窗口随任务执行日滚动，本次固定为 `2016-07-24T00:00:00+08:00` 至 `2026-07-24T23:59:59.999+08:00`；
- 采集清单不设置高质/中质/低质分级，也不以播放量、评论量或任何质量分数过滤；
- 每个窗口内 `high_school_teaching` 和证据不足的 `pending_classification` 投稿都保留在采集清单；明确 `non_teaching_or_out_of_scope` 的项目写入逐条排除台账，不得混作高中教学视频。范围归类不是质量等级，不能用播放量或质量分数代替；
- “全部”严格指已确认账号中平台公开接口能够逐页枚举的投稿。私密、删除、隐藏、地区限制、未索引及其他平台内容不能声称已经获取；
- 不保存视频、音频、字幕、帖子全文、原评论、弹幕、头像、登录凭证或学生个人信息；
- 未完成教研、版权和隐私复核的记录继续保持 `pending_review`；
- 播放量和互动量只保存公开汇总值，不等于教学正确性或学习效果证明。

`highest` 是采集队列优先级，不是质量结论，也不自动改变推荐状态。

## 2. 七类追加事件

数据库用七类只追加事件保留历史：

1. `methodology_teacher_priority_events`：保存用户原始指定姓名、学科、赛道、优先级和指令时间；
2. `methodology_teacher_identity_events`：保存每次公开账号核验结果，可为 `pending`、`resolved`、`ambiguous`、`no_match` 或 `rejected`；
3. `methodology_content_targeting_events`：保存内容的高考阶段标签。标签更正必须追加新事件，不覆盖或删除旧事件。
4. `methodology_teacher_video_scope_events`：保存账号、近 10 年窗口、全部公开可枚举范围、无质量分级和最新优先规则；
5. `methodology_teacher_video_collection_runs`：保存每次逐页采集的页数、观察投稿数、边界和未完成原因；
6. `methodology_teacher_video_inventory_events`：保存每条公开视频的最小公开元数据、候选知识点、阶段标签和待审状态；
7. `methodology_topic_recency_priority_events`：保存同一知识点内部按发布日期倒序计算的排名。

当前状态由同一对象时间最新的事件推导。重放同一批数据必须幂等。明确范围外、日期未知或缺稳定内容 ID 的观察保存在运行目录的逐条 exclusion ledger，不计作第八张数据库事件表；只有聚合排除数、没有项目与原因的运行不得标为完整审计。

## 3. 高考赛道标签

本批及未来指定教师的内容固定使用：

- `track`: `gaokao`
- `priority_level`: `highest`
- `priority_source`: 保留每次用户指令日期；本批新口径为 `user_direct_2026-07-24`，旧的 `user_direct_2026-07-23` 事件不覆盖或删除
- `acquisition_priority`: `highest`
- `grading_mode`: `none`
- `collection_scope`: `all_publicly_enumerable_high_school_teaching_videos`
- `freshness_policy`: `newer_publication_year_and_date_higher_within_same_topic`

年级阶段 `grade_stages` 是数组，允许：

- `g1`：高一；
- `g2`：高二；
- `g3`：高三；
- `all`：跨高中全阶段或未限定单一年级；
- `unknown`：公开标题、简介或主页不能可靠判断。

复习轮次 `revision_rounds` 是数组，允许：

- `daily`：同步学习、日常课、章节新授或常规专题；
- `first_round`：一轮复习；
- `second_round`：二轮复习；
- `third_round`：三轮复习；
- `sprint`：冲刺、押题、考前抢分、临门一脚；
- `unknown`：公开证据不足。

不得根据发布时间或主观猜测补全年级和轮次。若同时明确覆盖多个阶段，可保存多个值。

## 4. 同知识点新旧排序

采集优先级、时间新旧排序和推荐状态是三个独立字段：

- 指定教师及其窗口内清单事件的 `acquisition_priority` 均为 `highest`；
- 同一 `topic_key` 内先按 `published_at` 倒序，再用稳定内容 ID 和账号范围事件 ID 打破同一秒并列；最新内容的 `recency_rank=1`；
- `recency_score_bps` 只表达年份新旧，每落后最新年份一年减 1000，最低 1000；精确顺序以 `recency_rank` 为准；
- 没有足够公开信息映射知识点的记录保留空映射，不能为了排序虚构知识点；
- 时间更新不等于内容更正确，所有新清单仍为 `pending_review`。
- 每次增量触及某个 `topic_key` 时，必须为该知识点的全部现有映射追加一份完整全局排序快照，不能只给新增行局部排名；当前排序按该 `topic_key` 最大 `computed_at` 的完整快照读取。旧快照继续保留，不更新或删除。

每天增量检查要追加新运行、新清单观察和新排序事件，旧事件不得删除。新增内容进入清单；平台删除或隐藏只通过后续检查事件表达。

## 5. 详细内容角色

`content_roles` 至少包含一个值，允许：

- `concept_explanation`
- `method_strategy`
- `problem_solving`
- `mistake_prevention`
- `exam_strategy`
- `study_planning`
- `review_system`
- `writing_framework`
- `memorization`
- `experiment`
- `unknown`

`detailed_labels` 是第二层细标签，保存公开元数据直接支持的稳定 `snake_case` 标签，例如 `writing_structure`、`full_paper_review`、`time_management`、`past_paper_drill` 和 `tiered_practice`。标准内容角色用于跨教师聚合，详细标签用于保留讲师系列、题型、训练方式和课程形态差异。导入状态、去重结果和溯源标记（例如 `existing_manifest_match`）只能进入 `label_evidence` 或审计字段，不能冒充教学细标签。每条细标签都必须能在 `label_evidence` 中找到公开标题、简介、分P或主页证据；不能凭编辑推测补写。

知识点继续通过 `methodology_content_topic_links` 记录；讲师通过教师优先事件和账号核验事件记录；具体方法步骤继续通过 `methodology_content_method_links` 记录。阶段标签不能替代知识点或方法标签。

## 6. 身份消歧

每个指定姓名都必须保留 `supplied_name`。账号核验优先使用公开主页 UID、展示名、学科描述、公开视频主题和主页链接交叉证明：

- 同一平台存在多个同名或近似候选时，先排除公开证据明确表明为不同人物、错误学科/学段、无关内容、纯转载或资料搬运的账号，再在剩余“姓名/别名 + 学科 + 高中教学”相容候选中选择公开可观察粉丝数最多者作为主账号；
- 每次比较必须保存所有候选的稳定公开 ID、展示名、主页链接、公开粉丝数或 `unavailable`、观察时间、证据来源，以及入选/排除原因。不得只保存赢家而丢失候选比较过程；
- 粉丝数是可变的身份消歧快照，只在同一轮相容候选间比较，不能跨观察时间直接比较，也不能替代 UID、学科内容和主体一致性证据；
- 若粉丝数不可取得、候选证据冲突，或最高粉丝账号的教师主体/授权关系不明确，则保持 `ambiguous` 或沿用先前已验证账号并记录缺口，不得虚构数值；
- 粉丝数优先只决定本轮主账号采集顺序，不是视频质量分、教学效果证据或推荐批准；所有清单仍执行 `grading_mode=none` 与 `pending_review`。

- `resolved`：有稳定公开 ID 和足够一致的学科证据；
- `ambiguous`：存在多个合理候选，或昵称过于通用；
- `no_match`：本轮公开检索没有找到可可靠绑定的账号；
- `pending`：尚未完成核验；
- `rejected`：候选账号经复核确定不是指定教师。

`ambiguous`、`no_match` 和 `pending` 仍保留最高采集优先级，但不能把候选内容绑定到未确认教师。

`creator_id` 是可选的规范外键：只有对应 `methodology_creators` 实体已经存在时才填写；否则先用 `source_registry_id + platform + external_creator_id` 保持稳定身份，待创作者实体落库后通过更晚的身份事件补充，禁止回写旧事件。身份证据遵循最小化原则；主页公开联系方式不是账号消歧所必需的字段，不进入产品投影。

## 7. 每次任务结束的必报明细

每次任务结束至少报告：

- 指定教师总数、已解析/歧义/未找到数量；
- 本轮检索和核验范围；
- 新增内容、命中已有内容、账号范围清单事件数、全局唯一平台内容 ID、跨账号重复组、去重和隔离数量；
- 按学科、教师、公开元数据归类、年级阶段、复习轮次、知识点映射和发布日期的分布；
- 每个账号公开投稿总数、翻页数、窗口内记录数、是否到达 10 年边界、是否完整翻页及缺口原因；
- 同知识点新旧排序事件数、最新年份和无知识点映射记录数；
- 数据库实际写入数量与待审数量；
- 测试、迁移、导入和统计结果；
- 未解决问题、受限来源和下一步；
- 逐条排除台账及其原因分布；缺失该台账时必须显式报告审计缺口；
- 本次修改的必要文件，以及每个重要文件更新了什么。

## 8. 重要更新节点

以下节点需要同步更新必要文件并向用户声明：

- 新增或调整用户指定教师；
- 新增数据库表、标签词表、时间窗口或采集口径；
- 一批内容正式进入 manifest 或 D1；
- 统计口径、时间窗口、采集授权或审核状态发生变化；
- 重大消歧结论、更正、下架或合规处理。

至少检查并按需更新：`data/methodology/priority/`、批次报告、`reports/methodology-stats.json`、`data/methodology/README.md`、根 `README.md` 和 `HANDOFF.md`。
