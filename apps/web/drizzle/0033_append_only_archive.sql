CREATE TABLE `exam_ingestion_job_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`job_name` text NOT NULL,
	`trigger_type` text DEFAULT 'manual' NOT NULL,
	`window_year_from` integer NOT NULL,
	`window_year_to` integer NOT NULL,
	`manifest_digest` text NOT NULL,
	`source_record_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`summary_json` text DEFAULT '{}' NOT NULL,
	`error_json` text,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `exam_ingestion_job_runs_status_idx` ON `exam_ingestion_job_runs` (`status`,`started_at`);
--> statement-breakpoint
CREATE INDEX `exam_ingestion_job_runs_digest_idx` ON `exam_ingestion_job_runs` (`manifest_digest`,`started_at`);
--> statement-breakpoint
CREATE TABLE `exam_acquisition_record_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`record_id` text NOT NULL,
	`ingestion_run_id` text NOT NULL,
	`manifest_name` text NOT NULL,
	`source_record_hash` text NOT NULL,
	`collection_status` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`observed_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`record_id`) REFERENCES `exam_acquisition_records`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`ingestion_run_id`) REFERENCES `exam_ingestion_job_runs`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_acquisition_record_versions_hash_uq` ON `exam_acquisition_record_versions` (`record_id`,`source_record_hash`);
--> statement-breakpoint
CREATE INDEX `exam_acquisition_record_versions_run_idx` ON `exam_acquisition_record_versions` (`ingestion_run_id`,`record_id`);
--> statement-breakpoint
CREATE INDEX `exam_acquisition_record_versions_status_idx` ON `exam_acquisition_record_versions` (`collection_status`,`observed_at`);
--> statement-breakpoint
UPDATE `exam_acquisition_runs`
SET `year_from`=2012,
    `year_to`=2026,
    `updated_at`=unixepoch()
WHERE `track` IN ('gaokao','qiangji','competition');
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2012) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2016
),
`types`(`t`) AS (
  VALUES('paper'),('reference_answer'),('scoring_reference'),('local_scoring_rules'),('marking_process')
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-gaokao-'||`p`.`region_code`||'-'||`y`||'-'||`t`,
       'acq-gaokao-'||`p`.`region_code`,'program-gaokao',`p`.`id`,`y`,NULL,'all','main',`t`,'expected','official_source_required',
       '省级高考资料统一扩展到2012—2026；只追加历史槽位，不删除后续取得的旧记录或实体。'
FROM `exam_data_partitions` `p` CROSS JOIN `years` CROSS JOIN `types`
WHERE `p`.`scope_type`='province';
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2012) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026
),
`types`(`t`) AS (
  VALUES('brochure'),('exam_subjects'),('exam_arrangement'),('score_formula'),('province_admission_standard'),('paper'),('answer'),('scoring_standard')
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-qiangji-'||`i`.`id`||'-'||`y`||'-'||`t`,
       'acq-qiangji-CN','program-qiangji','partition-national',`y`,`i`.`id`,'all','university_assessment',`t`,'not_applicable',
       CASE WHEN `y`<2020 THEN 'program_not_established_before_2020' ELSE 'institution_not_in_pilot_cohort' END,
       CASE WHEN `y`<2020
         THEN '强基计划始于2020年；2012—2019仅为统一十五年时间轴上的制度前不适用槽位，不得改称强基资料。'
         ELSE '该校尚未加入强基计划；保留不适用槽位，不把未参加误报为资料缺失。'
       END
FROM `exam_program_institutions` `pi`
INNER JOIN `exam_institutions` `i` ON `i`.`id`=`pi`.`institution_id`
CROSS JOIN `years`
CROSS JOIN `types`
WHERE `pi`.`program_id`='program-qiangji'
  AND `y`<`pi`.`year_from`;
--> statement-breakpoint
INSERT OR IGNORE INTO `exam_ingestion_job_runs`
(`id`,`job_name`,`trigger_type`,`window_year_from`,`window_year_to`,`manifest_digest`,`source_record_count`,`status`,`summary_json`,`started_at`,`completed_at`)
VALUES (
  'foundation-baseline-0033','foundation-baseline','migration',2012,2026,'pre-0033-existing-state',
  (SELECT count(*) FROM `exam_acquisition_records`),'completed','{"migration":"0033_append_only_archive"}',unixepoch(),unixepoch()
);
--> statement-breakpoint
INSERT OR IGNORE INTO `exam_acquisition_record_versions`
(`id`,`record_id`,`ingestion_run_id`,`manifest_name`,`source_record_hash`,`collection_status`,`snapshot_json`,`observed_at`)
SELECT 'acq-version-baseline-'||`r`.`id`,
       `r`.`id`,
       'foundation-baseline-0033',
       `r`.`manifest_name`,
       `r`.`source_record_hash`,
       `r`.`collection_status`,
       json_object(
         'id',`r`.`id`,
         'manifest_name',`r`.`manifest_name`,
         'source_record_hash',`r`.`source_record_hash`,
         'program_id',`r`.`program_id`,
         'partition_id',`r`.`partition_id`,
         'institution_id',`r`.`institution_id`,
         'exam_year',`r`.`exam_year`,
         'subject',`r`.`subject`,
         'stage',`r`.`stage`,
         'artifact_type',`r`.`artifact_type`,
         'title',`r`.`title`,
         'publisher',`r`.`publisher`,
         'source_url',`r`.`source_url`,
         'download_url',`r`.`download_url`,
         'published_at',`r`.`published_at`,
         'retrieved_at',`r`.`retrieved_at`,
         'access_status',`r`.`access_status`,
         'rights_status',`r`.`rights_status`,
         'provenance_level',`r`.`provenance_level`,
         'collection_status',`r`.`collection_status`,
         'missing_reason',`r`.`missing_reason`,
         'notes',`r`.`notes`,
         'paper_family',`r`.`paper_family`,
         'cross_check_json',`r`.`cross_check_json`,
         'metadata_json',`r`.`metadata_json`
       ),
       COALESCE(`r`.`retrieved_at`,`r`.`updated_at`,`r`.`created_at`,unixepoch())
FROM `exam_acquisition_records` `r`;
--> statement-breakpoint
CREATE TRIGGER `exam_acquisition_record_versions_no_update`
BEFORE UPDATE ON `exam_acquisition_record_versions`
BEGIN
  SELECT RAISE(ABORT,'exam_acquisition_record_versions is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `exam_acquisition_record_versions_no_delete`
BEFORE DELETE ON `exam_acquisition_record_versions`
BEGIN
  SELECT RAISE(ABORT,'exam_acquisition_record_versions is append-only');
END;
