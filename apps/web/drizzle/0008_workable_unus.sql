ALTER TABLE `paper_cases` ADD `active_run_id` text;--> statement-breakpoint
ALTER TABLE `paper_cases` ADD `lease_started_at` integer;--> statement-breakpoint
CREATE INDEX `paper_cases_active_run_idx` ON `paper_cases` (`active_run_id`);--> statement-breakpoint
CREATE INDEX `paper_cases_status_lease_idx` ON `paper_cases` (`status`,`lease_started_at`);