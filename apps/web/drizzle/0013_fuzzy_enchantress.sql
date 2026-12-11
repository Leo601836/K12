DROP INDEX `platform_service_outcomes_order_uq`;--> statement-breakpoint
ALTER TABLE `platform_service_outcomes` ADD `cycle_no` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `platform_service_outcomes` ADD `policy_version` text DEFAULT 'g3-paper-closed-loop-v1' NOT NULL;--> statement-breakpoint
ALTER TABLE `platform_service_outcomes` ADD `result` text DEFAULT 'met' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `platform_service_outcomes_order_cycle_uq` ON `platform_service_outcomes` (`order_id`,`cycle_no`);--> statement-breakpoint
ALTER TABLE `platform_service_orders` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `platform_service_orders` ADD `current_cycle` integer DEFAULT 1 NOT NULL;
