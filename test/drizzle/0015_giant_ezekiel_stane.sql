CREATE TABLE `product_attempt_contexts` (
	`attempt_id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`paper_id` text NOT NULL,
	`analysis_id` text NOT NULL,
	`study_plan_id` text NOT NULL,
	`path_key` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`study_plan_id`) REFERENCES `study_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `product_attempt_contexts_plan_idx` ON `product_attempt_contexts` (`session_id`,`study_plan_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `product_attempt_contexts_paper_idx` ON `product_attempt_contexts` (`session_id`,`paper_id`,`created_at`);