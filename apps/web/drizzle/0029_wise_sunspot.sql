CREATE TABLE `exam_document_cycles` (
	`document_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`applicability` text DEFAULT 'applies' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`document_id`, `cycle_id`),
	FOREIGN KEY (`document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `exam_cycles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_document_cycles_cycle_idx` ON `exam_document_cycles` (`cycle_id`,`applicability`);