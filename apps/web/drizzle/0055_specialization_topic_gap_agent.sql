CREATE TABLE `specialization_topic_agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`program_id` text NOT NULL,
	`agent_version` text NOT NULL,
	`input_json` text NOT NULL,
	`output_json` text NOT NULL,
	`status` text NOT NULL,
	`human_review_required` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `specialization_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `specialization_topic_agent_input_json_ck` CHECK(json_valid(`input_json`) AND json_type(`input_json`)='array'),
	CONSTRAINT `specialization_topic_agent_output_json_ck` CHECK(json_valid(`output_json`) AND json_type(`output_json`)='object'),
	CONSTRAINT `specialization_topic_agent_status_ck` CHECK(`status` IN ('succeeded','needs_review','failed')),
	CONSTRAINT `specialization_topic_agent_review_ck` CHECK(`human_review_required`=1)
);
--> statement-breakpoint
CREATE INDEX `specialization_topic_agent_runs_session_idx` ON `specialization_topic_agent_runs` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `specialization_topic_agent_runs_program_idx` ON `specialization_topic_agent_runs` (`program_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `specialization_topic_agent_runs_no_update`
BEFORE UPDATE ON `specialization_topic_agent_runs`
BEGIN
  SELECT RAISE(ABORT, 'specialization topic agent runs are append-only');
END;
--> statement-breakpoint
CREATE TABLE `specialization_content_gaps` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`program_id` text NOT NULL,
	`program_topic_id` text NOT NULL,
	`agent_run_id` text NOT NULL,
	`requested_topic` text NOT NULL,
	`normalized_topic` text NOT NULL,
	`canonical_node_id` text,
	`classification_status` text NOT NULL,
	`gap_type` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`review_status` text DEFAULT 'pending_review' NOT NULL,
	`human_review_required` integer DEFAULT 1 NOT NULL,
	`details_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `specialization_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_topic_id`) REFERENCES `specialization_program_topics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_run_id`) REFERENCES `specialization_topic_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`canonical_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `specialization_content_gaps_classification_ck` CHECK(`classification_status` IN ('exact_title','unique_contains','pending_classification')),
	CONSTRAINT `specialization_content_gaps_type_ck` CHECK(`gap_type` IN ('missing_training_content','missing_assessment_items','topic_pending_classification')),
	CONSTRAINT `specialization_content_gaps_status_ck` CHECK(`status` IN ('open','resolved','rejected')),
	CONSTRAINT `specialization_content_gaps_review_ck` CHECK(`review_status` IN ('pending_review','approved','rejected')),
	CONSTRAINT `specialization_content_gaps_human_review_ck` CHECK(`human_review_required`=1),
	CONSTRAINT `specialization_content_gaps_details_json_ck` CHECK(json_valid(`details_json`) AND json_type(`details_json`)='object'),
	CONSTRAINT `specialization_content_gaps_node_ck` CHECK((`classification_status`='pending_classification' AND `canonical_node_id` IS NULL) OR (`classification_status`<>'pending_classification' AND `canonical_node_id` IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_content_gaps_topic_uq` ON `specialization_content_gaps` (`program_topic_id`);
--> statement-breakpoint
CREATE INDEX `specialization_content_gaps_queue_idx` ON `specialization_content_gaps` (`status`,`review_status`,`gap_type`,`created_at`);
--> statement-breakpoint
CREATE INDEX `specialization_content_gaps_node_idx` ON `specialization_content_gaps` (`canonical_node_id`,`status`);
