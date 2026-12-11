CREATE TABLE `platform_service_attempt_links` (
	`attempt_id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`order_id` text NOT NULL,
	`cycle_no` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `platform_service_orders`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `platform_service_attempt_links_order_cycle_idx` ON `platform_service_attempt_links` (`order_id`,`cycle_no`,`created_at`);--> statement-breakpoint
CREATE INDEX `platform_service_attempt_links_session_idx` ON `platform_service_attempt_links` (`session_id`,`created_at`);