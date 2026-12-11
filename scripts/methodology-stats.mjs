import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const methodologyRoot = path.join(workspaceRoot, "data", "methodology");
const matrixDirectory = path.resolve(
  argumentValue("--matrix-dir") ?? path.join(methodologyRoot, "matrix"),
);
const manifestDirectory = path.resolve(
  argumentValue("--manifest-dir") ?? path.join(methodologyRoot, "manifests"),
);
const priorityDirectory = path.resolve(
  argumentValue("--priority-dir") ?? path.join(methodologyRoot, "priority"),
);
const reviewsDirectory = path.resolve(
  argumentValue("--reviews-dir") ?? path.join(methodologyRoot, "reviews"),
);
const outputPath = path.resolve(
  argumentValue("--output")
    ?? path.join(workspaceRoot, "reports", "methodology-stats.json"),
);
const teacherVideoStatsPath = path.join(
  workspaceRoot,
  "reports",
  "methodology-teacher-video-inventory-stats.json",
);
const douyinTeacherSurfaceAuditPath = path.join(
  methodologyRoot,
  "teacher-videos",
  "platform-audits",
  "2026-07-24",
  "douyin-account-surfaces-summary.json",
);
const bilibiliFollowerMatchAuditPath = path.join(
  methodologyRoot,
  "teacher-videos",
  "platform-audits",
  "2026-07-24",
  "bilibili-follower-matches-summary.json",
);

const points = readJsonLines(path.join(matrixDirectory, "knowledge-points.jsonl"));
const queryCells = readJsonLines(path.join(matrixDirectory, "query-cells.jsonl"));
const records = listFiles(manifestDirectory)
  .filter((name) => name.endsWith(".jsonl"))
  .flatMap(readJsonLines);
const priorityTeachers = readJsonLines(path.join(priorityDirectory, "teachers.jsonl"));
const priorityIdentities = readJsonLines(path.join(priorityDirectory, "identities.jsonl"));
const priorityContentTags = readJsonLines(path.join(priorityDirectory, "content-tags.jsonl"));
const priorityIntegrationAudit = readJsonLines(
  path.join(reviewsDirectory, "user-priority-screening-2026-07-23.jsonl"),
);
const priorityQuarantineAudit = readJsonLines(
  path.join(reviewsDirectory, "user-priority-discovery-quarantine-2026-07-23.jsonl"),
);
const majors = points.filter((point) => point.topic_level === "major");
const leaves = points.filter((point) => point.topic_level === "leaf");
const matrixSummary = JSON.parse(readFileSync(path.join(matrixDirectory, "summary.json"), "utf8"));
const teacherVideoStats = existsSync(teacherVideoStatsPath)
  ? JSON.parse(readFileSync(teacherVideoStatsPath, "utf8"))
  : null;
const douyinTeacherSurfaceAudit = existsSync(douyinTeacherSurfaceAuditPath)
  ? JSON.parse(readFileSync(douyinTeacherSurfaceAuditPath, "utf8"))
  : null;
const normalizedDouyinSurfaceAudit = douyinTeacherSurfaceAudit
  ? {
    user_supplied_names:
      douyinTeacherSurfaceAudit.scope?.user_supplied_names
      ?? douyinTeacherSurfaceAudit.user_supplied_names,
    subject_directives:
      douyinTeacherSurfaceAudit.scope?.subject_directives
      ?? douyinTeacherSurfaceAudit.subject_directives,
    candidate_or_identity_evidence_records:
      douyinTeacherSurfaceAudit.results?.candidate_or_identity_evidence_records
      ?? null,
    verified_or_candidate_public_surfaces:
      douyinTeacherSurfaceAudit.results?.verified_or_verified_alias_names
      ?? douyinTeacherSurfaceAudit.verified_or_candidate_public_surfaces,
    indirect_evidence_without_verified_author_page:
      douyinTeacherSurfaceAudit.results?.indirect_or_external_candidate_only_names
      ?? douyinTeacherSurfaceAudit.indirect_evidence_without_verified_author_page,
    no_exact_public_author_found:
      douyinTeacherSurfaceAudit.results?.no_exact_public_douyin_author_found_names
      ?? douyinTeacherSurfaceAudit.no_exact_public_author_found,
    exact_public_follower_snapshots:
      douyinTeacherSurfaceAudit.results?.exact_public_follower_snapshots
      ?? 0,
    primary_accounts_selected_by_follower_count:
      douyinTeacherSurfaceAudit.results?.primary_accounts_selected_by_follower_count
      ?? 0,
    ten_year_pagination_enumerable:
      douyinTeacherSurfaceAudit.results?.ten_year_fully_pageable_names
      ?? douyinTeacherSurfaceAudit.ten_year_pagination_enumerable,
    videos_added_to_ten_year_inventory:
      douyinTeacherSurfaceAudit.results?.full_video_inventory_rows
      ?? douyinTeacherSurfaceAudit.videos_added_to_ten_year_inventory,
    exhaustive_claim: douyinTeacherSurfaceAudit.exhaustive_claim,
  }
  : null;
const bilibiliFollowerMatchAudit = existsSync(bilibiliFollowerMatchAuditPath)
  ? JSON.parse(readFileSync(bilibiliFollowerMatchAuditPath, "utf8"))
  : null;

const byPlatform = groupedCount(records, (record) => record.platform);
const bySubject = groupedCount(
  records.flatMap((record) => [...new Set(record.topic_refs.map((reference) => reference.subject))]),
  (subject) => subject,
);
const byYear = groupedCount(records, (record) => String(new Date(record.published_at).getUTCFullYear()));
const metricCompleteness = Object.fromEntries(
  Object.keys(byPlatform).map((platform) => {
    const platformRecords = records.filter((record) => record.platform === platform);
    const metricValues = platformRecords.flatMap((record) => Object.values(record.metrics));
    return [platform, {
      records: platformRecords.length,
      known_metric_values: metricValues.filter((value) => value !== null).length,
      null_metric_values: metricValues.filter((value) => value === null).length,
    }];
  }),
);
const primaryTopicKeys = new Set(records.map((record) => {
  const primary = record.topic_refs.find((reference) => reference.is_primary) ?? record.topic_refs[0];
  return `${primary.subject}|${primary.grade}|${primary.major_title}|${primary.leaf_title}`;
}));
const executedCellKeys = new Set(records.map((record) => {
  const primary = record.topic_refs.find((reference) => reference.is_primary) ?? record.topic_refs[0];
  return `${primary.subject}|${primary.grade}|${primary.major_title}|${primary.leaf_title}|${record.source_registry_id}|method_strategy`;
}));
const executedCells = executedCellKeys.size;
const totalViews = records.reduce((total, record) => total + (record.metrics.view_count ?? 0), 0);
const totalLikes = records.reduce((total, record) => total + (record.metrics.like_count ?? 0), 0);
const totalFavorites = records.reduce((total, record) => total + (record.metrics.favorite_count ?? 0), 0);
const totalComments = records.reduce((total, record) => total + (record.metrics.comment_count ?? 0), 0);
const totalShares = records.reduce((total, record) => total + (record.metrics.share_count ?? 0), 0);
const totalCoins = records.reduce((total, record) => total + (record.metrics.coin_count ?? 0), 0);
const totalDanmaku = records.reduce((total, record) => total + (record.metrics.danmaku_count ?? 0), 0);
const screenedRecords = records.filter((record) => record.screening !== undefined);
const screenedSubjects = screenedRecords.flatMap((record) => [
  ...new Set(record.topic_refs.map((reference) => reference.subject)),
]);
const latestIdentityByTeacher = new Map();
for (const identity of priorityIdentities) {
  const current = latestIdentityByTeacher.get(identity.teacher_priority_event_id);
  if (!current || new Date(identity.checked_at) > new Date(current.checked_at)) {
    latestIdentityByTeacher.set(identity.teacher_priority_event_id, identity);
  }
}
const latestContentTagByMapping = new Map();
for (const tag of priorityContentTags) {
  const key = `${tag.content_id}\0${tag.teacher_priority_event_id}`;
  const current = latestContentTagByMapping.get(key);
  if (!current || new Date(tag.tagged_at) > new Date(current.tagged_at)) {
    latestContentTagByMapping.set(key, tag);
  }
}
const currentPriorityContentTags = [...latestContentTagByMapping.values()];
const appendWindowTo = [
  matrixSummary.window_to,
  ...records.map((record) => record.observed_at?.slice(0, 10)),
  ...priorityTeachers.map((teacher) => teacher.instructed_at?.slice(0, 10)),
  ...priorityIdentities.map((identity) => identity.checked_at?.slice(0, 10)),
  ...priorityContentTags.map((tag) => tag.tagged_at?.slice(0, 10)),
  teacherVideoStats?.source_generated_at?.slice(0, 10),
].filter(Boolean).sort().at(-1);
const localDatabase = readLocalDatabaseStats();
const report = {
  generated_at: new Date().toISOString(),
  scope: {
    matrix_version: "methodology-matrix-v1",
    window_from: "2023-07-22",
    window_to: appendWindowTo,
    initial_matrix_window_to: matrixSummary.window_to,
    retention: "fixed_start_append_only",
    exhaustive_claim: false,
  },
  matrix: {
    subjects: new Set(majors.map((point) => point.subject)).size,
    major_topics: majors.length,
    leaf_topics: leaves.length,
    curated_major_topics: majors.filter((point) => point.curation_status === "curated").length,
    curated_leaf_topics: leaves.filter((point) => point.curation_status === "curated").length,
    fallback_leaf_topics: leaves.filter((point) => point.curation_status === "fallback_generated").length,
    source_lanes: new Set(queryCells.map((cell) => cell.source_type)).size,
    intents: new Set(queryCells.map((cell) => cell.intent)).size,
    applicable_query_cells: queryCells.length,
  },
  pilot: {
    unique_public_links: records.length,
    creators_with_public_names: new Set(records
      .filter((record) => record.creator?.display_name)
      .map((record) => `${record.platform}|${record.creator.external_id ?? record.id}`)).size,
    methods_extracted_as_candidates: new Set(records
      .flatMap((record) => record.methods.map((method) => method.method_key))).size,
    unique_primary_topic_leaves: primaryTopicKeys.size,
    by_platform: byPlatform,
    by_subject: bySubject,
    by_publication_year: byYear,
    metrics: {
      known_value_view_total: totalViews,
      known_value_like_total: totalLikes,
      known_value_favorite_total: totalFavorites,
      known_value_comment_total: totalComments,
      known_value_share_total: totalShares,
      known_value_coin_total: totalCoins,
      known_value_danmaku_total: totalDanmaku,
      completeness_by_platform: metricCompleteness,
      note: "汇总只加总已知值；NULL 表示平台匿名页面未稳定提供，不能解释为 0。",
    },
    raw_comments_stored: 0,
    transcripts_or_subtitles_stored: 0,
    copied_full_posts_stored: 0,
    downloaded_video_assets: 0,
  },
  screening: {
    version: "methodology-screening-v1",
    screened_total: screenedRecords.length,
    unscreened_total: records.length - screenedRecords.length,
    by_candidate_band: countVocabulary(
      screenedRecords,
      (record) => record.screening.candidate_band,
      ["medium", "high"],
    ),
    by_source_authority: countVocabulary(
      screenedRecords,
      (record) => record.screening.source_authority,
      [
        "platform_creator",
        "official_institution",
        "peer_reviewed_journal",
        "education_research_site",
      ],
    ),
    by_subject: groupedCount(screenedSubjects, (subject) => subject),
    by_platform: countVocabulary(
      screenedRecords,
      (record) => record.platform,
      ["bilibili", "douyin", "web"],
    ),
    changes_review_status: false,
  },
  review: {
    metadata_verified: records.filter((record) => record.metadata_review_status === "metadata_verified").length,
    teaching_content_reviewed: records.filter((record) => record.content_review_status === "reviewed").length,
    publishable_recommendations: records.filter((record) => record.recommendation_status === "approved").length,
    pending_review: records.filter((record) => record.recommendation_status === "pending_review").length,
    student_feedback_samples: 0,
  },
  user_priority: {
    policy_version: "user-priority-teacher-policy-v3",
    teacher_directives: priorityTeachers.length,
    current_v2_subject_directives: priorityTeachers.filter(
      (teacher) => teacher.instruction_scope?.policy_version === "user-priority-teacher-policy-v2",
    ).length,
    current_ten_year_subject_directives: priorityTeachers.filter(
      (teacher) => teacher.instruction_scope?.policy_version === "user-priority-teacher-policy-v2",
    ).length,
    unique_supplied_names: new Set(priorityTeachers.map((teacher) => teacher.supplied_name)).size,
    highest_priority: priorityTeachers.filter((teacher) => teacher.priority_level === "highest").length,
    by_subject: groupedCount(priorityTeachers, (teacher) => teacher.subject),
    latest_identity_status: groupedCount(
      priorityTeachers,
      (teacher) => latestIdentityByTeacher.get(teacher.id)?.decision ?? "pending",
    ),
    identity_events: priorityIdentities.length,
    content_targeting_events: priorityContentTags.length,
    current_content_targeting_mappings: currentPriorityContentTags.length,
    integration_audit_quarantine: priorityIntegrationAudit
      .filter((row) => row.decision === "quarantine").length,
    known_quarantine_unique: new Set(priorityQuarantineAudit.map((row) =>
      row.canonical_url ?? row.native_content_id ?? row.content_id ?? JSON.stringify(row))).size,
    by_grade_stage: groupedCount(
      currentPriorityContentTags.flatMap((tag) => tag.grade_stages ?? []),
      (stage) => stage,
    ),
    by_revision_round: groupedCount(
      currentPriorityContentTags.flatMap((tag) => tag.revision_rounds ?? []),
      (round) => round,
    ),
    by_content_role: groupedCount(
      currentPriorityContentTags.flatMap((tag) => tag.content_roles ?? []),
      (role) => role,
    ),
    by_detailed_label: groupedCount(
      currentPriorityContentTags.flatMap((tag) => tag.detailed_labels ?? []),
      (label) => label,
    ),
    candidate_tags: currentPriorityContentTags.filter((tag) => tag.decision === "candidate").length,
    automatic_approval: false,
    follower_identity_audit: bilibiliFollowerMatchAudit
      ? {
        user_supplied_names: bilibiliFollowerMatchAudit.user_supplied_names,
        unique_selected_accounts: bilibiliFollowerMatchAudit.unique_selected_accounts,
        candidate_accounts_compared: bilibiliFollowerMatchAudit.candidate_accounts_compared,
        exact_public_follower_snapshots:
          bilibiliFollowerMatchAudit.exact_public_follower_snapshots,
        scope_changes: bilibiliFollowerMatchAudit.scope_changes,
        identity_events_appended: bilibiliFollowerMatchAudit.identity_events_to_append,
        incompatible_higher_follower_candidates:
          bilibiliFollowerMatchAudit.incompatible_higher_follower_candidates,
        selection_policy: bilibiliFollowerMatchAudit.selection_policy,
        follower_count_is_quality_grade: false,
      }
      : null,
  },
  teacher_video_inventory: teacherVideoStats
    ? {
      window_start: teacherVideoStats.window_start,
      window_end: teacherVideoStats.window_end,
      supplied_teacher_names: teacherVideoStats.supplied_teacher_names,
      subject_directives: teacherVideoStats.subject_directives,
      unique_public_accounts: teacherVideoStats.unique_public_accounts,
      inventory_events: teacherVideoStats.inventory_events,
      unique_native_content_ids: teacherVideoStats.unique_native_content_ids,
      duplicate_native_content_groups: teacherVideoStats.duplicate_native_content_groups,
      cross_account_association_events: teacherVideoStats.cross_account_association_events,
      recency_priority_events: teacherVideoStats.recency_priority_events,
      current_recency_snapshot_events:
        teacherVideoStats.current_recency_snapshot_events
        ?? teacherVideoStats.recency_priority_events,
      recency_history_events:
        teacherVideoStats.recency_history_events
        ?? teacherVideoStats.recency_priority_events,
      current_recency_rank_mismatches:
        teacherVideoStats.current_recency_rank_mismatches,
      acquisition_priority: teacherVideoStats.acquisition_priority,
      grading_mode: teacherVideoStats.grading_mode,
      by_teacher: teacherVideoStats.by_teacher,
      by_subject: teacherVideoStats.by_subject,
      by_publication_year: teacherVideoStats.by_publication_year,
      by_grade_stage: teacherVideoStats.by_grade_stage,
      by_revision_round: teacherVideoStats.by_revision_round,
      topic_mapped_rows: teacherVideoStats.topic_mapped_rows,
      topic_unmapped_rows: teacherVideoStats.topic_unmapped_rows,
      complete_accounts:
        teacherVideoStats.accounts_with_complete_public_window_pagination,
      incomplete_accounts:
        teacherVideoStats.accounts_with_incomplete_public_window_pagination,
      pending_review: teacherVideoStats.recommendation_status.pending_review,
      approved: teacherVideoStats.recommendation_status.approved,
      exhaustive_claim: false,
      exhaustive_boundary: teacherVideoStats.exhaustive_boundary,
      source_surface_count_audit: teacherVideoStats.source_surface_count_audit,
      douyin_surface_audit: normalizedDouyinSurfaceAudit
        ? normalizedDouyinSurfaceAudit
        : { status: "not_generated" },
    }
    : { status: "not_generated" },
  coverage: {
    query_execution_coverage: {
      executed_manual_pilot_cells: executedCells,
      applicable_cells: queryCells.length,
      ratio: executedCells / queryCells.length,
    },
    reviewed_leaf_topic_coverage: {
      reviewed_leaf_topics: 0,
      leaf_topics: leaves.length,
      ratio: 0,
    },
    status: "manual_depth_limited",
    gap: `B站账号范围清单仍有${
      teacherVideoStats?.accounts_with_incomplete_public_window_pagination ?? "未知数量"
    }个公开表面缺口；抖音${
      normalizedDouyinSurfaceAudit?.user_supplied_names ?? 22
    }名均无稳定公开十年分页。生产级完整性承诺或产品投影需取得与用途匹配的获批 API 或书面授权。`,
  },
  database: localDatabase,
};

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify(report, null, 2));

function groupedCount(values, keyFor) {
  return Object.fromEntries([...Map.groupBy(values, keyFor)]
    .map(([key, grouped]) => [key, grouped.length])
    .sort(([left], [right]) => String(left).localeCompare(String(right), "en")));
}

function countVocabulary(values, keyFor, vocabulary) {
  const counts = Object.fromEntries(vocabulary.map((key) => [key, 0]));
  for (const value of values) {
    const key = keyFor(value);
    if (Object.hasOwn(counts, key)) counts[key] += 1;
  }
  return counts;
}

function readJsonLines(filePath) {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map(JSON.parse);
}

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const resolved = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(resolved));
    else if (entry.isFile()) files.push(resolved);
  }
  return files.sort();
}

function readLocalDatabaseStats() {
  const directory = path.join(
    workspaceRoot,
    "apps",
    "web",
    ".wrangler",
    "state",
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
  if (!existsSync(directory)) return { status: "not_initialized" };
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite");
  if (files.length !== 1) return { status: "ambiguous_local_database", candidates: files.length };
  const database = new DatabaseSync(path.join(directory, files[0]), { readOnly: true });
  try {
    const hasMethodology = database.prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='methodology_content_items'",
    ).get().count === 1;
    if (!hasMethodology) return { status: "migration_not_applied" };
    const count = (table) => Number(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count);
    const pending = Number(database.prepare(
      "SELECT COUNT(*) AS count FROM methodology_content_items WHERE recommendation_status='pending_review'",
    ).get().count);
    const approved = Number(database.prepare(
      "SELECT COUNT(*) AS count FROM methodology_content_items WHERE recommendation_status='approved'",
    ).get().count);
    const distinctExecutedCells = Number(database.prepare(
      "SELECT COUNT(DISTINCT query_cell_id) AS count FROM methodology_query_executions",
    ).get().count);
    const douyinNonNullMetrics = Number(database.prepare(`
      SELECT COUNT(*) AS count
      FROM methodology_metric_snapshots AS metric
      INNER JOIN methodology_content_items AS content ON content.id=metric.content_id
      WHERE content.platform='douyin'
        AND (metric.view_count IS NOT NULL OR metric.like_count IS NOT NULL
          OR metric.favorite_count IS NOT NULL OR metric.comment_count IS NOT NULL
          OR metric.share_count IS NOT NULL OR metric.coin_count IS NOT NULL
          OR metric.danmaku_count IS NOT NULL)
    `).get().count);
    const hasPriority = database.prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='methodology_teacher_priority_events'",
    ).get().count === 1;
    const hasTeacherVideoInventory = database.prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='methodology_teacher_video_inventory_events'",
    ).get().count === 1;
    const teacherVideoPolicyViolations = hasTeacherVideoInventory
      ? Number(database.prepare(`
        SELECT COUNT(*) AS count
        FROM methodology_teacher_video_inventory_events
        WHERE acquisition_priority!='highest'
          OR grading_mode!='none'
          OR recommendation_status!='pending_review'
      `).get().count)
      : 0;
    return {
      status: "loaded",
      topics: count("methodology_topics"),
      query_cells: count("methodology_query_cells"),
      content_items: count("methodology_content_items"),
      creators: count("methodology_creators"),
      methods: count("methodology_methods"),
      metric_snapshots: count("methodology_metric_snapshots"),
      quality_assessments: count("methodology_quality_assessments"),
      content_check_events: count("methodology_content_check_events"),
      topic_link_review_events: count("methodology_topic_link_review_events"),
      method_link_review_events: count("methodology_method_link_review_events"),
      ingestion_runs: count("methodology_ingestion_runs"),
      query_executions: count("methodology_query_executions"),
      distinct_executed_query_cells: distinctExecutedCells,
      pending_review: pending,
      approved,
      douyin_metric_rows_with_any_non_null_value: douyinNonNullMetrics,
      teacher_priority_events: hasPriority ? count("methodology_teacher_priority_events") : 0,
      teacher_identity_events: hasPriority ? count("methodology_teacher_identity_events") : 0,
      content_targeting_events: hasPriority ? count("methodology_content_targeting_events") : 0,
      priority_migration_status: hasPriority ? "loaded" : "not_applied",
      teacher_video_scope_events: hasTeacherVideoInventory
        ? count("methodology_teacher_video_scope_events")
        : 0,
      teacher_video_collection_runs: hasTeacherVideoInventory
        ? count("methodology_teacher_video_collection_runs")
        : 0,
      teacher_video_inventory_events: hasTeacherVideoInventory
        ? count("methodology_teacher_video_inventory_events")
        : 0,
      topic_recency_priority_events: hasTeacherVideoInventory
        ? count("methodology_topic_recency_priority_events")
        : 0,
      teacher_video_policy_violations: teacherVideoPolicyViolations,
      teacher_video_inventory_migration_status: hasTeacherVideoInventory
        ? "loaded"
        : "not_applied",
    };
  } finally {
    database.close();
  }
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}
