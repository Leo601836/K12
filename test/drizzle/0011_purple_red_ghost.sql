CREATE TABLE `platform_service_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`order_id` text NOT NULL,
	`outcome_id` text,
	`feedback_type` text NOT NULL,
	`rating` integer,
	`comment` text,
	`status` text DEFAULT 'recorded' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `platform_service_orders`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`outcome_id`) REFERENCES `platform_service_outcomes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `platform_service_feedback_order_idx` ON `platform_service_feedback` (`order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `platform_service_feedback_session_idx` ON `platform_service_feedback` (`session_id`,`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `platform_service_outcomes` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`order_id` text NOT NULL,
	`paper_id` text,
	`analysis_id` text,
	`study_plan_id` text,
	`plan_item_total` integer NOT NULL,
	`plan_item_completed` integer NOT NULL,
	`summary` text NOT NULL,
	`status` text DEFAULT 'pending_acceptance' NOT NULL,
	`synced_at` integer DEFAULT (unixepoch()) NOT NULL,
	`accepted_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `platform_service_orders`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`study_plan_id`) REFERENCES `study_plans`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_service_outcomes_order_uq` ON `platform_service_outcomes` (`order_id`);--> statement-breakpoint
CREATE INDEX `platform_service_outcomes_session_idx` ON `platform_service_outcomes` (`session_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `platform_service_outcomes_plan_idx` ON `platform_service_outcomes` (`study_plan_id`);