-- Human approval is an append-only decision bound to an immutable registry
-- version. Existing rows are all pending today; if this migration encounters a
-- legacy approved flag without an event, it fails closed by returning it to
-- pending review instead of silently trusting mutable state.
UPDATE `grading_standard_profiles`
SET `review_status`='pending_review',`product_eligible`=0,
    `human_review_required`=1,`updated_at`=unixepoch()
WHERE `review_status`='approved' OR `product_eligible`=1;
--> statement-breakpoint
UPDATE `grading_standard_profile_sources`
SET `review_status`='pending_review'
WHERE `review_status`='approved';
--> statement-breakpoint
UPDATE `grading_standard_sources`
SET `review_status`='pending_review',`updated_at`=unixepoch()
WHERE `review_status`='approved';
--> statement-breakpoint

CREATE TABLE `grading_standard_review_events` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_key` text NOT NULL,
	`entity_version` text NOT NULL,
	`decision` text NOT NULL,
	`content_digest` text NOT NULL,
	`reviewer_ref` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	CONSTRAINT `grading_review_events_entity_ck` CHECK (`entity_type` IN ('source','profile_source','profile')),
	CONSTRAINT `grading_review_events_decision_ck` CHECK (`decision` IN ('approved','rejected','returned_to_review','product_eligible','product_disabled')),
	CONSTRAINT `grading_review_events_digest_ck` CHECK (length(`content_digest`)=64),
	CONSTRAINT `grading_review_events_reviewer_ck` CHECK (length(trim(`reviewer_ref`))>0),
	CONSTRAINT `grading_review_events_reason_ck` CHECK (length(trim(`reason`))>0)
);
--> statement-breakpoint
CREATE INDEX `grading_standard_review_events_entity_idx`
ON `grading_standard_review_events` (`entity_type`,`entity_key`,`entity_version`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `grading_standard_review_events_no_update`
BEFORE UPDATE ON `grading_standard_review_events`
BEGIN
	SELECT RAISE(ABORT,'grading standard review events are append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_review_events_no_delete`
BEFORE DELETE ON `grading_standard_review_events`
BEGIN
	SELECT RAISE(ABORT,'grading standard review events are append-only');
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_no_direct_approved_insert`
BEFORE INSERT ON `grading_standard_sources`
WHEN NEW.`review_status`='approved'
BEGIN
	SELECT RAISE(ABORT,'grading source approval requires an append-only review event');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profile_sources_no_direct_approved_insert`
BEFORE INSERT ON `grading_standard_profile_sources`
WHEN NEW.`review_status`='approved'
BEGIN
	SELECT RAISE(ABORT,'grading profile-source approval requires an append-only review event');
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_sources`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading source review transition requires a matching append-only event')
	WHERE NOT EXISTS (
		SELECT 1 FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='source'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=coalesce(CAST(NEW.`exam_year` AS text),'undated') || ':' || CAST(NEW.`observed_at` AS text)
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
	);
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profile_sources_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_profile_sources`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading profile-source review transition requires a matching append-only event')
	WHERE NOT EXISTS (
		SELECT 1 FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile_source'
		  AND event.`entity_key`=NEW.`profile_id` || '|' || NEW.`source_id` || '|' || NEW.`evidence_role`
		  AND event.`entity_version`='locator-v1'
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
	);
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profiles_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_profiles`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading profile review transition requires a matching append-only event')
	WHERE NOT EXISTS (
		SELECT 1 FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=NEW.`profile_version`
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
	);
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profiles_product_event_gate`
BEFORE UPDATE OF `product_eligible` ON `grading_standard_profiles`
WHEN NEW.`product_eligible`<>OLD.`product_eligible`
BEGIN
	SELECT RAISE(ABORT,'grading product eligibility requires a matching append-only event')
	WHERE NOT EXISTS (
		SELECT 1 FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=NEW.`profile_version`
		  AND (
			(NEW.`product_eligible`=1 AND event.`decision`='product_eligible')
			OR (NEW.`product_eligible`=0 AND event.`decision`='product_disabled')
		  )
	);
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_content_immutable`
BEFORE UPDATE OF `authority_code`,`partition_id`,`exam_year`,`title`,`source_url`,`source_kind`,`evidence_scope`,`published_at`,`observed_at`,`rights_status`,`content_capture_status`,`formal_scoring_authority`,`notes`
ON `grading_standard_sources`
BEGIN
	SELECT RAISE(ABORT,'grading source content is immutable; insert a new version');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profiles_content_immutable`
BEFORE UPDATE OF `partition_id`,`scope_type`,`exam_year`,`grade_stage`,`track`,`subject`,`paper_regime`,`title`,`profile_version`,`profile_json`,`human_review_required`,`formal_scoring_eligible`,`disclaimer`
ON `grading_standard_profiles`
BEGIN
	SELECT RAISE(ABORT,'grading profile content is immutable; insert a new version');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profile_sources_content_immutable`
BEFORE UPDATE OF `profile_id`,`source_id`,`evidence_role`,`evidence_locator_json`
ON `grading_standard_profile_sources`
BEGIN
	SELECT RAISE(ABORT,'grading profile-source evidence is immutable; insert a new link version');
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_no_delete`
BEFORE DELETE ON `grading_standard_sources`
BEGIN
	SELECT RAISE(ABORT,'grading sources are versioned and cannot be deleted');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profiles_no_delete`
BEFORE DELETE ON `grading_standard_profiles`
BEGIN
	SELECT RAISE(ABORT,'grading profiles are versioned and cannot be deleted');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profile_sources_no_delete`
BEFORE DELETE ON `grading_standard_profile_sources`
BEGIN
	SELECT RAISE(ABORT,'grading profile-source links are versioned and cannot be deleted');
END;
