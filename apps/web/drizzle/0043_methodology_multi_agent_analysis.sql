CREATE TABLE `methodology_analysis_pipelines` (
	`id` text PRIMARY KEY NOT NULL,
	`pipeline_version` text NOT NULL CHECK (length(trim(`pipeline_version`)) > 0),
	`subject` text NOT NULL CHECK (`subject` IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')),
	`knowledge_graph_release_id` text NOT NULL,
	`teacher_scope_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`teacher_scope_json`) AND json_type(`teacher_scope_json`)='array' AND json_array_length(`teacher_scope_json`) > 0),
	`inventory_snapshot_hash` text NOT NULL CHECK (length(`inventory_snapshot_hash`) = 16 AND `inventory_snapshot_hash` NOT GLOB '*[^0-9a-f]*'),
	`source_observed_through` integer NOT NULL,
	`window_start` integer NOT NULL,
	`window_end` integer NOT NULL,
	`decision_status` text DEFAULT 'candidate_academic_review_required' NOT NULL CHECK (`decision_status`='candidate_academic_review_required'),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`knowledge_graph_release_id`) REFERENCES `knowledge_graph_releases`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK (`window_end` >= `window_start`)
);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_pipelines_subject_created_idx`
ON `methodology_analysis_pipelines` (`subject`,`created_at`);
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`pipeline_id` text NOT NULL,
	`agent_role` text NOT NULL CHECK (`agent_role` IN ('extractor','fusion','reviewer')),
	`scope_key` text NOT NULL CHECK (length(trim(`scope_key`)) > 0),
	`agent_version` text NOT NULL CHECK (length(trim(`agent_version`)) > 0),
	`prompt_version` text NOT NULL CHECK (length(trim(`prompt_version`)) > 0),
	`contract_version` text NOT NULL CHECK (length(trim(`contract_version`)) > 0),
	`model_provider` text NOT NULL CHECK (length(trim(`model_provider`)) > 0),
	`model_name` text NOT NULL CHECK (length(trim(`model_name`)) > 0),
	`independence_key` text NOT NULL CHECK (length(trim(`independence_key`)) > 0),
	`input_hash` text NOT NULL CHECK (length(`input_hash`) = 16 AND `input_hash` NOT GLOB '*[^0-9a-f]*'),
	`temperature_milli` integer DEFAULT 0 NOT NULL CHECK (`temperature_milli` BETWEEN 0 AND 1000),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`pipeline_id`) REFERENCES `methodology_analysis_pipelines`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_runs_scope_uq`
ON `methodology_analysis_agent_runs` (`pipeline_id`,`agent_role`,`scope_key`,`input_hash`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_runs_pipeline_role_idx`
ON `methodology_analysis_agent_runs` (`pipeline_id`,`agent_role`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_runs_reviewer_independence`
BEFORE INSERT ON `methodology_analysis_agent_runs`
WHEN NEW.agent_role='reviewer'
BEGIN
	SELECT CASE WHEN EXISTS (
		SELECT 1
		FROM `methodology_analysis_agent_runs` AS prior
		WHERE prior.pipeline_id=NEW.pipeline_id
			AND prior.agent_role IN ('extractor','fusion')
			AND prior.independence_key=NEW.independence_key
	)
	THEN RAISE(ABORT,'reviewer independence_key must differ from extractor and fusion')
	END;
END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_runs_primary_independence`
BEFORE INSERT ON `methodology_analysis_agent_runs`
WHEN NEW.agent_role IN ('extractor','fusion')
BEGIN
	SELECT CASE WHEN EXISTS (
		SELECT 1
		FROM `methodology_analysis_agent_runs` AS reviewer
		WHERE reviewer.pipeline_id=NEW.pipeline_id
			AND reviewer.agent_role='reviewer'
			AND reviewer.independence_key=NEW.independence_key
	)
	THEN RAISE(ABORT,'extractor and fusion independence_key must differ from reviewer')
	END;
END;
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_state_events` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_run_id` text NOT NULL,
	`state` text NOT NULL CHECK (`state` IN ('queued','started','completed','failed','needs_human_review')),
	`detail_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`detail_json`) AND json_type(`detail_json`)='object'),
	`occurred_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`agent_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_state_events_identity_uq`
ON `methodology_analysis_agent_state_events` (`agent_run_id`,`state`,`occurred_at`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_state_events_current_idx`
ON `methodology_analysis_agent_state_events` (`agent_run_id`,`occurred_at`,`created_at`);
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_evidence_links` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_run_id` text NOT NULL,
	`release_id` text NOT NULL,
	`node_id` text NOT NULL,
	`inventory_event_id` text,
	`content_id` text,
	`evidence_class` text NOT NULL CHECK (`evidence_class` IN ('authorized_transcript_segment','public_chapter','public_description','public_title','public_metadata','existing_topic_match','human_annotation')),
	`evidence_locator_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_locator_json`) AND json_type(`evidence_locator_json`)='object'),
	`evidence_digest` text NOT NULL CHECK (length(`evidence_digest`) = 16 AND `evidence_digest` NOT GLOB '*[^0-9a-f]*'),
	`supports_method_steps` integer DEFAULT false NOT NULL CHECK (`supports_method_steps` IN (0,1)),
	`rights_class` text NOT NULL CHECK (`rights_class` IN ('link_only','authorized_analysis')),
	`privacy_class` text DEFAULT 'public_creator_metadata_only' NOT NULL CHECK (`privacy_class` IN ('public_creator_metadata_only','authorized_non_personal_learning_content')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`agent_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`inventory_event_id`) REFERENCES `methodology_teacher_video_inventory_events`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`inventory_event_id` IS NOT NULL) <> (`content_id` IS NOT NULL)),
	CHECK (`supports_method_steps`=0 OR `evidence_class` IN ('authorized_transcript_segment','public_chapter','public_description','human_annotation'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_evidence_links_identity_uq`
ON `methodology_analysis_agent_evidence_links` (`agent_run_id`,`release_id`,`node_id`,`evidence_class`,`evidence_digest`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_evidence_links_inventory_idx`
ON `methodology_analysis_agent_evidence_links` (`inventory_event_id`,`agent_run_id`);
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_evidence_links_restricted_rights`
BEFORE INSERT ON `methodology_analysis_agent_evidence_links`
WHEN NEW.supports_method_steps=1
	AND NEW.evidence_class IN ('authorized_transcript_segment','human_annotation')
	AND NEW.rights_class<>'authorized_analysis'
BEGIN
	SELECT RAISE(ABORT,'restricted method evidence requires authorized_analysis rights');
END;
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_output_events` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_run_id` text NOT NULL,
	`release_id` text NOT NULL,
	`node_id` text NOT NULL,
	`subject` text NOT NULL CHECK (`subject` IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')),
	`teacher_name` text,
	`output_kind` text NOT NULL CHECK (`output_kind` IN ('video_extraction','teacher_profile','subject_fusion','independent_review','claim_comparison')),
	`payload_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`payload_json`) AND json_type(`payload_json`)='object'),
	`evidence_link_ids_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`evidence_link_ids_json`) AND json_type(`evidence_link_ids_json`)='array'),
	`evidence_coverage_bps` integer DEFAULT 0 NOT NULL CHECK (`evidence_coverage_bps` BETWEEN 0 AND 10000),
	`confidence_bps` integer DEFAULT 0 NOT NULL CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	`decision_status` text DEFAULT 'candidate_academic_review_required' NOT NULL CHECK (`decision_status`='candidate_academic_review_required'),
	`style_policy` text DEFAULT 'method_structure_without_identity_or_voice_imitation' NOT NULL CHECK (`style_policy`='method_structure_without_identity_or_voice_imitation'),
	`produced_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`agent_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_output_events_identity_uq`
ON `methodology_analysis_agent_output_events` (`agent_run_id`,`output_kind`,`release_id`,`node_id`,`teacher_name`,`produced_at`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_output_events_node_idx`
ON `methodology_analysis_agent_output_events` (`release_id`,`node_id`,`output_kind`,`produced_at`);
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_discussion_events` (
	`id` text PRIMARY KEY NOT NULL,
	`pipeline_id` text NOT NULL,
	`reviewer_run_id` text NOT NULL,
	`discussion_round` integer NOT NULL CHECK (`discussion_round` > 0),
	`speaker_role` text NOT NULL CHECK (`speaker_role` IN ('extractor','fusion','reviewer')),
	`target_role` text NOT NULL CHECK (`target_role` IN ('extractor','fusion','reviewer')),
	`disagreement_key` text NOT NULL CHECK (length(trim(`disagreement_key`)) > 0),
	`message_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`message_json`) AND json_type(`message_json`)='object'),
	`evidence_link_ids_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`evidence_link_ids_json`) AND json_type(`evidence_link_ids_json`)='array'),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`pipeline_id`) REFERENCES `methodology_analysis_pipelines`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK (`speaker_role` <> `target_role`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_discussion_events_identity_uq`
ON `methodology_analysis_agent_discussion_events` (`reviewer_run_id`,`discussion_round`,`speaker_role`,`target_role`,`disagreement_key`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_discussion_events_pipeline_idx`
ON `methodology_analysis_agent_discussion_events` (`pipeline_id`,`discussion_round`,`created_at`);
--> statement-breakpoint
CREATE TABLE `methodology_analysis_agent_resolution_events` (
	`id` text PRIMARY KEY NOT NULL,
	`pipeline_id` text NOT NULL,
	`reviewer_run_id` text NOT NULL,
	`release_id` text NOT NULL,
	`node_id` text NOT NULL,
	`subject` text NOT NULL CHECK (`subject` IN ('chinese','math','english','physics','chemistry','biology','history','geography','politics')),
	`agreement_status` text NOT NULL CHECK (`agreement_status` IN ('consistent','resolved_after_discussion','unresolved')),
	`resolution_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`resolution_json`) AND json_type(`resolution_json`)='object'),
	`final_status` text NOT NULL CHECK (`final_status` IN ('candidate_academic_review_required','human_review_required')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`pipeline_id`) REFERENCES `methodology_analysis_pipelines`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`agreement_status`='unresolved' AND `final_status`='human_review_required') OR (`agreement_status` IN ('consistent','resolved_after_discussion') AND `final_status`='candidate_academic_review_required'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_resolution_events_identity_uq`
ON `methodology_analysis_agent_resolution_events` (`pipeline_id`,`reviewer_run_id`,`release_id`,`node_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_resolution_events_discussion_required`
BEFORE INSERT ON `methodology_analysis_agent_resolution_events`
WHEN NEW.agreement_status='resolved_after_discussion'
BEGIN
	SELECT CASE WHEN NOT EXISTS (
		SELECT 1
		FROM `methodology_analysis_agent_discussion_events` AS discussion
		WHERE discussion.pipeline_id=NEW.pipeline_id
			AND discussion.reviewer_run_id=NEW.reviewer_run_id
	)
	THEN RAISE(ABORT,'resolved_after_discussion requires discussion evidence')
	END;
END;
--> statement-breakpoint
CREATE VIEW `methodology_analysis_current_agent_states` AS
SELECT state.*
FROM `methodology_analysis_agent_state_events` AS state
WHERE state.rowid=(
	SELECT candidate.rowid
	FROM `methodology_analysis_agent_state_events` AS candidate
	WHERE candidate.agent_run_id=state.agent_run_id
	ORDER BY candidate.occurred_at DESC,candidate.rowid DESC
	LIMIT 1
);
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_pipelines_no_update`
BEFORE UPDATE ON `methodology_analysis_pipelines`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_pipelines is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_pipelines_no_delete`
BEFORE DELETE ON `methodology_analysis_pipelines`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_pipelines is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_runs_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_runs`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_runs_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_runs`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_state_events_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_state_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_state_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_state_events_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_state_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_state_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_evidence_links_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_evidence_links`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_evidence_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_evidence_links_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_evidence_links`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_evidence_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_output_events_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_output_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_output_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_output_events_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_output_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_output_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_discussion_events_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_discussion_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_discussion_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_discussion_events_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_discussion_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_discussion_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_resolution_events_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_resolution_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_resolution_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_resolution_events_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_resolution_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_resolution_events is append-only'); END;
