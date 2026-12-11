DROP INDEX IF EXISTS `paper_assets_session_hash_uq`;--> statement-breakpoint
ALTER TABLE `paper_assets` ADD `dedup_key` text;--> statement-breakpoint
UPDATE `paper_assets`
SET `dedup_key` = `session_id` || ':' || `sha256`
WHERE `session_id` IS NOT NULL
	AND `id` = (
		SELECT MIN(`existing`.`id`)
		FROM `paper_assets` AS `existing`
		WHERE `existing`.`session_id` = `paper_assets`.`session_id`
			AND `existing`.`sha256` = `paper_assets`.`sha256`
	);--> statement-breakpoint
CREATE UNIQUE INDEX `paper_assets_dedup_key_uq` ON `paper_assets` (`dedup_key`);--> statement-breakpoint
CREATE INDEX `paper_assets_session_hash_idx` ON `paper_assets` (`session_id`,`sha256`);
