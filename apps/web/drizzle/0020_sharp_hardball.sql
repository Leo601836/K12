CREATE TABLE `exam_institution_province_standards` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`standard_type` text NOT NULL,
	`subject_group` text DEFAULT 'all' NOT NULL,
	`value_json` text NOT NULL,
	`source_document_id` text,
	`review_status` text DEFAULT 'discovered' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`institution_id`) REFERENCES `exam_institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_institution_province_standard_uq` ON `exam_institution_province_standards` (`institution_id`,`partition_id`,`exam_year`,`standard_type`,`subject_group`);--> statement-breakpoint
CREATE INDEX `exam_institution_province_standard_region_idx` ON `exam_institution_province_standards` (`partition_id`,`exam_year`,`standard_type`);--> statement-breakpoint
ALTER TABLE `exam_expected_artifacts` ADD `institution_id` text REFERENCES exam_institutions(id);
