CREATE TABLE `methodology_teacher_priority_events` (
	`id` text PRIMARY KEY NOT NULL,
	`subject` text NOT NULL CHECK (`subject` IN ('math','chinese','english','physics','chemistry','biology','history','geography','politics','informatics')),
	`supplied_name` text NOT NULL CHECK (length(trim(`supplied_name`)) > 0),
	`track` text DEFAULT 'gaokao' NOT NULL CHECK (`track` IN ('gaokao','qiangji','competition')),
	`priority_level` text DEFAULT 'highest' NOT NULL CHECK (`priority_level` IN ('highest','high','normal')),
	`priority_source` text NOT NULL CHECK (length(trim(`priority_source`)) > 0),
	`instruction_scope_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`instruction_scope_json`)),
	`instructed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_teacher_priority_events_directive_uq` ON `methodology_teacher_priority_events` (`priority_source`,`subject`,`supplied_name`,`instructed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_priority_events_queue_idx` ON `methodology_teacher_priority_events` (`priority_level`,`track`,`subject`,`instructed_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_priority_events_name_idx` ON `methodology_teacher_priority_events` (`supplied_name`,`subject`,`instructed_at`);
--> statement-breakpoint
CREATE TABLE `methodology_teacher_identity_events` (
	`id` text PRIMARY KEY NOT NULL,
	`teacher_priority_event_id` text NOT NULL,
	`source_registry_id` text,
	`creator_id` text,
	`platform` text DEFAULT 'unknown' NOT NULL CHECK (`platform` IN ('bilibili','douyin','web','unknown')),
	`external_creator_id` text,
	`resolved_display_name` text,
	`profile_url` text,
	`decision` text NOT NULL CHECK (`decision` IN ('pending','resolved','ambiguous','no_match','rejected')),
	`confidence_bps` integer DEFAULT 0 NOT NULL CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`)),
	`checked_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`teacher_priority_event_id`) REFERENCES `methodology_teacher_priority_events`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_registry_id`) REFERENCES `methodology_source_registry`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`creator_id`) REFERENCES `methodology_creators`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_identity_events_latest_idx` ON `methodology_teacher_identity_events` (`teacher_priority_event_id`,`checked_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_identity_events_external_idx` ON `methodology_teacher_identity_events` (`platform`,`external_creator_id`,`checked_at`);
--> statement-breakpoint
CREATE INDEX `methodology_teacher_identity_events_decision_idx` ON `methodology_teacher_identity_events` (`decision`,`checked_at`);
--> statement-breakpoint
CREATE TABLE `methodology_content_targeting_events` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`teacher_priority_event_id` text NOT NULL,
	`track` text DEFAULT 'gaokao' NOT NULL CHECK (`track` IN ('gaokao','qiangji','competition')),
	`grade_stages_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`grade_stages_json`) AND json_type(`grade_stages_json`)='array' AND json_array_length(`grade_stages_json`) > 0),
	`revision_rounds_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`revision_rounds_json`) AND json_type(`revision_rounds_json`)='array' AND json_array_length(`revision_rounds_json`) > 0),
	`content_roles_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`content_roles_json`) AND json_type(`content_roles_json`)='array' AND json_array_length(`content_roles_json`) > 0),
	`label_evidence_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`label_evidence_json`) AND json_type(`label_evidence_json`)='array'),
	`priority_level` text DEFAULT 'highest' NOT NULL CHECK (`priority_level` IN ('highest','high','normal')),
	`priority_source` text NOT NULL CHECK (length(trim(`priority_source`)) > 0),
	`decision` text DEFAULT 'candidate' NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`tagger_type` text DEFAULT 'model' NOT NULL CHECK (`tagger_type` IN ('system','model','teacher','academic_reviewer','editor','admin')),
	`tagged_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`teacher_priority_event_id`) REFERENCES `methodology_teacher_priority_events`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `methodology_content_targeting_events_identity_uq` ON `methodology_content_targeting_events` (`content_id`,`teacher_priority_event_id`,`tagged_at`,`tagger_type`);
--> statement-breakpoint
CREATE INDEX `methodology_content_targeting_events_content_idx` ON `methodology_content_targeting_events` (`content_id`,`tagged_at`);
--> statement-breakpoint
CREATE INDEX `methodology_content_targeting_events_teacher_idx` ON `methodology_content_targeting_events` (`teacher_priority_event_id`,`decision`,`tagged_at`);
--> statement-breakpoint
CREATE INDEX `methodology_content_targeting_events_track_idx` ON `methodology_content_targeting_events` (`track`,`priority_level`,`decision`,`tagged_at`);
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_priority_events_no_update`
BEFORE UPDATE ON `methodology_teacher_priority_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_priority_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_priority_events_no_delete`
BEFORE DELETE ON `methodology_teacher_priority_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_priority_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_identity_events_no_update`
BEFORE UPDATE ON `methodology_teacher_identity_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_identity_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_teacher_identity_events_no_delete`
BEFORE DELETE ON `methodology_teacher_identity_events`
BEGIN SELECT RAISE(ABORT,'methodology_teacher_identity_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_targeting_events_no_update`
BEFORE UPDATE ON `methodology_content_targeting_events`
BEGIN SELECT RAISE(ABORT,'methodology_content_targeting_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `methodology_content_targeting_events_no_delete`
BEFORE DELETE ON `methodology_content_targeting_events`
BEGIN SELECT RAISE(ABORT,'methodology_content_targeting_events is append-only'); END;
