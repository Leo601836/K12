CREATE TABLE `__new_knowledge_methodology_content_match_events` (
	`id` text PRIMARY KEY NOT NULL,
	`release_id` text NOT NULL,
	`content_id` text NOT NULL,
	`node_id` text NOT NULL,
	`match_type` text NOT NULL CHECK (`match_type` IN ('screened_manifest_topic_ref','screened_manifest_title','screened_manifest_scope_pending_classification','manual')),
	`confidence_bps` integer DEFAULT 0 NOT NULL CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	`decision` text DEFAULT 'candidate' NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`matcher_version` text NOT NULL CHECK (length(trim(`matcher_version`)) > 0),
	`matched_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_knowledge_methodology_content_match_events`
(`id`,`release_id`,`content_id`,`node_id`,`match_type`,`confidence_bps`,`evidence_json`,`decision`,`matcher_version`,`matched_at`,`created_at`)
SELECT `id`,`release_id`,`content_id`,`node_id`,`match_type`,`confidence_bps`,`evidence_json`,`decision`,`matcher_version`,`matched_at`,`created_at`
FROM `knowledge_methodology_content_match_events`;
--> statement-breakpoint
DROP TABLE `knowledge_methodology_content_match_events`;
--> statement-breakpoint
ALTER TABLE `__new_knowledge_methodology_content_match_events`
RENAME TO `knowledge_methodology_content_match_events`;
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_methodology_content_match_events_identity_uq`
ON `knowledge_methodology_content_match_events` (`release_id`,`content_id`,`node_id`,`matcher_version`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_content_match_events_node_idx`
ON `knowledge_methodology_content_match_events` (`release_id`,`node_id`,`decision`,`matched_at`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_content_match_events_content_idx`
ON `knowledge_methodology_content_match_events` (`content_id`,`matched_at`);
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_content_match_events_no_update`
BEFORE UPDATE ON `knowledge_methodology_content_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_content_match_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_content_match_events_no_delete`
BEFORE DELETE ON `knowledge_methodology_content_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_content_match_events is append-only'); END;
--> statement-breakpoint
CREATE TABLE `knowledge_methodology_matcher_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`release_id` text NOT NULL,
	`matcher_version` text NOT NULL CHECK (length(trim(`matcher_version`)) > 0),
	`matcher_base_version` text NOT NULL CHECK (length(trim(`matcher_base_version`)) > 0),
	`snapshot_hash` text NOT NULL CHECK (length(`snapshot_hash`) = 16 AND `snapshot_hash` NOT GLOB '*[^0-9a-f]*'),
	`source_observed_through` integer NOT NULL,
	`inventory_event_count` integer DEFAULT 0 NOT NULL CHECK (`inventory_event_count` >= 0),
	`inventory_match_count` integer DEFAULT 0 NOT NULL CHECK (`inventory_match_count` >= 0),
	`content_match_count` integer DEFAULT 0 NOT NULL CHECK (`content_match_count` >= 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`release_id`) REFERENCES `knowledge_graph_releases`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_methodology_matcher_snapshots_release_version_uq`
ON `knowledge_methodology_matcher_snapshots` (`release_id`,`matcher_version`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_matcher_snapshots_release_created_idx`
ON `knowledge_methodology_matcher_snapshots` (`release_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_matcher_snapshots_no_update`
BEFORE UPDATE ON `knowledge_methodology_matcher_snapshots`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_matcher_snapshots is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_matcher_snapshots_no_delete`
BEFORE DELETE ON `knowledge_methodology_matcher_snapshots`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_matcher_snapshots is append-only'); END;
--> statement-breakpoint
CREATE TABLE `knowledge_methodology_matcher_activation_events` (
	`id` text PRIMARY KEY NOT NULL,
	`release_id` text NOT NULL,
	`snapshot_id` text NOT NULL,
	`activated_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`release_id`) REFERENCES `knowledge_graph_releases`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`snapshot_id`) REFERENCES `knowledge_methodology_matcher_snapshots`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_methodology_matcher_activation_events_snapshot_uq`
ON `knowledge_methodology_matcher_activation_events` (`snapshot_id`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_matcher_activation_events_release_created_idx`
ON `knowledge_methodology_matcher_activation_events` (`release_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_matcher_activation_events_validate_insert`
BEFORE INSERT ON `knowledge_methodology_matcher_activation_events`
BEGIN
	SELECT CASE
		WHEN NOT EXISTS (
			SELECT 1
			FROM `knowledge_methodology_matcher_snapshots` AS candidate
			WHERE candidate.id = NEW.snapshot_id
				AND candidate.release_id = NEW.release_id
		)
		THEN RAISE(ABORT,'matcher activation release does not match snapshot')
	END;
	SELECT CASE
		WHEN EXISTS (
			SELECT 1
			FROM `knowledge_methodology_matcher_snapshots` AS candidate
			WHERE candidate.id = NEW.snapshot_id
				AND (
					candidate.inventory_event_count <> (
						SELECT COUNT(DISTINCT inventory_match.inventory_event_id)
						FROM `knowledge_methodology_inventory_match_events` AS inventory_match
						WHERE inventory_match.release_id = candidate.release_id
							AND inventory_match.matcher_version = candidate.matcher_version
					)
					OR candidate.inventory_match_count <> (
						SELECT COUNT(*)
						FROM `knowledge_methodology_inventory_match_events` AS inventory_match
						WHERE inventory_match.release_id = candidate.release_id
							AND inventory_match.matcher_version = candidate.matcher_version
					)
					OR candidate.content_match_count <> (
						SELECT COUNT(*)
						FROM `knowledge_methodology_content_match_events` AS content_match
						WHERE content_match.release_id = candidate.release_id
							AND content_match.matcher_version = candidate.matcher_version
					)
				)
		)
		THEN RAISE(ABORT,'incomplete matcher snapshot cannot be activated')
	END;
	SELECT CASE
		WHEN EXISTS (
			SELECT 1
			FROM `knowledge_methodology_matcher_activation_events` AS previous_activation
			JOIN `knowledge_methodology_matcher_snapshots` AS previous_snapshot
				ON previous_snapshot.id = previous_activation.snapshot_id
			JOIN `knowledge_methodology_matcher_snapshots` AS candidate
				ON candidate.id = NEW.snapshot_id
			WHERE previous_activation.release_id = NEW.release_id
				AND previous_activation.rowid = (
					SELECT latest.rowid
					FROM `knowledge_methodology_matcher_activation_events` AS latest
					WHERE latest.release_id = NEW.release_id
					ORDER BY latest.rowid DESC
					LIMIT 1
				)
				AND previous_snapshot.source_observed_through > candidate.source_observed_through
		)
		THEN RAISE(ABORT,'older matcher snapshot cannot replace current snapshot')
	END;
END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_matcher_activation_events_no_update`
BEFORE UPDATE ON `knowledge_methodology_matcher_activation_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_matcher_activation_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_matcher_activation_events_no_delete`
BEFORE DELETE ON `knowledge_methodology_matcher_activation_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_matcher_activation_events is append-only'); END;
--> statement-breakpoint
CREATE VIEW `knowledge_methodology_current_matcher_snapshots` AS
SELECT snapshot.*
FROM `knowledge_methodology_matcher_snapshots` AS snapshot
JOIN `knowledge_methodology_matcher_activation_events` AS activation
	ON activation.snapshot_id = snapshot.id
WHERE activation.rowid = (
	SELECT candidate.rowid
	FROM `knowledge_methodology_matcher_activation_events` AS candidate
	WHERE candidate.release_id = snapshot.release_id
	ORDER BY candidate.rowid DESC
	LIMIT 1
);
--> statement-breakpoint
CREATE VIEW `knowledge_methodology_current_inventory_matches` AS
SELECT match.*
FROM `knowledge_methodology_inventory_match_events` AS match
JOIN `knowledge_methodology_current_matcher_snapshots` AS snapshot
	ON snapshot.release_id = match.release_id
	AND snapshot.matcher_version = match.matcher_version;
--> statement-breakpoint
CREATE VIEW `knowledge_methodology_current_content_matches` AS
SELECT match.*
FROM `knowledge_methodology_content_match_events` AS match
JOIN `knowledge_methodology_current_matcher_snapshots` AS snapshot
	ON snapshot.release_id = match.release_id
	AND snapshot.matcher_version = match.matcher_version;
