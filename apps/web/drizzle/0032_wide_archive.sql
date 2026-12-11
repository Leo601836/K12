UPDATE `exam_acquisition_runs`
SET `year_from`=CASE WHEN `partition_id`='partition-national' THEN 2012 ELSE 2017 END,
    `year_to`=2026,
    `updated_at`=unixepoch()
WHERE `track` IN ('gaokao','competition');
--> statement-breakpoint
UPDATE `exam_acquisition_runs`
SET `year_from`=2020,
    `year_to`=2026,
    `updated_at`=unixepoch()
WHERE `track`='qiangji';
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2012) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2016
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-gaokao-syllabus-'||`y`,'acq-gaokao-CN','program-gaokao','partition-national',`y`,NULL,'all','normative','annual_syllabus','expected','official_source_required','全国历史考纲窗口扩展至2012—2026；只接受教育部或教育部教育考试院一手来源。'
FROM `years`;
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2012) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2016
),
`types`(`t`) AS (
  VALUES('paper'),('reference_answer'),('scoring_reference'),('local_scoring_rules'),('marking_process')
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-gaokao-CN-'||`y`||'-'||`t`,'acq-gaokao-CN','program-gaokao','partition-national',`y`,NULL,'all','main',`t`,'expected','official_source_required','2012—2016全国高考历史材料槽；保密或未公开材料必须显式记录不可得原因。'
FROM `years` CROSS JOIN `types`;
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2017) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-gaokao-'||`p`.`region_code`||'-'||`y`||'-marking_process',
       'acq-gaokao-'||`p`.`region_code`,'program-gaokao',`p`.`id`,`y`,NULL,'all','main','marking_process','expected','official_source_required','公开评卷流程与内部评分细则分开建模；内部细则不得由非公开版本补齐。'
FROM `exam_data_partitions` `p` CROSS JOIN `years`;
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2020) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026
),
`types`(`t`) AS (
  VALUES('brochure'),('exam_subjects'),('exam_arrangement'),('score_formula'),('province_admission_standard'),('paper'),('answer'),('scoring_standard')
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-qiangji-'||`i`.`id`||'-'||`y`||'-'||`t`,
       'acq-qiangji-CN','program-qiangji','partition-national',`y`,`i`.`id`,'all','university_assessment',`t`,'expected',
       CASE WHEN `t` IN ('paper','answer','scoring_standard') THEN 'not_found_on_official_site_initial_review' ELSE 'official_directory_registered' END,
       '强基计划按高校实际参加年份建立槽位；2020—2021仅覆盖首批36所，2022起覆盖新增3所。'
FROM `exam_program_institutions` `pi`
INNER JOIN `exam_institutions` `i` ON `i`.`id`=`pi`.`institution_id`
CROSS JOIN `years`
CROSS JOIN `types`
WHERE `pi`.`program_id`='program-qiangji'
  AND `pi`.`year_from`<=`y`
  AND (`pi`.`year_to` IS NULL OR `pi`.`year_to`>=`y`);
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (
  VALUES(2012) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2021
),
`types`(`t`) AS (
  VALUES('rules'),('syllabus'),('paper'),('answer'),('scoring_standard')
)
INSERT OR IGNORE INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-'||`p`.`id`||'-'||`y`||'-'||`t`,
       'acq-competition-CN',`p`.`id`,'partition-national',`y`,NULL,`p`.`subject`,'national',`t`,'expected','official_source_required','全国五大学科竞赛历史窗口扩展至2012—2026；缺少官方发布时保留显式缺口。'
FROM `exam_programs` `p` CROSS JOIN `years` CROSS JOIN `types`
WHERE `p`.`track`='competition';
