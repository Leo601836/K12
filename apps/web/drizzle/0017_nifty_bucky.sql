CREATE TABLE `exam_acquisition_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`partition_id` text NOT NULL,
	`track` text NOT NULL,
	`year_from` integer NOT NULL,
	`year_to` integer NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`discovered_count` integer DEFAULT 0 NOT NULL,
	`verified_count` integer DEFAULT 0 NOT NULL,
	`missing_json` text DEFAULT '[]' NOT NULL,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `exam_acquisition_runs_partition_track_idx` ON `exam_acquisition_runs` (`partition_id`,`track`,`status`);--> statement-breakpoint
CREATE TABLE `exam_authorities` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`authority_type` text NOT NULL,
	`official_domain` text NOT NULL,
	`region_code` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_authorities_domain_name_uq` ON `exam_authorities` (`official_domain`,`name`);--> statement-breakpoint
CREATE INDEX `exam_authorities_region_type_idx` ON `exam_authorities` (`region_code`,`authority_type`);--> statement-breakpoint
CREATE TABLE `exam_cycles` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`stage` text DEFAULT 'main' NOT NULL,
	`variant` text DEFAULT 'default' NOT NULL,
	`status` text DEFAULT 'collecting' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`program_id`) REFERENCES `exam_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_cycles_identity_uq` ON `exam_cycles` (`program_id`,`partition_id`,`exam_year`,`stage`,`variant`);--> statement-breakpoint
CREATE INDEX `exam_cycles_partition_year_idx` ON `exam_cycles` (`partition_id`,`exam_year`,`status`);--> statement-breakpoint
CREATE TABLE `exam_data_partitions` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_type` text NOT NULL,
	`region_code` text NOT NULL,
	`name` text NOT NULL,
	`storage_prefix` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_data_partitions_region_uq` ON `exam_data_partitions` (`region_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `exam_data_partitions_storage_uq` ON `exam_data_partitions` (`storage_prefix`);--> statement-breakpoint
CREATE INDEX `exam_data_partitions_scope_idx` ON `exam_data_partitions` (`scope_type`,`status`);--> statement-breakpoint
CREATE TABLE `exam_document_regions` (
	`document_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`applicability` text DEFAULT 'applies' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`document_id`, `partition_id`),
	FOREIGN KEY (`document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `exam_document_regions_partition_idx` ON `exam_document_regions` (`partition_id`,`applicability`);--> statement-breakpoint
CREATE TABLE `exam_document_relations` (
	`from_document_id` text NOT NULL,
	`to_document_id` text NOT NULL,
	`relation_type` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`from_document_id`, `to_document_id`, `relation_type`),
	FOREIGN KEY (`from_document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_document_id`) REFERENCES `exam_source_documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_document_relations_to_idx` ON `exam_document_relations` (`to_document_id`,`relation_type`);--> statement-breakpoint
CREATE TABLE `exam_programs` (
	`id` text PRIMARY KEY NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`name` text NOT NULL,
	`organizer_authority_id` text,
	`scope_type` text NOT NULL,
	`level` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`organizer_authority_id`) REFERENCES `exam_authorities`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_programs_track_subject_name_uq` ON `exam_programs` (`track`,`subject`,`name`);--> statement-breakpoint
CREATE INDEX `exam_programs_discovery_idx` ON `exam_programs` (`track`,`subject`,`status`);--> statement-breakpoint
CREATE TABLE `exam_source_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`cycle_id` text,
	`partition_id` text NOT NULL,
	`authority_id` text,
	`document_type` text NOT NULL,
	`title` text NOT NULL,
	`source_url` text NOT NULL,
	`canonical_url` text NOT NULL,
	`published_at` text,
	`retrieved_at` integer,
	`mime_type` text,
	`sha256` text,
	`object_key` text,
	`provenance_level` text NOT NULL,
	`rights_status` text DEFAULT 'link_only' NOT NULL,
	`review_status` text DEFAULT 'discovered' NOT NULL,
	`availability_status` text DEFAULT 'public' NOT NULL,
	`notes` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`cycle_id`) REFERENCES `exam_cycles`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`authority_id`) REFERENCES `exam_authorities`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exam_source_documents_canonical_uq` ON `exam_source_documents` (`canonical_url`);--> statement-breakpoint
CREATE UNIQUE INDEX `exam_source_documents_object_key_uq` ON `exam_source_documents` (`object_key`);--> statement-breakpoint
CREATE INDEX `exam_source_documents_partition_type_idx` ON `exam_source_documents` (`partition_id`,`document_type`,`review_status`);--> statement-breakpoint
CREATE INDEX `exam_source_documents_cycle_type_idx` ON `exam_source_documents` (`cycle_id`,`document_type`);--> statement-breakpoint
CREATE INDEX `exam_source_documents_sha_idx` ON `exam_source_documents` (`sha256`);
--> statement-breakpoint
INSERT INTO `exam_data_partitions` (`id`,`scope_type`,`region_code`,`name`,`storage_prefix`) VALUES
('partition-national','national','CN','全国基础资料库','exam-corpus/national'),
('partition-beijing','province','CN-11','北京市基础资料库','exam-corpus/provinces/CN-11'),
('partition-tianjin','province','CN-12','天津市基础资料库','exam-corpus/provinces/CN-12'),
('partition-hebei','province','CN-13','河北省基础资料库','exam-corpus/provinces/CN-13'),
('partition-shanxi','province','CN-14','山西省基础资料库','exam-corpus/provinces/CN-14'),
('partition-inner-mongolia','province','CN-15','内蒙古自治区基础资料库','exam-corpus/provinces/CN-15'),
('partition-liaoning','province','CN-21','辽宁省基础资料库','exam-corpus/provinces/CN-21'),
('partition-jilin','province','CN-22','吉林省基础资料库','exam-corpus/provinces/CN-22'),
('partition-heilongjiang','province','CN-23','黑龙江省基础资料库','exam-corpus/provinces/CN-23'),
('partition-shanghai','province','CN-31','上海市基础资料库','exam-corpus/provinces/CN-31'),
('partition-jiangsu','province','CN-32','江苏省基础资料库','exam-corpus/provinces/CN-32'),
('partition-zhejiang','province','CN-33','浙江省基础资料库','exam-corpus/provinces/CN-33'),
('partition-anhui','province','CN-34','安徽省基础资料库','exam-corpus/provinces/CN-34'),
('partition-fujian','province','CN-35','福建省基础资料库','exam-corpus/provinces/CN-35'),
('partition-jiangxi','province','CN-36','江西省基础资料库','exam-corpus/provinces/CN-36'),
('partition-shandong','province','CN-37','山东省基础资料库','exam-corpus/provinces/CN-37'),
('partition-henan','province','CN-41','河南省基础资料库','exam-corpus/provinces/CN-41'),
('partition-hubei','province','CN-42','湖北省基础资料库','exam-corpus/provinces/CN-42'),
('partition-hunan','province','CN-43','湖南省基础资料库','exam-corpus/provinces/CN-43'),
('partition-guangdong','province','CN-44','广东省基础资料库','exam-corpus/provinces/CN-44'),
('partition-guangxi','province','CN-45','广西壮族自治区基础资料库','exam-corpus/provinces/CN-45'),
('partition-hainan','province','CN-46','海南省基础资料库','exam-corpus/provinces/CN-46'),
('partition-chongqing','province','CN-50','重庆市基础资料库','exam-corpus/provinces/CN-50'),
('partition-sichuan','province','CN-51','四川省基础资料库','exam-corpus/provinces/CN-51'),
('partition-guizhou','province','CN-52','贵州省基础资料库','exam-corpus/provinces/CN-52'),
('partition-yunnan','province','CN-53','云南省基础资料库','exam-corpus/provinces/CN-53'),
('partition-tibet','province','CN-54','西藏自治区基础资料库','exam-corpus/provinces/CN-54'),
('partition-shaanxi','province','CN-61','陕西省基础资料库','exam-corpus/provinces/CN-61'),
('partition-gansu','province','CN-62','甘肃省基础资料库','exam-corpus/provinces/CN-62'),
('partition-qinghai','province','CN-63','青海省基础资料库','exam-corpus/provinces/CN-63'),
('partition-ningxia','province','CN-64','宁夏回族自治区基础资料库','exam-corpus/provinces/CN-64'),
('partition-xinjiang','province','CN-65','新疆维吾尔自治区基础资料库','exam-corpus/provinces/CN-65');
--> statement-breakpoint
INSERT INTO `exam_authorities` (`id`,`name`,`authority_type`,`official_domain`,`region_code`) VALUES
('authority-moe','中华人民共和国教育部','ministry','moe.gov.cn','CN'),
('authority-neea','教育部教育考试院','national_exam_authority','neea.edu.cn','CN');
--> statement-breakpoint
INSERT INTO `exam_authorities` (`id`,`name`,`authority_type`,`official_domain`,`region_code`) VALUES
('authority-beijing','北京教育考试院','provincial_exam_authority','bjeea.cn','CN-11'),
('authority-tianjin','天津市教育招生考试院','provincial_exam_authority','zhaokao.net','CN-12'),
('authority-hebei','河北省教育考试院','provincial_exam_authority','hebeea.edu.cn','CN-13'),
('authority-shanxi','山西省招生考试管理中心','provincial_exam_authority','sxkszx.cn','CN-14'),
('authority-inner-mongolia','内蒙古自治区教育招生考试中心','provincial_exam_authority','nm.zsks.cn','CN-15'),
('authority-liaoning','辽宁省教育招生考试院','provincial_exam_authority','lnzsks.com','CN-21'),
('authority-jilin','吉林省教育考试院','provincial_exam_authority','jleea.edu.cn','CN-22'),
('authority-heilongjiang','黑龙江省招生考试院','provincial_exam_authority','lzk.hl.cn','CN-23'),
('authority-shanghai','上海市教育考试院','provincial_exam_authority','shmeea.edu.cn','CN-31'),
('authority-jiangsu','江苏省教育考试院','provincial_exam_authority','jseea.cn','CN-32'),
('authority-zhejiang','浙江省教育考试院','provincial_exam_authority','zjzs.net','CN-33'),
('authority-anhui','安徽省教育招生考试院','provincial_exam_authority','ahzsks.cn','CN-34'),
('authority-fujian','福建省教育考试院','provincial_exam_authority','eeafj.cn','CN-35'),
('authority-jiangxi','江西省教育考试院','provincial_exam_authority','jxeea.cn','CN-36'),
('authority-shandong','山东省教育招生考试院','provincial_exam_authority','sdzk.cn','CN-37'),
('authority-henan','河南省教育考试院','provincial_exam_authority','haeea.cn','CN-41'),
('authority-hubei','湖北省教育考试院','provincial_exam_authority','zsxxw.e21.cn','CN-42'),
('authority-hunan','湖南省教育考试院','provincial_exam_authority','jyt.hunan.gov.cn','CN-43'),
('authority-guangdong','广东省教育考试院','provincial_exam_authority','eea.gd.gov.cn','CN-44'),
('authority-guangxi','广西壮族自治区招生考试院','provincial_exam_authority','gxeea.cn','CN-45'),
('authority-hainan','海南省考试局','provincial_exam_authority','ea.hainan.gov.cn','CN-46'),
('authority-chongqing','重庆市教育考试院','provincial_exam_authority','cqksy.cn','CN-50'),
('authority-sichuan','四川省教育考试院','provincial_exam_authority','sceea.cn','CN-51'),
('authority-guizhou','贵州省招生考试院','provincial_exam_authority','zsksy.guizhou.gov.cn','CN-52'),
('authority-yunnan','云南省招生考试院','provincial_exam_authority','ynzs.cn','CN-53'),
('authority-tibet','西藏自治区教育考试院','provincial_exam_authority','zsks.edu.xizang.gov.cn','CN-54'),
('authority-shaanxi','陕西省教育考试院','provincial_exam_authority','sneac.com','CN-61'),
('authority-gansu','甘肃省教育考试院','provincial_exam_authority','ganseea.cn','CN-62'),
('authority-qinghai','青海省教育招生考试院','provincial_exam_authority','qhjyks.com','CN-63'),
('authority-ningxia','宁夏教育考试院','provincial_exam_authority','nxjyks.cn','CN-64'),
('authority-xinjiang','新疆维吾尔自治区教育考试院','provincial_exam_authority','xjzk.gov.cn','CN-65');
--> statement-breakpoint
INSERT INTO `exam_authorities` (`id`,`name`,`authority_type`,`official_domain`,`region_code`) VALUES
('authority-national-service','国家政务服务平台','government_service','gjzwfw.www.gov.cn','CN'),
('authority-chsi','教育部阳光高考信息平台','national_admissions_platform','gaokao.chsi.com.cn','CN'),
('authority-cms','中国数学会','competition_organizer','cms.org.cn','CN'),
('authority-cpho','中国物理学会全国中学生物理竞赛委员会','competition_organizer','cpho.pku.edu.cn','CN'),
('authority-ccs','中国化学会','competition_organizer','chemsoc.org.cn','CN'),
('authority-cbo','全国中学生生物学竞赛委员会','competition_organizer','czs.ioz.cas.cn','CN'),
('authority-noi','中国计算机学会NOI委员会','competition_organizer','noi.cn','CN');
--> statement-breakpoint
INSERT INTO `exam_programs` (`id`,`track`,`subject`,`name`,`organizer_authority_id`,`scope_type`,`level`) VALUES
('program-gaokao','gaokao','all','普通高等学校招生全国统一考试','authority-neea','mixed','national_and_provincial'),
('program-qiangji','qiangji','all','强基计划招生校测',NULL,'institution','university'),
('program-cmo','competition','math','全国中学生数学竞赛',NULL,'national','national_and_provincial'),
('program-cpho','competition','physics','全国中学生物理竞赛',NULL,'national','national_and_provincial'),
('program-ccho','competition','chemistry','中国化学奥林匹克',NULL,'national','national_and_provincial'),
('program-cbo','competition','biology','全国中学生生物学竞赛',NULL,'national','national_and_provincial'),
('program-noi','competition','informatics','全国青少年信息学奥林匹克竞赛',NULL,'national','national_and_provincial');
--> statement-breakpoint
UPDATE `exam_programs` SET `organizer_authority_id`='authority-cms' WHERE `id`='program-cmo';
--> statement-breakpoint
UPDATE `exam_programs` SET `organizer_authority_id`='authority-cpho' WHERE `id`='program-cpho';
--> statement-breakpoint
UPDATE `exam_programs` SET `organizer_authority_id`='authority-ccs' WHERE `id`='program-ccho';
--> statement-breakpoint
UPDATE `exam_programs` SET `organizer_authority_id`='authority-cbo' WHERE `id`='program-cbo';
--> statement-breakpoint
UPDATE `exam_programs` SET `organizer_authority_id`='authority-noi' WHERE `id`='program-noi';
--> statement-breakpoint
INSERT INTO `exam_cycles` (`id`,`program_id`,`partition_id`,`exam_year`,`stage`,`variant`,`status`) VALUES
('cycle-gaokao-zhejiang-2025','program-gaokao','partition-zhejiang',2025,'main','national-1','collecting');
--> statement-breakpoint
INSERT INTO `exam_source_documents`
(`id`,`cycle_id`,`partition_id`,`authority_id`,`document_type`,`title`,`source_url`,`canonical_url`,`published_at`,`provenance_level`,`rights_status`,`review_status`,`availability_status`,`notes`) VALUES
('source-gov-province-exam-directory',NULL,'partition-national','authority-national-service','source_registry','国家政务服务平台各地教育考试院网站目录','https://gjzwfw.www.gov.cn/col/col1491/','https://gjzwfw.www.gov.cn/col/col1491/',NULL,'official_primary','link_only','verified','public','用于校验31个省级考试机构官方入口。'),
('source-gaokao-outline-2017-page',NULL,'partition-national','authority-moe','syllabus','2017年普通高等学校招生全国统一考试大纲正式公布','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/201610/t20161014_284883.html','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/201610/t20161014_284883.html','2016-10-14','official_primary','link_only','verified','public','2017年度全国高考考试大纲发布页。'),
('source-gaokao-outline-2017-pdf',NULL,'partition-national','authority-moe','syllabus','2017年普通高等学校招生全国统一考试大纲总纲','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/201610/W020161014527491551266.pdf','https://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/201610/W020161014527491551266.pdf','2016-10-14','official_primary','link_only','verified','public','官方PDF；原件仅在权利允许时归档。'),
('source-high-school-standards-2020',NULL,'partition-national','authority-moe','curriculum_standard','普通高中课程方案和语文等学科课程标准（2017年版2020年修订）','https://www.moe.gov.cn/srcsite/A26/s8001/202006/t20200603_462199.html','https://www.moe.gov.cn/srcsite/A26/s8001/202006/t20200603_462199.html','2020-05-13','official_primary','link_only','verified','public','新课程省份高考命题的重要国家依据。'),
('source-no-separate-syllabus-policy',NULL,'partition-national','authority-moe','policy','教育部关于新课程省份不再制定高考考试大纲的公开答复','https://www.moe.gov.cn/jyb_xxgk/xxgk_jyta/jyta_jijiaosi/202012/t20201207_503825.html','https://www.moe.gov.cn/jyb_xxgk/xxgk_jyta/jyta_jijiaosi/202012/t20201207_503825.html','2020-12-07','official_primary','link_only','verified','public','明确新课程省份以课程标准和高校人才选拔要求为命题依据，不再制定年度考试大纲。'),
('source-qiangji-policy-2020',NULL,'partition-national','authority-moe','policy','教育部关于在部分高校开展基础学科招生改革试点工作的意见','https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/202001/t20200115_415589.html','https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/202001/t20200115_415589.html','2020-01-14','official_primary','link_only','verified','public','强基计划基础政策；校测试题按机密级事项管理。'),
('source-qiangji-chsi-index',NULL,'partition-national','authority-chsi','source_registry','阳光高考强基计划历年招生简章目录','https://gaokao.chsi.com.cn/gkxx/qjjh','https://gaokao.chsi.com.cn/gkxx/qjjh',NULL,'official_primary','link_only','verified','public','高校年度招生简章的权威聚合入口。'),
('source-cmo-official-index',NULL,'partition-national','authority-cms','source_registry','中国数学会数学竞赛官方栏目','https://www.cms.org.cn/Home/comp/comp.html','https://www.cms.org.cn/Home/comp/comp.html',NULL,'official_primary','link_only','verified','public','数学竞赛通知与公示官方栏目。'),
('source-cpho-rules-2025',NULL,'partition-national','authority-cpho','rules','全国中学生物理竞赛章程（2025年修订）','https://cpho.pku.edu.cn/gywm/jszc.htm','https://cpho.pku.edu.cn/gywm/jszc.htm','2025-05-22','official_primary','link_only','verified','public','物理竞赛官方章程入口。'),
('source-ccho-library',NULL,'partition-national','authority-ccs','source_registry','中国化学会化学奥林匹克资料库','https://www.chemsoc.org.cn/library/p42/all','https://www.chemsoc.org.cn/library/p42/all',NULL,'official_primary','link_only','verified','partially_restricted','部分参考答案仅会员可访问，数据库不得绕过访问控制。'),
('source-cbo-rules-2025',NULL,'partition-national','authority-cbo','rules','全国中学生生物学联赛、竞赛章程','https://czs.ioz.cas.cn/swxjs/zcjssxz/202501/t20250109_816773.html','https://czs.ioz.cas.cn/swxjs/zcjssxz/202501/t20250109_816773.html','2025-01-09','official_primary','link_only','verified','public','生物学联赛与全国竞赛官方章程。'),
('source-noi-official-index',NULL,'partition-national','authority-noi','source_registry','NOI全国青少年信息学奥林匹克竞赛官网','https://www.noi.cn/','https://www.noi.cn/',NULL,'official_primary','link_only','verified','public','信息学竞赛规则、通知、试题资源官方入口。'),
('source-zhejiang-marking-2025','cycle-gaokao-zhejiang-2025','partition-zhejiang','authority-zhejiang','marking_process','2025年浙江高考评卷现场直击','https://www.zjzs.net/art/2025/6/17/art_31_11319.html','https://www.zjzs.net/art/2025/6/17/art_31_11319.html','2025-06-17','official_primary','link_only','verified','public','公开的是评卷流程与一致性原则，不是逐题内部改卷尺度。');
--> statement-breakpoint
INSERT INTO `exam_acquisition_runs` (`id`,`partition_id`,`track`,`year_from`,`year_to`,`status`,`missing_json`)
SELECT 'acq-gaokao-' || `region_code`, `id`, 'gaokao', 2017, 2026, 'planned', '["syllabus","paper","answer","scoring_standard","marking_guidance"]' FROM `exam_data_partitions`;
--> statement-breakpoint
INSERT INTO `exam_acquisition_runs` (`id`,`partition_id`,`track`,`year_from`,`year_to`,`status`,`missing_json`)
SELECT 'acq-qiangji-' || `region_code`, `id`, 'qiangji', 2022, 2026, 'planned', '["brochure","exam_subjects","exam_arrangement","score_formula","province_admission_standard","paper","answer","scoring_standard"]' FROM `exam_data_partitions` WHERE `scope_type`='national';
--> statement-breakpoint
INSERT INTO `exam_acquisition_runs` (`id`,`partition_id`,`track`,`year_from`,`year_to`,`status`,`missing_json`)
SELECT 'acq-competition-' || `region_code`, `id`, 'competition', 2022, 2026, 'planned', '["rules","syllabus","paper","answer","scoring_standard"]' FROM `exam_data_partitions`;
