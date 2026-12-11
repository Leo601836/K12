CREATE TABLE `ai_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`purpose` text NOT NULL,
	`context_id` text NOT NULL,
	`prompt_version` text NOT NULL,
	`content_version` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`status` text NOT NULL,
	`request_text` text,
	`response_json` text,
	`error_code` text,
	`input_tokens` integer,
	`output_tokens` integer,
	`latency_ms` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ai_runs_session_created_idx` ON `ai_runs` (`session_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ai_runs_status_created_idx` ON `ai_runs` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `app_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`consent_version` text DEFAULT 'public-demo-v1' NOT NULL,
	`last_seen_at` integer DEFAULT (unixepoch()) NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_sessions_token_hash_uq` ON `app_sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `app_sessions_expires_idx` ON `app_sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`task_id` text,
	`question_id` text,
	`question_key` text NOT NULL,
	`path_key` text NOT NULL,
	`answer` text NOT NULL,
	`reasoning` text,
	`is_correct` integer,
	`hint_level` integer DEFAULT 0 NOT NULL,
	`duration_seconds` integer,
	`result_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `attempts_session_path_idx` ON `attempts` (`session_id`,`path_key`,`created_at`);--> statement-breakpoint
CREATE INDEX `attempts_task_idx` ON `attempts` (`task_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text,
	`action` text NOT NULL,
	`resource_type` text NOT NULL,
	`resource_id` text,
	`outcome` text NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_session_created_idx` ON `audit_events` (`session_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `content_units` (
	`id` text PRIMARY KEY NOT NULL,
	`node_id` text NOT NULL,
	`title` text NOT NULL,
	`unit_type` text NOT NULL,
	`content_json` text NOT NULL,
	`rubric_json` text DEFAULT '{}' NOT NULL,
	`review_status` text DEFAULT 'draft' NOT NULL,
	`version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `content_units_node_idx` ON `content_units` (`node_id`,`review_status`);--> statement-breakpoint
CREATE TABLE `invites` (
	`id` text PRIMARY KEY NOT NULL,
	`space_id` text NOT NULL,
	`created_by_session_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`role` text DEFAULT 'student' NOT NULL,
	`max_uses` integer DEFAULT 30 NOT NULL,
	`use_count` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`space_id`) REFERENCES `spaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invites_code_hash_uq` ON `invites` (`code_hash`);--> statement-breakpoint
CREATE INDEX `invites_space_idx` ON `invites` (`space_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `knowledge_nodes` (
	`id` text PRIMARY KEY NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text DEFAULT 'math' NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`target_standard` text NOT NULL,
	`prerequisites_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'published' NOT NULL,
	`version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `knowledge_nodes_path_idx` ON `knowledge_nodes` (`grade`,`track`,`subject`,`status`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`experience_role` text,
	`onboarding_completed` integer DEFAULT false NOT NULL,
	`grade` text DEFAULT '高三' NOT NULL,
	`track` text DEFAULT 'gaokao' NOT NULL,
	`region` text DEFAULT '全国卷' NOT NULL,
	`compact_mode` integer DEFAULT false NOT NULL,
	`display_name` text DEFAULT '体验用户' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_session_uq` ON `profiles` (`session_id`);--> statement-breakpoint
CREATE TABLE `progress_claims` (
	`session_id` text NOT NULL,
	`node_id` text NOT NULL,
	`status` text DEFAULT 'insufficient_evidence' NOT NULL,
	`evidence_count` integer DEFAULT 0 NOT NULL,
	`missing_evidence_json` text DEFAULT '[]' NOT NULL,
	`rule_version` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`session_id`, `node_id`),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`node_id` text NOT NULL,
	`content_unit_id` text,
	`kind` text NOT NULL,
	`prompt` text NOT NULL,
	`options_json` text DEFAULT '[]' NOT NULL,
	`answer_rule_json` text NOT NULL,
	`explanation` text NOT NULL,
	`hints_json` text DEFAULT '[]' NOT NULL,
	`evidence_type` text NOT NULL,
	`review_status` text DEFAULT 'draft' NOT NULL,
	`version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`content_unit_id`) REFERENCES `content_units`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `questions_node_idx` ON `questions` (`node_id`,`review_status`);--> statement-breakpoint
CREATE TABLE `rate_limit_buckets` (
	`subject_hash` text NOT NULL,
	`action` text NOT NULL,
	`bucket` text NOT NULL,
	`request_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`subject_hash`, `action`, `bucket`)
);
--> statement-breakpoint
CREATE TABLE `space_members` (
	`space_id` text NOT NULL,
	`session_id` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`joined_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`space_id`, `session_id`),
	FOREIGN KEY (`space_id`) REFERENCES `spaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `space_members_session_idx` ON `space_members` (`session_id`,`role`);--> statement-breakpoint
CREATE TABLE `spaces` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_session_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`owner_session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `spaces_owner_idx` ON `spaces` (`owner_session_id`,`kind`);--> statement-breakpoint
CREATE TABLE `stage_progress` (
	`session_id` text NOT NULL,
	`path_key` text NOT NULL,
	`stage_id` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`response_text` text,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`session_id`, `path_key`, `stage_id`),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `task_assignments` (
	`task_id` text NOT NULL,
	`session_id` text NOT NULL,
	`status` text DEFAULT 'assigned' NOT NULL,
	`completed_at` integer,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`task_id`, `session_id`),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `task_progress` (
	`session_id` text NOT NULL,
	`task_key` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`completion_mode` text DEFAULT 'user_marked' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`session_id`, `task_key`),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`space_id` text NOT NULL,
	`creator_session_id` text NOT NULL,
	`node_id` text,
	`title` text NOT NULL,
	`instructions` text NOT NULL,
	`evidence_target` text NOT NULL,
	`audience` text DEFAULT 'all' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`due_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`space_id`) REFERENCES `spaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creator_session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tasks_space_idx` ON `tasks` (`space_id`,`status`);
--> statement-breakpoint
INSERT OR IGNORE INTO `knowledge_nodes` (
	`id`, `grade`, `track`, `subject`, `title`, `summary`, `target_standard`,
	`prerequisites_json`, `status`, `version`
) VALUES
(
	'node-h3-gaokao-function-property-v1', '高三', 'gaokao', 'math', '函数性质',
	'在给定区间与参数条件下判断函数单调性，并完整检查临界值与结论范围。',
	'能独立完成标准结构题，并写出区间、临界值与完整结论；掌握结论必须由多次作答证据支持。',
	'["函数概念","代数变形"]', 'published', 'math-function-property-v1'
),
(
	'node-h3-qiangji-function-property-v1', '高三', 'qiangji', 'math', '函数性质与参数结构',
	'把参数翻译为图像位置或代数约束，并说明必要性与充分性。',
	'能在陌生结构中完成参数转化、边界验证和完整推导；AI 反馈仅作形成性建议。',
	'["高考函数性质","参数分类"]', 'published', 'math-function-property-v1'
),
(
	'node-h1-competition-definition-v1', '高一', 'competition', 'math', '单调性定义与证明',
	'准确使用任意性、区间范围、前提和结论组织定义证明。',
	'能独立写出严格单调性的完整量词结构，并由教师或规则复核证明关键步骤。',
	'["集合与逻辑","函数概念"]', 'published', 'math-function-property-v1'
);
--> statement-breakpoint
INSERT OR IGNORE INTO `content_units` (
	`id`, `node_id`, `title`, `unit_type`, `content_json`, `rubric_json`,
	`review_status`, `version`
) VALUES
(
	'unit-h3-gaokao-monotonicity-v1',
	'node-h3-gaokao-function-property-v1',
	'函数单调性：从定义到参数迁移',
	'guided_lesson',
	'{"stages":["直觉","定义","例题","作业","方法","迁移"],"approvedContext":"在同一区间 I 内任取 x1<x2，若总有 f(x1)<f(x2)，则 f 在 I 上严格单调递增。"}',
	'{"required":["同一区间","任取两点","自变量先后","函数值严格关系"]}',
	'published',
	'math-monotonicity-v1'
);
--> statement-breakpoint
INSERT OR IGNORE INTO `questions` (
	`id`, `node_id`, `content_unit_id`, `kind`, `prompt`, `options_json`,
	`answer_rule_json`, `explanation`, `hints_json`, `evidence_type`,
	`review_status`, `version`
) VALUES
(
	'q-gaokao-monotonicity-v1',
	'node-h3-gaokao-function-property-v1',
	'unit-h3-gaokao-monotonicity-v1',
	'single_choice',
	'函数 f(x)=x²-2x 在下列哪个区间上严格单调递增？',
	'[{"id":"a","text":"(-∞,+∞)"},{"id":"b","text":"[1,+∞)"},{"id":"c","text":"(-∞,1]"},{"id":"d","text":"[0,2]"}]',
	'{"type":"exact","answer":"b"}',
	'f(x)=(x-1)²-1，对称轴为 x=1；在 [1,+∞) 上严格递增，端点 1 可以保留。',
	'["先确定对称轴，再判断目标区间位于哪一侧。","把函数配方为 (x-1)²-1。"]',
	'independent_standard',
	'published',
	'q-gaokao-monotonicity-v1'
),
(
	'q-qiangji-parameter-v1',
	'node-h3-qiangji-function-property-v1',
	NULL,
	'single_choice',
	'若函数 f(x)=x²-2ax 在 [1,+∞) 上单调递增，则参数 a 的取值范围是？',
	'[{"id":"a","text":"a≥1"},{"id":"b","text":"a≤1"},{"id":"c","text":"a>0"},{"id":"d","text":"a∈ℝ"}]',
	'{"type":"exact","answer":"b"}',
	'抛物线开口向上且对称轴为 x=a。要使 [1,+∞) 位于递增一侧，需要 a≤1。',
	'["把参数 a 翻译为对称轴位置。","比较对称轴 a 与区间左端点 1。"]',
	'independent_parameter',
	'published',
	'q-qiangji-parameter-v1'
),
(
	'q-competition-definition-v1',
	'node-h1-competition-definition-v1',
	NULL,
	'single_choice',
	'要用定义证明函数 f 在区间 I 上严格单调递增，下列哪组条件最完整？',
	'[{"id":"a","text":"存在 x₁<x₂，使 f(x₁)<f(x₂)"},{"id":"b","text":"任意 x₁,x₂∈I，都有 f(x₁)<f(x₂)"},{"id":"c","text":"任意 x₁,x₂∈I，若 x₁<x₂，则 f(x₁)<f(x₂)"},{"id":"d","text":"函数图像从左向右大致上升"}]',
	'{"type":"exact","answer":"c"}',
	'定义需要在同一区间内任取两点，并在 x₁<x₂ 的前提下推出 f(x₁)<f(x₂)。',
	'["依次检查量词、范围、前提和结论。"]',
	'definition_precision',
	'published',
	'q-competition-definition-v1'
);
