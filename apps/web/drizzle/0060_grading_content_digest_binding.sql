-- Bind each immutable grading registry row to one canonical SHA-256 digest.
-- Legacy pending rows start unbound. A review workflow must calculate the
-- canonical digest, bind it exactly once, append a matching review event, and
-- only then change review/product status. SQLite cannot calculate SHA-256 by
-- itself, so the writer is responsible for canonical serialization; the
-- database guarantees that the bound value cannot later be replaced.

ALTER TABLE `grading_standard_sources`
ADD COLUMN `content_digest` text NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000';
--> statement-breakpoint
ALTER TABLE `grading_standard_profiles`
ADD COLUMN `content_digest` text NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000';
--> statement-breakpoint
ALTER TABLE `grading_standard_profile_sources`
ADD COLUMN `content_digest` text NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000';
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_digest_format_insert`
BEFORE INSERT ON `grading_standard_sources`
WHEN length(NEW.`content_digest`)<>64 OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading source content digest must be lowercase sha256'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profiles_digest_format_insert`
BEFORE INSERT ON `grading_standard_profiles`
WHEN length(NEW.`content_digest`)<>64 OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading profile content digest must be lowercase sha256'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profile_sources_digest_format_insert`
BEFORE INSERT ON `grading_standard_profile_sources`
WHEN length(NEW.`content_digest`)<>64 OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading profile-source content digest must be lowercase sha256'); END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_digest_bind_once`
BEFORE UPDATE OF `content_digest` ON `grading_standard_sources`
WHEN OLD.`content_digest`<>'0000000000000000000000000000000000000000000000000000000000000000'
  OR NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
  OR length(NEW.`content_digest`)<>64
  OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading source content digest may be bound once to lowercase sha256'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profiles_digest_bind_once`
BEFORE UPDATE OF `content_digest` ON `grading_standard_profiles`
WHEN OLD.`content_digest`<>'0000000000000000000000000000000000000000000000000000000000000000'
  OR NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
  OR length(NEW.`content_digest`)<>64
  OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading profile content digest may be bound once to lowercase sha256'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profile_sources_digest_bind_once`
BEFORE UPDATE OF `content_digest` ON `grading_standard_profile_sources`
WHEN OLD.`content_digest`<>'0000000000000000000000000000000000000000000000000000000000000000'
  OR NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
  OR length(NEW.`content_digest`)<>64
  OR NEW.`content_digest` GLOB '*[^0-9a-f]*'
BEGIN SELECT RAISE(ABORT,'grading profile-source content digest may be bound once to lowercase sha256'); END;
--> statement-breakpoint

DROP TRIGGER IF EXISTS `grading_standard_sources_review_event_gate`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `grading_standard_profile_sources_review_event_gate`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `grading_standard_profiles_review_event_gate`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `grading_standard_profiles_product_event_gate`;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_sources_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_sources`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading source review transition requires the latest matching digest event')
	WHERE NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
	   OR NOT EXISTS (
		SELECT 1
		FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='source'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=coalesce(CAST(NEW.`exam_year` AS text),'undated') || ':' || CAST(NEW.`observed_at` AS text)
		  AND event.`content_digest`=NEW.`content_digest`
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
		  AND event.`rowid`=(
			SELECT latest.`rowid`
			FROM `grading_standard_review_events` latest
			WHERE latest.`entity_type`='source'
			  AND latest.`entity_key`=NEW.`id`
			  AND latest.`entity_version`=coalesce(CAST(NEW.`exam_year` AS text),'undated') || ':' || CAST(NEW.`observed_at` AS text)
			  AND latest.`content_digest`=NEW.`content_digest`
			  AND latest.`decision` IN ('approved','rejected','returned_to_review')
			ORDER BY latest.`created_at` DESC,latest.`rowid` DESC
			LIMIT 1
		  )
	   );
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profile_sources_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_profile_sources`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading profile-source review transition requires the latest matching digest event')
	WHERE NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
	   OR NOT EXISTS (
		SELECT 1
		FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile_source'
		  AND event.`entity_key`=NEW.`profile_id` || '|' || NEW.`source_id` || '|' || NEW.`evidence_role`
		  AND event.`entity_version`='locator-v1'
		  AND event.`content_digest`=NEW.`content_digest`
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
		  AND event.`rowid`=(
			SELECT latest.`rowid`
			FROM `grading_standard_review_events` latest
			WHERE latest.`entity_type`='profile_source'
			  AND latest.`entity_key`=NEW.`profile_id` || '|' || NEW.`source_id` || '|' || NEW.`evidence_role`
			  AND latest.`entity_version`='locator-v1'
			  AND latest.`content_digest`=NEW.`content_digest`
			  AND latest.`decision` IN ('approved','rejected','returned_to_review')
			ORDER BY latest.`created_at` DESC,latest.`rowid` DESC
			LIMIT 1
		  )
	   );
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profiles_review_event_gate`
BEFORE UPDATE OF `review_status` ON `grading_standard_profiles`
WHEN NEW.`review_status`<>OLD.`review_status`
BEGIN
	SELECT RAISE(ABORT,'grading profile review transition requires the latest matching digest event')
	WHERE NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
	   OR NOT EXISTS (
		SELECT 1
		FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=NEW.`profile_version`
		  AND event.`content_digest`=NEW.`content_digest`
		  AND (
			(NEW.`review_status`='approved' AND event.`decision`='approved')
			OR (NEW.`review_status`='rejected' AND event.`decision`='rejected')
			OR (NEW.`review_status`='pending_review' AND event.`decision`='returned_to_review')
		  )
		  AND event.`rowid`=(
			SELECT latest.`rowid`
			FROM `grading_standard_review_events` latest
			WHERE latest.`entity_type`='profile'
			  AND latest.`entity_key`=NEW.`id`
			  AND latest.`entity_version`=NEW.`profile_version`
			  AND latest.`content_digest`=NEW.`content_digest`
			  AND latest.`decision` IN ('approved','rejected','returned_to_review')
			ORDER BY latest.`created_at` DESC,latest.`rowid` DESC
			LIMIT 1
		  )
	   );
END;
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profiles_product_event_gate`
BEFORE UPDATE OF `product_eligible` ON `grading_standard_profiles`
WHEN NEW.`product_eligible`<>OLD.`product_eligible`
BEGIN
	SELECT RAISE(ABORT,'grading product eligibility requires the latest matching digest event')
	WHERE NEW.`content_digest`='0000000000000000000000000000000000000000000000000000000000000000'
	   OR NOT EXISTS (
		SELECT 1
		FROM `grading_standard_review_events` event
		WHERE event.`entity_type`='profile'
		  AND event.`entity_key`=NEW.`id`
		  AND event.`entity_version`=NEW.`profile_version`
		  AND event.`content_digest`=NEW.`content_digest`
		  AND (
			(NEW.`product_eligible`=1 AND event.`decision`='product_eligible')
			OR (NEW.`product_eligible`=0 AND event.`decision`='product_disabled')
		  )
		  AND event.`rowid`=(
			SELECT latest.`rowid`
			FROM `grading_standard_review_events` latest
			WHERE latest.`entity_type`='profile'
			  AND latest.`entity_key`=NEW.`id`
			  AND latest.`entity_version`=NEW.`profile_version`
			  AND latest.`content_digest`=NEW.`content_digest`
			  AND latest.`decision` IN ('product_eligible','product_disabled')
			ORDER BY latest.`created_at` DESC,latest.`rowid` DESC
			LIMIT 1
		  )
	   );
END;
