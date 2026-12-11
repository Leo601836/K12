DROP INDEX `exam_expected_artifacts_identity_uq`;--> statement-breakpoint
CREATE UNIQUE INDEX `exam_expected_artifacts_identity_uq` ON `exam_expected_artifacts` (`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`);
--> statement-breakpoint
INSERT INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`document_id`,`reason_code`,`notes`) VALUES
('expected-gaokao-syllabus-2017','acq-gaokao-CN','program-gaokao','partition-national',2017,NULL,'all','normative','annual_syllabus','verified','source-gaokao-outline-2017-page',NULL,'2017独立年度考纲。'),
('expected-gaokao-syllabus-2018','acq-gaokao-CN','program-gaokao','partition-national',2018,NULL,'all','normative','annual_syllabus','verified','source-gaokao-outline-2018',NULL,'2018独立年度考纲。'),
('expected-gaokao-syllabus-2019','acq-gaokao-CN','program-gaokao','partition-national',2019,NULL,'all','normative','annual_syllabus','verified','source-gaokao-outline-2019',NULL,'2019独立年度考纲。');
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (VALUES(2020) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026)
INSERT INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`document_id`,`reason_code`,`notes`)
SELECT 'expected-gaokao-syllabus-'||`y`,'acq-gaokao-CN','program-gaokao','partition-national',`y`,NULL,'all','normative','annual_syllabus','not_applicable','source-gaokao-syllabus-cancelled-2020','annual_syllabus_cancelled','教育部明确自2020年起取消高考考试大纲和考试说明；关联课程标准与评价体系。' FROM `years`;
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (VALUES(2017) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026),
`types`(`t`) AS (VALUES('paper'),('reference_answer'),('scoring_reference'),('local_scoring_rules'))
INSERT INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-gaokao-'||`p`.`region_code`||'-'||`y`||'-'||`t`,'acq-gaokao-'||`p`.`region_code`,'program-gaokao',`p`.`id`,`y`,NULL,'all','main',`t`,'expected',NULL,
CASE WHEN `t`='local_scoring_rules' THEN 'verify_confidentiality_before_collection' ELSE 'official_source_required' END
FROM `exam_data_partitions` `p` CROSS JOIN `years` CROSS JOIN `types`;
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (VALUES(2022) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026),
`types`(`t`) AS (VALUES('brochure'),('exam_subjects'),('exam_arrangement'),('score_formula'),('paper'),('answer'),('scoring_standard'))
INSERT INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-qiangji-'||`i`.`id`||'-'||`y`||'-'||`t`,'acq-qiangji-CN','program-qiangji','partition-national',`y`,`i`.`id`,'all','university_assessment',`t`,'expected',
CASE WHEN `t` IN ('paper','answer','scoring_standard') THEN 'not_found_on_official_site_initial_review' ELSE 'official_directory_registered' END,
'强基按高校×年份采集；分省计划、入围线和录取标准进入省级子表，不复制为省级校测。'
FROM `exam_institutions` `i` CROSS JOIN `years` CROSS JOIN `types` WHERE `i`.`strong_plan_status`='active';
--> statement-breakpoint
WITH RECURSIVE `years`(`y`) AS (VALUES(2022) UNION ALL SELECT `y`+1 FROM `years` WHERE `y`<2026),
`types`(`t`) AS (VALUES('rules'),('syllabus'),('paper'),('answer'),('scoring_standard'))
INSERT INTO `exam_expected_artifacts`
(`id`,`acquisition_run_id`,`program_id`,`partition_id`,`exam_year`,`institution_id`,`subject`,`stage`,`artifact_type`,`collection_status`,`reason_code`,`notes`)
SELECT 'expected-'||`p`.`id`||'-'||`y`||'-'||`t`,'acq-competition-CN',`p`.`id`,'partition-national',`y`,NULL,`p`.`subject`,'national',`t`,'expected','official_source_required','只有主办学会或竞赛委员会资料可进入权威基础层。'
FROM `exam_programs` `p` CROSS JOIN `years` CROSS JOIN `types` WHERE `p`.`track`='competition';
