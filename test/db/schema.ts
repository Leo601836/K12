import { sql } from "drizzle-orm";
import {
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
    region: text("region").notNull().default("全国卷"),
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
