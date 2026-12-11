ALTER TABLE `profiles` ADD `subject` text DEFAULT 'math' NOT NULL;
--> statement-breakpoint
UPDATE `stage_progress`
SET `path_key` = `path_key` || ':math'
WHERE (`path_key` LIKE '高一:%' OR `path_key` LIKE '高三:%')
  AND `path_key` NOT LIKE '%:math';
--> statement-breakpoint
UPDATE `attempts`
SET `path_key` = `path_key` || ':math'
WHERE (`path_key` LIKE '高一:%' OR `path_key` LIKE '高三:%')
  AND `path_key` NOT LIKE '%:math';
--> statement-breakpoint
UPDATE `task_progress`
SET `task_key` =
  substr(`task_key`, 1, instr(`task_key`, ':') - 1) || ':' ||
  substr(
    `task_key`,
    instr(`task_key`, ':') + 1,
    instr(substr(`task_key`, instr(`task_key`, ':') + 1), ':') - 1
  ) || ':math:' ||
  substr(
    `task_key`,
    instr(`task_key`, ':') +
      instr(substr(`task_key`, instr(`task_key`, ':') + 1), ':') + 1
  )
WHERE (`task_key` LIKE '高一:%' OR `task_key` LIKE '高三:%')
  AND `task_key` NOT LIKE '%:math:%';
