ALTER TABLE `exam_source_assets` ADD `extraction_status` text DEFAULT 'not_attempted' NOT NULL;--> statement-breakpoint
ALTER TABLE `exam_source_assets` ADD `extracted_text_key` text;--> statement-breakpoint
ALTER TABLE `exam_source_assets` ADD `extracted_text_sha256` text;--> statement-breakpoint
ALTER TABLE `exam_source_assets` ADD `extracted_text_chars` integer;--> statement-breakpoint
ALTER TABLE `exam_source_assets` ADD `page_count` integer;--> statement-breakpoint
ALTER TABLE `exam_source_assets` ADD `archive_entry_count` integer;