CREATE TABLE `platform_service_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`request_id` text NOT NULL,
	`resource_id` text NOT NULL,
	`service_mode` text DEFAULT 'self_guided' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`started_at` integer DEFAULT (unixepoch()) NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`request_id`) REFERENCES `platform_service_requests`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_service_orders_request_uq` ON `platform_service_orders` (`request_id`);--> statement-breakpoint
CREATE INDEX `platform_service_orders_session_idx` ON `platform_service_orders` (`session_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `platform_service_orders_resource_idx` ON `platform_service_orders` (`resource_id`,`status`);--> statement-breakpoint
CREATE TABLE `platform_service_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`request_type` text NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`region` text NOT NULL,
	`problem_text` text,
	`target_outcome` text NOT NULL,
	`status` text DEFAULT 'matched' NOT NULL,
	`matched_resource_id` text,
	`paper_id` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`matched_resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `platform_service_requests_session_idx` ON `platform_service_requests` (`session_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `platform_service_requests_match_idx` ON `platform_service_requests` (`matched_resource_id`,`status`);