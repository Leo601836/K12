CREATE TABLE `exam_acquisition_records` (
	`id` text PRIMARY KEY NOT NULL,
	`manifest_name` text NOT NULL,
	`source_record_hash` text NOT NULL,
	`source_document_id` text,
	`program_id` text,
	`partition_id` text NOT NULL,
	`institution_id` text,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL,
	`stage` text NOT NULL,
	`artifact_type` text NOT NULL,
	`title` text NOT NULL,
	`publisher` text NOT NULL,
	`source_url` text NOT NULL,
	`download_url` text,
	`published_at` text,
	`retrieved_at` integer,
	`access_status` text NOT NULL,
	`rights_status` text NOT NULL,
	`provenance_level` text NOT NULL,
	`collection_status` text NOT NULL,
	`missing_reason` text,
	`notes` text,
	`paper_family` text,
	`cross_check_json` text DEFAULT '[]' NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`source_document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`program_id`) REFERENCES `exam_programs`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`institution_id`) REFERENCES `exam_institutions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_acquisition_records_manifest_id_uq` ON `exam_acquisition_records` (`manifest_name`,`id`);--> statement-breakpoint
CREATE INDEX `exam_acquisition_records_status_idx` ON `exam_acquisition_records` (`collection_status`,`exam_year`,`artifact_type`);--> statement-breakpoint
CREATE INDEX `exam_acquisition_records_partition_idx` ON `exam_acquisition_records` (`partition_id`,`exam_year`,`subject`);--> statement-breakpoint
CREATE INDEX `exam_acquisition_records_program_idx` ON `exam_acquisition_records` (`program_id`,`exam_year`,`collection_status`);