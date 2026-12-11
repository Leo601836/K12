CREATE TABLE `paper_analyses` (
	`id` text PRIMARY KEY NOT NULL,
	`paper_id` text NOT NULL,
	`session_id` text NOT NULL,
	`ai_run_id` text,
	`parse_version` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`prompt_version` text NOT NULL,
	`provider` text DEFAULT 'pending' NOT NULL,
	`model` text DEFAULT 'pending' NOT NULL,
	`result_json` text,
	`error_code` text,
	`stale_at` integer,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ai_run_id`) REFERENCES `ai_runs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `paper_analyses_paper_created_idx` ON `paper_analyses` (`paper_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `paper_analyses_session_status_idx` ON `paper_analyses` (`session_id`,`status`);--> statement-breakpoint
CREATE TABLE `paper_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`paper_id` text NOT NULL,
	`object_key` text NOT NULL,
	`display_name` text NOT NULL,
	`content_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`asset_order` integer NOT NULL,
	`page_count` integer,
	`processing_status` text DEFAULT 'uploaded' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paper_assets_object_key_uq` ON `paper_assets` (`object_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `paper_assets_paper_order_uq` ON `paper_assets` (`paper_id`,`asset_order`);--> statement-breakpoint
CREATE INDEX `paper_assets_paper_idx` ON `paper_assets` (`paper_id`);--> statement-breakpoint
CREATE INDEX `paper_assets_hash_idx` ON `paper_assets` (`sha256`);--> statement-breakpoint
CREATE TABLE `paper_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`title` text NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`region` text NOT NULL,
	`exam_year` text,
	`paper_type` text,
	`exam_date` text,
	`total_points_x100` integer,
	`status` text DEFAULT 'uploaded' NOT NULL,
	`current_parse_version` integer DEFAULT 0 NOT NULL,
	`last_error_code` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `paper_cases_session_created_idx` ON `paper_cases` (`session_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `paper_cases_session_status_idx` ON `paper_cases` (`session_id`,`status`);--> statement-breakpoint
CREATE TABLE `paper_items` (
	`id` text PRIMARY KEY NOT NULL,
	`paper_id` text NOT NULL,
	`source_asset_id` text,
	`parse_version` integer NOT NULL,
	`item_order` integer NOT NULL,
	`question_number` text NOT NULL,
	`prompt_text` text DEFAULT '' NOT NULL,
	`student_answer` text,
	`teacher_mark` text,
	`awarded_points_x100` integer,
	`max_points_x100` integer,
	`page_number` integer,
	`confidence_bps` integer,
	`review_status` text DEFAULT 'model_extracted' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_asset_id`) REFERENCES `paper_assets`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paper_items_paper_version_order_uq` ON `paper_items` (`paper_id`,`parse_version`,`item_order`);--> statement-breakpoint
CREATE INDEX `paper_items_paper_version_idx` ON `paper_items` (`paper_id`,`parse_version`);--> statement-breakpoint
CREATE TABLE `study_plan_items` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`item_order` integer NOT NULL,
	`source_finding_key` text,
	`title` text NOT NULL,
	`action_type` text NOT NULL,
	`instructions` text NOT NULL,
	`evidence_requirement` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `study_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `study_plan_items_plan_order_uq` ON `study_plan_items` (`plan_id`,`item_order`);--> statement-breakpoint
CREATE INDEX `study_plan_items_plan_status_idx` ON `study_plan_items` (`plan_id`,`status`);--> statement-breakpoint
CREATE TABLE `study_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`paper_id` text NOT NULL,
	`analysis_id` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`activated_at` integer,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `study_plans_session_status_idx` ON `study_plans` (`session_id`,`status`);--> statement-breakpoint
CREATE INDEX `study_plans_paper_idx` ON `study_plans` (`paper_id`,`created_at`);