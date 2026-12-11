DROP INDEX `study_plans_analysis_version_uq`;--> statement-breakpoint
CREATE UNIQUE INDEX `study_plans_analysis_uq` ON `study_plans` (`analysis_id`);