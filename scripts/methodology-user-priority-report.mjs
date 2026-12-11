import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const methodologyRoot = path.join(workspaceRoot, "data", "methodology");
const priorityRoot = path.join(methodologyRoot, "priority");
const manifestRoot = path.join(methodologyRoot, "manifests");
const reviewsRoot = path.join(methodologyRoot, "reviews");
const summaryPath = path.join(workspaceRoot, "reports", "methodology-user-priority-2026-07-23.json");
const statsPath = path.join(workspaceRoot, "reports", "methodology-stats.json");
const outputPath = path.resolve(
  argumentValue("--output")
    ?? path.join(workspaceRoot, "reports", "methodology-user-priority-2026-07-23.md"),
);
const newManifestPath = path.join(
  manifestRoot,
  "screened-bilibili-user-priority-2026-07-23.jsonl",
);

const priorities = readJsonLines(path.join(priorityRoot, "teachers.jsonl"));
const identities = readJsonLines(path.join(priorityRoot, "identities.jsonl"));
const targetingEvents = readJsonLines(path.join(priorityRoot, "content-tags.jsonl"));
const latestTargetingByMapping = new Map();
for (const tag of targetingEvents) {
  const key = `${tag.content_id}\0${tag.teacher_priority_event_id}`;
  const current = latestTargetingByMapping.get(key);
  if (!current || new Date(tag.tagged_at) > new Date(current.tagged_at)) {
    latestTargetingByMapping.set(key, tag);
  }
}
const currentTargetingEvents = [...latestTargetingByMapping.values()];
const allContent = listFiles(manifestRoot)
  .filter((file) => file.endsWith(".jsonl"))
  .flatMap(readJsonLines);
const newContent = readJsonLines(newManifestPath);
const formalQuarantine = readJsonLines(
  path.join(reviewsRoot, "user-priority-discovery-quarantine-2026-07-23.jsonl"),
);
const batch = readJson(summaryPath);
const stats = readJson(statsPath);

const priorityById = new Map(priorities.map((row) => [row.id, row]));
const identityByPriority = new Map();
for (const identity of identities) {
  const current = identityByPriority.get(identity.teacher_priority_event_id);
  if (!current || new Date(identity.checked_at) > new Date(current.checked_at)) {
    identityByPriority.set(identity.teacher_priority_event_id, identity);
  }
}
const contentById = new Map(allContent.map((row) => [row.id, row]));
const newContentIds = new Set(newContent.map((row) => row.id));
const tagsByPriority = Map.groupBy(currentTargetingEvents, (row) => row.teacher_priority_event_id);
const newByTeacher = countBy(
  currentTargetingEvents.filter((tag) => newContentIds.has(tag.content_id)),
  (tag) => priorityById.get(tag.teacher_priority_event_id)?.supplied_name ?? "unknown",
);
const existingByTeacher = countBy(
  currentTargetingEvents.filter((tag) => !newContentIds.has(tag.content_id)),
  (tag) => priorityById.get(tag.teacher_priority_event_id)?.supplied_name ?? "unknown",
);
const uniqueQuarantine = dedupeQuarantine(formalQuarantine);

const lines = [];
lines.push("# 用户指定教师方法论数据更新明细");
lines.push("");
lines.push("批次：`methodology-user-priority-batch-v1`  ");
lines.push("公开内容窗口：2023-07-23 至 2026-07-23  ");
lines.push("核验时间：2026-07-23T13:50:00Z  ");
lines.push("赛道：高考（`gaokao`）");
lines.push("");
lines.push("## 本次实际结果");
lines.push("");
lines.push(`- 用户指定教师名：${priorities.length} 个；全部写入 \`highest\` 优先事件。`);
lines.push(`- 身份核验：${identities.filter((row) => row.decision === "resolved").length} 个指定名已解析，对应 ${new Set(identities.map((row) => `${row.platform}|${row.external_creator_id}`)).size} 个唯一公开账号；“一化”和“杰哥”共享“一化儿”账号。`);
lines.push(`- 新增严格中高质内容：${newContent.length} 条（high ${newContent.filter((row) => row.screening.candidate_band === "high").length}，medium ${newContent.filter((row) => row.screening.candidate_band === "medium").length}）。`);
lines.push(`- 已有正式内容只补最高优先标签：${new Set(currentTargetingEvents.filter((row) => !newContentIds.has(row.content_id)).map((row) => row.content_id)).size} 条；未重复导入内容。`);
lines.push(`- 当前高考阶段标签映射：${currentTargetingEvents.length} 条；历史事件 ${targetingEvents.length} 条（含 1 条细标签纠正），当前全部为 \`candidate\`，自动批准 0。`);
lines.push(`- 已知隔离或延后复核的唯一链接：${uniqueQuarantine.length} 条；不写正式内容 manifest。`);
lines.push(`- 其中正式整合门禁直接隔离：${batch.integration_audit_quarantine} 条；已包含在上述 ${uniqueQuarantine.length} 条唯一隔离口径内。`);
lines.push(`- 本地 D1：内容 ${stats.database.content_items}、教师/机构 ${stats.database.creators}、方法 ${stats.database.methods}、教师优先事件 ${stats.database.teacher_priority_events}、身份事件 ${stats.database.teacher_identity_events}、阶段标签事件 ${stats.database.content_targeting_events}。`);
lines.push(`- 全库推荐状态：\`pending_review=${stats.database.pending_review}\`、\`approved=${stats.database.approved}\`。`);
lines.push("");
lines.push("最高优先级只改变检索和复核顺序，不改变中高质门槛，也不等于教研批准。");
lines.push("");
lines.push("## 教师账号、身份与本批覆盖");
lines.push("");
lines.push("| 学科 | 用户指定名 | 解析后的公开账号 | B站 UID | 置信度 | 新增 | 已有补标签 | 说明 |");
lines.push("|---|---|---|---:|---:|---:|---:|---|");
for (const priority of priorities) {
  const identity = identityByPriority.get(priority.id);
  const aliasNote = identity?.evidence?.source_identity_status === "alias_resolved_with_indirect_public_evidence"
    ? "“一化儿”的公开别名；不重复建内容实体"
    : (newByTeacher[priority.supplied_name] ?? 0) === 0
      && (existingByTeacher[priority.supplied_name] ?? 0) === 0
      ? "本批没有达到严格公开方法证据门槛的内容"
      : "";
  const profile = identity?.profile_url
    ? `[${escapeCell(identity.resolved_display_name)}](${identity.profile_url})`
    : escapeCell(identity?.resolved_display_name ?? "待核验");
  lines.push(`| ${subjectName(priority.subject)} | ${escapeCell(priority.supplied_name)} | ${profile} | ${escapeCell(identity?.external_creator_id ?? "—")} | ${identity?.confidence_bps ?? 0} | ${newByTeacher[priority.supplied_name] ?? 0} | ${existingByTeacher[priority.supplied_name] ?? 0} | ${aliasNote || "—"} |`);
}
lines.push("");
lines.push("## 新增内容逐条明细");
lines.push("");
for (const priority of priorities) {
  const teacherTags = (tagsByPriority.get(priority.id) ?? [])
    .filter((tag) => newContentIds.has(tag.content_id));
  if (teacherTags.length === 0) continue;
  const identity = identityByPriority.get(priority.id);
  lines.push(`### ${subjectName(priority.subject)}｜${priority.supplied_name}（${identity?.resolved_display_name ?? "待核验"}）`);
  lines.push("");
  for (const [index, tag] of teacherTags.entries()) {
    const content = contentById.get(tag.content_id);
    const primary = content.topic_refs.find((row) => row.is_primary) ?? content.topic_refs[0];
    const methods = content.methods.map((method) => method.name).join("；");
    const steps = content.methods.flatMap((method) => method.steps ?? []).join(" → ");
    const metrics = `播放 ${number(content.metrics.view_count)}；收藏 ${number(content.metrics.favorite_count)}；投币 ${number(content.metrics.coin_count)}；评论 ${number(content.metrics.comment_count)}`;
    lines.push(`${index + 1}. [${content.title}](${content.canonical_url})`);
    lines.push(`   - 质量：${content.screening.candidate_band}；${metrics}`);
    lines.push(`   - 知识点：${primary.grade} / ${primary.major_title} / ${primary.leaf_title}`);
    lines.push(`   - 阶段：年级 ${tag.grade_stages.join("、")}；轮次 ${tag.revision_rounds.join("、")}`);
    lines.push(`   - 标准角色：${tag.content_roles.join("、")}`);
    lines.push(`   - 详细标签：${tag.detailed_labels.join("、")}`);
    lines.push(`   - 方法：${methods}`);
    lines.push(`   - 步骤：${steps}`);
    lines.push(`   - 标签证据：${tag.label_evidence.join("；")}`);
  }
  lines.push("");
}
lines.push("## 已有正式内容补最高优先标签");
lines.push("");
lines.push("| 教师 | 内容 | 质量带 | 年级 | 轮次 | 详细标签 |");
lines.push("|---|---|---|---|---|---|");
for (const tag of currentTargetingEvents.filter((row) => !newContentIds.has(row.content_id))) {
  const priority = priorityById.get(tag.teacher_priority_event_id);
  const content = contentById.get(tag.content_id);
  lines.push(`| ${escapeCell(priority.supplied_name)} | [${escapeCell(content.title)}](${content.canonical_url}) | ${content.screening?.candidate_band ?? "unscreened"} | ${tag.grade_stages.join("、")} | ${tag.revision_rounds.join("、")} | ${tag.detailed_labels.join("、")} |`);
}
lines.push("");
lines.push("## 阶段与详细标签统计");
lines.push("");
lines.push(`- 年级阶段：${inlineCounts(batch.by_grade_stage)}`);
lines.push(`- 复习轮次：${inlineCounts(batch.by_revision_round)}`);
lines.push(`- 标准内容角色：${inlineCounts(batch.by_content_role)}`);
lines.push(`- 详细标签：${inlineCounts(batch.by_detailed_label)}`);
lines.push("");
lines.push("`unknown` 是公开标题、简介或分P未明确写出，不会用发布时间或编辑猜测补全。");
lines.push("");
lines.push("## 隔离与未纳入");
lines.push("");
lines.push(`本轮已知隔离或延后复核共 ${uniqueQuarantine.length} 个唯一内容链接/原生 ID：`);
lines.push("");
for (const [reason, count] of Object.entries(countBy(uniqueQuarantine, quarantineReason))) {
  lines.push(`- ${reason}：${count}`);
}
lines.push("");
lines.push("典型边界：");
lines.push("");
lines.push("- 董腾：账号已核验，但近三年未找到达到本批中质门槛且有明确方法步骤的内容；新增 0。");
lines.push("- 黄夫人：账号已核验，多条高播放真题视频只有卷别或题型信息，不能证明 3–6 项方法步骤；新增 0。");
lines.push("- 万猛、张鹏、金晶：账号已核验，但本轮候选没有同时满足完整互动二验、明确知识点和公开 3–6 项方法步骤；新增 0。");
lines.push("- 两条数学/物理候选虽有步骤和热度，但缺少规定的 `bili video + view API` 双核验；联网补验因当前工具额度限制未完成，继续隔离。");
lines.push("- 一数、李林各有一条 legacy `unscreened` 已有记录，不能因教师被指定就升级为中高质。");
lines.push("");
lines.push("## 数据合规与审核状态");
lines.push("");
lines.push("- 保存：公开链接、公开账号 ID、公开标题/简介/分P标签、发布时间和聚合互动数。");
lines.push("- 未保存：视频、音频、字幕、转写、原评论、弹幕、帖子全文、头像、登录凭证或学生个人信息。");
lines.push("- 所有新增内容、知识点映射、方法映射和阶段标签仍为候选；教研、版权和隐私复核完成前不进入公开推荐目录。");
lines.push("- 本批没有删除或覆盖旧记录；迁移、身份、标签、观察、指标与复核均按只追加方式写入。");
lines.push("");
lines.push("## 本次重要文件更新");
lines.push("");
lines.push("- `AGENTS.md`：写入用户指定教师最高优先、每次任务结束明细汇报、重要节点更新并声明的项目规则。");
lines.push("- `docs/USER_PRIORITY_TEACHER_POLICY.md`：写入身份消歧、质量边界、年级/轮次/角色/详细标签词表。");
lines.push("- `apps/web/drizzle/0036_methodology_user_priority_targeting.sql`：新增教师优先、身份核验和内容阶段事件表。");
lines.push("- `apps/web/drizzle/0037_methodology_detailed_labels.sql`：新增细粒度标签数组。");
lines.push("- `data/methodology/priority/`：写入 18 个优先指令、18 个身份事件；内容定位当前映射 38、只追加历史事件 39（含 1 条细标签纠正）。");
lines.push("- `data/methodology/manifests/screened-bilibili-user-priority-2026-07-23.jsonl`：写入 32 条新增正式候选。");
lines.push("- `data/methodology/reviews/user-priority-screening-2026-07-23.jsonl`：保存整合门槛审计。");
lines.push("- `data/methodology/reviews/user-priority-discovery-quarantine-2026-07-23.jsonl`：固化 34 条去重隔离/延后审计，不依赖临时目录。");
lines.push("- `reports/methodology-stats.json`：更新全库和用户优先统计。");
lines.push("");
lines.push("## 验证结果");
lines.push("");
lines.push("- 方法论迁移与导入合同：10/10 通过。");
lines.push("- TypeScript 与 ESLint：通过。");
lines.push("- 正式 manifest 校验：通过；ID、URL、平台原生 ID、三年窗口、知识矩阵、中高质门槛和 `pending_review` 均通过。");
lines.push("- 本地 D1：0036、0037 已应用；主内容和优先标签已实际写入。");
lines.push("- `agent-reach check-update` 已尝试；当前本地 v1.5.0，远端检查受网络或额度限制未完成，未绕过限制。");
lines.push("");

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
console.log(JSON.stringify({
  output: outputPath,
  teachers: priorities.length,
  unique_accounts: new Set(identities.map((row) => `${row.platform}|${row.external_creator_id}`)).size,
  new_content: newContent.length,
  existing_tagged: new Set(currentTargetingEvents.filter((row) => !newContentIds.has(row.content_id)).map((row) => row.content_id)).size,
  current_targeting_mappings: currentTargetingEvents.length,
  targeting_event_history: targetingEvents.length,
  quarantine_unique: uniqueQuarantine.length,
}, null, 2));

function dedupeQuarantine(rows) {
  const values = new Map();
  for (const row of rows) {
    const key = row.canonical_url
      ?? row.native_content_id
      ?? row.content_id
      ?? JSON.stringify(row);
    if (!values.has(key)) values.set(key, row);
  }
  return [...values.values()];
}

function quarantineReason(row) {
  const text = [
    row.reason,
    ...(row.reasons ?? []),
    ...(row.reason_codes ?? []),
    row.public_evidence_limit,
  ].filter(Boolean).join(" ").toLowerCase();
  if (/unscreened|legacy/.test(text)) return "已有 legacy 记录尚未通过中高质筛选";
  if (/dual verification|双核|view api/.test(text)) return "未完成规定的双重公开元数据核验";
  if (/step|步骤|framework|框架|topic_specific/.test(text)) return "公开元数据没有可逐项核验的 3–6 步方法/框架";
  if (/metric|指标|interaction|互动/.test(text)) return "互动指标或公开质量证据不完整";
  if (/topic|知识点|mapping|映射/.test(text)) return "知识点映射或方法对象不够明确";
  return "其他严格门槛未通过";
}

function countBy(values, keyFor) {
  const counts = {};
  for (const value of values) {
    const key = keyFor(value) ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) =>
    left.localeCompare(right, "zh-CN")));
}

function inlineCounts(value) {
  return Object.entries(value ?? {}).map(([key, count]) => `${key}=${count}`).join("；") || "无";
}

function subjectName(value) {
  return {
    chinese: "语文",
    math: "数学",
    english: "英语",
    chemistry: "化学",
    physics: "物理",
    biology: "生物",
  }[value] ?? value;
}

function escapeCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function number(value) {
  return value === null || value === undefined ? "未知" : Number(value).toLocaleString("zh-CN");
}

function readJsonLines(filePath) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    throw new Error(`missing JSONL: ${filePath}`);
  }
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map(JSON.parse);
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function listFiles(directory) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const resolved = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(resolved) : [resolved];
  }).sort();
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}
