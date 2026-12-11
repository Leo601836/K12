DROP TRIGGER IF EXISTS `methodology_analysis_agent_evidence_links_restricted_rights`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `methodology_analysis_agent_evidence_links_no_update`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `methodology_analysis_agent_evidence_links_no_delete`;
--> statement-breakpoint
DROP INDEX IF EXISTS `methodology_analysis_agent_evidence_links_identity_uq`;
--> statement-breakpoint
DROP INDEX IF EXISTS `methodology_analysis_agent_evidence_links_inventory_idx`;
--> statement-breakpoint
ALTER TABLE `methodology_analysis_agent_evidence_links`
RENAME TO `methodology_analysis_agent_evidence_links_legacy_v1`;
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
	`privacy_class` text DEFAULT 'public_creator_metadata_only' NOT NULL CHECK (`privacy_class` IN ('public_creator_metadata_only','public_non_personal_learning_content','authorized_non_personal_learning_content')),
	`evidence_schema_version` text DEFAULT 'v2' NOT NULL CHECK (`evidence_schema_version` IN ('legacy_v1','v2')),
	`source_observed_at` integer,
	`source_text_sha256` text,
	`summary_sha256` text,
	`observation_sha256` text,
	`authorized` integer CHECK (`authorized` IS NULL OR `authorized` IN (0,1)),
	`authorization_basis` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`agent_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`inventory_event_id`) REFERENCES `methodology_teacher_video_inventory_events`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`inventory_event_id` IS NOT NULL) <> (`content_id` IS NOT NULL)),
	CHECK (`supports_method_steps`=0 OR `evidence_class` IN ('authorized_transcript_segment','public_chapter','public_description','human_annotation')),
	CHECK (
		`evidence_schema_version`='legacy_v1'
		OR (
			`source_observed_at` IS NOT NULL AND `source_observed_at` > 0
			AND `source_text_sha256` IS NOT NULL
			AND length(`source_text_sha256`)=64
			AND `source_text_sha256` NOT GLOB '*[^0-9a-f]*'
			AND `summary_sha256` IS NOT NULL
			AND length(`summary_sha256`)=64
			AND `summary_sha256` NOT GLOB '*[^0-9a-f]*'
			AND `observation_sha256` IS NOT NULL
			AND length(`observation_sha256`)=64
			AND `observation_sha256` NOT GLOB '*[^0-9a-f]*'
			AND `evidence_digest`=substr(`observation_sha256`,1,16)
			AND `authorized` IS NOT NULL
			AND `authorization_basis` IS NOT NULL
			AND length(trim(`authorization_basis`)) > 0
			AND json_type(`evidence_locator_json`,'$.source_url')='text'
			AND length(trim(json_extract(`evidence_locator_json`,'$.source_url'))) > 0
			AND json_type(`evidence_locator_json`,'$.locator')='object'
			AND (
				(`authorized`=0 AND `rights_class`='link_only')
				OR (`authorized`=1 AND `rights_class`='authorized_analysis')
			)
			AND (
				`rights_class`<>'link_only'
				OR (
					json_extract(`evidence_locator_json`,'$.snapshot_mode')='digest_receipt_only'
					AND json_type(`evidence_locator_json`,'$.raw_artifact_retained')='false'
				)
			)
			AND (
				`authorized`=0
				OR `privacy_class`='authorized_non_personal_learning_content'
			)
			AND (
				`supports_method_steps`=0
				OR `evidence_class` NOT IN ('public_description','public_chapter')
				OR `rights_class`<>'link_only'
				OR `privacy_class`='public_non_personal_learning_content'
			)
		)
	)
);
--> statement-breakpoint
INSERT INTO `methodology_analysis_agent_evidence_links` (
	`id`,`agent_run_id`,`release_id`,`node_id`,`inventory_event_id`,`content_id`,
	`evidence_class`,`evidence_locator_json`,`evidence_digest`,
	`supports_method_steps`,`rights_class`,`privacy_class`,
	`evidence_schema_version`,`source_observed_at`,`source_text_sha256`,
	`summary_sha256`,`observation_sha256`,`authorized`,`authorization_basis`,
	`created_at`
)
SELECT
	`id`,`agent_run_id`,`release_id`,`node_id`,`inventory_event_id`,`content_id`,
	`evidence_class`,`evidence_locator_json`,`evidence_digest`,
	`supports_method_steps`,`rights_class`,`privacy_class`,
	'legacy_v1',NULL,NULL,NULL,NULL,NULL,NULL,`created_at`
FROM `methodology_analysis_agent_evidence_links_legacy_v1`;
--> statement-breakpoint
DROP TABLE `methodology_analysis_agent_evidence_links_legacy_v1`;
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_evidence_links_identity_uq`
ON `methodology_analysis_agent_evidence_links` (`agent_run_id`,`release_id`,`node_id`,`evidence_class`,`evidence_digest`);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_evidence_links_v2_observation_uq`
ON `methodology_analysis_agent_evidence_links` (`agent_run_id`,`release_id`,`node_id`,`observation_sha256`)
WHERE `evidence_schema_version`='v2';
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_evidence_links_inventory_idx`
ON `methodology_analysis_agent_evidence_links` (`inventory_event_id`,`agent_run_id`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_evidence_links_source_observed_idx`
ON `methodology_analysis_agent_evidence_links` (`source_observed_at`,`agent_run_id`)
WHERE `evidence_schema_version`='v2';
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
CREATE TRIGGER `methodology_analysis_agent_evidence_links_v2_required`
BEFORE INSERT ON `methodology_analysis_agent_evidence_links`
WHEN NEW.evidence_schema_version='v2'
	AND (
		NEW.source_observed_at IS NULL OR NEW.source_observed_at <= 0
		OR NEW.source_text_sha256 IS NULL OR length(NEW.source_text_sha256)<>64
		OR NEW.source_text_sha256 GLOB '*[^0-9a-f]*'
		OR NEW.summary_sha256 IS NULL OR length(NEW.summary_sha256)<>64
		OR NEW.summary_sha256 GLOB '*[^0-9a-f]*'
		OR NEW.observation_sha256 IS NULL OR length(NEW.observation_sha256)<>64
		OR NEW.observation_sha256 GLOB '*[^0-9a-f]*'
		OR NEW.evidence_digest<>substr(NEW.observation_sha256,1,16)
		OR NEW.authorized IS NULL
		OR NEW.authorization_basis IS NULL
		OR length(trim(NEW.authorization_basis))=0
		OR json_type(NEW.evidence_locator_json,'$.source_url')<>'text'
		OR length(trim(json_extract(NEW.evidence_locator_json,'$.source_url')))=0
		OR json_type(NEW.evidence_locator_json,'$.locator')<>'object'
		OR (
			NEW.rights_class='link_only'
			AND (
				json_extract(NEW.evidence_locator_json,'$.snapshot_mode')<>'digest_receipt_only'
				OR json_type(NEW.evidence_locator_json,'$.raw_artifact_retained')<>'false'
			)
		)
	)
BEGIN
	SELECT RAISE(ABORT,'v2 evidence requires source receipt, observed_at, full sha256 digests, authorization, and basis');
END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_evidence_links_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_evidence_links`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_evidence_links is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_evidence_links_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_evidence_links`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_evidence_links is append-only'); END;
--> statement-breakpoint

DROP TRIGGER IF EXISTS `methodology_analysis_agent_resolution_events_discussion_required`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `methodology_analysis_agent_resolution_events_no_update`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `methodology_analysis_agent_resolution_events_no_delete`;
--> statement-breakpoint
DROP INDEX IF EXISTS `methodology_analysis_agent_resolution_events_identity_uq`;
--> statement-breakpoint
ALTER TABLE `methodology_analysis_agent_resolution_events`
RENAME TO `methodology_analysis_agent_resolution_events_legacy_v1`;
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
	`gate_schema_version` text DEFAULT 'v2' NOT NULL CHECK (`gate_schema_version` IN ('legacy_v1','v2')),
	`evidence_gate_status` text DEFAULT 'pending' NOT NULL CHECK (`evidence_gate_status` IN ('legacy_unverified','pending','ready','blocked')),
	`product_gate_status` text DEFAULT 'blocked' NOT NULL CHECK (`product_gate_status` IN ('blocked','internal_preview','publication_review_ready')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`pipeline_id`) REFERENCES `methodology_analysis_pipelines`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_run_id`) REFERENCES `methodology_analysis_agent_runs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	CHECK (`agreement_status`<>'unresolved' OR `final_status`='human_review_required'),
	CHECK (
		(`gate_schema_version`='legacy_v1'
			AND `evidence_gate_status`='legacy_unverified'
			AND `product_gate_status`='blocked')
		OR (`gate_schema_version`='v2' AND `evidence_gate_status`<>'legacy_unverified')
	),
	CHECK (
		`gate_schema_version`='legacy_v1'
		OR `final_status`<>'candidate_academic_review_required'
		OR `evidence_gate_status`='ready'
	),
	CHECK (`product_gate_status`='blocked' OR `evidence_gate_status`='ready'),
	CHECK (
		`product_gate_status`<>'publication_review_ready'
		OR `final_status`='candidate_academic_review_required'
	)
);
--> statement-breakpoint
INSERT INTO `methodology_analysis_agent_resolution_events` (
	`id`,`pipeline_id`,`reviewer_run_id`,`release_id`,`node_id`,`subject`,
	`agreement_status`,`resolution_json`,`final_status`,`gate_schema_version`,
	`evidence_gate_status`,`product_gate_status`,`created_at`
)
SELECT
	`id`,`pipeline_id`,`reviewer_run_id`,`release_id`,`node_id`,`subject`,
	`agreement_status`,`resolution_json`,`final_status`,'legacy_v1',
	'legacy_unverified','blocked',`created_at`
FROM `methodology_analysis_agent_resolution_events_legacy_v1`;
--> statement-breakpoint
DROP TABLE `methodology_analysis_agent_resolution_events_legacy_v1`;
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_analysis_agent_resolution_events_identity_uq`
ON `methodology_analysis_agent_resolution_events` (`pipeline_id`,`reviewer_run_id`,`release_id`,`node_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `methodology_analysis_agent_resolution_events_gate_idx`
ON `methodology_analysis_agent_resolution_events` (`release_id`,`node_id`,`evidence_gate_status`,`product_gate_status`,`created_at`);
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
CREATE TRIGGER `methodology_analysis_agent_resolution_events_v2_evidence_ready`
BEFORE INSERT ON `methodology_analysis_agent_resolution_events`
WHEN NEW.gate_schema_version='v2' AND NEW.evidence_gate_status='ready'
BEGIN
	SELECT CASE WHEN NOT EXISTS (
		SELECT 1
		FROM `methodology_analysis_agent_output_events` AS output
		INNER JOIN `methodology_analysis_agent_runs` AS output_run
			ON output_run.id=output.agent_run_id
		INNER JOIN json_each(output.evidence_link_ids_json) AS reference
		INNER JOIN `methodology_analysis_agent_evidence_links` AS evidence
			ON evidence.id=reference.value
		INNER JOIN `methodology_analysis_agent_runs` AS evidence_run
			ON evidence_run.id=evidence.agent_run_id
		WHERE output_run.pipeline_id=NEW.pipeline_id
			AND output.release_id=NEW.release_id
			AND output.node_id=NEW.node_id
			AND evidence_run.pipeline_id=NEW.pipeline_id
			AND evidence.release_id=NEW.release_id
			AND evidence.node_id=NEW.node_id
			AND evidence.evidence_schema_version='v2'
			AND evidence.supports_method_steps=1
	)
	THEN RAISE(ABORT,'evidence-ready gate requires v2 method-supporting evidence')
	END;
	SELECT CASE WHEN EXISTS (
		SELECT 1
		FROM `methodology_analysis_agent_output_events` AS output
		INNER JOIN `methodology_analysis_agent_runs` AS output_run
			ON output_run.id=output.agent_run_id
		INNER JOIN json_each(output.evidence_link_ids_json) AS reference
		LEFT JOIN `methodology_analysis_agent_evidence_links` AS evidence
			ON evidence.id=reference.value
		LEFT JOIN `methodology_analysis_agent_runs` AS evidence_run
			ON evidence_run.id=evidence.agent_run_id
		WHERE output_run.pipeline_id=NEW.pipeline_id
			AND output.release_id=NEW.release_id
			AND output.node_id=NEW.node_id
			AND (
				reference.type<>'text'
				OR evidence.id IS NULL
				OR evidence_run.pipeline_id<>NEW.pipeline_id
				OR evidence.release_id<>NEW.release_id
				OR evidence.node_id<>NEW.node_id
				OR evidence.evidence_schema_version<>'v2'
			)
	)
	THEN RAISE(ABORT,'evidence-ready gate requires every output reference to resolve to v2 evidence')
	END;
END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_resolution_events_no_update`
BEFORE UPDATE ON `methodology_analysis_agent_resolution_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_resolution_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_analysis_agent_resolution_events_no_delete`
BEFORE DELETE ON `methodology_analysis_agent_resolution_events`
BEGIN SELECT RAISE(ABORT,'methodology_analysis_agent_resolution_events is append-only'); END;
--> statement-breakpoint
CREATE VIEW `methodology_analysis_current_gate_statuses` AS
SELECT resolution.*
FROM `methodology_analysis_agent_resolution_events` AS resolution
WHERE resolution.rowid=(
	SELECT candidate.rowid
	FROM `methodology_analysis_agent_resolution_events` AS candidate
	WHERE candidate.pipeline_id=resolution.pipeline_id
		AND candidate.release_id=resolution.release_id
		AND candidate.node_id=resolution.node_id
	ORDER BY candidate.created_at DESC,candidate.rowid DESC
	LIMIT 1
);
--> statement-breakpoint
