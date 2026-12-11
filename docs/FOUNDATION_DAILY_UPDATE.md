# 基础资料库每日增量更新

本文定义高考、强基计划和五大学科竞赛基础资料库的每日增量入口。它只负责资料库；Worker 中匿名会话、限流桶和短期审计日志的合规清理不属于本流程。

## 不可破坏的边界

- 资料年份从 **2012 年固定起步**，上界取中国标准时间的当前年份。2012—2026 是首个十五年基线；进入新年份时只向未来增加，不滑动删除 2012 年及以后任何旧资料。
- 强基计划始于 2020 年。2012—2019 年的强基槽只能写成 `not_applicable`，不能伪造简章、试卷、答案或分数。
- 已有清单记录不得删除，`collection_status`、来源级别和完整度不得降级。
- 同一官方 URL 出现新内容时，必须把新文件保存到不同的内容版本路径并提供新 SHA-256。合并器会增加版本记录并保留原记录、原路径和原 SHA。
- 每日导入只允许 `--append-only`。完成器会先生成 SQL 并拒绝 `DELETE`、`DROP`、`TRUNCATE`、`REPLACE INTO` 以及把采集状态重置为 `expected` 的语句。
- 任何提取、审计或导入步骤失败时，四个 manifest 都从运行前的逐字节备份恢复；已下载的新实体和失败报告保留，供下次重试和追溯。

## 三段式入口

命令都在 `D:\PhD\AI教育\apps\web` 下执行：

```powershell
npm.cmd run foundation:daily:begin
# 检查官方目录并把候选 JSONL 写入 data/foundation/inbox/
npm.cmd run foundation:merge
npm.cmd run foundation:daily:finish
```

`foundation:daily:begin` 原子取得锁，备份所有 manifest，并记录基线数量和 SHA-256。锁默认六小时，长步骤每五分钟续租；未过期锁会阻止重入。发现过期或遗留运行时，脚本先恢复该运行的基线、写失败报告，再开始新运行。

中间的来源发现必须检查教育部、教育部教育考试院、各省教育考试院、阳光高考、强基高校招生官网和五项竞赛主办方官网。自动化可以使用联网调研能力，但只能把可追溯的候选写入 inbox；搜索摘要本身不是来源证据。

`foundation:merge` 会一次性读取 inbox 根目录的 `*.jsonl`。它会在内存中验证全部候选，只有全部合法才写 manifest，因此单条错误不会留下半次合并。合并成功后，状态文件记录每个候选文件的 SHA、字节数和行数。

`foundation:daily:finish` 依次执行：

1. 再次检查无删除、无降级和旧下载实体未被覆盖；
2. `foundation-extract.mjs`；
3. `foundation-audit.mjs`，必须零错误；
4. `foundation-import.mjs --append-only` 生成计划并做破坏性 SQL 预检；
5. `foundation-import.mjs --append-only --apply`；
6. `foundation-stats.mjs`；
7. 写不可变运行报告并把已处理候选移动到 `inbox/processed/<run-id>/`，不删除候选。

## 候选 JSONL

每行是一个完整 manifest 记录。可以附加 `manifest_name` 指定目标；省略时根据 `track` 和 `provenance_level` 推断。只允许以下四个目标：

- `gaokao.official.jsonl`
- `gaokao.secondary-verified.jsonl`
- `qiangji.official.jsonl`
- `competition.official.jsonl`

最小示例：

```json
{"manifest_name":"gaokao.official.jsonl","id":"gaokao-cn-2026-example","track":"gaokao","program":"普通高等学校招生全国统一考试","year":2026,"region_code":"CN","institution_code":null,"subject":"mathematics","stage":"main","artifact_type":"official_analysis","title":"2026年全国高考数学试题评析","publisher":"教育部教育考试院","official_url":"https://example.edu.cn/official-page","download_url":null,"published_at":"2026-06-08","access_status":"public_page_only","rights_status":"link_only","provenance_level":"official_primary","collection_status":"verified_link","retrieved_at":"2026-07-22T20:00:00+08:00"}
```

若候选声明 `collection_status: "downloaded"`，还必须同时提供：

- `local_path`：必须位于 `data/foundation/raw/` 内；
- `mime_type`；
- 正确的正整数字节数 `byte_size`；
- 与本地文件实际内容完全一致的小写 `sha256`。

同 URL 新版本建议保存为：

```text
data/foundation/raw/<track>/<year>/versions/<sha256>.<ext>
```

不得先覆盖旧记录的 `local_path`。如果候选路径已被另一 SHA 使用，合并器会拒绝整个批次。

## 状态、日志和恢复

运行时文件位于被忽略的 `apps/web/work/foundation-daily/`：

- `lock/owner.json`：运行 ID、进程、主机、开始时间和租约时间；
- `active-run.json`：当前阶段、基线、合并汇总和步骤结果；
- `runs/<run-id>/baseline-manifests/`：失败恢复使用的逐字节清单备份；
- `runs/<run-id>/logs/`：每个子进程的完整标准输出和错误输出。

最终报告写入：

```text
reports/foundation/daily-runs/YYYY/MM/DD/<run-id>.json
```

报告使用独占创建，绝不覆盖，包含基线、最终统计、候选哈希、合并增量、每步退出码与日志尾部、追加 SQL 哈希、恢复结果和错误栈。

网络层的暂时失败应在候选发现阶段遵循 `Retry-After`，对 408、429 和 5xx 做有限指数退避；404 或官网撤下只增加新的可用性观察，不得删除旧实体。失败候选留在 inbox，下次运行可幂等重试。

## 自动化建议

当前采集链依赖 Node、Python、本地文件系统和本地 D1，所以应由绑定本项目的本地自动化运行，而不是塞入现有 Worker Cron。建议每天中国标准时间 03:30 执行以上三段流程，并在每次运行中追查自上次成功时间以后出现的新官方内容。

本仓库只提供可执行入口，**不会自行创建或修改任何系统定时任务**。生产环境迁移到远端 D1/R2 后，可再把调度改造为 Cloudflare Cron 加 Queue/Workflow；在此之前，现有 Worker Cron 仍只承担隐私数据清理。
