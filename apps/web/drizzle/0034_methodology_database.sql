CREATE TABLE `methodology_source_registry` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`name` text NOT NULL,
	`source_type` text NOT NULL,
	`base_url` text NOT NULL,
	`acquisition_mode` text NOT NULL,
	`authorization_status` text NOT NULL,
	`terms_url` text,
	`status` text DEFAULT 'active' NOT NULL,
	`first_checked_at` integer,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_source_registry_platform_name_uq` ON `methodology_source_registry` (`platform`,`name`);
--> statement-breakpoint
CREATE INDEX `methodology_source_registry_status_idx` ON `methodology_source_registry` (`status`,`authorization_status`);
--> statement-breakpoint
CREATE TABLE `methodology_creators` (
	`id` text PRIMARY KEY NOT NULL,
	`source_registry_id` text NOT NULL,
	`external_creator_id` text NOT NULL,
	`display_name` text NOT NULL,
	`profile_url` text,
	`public_credentials_json` text DEFAULT '[]' NOT NULL,
	`subjects_json` text DEFAULT '[]' NOT NULL,
	`verification_status` text DEFAULT 'unverified' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`source_record_hash` text NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`source_registry_id`) REFERENCES `methodology_source_registry`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_creators_source_external_uq` ON `methodology_creators` (`source_registry_id`,`external_creator_id`);
--> statement-breakpoint
CREATE INDEX `methodology_creators_name_status_idx` ON `methodology_creators` (`display_name`,`status`);
--> statement-breakpoint
CREATE TABLE `methodology_ingestion_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`job_name` text NOT NULL,
	`trigger_type` text DEFAULT 'manual' NOT NULL,
	`window_start` integer NOT NULL,
	`window_end` integer NOT NULL,
	`matrix_version` text NOT NULL,
	`source_registry_version` text NOT NULL,
	`manifest_digest` text NOT NULL,
	`source_record_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`summary_json` text DEFAULT '{}' NOT NULL,
	`error_json` text,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `methodology_ingestion_runs_status_idx` ON `methodology_ingestion_runs` (`status`,`started_at`);
--> statement-breakpoint
CREATE INDEX `methodology_ingestion_runs_digest_idx` ON `methodology_ingestion_runs` (`manifest_digest`,`started_at`);
--> statement-breakpoint
CREATE TABLE `methodology_topics` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_id` text,
	`knowledge_node_id` text,
	`subject` text NOT NULL,
	`grade` text NOT NULL,
	`track` text DEFAULT 'gaokao' NOT NULL,
	`title` text NOT NULL,
	`topic_level` text NOT NULL,
	`route_order` integer DEFAULT 0 NOT NULL,
	`query_terms_json` text DEFAULT '[]' NOT NULL,
	`curation_status` text DEFAULT 'generated_candidate' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`knowledge_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `methodology_topics_route_idx` ON `methodology_topics` (`subject`,`grade`,`track`,`topic_level`,`route_order`);
--> statement-breakpoint
CREATE INDEX `methodology_topics_parent_idx` ON `methodology_topics` (`parent_id`,`route_order`);
--> statement-breakpoint
CREATE INDEX `methodology_topics_knowledge_node_idx` ON `methodology_topics` (`knowledge_node_id`);
--> statement-breakpoint
CREATE TABLE `methodology_content_items` (
	`id` text PRIMARY KEY NOT NULL,
	`source_registry_id` text NOT NULL,
	`creator_id` text,
	`promoted_resource_id` text,
	`approved_content_unit_id` text,
	`platform` text NOT NULL,
	`native_content_id` text,
	`content_type` text NOT NULL,
	`canonical_url` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`published_at` integer,
	`date_precision` text DEFAULT 'unknown' NOT NULL,
	`duration_seconds` integer,
	`language` text DEFAULT 'zh-CN' NOT NULL,
	`rights_class` text DEFAULT 'link_only' NOT NULL,
	`rights_permissions_json` text DEFAULT '["link"]' NOT NULL,
	`privacy_class` text DEFAULT 'public_creator_metadata_only' NOT NULL,
	`access_status` text NOT NULL,
	`metadata_review_status` text DEFAULT 'candidate' NOT NULL,
	`content_review_status` text DEFAULT 'not_reviewed' NOT NULL,
	`recommendation_status` text DEFAULT 'pending_review' NOT NULL,
	`current_metadata_hash` text NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`source_registry_id`) REFERENCES `methodology_source_registry`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`creator_id`) REFERENCES `methodology_creators`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`promoted_resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`approved_content_unit_id`) REFERENCES `content_units`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_content_items_source_native_uq` ON `methodology_content_items` (`source_registry_id`,`native_content_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_content_items_canonical_url_uq` ON `methodology_content_items` (`canonical_url`);
--> statement-breakpoint
CREATE INDEX `methodology_content_items_discovery_idx` ON `methodology_content_items` (`platform`,`content_type`,`metadata_review_status`,`published_at`);
--> statement-breakpoint
CREATE INDEX `methodology_content_items_creator_idx` ON `methodology_content_items` (`creator_id`,`published_at`);
--> statement-breakpoint
CREATE TABLE `methodology_content_observations` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`ingestion_run_id` text NOT NULL,
	`metadata_hash` text NOT NULL,
	`availability_status` text NOT NULL,
	`rights_class` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`observed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`ingestion_run_id`) REFERENCES `methodology_ingestion_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_content_observations_hash_uq` ON `methodology_content_observations` (`content_id`,`metadata_hash`);
--> statement-breakpoint
CREATE INDEX `methodology_content_observations_run_idx` ON `methodology_content_observations` (`ingestion_run_id`,`content_id`);
--> statement-breakpoint
CREATE INDEX `methodology_content_observations_seen_idx` ON `methodology_content_observations` (`content_id`,`observed_at`);
--> statement-breakpoint
CREATE TABLE `methodology_content_topic_links` (
	`observation_id` text NOT NULL,
	`topic_id` text NOT NULL,
	`relation_type` text DEFAULT 'teaches' NOT NULL,
	`confidence_bps` integer DEFAULT 0 NOT NULL,
	`mapping_source` text NOT NULL,
	`evidence_summary` text NOT NULL,
	`review_status` text DEFAULT 'candidate' NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`observation_id`,`topic_id`,`relation_type`),
	FOREIGN KEY (`observation_id`) REFERENCES `methodology_content_observations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`topic_id`) REFERENCES `methodology_topics`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `methodology_content_topic_links_topic_idx` ON `methodology_content_topic_links` (`topic_id`,`review_status`);
--> statement-breakpoint
CREATE TABLE `methodology_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`method_key` text NOT NULL,
	`category` text NOT NULL,
	`subject` text DEFAULT 'all' NOT NULL,
	`name` text NOT NULL,
	`summary` text NOT NULL,
	`steps_json` text DEFAULT '[]' NOT NULL,
	`pitfalls_json` text DEFAULT '[]' NOT NULL,
	`applicability_json` text DEFAULT '{}' NOT NULL,
	`rubric_json` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'candidate' NOT NULL,
	`version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_methods_key_uq` ON `methodology_methods` (`method_key`);
--> statement-breakpoint
CREATE INDEX `methodology_methods_category_subject_idx` ON `methodology_methods` (`category`,`subject`,`status`);
--> statement-breakpoint
CREATE TABLE `methodology_content_method_links` (
	`observation_id` text NOT NULL,
	`method_id` text NOT NULL,
	`confidence_bps` integer DEFAULT 0 NOT NULL,
	`evidence_summary` text NOT NULL,
	`review_status` text DEFAULT 'candidate' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`observation_id`,`method_id`),
	FOREIGN KEY (`observation_id`) REFERENCES `methodology_content_observations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`method_id`) REFERENCES `methodology_methods`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `methodology_content_method_links_method_idx` ON `methodology_content_method_links` (`method_id`,`review_status`);
--> statement-breakpoint
CREATE TABLE `methodology_metric_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`ingestion_run_id` text NOT NULL,
	`observed_at` integer NOT NULL,
	`view_count` integer,
	`like_count` integer,
	`favorite_count` integer,
	`comment_count` integer,
	`share_count` integer,
	`coin_count` integer,
	`danmaku_count` integer,
	`feedback_sample_size` integer,
	`helpfulness_count` integer,
	`clarity_count` integer,
	`transfer_count` integer,
	`confusion_count` integer,
	`feedback_evidence_json` text DEFAULT '{}' NOT NULL,
	`source_surface` text NOT NULL,
	`metadata_hash` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`ingestion_run_id`) REFERENCES `methodology_ingestion_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_metric_snapshots_content_run_surface_uq` ON `methodology_metric_snapshots` (`content_id`,`ingestion_run_id`,`source_surface`);
--> statement-breakpoint
CREATE INDEX `methodology_metric_snapshots_content_seen_idx` ON `methodology_metric_snapshots` (`content_id`,`observed_at`);
--> statement-breakpoint
CREATE TABLE `methodology_quality_assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`observation_id` text NOT NULL,
	`metric_snapshot_id` text,
	`assessment_version` text NOT NULL,
	`cohort_key` text NOT NULL,
	`popularity_score_bps` integer DEFAULT 0 NOT NULL,
	`feedback_score_bps` integer DEFAULT 0 NOT NULL,
	`academic_score_bps` integer DEFAULT 0 NOT NULL,
	`methodology_score_bps` integer DEFAULT 0 NOT NULL,
	`recency_score_bps` integer DEFAULT 0 NOT NULL,
	`evidence_confidence_bps` integer DEFAULT 0 NOT NULL,
	`risk_penalty_bps` integer DEFAULT 0 NOT NULL,
	`total_score_bps` integer DEFAULT 0 NOT NULL,
	`rating_tier` text DEFAULT 'pending_review' NOT NULL,
	`reviewer_type` text NOT NULL,
	`review_status` text DEFAULT 'pending_review' NOT NULL,
	`rationale_json` text DEFAULT '{}' NOT NULL,
	`assessed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`observation_id`) REFERENCES `methodology_content_observations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`metric_snapshot_id`) REFERENCES `methodology_metric_snapshots`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `methodology_quality_assessments_content_idx` ON `methodology_quality_assessments` (`content_id`,`assessed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_quality_assessments_tier_idx` ON `methodology_quality_assessments` (`rating_tier`,`review_status`,`total_score_bps`);
--> statement-breakpoint
CREATE TABLE `methodology_query_cells` (
	`id` text PRIMARY KEY NOT NULL,
	`matrix_version` text NOT NULL,
	`topic_id` text NOT NULL,
	`source_registry_id` text NOT NULL,
	`intent` text NOT NULL,
	`window_start` integer NOT NULL,
	`window_end` integer NOT NULL,
	`query_text` text NOT NULL,
	`applicability_status` text DEFAULT 'applicable' NOT NULL,
	`not_applicable_reason` text,
	`required_depth` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'expected' NOT NULL,
	`next_check_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`topic_id`) REFERENCES `methodology_topics`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_registry_id`) REFERENCES `methodology_source_registry`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_query_cells_identity_uq` ON `methodology_query_cells` (`matrix_version`,`topic_id`,`source_registry_id`,`intent`);
--> statement-breakpoint
CREATE INDEX `methodology_query_cells_coverage_idx` ON `methodology_query_cells` (`source_registry_id`,`status`,`next_check_at`);
--> statement-breakpoint
CREATE TABLE `methodology_query_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`query_cell_id` text NOT NULL,
	`ingestion_run_id` text NOT NULL,
	`executed_at` integer NOT NULL,
	`status` text NOT NULL,
	`results_seen` integer DEFAULT 0 NOT NULL,
	`candidates_new` integer DEFAULT 0 NOT NULL,
	`depth_reached` integer DEFAULT 0 NOT NULL,
	`cursor_exhausted` integer DEFAULT false NOT NULL,
	`coverage_status` text NOT NULL,
	`gap_code` text,
	`error_summary` text,
	`evidence_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`query_cell_id`) REFERENCES `methodology_query_cells`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`ingestion_run_id`) REFERENCES `methodology_ingestion_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_query_executions_cell_run_uq` ON `methodology_query_executions` (`query_cell_id`,`ingestion_run_id`);
--> statement-breakpoint
CREATE INDEX `methodology_query_executions_coverage_idx` ON `methodology_query_executions` (`coverage_status`,`executed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_query_executions_run_idx` ON `methodology_query_executions` (`ingestion_run_id`,`status`);
--> statement-breakpoint
INSERT OR IGNORE INTO `methodology_source_registry`
(`id`,`platform`,`name`,`source_type`,`base_url`,`acquisition_mode`,`authorization_status`,`terms_url`,`status`,`first_checked_at`,`last_checked_at`)
VALUES
('methodology-source-bilibili','bilibili','哔哩哔哩','video_platform','https://www.bilibili.com/','manual_public_link','approved_api_required_for_automation','https://www.bilibili.com/blackboard/user-rule-linux.html','active',unixepoch(),unixepoch()),
('methodology-source-douyin','douyin','抖音','video_platform','https://www.douyin.com/','manual_public_link','approved_api_required_for_automation','https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448','active',unixepoch(),unixepoch()),
('methodology-source-web','web','公开教学网页','web_post','https://','per_source_review','terms_and_robots_review_required',NULL,'active',unixepoch(),unixepoch());
--> statement-breakpoint
CREATE TRIGGER `methodology_content_observations_no_update`
BEFORE UPDATE ON `methodology_content_observations`
BEGIN SELECT RAISE(ABORT,'methodology_content_observations is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_observations_no_delete`
BEFORE DELETE ON `methodology_content_observations`
BEGIN SELECT RAISE(ABORT,'methodology_content_observations is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_topic_links_no_update`
BEFORE UPDATE ON `methodology_content_topic_links`
BEGIN SELECT RAISE(ABORT,'methodology_content_topic_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_topic_links_no_delete`
BEFORE DELETE ON `methodology_content_topic_links`
BEGIN SELECT RAISE(ABORT,'methodology_content_topic_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_method_links_no_update`
BEFORE UPDATE ON `methodology_content_method_links`
BEGIN SELECT RAISE(ABORT,'methodology_content_method_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_method_links_no_delete`
BEFORE DELETE ON `methodology_content_method_links`
BEGIN SELECT RAISE(ABORT,'methodology_content_method_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_metric_snapshots_no_update`
BEFORE UPDATE ON `methodology_metric_snapshots`
BEGIN SELECT RAISE(ABORT,'methodology_metric_snapshots is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_metric_snapshots_no_delete`
BEFORE DELETE ON `methodology_metric_snapshots`
BEGIN SELECT RAISE(ABORT,'methodology_metric_snapshots is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_quality_assessments_no_update`
BEFORE UPDATE ON `methodology_quality_assessments`
BEGIN SELECT RAISE(ABORT,'methodology_quality_assessments is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_quality_assessments_no_delete`
BEFORE DELETE ON `methodology_quality_assessments`
BEGIN SELECT RAISE(ABORT,'methodology_quality_assessments is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_query_executions_no_update`
BEFORE UPDATE ON `methodology_query_executions`
BEGIN SELECT RAISE(ABORT,'methodology_query_executions is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_query_executions_no_delete`
BEFORE DELETE ON `methodology_query_executions`
BEGIN SELECT RAISE(ABORT,'methodology_query_executions is append-only'); END;
