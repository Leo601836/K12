-- High-score path selection and specialized-training packages. A specialized
-- package is opened only after server-side evidence records a score > 110.
CREATE TABLE `specialization_programs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`profile_id` text,
	`source_paper_id` text NOT NULL,
	`source_analysis_id` text NOT NULL,
	`source_round_id` text,
	`entry_evidence_type` text NOT NULL,
	`entry_evidence_id` text NOT NULL,
	`entry_evidence_observed_at` integer NOT NULL,
	`learning_round_id` text,
	`selected_path` text NOT NULL,
	`topic_source` text NOT NULL,
	`training_mode` text NOT NULL DEFAULT 'single_topic',
	`entry_score_x100` integer NOT NULL,
	`entry_threshold_x100` integer NOT NULL DEFAULT 11000,
	`status` text NOT NULL,
	`exit_threshold_bps` integer NOT NULL DEFAULT 8000,
	`exit_rule` text NOT NULL DEFAULT 'strictly_greater_than',
	`threshold_policy_json` text NOT NULL,
	`threshold_agent_version` text NOT NULL,
	`threshold_evidence_round_count` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT false,
	`version` integer NOT NULL DEFAULT 1,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`learning_round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `specialization_programs_path_ck` CHECK (`selected_path` IN ('paper_loop','specialized_training')),
	CONSTRAINT `specialization_programs_entry_evidence_ck` CHECK (`entry_evidence_type` IN ('paper_analysis','remediation_full_exam_submission') AND length(trim(`entry_evidence_id`)) > 0),
	CONSTRAINT `specialization_programs_topic_source_ck` CHECK (`topic_source` IN ('manual','ai_suggested','mixed')),
	CONSTRAINT `specialization_programs_mode_ck` CHECK (`training_mode` IN ('paper_loop','single_topic','multi_topic_integrated')),
	CONSTRAINT `specialization_programs_score_gate_ck` CHECK (`selected_path`='paper_loop' OR `entry_score_x100` > `entry_threshold_x100`),
	CONSTRAINT `specialization_programs_status_ck` CHECK (`status` IN ('paper_loop_selected','active','pending_content','assessment_ready','passed','needs_more_practice','cancelled')),
	CONSTRAINT `specialization_programs_threshold_ck` CHECK (`entry_threshold_x100` BETWEEN 10500 AND 12000 AND `exit_threshold_bps` BETWEEN 7500 AND 8800 AND `exit_rule`='strictly_greater_than'),
	CONSTRAINT `specialization_programs_threshold_policy_json_ck` CHECK (json_valid(`threshold_policy_json`) AND json_type(`threshold_policy_json`)='object'),
	CONSTRAINT `specialization_programs_threshold_evidence_ck` CHECK (`threshold_evidence_round_count` >= 0),
	CONSTRAINT `specialization_programs_no_formal_mastery_ck` CHECK (`formal_mastery`=0),
	CONSTRAINT `specialization_programs_version_ck` CHECK (`version` > 0)
);
--> statement-breakpoint
CREATE INDEX `specialization_programs_session_created_idx` ON `specialization_programs` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `specialization_programs_session_status_idx` ON `specialization_programs` (`session_id`,`status`,`updated_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_programs_learning_round_uq` ON `specialization_programs` (`learning_round_id`);
--> statement-breakpoint

CREATE TABLE `specialization_program_topics` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`topic_order` integer NOT NULL,
	`topic_key` text,
	`topic_title` text NOT NULL,
	`selection_source` text NOT NULL,
	`content_card_id` text,
	`data_status` text NOT NULL DEFAULT 'pending_content',
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `specialization_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `specialization_topics_order_ck` CHECK (`topic_order` > 0),
	CONSTRAINT `specialization_topics_source_ck` CHECK (`selection_source` IN ('manual','ai_suggested')),
	CONSTRAINT `specialization_topics_data_status_ck` CHECK (`data_status` IN ('ready','pending_content','pending_classification')),
	CONSTRAINT `specialization_topics_ready_card_ck` CHECK (`data_status`<>'ready' OR `content_card_id` IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_topics_program_order_uq` ON `specialization_program_topics` (`program_id`,`topic_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_topics_program_title_uq` ON `specialization_program_topics` (`program_id`,`topic_title`);
--> statement-breakpoint
CREATE INDEX `specialization_topics_card_status_idx` ON `specialization_program_topics` (`content_card_id`,`data_status`);
--> statement-breakpoint

CREATE TABLE `specialization_assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`session_id` text NOT NULL,
	`attempt_number` integer NOT NULL,
	`status` text NOT NULL DEFAULT 'generated',
	`question_count` integer NOT NULL,
	`exit_threshold_bps_snapshot` integer NOT NULL,
	`threshold_policy_json_snapshot` text NOT NULL,
	`correct_count` integer,
	`total_count` integer,
	`accuracy_bps` integer,
	`passed` integer,
	`submitted_answers_json` text,
	`results_json` text,
	`evidence_status` text NOT NULL DEFAULT 'server_item_grading',
	`formal_mastery` integer NOT NULL DEFAULT false,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`submitted_at` integer,
	FOREIGN KEY (`program_id`) REFERENCES `specialization_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `specialization_assessments_attempt_ck` CHECK (`attempt_number` > 0),
	CONSTRAINT `specialization_assessments_question_count_ck` CHECK (`question_count` > 0),
	CONSTRAINT `specialization_assessments_status_ck` CHECK (`status` IN ('generated','submitted')),
	CONSTRAINT `specialization_assessments_submission_ck` CHECK (
		(`status`='generated' AND `correct_count` IS NULL AND `total_count` IS NULL AND `accuracy_bps` IS NULL AND `passed` IS NULL AND `submitted_answers_json` IS NULL AND `results_json` IS NULL AND `submitted_at` IS NULL)
		OR
		(`status`='submitted' AND `correct_count` BETWEEN 0 AND `total_count` AND `total_count`=`question_count` AND `accuracy_bps` BETWEEN 0 AND 10000 AND `passed`=CASE WHEN `accuracy_bps` > `exit_threshold_bps_snapshot` THEN 1 ELSE 0 END AND json_valid(`submitted_answers_json`) AND json_type(`submitted_answers_json`)='array' AND json_valid(`results_json`) AND json_type(`results_json`)='array' AND `submitted_at` IS NOT NULL)
	),
	CONSTRAINT `specialization_assessments_threshold_ck` CHECK (`exit_threshold_bps_snapshot` BETWEEN 7500 AND 8800),
	CONSTRAINT `specialization_assessments_threshold_json_ck` CHECK (json_valid(`threshold_policy_json_snapshot`) AND json_type(`threshold_policy_json_snapshot`)='object'),
	CONSTRAINT `specialization_assessments_evidence_ck` CHECK (`evidence_status`='server_item_grading'),
	CONSTRAINT `specialization_assessments_no_formal_mastery_ck` CHECK (`formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_assessments_program_attempt_uq` ON `specialization_assessments` (`program_id`,`attempt_number`);
--> statement-breakpoint
CREATE INDEX `specialization_assessments_session_created_idx` ON `specialization_assessments` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `specialization_assessments_single_submit`
BEFORE UPDATE ON `specialization_assessments`
WHEN OLD.`status`<>'generated' OR NEW.`status`<>'submitted'
BEGIN SELECT RAISE(ABORT,'specialization assessment allows one generated-to-submitted transition'); END;
--> statement-breakpoint
CREATE TRIGGER `specialization_assessments_no_delete`
BEFORE DELETE ON `specialization_assessments`
BEGIN SELECT RAISE(ABORT,'specialization assessments are append-only'); END;
--> statement-breakpoint

CREATE TABLE `specialization_assessment_items` (
	`id` text PRIMARY KEY NOT NULL,
	`assessment_id` text NOT NULL,
	`program_topic_id` text NOT NULL,
	`assessment_item_id` text NOT NULL,
	`item_order` integer NOT NULL,
	`question_type_snapshot` text NOT NULL,
	`max_points_x100_snapshot` integer NOT NULL,
	`prompt_snapshot` text NOT NULL,
	`options_snapshot_json` text,
	`response_schema_snapshot_json` text NOT NULL,
	`grading_spec_snapshot_json` text NOT NULL,
	`expected_answer_snapshot` text NOT NULL,
	`explanation_snapshot` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`assessment_id`) REFERENCES `specialization_assessments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_topic_id`) REFERENCES `specialization_program_topics`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`assessment_item_id`) REFERENCES `remediation_assessment_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `specialization_assessment_items_order_ck` CHECK (`item_order` > 0),
	CONSTRAINT `specialization_assessment_items_points_ck` CHECK (`max_points_x100_snapshot` > 0),
	CONSTRAINT `specialization_assessment_items_options_json_ck` CHECK (`options_snapshot_json` IS NULL OR (json_valid(`options_snapshot_json`) AND json_type(`options_snapshot_json`)='array')),
	CONSTRAINT `specialization_assessment_items_response_json_ck` CHECK (json_valid(`response_schema_snapshot_json`) AND json_type(`response_schema_snapshot_json`)='object'),
	CONSTRAINT `specialization_assessment_items_grading_json_ck` CHECK (json_valid(`grading_spec_snapshot_json`) AND json_type(`grading_spec_snapshot_json`)='object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_assessment_items_assessment_order_uq` ON `specialization_assessment_items` (`assessment_id`,`item_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `specialization_assessment_items_assessment_source_uq` ON `specialization_assessment_items` (`assessment_id`,`assessment_item_id`);
--> statement-breakpoint

CREATE TRIGGER `specialization_program_create_learning_round`
AFTER INSERT ON `specialization_programs`
WHEN NEW.`selected_path`='specialized_training'
BEGIN
	INSERT INTO `learning_rounds` (
		`id`,`session_id`,`profile_id`,`round_number`,`round_kind`,`grade`,`track`,`subject`,
		`region`,`paper_regime`,`grading_context_status`,`paper_id`,`analysis_id`,
		`title`,`status`,`summary_json`,`started_at`,`created_at`,`updated_at`
	)
	SELECT
		'round:specialization:' || NEW.`id`,NEW.`session_id`,NEW.`profile_id`,
		coalesce((SELECT max(`round_number`)+1 FROM `learning_rounds` WHERE `session_id`=NEW.`session_id`),1),
		'specialized_training',paper.`grade`,paper.`track`,paper.`subject`,paper.`region`,
		coalesce(paper.`paper_type`,'unknown'),
		CASE WHEN paper.`region` IS NULL OR trim(paper.`region`)='' THEN 'general_standard_fallback' ELSE 'local_context_pending_review' END,
		NEW.`source_paper_id`,NEW.`source_analysis_id`,'高三专项训练',
		CASE WHEN NEW.`status`='pending_content' THEN 'active' ELSE NEW.`status` END,
		json_object('source','specialization_program','entryScore',NEW.`entry_score_x100` / 100.0,'entryThreshold',NEW.`entry_threshold_x100` / 100.0,'exitThresholdPercent',NEW.`exit_threshold_bps` / 100.0,'exitRule','strictly_greater_than','thresholdAgentVersion',NEW.`threshold_agent_version`,'formalMastery',json('false')),
		NEW.`created_at`,NEW.`created_at`,NEW.`updated_at`
	FROM `paper_cases` paper WHERE paper.`id`=NEW.`source_paper_id`;
	UPDATE `specialization_programs` SET `learning_round_id`='round:specialization:' || NEW.`id` WHERE `id`=NEW.`id`;
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	VALUES ('round-event:specialization:' || NEW.`id` || ':created','round:specialization:' || NEW.`id`,NEW.`session_id`,1,'specialization.started','specialization_program',NEW.`id`,json_object('entryScore',NEW.`entry_score_x100` / 100.0,'entryThreshold',NEW.`entry_threshold_x100` / 100.0,'exitThresholdPercent',NEW.`exit_threshold_bps` / 100.0,'thresholdAgentVersion',NEW.`threshold_agent_version`,'formalMastery',json('false')),NEW.`created_at`);
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_assessment_submission_to_round`
AFTER UPDATE OF `status` ON `specialization_assessments`
WHEN OLD.`status`='generated' AND NEW.`status`='submitted'
BEGIN
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	SELECT 'round-event:specialization-assessment:' || NEW.`id`,program.`learning_round_id`,NEW.`session_id`,
		coalesce((SELECT max(`event_order`)+1 FROM `learning_round_events` WHERE `round_id`=program.`learning_round_id`),1),
		'specialization.assessed','specialization_assessment',NEW.`id`,
		json_object('correctCount',NEW.`correct_count`,'totalCount',NEW.`total_count`,'accuracyBps',NEW.`accuracy_bps`,'exitThresholdBps',NEW.`exit_threshold_bps_snapshot`,'passed',json(CASE WHEN NEW.`passed` THEN 'true' ELSE 'false' END),'formalMastery',json('false')),NEW.`submitted_at`
	FROM `specialization_programs` program WHERE program.`id`=NEW.`program_id`;
	UPDATE `specialization_programs`
	SET `status`=CASE WHEN NEW.`passed` THEN 'passed' ELSE 'needs_more_practice' END,`updated_at`=NEW.`submitted_at`,`version`=`version`+1
	WHERE `id`=NEW.`program_id`;
	UPDATE `learning_rounds`
	SET `status`=CASE WHEN NEW.`passed` THEN 'completed' ELSE 'active' END,
		`completed_at`=CASE WHEN NEW.`passed` THEN NEW.`submitted_at` ELSE NULL END,
		`summary_json`=json_object('source','specialization_assessment','correctRate',NEW.`accuracy_bps` / 100.0,'exitThresholdPercent',NEW.`exit_threshold_bps_snapshot` / 100.0,'correctCount',NEW.`correct_count`,'totalCount',NEW.`total_count`,'passed',json(CASE WHEN NEW.`passed` THEN 'true' ELSE 'false' END),'formalMastery',json('false')),
		`updated_at`=NEW.`submitted_at`
	WHERE `id`=(SELECT `learning_round_id` FROM `specialization_programs` WHERE `id`=NEW.`program_id`);
END;
