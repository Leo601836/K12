# 用户指定教师视频每日增量

本流程每天检查用户指定教师在已解析公开账号表面可枚举的高中教学视频。规范来源见 [`USER_PRIORITY_TEACHER_POLICY.md`](USER_PRIORITY_TEACHER_POLICY.md)。当前自动采集实现覆盖 B站；抖音和其他平台必须在完成账号消歧、公开列表能力与来源许可复核后单独接入，不能把 B站清单写成跨平台全集。它与考试资料基础库每日任务分开运行。

## 不变量

1. 每个用户指定姓名和范围内清单事件均为 `highest`；
2. `grading_mode=none`，不得按高/中/低质量筛掉高中教学视频；
3. 时间窗口为运行日北京时间向前滚动 10 年；
4. 同一知识点按真实发布日期和时间倒序，不能用播放量代替新旧排序；
5. 所有新内容为 `pending_review`，不得自动推荐；
6. 只追加新范围、新运行、新观察和新排序事件，旧文件和旧数据库事件不删除；
7. 不下载视频、音频或字幕，不保存原评论、弹幕、头像、联系方式、Cookie 或学生个人信息；
8. 平台风控、分页上限和不可见内容必须形成缺口，不能写成“已全部拿全”。
9. 同名候选先验证教师主体、学科、高中学段和原创/授权关系，再选择公开粉丝数最多的相容账号；每次保存候选、粉丝快照、观察时间与排除理由。粉丝数只用于身份消歧，不参与质量筛选或推荐批准。

## 每日步骤

以下命令从 `apps/web` 执行。先准备当天目录和滚动窗口：

```powershell
npm.cmd run methodology:teacher-videos:daily:prepare
```

命令生成：

```text
data/methodology/teacher-videos/runs/YYYY-MM-DD/scopes.jsonl
```

使用 Agent Reach 的 Bilibili 匿名公开后端执行采集。当前机器的可复现命令如下；其他机器通过 `METHODOLOGY_BILIBILI_PYTHON` 指向装有 `bilibili_api` 的 Python：

```powershell
$env:METHODOLOGY_BILIBILI_PYTHON = "C:\Users\liyang2\pipx\venvs\bilibili-cli\Scripts\python.exe"

& $env:METHODOLOGY_BILIBILI_PYTHON `
  ..\..\scripts\methodology-collect-bilibili-teacher-videos.py `
  --teachers ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\scopes.jsonl `
  --output ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-inventory.jsonl `
  --exclusions ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-exclusions.jsonl `
  --summary ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-summary.json `
  --window-start YYYY-MM-DDT00:00:00+08:00 `
  --window-end YYYY-MM-DDT23:59:59.999+08:00
```

采集器逐账号、逐页重试，并保存公开 BV 号、链接、标题、真实发布时间和必要聚合指标。明确非教学或范围外项目写入独立 `bilibili-exclusions.jsonl`，不得混入高中教学清单；标题不足但可能属于高中教学的项目保留为 `pending_classification`，避免以质量判断漏采。排除台账逐条记录原因，但不做质量分级。

匿名表面每天会重复返回旧视频，不能把原始观察文件直接导入，否则会把同一“账号 × BV 号”建立成新的重复清单事件。先对 `runs/` 下全部既有正式 `bilibili-inventory.jsonl` 去重，并保留零增量或失败账号的运行审计：

```powershell
npm.cmd run methodology:teacher-videos:delta -- `
  --observed ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-inventory.jsonl `
  --observed-summary ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-summary.json `
  --observed-exclusions ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-observed-exclusions.jsonl `
  --scopes ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\scopes.jsonl `
  --output-dir ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD
```

增量准备器默认递归发现 `data/methodology/teacher-videos/runs/` 下的既有正式清单，并排除当前输出文件。需要冻结特殊回放范围时，可重复传入 `--baseline <file>`；多账号运行、零新增账号和 HTTP 失败账号都会保留，只有此前不存在的“平台 × 账号 × 内容 ID”进入正式增量。

然后先生成并验证只追加 SQL：

```powershell
node ..\..\scripts\methodology-teacher-video-inventory-import.mjs `
  --scopes ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\scopes.jsonl `
  --run-dir ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD
```

验证通过后才应用本地 D1：

```powershell
node ..\..\scripts\methodology-teacher-video-inventory-import.mjs `
  --scopes ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\scopes.jsonl `
  --run-dir ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD `
  --apply
npm.cmd run methodology:teacher-videos:recency -- `
  --delta ..\..\data\methodology\teacher-videos\runs\YYYY-MM-DD\bilibili-inventory.jsonl `
  --apply
npm.cmd run methodology:stats
npm.cmd run test:methodology
npm.cmd run lint
```

`methodology:teacher-videos:recency` 只对当天新增内容触及的知识点追加一份完整全局排序快照；旧排序事件不改不删。当前状态必须按每个 `topic_key` 的最大 `computed_at` 读取，且该快照覆盖该知识点的全部已映射清单事件，不能只看当天新增行。

## 缺口和失败恢复

- 任何账号页失败、`-352`、`-799`、HTTP `412`、搜索 20 页上限、平台计数差额或日期缺失都必须使该账号为 `public_window_incomplete`；
- 已成功账号可以先写入，失败账号保留 `gap_reason`，下次运行从公开表面重新核验；
- 不得用插值、BV 号猜测或邻近视频日期补发布时间；
- 每次运行必须生成逐条排除台账；只有聚合排除数、没有项目与原因时，运行状态不得标为完整审计；
- 重跑同一个生成清单通过稳定事件 ID 幂等；新的每日观察使用新的运行 ID，只追加历史；
- 账号公开计数差额可能含非高中、删除、受限或平台统计口径，不能直接解释为同数量的“缺失高中视频”。

## 自动任务

Codex 本地自动任务“AI教育教师视频每日增量”已启用，每天北京时间 03:00 在本项目执行本协议。以后用户新增教师时，必须先追加教师优先级和身份事件，再把已解析账号加入 `scopes.jsonl`；下一次每日运行会自动纳入。

每次运行报告至少列出：账号数、观察数、新增/重复数、逐教师与逐学科分布、年份、年级、轮次、知识点映射、排序事件、数据库写入、验证结果、缺页和修改文件。
