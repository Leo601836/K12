CREATE TABLE `exam_acquisition_record_assets` (
	`record_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`record_id`, `asset_id`),
	FOREIGN KEY (`record_id`) REFERENCES `exam_acquisition_records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`asset_id`) REFERENCES `exam_source_assets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_acquisition_record_assets_asset_idx` ON `exam_acquisition_record_assets` (`asset_id`);