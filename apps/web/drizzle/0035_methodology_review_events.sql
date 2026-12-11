CREATE TABLE `methodology_content_check_events` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`ingestion_run_id` text NOT NULL,
	`checked_at` integer NOT NULL,
	`availability_status` text NOT NULL CHECK (`availability_status` IN ('available','unavailable','restricted','not_found','unknown','error')),
	`source_surface` text NOT NULL CHECK (length(trim(`source_surface`)) > 0),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`)),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`ingestion_run_id`) REFERENCES `methodology_ingestion_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_content_check_events_identity_uq` ON `methodology_content_check_events` (`content_id`,`ingestion_run_id`,`checked_at`,`source_surface`);
--> statement-breakpoint
CREATE INDEX `methodology_content_check_events_content_checked_idx` ON `methodology_content_check_events` (`content_id`,`checked_at`);
--> statement-breakpoint
CREATE INDEX `methodology_content_check_events_run_status_idx` ON `methodology_content_check_events` (`ingestion_run_id`,`availability_status`,`checked_at`);
--> statement-breakpoint
CREATE TABLE `methodology_topic_link_review_events` (
	`id` text PRIMARY KEY NOT NULL,
	`observation_id` text NOT NULL,
	`topic_id` text NOT NULL,
	`relation_type` text DEFAULT 'teaches' NOT NULL,
	`decision` text NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`reviewer_type` text NOT NULL CHECK (`reviewer_type` IN ('system','model','teacher','academic_reviewer','editor','admin')),
	`rationale_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`rationale_json`)),
	`decided_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`observation_id`,`topic_id`,`relation_type`) REFERENCES `methodology_content_topic_links`(`observation_id`,`topic_id`,`relation_type`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_topic_link_review_events_identity_uq` ON `methodology_topic_link_review_events` (`observation_id`,`topic_id`,`relation_type`,`decided_at`,`reviewer_type`);
--> statement-breakpoint
CREATE INDEX `methodology_topic_link_review_events_link_time_idx` ON `methodology_topic_link_review_events` (`observation_id`,`topic_id`,`relation_type`,`decided_at`);
--> statement-breakpoint
CREATE INDEX `methodology_topic_link_review_events_decision_idx` ON `methodology_topic_link_review_events` (`topic_id`,`decision`,`decided_at`);
--> statement-breakpoint
CREATE TABLE `methodology_method_link_review_events` (
	`id` text PRIMARY KEY NOT NULL,
	`observation_id` text NOT NULL,
	`method_id` text NOT NULL,
	`decision` text NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`reviewer_type` text NOT NULL CHECK (`reviewer_type` IN ('system','model','teacher','academic_reviewer','editor','admin')),
	`rationale_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`rationale_json`)),
	`decided_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`observation_id`,`method_id`) REFERENCES `methodology_content_method_links`(`observation_id`,`method_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_method_link_review_events_identity_uq` ON `methodology_method_link_review_events` (`observation_id`,`method_id`,`decided_at`,`reviewer_type`);
--> statement-breakpoint
CREATE INDEX `methodology_method_link_review_events_link_time_idx` ON `methodology_method_link_review_events` (`observation_id`,`method_id`,`decided_at`);
--> statement-breakpoint
CREATE INDEX `methodology_method_link_review_events_decision_idx` ON `methodology_method_link_review_events` (`method_id`,`decision`,`decided_at`);
--> statement-breakpoint
CREATE TRIGGER `methodology_content_check_events_no_update`
BEFORE UPDATE ON `methodology_content_check_events`
BEGIN SELECT RAISE(ABORT,'methodology_content_check_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_check_events_no_delete`
BEFORE DELETE ON `methodology_content_check_events`
BEGIN SELECT RAISE(ABORT,'methodology_content_check_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_topic_link_review_events_no_update`
BEFORE UPDATE ON `methodology_topic_link_review_events`
BEGIN SELECT RAISE(ABORT,'methodology_topic_link_review_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_topic_link_review_events_no_delete`
BEFORE DELETE ON `methodology_topic_link_review_events`
BEGIN SELECT RAISE(ABORT,'methodology_topic_link_review_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_method_link_review_events_no_update`
BEFORE UPDATE ON `methodology_method_link_review_events`
BEGIN SELECT RAISE(ABORT,'methodology_method_link_review_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_method_link_review_events_no_delete`
BEFORE DELETE ON `methodology_method_link_review_events`
BEGIN SELECT RAISE(ABORT,'methodology_method_link_review_events is append-only'); END;
