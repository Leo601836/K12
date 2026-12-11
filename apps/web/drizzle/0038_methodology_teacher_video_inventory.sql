CREATE TABLE `methodology_teacher_video_scope_events` (
	`id` text PRIMARY KEY NOT NULL,
	`teacher_priority_event_ids_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`teacher_priority_event_ids_json`) AND json_type(`teacher_priority_event_ids_json`)='array' AND json_array_length(`teacher_priority_event_ids_json`) > 0),
	`supplied_names_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`supplied_names_json`) AND json_type(`supplied_names_json`)='array' AND json_array_length(`supplied_names_json`) > 0),
	`subjects_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`subjects_json`) AND json_type(`subjects_json`)='array' AND json_array_length(`subjects_json`) > 0),
	`platform` text NOT NULL CHECK (`platform` IN ('bilibili','douyin','web')),
	`external_creator_id` text NOT NULL CHECK (length(trim(`external_creator_id`)) > 0),
	`resolved_display_name` text NOT NULL CHECK (length(trim(`resolved_display_name`)) > 0),
	`track` text DEFAULT 'gaokao' NOT NULL CHECK (`track`='gaokao'),
	`acquisition_priority` text DEFAULT 'highest' NOT NULL CHECK (`acquisition_priority`='highest'),
	`window_start` integer NOT NULL,
	`window_end` integer NOT NULL CHECK (`window_end` > `window_start`),
	`collection_scope` text DEFAULT 'all_publicly_enumerable_high_school_teaching_videos' NOT NULL CHECK (`collection_scope`='all_publicly_enumerable_high_school_teaching_videos'),
	`grading_mode` text DEFAULT 'none' NOT NULL CHECK (`grading_mode`='none'),
	`freshness_policy` text DEFAULT 'newer_publication_year_and_date_higher_within_same_topic' NOT NULL CHECK (`freshness_policy`='newer_publication_year_and_date_higher_within_same_topic'),
	`instruction_source` text NOT NULL CHECK (length(trim(`instruction_source`)) > 0),
	`instructed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_teacher_video_scope_events_account_policy_uq` ON `methodology_teacher_video_scope_events` (`platform`,`external_creator_id`,`window_start`,`window_end`,`instruction_source`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_scope_events_queue_idx` ON `methodology_teacher_video_scope_events` (`acquisition_priority`,`track`,`platform`,`instructed_at`);
--> statement-breakpoint
CREATE TABLE `methodology_teacher_video_collection_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_event_id` text NOT NULL,
	`collector_version` text NOT NULL,
	`started_at` integer NOT NULL,
	`completed_at` integer NOT NULL CHECK (`completed_at` >= `started_at`),
	`reported_public_upload_total` integer CHECK (`reported_public_upload_total` IS NULL OR `reported_public_upload_total` >= 0),
	`pages_examined` integer DEFAULT 0 NOT NULL CHECK (`pages_examined` >= 0),
	`uploads_examined` integer DEFAULT 0 NOT NULL CHECK (`uploads_examined` >= 0),
	`date_unknown_uploads` integer DEFAULT 0 NOT NULL CHECK (`date_unknown_uploads` >= 0),
	`window_inventory_rows` integer DEFAULT 0 NOT NULL CHECK (`window_inventory_rows` >= 0),
	`classification_counts_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`classification_counts_json`) AND json_type(`classification_counts_json`)='object'),
	`newest_seen_at` integer,
	`oldest_seen_at` integer,
	`ten_year_boundary_reached` integer DEFAULT 0 NOT NULL CHECK (`ten_year_boundary_reached` IN (0,1)),
	`pagination_complete` integer DEFAULT 0 NOT NULL CHECK (`pagination_complete` IN (0,1)),
	`coverage_status` text NOT NULL CHECK (`coverage_status` IN ('public_window_complete','public_window_incomplete')),
	`gap_reason` text,
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`)),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`scope_event_id`) REFERENCES `methodology_teacher_video_scope_events`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_collection_runs_scope_idx` ON `methodology_teacher_video_collection_runs` (`scope_event_id`,`completed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_collection_runs_coverage_idx` ON `methodology_teacher_video_collection_runs` (`coverage_status`,`completed_at`);
--> statement-breakpoint
CREATE TABLE `methodology_teacher_video_inventory_events` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_event_id` text NOT NULL,
	`collection_run_id` text NOT NULL,
	`teacher_priority_event_ids_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`teacher_priority_event_ids_json`) AND json_type(`teacher_priority_event_ids_json`)='array' AND json_array_length(`teacher_priority_event_ids_json`) > 0),
	`supplied_names_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`supplied_names_json`) AND json_type(`supplied_names_json`)='array' AND json_array_length(`supplied_names_json`) > 0),
	`subjects_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`subjects_json`) AND json_type(`subjects_json`)='array' AND json_array_length(`subjects_json`) > 0),
	`track` text DEFAULT 'gaokao' NOT NULL CHECK (`track`='gaokao'),
	`acquisition_priority` text DEFAULT 'highest' NOT NULL CHECK (`acquisition_priority`='highest'),
	`grading_mode` text DEFAULT 'none' NOT NULL CHECK (`grading_mode`='none'),
	`platform` text NOT NULL CHECK (`platform` IN ('bilibili','douyin','web')),
	`external_creator_id` text NOT NULL,
	`resolved_display_name` text NOT NULL,
	`native_content_id` text NOT NULL,
	`canonical_url` text NOT NULL,
	`title` text NOT NULL,
	`published_at` integer NOT NULL,
	`published_year` integer NOT NULL CHECK (`published_year` BETWEEN 2000 AND 2100),
	`date_precision` text DEFAULT 'second' NOT NULL CHECK (`date_precision` IN ('second','day','month','year')),
	`duration_seconds` integer CHECK (`duration_seconds` IS NULL OR `duration_seconds` >= 0),
	`public_metrics_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`public_metrics_json`) AND json_type(`public_metrics_json`)='object'),
	`classification` text DEFAULT 'pending_classification' NOT NULL CHECK (`classification` IN ('high_school_teaching','pending_classification','non_teaching_or_out_of_scope')),
	`classification_evidence_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`classification_evidence_json`) AND json_type(`classification_evidence_json`)='array'),
	`grade_stages_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`grade_stages_json`) AND json_type(`grade_stages_json`)='array' AND json_array_length(`grade_stages_json`) > 0),
	`revision_rounds_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`revision_rounds_json`) AND json_type(`revision_rounds_json`)='array' AND json_array_length(`revision_rounds_json`) > 0),
	`topic_mappings_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`topic_mappings_json`) AND json_type(`topic_mappings_json`)='array'),
	`recommendation_status` text DEFAULT 'pending_review' NOT NULL CHECK (`recommendation_status`='pending_review'),
	`rights_class` text DEFAULT 'link_only' NOT NULL CHECK (`rights_class`='link_only'),
	`privacy_class` text DEFAULT 'public_creator_metadata_only' NOT NULL CHECK (`privacy_class`='public_creator_metadata_only'),
	`source_page` integer NOT NULL CHECK (`source_page` > 0),
	`source_item_id` integer,
	`observed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`scope_event_id`) REFERENCES `methodology_teacher_video_scope_events`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`collection_run_id`) REFERENCES `methodology_teacher_video_collection_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_teacher_video_inventory_events_run_native_uq` ON `methodology_teacher_video_inventory_events` (`collection_run_id`,`platform`,`native_content_id`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_inventory_events_teacher_date_idx` ON `methodology_teacher_video_inventory_events` (`external_creator_id`,`published_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_inventory_events_subject_idx` ON `methodology_teacher_video_inventory_events` (`track`,`acquisition_priority`,`published_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_video_inventory_events_classification_idx` ON `methodology_teacher_video_inventory_events` (`classification`,`recommendation_status`,`published_at`);
--> statement-breakpoint
CREATE TABLE `methodology_topic_recency_priority_events` (
	`id` text PRIMARY KEY NOT NULL,
	`inventory_event_id` text NOT NULL,
	`topic_key` text NOT NULL CHECK (length(trim(`topic_key`)) > 0),
	`published_at` integer NOT NULL,
	`published_year` integer NOT NULL CHECK (`published_year` BETWEEN 2000 AND 2100),
	`recency_rank` integer NOT NULL CHECK (`recency_rank` > 0),
	`recency_score_bps` integer NOT NULL CHECK (`recency_score_bps` BETWEEN 0 AND 10000),
	`newest_year_for_topic` integer NOT NULL CHECK (`newest_year_for_topic` BETWEEN 2000 AND 2100),
	`policy` text DEFAULT 'newer_publication_year_and_date_higher' NOT NULL CHECK (`policy`='newer_publication_year_and_date_higher'),
	`computed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`inventory_event_id`) REFERENCES `methodology_teacher_video_inventory_events`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_topic_recency_priority_events_identity_uq` ON `methodology_topic_recency_priority_events` (`inventory_event_id`,`topic_key`,`computed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_topic_recency_priority_events_topic_rank_idx` ON `methodology_topic_recency_priority_events` (`topic_key`,`recency_rank`,`computed_at`);
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_scope_events_no_update`
BEFORE UPDATE ON `methodology_teacher_video_scope_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_scope_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_scope_events_no_delete`
BEFORE DELETE ON `methodology_teacher_video_scope_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_scope_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_collection_runs_no_update`
BEFORE UPDATE ON `methodology_teacher_video_collection_runs`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_collection_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_collection_runs_no_delete`
BEFORE DELETE ON `methodology_teacher_video_collection_runs`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_collection_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_inventory_events_no_update`
BEFORE UPDATE ON `methodology_teacher_video_inventory_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_inventory_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_video_inventory_events_no_delete`
BEFORE DELETE ON `methodology_teacher_video_inventory_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_video_inventory_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_topic_recency_priority_events_no_update`
BEFORE UPDATE ON `methodology_topic_recency_priority_events`
BEGIN SELECT RAISE(ABORT,'methodology_topic_recency_priority_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_topic_recency_priority_events_no_delete`
BEFORE DELETE ON `methodology_topic_recency_priority_events`
BEGIN SELECT RAISE(ABORT,'methodology_topic_recency_priority_events is append-only'); END;
