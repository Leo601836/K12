-- Provider-agnostic subject boundary for production-scale identity, isolation,
-- retention and erasure. External identifiers are never stored here: callers
-- must supply a keyed, provider-scoped pseudonymous digest (for example HMAC),
-- not a plain hash of a guessable phone number, email address or account id.
CREATE TABLE `production_subjects` (
	`id` text PRIMARY KEY NOT NULL,
	`identity_kind` text NOT NULL,
	`provider_key` text NOT NULL,
	`provider_subject_hash` text NOT NULL,
	`status` text NOT NULL DEFAULT 'active',
	`retention_class` text NOT NULL,
	`deletion_requested_at` integer,
	`deleted_at` integer,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	CONSTRAINT `production_subjects_kind_ck` CHECK (`identity_kind` IN ('anonymous','external')),
	CONSTRAINT `production_subjects_status_ck` CHECK (`status` IN ('active','deletion_requested','deleted')),
	CONSTRAINT `production_subjects_retention_ck` CHECK (`retention_class` IN ('anonymous_24h','account_managed','legal_hold_review')),
	CONSTRAINT `production_subjects_hash_ck` CHECK (length(`provider_subject_hash`) >= 32),
	CONSTRAINT `production_subjects_deleted_time_ck` CHECK (`status`<>'deleted' OR `deleted_at` IS NOT NULL),
	CONSTRAINT `production_subjects_requested_time_ck` CHECK (`status`='active' OR `deletion_requested_at` IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `production_subjects_provider_hash_uq` ON `production_subjects` (`provider_key`,`provider_subject_hash`);
--> statement-breakpoint
CREATE INDEX `production_subjects_status_retention_idx` ON `production_subjects` (`status`,`retention_class`,`updated_at`);
--> statement-breakpoint

CREATE TABLE `production_subject_sessions` (
	`session_id` text PRIMARY KEY NOT NULL,
	`subject_id` text NOT NULL,
	`linked_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `production_subjects`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `production_subject_sessions_subject_idx` ON `production_subject_sessions` (`subject_id`,`linked_at`);
--> statement-breakpoint

CREATE TABLE `production_subject_lifecycle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`subject_id` text NOT NULL,
	`event_type` text NOT NULL,
	`actor_type` text NOT NULL,
	`session_count` integer NOT NULL DEFAULT 0,
	`evidence_json` text NOT NULL DEFAULT '{}',
	`occurred_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`subject_id`) REFERENCES `production_subjects`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `production_subject_lifecycle_type_ck` CHECK (`event_type` IN ('registered','deletion_requested','deletion_completed','retention_expired','deletion_failed')),
	CONSTRAINT `production_subject_lifecycle_actor_ck` CHECK (`actor_type` IN ('system','subject','administrator')),
	CONSTRAINT `production_subject_lifecycle_count_ck` CHECK (`session_count` >= 0),
	CONSTRAINT `production_subject_lifecycle_evidence_ck` CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object')
);
--> statement-breakpoint
CREATE INDEX `production_subject_lifecycle_subject_time_idx` ON `production_subject_lifecycle_events` (`subject_id`,`occurred_at`);
--> statement-breakpoint

-- Existing anonymous demo sessions remain valid after the migration.  Their
-- random token hashes become provider-scoped subject hashes; raw tokens are
-- never copied into the identity layer.
INSERT INTO `production_subjects` (
	`id`,`identity_kind`,`provider_key`,`provider_subject_hash`,`status`,`retention_class`,`created_at`,`updated_at`
)
SELECT
	'subject:anonymous:' || session.`id`,
	'anonymous',
	'anonymous-demo-v1',
	session.`token_hash`,
	'active',
	'anonymous_24h',
	session.`created_at`,
	session.`created_at`
FROM `app_sessions` session;
--> statement-breakpoint
INSERT INTO `production_subject_sessions` (`session_id`,`subject_id`,`linked_at`)
SELECT session.`id`, 'subject:anonymous:' || session.`id`, session.`created_at`
FROM `app_sessions` session;
--> statement-breakpoint
INSERT INTO `production_subject_lifecycle_events` (
	`id`,`subject_id`,`event_type`,`actor_type`,`session_count`,`evidence_json`,`occurred_at`
)
SELECT
	'lifecycle:registered:' || subject.`id`,
	subject.`id`,
	'registered',
	'system',
	1,
	json_object('migration','0054','identityKind','anonymous'),
	subject.`created_at`
FROM `production_subjects` subject;
--> statement-breakpoint

CREATE TRIGGER `production_subjects_registered_event`
AFTER INSERT ON `production_subjects`
BEGIN
	INSERT INTO `production_subject_lifecycle_events` (
		`id`,`subject_id`,`event_type`,`actor_type`,`session_count`,`evidence_json`,`occurred_at`
	) VALUES (
		'lifecycle:registered:' || NEW.`id`,
		NEW.`id`,
		'registered',
		'system',
		0,
		json_object('identityKind',NEW.`identity_kind`,'providerKey',NEW.`provider_key`),
		NEW.`created_at`
	);
END;
--> statement-breakpoint

-- Identity keys and session ownership are immutable.  A new link must be
-- created through an explicit authentication/claim workflow, never reassigned.
CREATE TRIGGER `production_subjects_identity_immutable`
BEFORE UPDATE OF `identity_kind`,`provider_key`,`provider_subject_hash` ON `production_subjects`
WHEN NOT (
	NEW.`status`='deleted' AND
	OLD.`status`<>'deleted' AND
	NEW.`identity_kind`=OLD.`identity_kind` AND
	NEW.`provider_key`='deleted-tombstone-v1' AND
	length(NEW.`provider_subject_hash`)=64 AND
	NEW.`provider_subject_hash`<>OLD.`provider_subject_hash`
)
BEGIN
	SELECT RAISE(ABORT,'production subject identity is immutable');
END;
--> statement-breakpoint
CREATE TRIGGER `production_subject_sessions_immutable`
BEFORE UPDATE ON `production_subject_sessions`
BEGIN
	SELECT RAISE(ABORT,'production subject session ownership is immutable');
END;
--> statement-breakpoint
CREATE TRIGGER `production_subject_sessions_active_insert`
BEFORE INSERT ON `production_subject_sessions`
WHEN NOT EXISTS (
	SELECT 1 FROM `production_subjects` subject
	WHERE subject.`id`=NEW.`subject_id` AND subject.`status`='active'
)
BEGIN
	SELECT RAISE(ABORT,'cannot link a session to an inactive subject');
END;
--> statement-breakpoint

-- Lifecycle evidence is append-only.  It contains only a subject surrogate,
-- aggregate counts and structured evidence; user content must not be copied in.
CREATE TRIGGER `production_subject_lifecycle_no_update`
BEFORE UPDATE ON `production_subject_lifecycle_events`
BEGIN
	SELECT RAISE(ABORT,'production subject lifecycle events are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `production_subject_lifecycle_no_delete`
BEFORE DELETE ON `production_subject_lifecycle_events`
BEGIN
	SELECT RAISE(ABORT,'production subject lifecycle events are append-only');
END;
--> statement-breakpoint

CREATE TRIGGER `production_subjects_status_transition_gate`
BEFORE UPDATE OF `status` ON `production_subjects`
WHEN NOT (
	(OLD.`status`='active' AND NEW.`status`='deletion_requested') OR
	(OLD.`status`='active' AND NEW.`status`='deleted' AND OLD.`identity_kind`='anonymous') OR
	(OLD.`status`='deletion_requested' AND NEW.`status`='deleted') OR
	(OLD.`status`=NEW.`status`)
)
BEGIN
	SELECT RAISE(ABORT,'invalid production subject status transition');
END;
--> statement-breakpoint
CREATE TRIGGER `production_subjects_delete_requires_no_sessions`
BEFORE UPDATE OF `status` ON `production_subjects`
WHEN NEW.`status`='deleted' AND EXISTS (
	SELECT 1 FROM `production_subject_sessions` link WHERE link.`subject_id`=OLD.`id`
)
BEGIN
	SELECT RAISE(ABORT,'cannot complete subject deletion while sessions remain');
END;
--> statement-breakpoint

-- Closing the final anonymous session records retention completion.  Explicit
-- account erasure first changes the subject to deletion_requested; deleting its
-- final session then records completion.  External active subjects are retained
-- across ordinary session expiry so they can sign in again.
CREATE TRIGGER `production_subject_sessions_finalize_subject`
AFTER DELETE ON `production_subject_sessions`
WHEN NOT EXISTS (
	SELECT 1 FROM `production_subject_sessions` remaining
	WHERE remaining.`subject_id`=OLD.`subject_id`
) AND EXISTS (
	SELECT 1 FROM `production_subjects` subject
	WHERE subject.`id`=OLD.`subject_id`
	  AND (
		subject.`status`='deletion_requested' OR
		(subject.`status`='active' AND subject.`identity_kind`='anonymous')
	  )
)
BEGIN
	INSERT INTO `production_subject_lifecycle_events` (
		`id`,`subject_id`,`event_type`,`actor_type`,`session_count`,`evidence_json`,`occurred_at`
	)
	SELECT
		'lifecycle:finalized:' || OLD.`subject_id` || ':' || unixepoch(),
		OLD.`subject_id`,
		CASE WHEN subject.`status`='deletion_requested' THEN 'deletion_completed' ELSE 'retention_expired' END,
		'system',
		0,
		json_object('remainingSessions',0,'source','session-cascade'),
		unixepoch()
	FROM `production_subjects` subject
	WHERE subject.`id`=OLD.`subject_id`;

	UPDATE `production_subjects`
	SET `status`='deleted',
		`provider_key`='deleted-tombstone-v1',
		`provider_subject_hash`=lower(hex(randomblob(32))),
		`deletion_requested_at`=coalesce(`deletion_requested_at`,unixepoch()),
		`deleted_at`=unixepoch(),
		`updated_at`=unixepoch()
	WHERE `id`=OLD.`subject_id`;
END;
