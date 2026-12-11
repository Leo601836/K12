ALTER TABLE `platform_service_outcomes` ADD `retest_attempt_id` text REFERENCES attempts(id) ON DELETE SET NULL;
