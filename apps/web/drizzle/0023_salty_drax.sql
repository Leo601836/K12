CREATE TABLE `exam_source_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`file_name` text NOT NULL,
	`source_url` text NOT NULL,
	`storage_provider` text DEFAULT 'local_private_archive' NOT NULL,
	`object_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`sha256` text NOT NULL,
	`retrieved_at` integer NOT NULL,
	`validation_status` text DEFAULT 'verified' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_source_assets_document_hash_uq` ON `exam_source_assets` (`document_id`,`sha256`);--> statement-breakpoint
CREATE UNIQUE INDEX `exam_source_assets_object_key_uq` ON `exam_source_assets` (`object_key`);--> statement-breakpoint
CREATE INDEX `exam_source_assets_document_idx` ON `exam_source_assets` (`document_id`,`validation_status`);--> statement-breakpoint
CREATE INDEX `exam_source_assets_hash_idx` ON `exam_source_assets` (`sha256`);