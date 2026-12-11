-- Complete, explicit coverage bookkeeping for the G3 mathematics taxonomy and
-- a candidate-only authoring queue for uncovered student-requested topics.
-- Nothing in these tables is student-facing or product eligible by itself.
CREATE TABLE `specialization_taxonomy_coverage_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`taxonomy_version` text NOT NULL,
	`source_digest` text NOT NULL,
	`node_count` integer NOT NULL,
	`explicit_state_count` integer NOT NULL,
	`trainable_node_count` integer NOT NULL,
	`approved_ready_count` integer DEFAULT 0 NOT NULL,
	`demo_only_count` integer DEFAULT 0 NOT NULL,
	`missing_count` integer DEFAULT 0 NOT NULL,
	`coverage_complete` integer DEFAULT false NOT NULL,
	`publication_ready` integer DEFAULT false NOT NULL,
	`generator_version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `specialization_taxonomy_snapshots_digest_ck` CHECK (`source_digest` GLOB '[0-9a-f]*' AND length(`source_digest`)=64),
	CONSTRAINT `specialization_taxonomy_snapshots_counts_ck` CHECK (`node_count` > 0 AND `explicit_state_count` BETWEEN 0 AND `node_count` AND `trainable_node_count` BETWEEN 0 AND `node_count` AND `approved_ready_count` BETWEEN 0 AND `trainable_node_count` AND `demo_only_count` BETWEEN 0 AND `trainable_node_count` AND `missing_count` BETWEEN 0 AND `trainable_node_count`),
	CONSTRAINT `specialization_taxonomy_snapshots_coverage_ck` CHECK (`coverage_complete` IN (0,1) AND (`coverage_complete`=0 OR `explicit_state_count`=`node_count`)),
	CONSTRAINT `specialization_taxonomy_snapshots_publication_ck` CHECK (`publication_ready` IN (0,1) AND (`publication_ready`=0 OR (`coverage_complete`=1 AND `approved_ready_count`=`trainable_node_count`)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_taxonomy_snapshots_scope_digest_uq`
ON `specialization_taxonomy_coverage_snapshots` (`grade`,`track`,`subject`,`taxonomy_version`,`source_digest`);
--> statement-breakpoint
CREATE INDEX `specialization_taxonomy_snapshots_scope_created_idx`
ON `specialization_taxonomy_coverage_snapshots` (`grade`,`track`,`subject`,`created_at`);
--> statement-breakpoint

CREATE TABLE `specialization_taxonomy_coverage_rows` (
	`snapshot_id` text NOT NULL,
	`knowledge_node_id` text NOT NULL,
	`node_title_snapshot` text NOT NULL,
	`node_kind` text NOT NULL,
	`taxonomy_review_status` text NOT NULL,
	`training_content_status` text NOT NULL,
	`assessment_status` text NOT NULL,
	`product_status` text NOT NULL,
	`content_card_ids_json` text DEFAULT '[]' NOT NULL,
	`evidence_json` text DEFAULT '{}' NOT NULL,
	`human_review_required` integer DEFAULT true NOT NULL,
	`product_eligible` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY (`snapshot_id`,`knowledge_node_id`),
	FOREIGN KEY (`snapshot_id`) REFERENCES `specialization_taxonomy_coverage_snapshots`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`knowledge_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `specialization_taxonomy_rows_kind_ck` CHECK (`node_kind` IN ('root','knowledge_domain','knowledge_point','unknown')),
	CONSTRAINT `specialization_taxonomy_rows_review_ck` CHECK (`taxonomy_review_status` IN ('candidate','approved','rejected','unknown')),
	CONSTRAINT `specialization_taxonomy_rows_training_ck` CHECK (`training_content_status` IN ('scope_only','missing','demo_only','candidate_queued','approved','rejected')),
	CONSTRAINT `specialization_taxonomy_rows_assessment_ck` CHECK (`assessment_status` IN ('scope_only','missing','demo_only','candidate_queued','approved','rejected')),
	CONSTRAINT `specialization_taxonomy_rows_product_ck` CHECK (`product_status` IN ('not_trainable','blocked_pending_content','blocked_pending_review','ready')),
	CONSTRAINT `specialization_taxonomy_rows_content_json_ck` CHECK (json_valid(`content_card_ids_json`) AND json_type(`content_card_ids_json`)='array'),
	CONSTRAINT `specialization_taxonomy_rows_evidence_json_ck` CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	CONSTRAINT `specialization_taxonomy_rows_review_required_ck` CHECK (`human_review_required` IN (0,1)),
	CONSTRAINT `specialization_taxonomy_rows_product_eligible_ck` CHECK (`product_eligible` IN (0,1) AND (`product_eligible`=0 OR (`node_kind`='knowledge_point' AND `taxonomy_review_status`='approved' AND `training_content_status`='approved' AND `assessment_status`='approved' AND `product_status`='ready' AND `human_review_required`=0)))
);
--> statement-breakpoint
CREATE INDEX `specialization_taxonomy_rows_status_idx`
ON `specialization_taxonomy_coverage_rows` (`snapshot_id`,`product_status`,`training_content_status`,`assessment_status`);
--> statement-breakpoint
CREATE INDEX `specialization_taxonomy_rows_node_idx`
ON `specialization_taxonomy_coverage_rows` (`knowledge_node_id`,`created_at`);
--> statement-breakpoint

-- Runtime projection: every imported taxonomy node has a visible state even
-- before a frozen audit snapshot is written. Candidate queue activity can move
-- a missing node to candidate_queued, but never to approved or ready.
CREATE VIEW `specialization_taxonomy_coverage_current` AS
SELECT
	node.`id` AS `knowledge_node_id`,
	node.`grade` AS `grade`,
	node.`track` AS `track`,
	node.`subject` AS `subject`,
	node.`title` AS `node_title`,
	COALESCE((
		SELECT release_node.`node_kind`
		FROM `knowledge_graph_release_nodes` release_node
		JOIN `knowledge_graph_releases` release
		  ON release.`id`=release_node.`release_id`
		WHERE release_node.`node_id`=node.`id`
		  AND release.`grade`=node.`grade`
		  AND release.`track`=node.`track`
		  AND release.`subject`=node.`subject`
		ORDER BY release.`created_at` DESC
		LIMIT 1
	),'unknown') AS `node_kind`,
	COALESCE((
		SELECT release_node.`review_status`
		FROM `knowledge_graph_release_nodes` release_node
		JOIN `knowledge_graph_releases` release
		  ON release.`id`=release_node.`release_id`
		WHERE release_node.`node_id`=node.`id`
		  AND release.`grade`=node.`grade`
		  AND release.`track`=node.`track`
		  AND release.`subject`=node.`subject`
		ORDER BY release.`created_at` DESC
		LIMIT 1
	),'unknown') AS `taxonomy_review_status`,
	CASE
		WHEN COALESCE((
			SELECT release_node.`node_kind`
			FROM `knowledge_graph_release_nodes` release_node
			JOIN `knowledge_graph_releases` release ON release.`id`=release_node.`release_id`
			WHERE release_node.`node_id`=node.`id`
			ORDER BY release.`created_at` DESC LIMIT 1
		),'unknown')<>'knowledge_point' THEN 'scope_only'
		WHEN EXISTS (
			SELECT 1 FROM `specialization_content_candidate_queue` candidate
			WHERE candidate.`canonical_node_id`=node.`id`
		) THEN 'candidate_queued'
		ELSE 'missing'
	END AS `training_content_status`,
	CASE
		WHEN COALESCE((
			SELECT release_node.`node_kind`
			FROM `knowledge_graph_release_nodes` release_node
			JOIN `knowledge_graph_releases` release ON release.`id`=release_node.`release_id`
			WHERE release_node.`node_id`=node.`id`
			ORDER BY release.`created_at` DESC LIMIT 1
		),'unknown')<>'knowledge_point' THEN 'scope_only'
		WHEN EXISTS (
			SELECT 1 FROM `specialization_content_candidate_queue` candidate
			WHERE candidate.`canonical_node_id`=node.`id`
		) THEN 'candidate_queued'
		ELSE 'missing'
	END AS `assessment_status`,
	CASE
		WHEN COALESCE((
			SELECT release_node.`node_kind`
			FROM `knowledge_graph_release_nodes` release_node
			JOIN `knowledge_graph_releases` release ON release.`id`=release_node.`release_id`
			WHERE release_node.`node_id`=node.`id`
			ORDER BY release.`created_at` DESC LIMIT 1
		),'unknown')<>'knowledge_point' THEN 'not_trainable'
		WHEN EXISTS (
			SELECT 1 FROM `specialization_content_candidate_queue` candidate
			WHERE candidate.`canonical_node_id`=node.`id`
		) THEN 'blocked_pending_review'
		ELSE 'blocked_pending_content'
	END AS `product_status`,
	1 AS `human_review_required`,
	0 AS `product_eligible`,
	0 AS `formal_mastery`
FROM `knowledge_nodes` node;
--> statement-breakpoint

CREATE TABLE `specialization_content_candidate_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`program_id` text NOT NULL,
	`program_topic_id` text NOT NULL,
	`gap_id` text NOT NULL,
	`canonical_node_id` text,
	`requested_topic` text NOT NULL,
	`normalized_topic` text NOT NULL,
	`candidate_kind` text NOT NULL,
	`candidate_payload_json` text NOT NULL,
	`workflow_status` text DEFAULT 'candidate_brief_generated' NOT NULL,
	`review_status` text DEFAULT 'pending_review' NOT NULL,
	`human_review_required` integer DEFAULT true NOT NULL,
	`product_eligible` integer DEFAULT false NOT NULL,
	`formal_mastery` integer DEFAULT false NOT NULL,
	`agent_version` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `specialization_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_topic_id`) REFERENCES `specialization_program_topics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`gap_id`) REFERENCES `specialization_content_gaps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`canonical_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `specialization_candidate_queue_kind_ck` CHECK (`candidate_kind` IN ('taxonomy_classification_brief','training_and_assessment_bundle_brief')),
	CONSTRAINT `specialization_candidate_queue_payload_ck` CHECK (json_valid(`candidate_payload_json`) AND json_type(`candidate_payload_json`)='object' AND json_extract(`candidate_payload_json`,'$.candidateOnly')=1 AND json_extract(`candidate_payload_json`,'$.teachingContentGenerated')=0 AND json_extract(`candidate_payload_json`,'$.productEligible')=0),
	CONSTRAINT `specialization_candidate_queue_workflow_ck` CHECK (`workflow_status`='candidate_brief_generated'),
	CONSTRAINT `specialization_candidate_queue_review_ck` CHECK (`review_status`='pending_review' AND `human_review_required`=1),
	CONSTRAINT `specialization_candidate_queue_product_ck` CHECK (`product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_candidate_queue_topic_uq`
ON `specialization_content_candidate_queue` (`program_topic_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_candidate_queue_gap_uq`
ON `specialization_content_candidate_queue` (`gap_id`);
--> statement-breakpoint
CREATE INDEX `specialization_candidate_queue_review_idx`
ON `specialization_content_candidate_queue` (`review_status`,`candidate_kind`,`created_at`);
--> statement-breakpoint
CREATE INDEX `specialization_candidate_queue_node_idx`
ON `specialization_content_candidate_queue` (`canonical_node_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `specialization_content_candidate_queue_events` (
	`id` text PRIMARY KEY NOT NULL,
	`candidate_id` text NOT NULL,
	`session_id` text NOT NULL,
	`event_type` text NOT NULL,
	`actor_kind` text NOT NULL,
	`reviewer_ref` text,
	`evidence_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`candidate_id`) REFERENCES `specialization_content_candidate_queue`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `specialization_candidate_events_type_ck` CHECK (`event_type` IN ('queued','authoring_started','candidate_generated','review_requested','returned_for_changes','approved_for_content_integration','rejected')),
	CONSTRAINT `specialization_candidate_events_actor_ck` CHECK (`actor_kind` IN ('agent','human','system')),
	CONSTRAINT `specialization_candidate_events_evidence_ck` CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	CONSTRAINT `specialization_candidate_events_human_approval_ck` CHECK (`event_type`<>'approved_for_content_integration' OR (`actor_kind`='human' AND length(trim(`reviewer_ref`)) > 0))
);
--> statement-breakpoint
CREATE INDEX `specialization_candidate_events_current_idx`
ON `specialization_content_candidate_queue_events` (`candidate_id`,`created_at`);
--> statement-breakpoint

CREATE TRIGGER `specialization_taxonomy_snapshots_no_update`
BEFORE UPDATE ON `specialization_taxonomy_coverage_snapshots`
BEGIN
	SELECT RAISE(ABORT,'specialization taxonomy coverage snapshots are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_taxonomy_snapshots_no_delete`
BEFORE DELETE ON `specialization_taxonomy_coverage_snapshots`
BEGIN
	SELECT RAISE(ABORT,'specialization taxonomy coverage snapshots are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_taxonomy_rows_no_update`
BEFORE UPDATE ON `specialization_taxonomy_coverage_rows`
BEGIN
	SELECT RAISE(ABORT,'specialization taxonomy coverage rows are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_taxonomy_rows_no_delete`
BEFORE DELETE ON `specialization_taxonomy_coverage_rows`
BEGIN
	SELECT RAISE(ABORT,'specialization taxonomy coverage rows are append-only');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_candidate_queue_tenant_insert`
BEFORE INSERT ON `specialization_content_candidate_queue`
WHEN NOT EXISTS (
	SELECT 1
	FROM `specialization_programs` program
	JOIN `specialization_program_topics` topic
	  ON topic.`id`=NEW.`program_topic_id`
	 AND topic.`program_id`=program.`id`
	JOIN `specialization_content_gaps` gap
	  ON gap.`id`=NEW.`gap_id`
	 AND gap.`program_id`=program.`id`
	 AND gap.`program_topic_id`=topic.`id`
	 AND gap.`session_id`=program.`session_id`
	WHERE program.`id`=NEW.`program_id`
	  AND program.`session_id`=NEW.`session_id`
	  AND gap.`canonical_node_id` IS NEW.`canonical_node_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate ownership mismatch');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_candidate_queue_no_update`
BEFORE UPDATE ON `specialization_content_candidate_queue`
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate queue is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_candidate_queue_no_delete`
BEFORE DELETE ON `specialization_content_candidate_queue`
WHEN EXISTS (
	SELECT 1 FROM `app_sessions` session WHERE session.`id`=OLD.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate queue is append-only outside verified session erasure');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_candidate_events_tenant_insert`
BEFORE INSERT ON `specialization_content_candidate_queue_events`
WHEN NOT EXISTS (
	SELECT 1 FROM `specialization_content_candidate_queue` candidate
	WHERE candidate.`id`=NEW.`candidate_id`
	  AND candidate.`session_id`=NEW.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate event ownership mismatch');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_candidate_events_no_update`
BEFORE UPDATE ON `specialization_content_candidate_queue_events`
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate queue events are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `specialization_candidate_events_no_delete`
BEFORE DELETE ON `specialization_content_candidate_queue_events`
WHEN EXISTS (
	SELECT 1 FROM `app_sessions` session WHERE session.`id`=OLD.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization content candidate queue events are append-only outside verified session erasure');
END;
