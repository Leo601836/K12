import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

const updatedAt = () =>
  integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const appSessions = sqliteTable(
  "app_sessions",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    status: text("status").notNull().default("active"),
    consentVersion: text("consent_version").notNull().default("public-demo-v1"),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("app_sessions_token_hash_uq").on(table.tokenHash),
    index("app_sessions_expires_idx").on(table.expiresAt),
  ],
);

export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    experienceRole: text("experience_role"),
    onboardingCompleted: integer("onboarding_completed", { mode: "boolean" })
      .notNull()
      .default(false),
    grade: text("grade").notNull().default("高三"),
    track: text("track").notNull().default("gaokao"),
    subject: text("subject").notNull().default("math"),
    region: text("region").notNull().default("全国通用"),
    compactMode: integer("compact_mode", { mode: "boolean" })
      .notNull()
      .default(false),
    displayName: text("display_name").notNull().default("体验用户"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("profiles_session_uq").on(table.sessionId)],
);

export const spaces = sqliteTable(
  "spaces",
  {
    id: text("id").primaryKey(),
    ownerSessionId: text("owner_session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("spaces_owner_idx").on(table.ownerSessionId, table.kind)],
);

export const spaceMembers = sqliteTable(
  "space_members",
  {
    spaceId: text("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    status: text("status").notNull().default("active"),
    joinedAt: integer("joined_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    primaryKey({ columns: [table.spaceId, table.sessionId] }),
    index("space_members_session_idx").on(table.sessionId, table.role),
  ],
);

export const invites = sqliteTable(
  "invites",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    createdBySessionId: text("created_by_session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    role: text("role").notNull().default("student"),
    maxUses: integer("max_uses").notNull().default(30),
    useCount: integer("use_count").notNull().default(0),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("invites_code_hash_uq").on(table.codeHash),
    index("invites_space_idx").on(table.spaceId, table.expiresAt),
  ],
);

export const knowledgeNodes = sqliteTable(
  "knowledge_nodes",
  {
    id: text("id").primaryKey(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull().default("math"),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    targetStandard: text("target_standard").notNull(),
    prerequisitesJson: text("prerequisites_json").notNull().default("[]"),
    status: text("status").notNull().default("published"),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("knowledge_nodes_path_idx").on(
      table.grade,
      table.track,
      table.subject,
      table.status,
    ),
  ],
);

export const knowledgeNodeEdges = sqliteTable(
  "knowledge_node_edges",
  {
    fromNodeId: text("from_node_id").notNull().references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    toNodeId: text("to_node_id").notNull().references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull().default("prerequisite"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.fromNodeId, table.toNodeId, table.relationType] }),
    index("knowledge_node_edges_to_idx").on(table.toNodeId, table.relationType),
  ],
);

export const knowledgeGraphReleases = sqliteTable(
  "knowledge_graph_releases",
  {
    id: text("id").primaryKey(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    ontologyStyle: text("ontology_style").notNull(),
    organizationProfile: text("organization_profile")
      .notNull()
      .default("legacy_two_subject_v1"),
    organizationLabel: text("organization_label")
      .notNull()
      .default("按学科知识结构与考试任务组织"),
    scopeStatus: text("scope_status").notNull().default("candidate_preview"),
    sourceBasisJson: text("source_basis_json").notNull().default("[]"),
    reviewBoundary: text("review_boundary").notNull(),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("knowledge_graph_releases_scope_version_uq").on(
      table.grade,
      table.track,
      table.subject,
      table.version,
    ),
    index("knowledge_graph_releases_status_idx").on(
      table.scopeStatus,
      table.grade,
      table.track,
      table.subject,
    ),
    check(
      "knowledge_graph_releases_grade_ck",
      sql`${table.grade} IN ('g1','g2','g3')`,
    ),
    check(
      "knowledge_graph_releases_track_ck",
      sql`${table.track} IN ('gaokao','qiangji','competition')`,
    ),
    check(
      "knowledge_graph_releases_subject_ck",
      sql`${table.subject} IN ('math','chinese','english','physics','chemistry','biology','history','geography','politics','informatics')`,
    ),
    check(
      "knowledge_graph_releases_ontology_style_ck",
      sql`${table.ontologyStyle} IN ('knowledge_first_with_question_type_tags','question_task_first')`,
    ),
    check(
      "knowledge_graph_releases_organization_profile_ck",
      sql`length(trim(${table.organizationProfile})) > 0`,
    ),
    check(
      "knowledge_graph_releases_organization_label_ck",
      sql`length(trim(${table.organizationLabel})) > 0`,
    ),
    check(
      "knowledge_graph_releases_scope_status_ck",
      sql`${table.scopeStatus} IN ('candidate_preview','published','archived')`,
    ),
    check(
      "knowledge_graph_releases_source_basis_json_ck",
      sql`json_valid(${table.sourceBasisJson}) AND json_type(${table.sourceBasisJson})='array'`,
    ),
    check(
      "knowledge_graph_releases_review_boundary_ck",
      sql`length(trim(${table.reviewBoundary})) > 0`,
    ),
    check(
      "knowledge_graph_releases_version_ck",
      sql`length(trim(${table.version})) > 0`,
    ),
  ],
);

export const knowledgeGraphReleaseNodes = sqliteTable(
  "knowledge_graph_release_nodes",
  {
    releaseId: text("release_id")
      .notNull()
      .references(() => knowledgeGraphReleases.id, { onDelete: "restrict" }),
    nodeId: text("node_id")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "restrict" }),
    parentNodeId: text("parent_node_id").references(() => knowledgeNodes.id, {
      onDelete: "restrict",
    }),
    nodeKind: text("node_kind").notNull(),
    routePhase: text("route_phase").notNull(),
    routeOrder: integer("route_order").notNull().default(0),
    displayDepth: integer("display_depth").notNull().default(0),
    questionTypesJson: text("question_types_json").notNull().default("[]"),
    learningObjectivesJson: text("learning_objectives_json")
      .notNull()
      .default("[]"),
    methodStepsJson: text("method_steps_json").notNull().default("[]"),
    pitfallsJson: text("pitfalls_json").notNull().default("[]"),
    aliasesJson: text("aliases_json").notNull().default("[]"),
    layoutJson: text("layout_json").notNull().default("{}"),
    reviewStatus: text("review_status").notNull().default("candidate"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.releaseId, table.nodeId] }),
    foreignKey({
      columns: [table.releaseId, table.parentNodeId],
      foreignColumns: [table.releaseId, table.nodeId],
    }).onDelete("restrict"),
    index("knowledge_graph_release_nodes_route_idx").on(
      table.releaseId,
      table.routePhase,
      table.routeOrder,
    ),
    index("knowledge_graph_release_nodes_parent_idx").on(
      table.releaseId,
      table.parentNodeId,
      table.routeOrder,
    ),
    check(
      "knowledge_graph_release_nodes_kind_ck",
      sql`${table.nodeKind} IN ('root','knowledge_domain','knowledge_point','question_domain','question_task')`,
    ),
    check(
      "knowledge_graph_release_nodes_route_phase_ck",
      sql`length(trim(${table.routePhase})) > 0`,
    ),
    check(
      "knowledge_graph_release_nodes_route_order_ck",
      sql`${table.routeOrder} >= 0`,
    ),
    check(
      "knowledge_graph_release_nodes_display_depth_ck",
      sql`${table.displayDepth} BETWEEN 0 AND 2`,
    ),
    check(
      "knowledge_graph_release_nodes_question_types_json_ck",
      sql`json_valid(${table.questionTypesJson}) AND json_type(${table.questionTypesJson})='array'`,
    ),
    check(
      "knowledge_graph_release_nodes_learning_objectives_json_ck",
      sql`json_valid(${table.learningObjectivesJson}) AND json_type(${table.learningObjectivesJson})='array'`,
    ),
    check(
      "knowledge_graph_release_nodes_method_steps_json_ck",
      sql`json_valid(${table.methodStepsJson}) AND json_type(${table.methodStepsJson})='array'`,
    ),
    check(
      "knowledge_graph_release_nodes_pitfalls_json_ck",
      sql`json_valid(${table.pitfallsJson}) AND json_type(${table.pitfallsJson})='array'`,
    ),
    check(
      "knowledge_graph_release_nodes_aliases_json_ck",
      sql`json_valid(${table.aliasesJson}) AND json_type(${table.aliasesJson})='array'`,
    ),
    check(
      "knowledge_graph_release_nodes_layout_json_ck",
      sql`json_valid(${table.layoutJson}) AND json_type(${table.layoutJson})='object'`,
    ),
    check(
      "knowledge_graph_release_nodes_review_status_ck",
      sql`${table.reviewStatus} IN ('candidate','approved','rejected')`,
    ),
  ],
);

export const knowledgeGraphReleaseEdges = sqliteTable(
  "knowledge_graph_release_edges",
  {
    releaseId: text("release_id").notNull(),
    fromNodeId: text("from_node_id").notNull(),
    toNodeId: text("to_node_id").notNull(),
    relationType: text("relation_type").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    reviewStatus: text("review_status").notNull().default("candidate"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.releaseId,
        table.fromNodeId,
        table.toNodeId,
        table.relationType,
      ],
    }),
    foreignKey({
      columns: [table.releaseId, table.fromNodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.releaseId, table.toNodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    index("knowledge_graph_release_edges_to_idx").on(
      table.releaseId,
      table.toNodeId,
      table.relationType,
    ),
    index("knowledge_graph_release_edges_type_idx").on(
      table.releaseId,
      table.relationType,
      table.sortOrder,
    ),
    check(
      "knowledge_graph_release_edges_relation_type_ck",
      sql`${table.relationType} IN ('contains','learning_sequence','prerequisite','assesses','supports')`,
    ),
    check(
      "knowledge_graph_release_edges_sort_order_ck",
      sql`${table.sortOrder} >= 0`,
    ),
    check(
      "knowledge_graph_release_edges_evidence_json_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
    check(
      "knowledge_graph_release_edges_review_status_ck",
      sql`${table.reviewStatus} IN ('candidate','approved','rejected')`,
    ),
    check(
      "knowledge_graph_release_edges_distinct_nodes_ck",
      sql`${table.fromNodeId} <> ${table.toNodeId}`,
    ),
  ],
);

export const contentUnits = sqliteTable(
  "content_units",
  {
    id: text("id").primaryKey(),
    nodeId: text("node_id")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    unitType: text("unit_type").notNull(),
    contentJson: text("content_json").notNull(),
    rubricJson: text("rubric_json").notNull().default("{}"),
    reviewStatus: text("review_status").notNull().default("draft"),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("content_units_node_idx").on(table.nodeId, table.reviewStatus),
  ],
);

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey(),
    nodeId: text("node_id")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    contentUnitId: text("content_unit_id").references(() => contentUnits.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    prompt: text("prompt").notNull(),
    optionsJson: text("options_json").notNull().default("[]"),
    answerRuleJson: text("answer_rule_json").notNull(),
    explanation: text("explanation").notNull(),
    hintsJson: text("hints_json").notNull().default("[]"),
    evidenceType: text("evidence_type").notNull(),
    reviewStatus: text("review_status").notNull().default("draft"),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("questions_node_idx").on(table.nodeId, table.reviewStatus)],
);

export const taskProgress = sqliteTable(
  "task_progress",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    taskKey: text("task_key").notNull(),
    completed: integer("completed", { mode: "boolean" })
      .notNull()
      .default(false),
    completionMode: text("completion_mode").notNull().default("user_marked"),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.taskKey] })],
);

export const stageProgress = sqliteTable(
  "stage_progress",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    pathKey: text("path_key").notNull(),
    stageId: text("stage_id").notNull(),
    completed: integer("completed", { mode: "boolean" })
      .notNull()
      .default(false),
    responseText: text("response_text"),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.pathKey, table.stageId] }),
  ],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    creatorSessionId: text("creator_session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    nodeId: text("node_id").references(() => knowledgeNodes.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    instructions: text("instructions").notNull(),
    evidenceTarget: text("evidence_target").notNull(),
    audience: text("audience").notNull().default("all"),
    status: text("status").notNull().default("draft"),
    dueAt: integer("due_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("tasks_space_idx").on(table.spaceId, table.status)],
);

export const taskAssignments = sqliteTable(
  "task_assignments",
  {
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("assigned"),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.sessionId] })],
);

export const attempts = sqliteTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    questionId: text("question_id").references(() => questions.id, {
      onDelete: "set null",
    }),
    questionKey: text("question_key").notNull(),
    pathKey: text("path_key").notNull(),
    answer: text("answer").notNull(),
    reasoning: text("reasoning"),
    isCorrect: integer("is_correct", { mode: "boolean" }),
    hintLevel: integer("hint_level").notNull().default(0),
    durationSeconds: integer("duration_seconds"),
    resultJson: text("result_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    index("attempts_session_path_idx").on(
      table.sessionId,
      table.pathKey,
      table.createdAt,
    ),
    index("attempts_task_idx").on(table.taskId, table.createdAt),
  ],
);

export const progressClaims = sqliteTable(
  "progress_claims",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    nodeId: text("node_id").notNull(),
    status: text("status").notNull().default("insufficient_evidence"),
    evidenceCount: integer("evidence_count").notNull().default(0),
    missingEvidenceJson: text("missing_evidence_json").notNull().default("[]"),
    ruleVersion: text("rule_version").notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.nodeId] })],
);

export const aiRuns = sqliteTable(
  "ai_runs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(),
    contextId: text("context_id").notNull(),
    promptVersion: text("prompt_version").notNull(),
    contentVersion: text("content_version").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    status: text("status").notNull(),
    requestText: text("request_text"),
    responseJson: text("response_json"),
    errorCode: text("error_code"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    latencyMs: integer("latency_ms"),
    createdAt: createdAt(),
  },
  (table) => [
    index("ai_runs_session_created_idx").on(table.sessionId, table.createdAt),
    index("ai_runs_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const paperCases = sqliteTable(
  "paper_cases",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    region: text("region").notNull(),
    examYear: text("exam_year"),
    paperType: text("paper_type"),
    examDate: text("exam_date"),
    totalPointsX100: integer("total_points_x100"),
    status: text("status").notNull().default("uploaded"),
    activeRunId: text("active_run_id"),
    leaseStartedAt: integer("lease_started_at", { mode: "timestamp" }),
    currentParseVersion: integer("current_parse_version").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("paper_cases_session_created_idx").on(table.sessionId, table.createdAt),
    index("paper_cases_session_status_idx").on(table.sessionId, table.status),
    index("paper_cases_active_run_idx").on(table.activeRunId),
    index("paper_cases_status_lease_idx").on(table.status, table.leaseStartedAt),
  ],
);

export const paperAssets = sqliteTable(
  "paper_assets",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull(),
    displayName: text("display_name").notNull(),
      contentType: text("content_type").notNull(),
      byteSize: integer("byte_size").notNull(),
      sha256: text("sha256").notNull(),
      dedupKey: text("dedup_key"),
      assetOrder: integer("asset_order").notNull(),
    pageCount: integer("page_count"),
    processingStatus: text("processing_status").notNull().default("uploaded"),
    createdAt: createdAt(),
  },
    (table) => [
      uniqueIndex("paper_assets_object_key_uq").on(table.objectKey),
      uniqueIndex("paper_assets_paper_order_uq").on(table.paperId, table.assetOrder),
      uniqueIndex("paper_assets_dedup_key_uq").on(table.dedupKey),
      index("paper_assets_paper_idx").on(table.paperId),
      index("paper_assets_session_idx").on(table.sessionId),
      index("paper_assets_session_hash_idx").on(table.sessionId, table.sha256),
    ],
  );

export const paperItems = sqliteTable(
  "paper_items",
  {
    id: text("id").primaryKey(),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    sourceAssetId: text("source_asset_id").references(() => paperAssets.id, {
      onDelete: "set null",
    }),
    parseVersion: integer("parse_version").notNull(),
    itemOrder: integer("item_order").notNull(),
    questionNumber: text("question_number").notNull(),
    promptText: text("prompt_text").notNull().default(""),
    studentAnswer: text("student_answer"),
    teacherMark: text("teacher_mark"),
    awardedPointsX100: integer("awarded_points_x100"),
    maxPointsX100: integer("max_points_x100"),
    pageNumber: integer("page_number"),
    confidenceBps: integer("confidence_bps"),
    reviewStatus: text("review_status").notNull().default("model_extracted"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("paper_items_paper_version_order_uq").on(
      table.paperId,
      table.parseVersion,
      table.itemOrder,
    ),
    index("paper_items_paper_version_idx").on(table.paperId, table.parseVersion),
  ],
);

export const paperAnalyses = sqliteTable(
  "paper_analyses",
  {
    id: text("id").primaryKey(),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    aiRunId: text("ai_run_id").references(() => aiRuns.id, {
      onDelete: "set null",
    }),
    parseVersion: integer("parse_version").notNull(),
    status: text("status").notNull().default("pending"),
    promptVersion: text("prompt_version").notNull(),
    provider: text("provider").notNull().default("pending"),
    model: text("model").notNull().default("pending"),
    resultJson: text("result_json"),
    errorCode: text("error_code"),
    staleAt: integer("stale_at", { mode: "timestamp" }),
    startedAt: integer("started_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("paper_analyses_paper_created_idx").on(table.paperId, table.createdAt),
    index("paper_analyses_session_status_idx").on(table.sessionId, table.status),
  ],
);

export const studyPlans = sqliteTable(
  "study_plans",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    analysisId: text("analysis_id")
      .notNull()
      .references(() => paperAnalyses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: text("status").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    activatedAt: integer("activated_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("study_plans_analysis_uq").on(table.analysisId),
    index("study_plans_session_status_idx").on(table.sessionId, table.status),
    index("study_plans_paper_idx").on(table.paperId, table.createdAt),
  ],
);

export const studyPlanItems = sqliteTable(
  "study_plan_items",
  {
    id: text("id").primaryKey(),
    planId: text("plan_id")
      .notNull()
      .references(() => studyPlans.id, { onDelete: "cascade" }),
    itemOrder: integer("item_order").notNull(),
    sourceFindingKey: text("source_finding_key"),
    title: text("title").notNull(),
    actionType: text("action_type").notNull(),
    instructions: text("instructions").notNull(),
    evidenceRequirement: text("evidence_requirement").notNull(),
    completionEvidenceText: text("completion_evidence_text"),
    status: text("status").notNull().default("pending"),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("study_plan_items_plan_order_uq").on(table.planId, table.itemOrder),
    index("study_plan_items_plan_status_idx").on(table.planId, table.status),
  ],
);

// Stage 0.5 remediation is intentionally isolated from the reviewed catalog and
// methodology-candidate graph. These cards are synthetic demo content only;
// they can drive the local product loop but can never establish formal mastery.
export const remediationContentCards = sqliteTable(
  "remediation_content_cards",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    topicKey: text("topic_key").notNull(),
    title: text("title").notNull(),
    matchTermsJson: text("match_terms_json").notNull().default("[]"),
    knowledgeExplanation: text("knowledge_explanation").notNull(),
    methodStepsJson: text("method_steps_json").notNull().default("[]"),
    commonMistakesJson: text("common_mistakes_json").notNull().default("[]"),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    usageScope: text("usage_scope").notNull().default("remediation_demo"),
    disclaimer: text("disclaimer").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("remediation_content_cards_slug_uq").on(table.slug),
    uniqueIndex("remediation_content_cards_id_version_uq").on(
      table.id,
      table.version,
    ),
    uniqueIndex("remediation_content_cards_topic_version_uq").on(
      table.topicKey,
      table.version,
    ),
    index("remediation_content_cards_scope_idx").on(
      table.grade,
      table.track,
      table.subject,
      table.releaseStatus,
    ),
  ],
);

export const remediationExercises = sqliteTable(
  "remediation_exercises",
  {
    id: text("id").primaryKey(),
    contentCardId: text("content_card_id")
      .notNull()
      .references(() => remediationContentCards.id, { onDelete: "restrict" }),
    tier: text("tier").notNull(),
    tierOrder: integer("tier_order").notNull(),
    promptText: text("prompt_text").notNull(),
    optionsJson: text("options_json"),
    expectedAnswer: text("expected_answer").notNull(),
    explanation: text("explanation").notNull(),
    answerNormalization: text("answer_normalization")
      .notNull()
      .default("choice_uppercase"),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_exercises_card_tier_uq").on(
      table.contentCardId,
      table.tier,
    ),
    index("remediation_exercises_card_order_idx").on(
      table.contentCardId,
      table.tierOrder,
    ),
  ],
);

export const remediationCycles = sqliteTable(
  "remediation_cycles",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    analysisId: text("analysis_id")
      .notNull()
      .references(() => paperAnalyses.id, { onDelete: "cascade" }),
    studyPlanId: text("study_plan_id")
      .notNull()
      .references(() => studyPlans.id, { onDelete: "cascade" }),
    parentCycleId: text("parent_cycle_id"),
    originPlanStatus: text("origin_plan_status").notNull().default("active"),
    cycleNumber: integer("cycle_number").notNull(),
    status: text("status").notNull().default("learning"),
    assessmentStage: text("assessment_stage").notNull().default("not_ready"),
    mode: text("mode").notNull().default("demo"),
    masteryPolicy: text("mastery_policy")
      .notNull()
      .default("demo_attempt_completion"),
    disclaimer: text("disclaimer").notNull(),
    version: integer("version").notNull().default(1),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("remediation_cycles_plan_number_uq").on(
      table.studyPlanId,
      table.cycleNumber,
    ),
    index("remediation_cycles_session_status_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
    index("remediation_cycles_analysis_idx").on(table.analysisId, table.createdAt),
  ],
);

export const remediationTargets = sqliteTable(
  "remediation_targets",
  {
    id: text("id").primaryKey(),
    cycleId: text("cycle_id")
      .notNull()
      .references(() => remediationCycles.id, { onDelete: "cascade" }),
    contentCardId: text("content_card_id")
      .notNull()
      .references(() => remediationContentCards.id, { onDelete: "restrict" }),
    contentCardVersion: integer("content_card_version").notNull(),
    targetOrder: integer("target_order").notNull(),
    sourceFindingKey: text("source_finding_key").notNull(),
    sourceType: text("source_type").notNull().default("analysis_finding"),
    targetKind: text("target_kind").notNull(),
    priority: text("priority").notNull(),
    title: text("title").notNull(),
    findingExplanation: text("finding_explanation").notNull(),
    recommendedAction: text("recommended_action").notNull(),
    evidenceJson: text("evidence_json").notNull().default("[]"),
    status: text("status").notNull().default("locked"),
    masteryStatus: text("mastery_status").notNull().default("not_mastered"),
    version: integer("version").notNull().default(1),
    startedAt: integer("started_at", { mode: "timestamp" }),
    masteredAt: integer("mastered_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("remediation_targets_cycle_order_uq").on(
      table.cycleId,
      table.targetOrder,
    ),
    uniqueIndex("remediation_targets_cycle_finding_uq").on(
      table.cycleId,
      table.sourceFindingKey,
    ),
    foreignKey({
      columns: [table.contentCardId, table.contentCardVersion],
      foreignColumns: [remediationContentCards.id, remediationContentCards.version],
      name: "remediation_targets_content_version_fk",
    }).onDelete("restrict"),
    index("remediation_targets_cycle_status_idx").on(
      table.cycleId,
      table.status,
      table.targetOrder,
    ),
  ],
);

export const remediationTargetAttempts = sqliteTable(
  "remediation_target_attempts",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id")
      .notNull()
      .references(() => remediationCycles.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => remediationTargets.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => remediationExercises.id, { onDelete: "restrict" }),
    tier: text("tier").notNull(),
    attemptOrder: integer("attempt_order").notNull(),
    submittedAnswer: text("submitted_answer").notNull(),
    normalizedAnswer: text("normalized_answer").notNull(),
    expectedAnswerSnapshot: text("expected_answer_snapshot").notNull(),
    explanationStepsSnapshotJson: text("explanation_steps_snapshot_json")
      .notNull()
      .default("[]"),
    isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
    masteryPolicy: text("mastery_policy").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_target_attempts_target_tier_uq").on(
      table.targetId,
      table.tier,
    ),
    check(
      "remediation_target_attempts_explanation_steps_snapshot_json_check",
      sql`json_valid(${table.explanationStepsSnapshotJson}) AND json_type(${table.explanationStepsSnapshotJson})='array'`,
    ),
    index("remediation_target_attempts_cycle_idx").on(
      table.sessionId,
      table.cycleId,
      table.createdAt,
    ),
  ],
);

export const remediationMockExams = sqliteTable(
  "remediation_mock_exams",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id")
      .notNull()
      .references(() => remediationCycles.id, { onDelete: "cascade" }),
    mockNumber: integer("mock_number").notNull(),
    title: text("title").notNull(),
    disclaimer: text("disclaimer").notNull(),
    randomSeed: text("random_seed").notNull(),
    examKind: text("exam_kind").notNull().default("legacy_comprehensive"),
    formatVersion: integer("format_version").notNull().default(1),
    totalPointsX100: integer("total_points_x100"),
    status: text("status").notNull().default("generated"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("remediation_mock_exams_cycle_number_uq").on(
      table.cycleId,
      table.mockNumber,
    ),
    index("remediation_mock_exams_session_status_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
  ],
);

export const remediationAssessmentItems = sqliteTable(
  "remediation_assessment_items",
  {
    id: text("id").primaryKey(),
    contentCardId: text("content_card_id")
      .notNull()
      .references(() => remediationContentCards.id, { onDelete: "restrict" }),
    purpose: text("purpose").notNull().default("independent_comprehensive"),
    difficulty: text("difficulty").notNull().default("gaokao"),
    questionType: text("question_type").notNull().default("single_choice"),
    module: text("module").notNull().default("薄弱点综合"),
    maxPointsX100: integer("max_points_x100").notNull().default(500),
    promptText: text("prompt_text").notNull(),
    optionsJson: text("options_json"),
    expectedAnswer: text("expected_answer").notNull(),
    explanation: text("explanation").notNull(),
    answerNormalization: text("answer_normalization")
      .notNull()
      .default("choice_uppercase"),
    responseSchemaJson: text("response_schema_json")
      .notNull()
      .default('{"kind":"single_choice"}'),
    gradingSpecJson: text("grading_spec_json").notNull().default("{}"),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_assessment_items_card_version_uq").on(
      table.contentCardId,
      table.id,
      table.version,
    ),
    index("remediation_assessment_items_pool_idx").on(
      table.contentCardId,
      table.purpose,
      table.difficulty,
      table.releaseStatus,
    ),
  ],
);

export const remediationMockItems = sqliteTable(
  "remediation_mock_items",
  {
    id: text("id").primaryKey(),
    mockExamId: text("mock_exam_id")
      .notNull()
      .references(() => remediationMockExams.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => remediationTargets.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id").references(() => remediationExercises.id, {
      onDelete: "restrict",
    }),
    assessmentItemId: text("assessment_item_id").references(
      () => remediationAssessmentItems.id,
      { onDelete: "restrict" },
    ),
    itemOrder: integer("item_order").notNull(),
    questionTypeSnapshot: text("question_type_snapshot")
      .notNull()
      .default("single_choice"),
    moduleSnapshot: text("module_snapshot").notNull().default("薄弱点综合"),
    maxPointsX100Snapshot: integer("max_points_x100_snapshot")
      .notNull()
      .default(500),
    promptSnapshot: text("prompt_snapshot").notNull(),
    optionsSnapshotJson: text("options_snapshot_json"),
    expectedAnswerSnapshot: text("expected_answer_snapshot").notNull(),
    explanationSnapshot: text("explanation_snapshot").notNull(),
    explanationStepsSnapshotJson: text("explanation_steps_snapshot_json")
      .notNull()
      .default("[]"),
    answerNormalizationSnapshot: text("answer_normalization_snapshot")
      .notNull()
      .default("choice_uppercase"),
    responseSchemaSnapshotJson: text("response_schema_snapshot_json")
      .notNull()
      .default('{"kind":"single_choice"}'),
    gradingSpecSnapshotJson: text("grading_spec_snapshot_json")
      .notNull()
      .default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_mock_items_exam_order_uq").on(
      table.mockExamId,
      table.itemOrder,
    ),
    uniqueIndex("remediation_mock_items_exam_target_uq").on(
      table.mockExamId,
      table.targetId,
    ),
    check(
      "remediation_mock_items_source_xor",
      sql`(${table.exerciseId} is null) <> (${table.assessmentItemId} is null)`,
    ),
    check(
      "remediation_mock_items_explanation_steps_snapshot_json_check",
      sql`json_valid(${table.explanationStepsSnapshotJson}) AND json_type(${table.explanationStepsSnapshotJson})='array'`,
    ),
  ],
);

export const remediationMockSubmissions = sqliteTable(
  "remediation_mock_submissions",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    mockExamId: text("mock_exam_id")
      .notNull()
      .references(() => remediationMockExams.id, { onDelete: "cascade" }),
    submittedAnswersJson: text("submitted_answers_json").notNull(),
    resultsJson: text("results_json").notNull(),
    scoreX100: integer("score_x100").notNull(),
    earnedPointsX100: integer("earned_points_x100"),
    maxPointsX100: integer("max_points_x100"),
    correctCount: integer("correct_count").notNull(),
    totalCount: integer("total_count").notNull(),
    allCorrect: integer("all_correct", { mode: "boolean" }).notNull(),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    nextCycleId: text("next_cycle_id"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_mock_submissions_exam_uq").on(table.mockExamId),
    index("remediation_mock_submissions_session_idx").on(
      table.sessionId,
      table.createdAt,
    ),
  ],
);

// The targeted remediation assessment intentionally remains in the legacy
// remediation_mock_* family. A complete 150-point paper has different
// ownership, blueprint and scoring requirements, so it uses a separate set of
// tables instead of weakening the target-bound mock constraints.
export const remediationFullExamTemplates = sqliteTable(
  "remediation_full_exam_templates",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    region: text("region").notNull(),
    examYear: integer("exam_year").notNull(),
    paperVariant: text("paper_variant").notNull(),
    title: text("title").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    totalPointsX100: integer("total_points_x100").notNull(),
    questionCount: integer("question_count").notNull(),
    sectionBlueprintJson: text("section_blueprint_json").notNull(),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    usageScope: text("usage_scope").notNull().default("remediation_demo_full_exam"),
    disclaimer: text("disclaimer").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_full_exam_templates_slug_uq").on(table.slug),
    uniqueIndex("remediation_full_exam_templates_id_version_uq").on(
      table.id,
      table.version,
    ),
    index("remediation_full_exam_templates_scope_idx").on(
      table.grade,
      table.track,
      table.subject,
      table.region,
      table.examYear,
      table.releaseStatus,
    ),
  ],
);

export const remediationFullExamBankItems = sqliteTable(
  "remediation_full_exam_bank_items",
  {
    id: text("id").primaryKey(),
    templateId: text("template_id")
      .notNull()
      .references(() => remediationFullExamTemplates.id, { onDelete: "restrict" }),
    templateVersion: integer("template_version").notNull(),
    contentCardId: text("content_card_id")
      .notNull()
      .references(() => remediationContentCards.id, { onDelete: "restrict" }),
    contentCardVersion: integer("content_card_version").notNull(),
    slotNumber: integer("slot_number").notNull(),
    variantKey: text("variant_key").notNull(),
    sectionKey: text("section_key").notNull(),
    questionType: text("question_type").notNull(),
    module: text("module").notNull(),
    maxPointsX100: integer("max_points_x100").notNull(),
    promptText: text("prompt_text").notNull(),
    optionsJson: text("options_json"),
    responseSchemaJson: text("response_schema_json").notNull(),
    gradingSpecJson: text("grading_spec_json").notNull(),
    expectedAnswer: text("expected_answer").notNull(),
    explanation: text("explanation").notNull(),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_full_exam_bank_slot_variant_uq").on(
      table.templateId,
      table.templateVersion,
      table.slotNumber,
      table.variantKey,
    ),
    uniqueIndex("remediation_full_exam_bank_id_version_uq").on(
      table.id,
      table.version,
    ),
    foreignKey({
      columns: [table.templateId, table.templateVersion],
      foreignColumns: [
        remediationFullExamTemplates.id,
        remediationFullExamTemplates.version,
      ],
      name: "remediation_full_exam_bank_template_version_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.contentCardId, table.contentCardVersion],
      foreignColumns: [remediationContentCards.id, remediationContentCards.version],
      name: "remediation_full_exam_bank_card_version_fk",
    }).onDelete("restrict"),
    index("remediation_full_exam_bank_pool_idx").on(
      table.templateId,
      table.templateVersion,
      table.slotNumber,
      table.releaseStatus,
    ),
  ],
);

// Detailed teaching content is append-only sidecar data. The original Demo card
// and question rows remain immutable; each sidecar row records an auditable
// enrichment version without weakening their no-update/no-delete triggers.
export const remediationContentCardDetails = sqliteTable(
  "remediation_content_card_details",
  {
    id: text("id").primaryKey(),
    contentCardId: text("content_card_id").notNull(),
    contentCardVersion: integer("content_card_version").notNull(),
    knowledgeExplanation: text("knowledge_explanation").notNull(),
    methodStepsJson: text("method_steps_json").notNull(),
    workedExamplesJson: text("worked_examples_json").notNull(),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    usageScope: text("usage_scope").notNull().default("remediation_demo"),
    disclaimer: text("disclaimer").notNull(),
    detailVersion: integer("detail_version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_content_card_details_card_version_uq").on(
      table.contentCardId,
      table.contentCardVersion,
      table.detailVersion,
    ),
    foreignKey({
      columns: [table.contentCardId, table.contentCardVersion],
      foreignColumns: [remediationContentCards.id, remediationContentCards.version],
      name: "remediation_content_card_details_card_version_fk",
    }).onDelete("restrict"),
    check(
      "remediation_content_card_details_method_steps_json_check",
      sql`json_valid(${table.methodStepsJson}) AND json_type(${table.methodStepsJson})='array'`,
    ),
    check(
      "remediation_content_card_details_worked_examples_json_check",
      sql`json_valid(${table.workedExamplesJson}) AND json_type(${table.workedExamplesJson})='array'`,
    ),
    check(
      "remediation_content_card_details_demo_boundary_check",
      sql`${table.sourceKind}='platform_synthesis_draft' AND ${table.releaseStatus}='demo_only' AND ${table.usageScope}='remediation_demo'`,
    ),
  ],
);

export const remediationExplanationDetails = sqliteTable(
  "remediation_explanation_details",
  {
    id: text("id").primaryKey(),
    exerciseId: text("exercise_id").references(() => remediationExercises.id, {
      onDelete: "restrict",
    }),
    assessmentItemId: text("assessment_item_id").references(
      () => remediationAssessmentItems.id,
      { onDelete: "restrict" },
    ),
    fullExamBankItemId: text("full_exam_bank_item_id").references(
      () => remediationFullExamBankItems.id,
      { onDelete: "restrict" },
    ),
    explanationStepsJson: text("explanation_steps_json").notNull(),
    sourceKind: text("source_kind").notNull().default("platform_synthesis_draft"),
    releaseStatus: text("release_status").notNull().default("demo_only"),
    detailVersion: integer("detail_version").notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_explanation_details_exercise_version_uq").on(
      table.exerciseId,
      table.detailVersion,
    ),
    uniqueIndex("remediation_explanation_details_assessment_version_uq").on(
      table.assessmentItemId,
      table.detailVersion,
    ),
    uniqueIndex("remediation_explanation_details_full_exam_version_uq").on(
      table.fullExamBankItemId,
      table.detailVersion,
    ),
    check(
      "remediation_explanation_details_source_xor",
      sql`((${table.exerciseId} IS NOT NULL) + (${table.assessmentItemId} IS NOT NULL) + (${table.fullExamBankItemId} IS NOT NULL))=1`,
    ),
    check(
      "remediation_explanation_details_steps_json_check",
      sql`json_valid(${table.explanationStepsJson}) AND json_type(${table.explanationStepsJson})='array'`,
    ),
    check(
      "remediation_explanation_details_demo_boundary_check",
      sql`${table.sourceKind}='platform_synthesis_draft' AND ${table.releaseStatus}='demo_only'`,
    ),
  ],
);

export const remediationFullExams = sqliteTable(
  "remediation_full_exams",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id")
      .notNull()
      .references(() => remediationCycles.id, { onDelete: "cascade" }),
    sourceMockExamId: text("source_mock_exam_id")
      .notNull()
      .references(() => remediationMockExams.id, { onDelete: "restrict" }),
    templateId: text("template_id")
      .notNull()
      .references(() => remediationFullExamTemplates.id, { onDelete: "restrict" }),
    templateVersion: integer("template_version").notNull(),
    title: text("title").notNull(),
    disclaimer: text("disclaimer").notNull(),
    randomSeed: text("random_seed").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    totalPointsX100: integer("total_points_x100").notNull(),
    questionCount: integer("question_count").notNull(),
    status: text("status").notNull().default("generated"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("remediation_full_exams_source_mock_uq").on(table.sourceMockExamId),
    foreignKey({
      columns: [table.templateId, table.templateVersion],
      foreignColumns: [
        remediationFullExamTemplates.id,
        remediationFullExamTemplates.version,
      ],
      name: "remediation_full_exams_template_version_fk",
    }).onDelete("restrict"),
    index("remediation_full_exams_session_status_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
    index("remediation_full_exams_cycle_idx").on(table.cycleId, table.createdAt),
  ],
);

export const remediationFullExamItems = sqliteTable(
  "remediation_full_exam_items",
  {
    id: text("id").primaryKey(),
    fullExamId: text("full_exam_id")
      .notNull()
      .references(() => remediationFullExams.id, { onDelete: "cascade" }),
    bankItemId: text("bank_item_id")
      .notNull()
      .references(() => remediationFullExamBankItems.id, { onDelete: "restrict" }),
    bankItemVersion: integer("bank_item_version").notNull(),
    contentCardId: text("content_card_id")
      .notNull()
      .references(() => remediationContentCards.id, { onDelete: "restrict" }),
    contentCardVersion: integer("content_card_version").notNull(),
    itemOrder: integer("item_order").notNull(),
    questionNumber: integer("question_number").notNull(),
    sectionKey: text("section_key").notNull(),
    questionType: text("question_type").notNull(),
    module: text("module").notNull(),
    maxPointsX100: integer("max_points_x100").notNull(),
    promptSnapshot: text("prompt_snapshot").notNull(),
    optionsSnapshotJson: text("options_snapshot_json"),
    responseSchemaSnapshotJson: text("response_schema_snapshot_json").notNull(),
    gradingSpecSnapshotJson: text("grading_spec_snapshot_json").notNull(),
    expectedAnswerSnapshot: text("expected_answer_snapshot").notNull(),
    explanationSnapshot: text("explanation_snapshot").notNull(),
    explanationStepsSnapshotJson: text("explanation_steps_snapshot_json")
      .notNull()
      .default("[]"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_full_exam_items_exam_order_uq").on(
      table.fullExamId,
      table.itemOrder,
    ),
    uniqueIndex("remediation_full_exam_items_exam_question_uq").on(
      table.fullExamId,
      table.questionNumber,
    ),
    foreignKey({
      columns: [table.bankItemId, table.bankItemVersion],
      foreignColumns: [
        remediationFullExamBankItems.id,
        remediationFullExamBankItems.version,
      ],
      name: "remediation_full_exam_items_bank_version_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.contentCardId, table.contentCardVersion],
      foreignColumns: [remediationContentCards.id, remediationContentCards.version],
      name: "remediation_full_exam_items_card_version_fk",
    }).onDelete("restrict"),
    check(
      "remediation_full_exam_items_explanation_steps_snapshot_json_check",
      sql`json_valid(${table.explanationStepsSnapshotJson}) AND json_type(${table.explanationStepsSnapshotJson})='array'`,
    ),
  ],
);

export const remediationFullExamSubmissions = sqliteTable(
  "remediation_full_exam_submissions",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    fullExamId: text("full_exam_id")
      .notNull()
      .references(() => remediationFullExams.id, { onDelete: "cascade" }),
    submittedAnswersJson: text("submitted_answers_json").notNull(),
    resultsJson: text("results_json").notNull(),
    earnedPointsX100: integer("earned_points_x100").notNull(),
    maxPointsX100: integer("max_points_x100").notNull(),
    scoreX100: integer("score_x100").notNull(),
    correctCount: integer("correct_count").notNull(),
    totalCount: integer("total_count").notNull(),
    allCorrect: integer("all_correct", { mode: "boolean" }).notNull(),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    nextCycleId: text("next_cycle_id").references(() => remediationCycles.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("remediation_full_exam_submissions_exam_uq").on(table.fullExamId),
    index("remediation_full_exam_submissions_session_idx").on(
      table.sessionId,
      table.createdAt,
    ),
  ],
);

export const productAttemptContexts = sqliteTable(
  "product_attempt_contexts",
  {
    attemptId: text("attempt_id")
      .primaryKey()
      .references(() => attempts.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    paperId: text("paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    analysisId: text("analysis_id")
      .notNull()
      .references(() => paperAnalyses.id, { onDelete: "cascade" }),
    studyPlanId: text("study_plan_id")
      .notNull()
      .references(() => studyPlans.id, { onDelete: "cascade" }),
    pathKey: text("path_key").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("product_attempt_contexts_plan_idx").on(
      table.sessionId,
      table.studyPlanId,
      table.createdAt,
    ),
    index("product_attempt_contexts_paper_idx").on(
      table.sessionId,
      table.paperId,
      table.createdAt,
    ),
  ],
);

export const rateLimitBuckets = sqliteTable(
  "rate_limit_buckets",
  {
    subjectHash: text("subject_hash").notNull(),
    action: text("action").notNull(),
    bucket: text("bucket").notNull(),
    requestCount: integer("request_count").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.subjectHash, table.action, table.bucket] }),
  ],
);

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").references(() => appSessions.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    outcome: text("outcome").notNull(),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [index("audit_session_created_idx").on(table.sessionId, table.createdAt)],
);

export const platformPublishers = sqliteTable(
  "platform_publishers",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    publisherType: text("publisher_type").notNull(),
    relationshipStatus: text("relationship_status").notNull(),
    description: text("description").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_publishers_slug_uq").on(table.slug),
    index("platform_publishers_type_status_idx").on(
      table.publisherType,
      table.status,
    ),
  ],
);

export const platformTracks = sqliteTable(
  "platform_tracks",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    status: text("status").notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("platform_tracks_name_uq").on(table.name)],
);

export const platformCategories = sqliteTable(
  "platform_categories",
  {
    id: text("id").primaryKey(),
    parentId: text("parent_id"),
    name: text("name").notNull(),
    description: text("description").notNull(),
    status: text("status").notNull().default("active"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_categories_parent_name_uq").on(table.parentId, table.name),
    index("platform_categories_parent_idx").on(table.parentId, table.sortOrder),
  ],
);

export const platformResources = sqliteTable(
  "platform_resources",
  {
    id: text("id").primaryKey(),
    publisherId: text("publisher_id")
      .notNull()
      .references(() => platformPublishers.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    resourceType: text("resource_type").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    region: text("region").notNull().default("全国通用"),
    examScope: text("exam_scope").notNull(),
    learningOutcome: text("learning_outcome").notNull(),
    prerequisites: text("prerequisites").notNull(),
    outlineJson: text("outline_json").notNull().default("[]"),
    tagsJson: text("tags_json").notNull().default("[]"),
    availability: text("availability").notNull().default("preview"),
    reviewStatus: text("review_status").notNull().default("draft"),
    accessPath: text("access_path"),
    version: text("version").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_resources_slug_uq").on(table.slug),
    index("platform_resources_discovery_idx").on(
      table.grade,
      table.track,
      table.subject,
      table.reviewStatus,
    ),
    index("platform_resources_publisher_idx").on(
      table.publisherId,
      table.reviewStatus,
    ),
  ],
);

export const platformResourceCategories = sqliteTable(
  "platform_resource_categories",
  {
    resourceId: text("resource_id").notNull().references(() => platformResources.id, { onDelete: "cascade" }),
    categoryId: text("category_id").notNull().references(() => platformCategories.id, { onDelete: "restrict" }),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.resourceId, table.categoryId] }),
    index("platform_resource_categories_category_idx").on(table.categoryId, table.resourceId),
  ],
);

export const platformBookmarks = sqliteTable(
  "platform_bookmarks",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => platformResources.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.resourceId] })],
);

export const platformLearningLists = sqliteTable(
  "platform_learning_lists",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("我的学习单"),
    isDefault: integer("is_default", { mode: "boolean" })
      .notNull()
      .default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_learning_lists_session_name_uq").on(
      table.sessionId,
      table.name,
    ),
    index("platform_learning_lists_session_idx").on(
      table.sessionId,
      table.isDefault,
    ),
  ],
);

export const platformLearningListItems = sqliteTable(
  "platform_learning_list_items",
  {
    listId: text("list_id")
      .notNull()
      .references(() => platformLearningLists.id, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => platformResources.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.listId, table.resourceId] }),
    index("platform_learning_list_items_order_idx").on(
      table.listId,
      table.position,
    ),
  ],
);

export const platformResourceProgress = sqliteTable(
  "platform_resource_progress",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => platformResources.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("in_progress"),
    lastOpenedAt: integer("last_opened_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.resourceId] }),
    index("platform_resource_progress_session_idx").on(
      table.sessionId,
      table.lastOpenedAt,
    ),
  ],
);

export const platformServiceRequests = sqliteTable(
  "platform_service_requests",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    requestType: text("request_type").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    region: text("region").notNull(),
    problemText: text("problem_text"),
    targetOutcome: text("target_outcome").notNull(),
    status: text("status").notNull().default("matched"),
    matchedResourceId: text("matched_resource_id").references(
      () => platformResources.id,
      { onDelete: "set null" },
    ),
    paperId: text("paper_id").references(() => paperCases.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("platform_service_requests_session_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
    index("platform_service_requests_match_idx").on(
      table.matchedResourceId,
      table.status,
    ),
  ],
);

export const platformServiceOrders = sqliteTable(
  "platform_service_orders",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    requestId: text("request_id")
      .notNull()
      .references(() => platformServiceRequests.id, { onDelete: "restrict" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => platformResources.id, { onDelete: "restrict" }),
    serviceMode: text("service_mode").notNull().default("self_guided"),
    status: text("status").notNull().default("active"),
    version: integer("version").notNull().default(1),
    currentCycle: integer("current_cycle").notNull().default(1),
    startedAt: integer("started_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_service_orders_request_uq").on(table.requestId),
    index("platform_service_orders_session_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
    index("platform_service_orders_resource_idx").on(
      table.resourceId,
      table.status,
    ),
  ],
);

export const platformServiceAttemptLinks = sqliteTable(
  "platform_service_attempt_links",
  {
    attemptId: text("attempt_id")
      .primaryKey()
      .references(() => attempts.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => platformServiceOrders.id, { onDelete: "restrict" }),
    cycleNo: integer("cycle_no").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("platform_service_attempt_links_order_cycle_idx").on(
      table.orderId,
      table.cycleNo,
      table.createdAt,
    ),
    index("platform_service_attempt_links_session_idx").on(
      table.sessionId,
      table.createdAt,
    ),
  ],
);

export const platformServiceOutcomes = sqliteTable(
  "platform_service_outcomes",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => platformServiceOrders.id, { onDelete: "restrict" }),
    cycleNo: integer("cycle_no").notNull(),
    policyVersion: text("policy_version").notNull(),
    paperId: text("paper_id").references(() => paperCases.id, {
      onDelete: "set null",
    }),
    analysisId: text("analysis_id").references(() => paperAnalyses.id, {
      onDelete: "set null",
    }),
    studyPlanId: text("study_plan_id").references(() => studyPlans.id, {
      onDelete: "set null",
    }),
    retestAttemptId: text("retest_attempt_id").references(() => attempts.id, {
      onDelete: "set null",
    }),
    planItemTotal: integer("plan_item_total").notNull(),
    planItemCompleted: integer("plan_item_completed").notNull(),
    result: text("result").notNull(),
    summary: text("summary").notNull(),
    status: text("status").notNull().default("pending_acceptance"),
    syncedAt: integer("synced_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    acceptedAt: integer("accepted_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("platform_service_outcomes_order_cycle_uq").on(
      table.orderId,
      table.cycleNo,
    ),
    index("platform_service_outcomes_session_idx").on(
      table.sessionId,
      table.status,
      table.updatedAt,
    ),
    index("platform_service_outcomes_plan_idx").on(table.studyPlanId),
  ],
);

export const platformServiceFeedback = sqliteTable(
  "platform_service_feedback",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => platformServiceOrders.id, { onDelete: "restrict" }),
    outcomeId: text("outcome_id").references(() => platformServiceOutcomes.id, {
      onDelete: "set null",
    }),
    feedbackType: text("feedback_type").notNull(),
    rating: integer("rating"),
    comment: text("comment"),
    status: text("status").notNull().default("recorded"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("platform_service_feedback_order_idx").on(
      table.orderId,
      table.createdAt,
    ),
    index("platform_service_feedback_session_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
  ],
);

// Foundational examination corpus. Every record belongs to exactly one logical
// partition (one province or the national corpus); cross-region applicability
// is represented separately so national documents are never duplicated.
export const examDataPartitions = sqliteTable(
  "exam_data_partitions",
  {
    id: text("id").primaryKey(),
    scopeType: text("scope_type").notNull(),
    regionCode: text("region_code").notNull(),
    name: text("name").notNull(),
    storagePrefix: text("storage_prefix").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_data_partitions_region_uq").on(table.regionCode),
    uniqueIndex("exam_data_partitions_storage_uq").on(table.storagePrefix),
    index("exam_data_partitions_scope_idx").on(table.scopeType, table.status),
  ],
);

export const examAuthorities = sqliteTable(
  "exam_authorities",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    authorityType: text("authority_type").notNull(),
    officialDomain: text("official_domain").notNull(),
    regionCode: text("region_code"),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_authorities_domain_name_uq").on(table.officialDomain, table.name),
    index("exam_authorities_region_type_idx").on(table.regionCode, table.authorityType),
  ],
);

export const examPrograms = sqliteTable(
  "exam_programs",
  {
    id: text("id").primaryKey(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    name: text("name").notNull(),
    organizerAuthorityId: text("organizer_authority_id").references(() => examAuthorities.id, { onDelete: "set null" }),
    scopeType: text("scope_type").notNull(),
    level: text("level").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_programs_track_subject_name_uq").on(table.track, table.subject, table.name),
    index("exam_programs_discovery_idx").on(table.track, table.subject, table.status),
  ],
);

export const examInstitutions = sqliteTable(
  "exam_institutions",
  {
    id: text("id").primaryKey(),
    institutionCode: text("institution_code").notNull(),
    name: text("name").notNull(),
    officialDomain: text("official_domain").notNull(),
    strongPlanDirectoryUrl: text("strong_plan_directory_url").notNull(),
    homePartitionId: text("home_partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    strongPlanStatus: text("strong_plan_status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_institutions_code_uq").on(table.institutionCode),
    uniqueIndex("exam_institutions_domain_name_uq").on(table.officialDomain, table.name),
    index("exam_institutions_partition_idx").on(table.homePartitionId, table.strongPlanStatus),
  ],
);

export const examProgramInstitutions = sqliteTable(
  "exam_program_institutions",
  {
    programId: text("program_id").notNull().references(() => examPrograms.id, { onDelete: "cascade" }),
    institutionId: text("institution_id").notNull().references(() => examInstitutions.id, { onDelete: "cascade" }),
    yearFrom: integer("year_from").notNull(),
    yearTo: integer("year_to"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.programId, table.institutionId, table.yearFrom] }),
    index("exam_program_institutions_institution_idx").on(table.institutionId, table.yearFrom),
  ],
);

export const examInstitutionProvinceStandards = sqliteTable(
  "exam_institution_province_standards",
  {
    id: text("id").primaryKey(),
    institutionId: text("institution_id").notNull().references(() => examInstitutions.id, { onDelete: "cascade" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    standardType: text("standard_type").notNull(),
    subjectGroup: text("subject_group").notNull().default("all"),
    valueJson: text("value_json").notNull(),
    sourceDocumentId: text("source_document_id").references(() => examSourceDocuments.id, { onDelete: "set null" }),
    reviewStatus: text("review_status").notNull().default("discovered"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_institution_province_standard_uq").on(
      table.institutionId, table.partitionId, table.examYear, table.standardType, table.subjectGroup,
    ),
    index("exam_institution_province_standard_region_idx").on(table.partitionId, table.examYear, table.standardType),
  ],
);

export const examCycles = sqliteTable(
  "exam_cycles",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => examPrograms.id, { onDelete: "cascade" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    stage: text("stage").notNull().default("main"),
    variant: text("variant").notNull().default("default"),
    status: text("status").notNull().default("collecting"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_cycles_identity_uq").on(table.programId, table.partitionId, table.examYear, table.stage, table.variant),
    index("exam_cycles_partition_year_idx").on(table.partitionId, table.examYear, table.status),
  ],
);

export const examSourceDocuments = sqliteTable(
  "exam_source_documents",
  {
    id: text("id").primaryKey(),
    cycleId: text("cycle_id").references(() => examCycles.id, { onDelete: "set null" }),
    programId: text("program_id").references(() => examPrograms.id, { onDelete: "set null" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    authorityId: text("authority_id").references(() => examAuthorities.id, { onDelete: "set null" }),
    documentType: text("document_type").notNull(),
    title: text("title").notNull(),
    sourceUrl: text("source_url").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    publishedAt: text("published_at"),
    retrievedAt: integer("retrieved_at", { mode: "timestamp" }),
    mimeType: text("mime_type"),
    sha256: text("sha256"),
    objectKey: text("object_key"),
    provenanceLevel: text("provenance_level").notNull(),
    rightsStatus: text("rights_status").notNull().default("link_only"),
    confidentialityStatus: text("confidentiality_status").notNull().default("public"),
    reviewStatus: text("review_status").notNull().default("discovered"),
    availabilityStatus: text("availability_status").notNull().default("public"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_source_documents_canonical_uq").on(table.canonicalUrl),
    uniqueIndex("exam_source_documents_object_key_uq").on(table.objectKey),
    index("exam_source_documents_partition_type_idx").on(table.partitionId, table.documentType, table.reviewStatus),
    index("exam_source_documents_cycle_type_idx").on(table.cycleId, table.documentType),
    index("exam_source_documents_program_type_idx").on(table.programId, table.documentType, table.reviewStatus),
    index("exam_source_documents_sha_idx").on(table.sha256),
  ],
);

export const examSourceAssets = sqliteTable(
  "exam_source_assets",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull().references(() => examSourceDocuments.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    storageProvider: text("storage_provider").notNull().default("local_private_archive"),
    objectKey: text("object_key").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    retrievedAt: integer("retrieved_at", { mode: "timestamp" }).notNull(),
    validationStatus: text("validation_status").notNull().default("verified"),
    extractionStatus: text("extraction_status").notNull().default("not_attempted"),
    extractedTextKey: text("extracted_text_key"),
    extractedTextSha256: text("extracted_text_sha256"),
    extractedTextChars: integer("extracted_text_chars"),
    pageCount: integer("page_count"),
    archiveEntryCount: integer("archive_entry_count"),
    archiveIndexKey: text("archive_index_key"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_source_assets_document_hash_uq").on(table.documentId, table.sha256),
    uniqueIndex("exam_source_assets_object_key_uq").on(table.objectKey),
    index("exam_source_assets_document_idx").on(table.documentId, table.validationStatus),
    index("exam_source_assets_hash_idx").on(table.sha256),
  ],
);

export const examPaperFamilies = sqliteTable(
  "exam_paper_families",
  {
    id: text("id").primaryKey(),
    officialName: text("official_name").notNull(),
    curriculumVersion: text("curriculum_version").notNull(),
    validFrom: integer("valid_from").notNull(),
    validTo: integer("valid_to"),
    authorityId: text("authority_id").references(() => examAuthorities.id, { onDelete: "set null" }),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("exam_paper_families_name_period_uq").on(table.officialName, table.validFrom)],
);

export const examPaperAssignments = sqliteTable(
  "exam_paper_assignments",
  {
    familyId: text("family_id").notNull().references(() => examPaperFamilies.id, { onDelete: "cascade" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull(),
    sourceDocumentId: text("source_document_id").references(() => examSourceDocuments.id, { onDelete: "set null" }),
    verificationStatus: text("verification_status").notNull().default("discovered"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.familyId, table.partitionId, table.examYear, table.subject] }),
    index("exam_paper_assignments_region_year_idx").on(table.partitionId, table.examYear, table.subject),
  ],
);

export const examDocumentRegions = sqliteTable(
  "exam_document_regions",
  {
    documentId: text("document_id").notNull().references(() => examSourceDocuments.id, { onDelete: "cascade" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    applicability: text("applicability").notNull().default("applies"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.partitionId] }),
    index("exam_document_regions_partition_idx").on(table.partitionId, table.applicability),
  ],
);

export const examDocumentCycles = sqliteTable(
  "exam_document_cycles",
  {
    documentId: text("document_id").notNull().references(() => examSourceDocuments.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id").notNull().references(() => examCycles.id, { onDelete: "cascade" }),
    applicability: text("applicability").notNull().default("applies"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.cycleId] }),
    index("exam_document_cycles_cycle_idx").on(table.cycleId, table.applicability),
  ],
);

export const examDocumentRelations = sqliteTable(
  "exam_document_relations",
  {
    fromDocumentId: text("from_document_id").notNull().references(() => examSourceDocuments.id, { onDelete: "cascade" }),
    toDocumentId: text("to_document_id").notNull().references(() => examSourceDocuments.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.fromDocumentId, table.toDocumentId, table.relationType] }),
    index("exam_document_relations_to_idx").on(table.toDocumentId, table.relationType),
  ],
);

export const examAcquisitionRuns = sqliteTable(
  "exam_acquisition_runs",
  {
    id: text("id").primaryKey(),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    track: text("track").notNull(),
    yearFrom: integer("year_from").notNull(),
    yearTo: integer("year_to").notNull(),
    status: text("status").notNull().default("planned"),
    discoveredCount: integer("discovered_count").notNull().default(0),
    verifiedCount: integer("verified_count").notNull().default(0),
    missingJson: text("missing_json").notNull().default("[]"),
    startedAt: integer("started_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("exam_acquisition_runs_partition_track_idx").on(table.partitionId, table.track, table.status)],
);

export const examIngestionJobRuns = sqliteTable(
  "exam_ingestion_job_runs",
  {
    id: text("id").primaryKey(),
    jobName: text("job_name").notNull(),
    triggerType: text("trigger_type").notNull().default("manual"),
    windowYearFrom: integer("window_year_from").notNull(),
    windowYearTo: integer("window_year_to").notNull(),
    manifestDigest: text("manifest_digest").notNull(),
    sourceRecordCount: integer("source_record_count").notNull().default(0),
    status: text("status").notNull().default("running"),
    summaryJson: text("summary_json").notNull().default("{}"),
    errorJson: text("error_json"),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("exam_ingestion_job_runs_status_idx").on(table.status, table.startedAt),
    index("exam_ingestion_job_runs_digest_idx").on(table.manifestDigest, table.startedAt),
  ],
);

export const examAcquisitionRecords = sqliteTable(
  "exam_acquisition_records",
  {
    id: text("id").primaryKey(),
    manifestName: text("manifest_name").notNull(),
    sourceRecordHash: text("source_record_hash").notNull(),
    sourceDocumentId: text("source_document_id").references(() => examSourceDocuments.id, { onDelete: "set null" }),
    programId: text("program_id").references(() => examPrograms.id, { onDelete: "set null" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    institutionId: text("institution_id").references(() => examInstitutions.id, { onDelete: "set null" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull(),
    stage: text("stage").notNull(),
    artifactType: text("artifact_type").notNull(),
    title: text("title").notNull(),
    publisher: text("publisher").notNull(),
    sourceUrl: text("source_url").notNull(),
    downloadUrl: text("download_url"),
    publishedAt: text("published_at"),
    retrievedAt: integer("retrieved_at", { mode: "timestamp" }),
    accessStatus: text("access_status").notNull(),
    rightsStatus: text("rights_status").notNull(),
    provenanceLevel: text("provenance_level").notNull(),
    collectionStatus: text("collection_status").notNull(),
    missingReason: text("missing_reason"),
    notes: text("notes"),
    paperFamily: text("paper_family"),
    crossCheckJson: text("cross_check_json").notNull().default("[]"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_acquisition_records_manifest_id_uq").on(table.manifestName, table.id),
    index("exam_acquisition_records_status_idx").on(table.collectionStatus, table.examYear, table.artifactType),
    index("exam_acquisition_records_partition_idx").on(table.partitionId, table.examYear, table.subject),
    index("exam_acquisition_records_program_idx").on(table.programId, table.examYear, table.collectionStatus),
  ],
);

export const examAcquisitionRecordVersions = sqliteTable(
  "exam_acquisition_record_versions",
  {
    id: text("id").primaryKey(),
    recordId: text("record_id")
      .notNull()
      .references(() => examAcquisitionRecords.id, { onDelete: "restrict" }),
    ingestionRunId: text("ingestion_run_id")
      .notNull()
      .references(() => examIngestionJobRuns.id, { onDelete: "restrict" }),
    manifestName: text("manifest_name").notNull(),
    sourceRecordHash: text("source_record_hash").notNull(),
    collectionStatus: text("collection_status").notNull(),
    snapshotJson: text("snapshot_json").notNull(),
    observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("exam_acquisition_record_versions_hash_uq").on(table.recordId, table.sourceRecordHash),
    index("exam_acquisition_record_versions_run_idx").on(table.ingestionRunId, table.recordId),
    index("exam_acquisition_record_versions_status_idx").on(table.collectionStatus, table.observedAt),
  ],
);

export const examAcquisitionRecordAssets = sqliteTable(
  "exam_acquisition_record_assets",
  {
    recordId: text("record_id").notNull().references(() => examAcquisitionRecords.id, { onDelete: "cascade" }),
    assetId: text("asset_id").notNull().references(() => examSourceAssets.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.recordId, table.assetId] }),
    index("exam_acquisition_record_assets_asset_idx").on(table.assetId),
  ],
);

export const examExpectedArtifacts = sqliteTable(
  "exam_expected_artifacts",
  {
    id: text("id").primaryKey(),
    acquisitionRunId: text("acquisition_run_id").notNull().references(() => examAcquisitionRuns.id, { onDelete: "cascade" }),
    programId: text("program_id").notNull().references(() => examPrograms.id, { onDelete: "cascade" }),
    institutionId: text("institution_id").references(() => examInstitutions.id, { onDelete: "cascade" }),
    partitionId: text("partition_id").notNull().references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull(),
    stage: text("stage").notNull().default("main"),
    artifactType: text("artifact_type").notNull(),
    collectionStatus: text("collection_status").notNull().default("expected"),
    documentId: text("document_id").references(() => examSourceDocuments.id, { onDelete: "set null" }),
    reasonCode: text("reason_code"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("exam_expected_artifacts_identity_uq").on(
      table.programId, table.partitionId, table.examYear, table.institutionId, table.subject, table.stage, table.artifactType,
    ),
    uniqueIndex("exam_expected_artifacts_identity_without_institution_uq")
      .on(table.programId, table.partitionId, table.examYear, table.subject, table.stage, table.artifactType)
      .where(sql`${table.institutionId} IS NULL`),
    index("exam_expected_artifacts_coverage_idx").on(table.partitionId, table.examYear, table.collectionStatus),
    index("exam_expected_artifacts_run_idx").on(table.acquisitionRunId, table.collectionStatus),
  ],
);

// External teaching-content evidence lives in its own governed staging domain.
// It can be promoted into platformResources/contentUnits after rights, privacy,
// topic, and academic review, but public links are never treated as owned copy.
export const methodologySourceRegistry = sqliteTable(
  "methodology_source_registry",
  {
    id: text("id").primaryKey(),
    platform: text("platform").notNull(),
    name: text("name").notNull(),
    sourceType: text("source_type").notNull(),
    baseUrl: text("base_url").notNull(),
    acquisitionMode: text("acquisition_mode").notNull(),
    authorizationStatus: text("authorization_status").notNull(),
    termsUrl: text("terms_url"),
    status: text("status").notNull().default("active"),
    firstCheckedAt: integer("first_checked_at", { mode: "timestamp" }),
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("methodology_source_registry_platform_name_uq").on(
      table.platform,
      table.name,
    ),
    index("methodology_source_registry_status_idx").on(
      table.status,
      table.authorizationStatus,
    ),
  ],
);

export const methodologyCreators = sqliteTable(
  "methodology_creators",
  {
    id: text("id").primaryKey(),
    sourceRegistryId: text("source_registry_id")
      .notNull()
      .references(() => methodologySourceRegistry.id, { onDelete: "restrict" }),
    externalCreatorId: text("external_creator_id").notNull(),
    displayName: text("display_name").notNull(),
    profileUrl: text("profile_url"),
    publicCredentialsJson: text("public_credentials_json").notNull().default("[]"),
    subjectsJson: text("subjects_json").notNull().default("[]"),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    status: text("status").notNull().default("active"),
    sourceRecordHash: text("source_record_hash").notNull(),
    firstSeenAt: integer("first_seen_at", { mode: "timestamp" }).notNull(),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("methodology_creators_source_external_uq").on(
      table.sourceRegistryId,
      table.externalCreatorId,
    ),
    index("methodology_creators_name_status_idx").on(
      table.displayName,
      table.status,
    ),
  ],
);

export const methodologyIngestionRuns = sqliteTable(
  "methodology_ingestion_runs",
  {
    id: text("id").primaryKey(),
    jobName: text("job_name").notNull(),
    triggerType: text("trigger_type").notNull().default("manual"),
    windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
    windowEnd: integer("window_end", { mode: "timestamp" }).notNull(),
    matrixVersion: text("matrix_version").notNull(),
    sourceRegistryVersion: text("source_registry_version").notNull(),
    manifestDigest: text("manifest_digest").notNull(),
    sourceRecordCount: integer("source_record_count").notNull().default(0),
    status: text("status").notNull().default("running"),
    summaryJson: text("summary_json").notNull().default("{}"),
    errorJson: text("error_json"),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("methodology_ingestion_runs_status_idx").on(
      table.status,
      table.startedAt,
    ),
    index("methodology_ingestion_runs_digest_idx").on(
      table.manifestDigest,
      table.startedAt,
    ),
  ],
);

export const methodologyTopics = sqliteTable(
  "methodology_topics",
  {
    id: text("id").primaryKey(),
    parentId: text("parent_id"),
    knowledgeNodeId: text("knowledge_node_id").references(
      () => knowledgeNodes.id,
      { onDelete: "set null" },
    ),
    subject: text("subject").notNull(),
    grade: text("grade").notNull(),
    track: text("track").notNull().default("gaokao"),
    title: text("title").notNull(),
    topicLevel: text("topic_level").notNull(),
    routeOrder: integer("route_order").notNull().default(0),
    queryTermsJson: text("query_terms_json").notNull().default("[]"),
    curationStatus: text("curation_status").notNull().default("generated_candidate"),
    status: text("status").notNull().default("active"),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("methodology_topics_route_idx").on(
      table.subject,
      table.grade,
      table.track,
      table.topicLevel,
      table.routeOrder,
    ),
    index("methodology_topics_parent_idx").on(table.parentId, table.routeOrder),
    index("methodology_topics_knowledge_node_idx").on(table.knowledgeNodeId),
  ],
);

export const methodologyContentItems = sqliteTable(
  "methodology_content_items",
  {
    id: text("id").primaryKey(),
    sourceRegistryId: text("source_registry_id")
      .notNull()
      .references(() => methodologySourceRegistry.id, { onDelete: "restrict" }),
    creatorId: text("creator_id").references(() => methodologyCreators.id, {
      onDelete: "restrict",
    }),
    promotedResourceId: text("promoted_resource_id").references(
      () => platformResources.id,
      { onDelete: "set null" },
    ),
    approvedContentUnitId: text("approved_content_unit_id").references(
      () => contentUnits.id,
      { onDelete: "set null" },
    ),
    platform: text("platform").notNull(),
    nativeContentId: text("native_content_id"),
    contentType: text("content_type").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    publishedAt: integer("published_at", { mode: "timestamp" }),
    datePrecision: text("date_precision").notNull().default("unknown"),
    durationSeconds: integer("duration_seconds"),
    language: text("language").notNull().default("zh-CN"),
    rightsClass: text("rights_class").notNull().default("link_only"),
    rightsPermissionsJson: text("rights_permissions_json").notNull().default("[\"link\"]"),
    privacyClass: text("privacy_class").notNull().default("public_creator_metadata_only"),
    accessStatus: text("access_status").notNull(),
    metadataReviewStatus: text("metadata_review_status").notNull().default("candidate"),
    contentReviewStatus: text("content_review_status").notNull().default("not_reviewed"),
    recommendationStatus: text("recommendation_status").notNull().default("pending_review"),
    currentMetadataHash: text("current_metadata_hash").notNull(),
    firstSeenAt: integer("first_seen_at", { mode: "timestamp" }).notNull(),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("methodology_content_items_source_native_uq").on(
      table.sourceRegistryId,
      table.nativeContentId,
    ),
    uniqueIndex("methodology_content_items_canonical_url_uq").on(
      table.canonicalUrl,
    ),
    index("methodology_content_items_discovery_idx").on(
      table.platform,
      table.contentType,
      table.metadataReviewStatus,
      table.publishedAt,
    ),
    index("methodology_content_items_creator_idx").on(
      table.creatorId,
      table.publishedAt,
    ),
  ],
);

export const methodologyContentObservations = sqliteTable(
  "methodology_content_observations",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    ingestionRunId: text("ingestion_run_id")
      .notNull()
      .references(() => methodologyIngestionRuns.id, { onDelete: "restrict" }),
    metadataHash: text("metadata_hash").notNull(),
    availabilityStatus: text("availability_status").notNull(),
    rightsClass: text("rights_class").notNull(),
    snapshotJson: text("snapshot_json").notNull(),
    observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_content_observations_hash_uq").on(
      table.contentId,
      table.metadataHash,
    ),
    index("methodology_content_observations_run_idx").on(
      table.ingestionRunId,
      table.contentId,
    ),
    index("methodology_content_observations_seen_idx").on(
      table.contentId,
      table.observedAt,
    ),
  ],
);

export const methodologyContentTopicLinks = sqliteTable(
  "methodology_content_topic_links",
  {
    observationId: text("observation_id")
      .notNull()
      .references(() => methodologyContentObservations.id, {
        onDelete: "restrict",
      }),
    topicId: text("topic_id")
      .notNull()
      .references(() => methodologyTopics.id, { onDelete: "restrict" }),
    relationType: text("relation_type").notNull().default("teaches"),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    mappingSource: text("mapping_source").notNull(),
    evidenceSummary: text("evidence_summary").notNull(),
    reviewStatus: text("review_status").notNull().default("candidate"),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.observationId, table.topicId, table.relationType] }),
    index("methodology_content_topic_links_topic_idx").on(
      table.topicId,
      table.reviewStatus,
    ),
  ],
);

export const methodologyMethods = sqliteTable(
  "methodology_methods",
  {
    id: text("id").primaryKey(),
    methodKey: text("method_key").notNull(),
    category: text("category").notNull(),
    subject: text("subject").notNull().default("all"),
    name: text("name").notNull(),
    summary: text("summary").notNull(),
    stepsJson: text("steps_json").notNull().default("[]"),
    pitfallsJson: text("pitfalls_json").notNull().default("[]"),
    applicabilityJson: text("applicability_json").notNull().default("{}"),
    rubricJson: text("rubric_json").notNull().default("{}"),
    status: text("status").notNull().default("candidate"),
    version: text("version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("methodology_methods_key_uq").on(table.methodKey),
    index("methodology_methods_category_subject_idx").on(
      table.category,
      table.subject,
      table.status,
    ),
  ],
);

export const methodologyContentMethodLinks = sqliteTable(
  "methodology_content_method_links",
  {
    observationId: text("observation_id")
      .notNull()
      .references(() => methodologyContentObservations.id, {
        onDelete: "restrict",
      }),
    methodId: text("method_id")
      .notNull()
      .references(() => methodologyMethods.id, { onDelete: "restrict" }),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    evidenceSummary: text("evidence_summary").notNull(),
    reviewStatus: text("review_status").notNull().default("candidate"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.observationId, table.methodId] }),
    index("methodology_content_method_links_method_idx").on(
      table.methodId,
      table.reviewStatus,
    ),
  ],
);

export const methodologyMetricSnapshots = sqliteTable(
  "methodology_metric_snapshots",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    ingestionRunId: text("ingestion_run_id")
      .notNull()
      .references(() => methodologyIngestionRuns.id, { onDelete: "restrict" }),
    observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),
    viewCount: integer("view_count"),
    likeCount: integer("like_count"),
    favoriteCount: integer("favorite_count"),
    commentCount: integer("comment_count"),
    shareCount: integer("share_count"),
    coinCount: integer("coin_count"),
    danmakuCount: integer("danmaku_count"),
    feedbackSampleSize: integer("feedback_sample_size"),
    helpfulnessCount: integer("helpfulness_count"),
    clarityCount: integer("clarity_count"),
    transferCount: integer("transfer_count"),
    confusionCount: integer("confusion_count"),
    feedbackEvidenceJson: text("feedback_evidence_json").notNull().default("{}"),
    sourceSurface: text("source_surface").notNull(),
    metadataHash: text("metadata_hash").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_metric_snapshots_content_run_surface_uq").on(
      table.contentId,
      table.ingestionRunId,
      table.sourceSurface,
    ),
    index("methodology_metric_snapshots_content_seen_idx").on(
      table.contentId,
      table.observedAt,
    ),
  ],
);

export const methodologyQualityAssessments = sqliteTable(
  "methodology_quality_assessments",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    observationId: text("observation_id")
      .notNull()
      .references(() => methodologyContentObservations.id, {
        onDelete: "restrict",
      }),
    metricSnapshotId: text("metric_snapshot_id").references(
      () => methodologyMetricSnapshots.id,
      { onDelete: "restrict" },
    ),
    assessmentVersion: text("assessment_version").notNull(),
    cohortKey: text("cohort_key").notNull(),
    popularityScoreBps: integer("popularity_score_bps").notNull().default(0),
    feedbackScoreBps: integer("feedback_score_bps").notNull().default(0),
    academicScoreBps: integer("academic_score_bps").notNull().default(0),
    methodologyScoreBps: integer("methodology_score_bps").notNull().default(0),
    recencyScoreBps: integer("recency_score_bps").notNull().default(0),
    evidenceConfidenceBps: integer("evidence_confidence_bps").notNull().default(0),
    riskPenaltyBps: integer("risk_penalty_bps").notNull().default(0),
    totalScoreBps: integer("total_score_bps").notNull().default(0),
    ratingTier: text("rating_tier").notNull().default("pending_review"),
    reviewerType: text("reviewer_type").notNull(),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    rationaleJson: text("rationale_json").notNull().default("{}"),
    assessedAt: integer("assessed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("methodology_quality_assessments_content_idx").on(
      table.contentId,
      table.assessedAt,
    ),
    index("methodology_quality_assessments_tier_idx").on(
      table.ratingTier,
      table.reviewStatus,
      table.totalScoreBps,
    ),
  ],
);

export const methodologyQueryCells = sqliteTable(
  "methodology_query_cells",
  {
    id: text("id").primaryKey(),
    matrixVersion: text("matrix_version").notNull(),
    topicId: text("topic_id")
      .notNull()
      .references(() => methodologyTopics.id, { onDelete: "restrict" }),
    sourceRegistryId: text("source_registry_id")
      .notNull()
      .references(() => methodologySourceRegistry.id, { onDelete: "restrict" }),
    intent: text("intent").notNull(),
    windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
    windowEnd: integer("window_end", { mode: "timestamp" }).notNull(),
    queryText: text("query_text").notNull(),
    applicabilityStatus: text("applicability_status").notNull().default("applicable"),
    notApplicableReason: text("not_applicable_reason"),
    requiredDepth: integer("required_depth").notNull().default(1),
    status: text("status").notNull().default("expected"),
    nextCheckAt: integer("next_check_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("methodology_query_cells_identity_uq").on(
      table.matrixVersion,
      table.topicId,
      table.sourceRegistryId,
      table.intent,
    ),
    index("methodology_query_cells_coverage_idx").on(
      table.sourceRegistryId,
      table.status,
      table.nextCheckAt,
    ),
  ],
);

export const methodologyQueryExecutions = sqliteTable(
  "methodology_query_executions",
  {
    id: text("id").primaryKey(),
    queryCellId: text("query_cell_id")
      .notNull()
      .references(() => methodologyQueryCells.id, { onDelete: "restrict" }),
    ingestionRunId: text("ingestion_run_id")
      .notNull()
      .references(() => methodologyIngestionRuns.id, { onDelete: "restrict" }),
    executedAt: integer("executed_at", { mode: "timestamp" }).notNull(),
    status: text("status").notNull(),
    resultsSeen: integer("results_seen").notNull().default(0),
    candidatesNew: integer("candidates_new").notNull().default(0),
    depthReached: integer("depth_reached").notNull().default(0),
    cursorExhausted: integer("cursor_exhausted", { mode: "boolean" })
      .notNull()
      .default(false),
    coverageStatus: text("coverage_status").notNull(),
    gapCode: text("gap_code"),
    errorSummary: text("error_summary"),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_query_executions_cell_run_uq").on(
      table.queryCellId,
      table.ingestionRunId,
    ),
    index("methodology_query_executions_coverage_idx").on(
      table.coverageStatus,
      table.executedAt,
    ),
    index("methodology_query_executions_run_idx").on(
      table.ingestionRunId,
      table.status,
    ),
  ],
);

// Daily availability checks and tag-review decisions are immutable events.
// Current state must be derived from the latest event; prior checks and
// decisions are retained so a replay never erases audit history.
export const methodologyContentCheckEvents = sqliteTable(
  "methodology_content_check_events",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    ingestionRunId: text("ingestion_run_id")
      .notNull()
      .references(() => methodologyIngestionRuns.id, { onDelete: "restrict" }),
    checkedAt: integer("checked_at", { mode: "timestamp" }).notNull(),
    availabilityStatus: text("availability_status").notNull(),
    sourceSurface: text("source_surface").notNull(),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_content_check_events_identity_uq").on(
      table.contentId,
      table.ingestionRunId,
      table.checkedAt,
      table.sourceSurface,
    ),
    index("methodology_content_check_events_content_checked_idx").on(
      table.contentId,
      table.checkedAt,
    ),
    index("methodology_content_check_events_run_status_idx").on(
      table.ingestionRunId,
      table.availabilityStatus,
      table.checkedAt,
    ),
    check(
      "methodology_content_check_events_availability_ck",
      sql`${table.availabilityStatus} IN ('available','unavailable','restricted','not_found','unknown','error')`,
    ),
    check(
      "methodology_content_check_events_surface_ck",
      sql`length(trim(${table.sourceSurface})) > 0`,
    ),
    check(
      "methodology_content_check_events_evidence_json_ck",
      sql`json_valid(${table.evidenceJson})`,
    ),
  ],
);

export const methodologyTopicLinkReviewEvents = sqliteTable(
  "methodology_topic_link_review_events",
  {
    id: text("id").primaryKey(),
    observationId: text("observation_id").notNull(),
    topicId: text("topic_id").notNull(),
    relationType: text("relation_type").notNull().default("teaches"),
    decision: text("decision").notNull(),
    reviewerType: text("reviewer_type").notNull(),
    rationaleJson: text("rationale_json").notNull().default("{}"),
    decidedAt: integer("decided_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.observationId, table.topicId, table.relationType],
      foreignColumns: [
        methodologyContentTopicLinks.observationId,
        methodologyContentTopicLinks.topicId,
        methodologyContentTopicLinks.relationType,
      ],
    }).onDelete("restrict"),
    uniqueIndex("methodology_topic_link_review_events_identity_uq").on(
      table.observationId,
      table.topicId,
      table.relationType,
      table.decidedAt,
      table.reviewerType,
    ),
    index("methodology_topic_link_review_events_link_time_idx").on(
      table.observationId,
      table.topicId,
      table.relationType,
      table.decidedAt,
    ),
    index("methodology_topic_link_review_events_decision_idx").on(
      table.topicId,
      table.decision,
      table.decidedAt,
    ),
    check(
      "methodology_topic_link_review_events_decision_ck",
      sql`${table.decision} IN ('candidate','approved','rejected')`,
    ),
    check(
      "methodology_topic_link_review_events_reviewer_ck",
      sql`${table.reviewerType} IN ('system','model','teacher','academic_reviewer','editor','admin')`,
    ),
    check(
      "methodology_topic_link_review_events_rationale_json_ck",
      sql`json_valid(${table.rationaleJson})`,
    ),
  ],
);

export const methodologyMethodLinkReviewEvents = sqliteTable(
  "methodology_method_link_review_events",
  {
    id: text("id").primaryKey(),
    observationId: text("observation_id").notNull(),
    methodId: text("method_id").notNull(),
    decision: text("decision").notNull(),
    reviewerType: text("reviewer_type").notNull(),
    rationaleJson: text("rationale_json").notNull().default("{}"),
    decidedAt: integer("decided_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.observationId, table.methodId],
      foreignColumns: [
        methodologyContentMethodLinks.observationId,
        methodologyContentMethodLinks.methodId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("methodology_method_link_review_events_identity_uq").on(
      table.observationId,
      table.methodId,
      table.decidedAt,
      table.reviewerType,
    ),
    index("methodology_method_link_review_events_link_time_idx").on(
      table.observationId,
      table.methodId,
      table.decidedAt,
    ),
    index("methodology_method_link_review_events_decision_idx").on(
      table.methodId,
      table.decision,
      table.decidedAt,
    ),
    check(
      "methodology_method_link_review_events_decision_ck",
      sql`${table.decision} IN ('candidate','approved','rejected')`,
    ),
    check(
      "methodology_method_link_review_events_reviewer_ck",
      sql`${table.reviewerType} IN ('system','model','teacher','academic_reviewer','editor','admin')`,
    ),
    check(
      "methodology_method_link_review_events_rationale_json_ck",
      sql`json_valid(${table.rationaleJson})`,
    ),
  ],
);

// User-supplied teacher names are immutable priority directives. Public
// identity resolution and Gaokao stage labels are separate append-only events,
// so later corrections never erase the exact name or an earlier decision.
export const methodologyTeacherPriorityEvents = sqliteTable(
  "methodology_teacher_priority_events",
  {
    id: text("id").primaryKey(),
    subject: text("subject").notNull(),
    suppliedName: text("supplied_name").notNull(),
    track: text("track").notNull().default("gaokao"),
    priorityLevel: text("priority_level").notNull().default("highest"),
    prioritySource: text("priority_source").notNull(),
    instructionScopeJson: text("instruction_scope_json").notNull().default("{}"),
    instructedAt: integer("instructed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_teacher_priority_events_directive_uq").on(
      table.prioritySource,
      table.subject,
      table.suppliedName,
      table.instructedAt,
    ),
    index("methodology_teacher_priority_events_queue_idx").on(
      table.priorityLevel,
      table.track,
      table.subject,
      table.instructedAt,
    ),
    index("methodology_teacher_priority_events_name_idx").on(
      table.suppliedName,
      table.subject,
      table.instructedAt,
    ),
    check(
      "methodology_teacher_priority_events_subject_ck",
      sql`${table.subject} IN ('math','chinese','english','physics','chemistry','biology','history','geography','politics','informatics')`,
    ),
    check(
      "methodology_teacher_priority_events_name_ck",
      sql`length(trim(${table.suppliedName})) > 0`,
    ),
    check(
      "methodology_teacher_priority_events_track_ck",
      sql`${table.track} IN ('gaokao','qiangji','competition')`,
    ),
    check(
      "methodology_teacher_priority_events_level_ck",
      sql`${table.priorityLevel} IN ('highest','high','normal')`,
    ),
    check(
      "methodology_teacher_priority_events_source_ck",
      sql`length(trim(${table.prioritySource})) > 0`,
    ),
    check(
      "methodology_teacher_priority_events_scope_json_ck",
      sql`json_valid(${table.instructionScopeJson})`,
    ),
  ],
);

export const methodologyTeacherIdentityEvents = sqliteTable(
  "methodology_teacher_identity_events",
  {
    id: text("id").primaryKey(),
    teacherPriorityEventId: text("teacher_priority_event_id")
      .notNull()
      .references(() => methodologyTeacherPriorityEvents.id, {
        onDelete: "restrict",
      }),
    sourceRegistryId: text("source_registry_id").references(
      () => methodologySourceRegistry.id,
      { onDelete: "restrict" },
    ),
    creatorId: text("creator_id").references(() => methodologyCreators.id, {
      onDelete: "restrict",
    }),
    platform: text("platform").notNull().default("unknown"),
    externalCreatorId: text("external_creator_id"),
    resolvedDisplayName: text("resolved_display_name"),
    profileUrl: text("profile_url"),
    decision: text("decision").notNull(),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    checkedAt: integer("checked_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("methodology_teacher_identity_events_latest_idx").on(
      table.teacherPriorityEventId,
      table.checkedAt,
    ),
    index("methodology_teacher_identity_events_external_idx").on(
      table.platform,
      table.externalCreatorId,
      table.checkedAt,
    ),
    index("methodology_teacher_identity_events_decision_idx").on(
      table.decision,
      table.checkedAt,
    ),
    check(
      "methodology_teacher_identity_events_platform_ck",
      sql`${table.platform} IN ('bilibili','douyin','web','unknown')`,
    ),
    check(
      "methodology_teacher_identity_events_decision_ck",
      sql`${table.decision} IN ('pending','resolved','ambiguous','no_match','rejected')`,
    ),
    check(
      "methodology_teacher_identity_events_confidence_ck",
      sql`${table.confidenceBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "methodology_teacher_identity_events_evidence_json_ck",
      sql`json_valid(${table.evidenceJson})`,
    ),
  ],
);

export const methodologyContentTargetingEvents = sqliteTable(
  "methodology_content_targeting_events",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    teacherPriorityEventId: text("teacher_priority_event_id")
      .notNull()
      .references(() => methodologyTeacherPriorityEvents.id, {
        onDelete: "restrict",
      }),
    track: text("track").notNull().default("gaokao"),
    gradeStagesJson: text("grade_stages_json").notNull().default("[\"unknown\"]"),
    revisionRoundsJson: text("revision_rounds_json").notNull().default("[\"unknown\"]"),
    contentRolesJson: text("content_roles_json").notNull().default("[\"unknown\"]"),
    detailedLabelsJson: text("detailed_labels_json").notNull().default("[]"),
    labelEvidenceJson: text("label_evidence_json").notNull().default("[]"),
    priorityLevel: text("priority_level").notNull().default("highest"),
    prioritySource: text("priority_source").notNull(),
    decision: text("decision").notNull().default("candidate"),
    taggerType: text("tagger_type").notNull().default("model"),
    taggedAt: integer("tagged_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_content_targeting_events_identity_uq").on(
      table.contentId,
      table.teacherPriorityEventId,
      table.taggedAt,
      table.taggerType,
    ),
    index("methodology_content_targeting_events_content_idx").on(
      table.contentId,
      table.taggedAt,
    ),
    index("methodology_content_targeting_events_teacher_idx").on(
      table.teacherPriorityEventId,
      table.decision,
      table.taggedAt,
    ),
    index("methodology_content_targeting_events_track_idx").on(
      table.track,
      table.priorityLevel,
      table.decision,
      table.taggedAt,
    ),
    check(
      "methodology_content_targeting_events_track_ck",
      sql`${table.track} IN ('gaokao','qiangji','competition')`,
    ),
    check(
      "methodology_content_targeting_events_grade_json_ck",
      sql`json_valid(${table.gradeStagesJson}) AND json_type(${table.gradeStagesJson})='array' AND json_array_length(${table.gradeStagesJson}) > 0`,
    ),
    check(
      "methodology_content_targeting_events_round_json_ck",
      sql`json_valid(${table.revisionRoundsJson}) AND json_type(${table.revisionRoundsJson})='array' AND json_array_length(${table.revisionRoundsJson}) > 0`,
    ),
    check(
      "methodology_content_targeting_events_roles_json_ck",
      sql`json_valid(${table.contentRolesJson}) AND json_type(${table.contentRolesJson})='array' AND json_array_length(${table.contentRolesJson}) > 0`,
    ),
    check(
      "methodology_content_targeting_events_details_json_ck",
      sql`json_valid(${table.detailedLabelsJson}) AND json_type(${table.detailedLabelsJson})='array'`,
    ),
    check(
      "methodology_content_targeting_events_evidence_json_ck",
      sql`json_valid(${table.labelEvidenceJson}) AND json_type(${table.labelEvidenceJson})='array'`,
    ),
    check(
      "methodology_content_targeting_events_level_ck",
      sql`${table.priorityLevel} IN ('highest','high','normal')`,
    ),
    check(
      "methodology_content_targeting_events_source_ck",
      sql`length(trim(${table.prioritySource})) > 0`,
    ),
    check(
      "methodology_content_targeting_events_decision_ck",
      sql`${table.decision} IN ('candidate','approved','rejected')`,
    ),
    check(
      "methodology_content_targeting_events_tagger_ck",
      sql`${table.taggerType} IN ('system','model','teacher','academic_reviewer','editor','admin')`,
    ),
  ],
);

// A user-prioritized teacher account gets one immutable ten-year collection
// scope. Collection coverage, public upload observations, and derived recency
// order are separate append-only events so a later daily run never overwrites
// an earlier result.
export const methodologyTeacherVideoScopeEvents = sqliteTable(
  "methodology_teacher_video_scope_events",
  {
    id: text("id").primaryKey(),
    teacherPriorityEventIdsJson: text("teacher_priority_event_ids_json")
      .notNull()
      .default("[]"),
    suppliedNamesJson: text("supplied_names_json").notNull().default("[]"),
    subjectsJson: text("subjects_json").notNull().default("[]"),
    platform: text("platform").notNull(),
    externalCreatorId: text("external_creator_id").notNull(),
    resolvedDisplayName: text("resolved_display_name").notNull(),
    track: text("track").notNull().default("gaokao"),
    acquisitionPriority: text("acquisition_priority").notNull().default("highest"),
    windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
    windowEnd: integer("window_end", { mode: "timestamp" }).notNull(),
    collectionScope: text("collection_scope")
      .notNull()
      .default("all_publicly_enumerable_high_school_teaching_videos"),
    gradingMode: text("grading_mode").notNull().default("none"),
    freshnessPolicy: text("freshness_policy")
      .notNull()
      .default("newer_publication_year_and_date_higher_within_same_topic"),
    instructionSource: text("instruction_source").notNull(),
    instructedAt: integer("instructed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_teacher_video_scope_events_account_policy_uq").on(
      table.platform,
      table.externalCreatorId,
      table.windowStart,
      table.windowEnd,
      table.instructionSource,
    ),
    index("methodology_teacher_video_scope_events_queue_idx").on(
      table.acquisitionPriority,
      table.track,
      table.platform,
      table.instructedAt,
    ),
    check(
      "methodology_teacher_video_scope_events_priority_ids_json_ck",
      sql`json_valid(${table.teacherPriorityEventIdsJson}) AND json_type(${table.teacherPriorityEventIdsJson})='array' AND json_array_length(${table.teacherPriorityEventIdsJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_scope_events_names_json_ck",
      sql`json_valid(${table.suppliedNamesJson}) AND json_type(${table.suppliedNamesJson})='array' AND json_array_length(${table.suppliedNamesJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_scope_events_subjects_json_ck",
      sql`json_valid(${table.subjectsJson}) AND json_type(${table.subjectsJson})='array' AND json_array_length(${table.subjectsJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_scope_events_platform_ck",
      sql`${table.platform} IN ('bilibili','douyin','web')`,
    ),
    check(
      "methodology_teacher_video_scope_events_external_id_ck",
      sql`length(trim(${table.externalCreatorId})) > 0`,
    ),
    check(
      "methodology_teacher_video_scope_events_display_name_ck",
      sql`length(trim(${table.resolvedDisplayName})) > 0`,
    ),
    check(
      "methodology_teacher_video_scope_events_track_ck",
      sql`${table.track}='gaokao'`,
    ),
    check(
      "methodology_teacher_video_scope_events_priority_ck",
      sql`${table.acquisitionPriority}='highest'`,
    ),
    check(
      "methodology_teacher_video_scope_events_window_ck",
      sql`${table.windowEnd} > ${table.windowStart}`,
    ),
    check(
      "methodology_teacher_video_scope_events_collection_ck",
      sql`${table.collectionScope}='all_publicly_enumerable_high_school_teaching_videos'`,
    ),
    check(
      "methodology_teacher_video_scope_events_grading_ck",
      sql`${table.gradingMode}='none'`,
    ),
    check(
      "methodology_teacher_video_scope_events_freshness_ck",
      sql`${table.freshnessPolicy}='newer_publication_year_and_date_higher_within_same_topic'`,
    ),
    check(
      "methodology_teacher_video_scope_events_source_ck",
      sql`length(trim(${table.instructionSource})) > 0`,
    ),
  ],
);

export const methodologyTeacherVideoCollectionRuns = sqliteTable(
  "methodology_teacher_video_collection_runs",
  {
    id: text("id").primaryKey(),
    scopeEventId: text("scope_event_id")
      .notNull()
      .references(() => methodologyTeacherVideoScopeEvents.id, {
        onDelete: "restrict",
      }),
    collectorVersion: text("collector_version").notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    completedAt: integer("completed_at", { mode: "timestamp" }).notNull(),
    reportedPublicUploadTotal: integer("reported_public_upload_total"),
    pagesExamined: integer("pages_examined").notNull().default(0),
    uploadsExamined: integer("uploads_examined").notNull().default(0),
    dateUnknownUploads: integer("date_unknown_uploads").notNull().default(0),
    windowInventoryRows: integer("window_inventory_rows").notNull().default(0),
    classificationCountsJson: text("classification_counts_json")
      .notNull()
      .default("{}"),
    newestSeenAt: integer("newest_seen_at", { mode: "timestamp" }),
    oldestSeenAt: integer("oldest_seen_at", { mode: "timestamp" }),
    tenYearBoundaryReached: integer("ten_year_boundary_reached", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    paginationComplete: integer("pagination_complete", { mode: "boolean" })
      .notNull()
      .default(false),
    coverageStatus: text("coverage_status").notNull(),
    gapReason: text("gap_reason"),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    index("methodology_teacher_video_collection_runs_scope_idx").on(
      table.scopeEventId,
      table.completedAt,
    ),
    index("methodology_teacher_video_collection_runs_coverage_idx").on(
      table.coverageStatus,
      table.completedAt,
    ),
    check(
      "methodology_teacher_video_collection_runs_time_ck",
      sql`${table.completedAt} >= ${table.startedAt}`,
    ),
    check(
      "methodology_teacher_video_collection_runs_reported_total_ck",
      sql`${table.reportedPublicUploadTotal} IS NULL OR ${table.reportedPublicUploadTotal} >= 0`,
    ),
    check(
      "methodology_teacher_video_collection_runs_counts_ck",
      sql`${table.pagesExamined} >= 0 AND ${table.uploadsExamined} >= 0 AND ${table.dateUnknownUploads} >= 0 AND ${table.windowInventoryRows} >= 0`,
    ),
    check(
      "methodology_teacher_video_collection_runs_classification_json_ck",
      sql`json_valid(${table.classificationCountsJson}) AND json_type(${table.classificationCountsJson})='object'`,
    ),
    check(
      "methodology_teacher_video_collection_runs_coverage_ck",
      sql`${table.coverageStatus} IN ('public_window_complete','public_window_incomplete')`,
    ),
    check(
      "methodology_teacher_video_collection_runs_evidence_json_ck",
      sql`json_valid(${table.evidenceJson})`,
    ),
  ],
);

export const methodologyTeacherVideoInventoryEvents = sqliteTable(
  "methodology_teacher_video_inventory_events",
  {
    id: text("id").primaryKey(),
    scopeEventId: text("scope_event_id")
      .notNull()
      .references(() => methodologyTeacherVideoScopeEvents.id, {
        onDelete: "restrict",
      }),
    collectionRunId: text("collection_run_id")
      .notNull()
      .references(() => methodologyTeacherVideoCollectionRuns.id, {
        onDelete: "restrict",
      }),
    teacherPriorityEventIdsJson: text("teacher_priority_event_ids_json")
      .notNull()
      .default("[]"),
    suppliedNamesJson: text("supplied_names_json").notNull().default("[]"),
    subjectsJson: text("subjects_json").notNull().default("[]"),
    track: text("track").notNull().default("gaokao"),
    acquisitionPriority: text("acquisition_priority").notNull().default("highest"),
    gradingMode: text("grading_mode").notNull().default("none"),
    platform: text("platform").notNull(),
    externalCreatorId: text("external_creator_id").notNull(),
    resolvedDisplayName: text("resolved_display_name").notNull(),
    nativeContentId: text("native_content_id").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    title: text("title").notNull(),
    publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
    publishedYear: integer("published_year").notNull(),
    datePrecision: text("date_precision").notNull().default("second"),
    durationSeconds: integer("duration_seconds"),
    publicMetricsJson: text("public_metrics_json").notNull().default("{}"),
    classification: text("classification")
      .notNull()
      .default("pending_classification"),
    classificationEvidenceJson: text("classification_evidence_json")
      .notNull()
      .default("[]"),
    gradeStagesJson: text("grade_stages_json").notNull().default("[\"unknown\"]"),
    revisionRoundsJson: text("revision_rounds_json")
      .notNull()
      .default("[\"unknown\"]"),
    topicMappingsJson: text("topic_mappings_json").notNull().default("[]"),
    recommendationStatus: text("recommendation_status")
      .notNull()
      .default("pending_review"),
    rightsClass: text("rights_class").notNull().default("link_only"),
    privacyClass: text("privacy_class")
      .notNull()
      .default("public_creator_metadata_only"),
    sourcePage: integer("source_page").notNull(),
    sourceItemId: integer("source_item_id"),
    observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_teacher_video_inventory_events_run_native_uq").on(
      table.collectionRunId,
      table.platform,
      table.nativeContentId,
    ),
    index("methodology_teacher_video_inventory_events_teacher_date_idx").on(
      table.externalCreatorId,
      table.publishedAt,
    ),
    index("methodology_teacher_video_inventory_events_subject_idx").on(
      table.track,
      table.acquisitionPriority,
      table.publishedAt,
    ),
    index("methodology_teacher_video_inventory_events_classification_idx").on(
      table.classification,
      table.recommendationStatus,
      table.publishedAt,
    ),
    check(
      "methodology_teacher_video_inventory_events_priority_ids_json_ck",
      sql`json_valid(${table.teacherPriorityEventIdsJson}) AND json_type(${table.teacherPriorityEventIdsJson})='array' AND json_array_length(${table.teacherPriorityEventIdsJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_names_json_ck",
      sql`json_valid(${table.suppliedNamesJson}) AND json_type(${table.suppliedNamesJson})='array' AND json_array_length(${table.suppliedNamesJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_subjects_json_ck",
      sql`json_valid(${table.subjectsJson}) AND json_type(${table.subjectsJson})='array' AND json_array_length(${table.subjectsJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_track_ck",
      sql`${table.track}='gaokao'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_priority_ck",
      sql`${table.acquisitionPriority}='highest'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_grading_ck",
      sql`${table.gradingMode}='none'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_platform_ck",
      sql`${table.platform} IN ('bilibili','douyin','web')`,
    ),
    check(
      "methodology_teacher_video_inventory_events_year_ck",
      sql`${table.publishedYear} BETWEEN 2000 AND 2100`,
    ),
    check(
      "methodology_teacher_video_inventory_events_date_precision_ck",
      sql`${table.datePrecision} IN ('second','day','month','year')`,
    ),
    check(
      "methodology_teacher_video_inventory_events_duration_ck",
      sql`${table.durationSeconds} IS NULL OR ${table.durationSeconds} >= 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_metrics_json_ck",
      sql`json_valid(${table.publicMetricsJson}) AND json_type(${table.publicMetricsJson})='object'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_classification_ck",
      sql`${table.classification} IN ('high_school_teaching','pending_classification','non_teaching_or_out_of_scope')`,
    ),
    check(
      "methodology_teacher_video_inventory_events_classification_evidence_json_ck",
      sql`json_valid(${table.classificationEvidenceJson}) AND json_type(${table.classificationEvidenceJson})='array'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_grade_json_ck",
      sql`json_valid(${table.gradeStagesJson}) AND json_type(${table.gradeStagesJson})='array' AND json_array_length(${table.gradeStagesJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_round_json_ck",
      sql`json_valid(${table.revisionRoundsJson}) AND json_type(${table.revisionRoundsJson})='array' AND json_array_length(${table.revisionRoundsJson}) > 0`,
    ),
    check(
      "methodology_teacher_video_inventory_events_topics_json_ck",
      sql`json_valid(${table.topicMappingsJson}) AND json_type(${table.topicMappingsJson})='array'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_recommendation_ck",
      sql`${table.recommendationStatus}='pending_review'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_rights_ck",
      sql`${table.rightsClass}='link_only'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_privacy_ck",
      sql`${table.privacyClass}='public_creator_metadata_only'`,
    ),
    check(
      "methodology_teacher_video_inventory_events_page_ck",
      sql`${table.sourcePage} > 0`,
    ),
  ],
);

export const methodologyTopicRecencyPriorityEvents = sqliteTable(
  "methodology_topic_recency_priority_events",
  {
    id: text("id").primaryKey(),
    inventoryEventId: text("inventory_event_id")
      .notNull()
      .references(() => methodologyTeacherVideoInventoryEvents.id, {
        onDelete: "restrict",
      }),
    topicKey: text("topic_key").notNull(),
    publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
    publishedYear: integer("published_year").notNull(),
    recencyRank: integer("recency_rank").notNull(),
    recencyScoreBps: integer("recency_score_bps").notNull(),
    newestYearForTopic: integer("newest_year_for_topic").notNull(),
    policy: text("policy")
      .notNull()
      .default("newer_publication_year_and_date_higher"),
    computedAt: integer("computed_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_topic_recency_priority_events_identity_uq").on(
      table.inventoryEventId,
      table.topicKey,
      table.computedAt,
    ),
    index("methodology_topic_recency_priority_events_topic_rank_idx").on(
      table.topicKey,
      table.recencyRank,
      table.computedAt,
    ),
    check(
      "methodology_topic_recency_priority_events_topic_ck",
      sql`length(trim(${table.topicKey})) > 0`,
    ),
    check(
      "methodology_topic_recency_priority_events_year_ck",
      sql`${table.publishedYear} BETWEEN 2000 AND 2100`,
    ),
    check(
      "methodology_topic_recency_priority_events_rank_ck",
      sql`${table.recencyRank} > 0`,
    ),
    check(
      "methodology_topic_recency_priority_events_score_ck",
      sql`${table.recencyScoreBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "methodology_topic_recency_priority_events_newest_year_ck",
      sql`${table.newestYearForTopic} BETWEEN 2000 AND 2100`,
    ),
    check(
      "methodology_topic_recency_priority_events_policy_ck",
      sql`${table.policy}='newer_publication_year_and_date_higher'`,
    ),
  ],
);

export const knowledgeMethodologyMatcherSnapshots = sqliteTable(
  "knowledge_methodology_matcher_snapshots",
  {
    id: text("id").primaryKey(),
    releaseId: text("release_id")
      .notNull()
      .references(() => knowledgeGraphReleases.id, { onDelete: "restrict" }),
    matcherVersion: text("matcher_version").notNull(),
    matcherBaseVersion: text("matcher_base_version").notNull(),
    snapshotHash: text("snapshot_hash").notNull(),
    sourceObservedThrough: integer("source_observed_through", {
      mode: "timestamp",
    }).notNull(),
    inventoryEventCount: integer("inventory_event_count").notNull().default(0),
    inventoryMatchCount: integer("inventory_match_count").notNull().default(0),
    contentMatchCount: integer("content_match_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex(
      "knowledge_methodology_matcher_snapshots_release_version_uq",
    ).on(table.releaseId, table.matcherVersion),
    index(
      "knowledge_methodology_matcher_snapshots_release_created_idx",
    ).on(table.releaseId, table.createdAt),
    check(
      "knowledge_methodology_matcher_snapshots_matcher_version_ck",
      sql`length(trim(${table.matcherVersion})) > 0`,
    ),
    check(
      "knowledge_methodology_matcher_snapshots_base_version_ck",
      sql`length(trim(${table.matcherBaseVersion})) > 0`,
    ),
    check(
      "knowledge_methodology_matcher_snapshots_hash_ck",
      sql`length(${table.snapshotHash}) = 16 AND ${table.snapshotHash} NOT GLOB '*[^0-9a-f]*'`,
    ),
    check(
      "knowledge_methodology_matcher_snapshots_inventory_event_count_ck",
      sql`${table.inventoryEventCount} >= 0`,
    ),
    check(
      "knowledge_methodology_matcher_snapshots_inventory_match_count_ck",
      sql`${table.inventoryMatchCount} >= 0`,
    ),
    check(
      "knowledge_methodology_matcher_snapshots_content_match_count_ck",
      sql`${table.contentMatchCount} >= 0`,
    ),
  ],
);

export const knowledgeMethodologyMatcherActivationEvents = sqliteTable(
  "knowledge_methodology_matcher_activation_events",
  {
    id: text("id").primaryKey(),
    releaseId: text("release_id")
      .notNull()
      .references(() => knowledgeGraphReleases.id, { onDelete: "restrict" }),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => knowledgeMethodologyMatcherSnapshots.id, {
        onDelete: "restrict",
      }),
    activatedAt: integer("activated_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex(
      "knowledge_methodology_matcher_activation_events_snapshot_uq",
    ).on(table.snapshotId),
    index(
      "knowledge_methodology_matcher_activation_events_release_created_idx",
    ).on(table.releaseId, table.createdAt),
  ],
);

export const knowledgeMethodologyInventoryMatchEvents = sqliteTable(
  "knowledge_methodology_inventory_match_events",
  {
    id: text("id").primaryKey(),
    releaseId: text("release_id").notNull(),
    inventoryEventId: text("inventory_event_id")
      .notNull()
      .references(() => methodologyTeacherVideoInventoryEvents.id, {
        onDelete: "restrict",
      }),
    nodeId: text("node_id").notNull(),
    matchType: text("match_type").notNull(),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    gradeStagesJson: text("grade_stages_json")
      .notNull()
      .default("[\"unknown\"]"),
    revisionRoundsJson: text("revision_rounds_json")
      .notNull()
      .default("[\"unknown\"]"),
    recencyRank: integer("recency_rank").notNull(),
    recencyScoreBps: integer("recency_score_bps").notNull(),
    decision: text("decision").notNull().default("candidate"),
    matcherVersion: text("matcher_version").notNull(),
    matchedAt: integer("matched_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.releaseId, table.nodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    uniqueIndex(
      "knowledge_methodology_inventory_match_events_identity_uq",
    ).on(
      table.releaseId,
      table.inventoryEventId,
      table.nodeId,
      table.matcherVersion,
    ),
    index("knowledge_methodology_inventory_match_events_node_idx").on(
      table.releaseId,
      table.nodeId,
      table.decision,
      table.recencyRank,
    ),
    index("knowledge_methodology_inventory_match_events_inventory_idx").on(
      table.inventoryEventId,
      table.matchedAt,
    ),
    index("knowledge_methodology_inventory_match_events_snapshot_idx").on(
      table.releaseId,
      table.matcherVersion,
      table.inventoryEventId,
      table.nodeId,
    ),
    check(
      "knowledge_methodology_inventory_match_events_match_type_ck",
      sql`${table.matchType} IN ('title_keyword','manifest_topic_ref','existing_topic_mapping','subject_scope_pending_classification','manual')`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_confidence_ck",
      sql`${table.confidenceBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_evidence_json_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_grade_stages_json_ck",
      sql`json_valid(${table.gradeStagesJson}) AND json_type(${table.gradeStagesJson})='array' AND json_array_length(${table.gradeStagesJson}) > 0`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_revision_rounds_json_ck",
      sql`json_valid(${table.revisionRoundsJson}) AND json_type(${table.revisionRoundsJson})='array' AND json_array_length(${table.revisionRoundsJson}) > 0`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_recency_rank_ck",
      sql`${table.recencyRank} > 0`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_recency_score_ck",
      sql`${table.recencyScoreBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_decision_ck",
      sql`${table.decision} IN ('candidate','approved','rejected')`,
    ),
    check(
      "knowledge_methodology_inventory_match_events_matcher_version_ck",
      sql`length(trim(${table.matcherVersion})) > 0`,
    ),
  ],
);

export const knowledgeMethodologyContentMatchEvents = sqliteTable(
  "knowledge_methodology_content_match_events",
  {
    id: text("id").primaryKey(),
    releaseId: text("release_id").notNull(),
    contentId: text("content_id")
      .notNull()
      .references(() => methodologyContentItems.id, { onDelete: "restrict" }),
    nodeId: text("node_id").notNull(),
    matchType: text("match_type").notNull(),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    decision: text("decision").notNull().default("candidate"),
    matcherVersion: text("matcher_version").notNull(),
    matchedAt: integer("matched_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.releaseId, table.nodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    uniqueIndex(
      "knowledge_methodology_content_match_events_identity_uq",
    ).on(
      table.releaseId,
      table.contentId,
      table.nodeId,
      table.matcherVersion,
    ),
    index("knowledge_methodology_content_match_events_node_idx").on(
      table.releaseId,
      table.nodeId,
      table.decision,
      table.matchedAt,
    ),
    index("knowledge_methodology_content_match_events_content_idx").on(
      table.contentId,
      table.matchedAt,
    ),
    index("knowledge_methodology_content_match_events_snapshot_idx").on(
      table.releaseId,
      table.matcherVersion,
      table.contentId,
      table.nodeId,
    ),
    check(
      "knowledge_methodology_content_match_events_match_type_ck",
      sql`${table.matchType} IN ('screened_manifest_topic_ref','screened_manifest_title','screened_manifest_scope_pending_classification','manual')`,
    ),
    check(
      "knowledge_methodology_content_match_events_confidence_ck",
      sql`${table.confidenceBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "knowledge_methodology_content_match_events_evidence_json_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
    check(
      "knowledge_methodology_content_match_events_decision_ck",
      sql`${table.decision} IN ('candidate','approved','rejected')`,
    ),
    check(
      "knowledge_methodology_content_match_events_matcher_version_ck",
      sql`length(trim(${table.matcherVersion})) > 0`,
    ),
  ],
);

export const methodologyAnalysisPipelines = sqliteTable(
  "methodology_analysis_pipelines",
  {
    id: text("id").primaryKey(),
    pipelineVersion: text("pipeline_version").notNull(),
    subject: text("subject").notNull(),
    knowledgeGraphReleaseId: text("knowledge_graph_release_id")
      .notNull()
      .references(() => knowledgeGraphReleases.id, { onDelete: "restrict" }),
    teacherScopeJson: text("teacher_scope_json").notNull().default("[]"),
    inventorySnapshotHash: text("inventory_snapshot_hash").notNull(),
    sourceObservedThrough: integer("source_observed_through", {
      mode: "timestamp",
    }).notNull(),
    windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
    windowEnd: integer("window_end", { mode: "timestamp" }).notNull(),
    decisionStatus: text("decision_status")
      .notNull()
      .default("candidate_academic_review_required"),
    createdAt: createdAt(),
  },
  (table) => [
    index("methodology_analysis_pipelines_subject_created_idx").on(
      table.subject,
      table.createdAt,
    ),
    check(
      "methodology_analysis_pipelines_version_ck",
      sql`length(trim(${table.pipelineVersion})) > 0`,
    ),
    check(
      "methodology_analysis_pipelines_subject_ck",
      sql`${table.subject} IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')`,
    ),
    check(
      "methodology_analysis_pipelines_teacher_scope_json_ck",
      sql`json_valid(${table.teacherScopeJson}) AND json_type(${table.teacherScopeJson})='array' AND json_array_length(${table.teacherScopeJson}) > 0`,
    ),
    check(
      "methodology_analysis_pipelines_snapshot_hash_ck",
      sql`length(${table.inventorySnapshotHash}) = 16 AND ${table.inventorySnapshotHash} NOT GLOB '*[^0-9a-f]*'`,
    ),
    check(
      "methodology_analysis_pipelines_window_ck",
      sql`${table.windowEnd} >= ${table.windowStart}`,
    ),
    check(
      "methodology_analysis_pipelines_decision_ck",
      sql`${table.decisionStatus}='candidate_academic_review_required'`,
    ),
  ],
);

export const methodologyAnalysisAgentRuns = sqliteTable(
  "methodology_analysis_agent_runs",
  {
    id: text("id").primaryKey(),
    pipelineId: text("pipeline_id")
      .notNull()
      .references(() => methodologyAnalysisPipelines.id, {
        onDelete: "restrict",
      }),
    agentRole: text("agent_role").notNull(),
    scopeKey: text("scope_key").notNull(),
    agentVersion: text("agent_version").notNull(),
    promptVersion: text("prompt_version").notNull(),
    contractVersion: text("contract_version").notNull(),
    modelProvider: text("model_provider").notNull(),
    modelName: text("model_name").notNull(),
    independenceKey: text("independence_key").notNull(),
    inputHash: text("input_hash").notNull(),
    temperatureMilli: integer("temperature_milli").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_analysis_agent_runs_scope_uq").on(
      table.pipelineId,
      table.agentRole,
      table.scopeKey,
      table.inputHash,
    ),
    index("methodology_analysis_agent_runs_pipeline_role_idx").on(
      table.pipelineId,
      table.agentRole,
      table.createdAt,
    ),
    check(
      "methodology_analysis_agent_runs_role_ck",
      sql`${table.agentRole} IN ('extractor','fusion','reviewer')`,
    ),
    check(
      "methodology_analysis_agent_runs_scope_key_ck",
      sql`length(trim(${table.scopeKey})) > 0`,
    ),
    check(
      "methodology_analysis_agent_runs_versions_ck",
      sql`length(trim(${table.agentVersion})) > 0 AND length(trim(${table.promptVersion})) > 0 AND length(trim(${table.contractVersion})) > 0`,
    ),
    check(
      "methodology_analysis_agent_runs_model_ck",
      sql`length(trim(${table.modelProvider})) > 0 AND length(trim(${table.modelName})) > 0`,
    ),
    check(
      "methodology_analysis_agent_runs_independence_ck",
      sql`length(trim(${table.independenceKey})) > 0`,
    ),
    check(
      "methodology_analysis_agent_runs_input_hash_ck",
      sql`length(${table.inputHash}) = 16 AND ${table.inputHash} NOT GLOB '*[^0-9a-f]*'`,
    ),
    check(
      "methodology_analysis_agent_runs_temperature_ck",
      sql`${table.temperatureMilli} BETWEEN 0 AND 1000`,
    ),
  ],
);

export const methodologyAnalysisAgentStateEvents = sqliteTable(
  "methodology_analysis_agent_state_events",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => methodologyAnalysisAgentRuns.id, {
        onDelete: "restrict",
      }),
    state: text("state").notNull(),
    detailJson: text("detail_json").notNull().default("{}"),
    occurredAt: integer("occurred_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_analysis_agent_state_events_identity_uq").on(
      table.agentRunId,
      table.state,
      table.occurredAt,
    ),
    index("methodology_analysis_agent_state_events_current_idx").on(
      table.agentRunId,
      table.occurredAt,
      table.createdAt,
    ),
    check(
      "methodology_analysis_agent_state_events_state_ck",
      sql`${table.state} IN ('queued','started','completed','failed','needs_human_review')`,
    ),
    check(
      "methodology_analysis_agent_state_events_detail_json_ck",
      sql`json_valid(${table.detailJson}) AND json_type(${table.detailJson})='object'`,
    ),
  ],
);

export const methodologyAnalysisAgentEvidenceLinks = sqliteTable(
  "methodology_analysis_agent_evidence_links",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => methodologyAnalysisAgentRuns.id, {
        onDelete: "restrict",
      }),
    releaseId: text("release_id").notNull(),
    nodeId: text("node_id").notNull(),
    inventoryEventId: text("inventory_event_id").references(
      () => methodologyTeacherVideoInventoryEvents.id,
      { onDelete: "restrict" },
    ),
    contentId: text("content_id").references(
      () => methodologyContentItems.id,
      { onDelete: "restrict" },
    ),
    evidenceClass: text("evidence_class").notNull(),
    evidenceLocatorJson: text("evidence_locator_json").notNull().default("{}"),
    evidenceDigest: text("evidence_digest").notNull(),
    supportsMethodSteps: integer("supports_method_steps", { mode: "boolean" })
      .notNull()
      .default(false),
    rightsClass: text("rights_class").notNull(),
    privacyClass: text("privacy_class")
      .notNull()
      .default("public_creator_metadata_only"),
    evidenceSchemaVersion: text("evidence_schema_version")
      .notNull()
      .default("v2"),
    sourceObservedAt: integer("source_observed_at", {
      mode: "timestamp",
    }),
    sourceTextSha256: text("source_text_sha256"),
    summarySha256: text("summary_sha256"),
    observationSha256: text("observation_sha256"),
    authorized: integer("authorized", { mode: "boolean" }),
    authorizationBasis: text("authorization_basis"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.releaseId, table.nodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("methodology_analysis_agent_evidence_links_identity_uq").on(
      table.agentRunId,
      table.releaseId,
      table.nodeId,
      table.evidenceClass,
      table.evidenceDigest,
    ),
    index("methodology_analysis_agent_evidence_links_inventory_idx").on(
      table.inventoryEventId,
      table.agentRunId,
    ),
    uniqueIndex(
      "methodology_analysis_agent_evidence_links_v2_observation_uq",
    )
      .on(
        table.agentRunId,
        table.releaseId,
        table.nodeId,
        table.observationSha256,
      )
      .where(sql`${table.evidenceSchemaVersion}='v2'`),
    index(
      "methodology_analysis_agent_evidence_links_source_observed_idx",
    )
      .on(table.sourceObservedAt, table.agentRunId)
      .where(sql`${table.evidenceSchemaVersion}='v2'`),
    check(
      "methodology_analysis_agent_evidence_links_class_ck",
      sql`${table.evidenceClass} IN ('authorized_transcript_segment','public_chapter','public_description','public_title','public_metadata','existing_topic_match','human_annotation')`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_locator_json_ck",
      sql`json_valid(${table.evidenceLocatorJson}) AND json_type(${table.evidenceLocatorJson})='object'`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_digest_ck",
      sql`length(${table.evidenceDigest}) = 16 AND ${table.evidenceDigest} NOT GLOB '*[^0-9a-f]*'`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_source_ck",
      sql`((${table.inventoryEventId} IS NOT NULL) <> (${table.contentId} IS NOT NULL))`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_method_support_ck",
      sql`${table.supportsMethodSteps}=0 OR ${table.evidenceClass} IN ('authorized_transcript_segment','public_chapter','public_description','human_annotation')`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_rights_ck",
      sql`${table.rightsClass} IN ('link_only','authorized_analysis')`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_privacy_ck",
      sql`${table.privacyClass} IN ('public_creator_metadata_only','public_non_personal_learning_content','authorized_non_personal_learning_content')`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_schema_version_ck",
      sql`${table.evidenceSchemaVersion} IN ('legacy_v1','v2')`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_authorized_ck",
      sql`${table.authorized} IS NULL OR ${table.authorized} IN (0,1)`,
    ),
    check(
      "methodology_analysis_agent_evidence_links_v2_integrity_ck",
      sql`${table.evidenceSchemaVersion}='legacy_v1' OR (
        ${table.sourceObservedAt} IS NOT NULL AND ${table.sourceObservedAt} > 0
        AND ${table.sourceTextSha256} IS NOT NULL
        AND length(${table.sourceTextSha256})=64
        AND ${table.sourceTextSha256} NOT GLOB '*[^0-9a-f]*'
        AND ${table.summarySha256} IS NOT NULL
        AND length(${table.summarySha256})=64
        AND ${table.summarySha256} NOT GLOB '*[^0-9a-f]*'
        AND ${table.observationSha256} IS NOT NULL
        AND length(${table.observationSha256})=64
        AND ${table.observationSha256} NOT GLOB '*[^0-9a-f]*'
        AND ${table.evidenceDigest}=substr(${table.observationSha256},1,16)
        AND ${table.authorized} IS NOT NULL
        AND ${table.authorizationBasis} IS NOT NULL
        AND length(trim(${table.authorizationBasis})) > 0
        AND json_type(${table.evidenceLocatorJson},'$.source_url')='text'
        AND length(trim(json_extract(${table.evidenceLocatorJson},'$.source_url'))) > 0
        AND json_type(${table.evidenceLocatorJson},'$.locator')='object'
        AND (
          (${table.authorized}=0 AND ${table.rightsClass}='link_only')
          OR (${table.authorized}=1 AND ${table.rightsClass}='authorized_analysis')
        )
        AND (
          ${table.rightsClass}<>'link_only'
          OR (
            json_extract(${table.evidenceLocatorJson},'$.snapshot_mode')='digest_receipt_only'
            AND json_type(${table.evidenceLocatorJson},'$.raw_artifact_retained')='false'
          )
        )
        AND (
          ${table.authorized}=0
          OR ${table.privacyClass}='authorized_non_personal_learning_content'
        )
        AND (
          ${table.supportsMethodSteps}=0
          OR ${table.evidenceClass} NOT IN ('public_description','public_chapter')
          OR ${table.rightsClass}<>'link_only'
          OR ${table.privacyClass}='public_non_personal_learning_content'
        )
      )`,
    ),
  ],
);

export const methodologyAnalysisAgentOutputEvents = sqliteTable(
  "methodology_analysis_agent_output_events",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => methodologyAnalysisAgentRuns.id, {
        onDelete: "restrict",
      }),
    releaseId: text("release_id").notNull(),
    nodeId: text("node_id").notNull(),
    subject: text("subject").notNull(),
    teacherName: text("teacher_name"),
    outputKind: text("output_kind").notNull(),
    payloadJson: text("payload_json").notNull().default("{}"),
    evidenceLinkIdsJson: text("evidence_link_ids_json").notNull().default("[]"),
    evidenceCoverageBps: integer("evidence_coverage_bps").notNull().default(0),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    decisionStatus: text("decision_status")
      .notNull()
      .default("candidate_academic_review_required"),
    stylePolicy: text("style_policy")
      .notNull()
      .default("method_structure_without_identity_or_voice_imitation"),
    producedAt: integer("produced_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.releaseId, table.nodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("methodology_analysis_agent_output_events_identity_uq").on(
      table.agentRunId,
      table.outputKind,
      table.releaseId,
      table.nodeId,
      table.teacherName,
      table.producedAt,
    ),
    index("methodology_analysis_agent_output_events_node_idx").on(
      table.releaseId,
      table.nodeId,
      table.outputKind,
      table.producedAt,
    ),
    check(
      "methodology_analysis_agent_output_events_subject_ck",
      sql`${table.subject} IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')`,
    ),
    check(
      "methodology_analysis_agent_output_events_kind_ck",
      sql`${table.outputKind} IN ('video_extraction','teacher_profile','subject_fusion','independent_review','claim_comparison')`,
    ),
    check(
      "methodology_analysis_agent_output_events_payload_json_ck",
      sql`json_valid(${table.payloadJson}) AND json_type(${table.payloadJson})='object'`,
    ),
    check(
      "methodology_analysis_agent_output_events_evidence_json_ck",
      sql`json_valid(${table.evidenceLinkIdsJson}) AND json_type(${table.evidenceLinkIdsJson})='array'`,
    ),
    check(
      "methodology_analysis_agent_output_events_scores_ck",
      sql`${table.evidenceCoverageBps} BETWEEN 0 AND 10000 AND ${table.confidenceBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "methodology_analysis_agent_output_events_decision_ck",
      sql`${table.decisionStatus}='candidate_academic_review_required'`,
    ),
    check(
      "methodology_analysis_agent_output_events_style_ck",
      sql`${table.stylePolicy}='method_structure_without_identity_or_voice_imitation'`,
    ),
  ],
);

export const methodologyAnalysisAgentDiscussionEvents = sqliteTable(
  "methodology_analysis_agent_discussion_events",
  {
    id: text("id").primaryKey(),
    pipelineId: text("pipeline_id")
      .notNull()
      .references(() => methodologyAnalysisPipelines.id, {
        onDelete: "restrict",
      }),
    reviewerRunId: text("reviewer_run_id")
      .notNull()
      .references(() => methodologyAnalysisAgentRuns.id, {
        onDelete: "restrict",
      }),
    discussionRound: integer("discussion_round").notNull(),
    speakerRole: text("speaker_role").notNull(),
    targetRole: text("target_role").notNull(),
    disagreementKey: text("disagreement_key").notNull(),
    messageJson: text("message_json").notNull().default("{}"),
    evidenceLinkIdsJson: text("evidence_link_ids_json").notNull().default("[]"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("methodology_analysis_agent_discussion_events_identity_uq").on(
      table.reviewerRunId,
      table.discussionRound,
      table.speakerRole,
      table.targetRole,
      table.disagreementKey,
    ),
    index("methodology_analysis_agent_discussion_events_pipeline_idx").on(
      table.pipelineId,
      table.discussionRound,
      table.createdAt,
    ),
    check(
      "methodology_analysis_agent_discussion_events_round_ck",
      sql`${table.discussionRound} > 0`,
    ),
    check(
      "methodology_analysis_agent_discussion_events_roles_ck",
      sql`${table.speakerRole} IN ('extractor','fusion','reviewer') AND ${table.targetRole} IN ('extractor','fusion','reviewer') AND ${table.speakerRole} <> ${table.targetRole}`,
    ),
    check(
      "methodology_analysis_agent_discussion_events_key_ck",
      sql`length(trim(${table.disagreementKey})) > 0`,
    ),
    check(
      "methodology_analysis_agent_discussion_events_message_json_ck",
      sql`json_valid(${table.messageJson}) AND json_type(${table.messageJson})='object'`,
    ),
    check(
      "methodology_analysis_agent_discussion_events_evidence_json_ck",
      sql`json_valid(${table.evidenceLinkIdsJson}) AND json_type(${table.evidenceLinkIdsJson})='array'`,
    ),
  ],
);

export const methodologyAnalysisAgentResolutionEvents = sqliteTable(
  "methodology_analysis_agent_resolution_events",
  {
    id: text("id").primaryKey(),
    pipelineId: text("pipeline_id")
      .notNull()
      .references(() => methodologyAnalysisPipelines.id, {
        onDelete: "restrict",
      }),
    reviewerRunId: text("reviewer_run_id")
      .notNull()
      .references(() => methodologyAnalysisAgentRuns.id, {
        onDelete: "restrict",
      }),
    releaseId: text("release_id").notNull(),
    nodeId: text("node_id").notNull(),
    subject: text("subject").notNull(),
    agreementStatus: text("agreement_status").notNull(),
    resolutionJson: text("resolution_json").notNull().default("{}"),
    finalStatus: text("final_status").notNull(),
    gateSchemaVersion: text("gate_schema_version").notNull().default("v2"),
    evidenceGateStatus: text("evidence_gate_status")
      .notNull()
      .default("pending"),
    productGateStatus: text("product_gate_status")
      .notNull()
      .default("blocked"),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.releaseId, table.nodeId],
      foreignColumns: [
        knowledgeGraphReleaseNodes.releaseId,
        knowledgeGraphReleaseNodes.nodeId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("methodology_analysis_agent_resolution_events_identity_uq").on(
      table.pipelineId,
      table.reviewerRunId,
      table.releaseId,
      table.nodeId,
      table.createdAt,
    ),
    index("methodology_analysis_agent_resolution_events_gate_idx").on(
      table.releaseId,
      table.nodeId,
      table.evidenceGateStatus,
      table.productGateStatus,
      table.createdAt,
    ),
    check(
      "methodology_analysis_agent_resolution_events_subject_ck",
      sql`${table.subject} IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_agreement_ck",
      sql`${table.agreementStatus} IN ('consistent','resolved_after_discussion','unresolved')`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_resolution_json_ck",
      sql`json_valid(${table.resolutionJson}) AND json_type(${table.resolutionJson})='object'`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_final_status_ck",
      sql`${table.finalStatus} IN ('candidate_academic_review_required','human_review_required') AND (${table.agreementStatus}<>'unresolved' OR ${table.finalStatus}='human_review_required')`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_gate_schema_ck",
      sql`${table.gateSchemaVersion} IN ('legacy_v1','v2') AND (
        (${table.gateSchemaVersion}='legacy_v1'
          AND ${table.evidenceGateStatus}='legacy_unverified'
          AND ${table.productGateStatus}='blocked')
        OR (${table.gateSchemaVersion}='v2'
          AND ${table.evidenceGateStatus} IN ('pending','ready','blocked'))
      )`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_candidate_evidence_ck",
      sql`${table.gateSchemaVersion}='legacy_v1' OR ${table.finalStatus}<>'candidate_academic_review_required' OR ${table.evidenceGateStatus}='ready'`,
    ),
    check(
      "methodology_analysis_agent_resolution_events_product_gate_ck",
      sql`${table.productGateStatus} IN ('blocked','internal_preview','publication_review_ready')
        AND (${table.productGateStatus}='blocked' OR ${table.evidenceGateStatus}='ready')
        AND (${table.productGateStatus}<>'publication_review_ready' OR ${table.finalStatus}='candidate_academic_review_required')`,
    ),
  ],
);

// A learning round is the durable package shown in the student's archive.
// Remediation cycles, exercises and assessments remain the detailed source of
// truth; this table gives those rows a stable, clickable round boundary.
export const learningRounds = sqliteTable(
  "learning_rounds",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    roundNumber: integer("round_number").notNull(),
    roundKind: text("round_kind").notNull().default("paper_loop"),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    region: text("region"),
    paperRegime: text("paper_regime"),
    gradingContextStatus: text("grading_context_status")
      .notNull()
      .default("general_standard_fallback"),
    paperId: text("paper_id").references(() => paperCases.id, {
      onDelete: "set null",
    }),
    analysisId: text("analysis_id").references(() => paperAnalyses.id, {
      onDelete: "set null",
    }),
    studyPlanId: text("study_plan_id").references(() => studyPlans.id, {
      onDelete: "set null",
    }),
    remediationCycleId: text("remediation_cycle_id").references(
      () => remediationCycles.id,
      { onDelete: "set null" },
    ),
    title: text("title").notNull(),
    status: text("status").notNull().default("active"),
    summaryJson: text("summary_json").notNull().default("{}"),
    startedAt: integer("started_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("learning_rounds_session_number_uq").on(
      table.sessionId,
      table.roundNumber,
    ),
    uniqueIndex("learning_rounds_cycle_uq").on(table.remediationCycleId),
    index("learning_rounds_session_status_idx").on(
      table.sessionId,
      table.status,
      table.startedAt,
    ),
    index("learning_rounds_profile_created_idx").on(
      table.profileId,
      table.createdAt,
    ),
    check("learning_rounds_number_ck", sql`${table.roundNumber} > 0`),
    check(
      "learning_rounds_kind_ck",
      sql`${table.roundKind} IN ('paper_loop','specialized_training','g1_new_learning','g1_mastery_check')`,
    ),
    check(
      "learning_rounds_status_ck",
      sql`${table.status} IN ('active','assessment_ready','completed','follow_up_ready','cancelled')`,
    ),
    check(
      "learning_rounds_summary_json_ck",
      sql`json_valid(${table.summaryJson}) AND json_type(${table.summaryJson})='object'`,
    ),
  ],
);

export const learningRoundEvents = sqliteTable(
  "learning_round_events",
  {
    id: text("id").primaryKey(),
    roundId: text("round_id")
      .notNull()
      .references(() => learningRounds.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    eventOrder: integer("event_order").notNull(),
    eventType: text("event_type").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    payloadJson: text("payload_json").notNull().default("{}"),
    occurredAt: integer("occurred_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("learning_round_events_round_order_uq").on(
      table.roundId,
      table.eventOrder,
    ),
    index("learning_round_events_session_time_idx").on(
      table.sessionId,
      table.occurredAt,
    ),
    index("learning_round_events_resource_idx").on(
      table.resourceType,
      table.resourceId,
    ),
    check("learning_round_events_order_ck", sql`${table.eventOrder} > 0`),
    check(
      "learning_round_events_payload_json_ck",
      sql`json_valid(${table.payloadJson}) AND json_type(${table.payloadJson})='object'`,
    ),
  ],
);

export const learnerGrowthProfiles = sqliteTable(
  "learner_growth_profiles",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("demo_candidate"),
    agentVersion: text("agent_version").notNull(),
    analyzedRoundCount: integer("analyzed_round_count").notNull().default(0),
    latestRoundId: text("latest_round_id").references(() => learningRounds.id, {
      onDelete: "set null",
    }),
    growthPathJson: text("growth_path_json").notNull().default("[]"),
    nextStepsJson: text("next_steps_json").notNull().default("[]"),
    learningStyleJson: text("learning_style_json").notNull().default("{}"),
    thresholdPolicyJson: text("threshold_policy_json").notNull().default("{}"),
    confidenceBps: integer("confidence_bps").notNull().default(0),
    disclaimer: text("disclaimer").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("learner_growth_profiles_session_uq").on(table.sessionId),
    index("learner_growth_profiles_status_idx").on(table.status, table.updatedAt),
    check(
      "learner_growth_profiles_status_ck",
      sql`${table.status} IN ('demo_candidate','human_review_required','approved')`,
    ),
    check(
      "learner_growth_profiles_round_count_ck",
      sql`${table.analyzedRoundCount} >= 0`,
    ),
    check(
      "learner_growth_profiles_confidence_ck",
      sql`${table.confidenceBps} BETWEEN 0 AND 10000`,
    ),
    check(
      "learner_growth_profiles_path_json_ck",
      sql`json_valid(${table.growthPathJson}) AND json_type(${table.growthPathJson})='array'`,
    ),
    check(
      "learner_growth_profiles_steps_json_ck",
      sql`json_valid(${table.nextStepsJson}) AND json_type(${table.nextStepsJson})='array'`,
    ),
    check(
      "learner_growth_profiles_style_json_ck",
      sql`json_valid(${table.learningStyleJson}) AND json_type(${table.learningStyleJson})='object'`,
    ),
    check(
      "learner_growth_profiles_threshold_json_ck",
      sql`json_valid(${table.thresholdPolicyJson}) AND json_type(${table.thresholdPolicyJson})='object'`,
    ),
  ],
);

export const learnerGrowthAnalysisRuns = sqliteTable(
  "learner_growth_analysis_runs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    growthProfileId: text("growth_profile_id")
      .notNull()
      .references(() => learnerGrowthProfiles.id, { onDelete: "cascade" }),
    inputThroughRoundId: text("input_through_round_id").references(
      () => learningRounds.id,
      { onDelete: "set null" },
    ),
    inputRoundCount: integer("input_round_count").notNull(),
    inputDigest: text("input_digest").notNull(),
    agentVersion: text("agent_version").notNull(),
    status: text("status").notNull().default("succeeded"),
    resultJson: text("result_json").notNull(),
    errorCode: text("error_code"),
    humanReviewStatus: text("human_review_status")
      .notNull()
      .default("not_requested"),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("learner_growth_runs_session_created_idx").on(
      table.sessionId,
      table.createdAt,
    ),
    index("learner_growth_runs_profile_created_idx").on(
      table.growthProfileId,
      table.createdAt,
    ),
    check(
      "learner_growth_runs_round_count_ck",
      sql`${table.inputRoundCount} >= 0`,
    ),
    check(
      "learner_growth_runs_status_ck",
      sql`${table.status} IN ('succeeded','failed','insufficient_evidence')`,
    ),
    check(
      "learner_growth_runs_review_ck",
      sql`${table.humanReviewStatus} IN ('not_requested','pending','approved','rejected')`,
    ),
    check(
      "learner_growth_runs_result_json_ck",
      sql`json_valid(${table.resultJson}) AND json_type(${table.resultJson})='object'`,
    ),
  ],
);

export const specializationPrograms = sqliteTable(
  "specialization_programs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    sourcePaperId: text("source_paper_id")
      .notNull()
      .references(() => paperCases.id, { onDelete: "cascade" }),
    sourceAnalysisId: text("source_analysis_id")
      .notNull()
      .references(() => paperAnalyses.id, { onDelete: "cascade" }),
    sourceRoundId: text("source_round_id").references(() => learningRounds.id, {
      onDelete: "set null",
    }),
    entryEvidenceType: text("entry_evidence_type").notNull(),
    entryEvidenceId: text("entry_evidence_id").notNull(),
    entryEvidenceObservedAt: integer("entry_evidence_observed_at", {
      mode: "timestamp",
    }).notNull(),
    learningRoundId: text("learning_round_id").references(
      () => learningRounds.id,
      { onDelete: "set null" },
    ),
    selectedPath: text("selected_path").notNull(),
    topicSource: text("topic_source").notNull(),
    trainingMode: text("training_mode").notNull().default("single_topic"),
    entryScoreX100: integer("entry_score_x100").notNull(),
    entryThresholdX100: integer("entry_threshold_x100").notNull().default(11_000),
    status: text("status").notNull(),
    exitThresholdBps: integer("exit_threshold_bps").notNull().default(8_000),
    exitRule: text("exit_rule").notNull().default("strictly_greater_than"),
    thresholdPolicyJson: text("threshold_policy_json").notNull(),
    thresholdAgentVersion: text("threshold_agent_version").notNull(),
    thresholdEvidenceRoundCount: integer("threshold_evidence_round_count")
      .notNull()
      .default(0),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("specialization_programs_session_created_idx").on(
      table.sessionId,
      table.createdAt,
    ),
    index("specialization_programs_session_status_idx").on(
      table.sessionId,
      table.status,
      table.updatedAt,
    ),
    uniqueIndex("specialization_programs_learning_round_uq").on(
      table.learningRoundId,
    ),
    check(
      "specialization_programs_path_ck",
      sql`${table.selectedPath} IN ('paper_loop','specialized_training')`,
    ),
    check(
      "specialization_programs_entry_evidence_ck",
      sql`${table.entryEvidenceType} IN ('paper_analysis','remediation_full_exam_submission') AND length(trim(${table.entryEvidenceId})) > 0`,
    ),
    check(
      "specialization_programs_topic_source_ck",
      sql`${table.topicSource} IN ('manual','ai_suggested','mixed')`,
    ),
    check(
      "specialization_programs_mode_ck",
      sql`${table.trainingMode} IN ('paper_loop','single_topic','multi_topic_integrated')`,
    ),
    check(
      "specialization_programs_score_gate_ck",
      sql`${table.selectedPath}='paper_loop' OR ${table.entryScoreX100} > ${table.entryThresholdX100}`,
    ),
    check(
      "specialization_programs_status_ck",
      sql`${table.status} IN ('paper_loop_selected','active','pending_content','assessment_ready','passed','needs_more_practice','cancelled')`,
    ),
    check(
      "specialization_programs_threshold_ck",
      sql`${table.entryThresholdX100} BETWEEN 10500 AND 12000 AND ${table.exitThresholdBps} BETWEEN 7500 AND 8800 AND ${table.exitRule}='strictly_greater_than'`,
    ),
    check(
      "specialization_programs_threshold_policy_json_ck",
      sql`json_valid(${table.thresholdPolicyJson}) AND json_type(${table.thresholdPolicyJson})='object'`,
    ),
    check(
      "specialization_programs_threshold_evidence_ck",
      sql`${table.thresholdEvidenceRoundCount} >= 0`,
    ),
    check(
      "specialization_programs_no_formal_mastery_ck",
      sql`${table.formalMastery}=0`,
    ),
    check("specialization_programs_version_ck", sql`${table.version} > 0`),
  ],
);

export const specializationProgramTopics = sqliteTable(
  "specialization_program_topics",
  {
    id: text("id").primaryKey(),
    programId: text("program_id")
      .notNull()
      .references(() => specializationPrograms.id, { onDelete: "cascade" }),
    topicOrder: integer("topic_order").notNull(),
    topicKey: text("topic_key"),
    topicTitle: text("topic_title").notNull(),
    selectionSource: text("selection_source").notNull(),
    contentCardId: text("content_card_id").references(
      () => remediationContentCards.id,
      { onDelete: "restrict" },
    ),
    dataStatus: text("data_status").notNull().default("pending_content"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("specialization_topics_program_order_uq").on(
      table.programId,
      table.topicOrder,
    ),
    uniqueIndex("specialization_topics_program_title_uq").on(
      table.programId,
      table.topicTitle,
    ),
    index("specialization_topics_card_status_idx").on(
      table.contentCardId,
      table.dataStatus,
    ),
    check("specialization_topics_order_ck", sql`${table.topicOrder} > 0`),
    check(
      "specialization_topics_source_ck",
      sql`${table.selectionSource} IN ('manual','ai_suggested')`,
    ),
    check(
      "specialization_topics_data_status_ck",
      sql`${table.dataStatus} IN ('ready','pending_content','pending_classification')`,
    ),
    check(
      "specialization_topics_ready_card_ck",
      sql`${table.dataStatus}<>'ready' OR ${table.contentCardId} IS NOT NULL`,
    ),
  ],
);

export const specializationAssessments = sqliteTable(
  "specialization_assessments",
  {
    id: text("id").primaryKey(),
    programId: text("program_id")
      .notNull()
      .references(() => specializationPrograms.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull(),
    status: text("status").notNull().default("generated"),
    questionCount: integer("question_count").notNull(),
    exitThresholdBpsSnapshot: integer("exit_threshold_bps_snapshot").notNull(),
    thresholdPolicyJsonSnapshot: text("threshold_policy_json_snapshot").notNull(),
    correctCount: integer("correct_count"),
    totalCount: integer("total_count"),
    accuracyBps: integer("accuracy_bps"),
    passed: integer("passed", { mode: "boolean" }),
    submittedAnswersJson: text("submitted_answers_json"),
    resultsJson: text("results_json"),
    evidenceStatus: text("evidence_status")
      .notNull()
      .default("server_item_grading"),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: createdAt(),
    submittedAt: integer("submitted_at", { mode: "timestamp" }),
  },
  (table) => [
    uniqueIndex("specialization_assessments_program_attempt_uq").on(
      table.programId,
      table.attemptNumber,
    ),
    index("specialization_assessments_session_created_idx").on(
      table.sessionId,
      table.createdAt,
    ),
    check("specialization_assessments_attempt_ck", sql`${table.attemptNumber} > 0`),
    check("specialization_assessments_question_count_ck", sql`${table.questionCount} > 0`),
    check(
      "specialization_assessments_status_ck",
      sql`${table.status} IN ('generated','submitted')`,
    ),
    check(
      "specialization_assessments_submission_ck",
      sql`(
        (${table.status}='generated' AND ${table.correctCount} IS NULL AND ${table.totalCount} IS NULL AND ${table.accuracyBps} IS NULL AND ${table.passed} IS NULL AND ${table.submittedAnswersJson} IS NULL AND ${table.resultsJson} IS NULL AND ${table.submittedAt} IS NULL)
        OR
        (${table.status}='submitted' AND ${table.correctCount} BETWEEN 0 AND ${table.totalCount} AND ${table.totalCount}=${table.questionCount} AND ${table.accuracyBps} BETWEEN 0 AND 10000 AND ${table.passed}=CASE WHEN ${table.accuracyBps} > ${table.exitThresholdBpsSnapshot} THEN 1 ELSE 0 END AND json_valid(${table.submittedAnswersJson}) AND json_type(${table.submittedAnswersJson})='array' AND json_valid(${table.resultsJson}) AND json_type(${table.resultsJson})='array' AND ${table.submittedAt} IS NOT NULL)
      )`,
    ),
    check(
      "specialization_assessments_threshold_ck",
      sql`${table.exitThresholdBpsSnapshot} BETWEEN 7500 AND 8800`,
    ),
    check(
      "specialization_assessments_threshold_json_ck",
      sql`json_valid(${table.thresholdPolicyJsonSnapshot}) AND json_type(${table.thresholdPolicyJsonSnapshot})='object'`,
    ),
    check(
      "specialization_assessments_evidence_ck",
      sql`${table.evidenceStatus}='server_item_grading'`,
    ),
    check(
      "specialization_assessments_no_formal_mastery_ck",
      sql`${table.formalMastery}=0`,
    ),
  ],
);

export const specializationAssessmentItems = sqliteTable(
  "specialization_assessment_items",
  {
    id: text("id").primaryKey(),
    assessmentId: text("assessment_id")
      .notNull()
      .references(() => specializationAssessments.id, { onDelete: "cascade" }),
    programTopicId: text("program_topic_id")
      .notNull()
      .references(() => specializationProgramTopics.id, {
        onDelete: "restrict",
      }),
    assessmentItemId: text("assessment_item_id")
      .notNull()
      .references(() => remediationAssessmentItems.id, { onDelete: "restrict" }),
    itemOrder: integer("item_order").notNull(),
    questionTypeSnapshot: text("question_type_snapshot").notNull(),
    maxPointsX100Snapshot: integer("max_points_x100_snapshot").notNull(),
    promptSnapshot: text("prompt_snapshot").notNull(),
    optionsSnapshotJson: text("options_snapshot_json"),
    responseSchemaSnapshotJson: text("response_schema_snapshot_json").notNull(),
    gradingSpecSnapshotJson: text("grading_spec_snapshot_json").notNull(),
    expectedAnswerSnapshot: text("expected_answer_snapshot").notNull(),
    explanationSnapshot: text("explanation_snapshot").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("specialization_assessment_items_assessment_order_uq").on(
      table.assessmentId,
      table.itemOrder,
    ),
    uniqueIndex("specialization_assessment_items_assessment_source_uq").on(
      table.assessmentId,
      table.assessmentItemId,
    ),
    check("specialization_assessment_items_order_ck", sql`${table.itemOrder} > 0`),
    check(
      "specialization_assessment_items_points_ck",
      sql`${table.maxPointsX100Snapshot} > 0`,
    ),
    check(
      "specialization_assessment_items_options_json_ck",
      sql`${table.optionsSnapshotJson} IS NULL OR (json_valid(${table.optionsSnapshotJson}) AND json_type(${table.optionsSnapshotJson})='array')`,
    ),
    check(
      "specialization_assessment_items_response_json_ck",
      sql`json_valid(${table.responseSchemaSnapshotJson}) AND json_type(${table.responseSchemaSnapshotJson})='object'`,
    ),
    check(
      "specialization_assessment_items_grading_json_ck",
      sql`json_valid(${table.gradingSpecSnapshotJson}) AND json_type(${table.gradingSpecSnapshotJson})='object'`,
    ),
  ],
);

// 0055: deterministic topic classification and an auditable queue for
// specialization content that is missing or still ambiguous. Agent output is
// candidate-only and never creates approved teaching or scoring content.
export const specializationTopicAgentRuns = sqliteTable(
  "specialization_topic_agent_runs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    programId: text("program_id")
      .notNull()
      .references(() => specializationPrograms.id, { onDelete: "cascade" }),
    agentVersion: text("agent_version").notNull(),
    inputJson: text("input_json").notNull(),
    outputJson: text("output_json").notNull(),
    status: text("status").notNull(),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    createdAt: createdAt(),
  },
  (table) => [
    index("specialization_topic_agent_runs_session_idx").on(
      table.sessionId,
      table.createdAt,
    ),
    index("specialization_topic_agent_runs_program_idx").on(
      table.programId,
      table.createdAt,
    ),
    check(
      "specialization_topic_agent_input_json_ck",
      sql`json_valid(${table.inputJson}) AND json_type(${table.inputJson})='array'`,
    ),
    check(
      "specialization_topic_agent_output_json_ck",
      sql`json_valid(${table.outputJson}) AND json_type(${table.outputJson})='object'`,
    ),
    check(
      "specialization_topic_agent_status_ck",
      sql`${table.status} IN ('succeeded','needs_review','failed')`,
    ),
    check(
      "specialization_topic_agent_review_ck",
      sql`${table.humanReviewRequired}=1`,
    ),
  ],
);

export const specializationContentGaps = sqliteTable(
  "specialization_content_gaps",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    programId: text("program_id")
      .notNull()
      .references(() => specializationPrograms.id, { onDelete: "cascade" }),
    programTopicId: text("program_topic_id")
      .notNull()
      .references(() => specializationProgramTopics.id, { onDelete: "cascade" }),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => specializationTopicAgentRuns.id, { onDelete: "restrict" }),
    requestedTopic: text("requested_topic").notNull(),
    normalizedTopic: text("normalized_topic").notNull(),
    canonicalNodeId: text("canonical_node_id").references(() => knowledgeNodes.id, {
      onDelete: "restrict",
    }),
    classificationStatus: text("classification_status").notNull(),
    gapType: text("gap_type").notNull(),
    status: text("status").notNull().default("open"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    detailsJson: text("details_json").notNull().default("{}"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("specialization_content_gaps_topic_uq").on(table.programTopicId),
    index("specialization_content_gaps_queue_idx").on(
      table.status,
      table.reviewStatus,
      table.gapType,
      table.createdAt,
    ),
    index("specialization_content_gaps_node_idx").on(
      table.canonicalNodeId,
      table.status,
    ),
    check(
      "specialization_content_gaps_classification_ck",
      sql`${table.classificationStatus} IN ('exact_title','unique_contains','pending_classification')`,
    ),
    check(
      "specialization_content_gaps_type_ck",
      sql`${table.gapType} IN ('missing_training_content','missing_assessment_items','topic_pending_classification')`,
    ),
    check(
      "specialization_content_gaps_status_ck",
      sql`${table.status} IN ('open','resolved','rejected')`,
    ),
    check(
      "specialization_content_gaps_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
    check(
      "specialization_content_gaps_human_review_ck",
      sql`${table.humanReviewRequired}=1`,
    ),
    check(
      "specialization_content_gaps_details_json_ck",
      sql`json_valid(${table.detailsJson}) AND json_type(${table.detailsJson})='object'`,
    ),
    check(
      "specialization_content_gaps_node_ck",
      sql`(${table.classificationStatus}='pending_classification' AND ${table.canonicalNodeId} IS NULL) OR (${table.classificationStatus}<>'pending_classification' AND ${table.canonicalNodeId} IS NOT NULL)`,
    ),
  ],
);

// 0061: immutable coverage snapshots make every taxonomy node's state
// explicit, while candidate briefs remain isolated from product content until
// a separately reviewed content package is integrated.
export const specializationTaxonomyCoverageSnapshots = sqliteTable(
  "specialization_taxonomy_coverage_snapshots",
  {
    id: text("id").primaryKey(),
    grade: text("grade").notNull(),
    track: text("track").notNull(),
    subject: text("subject").notNull(),
    taxonomyVersion: text("taxonomy_version").notNull(),
    sourceDigest: text("source_digest").notNull(),
    nodeCount: integer("node_count").notNull(),
    explicitStateCount: integer("explicit_state_count").notNull(),
    trainableNodeCount: integer("trainable_node_count").notNull(),
    approvedReadyCount: integer("approved_ready_count").notNull().default(0),
    demoOnlyCount: integer("demo_only_count").notNull().default(0),
    missingCount: integer("missing_count").notNull().default(0),
    coverageComplete: integer("coverage_complete", { mode: "boolean" })
      .notNull()
      .default(false),
    publicationReady: integer("publication_ready", { mode: "boolean" })
      .notNull()
      .default(false),
    generatorVersion: text("generator_version").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("specialization_taxonomy_snapshots_scope_digest_uq").on(
      table.grade,
      table.track,
      table.subject,
      table.taxonomyVersion,
      table.sourceDigest,
    ),
    index("specialization_taxonomy_snapshots_scope_created_idx").on(
      table.grade,
      table.track,
      table.subject,
      table.createdAt,
    ),
    check(
      "specialization_taxonomy_snapshots_digest_ck",
      sql`${table.sourceDigest} GLOB '[0-9a-f]*' AND length(${table.sourceDigest})=64`,
    ),
    check(
      "specialization_taxonomy_snapshots_counts_ck",
      sql`${table.nodeCount} > 0 AND ${table.explicitStateCount} BETWEEN 0 AND ${table.nodeCount} AND ${table.trainableNodeCount} BETWEEN 0 AND ${table.nodeCount} AND ${table.approvedReadyCount} BETWEEN 0 AND ${table.trainableNodeCount} AND ${table.demoOnlyCount} BETWEEN 0 AND ${table.trainableNodeCount} AND ${table.missingCount} BETWEEN 0 AND ${table.trainableNodeCount}`,
    ),
    check(
      "specialization_taxonomy_snapshots_coverage_ck",
      sql`${table.coverageComplete} IN (0,1) AND (${table.coverageComplete}=0 OR ${table.explicitStateCount}=${table.nodeCount})`,
    ),
    check(
      "specialization_taxonomy_snapshots_publication_ck",
      sql`${table.publicationReady} IN (0,1) AND (${table.publicationReady}=0 OR (${table.coverageComplete}=1 AND ${table.approvedReadyCount}=${table.trainableNodeCount}))`,
    ),
  ],
);

export const specializationTaxonomyCoverageRows = sqliteTable(
  "specialization_taxonomy_coverage_rows",
  {
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => specializationTaxonomyCoverageSnapshots.id, {
        onDelete: "restrict",
      }),
    knowledgeNodeId: text("knowledge_node_id")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "restrict" }),
    nodeTitleSnapshot: text("node_title_snapshot").notNull(),
    nodeKind: text("node_kind").notNull(),
    taxonomyReviewStatus: text("taxonomy_review_status").notNull(),
    trainingContentStatus: text("training_content_status").notNull(),
    assessmentStatus: text("assessment_status").notNull(),
    productStatus: text("product_status").notNull(),
    contentCardIdsJson: text("content_card_ids_json").notNull().default("[]"),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.snapshotId, table.knowledgeNodeId] }),
    index("specialization_taxonomy_rows_status_idx").on(
      table.snapshotId,
      table.productStatus,
      table.trainingContentStatus,
      table.assessmentStatus,
    ),
    index("specialization_taxonomy_rows_node_idx").on(
      table.knowledgeNodeId,
      table.createdAt,
    ),
    check(
      "specialization_taxonomy_rows_kind_ck",
      sql`${table.nodeKind} IN ('root','knowledge_domain','knowledge_point','unknown')`,
    ),
    check(
      "specialization_taxonomy_rows_review_ck",
      sql`${table.taxonomyReviewStatus} IN ('candidate','approved','rejected','unknown')`,
    ),
    check(
      "specialization_taxonomy_rows_training_ck",
      sql`${table.trainingContentStatus} IN ('scope_only','missing','demo_only','candidate_queued','approved','rejected')`,
    ),
    check(
      "specialization_taxonomy_rows_assessment_ck",
      sql`${table.assessmentStatus} IN ('scope_only','missing','demo_only','candidate_queued','approved','rejected')`,
    ),
    check(
      "specialization_taxonomy_rows_product_ck",
      sql`${table.productStatus} IN ('not_trainable','blocked_pending_content','blocked_pending_review','ready')`,
    ),
    check(
      "specialization_taxonomy_rows_content_json_ck",
      sql`json_valid(${table.contentCardIdsJson}) AND json_type(${table.contentCardIdsJson})='array'`,
    ),
    check(
      "specialization_taxonomy_rows_evidence_json_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
    check(
      "specialization_taxonomy_rows_review_required_ck",
      sql`${table.humanReviewRequired} IN (0,1)`,
    ),
    check(
      "specialization_taxonomy_rows_product_eligible_ck",
      sql`${table.productEligible} IN (0,1) AND (${table.productEligible}=0 OR (${table.nodeKind}='knowledge_point' AND ${table.taxonomyReviewStatus}='approved' AND ${table.trainingContentStatus}='approved' AND ${table.assessmentStatus}='approved' AND ${table.productStatus}='ready' AND ${table.humanReviewRequired}=0))`,
    ),
  ],
);

export const specializationContentCandidateQueue = sqliteTable(
  "specialization_content_candidate_queue",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    programId: text("program_id")
      .notNull()
      .references(() => specializationPrograms.id, { onDelete: "cascade" }),
    programTopicId: text("program_topic_id")
      .notNull()
      .references(() => specializationProgramTopics.id, { onDelete: "cascade" }),
    gapId: text("gap_id")
      .notNull()
      .references(() => specializationContentGaps.id, { onDelete: "cascade" }),
    canonicalNodeId: text("canonical_node_id").references(() => knowledgeNodes.id, {
      onDelete: "restrict",
    }),
    requestedTopic: text("requested_topic").notNull(),
    normalizedTopic: text("normalized_topic").notNull(),
    candidateKind: text("candidate_kind").notNull(),
    candidatePayloadJson: text("candidate_payload_json").notNull(),
    workflowStatus: text("workflow_status")
      .notNull()
      .default("candidate_brief_generated"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    agentVersion: text("agent_version").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("specialization_candidate_queue_topic_uq").on(table.programTopicId),
    uniqueIndex("specialization_candidate_queue_gap_uq").on(table.gapId),
    index("specialization_candidate_queue_review_idx").on(
      table.reviewStatus,
      table.candidateKind,
      table.createdAt,
    ),
    index("specialization_candidate_queue_node_idx").on(
      table.canonicalNodeId,
      table.createdAt,
    ),
    check(
      "specialization_candidate_queue_kind_ck",
      sql`${table.candidateKind} IN ('taxonomy_classification_brief','training_and_assessment_bundle_brief')`,
    ),
    check(
      "specialization_candidate_queue_payload_ck",
      sql`json_valid(${table.candidatePayloadJson}) AND json_type(${table.candidatePayloadJson})='object' AND json_extract(${table.candidatePayloadJson},'$.candidateOnly')=1 AND json_extract(${table.candidatePayloadJson},'$.teachingContentGenerated')=0 AND json_extract(${table.candidatePayloadJson},'$.productEligible')=0`,
    ),
    check(
      "specialization_candidate_queue_workflow_ck",
      sql`${table.workflowStatus}='candidate_brief_generated'`,
    ),
    check(
      "specialization_candidate_queue_review_ck",
      sql`${table.reviewStatus}='pending_review' AND ${table.humanReviewRequired}=1`,
    ),
    check(
      "specialization_candidate_queue_product_ck",
      sql`${table.productEligible}=0 AND ${table.formalMastery}=0`,
    ),
  ],
);

export const specializationContentCandidateQueueEvents = sqliteTable(
  "specialization_content_candidate_queue_events",
  {
    id: text("id").primaryKey(),
    candidateId: text("candidate_id")
      .notNull()
      .references(() => specializationContentCandidateQueue.id, {
        onDelete: "cascade",
      }),
    sessionId: text("session_id")
      .notNull()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    actorKind: text("actor_kind").notNull(),
    reviewerRef: text("reviewer_ref"),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    createdAt: createdAt(),
  },
  (table) => [
    index("specialization_candidate_events_current_idx").on(
      table.candidateId,
      table.createdAt,
    ),
    check(
      "specialization_candidate_events_type_ck",
      sql`${table.eventType} IN ('queued','authoring_started','candidate_generated','review_requested','returned_for_changes','approved_for_content_integration','rejected')`,
    ),
    check(
      "specialization_candidate_events_actor_ck",
      sql`${table.actorKind} IN ('agent','human','system')`,
    ),
    check(
      "specialization_candidate_events_evidence_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
    check(
      "specialization_candidate_events_human_approval_ck",
      sql`${table.eventType}<>'approved_for_content_integration' OR (${table.actorKind}='human' AND length(trim(${table.reviewerRef})) > 0)`,
    ),
  ],
);

// 0052: official public grading-process evidence and candidate-only comparison.
// These tables intentionally cannot authorize formal item-level scoring.
export const gradingStandardSources = sqliteTable(
  "grading_standard_sources",
  {
    id: text("id").primaryKey(),
    authorityCode: text("authority_code").notNull(),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year"),
    title: text("title").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceKind: text("source_kind")
      .notNull()
      .default("official_public_process"),
    evidenceScope: text("evidence_scope").notNull(),
    publishedAt: text("published_at"),
    observedAt: integer("observed_at", { mode: "timestamp" }).notNull(),
    rightsStatus: text("rights_status")
      .notNull()
      .default("metadata_link_only"),
    contentCaptureStatus: text("content_capture_status")
      .notNull()
      .default("link_only_no_content_copy"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    formalScoringAuthority: integer("formal_scoring_authority", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    notes: text("notes").notNull(),
    contentDigest: text("content_digest")
      .notNull()
      .default("0000000000000000000000000000000000000000000000000000000000000000"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("grading_standard_sources_url_uq").on(table.sourceUrl),
    index("grading_standard_sources_scope_review_idx").on(
      table.partitionId,
      table.examYear,
      table.evidenceScope,
      table.reviewStatus,
    ),
    check(
      "grading_sources_kind_ck",
      sql`${table.sourceKind}='official_public_process'`,
    ),
    check(
      "grading_sources_scope_ck",
      sql`${table.evidenceScope} IN ('exam_design_public_commentary','public_marking_process','public_admission_rules','public_answering_guidance','public_exam_rules','historical_public_marking_faq')`,
    ),
    check(
      "grading_sources_rights_ck",
      sql`${table.rightsStatus}='metadata_link_only'`,
    ),
    check(
      "grading_sources_capture_ck",
      sql`${table.contentCaptureStatus}='link_only_no_content_copy'`,
    ),
    check(
      "grading_sources_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
    check(
      "grading_sources_no_formal_scoring_ck",
      sql`${table.formalScoringAuthority}=0`,
    ),
    check(
      "grading_sources_url_ck",
      sql`length(trim(${table.sourceUrl})) > 0`,
    ),
  ],
);

export const gradingStandardProfiles = sqliteTable(
  "grading_standard_profiles",
  {
    id: text("id").primaryKey(),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    scopeType: text("scope_type").notNull(),
    examYear: integer("exam_year").notNull(),
    gradeStage: text("grade_stage").notNull().default("g3"),
    track: text("track").notNull().default("gaokao"),
    subject: text("subject").notNull().default("all"),
    paperRegime: text("paper_regime").notNull(),
    title: text("title").notNull(),
    profileVersion: text("profile_version").notNull(),
    profileJson: text("profile_json").notNull(),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    formalScoringEligible: integer("formal_scoring_eligible", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    disclaimer: text("disclaimer").notNull(),
    contentDigest: text("content_digest")
      .notNull()
      .default("0000000000000000000000000000000000000000000000000000000000000000"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("grading_standard_profiles_scope_uq").on(
      table.partitionId,
      table.scopeType,
      table.examYear,
      table.gradeStage,
      table.track,
      table.subject,
      table.paperRegime,
      table.profileVersion,
    ),
    index("grading_standard_profiles_product_idx").on(
      table.examYear,
      table.subject,
      table.reviewStatus,
      table.productEligible,
    ),
    check(
      "grading_profiles_scope_ck",
      sql`${table.scopeType} IN ('national','regional')`,
    ),
    check(
      "grading_profiles_grade_ck",
      sql`${table.gradeStage} IN ('g1','g2','g3','all','unknown')`,
    ),
    check("grading_profiles_track_ck", sql`${table.track}='gaokao'`),
    check(
      "grading_profiles_json_ck",
      sql`json_valid(${table.profileJson}) AND json_type(${table.profileJson})='object'`,
    ),
    check(
      "grading_profiles_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
    check(
      "grading_profiles_human_review_ck",
      sql`${table.humanReviewRequired} IN (0,1)`,
    ),
    check(
      "grading_profiles_product_ck",
      sql`${table.productEligible} IN (0,1) AND (${table.productEligible}=0 OR ${table.reviewStatus}='approved')`,
    ),
    check(
      "grading_profiles_no_formal_scoring_ck",
      sql`${table.formalScoringEligible}=0`,
    ),
    check(
      "grading_profiles_pending_review_ck",
      sql`${table.reviewStatus}<>'pending_review' OR ${table.humanReviewRequired}=1`,
    ),
  ],
);

export const gradingStandardProfileSources = sqliteTable(
  "grading_standard_profile_sources",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => gradingStandardProfiles.id, { onDelete: "cascade" }),
    sourceId: text("source_id")
      .notNull()
      .references(() => gradingStandardSources.id, { onDelete: "restrict" }),
    evidenceRole: text("evidence_role").notNull(),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    evidenceLocatorJson: text("evidence_locator_json")
      .notNull()
      .default("{}"),
    contentDigest: text("content_digest")
      .notNull()
      .default("0000000000000000000000000000000000000000000000000000000000000000"),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.profileId, table.sourceId, table.evidenceRole] }),
    index("grading_standard_profile_sources_source_idx").on(
      table.sourceId,
      table.reviewStatus,
    ),
    check(
      "grading_profile_sources_role_ck",
      sql`${table.evidenceRole} IN ('national_public_context','regional_public_context','answering_guidance','historical_context')`,
    ),
    check(
      "grading_profile_sources_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
    check(
      "grading_profile_sources_locator_json_ck",
      sql`json_valid(${table.evidenceLocatorJson}) AND json_type(${table.evidenceLocatorJson})='object'`,
    ),
  ],
);

export const gradingStandardReviewEvents = sqliteTable(
  "grading_standard_review_events",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityKey: text("entity_key").notNull(),
    entityVersion: text("entity_version").notNull(),
    decision: text("decision").notNull(),
    contentDigest: text("content_digest").notNull(),
    reviewerRef: text("reviewer_ref").notNull(),
    reason: text("reason").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("grading_standard_review_events_entity_idx").on(
      table.entityType,
      table.entityKey,
      table.entityVersion,
      table.createdAt,
    ),
    check(
      "grading_review_events_entity_ck",
      sql`${table.entityType} IN ('source','profile_source','profile')`,
    ),
    check(
      "grading_review_events_decision_ck",
      sql`${table.decision} IN ('approved','rejected','returned_to_review','product_eligible','product_disabled')`,
    ),
    check(
      "grading_review_events_digest_ck",
      sql`length(${table.contentDigest})=64`,
    ),
    check(
      "grading_review_events_reviewer_ck",
      sql`length(trim(${table.reviewerRef}))>0`,
    ),
    check(
      "grading_review_events_reason_ck",
      sql`length(trim(${table.reason}))>0`,
    ),
  ],
);

export const gradingComparisonAgentRuns = sqliteTable(
  "grading_comparison_agent_runs",
  {
    id: text("id").primaryKey(),
    nationalProfileId: text("national_profile_id")
      .notNull()
      .references(() => gradingStandardProfiles.id, { onDelete: "restrict" }),
    regionalProfileId: text("regional_profile_id")
      .notNull()
      .references(() => gradingStandardProfiles.id, { onDelete: "restrict" }),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull(),
    inputDigest: text("input_digest").notNull(),
    agentVersion: text("agent_version").notNull(),
    status: text("status").notNull(),
    decisionStatus: text("decision_status").notNull().default("candidate"),
    humanReviewStatus: text("human_review_status").notNull().default("pending"),
    formalScoringEligible: integer("formal_scoring_eligible", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    errorCode: text("error_code"),
    createdAt: createdAt(),
  },
  (table) => [
    index("grading_comparison_agent_runs_scope_idx").on(
      table.partitionId,
      table.examYear,
      table.subject,
      table.createdAt,
    ),
    check(
      "grading_comparison_runs_profiles_ck",
      sql`${table.nationalProfileId}<>${table.regionalProfileId}`,
    ),
    check(
      "grading_comparison_runs_status_ck",
      sql`${table.status} IN ('succeeded','insufficient_approved_evidence','failed')`,
    ),
    check(
      "grading_comparison_runs_candidate_ck",
      sql`${table.decisionStatus}='candidate'`,
    ),
    check(
      "grading_comparison_runs_review_ck",
      sql`${table.humanReviewStatus}='pending'`,
    ),
    check(
      "grading_comparison_runs_no_formal_scoring_ck",
      sql`${table.formalScoringEligible}=0`,
    ),
  ],
);

export const gradingComparisonAgentOutputs = sqliteTable(
  "grading_comparison_agent_outputs",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => gradingComparisonAgentRuns.id, { onDelete: "cascade" }),
    outputKind: text("output_kind")
      .notNull()
      .default("national_local_public_process_comparison"),
    outputJson: text("output_json").notNull(),
    evidenceJson: text("evidence_json").notNull(),
    decisionStatus: text("decision_status").notNull().default("candidate"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    formalScoringEligible: integer("formal_scoring_eligible", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("grading_comparison_agent_outputs_run_uq").on(table.runId),
    check(
      "grading_comparison_outputs_kind_ck",
      sql`${table.outputKind}='national_local_public_process_comparison'`,
    ),
    check(
      "grading_comparison_outputs_json_ck",
      sql`json_valid(${table.outputJson}) AND json_type(${table.outputJson})='object'`,
    ),
    check(
      "grading_comparison_outputs_evidence_json_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='array'`,
    ),
    check(
      "grading_comparison_outputs_candidate_ck",
      sql`${table.decisionStatus}='candidate'`,
    ),
    check(
      "grading_comparison_outputs_review_ck",
      sql`${table.humanReviewRequired}=1`,
    ),
    check(
      "grading_comparison_outputs_no_formal_scoring_ck",
      sql`${table.formalScoringEligible}=0`,
    ),
  ],
);

export const gradingStandardGapLedger = sqliteTable(
  "grading_standard_gap_ledger",
  {
    id: text("id").primaryKey(),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull().default("all"),
    gapType: text("gap_type").notNull(),
    status: text("status").notNull().default("open"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    details: text("details").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("grading_standard_gap_ledger_scope_idx").on(
      table.partitionId,
      table.examYear,
      table.status,
      table.reviewStatus,
    ),
    check(
      "grading_gap_status_ck",
      sql`${table.status} IN ('open','resolved','not_publicly_available')`,
    ),
    check(
      "grading_gap_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
  ],
);

// 0056: exhaustive 31-region research inventory. These rows are staging
// evidence only; the schema forces product and formal-scoring eligibility off.
export const gradingStandardResearchCandidates = sqliteTable(
  "grading_standard_research_candidates",
  {
    id: text("id").primaryKey(),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    examYear: integer("exam_year").notNull(),
    subject: text("subject").notNull(),
    artifactType: text("artifact_type").notNull(),
    rawArtifactType: text("raw_artifact_type").notNull(),
    sourceUrl: text("source_url"),
    sourceTitle: text("source_title").notNull(),
    publisher: text("publisher").notNull(),
    publishedAt: text("published_at"),
    observedAt: text("observed_at").notNull(),
    evidenceSummary: text("evidence_summary").notNull(),
    evidenceScope: text("evidence_scope").notNull(),
    supportedClaimsJson: text("supported_claims_json").notNull().default("[]"),
    unsupportedClaimsJson: text("unsupported_claims_json")
      .notNull()
      .default("[]"),
    proposedProvenance: text("proposed_provenance").notNull(),
    researchStatus: text("research_status").notNull(),
    collectionStatus: text("collection_status").notNull(),
    rightsReviewBoundary: text("rights_review_boundary").notNull(),
    selectionReason: text("selection_reason").notNull(),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    promotionStatus: text("promotion_status").notNull().default("pending_review"),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    formalScoringAuthority: integer("formal_scoring_authority", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    inputPath: text("input_path").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("grading_research_scope_idx").on(
      table.partitionId,
      table.examYear,
      table.artifactType,
      table.collectionStatus,
    ),
    index("grading_research_review_idx").on(
      table.reviewStatus,
      table.promotionStatus,
      table.createdAt,
    ),
    uniqueIndex("grading_research_identity_uq").on(
      table.partitionId,
      table.artifactType,
      table.id,
    ),
    check(
      "grading_research_artifact_ck",
      sql`${table.artifactType} IN ('math_paper_assignment','marking_process','scoring_reference','answering_guidance')`,
    ),
    check(
      "grading_research_collection_ck",
      sql`${table.collectionStatus} IN ('candidate_pending_review','missing','not_publicly_available','rejected_lead')`,
    ),
    check(
      "grading_research_review_ck",
      sql`${table.reviewStatus} IN ('pending_review','approved','rejected')`,
    ),
    check(
      "grading_research_promotion_ck",
      sql`${table.promotionStatus} IN ('pending_review','promoted','not_eligible')`,
    ),
    check(
      "grading_research_claims_json_ck",
      sql`json_valid(${table.supportedClaimsJson}) AND json_type(${table.supportedClaimsJson})='array' AND json_valid(${table.unsupportedClaimsJson}) AND json_type(${table.unsupportedClaimsJson})='array'`,
    ),
    check(
      "grading_research_no_product_ck",
      sql`${table.productEligible}=0`,
    ),
    check(
      "grading_research_no_formal_scoring_ck",
      sql`${table.formalScoringAuthority}=0`,
    ),
  ],
);

// 0063: secondary public leads from schools, teaching-research material,
// question banks and community platforms. These rows are research-only and
// are deliberately excluded from the product grading-context gate.
export const gradingAuxiliaryReferenceLeads = sqliteTable(
  "grading_auxiliary_reference_leads",
  {
    id: text("id").primaryKey(),
    examYear: integer("exam_year"),
    subjectScope: text("subject_scope").notNull(),
    sourceTier: text("source_tier").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title").notNull(),
    publisher: text("publisher").notNull(),
    publishedAt: text("published_at"),
    observedAt: text("observed_at").notNull(),
    regionCoverageBasis: text("region_coverage_basis").notNull(),
    artifactType: text("artifact_type").notNull(),
    normalizedArtifactType: text("normalized_artifact_type").notNull(),
    evidenceSummary: text("evidence_summary").notNull(),
    usableScope: text("usable_scope").notNull(),
    supportedClaimsJson: text("supported_claims_json").notNull().default("[]"),
    unsupportedClaimsJson: text("unsupported_claims_json")
      .notNull()
      .default("[]"),
    candidateSignalsJson: text("candidate_signals_json").notNull().default("[]"),
    sourceRightsStatus: text("source_rights_status").notNull(),
    rightsReviewBoundary: text("rights_review_boundary").notNull(),
    verificationStatus: text("verification_status").notNull(),
    normalizedVerificationStatus: text("normalized_verification_status").notNull(),
    verificationMethod: text("verification_method").notNull(),
    rightsStatus: text("rights_status").notNull().default("metadata_link_only"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    formalScoringAuthority: integer("formal_scoring_authority", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    inputPath: text("input_path").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("grading_auxiliary_scope_idx").on(
      table.examYear,
      table.subjectScope,
      table.normalizedArtifactType,
    ),
    index("grading_auxiliary_tier_review_idx").on(
      table.sourceTier,
      table.verificationStatus,
      table.reviewStatus,
    ),
    uniqueIndex("grading_auxiliary_url_uq").on(table.sourceUrl),
    check(
      "grading_auxiliary_subject_ck",
      sql`${table.subjectScope} IN ('math','all_subjects_with_math')`,
    ),
    check(
      "grading_auxiliary_tier_ck",
      sql`${table.sourceTier} IN ('official_primary','school_or_teaching_research','commercial_question_bank','community')`,
    ),
    check(
      "grading_auxiliary_artifact_ck",
      sql`${table.normalizedArtifactType} IN ('step_scoring_example','answer_analysis','marking_commentary','answering_guidance','regional_paper_archive','platform_capability')`,
    ),
    check(
      "grading_auxiliary_coverage_basis_ck",
      sql`${table.regionCoverageBasis} IN ('direct_region_source','multi_region_summary','source_claimed_aggregate_mapping','national_generic','national_paper_family_claim')`,
    ),
    check(
      "grading_auxiliary_verification_ck",
      sql`${table.normalizedVerificationStatus} IN ('content_excerpt_verified','metadata_verified','unverified_claim')`,
    ),
    check(
      "grading_auxiliary_json_ck",
      sql`json_valid(${table.supportedClaimsJson}) AND json_type(${table.supportedClaimsJson})='array' AND json_valid(${table.unsupportedClaimsJson}) AND json_type(${table.unsupportedClaimsJson})='array' AND json_valid(${table.candidateSignalsJson}) AND json_type(${table.candidateSignalsJson})='array'`,
    ),
    check(
      "grading_auxiliary_rights_ck",
      sql`${table.rightsStatus}='metadata_link_only'`,
    ),
    check(
      "grading_auxiliary_review_ck",
      sql`${table.reviewStatus}='pending_review'`,
    ),
    check(
      "grading_auxiliary_no_product_ck",
      sql`${table.productEligible}=0`,
    ),
    check(
      "grading_auxiliary_no_formal_scoring_ck",
      sql`${table.formalScoringAuthority}=0`,
    ),
  ],
);

export const gradingAuxiliaryReferenceRegions = sqliteTable(
  "grading_auxiliary_reference_regions",
  {
    leadId: text("lead_id")
      .notNull()
      .references(() => gradingAuxiliaryReferenceLeads.id, {
        onDelete: "cascade",
      }),
    partitionId: text("partition_id")
      .notNull()
      .references(() => examDataPartitions.id, { onDelete: "restrict" }),
    regionCode: text("region_code").notNull(),
    coverageBasis: text("coverage_basis").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.leadId, table.partitionId] }),
    index("grading_auxiliary_regions_scope_idx").on(
      table.partitionId,
      table.coverageBasis,
      table.createdAt,
    ),
    check(
      "grading_auxiliary_regions_code_ck",
      sql`${table.regionCode}='CN' OR ${table.regionCode} GLOB 'CN-[0-9][0-9]'`,
    ),
    check(
      "grading_auxiliary_regions_basis_ck",
      sql`${table.coverageBasis} IN ('direct_region_source','multi_region_summary','source_claimed_aggregate_mapping','national_generic','national_paper_family_claim')`,
    ),
  ],
);

// 0064: product-owner approval for protected internal preview only. Policies
// are continuous so later contract-valid candidates do not need a volume cap,
// while formal, public and human-review gates remain permanently unsatisfied.
export const internalPreviewApprovalPolicies = sqliteTable(
  "internal_preview_approval_policies",
  {
    id: text("id").primaryKey(),
    policyVersion: text("policy_version").notNull(),
    scopeKey: text("scope_key").notNull(),
    scopeTitle: text("scope_title").notNull(),
    coverageMode: text("coverage_mode")
      .notNull()
      .default("continuous_candidate_scope"),
    selectorJson: text("selector_json").notNull().default("{}"),
    eligibleStatusesJson: text("eligible_statuses_json").notNull(),
    blockedStatusesJson: text("blocked_statuses_json").notNull(),
    contractValidationRequired: integer("contract_validation_required", {
      mode: "boolean",
    })
      .notNull()
      .default(true),
    ownerApprovalOnly: integer("owner_approval_only", { mode: "boolean" })
      .notNull()
      .default(true),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" })
      .notNull()
      .default(true),
    productEligible: integer("product_eligible", { mode: "boolean" })
      .notNull()
      .default(false),
    formalCourse: integer("formal_course", { mode: "boolean" })
      .notNull()
      .default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" })
      .notNull()
      .default(false),
    formalScoring: integer("formal_scoring", { mode: "boolean" })
      .notNull()
      .default(false),
    publicCatalogEligible: integer("public_catalog_eligible", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    publicLaunchApproved: integer("public_launch_approved", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    effectiveAt: integer("effective_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("internal_preview_policy_scope_version_uq").on(
      table.scopeKey,
      table.policyVersion,
    ),
    index("internal_preview_policy_scope_effective_idx").on(
      table.scopeKey,
      table.effectiveAt,
    ),
    check(
      "internal_preview_policy_version_ck",
      sql`length(trim(${table.policyVersion})) > 0`,
    ),
    check(
      "internal_preview_policy_scope_ck",
      sql`${table.scopeKey} IN ('g1_math_candidate_path','g3_math_complete_candidate','methodology_analysis_candidates','methodology_teacher_inventory_candidates','g3_nine_subject_knowledge_graph_candidates','g3_math_remediation_demo_candidates','specialization_content_candidates','nationwide_grading_research_candidates','grading_auxiliary_research_candidates')`,
    ),
    check(
      "internal_preview_policy_coverage_ck",
      sql`${table.coverageMode}='continuous_candidate_scope'`,
    ),
    check(
      "internal_preview_policy_json_ck",
      sql`json_valid(${table.selectorJson}) AND json_type(${table.selectorJson})='object' AND json_valid(${table.eligibleStatusesJson}) AND json_type(${table.eligibleStatusesJson})='array' AND json_array_length(${table.eligibleStatusesJson}) > 0 AND json_valid(${table.blockedStatusesJson}) AND json_type(${table.blockedStatusesJson})='array' AND json_array_length(${table.blockedStatusesJson}) > 0`,
    ),
    check(
      "internal_preview_policy_safety_ck",
      sql`${table.contractValidationRequired}=1 AND ${table.ownerApprovalOnly}=1 AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalCourse}=0 AND ${table.formalMastery}=0 AND ${table.formalScoring}=0 AND ${table.publicCatalogEligible}=0 AND ${table.publicLaunchApproved}=0`,
    ),
    check(
      "internal_preview_policy_time_ck",
      sql`${table.effectiveAt} > 0`,
    ),
  ],
);

export const internalPreviewApprovalEvents = sqliteTable(
  "internal_preview_approval_events",
  {
    id: text("id").primaryKey(),
    policyId: text("policy_id")
      .notNull()
      .references(() => internalPreviewApprovalPolicies.id, {
        onDelete: "restrict",
      }),
    decision: text("decision").notNull(),
    actorType: text("actor_type").notNull().default("product_owner"),
    actorRef: text("actor_ref").notNull(),
    instructionSource: text("instruction_source").notNull(),
    reason: text("reason").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [
    uniqueIndex("internal_preview_event_policy_decision_time_uq").on(
      table.policyId,
      table.decision,
      table.createdAt,
    ),
    index("internal_preview_event_policy_time_idx").on(
      table.policyId,
      table.createdAt,
    ),
    check(
      "internal_preview_event_decision_ck",
      sql`${table.decision} IN ('owner_approved_for_internal_preview','revoked')`,
    ),
    check(
      "internal_preview_event_actor_ck",
      sql`${table.actorType}='product_owner'`,
    ),
    check(
      "internal_preview_event_source_ck",
      sql`length(trim(${table.actorRef})) > 0 AND length(trim(${table.instructionSource})) > 0 AND length(trim(${table.reason})) > 0`,
    ),
    check(
      "internal_preview_event_time_ck",
      sql`${table.createdAt} > 0`,
    ),
  ],
);

// 0054: provider-agnostic production subject and data-lifecycle boundary.
// Only keyed, provider-scoped pseudonymous digests are stored; plaintext or
// plainly hashed guessable identifiers do not belong here. Lifecycle events remain append-only after a
// subject's content-bearing session rows have been erased.
export const productionSubjects = sqliteTable(
  "production_subjects",
  {
    id: text("id").primaryKey(),
    identityKind: text("identity_kind").notNull(),
    providerKey: text("provider_key").notNull(),
    providerSubjectHash: text("provider_subject_hash").notNull(),
    status: text("status").notNull().default("active"),
    retentionClass: text("retention_class").notNull(),
    deletionRequestedAt: integer("deletion_requested_at", { mode: "timestamp" }),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("production_subjects_provider_hash_uq").on(
      table.providerKey,
      table.providerSubjectHash,
    ),
    index("production_subjects_status_retention_idx").on(
      table.status,
      table.retentionClass,
      table.updatedAt,
    ),
    check(
      "production_subjects_kind_ck",
      sql`${table.identityKind} IN ('anonymous','external')`,
    ),
    check(
      "production_subjects_status_ck",
      sql`${table.status} IN ('active','deletion_requested','deleted')`,
    ),
    check(
      "production_subjects_retention_ck",
      sql`${table.retentionClass} IN ('anonymous_24h','account_managed','legal_hold_review')`,
    ),
    check(
      "production_subjects_hash_ck",
      sql`length(${table.providerSubjectHash}) >= 32`,
    ),
    check(
      "production_subjects_deleted_time_ck",
      sql`${table.status}<>'deleted' OR ${table.deletedAt} IS NOT NULL`,
    ),
    check(
      "production_subjects_requested_time_ck",
      sql`${table.status}='active' OR ${table.deletionRequestedAt} IS NOT NULL`,
    ),
  ],
);

export const productionSubjectSessions = sqliteTable(
  "production_subject_sessions",
  {
    sessionId: text("session_id")
      .primaryKey()
      .references(() => appSessions.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => productionSubjects.id, { onDelete: "restrict" }),
    linkedAt: integer("linked_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("production_subject_sessions_subject_idx").on(
      table.subjectId,
      table.linkedAt,
    ),
  ],
);

export const productionSubjectLifecycleEvents = sqliteTable(
  "production_subject_lifecycle_events",
  {
    id: text("id").primaryKey(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => productionSubjects.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(),
    actorType: text("actor_type").notNull(),
    sessionCount: integer("session_count").notNull().default(0),
    evidenceJson: text("evidence_json").notNull().default("{}"),
    occurredAt: integer("occurred_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("production_subject_lifecycle_subject_time_idx").on(
      table.subjectId,
      table.occurredAt,
    ),
    check(
      "production_subject_lifecycle_type_ck",
      sql`${table.eventType} IN ('registered','deletion_requested','deletion_completed','retention_expired','deletion_failed')`,
    ),
    check(
      "production_subject_lifecycle_actor_ck",
      sql`${table.actorType} IN ('system','subject','administrator')`,
    ),
    check(
      "production_subject_lifecycle_count_ck",
      sql`${table.sessionCount} >= 0`,
    ),
    check(
      "production_subject_lifecycle_evidence_ck",
      sql`json_valid(${table.evidenceJson}) AND json_type(${table.evidenceJson})='object'`,
    ),
  ],
);

// High-one mathematics remains a governed candidate preview.  The database
// constraints below intentionally make formal mastery/product eligibility
// impossible for this workflow until a later, separately reviewed migration.
export const g1MathPrograms = sqliteTable(
  "g1_math_programs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => profiles.id, { onDelete: "set null" }),
    routeId: text("route_id").notNull(),
    routeDigest: text("route_digest").notNull(),
    region: text("region").notNull(),
    examYear: integer("exam_year").notNull(),
    status: text("status").notNull().default("inventory_ready"),
    currentMode: text("current_mode"),
    exitThresholdBps: integer("exit_threshold_bps").notNull().default(8_000),
    thresholdPolicyJson: text("threshold_policy_json").notNull().default("{}"),
    thresholdAgentVersion: text("threshold_agent_version").notNull(),
    thresholdEvidenceRoundCount: integer("threshold_evidence_round_count").notNull().default(0),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("g1_math_programs_scope_uq").on(table.sessionId, table.routeId, table.region, table.examYear),
    index("g1_math_programs_session_updated_idx").on(table.sessionId, table.updatedAt),
    check("g1_math_programs_route_digest_ck", sql`length(${table.routeDigest})=64 AND lower(${table.routeDigest})=${table.routeDigest}`),
    check("g1_math_programs_year_ck", sql`${table.examYear} BETWEEN 2020 AND 2100`),
    check("g1_math_programs_status_ck", sql`${table.status} IN ('inventory_ready','path_choice_ready','assessment_ready','pending_content','bridge_ready_candidate','g3_bridge_candidate','cancelled')`),
    check("g1_math_programs_mode_ck", sql`${table.currentMode} IS NULL OR ${table.currentMode} IN ('continue_new','check_old')`),
    check("g1_math_programs_threshold_ck", sql`${table.exitThresholdBps} BETWEEN 7500 AND 8800`),
    check("g1_math_programs_threshold_json_ck", sql`json_valid(${table.thresholdPolicyJson}) AND json_type(${table.thresholdPolicyJson})='object'`),
    check("g1_math_programs_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.reviewStatus}='pending_review' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
    check("g1_math_programs_version_ck", sql`${table.version} > 0`),
  ],
);

export const g1MathInventorySnapshots = sqliteTable(
  "g1_math_inventory_snapshots",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    snapshotVersion: integer("snapshot_version").notNull(),
    statesJson: text("states_json").notNull(),
    learnedCount: integer("learned_count").notNull(),
    notLearnedCount: integer("not_learned_count").notNull(),
    inputDigest: text("input_digest").notNull(),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("g1_math_inventory_program_version_uq").on(table.programId, table.snapshotVersion),
    index("g1_math_inventory_session_created_idx").on(table.sessionId, table.createdAt),
    check("g1_math_inventory_version_ck", sql`${table.snapshotVersion} > 0`),
    check("g1_math_inventory_states_ck", sql`json_valid(${table.statesJson}) AND json_type(${table.statesJson})='array' AND json_array_length(${table.statesJson})=14`),
    check("g1_math_inventory_counts_ck", sql`${table.learnedCount} >= 0 AND ${table.notLearnedCount} >= 0 AND ${table.learnedCount} + ${table.notLearnedCount}=14`),
    check("g1_math_inventory_digest_ck", sql`length(${table.inputDigest})=64 AND lower(${table.inputDigest})=${table.inputDigest}`),
    check("g1_math_inventory_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathNodeProgress = sqliteTable(
  "g1_math_node_progress",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    nodeId: text("node_id").notNull(),
    nodeOrder: integer("node_order").notNull(),
    nodeTitle: text("node_title").notNull(),
    selfReportedState: text("self_reported_state").notNull(),
    progressStatus: text("progress_status").notNull(),
    lastCycleId: text("last_cycle_id"),
    lastAccuracyBps: integer("last_accuracy_bps"),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("g1_math_node_progress_program_node_uq").on(table.programId, table.nodeId),
    index("g1_math_node_progress_session_status_idx").on(table.sessionId, table.progressStatus, table.nodeOrder),
    check("g1_math_node_progress_order_ck", sql`${table.nodeOrder} BETWEEN 1 AND 14`),
    check("g1_math_node_progress_self_report_ck", sql`${table.selfReportedState} IN ('learned','not_learned')`),
    check("g1_math_node_progress_status_ck", sql`${table.progressStatus} IN ('self_reported_learned','needs_learning','candidate_practiced','candidate_checked','needs_explanation','pending_content')`),
    check("g1_math_node_progress_accuracy_ck", sql`${table.lastAccuracyBps} IS NULL OR ${table.lastAccuracyBps} BETWEEN 0 AND 10000`),
    check("g1_math_node_progress_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathPathCycles = sqliteTable(
  "g1_math_path_cycles",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    learningRoundId: text("learning_round_id").notNull().references(() => learningRounds.id, { onDelete: "cascade" }),
    cycleNumber: integer("cycle_number").notNull(),
    mode: text("mode").notNull(),
    assessmentKind: text("assessment_kind").notNull(),
    targetNodesJson: text("target_nodes_json").notNull(),
    status: text("status").notNull().default("assessment_ready"),
    exitThresholdBps: integer("exit_threshold_bps").notNull(),
    thresholdPolicyJson: text("threshold_policy_json").notNull(),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("g1_math_path_cycles_program_number_uq").on(table.programId, table.cycleNumber),
    uniqueIndex("g1_math_path_cycles_round_uq").on(table.learningRoundId),
    index("g1_math_path_cycles_session_created_idx").on(table.sessionId, table.createdAt),
    check("g1_math_path_cycles_number_ck", sql`${table.cycleNumber} > 0`),
    check("g1_math_path_cycles_mode_ck", sql`${table.mode} IN ('continue_new','check_old')`),
    check("g1_math_path_cycles_kind_ck", sql`${table.assessmentKind} IN ('layered_practice','diagnostic_check')`),
    check("g1_math_path_cycles_targets_ck", sql`json_valid(${table.targetNodesJson}) AND json_type(${table.targetNodesJson})='array' AND json_array_length(${table.targetNodesJson}) > 0`),
    check("g1_math_path_cycles_status_ck", sql`${table.status} IN ('assessment_ready','submitted_passed','needs_explanation','pending_content','bridge_ready_candidate')`),
    check("g1_math_path_cycles_threshold_ck", sql`${table.exitThresholdBps} BETWEEN 7500 AND 8800`),
    check("g1_math_path_cycles_policy_ck", sql`json_valid(${table.thresholdPolicyJson}) AND json_type(${table.thresholdPolicyJson})='object'`),
    check("g1_math_path_cycles_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathAssessmentSnapshots = sqliteTable(
  "g1_math_assessment_snapshots",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id").notNull().references(() => g1MathPathCycles.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    routeDigest: text("route_digest").notNull(),
    assessmentKind: text("assessment_kind").notNull(),
    itemsJson: text("items_json").notNull(),
    itemCount: integer("item_count").notNull(),
    exitThresholdBps: integer("exit_threshold_bps").notNull(),
    snapshotDigest: text("snapshot_digest").notNull(),
    gradingMode: text("grading_mode").notNull().default("server_snapshot_exact_v1"),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("g1_math_assessment_cycle_uq").on(table.cycleId),
    index("g1_math_assessment_session_created_idx").on(table.sessionId, table.createdAt),
    check("g1_math_assessment_route_digest_ck", sql`length(${table.routeDigest})=64 AND lower(${table.routeDigest})=${table.routeDigest}`),
    check("g1_math_assessment_kind_ck", sql`${table.assessmentKind} IN ('layered_practice','diagnostic_check')`),
    check("g1_math_assessment_items_ck", sql`json_valid(${table.itemsJson}) AND json_type(${table.itemsJson})='array' AND json_array_length(${table.itemsJson})=${table.itemCount} AND ${table.itemCount} > 0`),
    check("g1_math_assessment_threshold_ck", sql`${table.exitThresholdBps} BETWEEN 7500 AND 8800`),
    check("g1_math_assessment_digest_ck", sql`length(${table.snapshotDigest})=64 AND lower(${table.snapshotDigest})=${table.snapshotDigest}`),
    check("g1_math_assessment_grading_ck", sql`${table.gradingMode}='server_snapshot_exact_v1'`),
    check("g1_math_assessment_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathAssessmentSubmissions = sqliteTable(
  "g1_math_assessment_submissions",
  {
    id: text("id").primaryKey(),
    assessmentId: text("assessment_id").notNull().references(() => g1MathAssessmentSnapshots.id, { onDelete: "cascade" }),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id").notNull().references(() => g1MathPathCycles.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    answersJson: text("answers_json").notNull(),
    resultsJson: text("results_json").notNull(),
    correctCount: integer("correct_count").notNull(),
    totalCount: integer("total_count").notNull(),
    accuracyBps: integer("accuracy_bps").notNull(),
    thresholdBps: integer("threshold_bps").notNull(),
    passed: integer("passed", { mode: "boolean" }).notNull(),
    gradingMode: text("grading_mode").notNull().default("server_snapshot_exact_v1"),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("g1_math_submission_assessment_uq").on(table.assessmentId),
    index("g1_math_submission_session_created_idx").on(table.sessionId, table.createdAt),
    check("g1_math_submission_answers_ck", sql`json_valid(${table.answersJson}) AND json_type(${table.answersJson})='array'`),
    check("g1_math_submission_results_ck", sql`json_valid(${table.resultsJson}) AND json_type(${table.resultsJson})='array'`),
    check("g1_math_submission_counts_ck", sql`${table.totalCount} > 0 AND ${table.correctCount} BETWEEN 0 AND ${table.totalCount}`),
    check("g1_math_submission_accuracy_ck", sql`${table.accuracyBps} BETWEEN 0 AND 10000 AND ${table.accuracyBps}=CAST(round(${table.correctCount} * 10000.0 / ${table.totalCount}) AS integer)`),
    check("g1_math_submission_threshold_ck", sql`${table.thresholdBps} BETWEEN 7500 AND 8800`),
    check("g1_math_submission_pass_ck", sql`${table.passed} IN (0,1) AND ${table.passed}=CASE WHEN ${table.correctCount} * 10000 > ${table.totalCount} * ${table.thresholdBps} THEN 1 ELSE 0 END`),
    check("g1_math_submission_grading_ck", sql`${table.gradingMode}='server_snapshot_exact_v1'`),
    check("g1_math_submission_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathAgentRuns = sqliteTable(
  "g1_math_agent_runs",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id").references(() => g1MathPathCycles.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    runType: text("run_type").notNull(),
    agentVersion: text("agent_version").notNull(),
    status: text("status").notNull(),
    inputDigest: text("input_digest").notNull(),
    inputJson: text("input_json").notNull(),
    resultJson: text("result_json").notNull(),
    contentStatus: text("content_status").notNull().default("candidate_preview"),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("g1_math_agent_runs_session_created_idx").on(table.sessionId, table.createdAt),
    index("g1_math_agent_runs_program_type_idx").on(table.programId, table.runType, table.createdAt),
    check("g1_math_agent_runs_type_ck", sql`${table.runType} IN ('inventory_analysis','path_selection','assessment_generation','assessment_grading','g3_bridge')`),
    check("g1_math_agent_runs_status_ck", sql`${table.status} IN ('succeeded','pending_content','failed')`),
    check("g1_math_agent_runs_digest_ck", sql`length(${table.inputDigest})=64 AND lower(${table.inputDigest})=${table.inputDigest}`),
    check("g1_math_agent_runs_input_ck", sql`json_valid(${table.inputJson}) AND json_type(${table.inputJson})='object'`),
    check("g1_math_agent_runs_result_ck", sql`json_valid(${table.resultJson}) AND json_type(${table.resultJson})='object'`),
    check("g1_math_agent_runs_candidate_gate_ck", sql`${table.contentStatus}='candidate_preview' AND ${table.reviewStatus}='pending_review' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);

export const g1MathContentGaps = sqliteTable(
  "g1_math_content_gaps",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => g1MathPrograms.id, { onDelete: "cascade" }),
    cycleId: text("cycle_id").references(() => g1MathPathCycles.id, { onDelete: "cascade" }),
    agentRunId: text("agent_run_id").notNull().references(() => g1MathAgentRuns.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => appSessions.id, { onDelete: "cascade" }),
    nodeId: text("node_id"),
    gapType: text("gap_type").notNull(),
    status: text("status").notNull().default("open"),
    detailJson: text("detail_json").notNull(),
    reviewStatus: text("review_status").notNull().default("pending_review"),
    humanReviewRequired: integer("human_review_required", { mode: "boolean" }).notNull().default(true),
    productEligible: integer("product_eligible", { mode: "boolean" }).notNull().default(false),
    formalMastery: integer("formal_mastery", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    index("g1_math_content_gaps_session_status_idx").on(table.sessionId, table.status, table.createdAt),
    check("g1_math_content_gaps_type_ck", sql`${table.gapType} IN ('node_not_found','training_content_missing','assessment_content_missing','route_snapshot_mismatch')`),
    check("g1_math_content_gaps_status_ck", sql`${table.status} IN ('open','resolved')`),
    check("g1_math_content_gaps_detail_ck", sql`json_valid(${table.detailJson}) AND json_type(${table.detailJson})='object'`),
    check("g1_math_content_gaps_candidate_gate_ck", sql`${table.reviewStatus}='pending_review' AND ${table.humanReviewRequired}=1 AND ${table.productEligible}=0 AND ${table.formalMastery}=0`),
  ],
);
