DROP INDEX `paper_assets_hash_idx`;--> statement-breakpoint
ALTER TABLE `paper_assets` ADD `session_id` text REFERENCES app_sessions(id) ON DELETE cascade;--> statement-breakpoint
UPDATE `paper_assets`
SET `session_id` = (
	SELECT `paper_cases`.`session_id`
	FROM `paper_cases`
	WHERE `paper_cases`.`id` = `paper_assets`.`paper_id`
);--> statement-breakpoint
CREATE INDEX `paper_assets_session_idx` ON `paper_assets` (`session_id`);--> statement-breakpoint
CREATE TRIGGER `paper_assets_session_insert_required`
BEFORE INSERT ON `paper_assets`
WHEN NEW.`session_id` IS NULL
BEGIN
	SELECT RAISE(ABORT, 'paper_assets.session_id is required');
END;--> statement-breakpoint
CREATE TRIGGER `paper_assets_session_update_required`
BEFORE UPDATE OF `session_id` ON `paper_assets`
WHEN NEW.`session_id` IS NULL
BEGIN
	SELECT RAISE(ABORT, 'paper_assets.session_id is required');
END;
