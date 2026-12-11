CREATE TABLE `exam_expected_artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`acquisition_run_id` text NOT NULL,
	`program_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL,
	`stage` text DEFAULT 'main' NOT NULL,
	`artifact_type` text NOT NULL,
	`collection_status` text DEFAULT 'expected' NOT NULL,
	`document_id` text,
	`reason_code` text,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`acquisition_run_id`) REFERENCES `exam_acquisition_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `exam_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_expected_artifacts_identity_uq` ON `exam_expected_artifacts` (`program_id`,`partition_id`,`exam_year`,`subject`,`stage`,`artifact_type`);--> statement-breakpoint
CREATE INDEX `exam_expected_artifacts_coverage_idx` ON `exam_expected_artifacts` (`partition_id`,`exam_year`,`collection_status`);--> statement-breakpoint
CREATE INDEX `exam_expected_artifacts_run_idx` ON `exam_expected_artifacts` (`acquisition_run_id`,`collection_status`);--> statement-breakpoint
CREATE TABLE `exam_institutions` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_code` text NOT NULL,
	`name` text NOT NULL,
	`official_domain` text NOT NULL,
	`home_partition_id` text NOT NULL,
	`strong_plan_status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`home_partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_institutions_code_uq` ON `exam_institutions` (`institution_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `exam_institutions_domain_name_uq` ON `exam_institutions` (`official_domain`,`name`);--> statement-breakpoint
CREATE INDEX `exam_institutions_partition_idx` ON `exam_institutions` (`home_partition_id`,`strong_plan_status`);--> statement-breakpoint
CREATE TABLE `exam_program_institutions` (
	`program_id` text NOT NULL,
	`institution_id` text NOT NULL,
	`year_from` integer NOT NULL,
	`year_to` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`program_id`, `institution_id`, `year_from`),
	FOREIGN KEY (`program_id`) REFERENCES `exam_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`institution_id`) REFERENCES `exam_institutions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_program_institutions_institution_idx` ON `exam_program_institutions` (`institution_id`,`year_from`);