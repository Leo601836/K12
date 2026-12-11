-- Public grading evidence is deliberately separated from item-level scoring.
-- Every seeded source is metadata/link-only and pending human review. None of
-- these public process pages is treated as a complete or confidential rubric.
CREATE TABLE `grading_standard_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`authority_code` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer,
	`title` text NOT NULL,
	`source_url` text NOT NULL,
	`source_kind` text NOT NULL DEFAULT 'official_public_process',
	`evidence_scope` text NOT NULL,
	`published_at` text,
	`observed_at` integer NOT NULL,
	`rights_status` text NOT NULL DEFAULT 'metadata_link_only',
	`content_capture_status` text NOT NULL DEFAULT 'link_only_no_content_copy',
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`formal_scoring_authority` integer NOT NULL DEFAULT false,
	`notes` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `grading_sources_kind_ck` CHECK (`source_kind`='official_public_process'),
	CONSTRAINT `grading_sources_scope_ck` CHECK (`evidence_scope` IN ('exam_design_public_commentary','public_marking_process','public_admission_rules','public_answering_guidance','public_exam_rules','historical_public_marking_faq')),
	CONSTRAINT `grading_sources_rights_ck` CHECK (`rights_status`='metadata_link_only'),
	CONSTRAINT `grading_sources_capture_ck` CHECK (`content_capture_status`='link_only_no_content_copy'),
	CONSTRAINT `grading_sources_review_ck` CHECK (`review_status` IN ('pending_review','approved','rejected')),
	CONSTRAINT `grading_sources_no_formal_scoring_ck` CHECK (`formal_scoring_authority`=0),
	CONSTRAINT `grading_sources_url_ck` CHECK (length(trim(`source_url`)) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grading_standard_sources_url_uq` ON `grading_standard_sources` (`source_url`);
--> statement-breakpoint
CREATE INDEX `grading_standard_sources_scope_review_idx` ON `grading_standard_sources` (`partition_id`,`exam_year`,`evidence_scope`,`review_status`);
--> statement-breakpoint

CREATE TABLE `grading_standard_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`partition_id` text NOT NULL,
	`scope_type` text NOT NULL,
	`exam_year` integer NOT NULL,
	`grade_stage` text NOT NULL DEFAULT 'g3',
	`track` text NOT NULL DEFAULT 'gaokao',
	`subject` text NOT NULL DEFAULT 'all',
	`paper_regime` text NOT NULL,
	`title` text NOT NULL,
	`profile_version` text NOT NULL,
	`profile_json` text NOT NULL,
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`human_review_required` integer NOT NULL DEFAULT true,
	`product_eligible` integer NOT NULL DEFAULT false,
	`formal_scoring_eligible` integer NOT NULL DEFAULT false,
	`disclaimer` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `grading_profiles_scope_ck` CHECK (`scope_type` IN ('national','regional')),
	CONSTRAINT `grading_profiles_grade_ck` CHECK (`grade_stage` IN ('g1','g2','g3','all','unknown')),
	CONSTRAINT `grading_profiles_track_ck` CHECK (`track`='gaokao'),
	CONSTRAINT `grading_profiles_json_ck` CHECK (json_valid(`profile_json`) AND json_type(`profile_json`)='object'),
	CONSTRAINT `grading_profiles_review_ck` CHECK (`review_status` IN ('pending_review','approved','rejected')),
	CONSTRAINT `grading_profiles_human_review_ck` CHECK (`human_review_required` IN (0,1)),
	CONSTRAINT `grading_profiles_product_ck` CHECK (`product_eligible` IN (0,1) AND (`product_eligible`=0 OR `review_status`='approved')),
	CONSTRAINT `grading_profiles_no_formal_scoring_ck` CHECK (`formal_scoring_eligible`=0),
	CONSTRAINT `grading_profiles_pending_review_ck` CHECK (`review_status`<>'pending_review' OR `human_review_required`=1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grading_standard_profiles_scope_uq` ON `grading_standard_profiles` (`partition_id`,`scope_type`,`exam_year`,`grade_stage`,`track`,`subject`,`paper_regime`,`profile_version`);
--> statement-breakpoint
CREATE INDEX `grading_standard_profiles_product_idx` ON `grading_standard_profiles` (`exam_year`,`subject`,`review_status`,`product_eligible`);
--> statement-breakpoint

CREATE TABLE `grading_standard_profile_sources` (
	`profile_id` text NOT NULL,
	`source_id` text NOT NULL,
	`evidence_role` text NOT NULL,
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`evidence_locator_json` text NOT NULL DEFAULT '{}',
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	PRIMARY KEY (`profile_id`,`source_id`,`evidence_role`),
	FOREIGN KEY (`profile_id`) REFERENCES `grading_standard_profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `grading_standard_sources`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `grading_profile_sources_role_ck` CHECK (`evidence_role` IN ('national_public_context','regional_public_context','answering_guidance','historical_context')),
	CONSTRAINT `grading_profile_sources_review_ck` CHECK (`review_status` IN ('pending_review','approved','rejected')),
	CONSTRAINT `grading_profile_sources_locator_json_ck` CHECK (json_valid(`evidence_locator_json`) AND json_type(`evidence_locator_json`)='object')
);
--> statement-breakpoint
CREATE INDEX `grading_standard_profile_sources_source_idx` ON `grading_standard_profile_sources` (`source_id`,`review_status`);
--> statement-breakpoint

CREATE TRIGGER `grading_standard_profiles_no_direct_approved_insert`
BEFORE INSERT ON `grading_standard_profiles`
WHEN NEW.`review_status`='approved' OR NEW.`product_eligible`=1
BEGIN
	SELECT RAISE(ABORT,'grading profile must be linked to approved public evidence before approval');
END;
--> statement-breakpoint
CREATE TRIGGER `grading_standard_profiles_approval_gate`
BEFORE UPDATE OF `review_status`,`product_eligible` ON `grading_standard_profiles`
WHEN NEW.`review_status`='approved' OR NEW.`product_eligible`=1
BEGIN
	SELECT CASE WHEN NOT EXISTS (
		SELECT 1 FROM `grading_standard_profile_sources` link
		JOIN `grading_standard_sources` source ON source.`id`=link.`source_id`
		WHERE link.`profile_id`=NEW.`id`
		  AND link.`review_status`='approved'
		  AND source.`review_status`='approved'
	) THEN RAISE(ABORT,'grading profile requires approved public evidence') END;
	SELECT CASE WHEN EXISTS (
		SELECT 1 FROM `grading_standard_profile_sources` link
		JOIN `grading_standard_sources` source ON source.`id`=link.`source_id`
		WHERE link.`profile_id`=NEW.`id`
		  AND (link.`review_status`<>'approved' OR source.`review_status`<>'approved')
	) THEN RAISE(ABORT,'all linked grading evidence must be approved') END;
END;
--> statement-breakpoint

CREATE TABLE `grading_comparison_agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`national_profile_id` text NOT NULL,
	`regional_profile_id` text NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL,
	`input_digest` text NOT NULL,
	`agent_version` text NOT NULL,
	`status` text NOT NULL,
	`decision_status` text NOT NULL DEFAULT 'candidate',
	`human_review_status` text NOT NULL DEFAULT 'pending',
	`formal_scoring_eligible` integer NOT NULL DEFAULT false,
	`error_code` text,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`national_profile_id`) REFERENCES `grading_standard_profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`regional_profile_id`) REFERENCES `grading_standard_profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `grading_comparison_runs_profiles_ck` CHECK (`national_profile_id`<>`regional_profile_id`),
	CONSTRAINT `grading_comparison_runs_status_ck` CHECK (`status` IN ('succeeded','insufficient_approved_evidence','failed')),
	CONSTRAINT `grading_comparison_runs_candidate_ck` CHECK (`decision_status`='candidate'),
	CONSTRAINT `grading_comparison_runs_review_ck` CHECK (`human_review_status`='pending'),
	CONSTRAINT `grading_comparison_runs_no_formal_scoring_ck` CHECK (`formal_scoring_eligible`=0)
);
--> statement-breakpoint
CREATE INDEX `grading_comparison_agent_runs_scope_idx` ON `grading_comparison_agent_runs` (`partition_id`,`exam_year`,`subject`,`created_at`);
--> statement-breakpoint

CREATE TABLE `grading_comparison_agent_outputs` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`output_kind` text NOT NULL DEFAULT 'national_local_public_process_comparison',
	`output_json` text NOT NULL,
	`evidence_json` text NOT NULL,
	`decision_status` text NOT NULL DEFAULT 'candidate',
	`human_review_required` integer NOT NULL DEFAULT true,
	`formal_scoring_eligible` integer NOT NULL DEFAULT false,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`run_id`) REFERENCES `grading_comparison_agent_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `grading_comparison_outputs_kind_ck` CHECK (`output_kind`='national_local_public_process_comparison'),
	CONSTRAINT `grading_comparison_outputs_json_ck` CHECK (json_valid(`output_json`) AND json_type(`output_json`)='object'),
	CONSTRAINT `grading_comparison_outputs_evidence_json_ck` CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='array'),
	CONSTRAINT `grading_comparison_outputs_candidate_ck` CHECK (`decision_status`='candidate'),
	CONSTRAINT `grading_comparison_outputs_review_ck` CHECK (`human_review_required`=1),
	CONSTRAINT `grading_comparison_outputs_no_formal_scoring_ck` CHECK (`formal_scoring_eligible`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grading_comparison_agent_outputs_run_uq` ON `grading_comparison_agent_outputs` (`run_id`);
--> statement-breakpoint

CREATE TRIGGER `grading_comparison_agent_runs_no_update`
BEFORE UPDATE ON `grading_comparison_agent_runs`
BEGIN SELECT RAISE(ABORT,'grading_comparison_agent_runs are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_comparison_agent_runs_no_delete`
BEFORE DELETE ON `grading_comparison_agent_runs`
BEGIN SELECT RAISE(ABORT,'grading_comparison_agent_runs are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_comparison_agent_outputs_no_update`
BEFORE UPDATE ON `grading_comparison_agent_outputs`
BEGIN SELECT RAISE(ABORT,'grading_comparison_agent_outputs are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `grading_comparison_agent_outputs_no_delete`
BEFORE DELETE ON `grading_comparison_agent_outputs`
BEGIN SELECT RAISE(ABORT,'grading_comparison_agent_outputs are append-only'); END;
--> statement-breakpoint

CREATE TABLE `grading_standard_gap_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`partition_id` text NOT NULL,
	`exam_year` integer NOT NULL,
	`subject` text NOT NULL DEFAULT 'all',
	`gap_type` text NOT NULL,
	`status` text NOT NULL DEFAULT 'open',
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`details` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`partition_id`) REFERENCES `exam_data_partitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `grading_gap_status_ck` CHECK (`status` IN ('open','resolved','not_publicly_available')),
	CONSTRAINT `grading_gap_review_ck` CHECK (`review_status` IN ('pending_review','approved','rejected'))
);
--> statement-breakpoint
CREATE INDEX `grading_standard_gap_ledger_scope_idx` ON `grading_standard_gap_ledger` (`partition_id`,`exam_year`,`status`,`review_status`);
--> statement-breakpoint

INSERT INTO `grading_standard_sources` (`id`,`authority_code`,`partition_id`,`exam_year`,`title`,`source_url`,`evidence_scope`,`published_at`,`observed_at`,`notes`) VALUES
('grading-source-moe-2026-design','MOE','partition-national',2026,'教育部：2026年高考命题特点','https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260608_1439853.html','exam_design_public_commentary','2026-06-08',unixepoch('2026-08-27T00:00:00Z'),'公开命题特点报道；不是完整评分细则。'),
('grading-source-moe-2026-marking','MOE','partition-national',2026,'教育部：2026年高考评卷报道','https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260623_1441388.html','public_marking_process','2026-06-23',unixepoch('2026-08-27T00:00:00Z'),'公开评卷流程报道；不得推断保密评分细则。'),
('grading-source-moe-2026-analysis','MOE','partition-national',2026,'教育部：2026年高考试题分析','https://www.moe.gov.cn/jyb_xwfb/xw_zt/moe_357/2026/2026_zt08/mtbd/202606/t20260610_1440059.html','exam_design_public_commentary','2026-06-10',unixepoch('2026-08-27T00:00:00Z'),'公开试题分析；不是逐题评分标准。'),
('grading-source-beijing-2026-admission','BEIJING_GOV','partition-beijing',2026,'北京市2026年普通高等学校招生工作规定','https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202605/t20260508_4641486.html','public_admission_rules','2026-05-08',unixepoch('2026-08-27T00:00:00Z'),'公开招生规定；不是逐题评分标准。'),
('grading-source-beijing-2026-marking','BEIJING_GOV','partition-beijing',2026,'北京市2026年高考评卷公开报道','https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202606/t20260617_4704450.html','public_marking_process','2026-06-17',unixepoch('2026-08-27T00:00:00Z'),'公开评卷流程；不是完整评分细则。'),
('grading-source-jiangsu-2026-marking','JIANGSU_GOV','partition-jiangsu',2026,'江苏省2026年高考评卷公开报道','https://www.jiangsu.gov.cn/art/2026/6/17/art_31260_11790876.html','public_marking_process','2026-06-17',unixepoch('2026-08-27T00:00:00Z'),'公开评卷流程；不是完整评分细则。'),
('grading-source-shandong-2026-open-day','SDZK','partition-shandong',2026,'山东省2026年高考评卷开放日公开信息','https://cdn.sdzk.cn/NewsInfo.aspx?NewsID=7238','public_marking_process',NULL,unixepoch('2026-08-27T00:00:00Z'),'公开开放日信息；发布日期待逐页复核，不是完整评分细则。'),
('grading-source-hubei-2026-answering','HBEA','partition-hubei',2026,'湖北省2026年普通高考答题规范','https://www.hbea.edu.cn/html/2026-05/15866.html','public_answering_guidance',NULL,unixepoch('2026-08-27T00:00:00Z'),'公开答题规范；发布日期待逐页复核，不是评分细则。'),
('grading-source-hubei-2016-marking-faq','HBEA','partition-hubei',2016,'湖北省高考评卷公开问答（历史）','https://www.hbea.edu.cn/html/2016-06/11386.shtml','historical_public_marking_faq',NULL,unixepoch('2026-08-27T00:00:00Z'),'仅作历史流程背景，不可直接代表2026规则。'),
('grading-source-sichuan-2026-rules','SCEEA','partition-sichuan',2026,'四川省2026年普通高校招生考试规定','https://www.sceea.cn/Html/202604/Newsdetail_4767.html','public_exam_rules',NULL,unixepoch('2026-08-27T00:00:00Z'),'公开考试规定；发布日期待逐页复核，不是完整评分细则。');
--> statement-breakpoint

INSERT INTO `grading_standard_profiles` (`id`,`partition_id`,`scope_type`,`exam_year`,`paper_regime`,`title`,`profile_version`,`profile_json`,`disclaimer`) VALUES
('grading-profile-cn-2026-public-process-v1','partition-national','national',2026,'national_unified_exam_public_process','2026全国高考公开命题与评卷流程候选档案','public-process-v1','{"publicProcessFeatures":["public_exam_design_commentary_available","public_marking_process_report_available","public_test_analysis_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','仅整理公开流程与公开分析，不能替代或推导正式逐题评分细则。'),
('grading-profile-beijing-2026-public-process-v1','partition-beijing','regional',2026,'unknown_pending_official_mapping','2026北京公开考试与评卷流程候选档案','public-process-v1','{"publicProcessFeatures":["public_admission_rules_available","public_marking_process_report_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','仅整理公开流程，不能替代或推导北京正式逐题评分细则。'),
('grading-profile-jiangsu-2026-public-process-v1','partition-jiangsu','regional',2026,'unknown_pending_official_mapping','2026江苏公开评卷流程候选档案','public-process-v1','{"publicProcessFeatures":["public_marking_process_report_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','仅整理公开流程，不能替代或推导江苏正式逐题评分细则。'),
('grading-profile-shandong-2026-public-process-v1','partition-shandong','regional',2026,'unknown_pending_official_mapping','2026山东公开评卷流程候选档案','public-process-v1','{"publicProcessFeatures":["public_marking_open_day_report_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','仅整理公开流程，不能替代或推导山东正式逐题评分细则。'),
('grading-profile-hubei-2026-public-process-v1','partition-hubei','regional',2026,'unknown_pending_official_mapping','2026湖北公开答题与评卷背景候选档案','public-process-v1','{"publicProcessFeatures":["public_answering_guidance_available","historical_public_marking_faq_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','2026答题规范与历史流程背景必须分开理解；不能替代或推导湖北正式逐题评分细则。'),
('grading-profile-sichuan-2026-public-process-v1','partition-sichuan','regional',2026,'unknown_pending_official_mapping','2026四川公开考试规定候选档案','public-process-v1','{"publicProcessFeatures":["public_exam_rules_available"],"unavailableEvidence":["complete_item_level_scoring_rubric","confidential_detailed_marking_rules"],"claimScope":"public_process_only"}','仅整理公开考试规定，不能替代或推导四川正式逐题评分细则。');
--> statement-breakpoint

INSERT INTO `grading_standard_profile_sources` (`profile_id`,`source_id`,`evidence_role`,`evidence_locator_json`) VALUES
('grading-profile-cn-2026-public-process-v1','grading-source-moe-2026-design','national_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-cn-2026-public-process-v1','grading-source-moe-2026-marking','national_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-cn-2026-public-process-v1','grading-source-moe-2026-analysis','national_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-beijing-2026-public-process-v1','grading-source-beijing-2026-admission','regional_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-beijing-2026-public-process-v1','grading-source-beijing-2026-marking','regional_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-jiangsu-2026-public-process-v1','grading-source-jiangsu-2026-marking','regional_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-shandong-2026-public-process-v1','grading-source-shandong-2026-open-day','regional_public_context','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-hubei-2026-public-process-v1','grading-source-hubei-2026-answering','answering_guidance','{"scope":"page_metadata_and_public_claims_only"}'),
('grading-profile-hubei-2026-public-process-v1','grading-source-hubei-2016-marking-faq','historical_context','{"scope":"historical_context_only","not_current_policy":true}'),
('grading-profile-sichuan-2026-public-process-v1','grading-source-sichuan-2026-rules','regional_public_context','{"scope":"page_metadata_and_public_claims_only"}');
--> statement-breakpoint

INSERT INTO `grading_standard_gap_ledger` (`id`,`partition_id`,`exam_year`,`gap_type`,`details`) VALUES
('grading-gap-cn-2026-item-rubric','partition-national',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集仅支持公开命题/评卷流程与试题分析，不能支持逐题正式评分。'),
('grading-gap-beijing-2026-item-rubric','partition-beijing',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集没有经审批的北京逐题完整评分细则。'),
('grading-gap-jiangsu-2026-item-rubric','partition-jiangsu',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集没有经审批的江苏逐题完整评分细则。'),
('grading-gap-shandong-2026-item-rubric','partition-shandong',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集没有经审批的山东逐题完整评分细则；页面发布日期仍待逐页复核。'),
('grading-gap-hubei-2026-item-rubric','partition-hubei',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集没有经审批的湖北逐题完整评分细则；2016问答仅作历史背景。'),
('grading-gap-sichuan-2026-item-rubric','partition-sichuan',2026,'complete_item_level_rubric_not_in_initial_public_source_set','初始官方来源集没有经审批的四川逐题完整评分细则；页面发布日期仍待逐页复核。');
