CREATE TABLE `exam_paper_assignments` (
	`family_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL,
	`source_document_id` text,
	`verification_status` text DEFAULT 'discovered' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`family_id`, `partition_id`, `exam_year`, `subject`),
	FOREIGN KEY (`family_id`) REFERENCES `exam_paper_families`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `exam_paper_assignments_region_year_idx` ON `exam_paper_assignments` (`partition_id`,`exam_year`,`subject`);--> statement-breakpoint
CREATE TABLE `exam_paper_families` (
	`id` text PRIMARY KEY NOT NULL,
	`official_name` text NOT NULL,
	`curriculum_version` text NOT NULL,
	`valid_from` integer NOT NULL,
	`valid_to` integer,
	`authority_id` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`authority_id`) REFERENCES `exam_authorities`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_paper_families_name_period_uq` ON `exam_paper_families` (`official_name`,`valid_from`);--> statement-breakpoint
ALTER TABLE `exam_source_documents` ADD `confidentiality_status` text DEFAULT 'public' NOT NULL;
--> statement-breakpoint
INSERT INTO `exam_source_documents`
(`id`,`cycle_id`,`partition_id`,`authority_id`,`document_type`,`title`,`source_url`,`canonical_url`,`published_at`,`provenance_level`,`rights_status`,`confidentiality_status`,`review_status`,`availability_status`,`notes`) VALUES
('source-gaokao-outline-2018',NULL,'partition-national','authority-neea','syllabus','2018年普通高等学校招生全国统一考试大纲','https://gaokao.neea.edu.cn/xhtml1/report/1712/8562-1.htm','https://gaokao.neea.edu.cn/xhtml1/report/1712/8562-1.htm','2017-12-15','official_primary','link_only','public','verified','public','独立年度考试大纲。'),
('source-gaokao-outline-2019',NULL,'partition-national','authority-neea','syllabus','2019年普通高等学校招生全国统一考试大纲','https://www.neea.edu.cn/html1/report/19012/153-1.htm','https://www.neea.edu.cn/html1/report/19012/153-1.htm','2019-01-31','official_primary','link_only','public','verified','public','最后一个独立年度考试大纲。'),
('source-gaokao-syllabus-cancelled-2020',NULL,'partition-national','authority-moe','policy','教育部答复：2020年起取消高考考试大纲和考试说明','https://www.moe.gov.cn/jyb_xxgk/xxgk_jyta/jyta_zgs/202209/t20220923_664071.html','https://www.moe.gov.cn/jyb_xxgk/xxgk_jyta/jyta_zgs/202209/t20220923_664071.html','2022-09-23','official_primary','link_only','public','verified','public','2020—2026不得虚构年度考试大纲。'),
('source-gaokao-evaluation-system-2020',NULL,'partition-national','authority-moe','exam_framework','中国高考评价体系发布','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/202001/t20200107_414611.html','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/202001/t20200107_414611.html','2020-01-07','official_primary','link_only','public','verified','public','高考评价框架，不等同年度考纲。'),
('source-gaokao-portal',NULL,'partition-national','authority-neea','source_registry','教育部教育考试院普通高考门户','https://www.neea.edu.cn/html1/folder/1509/4950-1.htm','https://www.neea.edu.cn/html1/folder/1509/4950-1.htm',NULL,'official_primary','link_only','public','verified','public','全国高考资料根节点。'),
('source-gaokao-paper-system-2023',NULL,'partition-national','authority-moe','policy','2023年高考试卷体系与省份对应关系','https://dxs.moe.gov.cn/zx/a/jj/230608/1843040.shtml','https://dxs.moe.gov.cn/zx/a/jj/230608/1843040.shtml','2023-06-08','official_primary','link_only','public','verified','public','仅作为2023年度快照，不外推其他年份。'),
('source-cmo-scope',NULL,'partition-national','authority-cms','syllabus','全国高中数学联赛范围、题型与分值结构','https://www.cms.org.cn/Home/comp/comp_details/id/79.html','https://www.cms.org.cn/Home/comp/comp_details/id/79.html',NULL,'official_primary','link_only','public','verified','public','通用范围，不是逐年大纲。'),
('source-cpho-content-guide',NULL,'partition-national','authority-cpho','syllabus','全国中学生物理竞赛内容提要（2015年修订）','https://cpho.pku.edu.cn/info/1033/1042.htm','https://cpho.pku.edu.cn/info/1033/1042.htm','2015-01-01','official_primary','link_only','public','verified','public','当前官网仍列为命题依据。'),
('source-cpho-paper-index',NULL,'partition-national','authority-cpho','source_registry','全国中学生物理竞赛试题和解答目录','https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm','https://cpho.pku.edu.cn/ckzl/qgjssthjd.htm',NULL,'official_primary','link_only','public','verified','public','当前官方目录最新仅到2021年第38届；2022—2026标缺失而非伪造。'),
('source-ccho-2022-r1-paper',NULL,'partition-national','authority-ccs','paper','第36届中国化学奥林匹克初赛第一场试题','https://www.chemsoc.org.cn/notice/a4867.html','https://www.chemsoc.org.cn/notice/a4867.html','2022-09-01','official_primary','link_only','public','verified','public','版权归中国化学会，不对外镜像。'),
('source-ccho-2022-r1-answer',NULL,'partition-national','authority-ccs','answer','第36届中国化学奥林匹克初赛第一场参考答案','https://www.chemsoc.org.cn/notice/a4883.html','https://www.chemsoc.org.cn/notice/a4883.html','2022-09-01','official_primary','link_only','public','verified','public','参考答案，不等于逐题评分细则。'),
('source-ccho-2022-r2-paper',NULL,'partition-national','authority-ccs','paper','第36届中国化学奥林匹克初赛第二场试题','https://www.chemsoc.org.cn/notice/a4905.html','https://www.chemsoc.org.cn/notice/a4905.html','2022-09-01','official_primary','link_only','public','verified','public','版权归中国化学会，不对外镜像。'),
('source-ccho-2022-r2-answer',NULL,'partition-national','authority-ccs','answer','第36届中国化学奥林匹克初赛第二场参考答案','https://www.chemsoc.org.cn/notice/a4918.html','https://www.chemsoc.org.cn/notice/a4918.html','2022-09-01','official_primary','link_only','public','verified','public','参考答案，不等于逐题评分细则。'),
('source-ccho-2023-paper',NULL,'partition-national','authority-ccs','paper','第37届中国化学奥林匹克初赛试题','https://www.chemsoc.org.cn/notice/a5452.html','https://www.chemsoc.org.cn/notice/a5452.html','2023-09-01','official_primary','link_only','public','verified','public','版权归中国化学会，不对外镜像。'),
('source-ccho-2023-answer',NULL,'partition-national','authority-ccs','answer','第37届中国化学奥林匹克初赛参考答案','https://www.chemsoc.org.cn/notice/a5459.html','https://www.chemsoc.org.cn/notice/a5459.html','2023-09-01','official_primary','link_only','public','verified','public','参考答案，不等于逐题评分细则。'),
('source-ccho-2024-paper',NULL,'partition-national','authority-ccs','paper','第38届中国化学奥林匹克初赛试题','https://www.chemsoc.org.cn/notice/a6093.html','https://www.chemsoc.org.cn/notice/a6093.html','2024-09-01','official_primary','link_only','public','verified','public','版权归中国化学会，不对外镜像。'),
('source-ccho-2024-answer',NULL,'partition-national','authority-ccs','answer','第38届中国化学奥林匹克初赛参考答案','https://www.chemsoc.org.cn/notice/a6107.html','https://www.chemsoc.org.cn/notice/a6107.html','2024-09-01','official_primary','link_only','public','verified','public','参考答案，不等于逐题评分细则。'),
('source-ccho-2025-paper',NULL,'partition-national','authority-ccs','paper','第39届中国化学奥林匹克初赛试题','https://www.chemsoc.org.cn/notice/a6890.html','https://www.chemsoc.org.cn/notice/a6890.html','2025-09-01','official_primary','link_only','public','verified','public','版权归中国化学会，不对外镜像。'),
('source-ccho-2025-answer',NULL,'partition-national','authority-ccs','answer','第39届中国化学奥林匹克初赛参考答案','https://www.chemsoc.org.cn/notice/a6899.html','https://www.chemsoc.org.cn/notice/a6899.html','2025-09-01','official_primary','link_only','public','verified','public','参考答案，不等于逐题评分细则。'),
('source-cbo-syllabus',NULL,'partition-national','authority-cbo','syllabus','全国中学生生物学竞赛考试大纲','https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html','https://www.czs.org.cn/swjs/gkjssxz/art/2025/art_5e199d4cf0f743c49f9834faea59ac2b.html','2025-01-01','official_primary','link_only','public','verified','public','官方现行大纲。'),
('source-cbo-rules-current',NULL,'partition-national','authority-cbo','rules','全国中学生生物学竞赛现行章程','https://www.czs.org.cn/swjs/gkjssxz/art/2026/art_79b86eb0485247b88bca203984378cd2.html','https://www.czs.org.cn/swjs/gkjssxz/art/2026/art_79b86eb0485247b88bca203984378cd2.html','2026-01-01','official_primary','link_only','public','verified','public','章程明确全国竞赛及集训队试卷不公开。'),
('source-noi-syllabus-2025',NULL,'partition-national','authority-noi','syllabus','NOI大纲（2025修订版）','https://www.noi.cn/xw/2025-04-18/841584.shtml','https://www.noi.cn/xw/2025-04-18/841584.shtml','2025-04-18','official_primary','link_only','public','verified','public','信息学竞赛现行大纲。'),
('source-noi-2024-paper-data',NULL,'partition-national','authority-noi','paper','NOI2024题目及测试数据','https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml','https://www.noi.cn/zxzy/lnzl/jszl/2024-08-21/829056.shtml','2024-08-21','official_primary','cc_by_nc','public','verified','public','题面、测试数据及标准输出共同构成可执行评分依据。'),
('source-noi-2025-paper-data',NULL,'partition-national','authority-noi','paper','NOI2025题目及测试数据','https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml','https://www.noi.cn/zxzy/lnzl/jszl/2025-07-17/846541.shtml','2025-07-17','official_primary','cc_by_nc','public','verified','public','题面、测试数据及标准输出共同构成可执行评分依据。'),
('source-noi-2026-winter-paper-data',NULL,'partition-national','authority-noi','paper','NOI冬令营2026题目及测试数据','https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml','https://www.noi.cn/zxzy/lnzl/jszl/2026-02-12/861342.shtml','2026-02-12','official_primary','cc_by_nc','public','verified','public','2026已公开部分活动，不代表NOI2026主赛已发布。');
--> statement-breakpoint
INSERT INTO `exam_paper_families` (`id`,`official_name`,`curriculum_version`,`valid_from`,`valid_to`,`authority_id`,`status`) VALUES
('family-national-i','全国I卷','legacy',2017,2020,'authority-neea','historical'),
('family-national-ii','全国II卷','legacy',2017,2020,'authority-neea','historical'),
('family-national-iii','全国III卷','legacy',2017,2020,'authority-neea','historical'),
('family-new-gaokao-i','新高考I卷','new_curriculum',2020,2022,'authority-neea','historical'),
('family-new-gaokao-ii','新高考II卷','new_curriculum',2020,2022,'authority-neea','historical'),
('family-national-a','全国甲卷','mixed',2021,2024,'authority-neea','historical'),
('family-national-b','全国乙卷','mixed',2021,2023,'authority-neea','historical'),
('family-new-curriculum-i','新课标I卷','new_curriculum',2023,NULL,'authority-neea','active'),
('family-new-curriculum-ii','新课标II卷','new_curriculum',2023,NULL,'authority-neea','active'),
('family-beijing-independent','北京自主命题卷','new_curriculum',2017,NULL,'authority-beijing','active'),
('family-tianjin-independent','天津自主命题卷','new_curriculum',2017,NULL,'authority-tianjin','active'),
('family-shanghai-independent','上海自主命题卷','new_curriculum',2017,NULL,'authority-shanghai','active');
--> statement-breakpoint
INSERT INTO `exam_paper_assignments` (`family_id`,`partition_id`,`exam_year`,`subject`,`source_document_id`,`verification_status`)
SELECT 'family-national-a',`id`,2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot' FROM `exam_data_partitions` WHERE `region_code` IN ('CN-53','CN-51','CN-45','CN-52','CN-54');
--> statement-breakpoint
INSERT INTO `exam_paper_assignments` (`family_id`,`partition_id`,`exam_year`,`subject`,`source_document_id`,`verification_status`)
SELECT 'family-national-b',`id`,2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot' FROM `exam_data_partitions` WHERE `region_code` IN ('CN-14','CN-34','CN-22','CN-23','CN-15','CN-61','CN-62','CN-63','CN-64','CN-65','CN-36','CN-41');
--> statement-breakpoint
INSERT INTO `exam_paper_assignments` (`family_id`,`partition_id`,`exam_year`,`subject`,`source_document_id`,`verification_status`)
SELECT 'family-new-curriculum-i',`id`,2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot' FROM `exam_data_partitions` WHERE `region_code` IN ('CN-37','CN-44','CN-43','CN-42','CN-13','CN-32','CN-35','CN-33');
--> statement-breakpoint
INSERT INTO `exam_paper_assignments` (`family_id`,`partition_id`,`exam_year`,`subject`,`source_document_id`,`verification_status`)
SELECT 'family-new-curriculum-ii',`id`,2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot' FROM `exam_data_partitions` WHERE `region_code` IN ('CN-21','CN-50','CN-46');
--> statement-breakpoint
INSERT INTO `exam_paper_assignments` (`family_id`,`partition_id`,`exam_year`,`subject`,`source_document_id`,`verification_status`) VALUES
('family-beijing-independent','partition-beijing',2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot'),
('family-tianjin-independent','partition-tianjin',2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot'),
('family-shanghai-independent','partition-shanghai',2023,'chinese_math_foreign_language','source-gaokao-paper-system-2023','verified_official_snapshot');
