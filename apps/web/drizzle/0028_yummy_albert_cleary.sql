PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_exam_institution_province_standards` (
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
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_exam_institution_province_standards`("id", "institution_id", "partition_id", "exam_year", "standard_type", "subject_group", "value_json", "source_document_id", "review_status", "created_at", "updated_at") SELECT "id", "institution_id", "partition_id", "exam_year", "standard_type", "subject_group", "value_json", "source_document_id", "review_status", "created_at", "updated_at" FROM `exam_institution_province_standards`;--> statement-breakpoint
DROP TABLE `exam_institution_province_standards`;--> statement-breakpoint
ALTER TABLE `__new_exam_institution_province_standards` RENAME TO `exam_institution_province_standards`;--> statement-breakpoint
PRAGMA defer_foreign_keys=OFF;--> statement-breakpoint
CREATE UNIQUE INDEX `exam_institution_province_standard_uq` ON `exam_institution_province_standards` (`institution_id`,`partition_id`,`exam_year`,`standard_type`,`subject_group`);--> statement-breakpoint
CREATE INDEX `exam_institution_province_standard_region_idx` ON `exam_institution_province_standards` (`partition_id`,`exam_year`,`standard_type`);--> statement-breakpoint
CREATE TABLE `__new_exam_paper_assignments` (
	`family_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL,
	`source_document_id` text,
	`verification_status` text DEFAULT 'discovered' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`family_id`, `partition_id`, `exam_year`, `subject`),
	FOREIGN KEY (`family_id`) REFERENCES `exam_paper_families`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_exam_paper_assignments`("family_id", "partition_id", "exam_year", "subject", "source_document_id", "verification_status", "created_at", "updated_at") SELECT "family_id", "partition_id", "exam_year", "subject", "source_document_id", "verification_status", "created_at", "updated_at" FROM `exam_paper_assignments`;--> statement-breakpoint
DROP TABLE `exam_paper_assignments`;--> statement-breakpoint
ALTER TABLE `__new_exam_paper_assignments` RENAME TO `exam_paper_assignments`;--> statement-breakpoint
CREATE INDEX `exam_paper_assignments_region_year_idx` ON `exam_paper_assignments` (`partition_id`,`exam_year`,`subject`);
