-- Learning history is stored as round-sized packages. Existing remediation
-- cycles are backfilled and future cycles/submissions are captured by triggers,
-- so the archive does not depend on browser-local state.
UPDATE `profiles` SET `region`='全国通用' WHERE `region` IN ('全国卷','全国');
--> statement-breakpoint
CREATE TABLE `learning_rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`profile_id` text,
	`round_number` integer NOT NULL,
	`round_kind` text NOT NULL DEFAULT 'paper_loop',
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`region` text,
	`paper_regime` text,
	`grading_context_status` text NOT NULL DEFAULT 'general_standard_fallback',
	`paper_id` text,
	`analysis_id` text,
	`study_plan_id` text,
	`remediation_cycle_id` text,
	`title` text NOT NULL,
	`status` text NOT NULL DEFAULT 'active',
	`summary_json` text NOT NULL DEFAULT '{}',
	`started_at` integer NOT NULL DEFAULT (unixepoch()),
	`completed_at` integer,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`study_plan_id`) REFERENCES `study_plans`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`remediation_cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `learning_rounds_number_ck` CHECK (`round_number` > 0),
	CONSTRAINT `learning_rounds_kind_ck` CHECK (`round_kind` IN ('paper_loop','specialized_training','g1_new_learning','g1_mastery_check')),
	CONSTRAINT `learning_rounds_status_ck` CHECK (`status` IN ('active','assessment_ready','completed','follow_up_ready','cancelled')),
	CONSTRAINT `learning_rounds_summary_json_ck` CHECK (json_valid(`summary_json`) AND json_type(`summary_json`)='object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `learning_rounds_session_number_uq` ON `learning_rounds` (`session_id`,`round_number`);
--> statement-breakpoint
CREATE UNIQUE INDEX `learning_rounds_cycle_uq` ON `learning_rounds` (`remediation_cycle_id`);
--> statement-breakpoint
CREATE INDEX `learning_rounds_session_status_idx` ON `learning_rounds` (`session_id`,`status`,`started_at`);
--> statement-breakpoint
CREATE INDEX `learning_rounds_profile_created_idx` ON `learning_rounds` (`profile_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `learning_round_events` (
	`id` text PRIMARY KEY NOT NULL,
	`round_id` text NOT NULL,
	`session_id` text NOT NULL,
	`event_order` integer NOT NULL,
	`event_type` text NOT NULL,
	`resource_type` text NOT NULL,
	`resource_id` text,
	`payload_json` text NOT NULL DEFAULT '{}',
	`occurred_at` integer NOT NULL DEFAULT (unixepoch()),
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `learning_round_events_order_ck` CHECK (`event_order` > 0),
	CONSTRAINT `learning_round_events_payload_json_ck` CHECK (json_valid(`payload_json`) AND json_type(`payload_json`)='object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `learning_round_events_round_order_uq` ON `learning_round_events` (`round_id`,`event_order`);
--> statement-breakpoint
CREATE INDEX `learning_round_events_session_time_idx` ON `learning_round_events` (`session_id`,`occurred_at`);
--> statement-breakpoint
CREATE INDEX `learning_round_events_resource_idx` ON `learning_round_events` (`resource_type`,`resource_id`);
--> statement-breakpoint

CREATE TABLE `learner_growth_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`profile_id` text,
	`status` text NOT NULL DEFAULT 'demo_candidate',
	`agent_version` text NOT NULL,
	`analyzed_round_count` integer NOT NULL DEFAULT 0,
	`latest_round_id` text,
	`growth_path_json` text NOT NULL DEFAULT '[]',
	`next_steps_json` text NOT NULL DEFAULT '[]',
	`learning_style_json` text NOT NULL DEFAULT '{}',
	`threshold_policy_json` text NOT NULL DEFAULT '{}',
	`confidence_bps` integer NOT NULL DEFAULT 0,
	`disclaimer` text NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`latest_round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `learner_growth_profiles_status_ck` CHECK (`status` IN ('demo_candidate','human_review_required','approved')),
	CONSTRAINT `learner_growth_profiles_round_count_ck` CHECK (`analyzed_round_count` >= 0),
	CONSTRAINT `learner_growth_profiles_confidence_ck` CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	CONSTRAINT `learner_growth_profiles_path_json_ck` CHECK (json_valid(`growth_path_json`) AND json_type(`growth_path_json`)='array'),
	CONSTRAINT `learner_growth_profiles_steps_json_ck` CHECK (json_valid(`next_steps_json`) AND json_type(`next_steps_json`)='array'),
	CONSTRAINT `learner_growth_profiles_style_json_ck` CHECK (json_valid(`learning_style_json`) AND json_type(`learning_style_json`)='object'),
	CONSTRAINT `learner_growth_profiles_threshold_json_ck` CHECK (json_valid(`threshold_policy_json`) AND json_type(`threshold_policy_json`)='object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `learner_growth_profiles_session_uq` ON `learner_growth_profiles` (`session_id`);
--> statement-breakpoint
CREATE INDEX `learner_growth_profiles_status_idx` ON `learner_growth_profiles` (`status`,`updated_at`);
--> statement-breakpoint

CREATE TABLE `learner_growth_analysis_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`growth_profile_id` text NOT NULL,
	`input_through_round_id` text,
	`input_round_count` integer NOT NULL,
	`input_digest` text NOT NULL,
	`agent_version` text NOT NULL,
	`status` text NOT NULL DEFAULT 'succeeded',
	`result_json` text NOT NULL,
	`error_code` text,
	`human_review_status` text NOT NULL DEFAULT 'not_requested',
	`completed_at` integer,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`growth_profile_id`) REFERENCES `learner_growth_profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`input_through_round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `learner_growth_runs_round_count_ck` CHECK (`input_round_count` >= 0),
	CONSTRAINT `learner_growth_runs_status_ck` CHECK (`status` IN ('succeeded','failed','insufficient_evidence')),
	CONSTRAINT `learner_growth_runs_review_ck` CHECK (`human_review_status` IN ('not_requested','pending','approved','rejected')),
	CONSTRAINT `learner_growth_runs_result_json_ck` CHECK (json_valid(`result_json`) AND json_type(`result_json`)='object')
);
--> statement-breakpoint
CREATE INDEX `learner_growth_runs_session_created_idx` ON `learner_growth_analysis_runs` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `learner_growth_runs_profile_created_idx` ON `learner_growth_analysis_runs` (`growth_profile_id`,`created_at`);
--> statement-breakpoint

-- Backfill one package per existing remediation cycle. The per-session number
-- uses chronological order so it stays unique even when several plans each
-- started at their own cycle number 1.
INSERT INTO `learning_rounds` (
	`id`,`session_id`,`profile_id`,`round_number`,`round_kind`,`grade`,`track`,`subject`,
	`region`,`paper_regime`,`grading_context_status`,`paper_id`,`analysis_id`,
	`study_plan_id`,`remediation_cycle_id`,`title`,`status`,`summary_json`,
	`started_at`,`completed_at`,`created_at`,`updated_at`
)
SELECT
	'round:' || cycle.`id`, cycle.`session_id`, profile.`id`,
	(SELECT count(*) FROM `remediation_cycles` prior
	 WHERE prior.`session_id`=cycle.`session_id`
	   AND (prior.`created_at` < cycle.`created_at`
	        OR (prior.`created_at`=cycle.`created_at` AND prior.`id` <= cycle.`id`))),
	'paper_loop', paper.`grade`, paper.`track`, paper.`subject`, paper.`region`,
	coalesce(paper.`paper_type`,'unknown'),
	CASE WHEN paper.`region` IS NULL OR trim(paper.`region`)='' THEN 'general_standard_fallback' ELSE 'local_context_pending_review' END,
	cycle.`paper_id`, cycle.`analysis_id`, cycle.`study_plan_id`, cycle.`id`,
	'第 ' || cycle.`cycle_number` || ' 轮学习',
	CASE WHEN cycle.`status`='completed' THEN 'completed' WHEN cycle.`status`='comprehensive_ready' THEN 'assessment_ready' ELSE 'active' END,
	json_object('source','remediation_cycle_backfill','cycleNumber',cycle.`cycle_number`,'formalMastery',json('false')),
	cycle.`created_at`, cycle.`completed_at`, cycle.`created_at`, cycle.`updated_at`
FROM `remediation_cycles` cycle
JOIN `paper_cases` paper ON paper.`id`=cycle.`paper_id`
LEFT JOIN `profiles` profile ON profile.`session_id`=cycle.`session_id`;
--> statement-breakpoint
INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
SELECT 'round-event:' || cycle.`id` || ':created', 'round:' || cycle.`id`, cycle.`session_id`, 1,
	'round.started','remediation_cycle',cycle.`id`,json_object('cycleNumber',cycle.`cycle_number`),cycle.`created_at`
FROM `remediation_cycles` cycle;
--> statement-breakpoint

CREATE TRIGGER `learning_rounds_from_remediation_cycle_insert`
AFTER INSERT ON `remediation_cycles`
BEGIN
	INSERT INTO `learning_rounds` (
		`id`,`session_id`,`profile_id`,`round_number`,`round_kind`,`grade`,`track`,`subject`,
		`region`,`paper_regime`,`grading_context_status`,`paper_id`,`analysis_id`,
		`study_plan_id`,`remediation_cycle_id`,`title`,`status`,`summary_json`,
		`started_at`,`created_at`,`updated_at`
	)
	SELECT
		'round:' || NEW.`id`, NEW.`session_id`, profile.`id`,
		coalesce((SELECT max(`round_number`) + 1 FROM `learning_rounds` WHERE `session_id`=NEW.`session_id`),1),
		'paper_loop', paper.`grade`, paper.`track`, paper.`subject`, paper.`region`,
		coalesce(paper.`paper_type`,'unknown'),
		CASE WHEN paper.`region` IS NULL OR trim(paper.`region`)='' THEN 'general_standard_fallback' ELSE 'local_context_pending_review' END,
		NEW.`paper_id`, NEW.`analysis_id`, NEW.`study_plan_id`, NEW.`id`,
		'第 ' || NEW.`cycle_number` || ' 轮学习','active',
		json_object('source','remediation_cycle','cycleNumber',NEW.`cycle_number`,'formalMastery',json('false')),
		NEW.`created_at`,NEW.`created_at`,NEW.`updated_at`
	FROM `paper_cases` paper
	LEFT JOIN `profiles` profile ON profile.`session_id`=NEW.`session_id`
	WHERE paper.`id`=NEW.`paper_id`;
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	VALUES ('round-event:' || NEW.`id` || ':created','round:' || NEW.`id`,NEW.`session_id`,1,'round.started','remediation_cycle',NEW.`id`,json_object('cycleNumber',NEW.`cycle_number`),NEW.`created_at`);
END;
--> statement-breakpoint

CREATE TRIGGER `learning_round_events_from_target_attempt_insert`
AFTER INSERT ON `remediation_target_attempts`
BEGIN
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	SELECT 'round-event:attempt:' || NEW.`id`, round.`id`, NEW.`session_id`,
		coalesce((SELECT max(`event_order`) + 1 FROM `learning_round_events` WHERE `round_id`=round.`id`),1),
		'practice.submitted','remediation_target_attempt',NEW.`id`,
		json_object('targetId',NEW.`target_id`,'tier',NEW.`tier`,'isCorrect',json(CASE WHEN NEW.`is_correct` THEN 'true' ELSE 'false' END)),NEW.`created_at`
	FROM `learning_rounds` round WHERE round.`remediation_cycle_id`=NEW.`cycle_id`;
END;
--> statement-breakpoint

CREATE TRIGGER `learning_round_events_from_mock_submission_insert`
AFTER INSERT ON `remediation_mock_submissions`
BEGIN
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	SELECT 'round-event:mock:' || NEW.`id`, round.`id`, NEW.`session_id`,
		coalesce((SELECT max(`event_order`) + 1 FROM `learning_round_events` WHERE `round_id`=round.`id`),1),
		'assessment.submitted','remediation_mock_submission',NEW.`id`,
		json_object('scoreX100',NEW.`score_x100`,'correctCount',NEW.`correct_count`,'totalCount',NEW.`total_count`,'formalMastery',json('false')),NEW.`created_at`
	FROM `remediation_mock_exams` mock
	JOIN `learning_rounds` round ON round.`remediation_cycle_id`=mock.`cycle_id`
	WHERE mock.`id`=NEW.`mock_exam_id`;
	UPDATE `learning_rounds` SET `status`='assessment_ready',`updated_at`=NEW.`created_at`
	WHERE `id`=(SELECT round.`id` FROM `remediation_mock_exams` mock JOIN `learning_rounds` round ON round.`remediation_cycle_id`=mock.`cycle_id` WHERE mock.`id`=NEW.`mock_exam_id`);
END;
--> statement-breakpoint

CREATE TRIGGER `learning_round_events_from_full_exam_submission_insert`
AFTER INSERT ON `remediation_full_exam_submissions`
BEGIN
	INSERT INTO `learning_round_events` (`id`,`round_id`,`session_id`,`event_order`,`event_type`,`resource_type`,`resource_id`,`payload_json`,`occurred_at`)
	SELECT 'round-event:full-exam:' || NEW.`id`, round.`id`, NEW.`session_id`,
		coalesce((SELECT max(`event_order`) + 1 FROM `learning_round_events` WHERE `round_id`=round.`id`),1),
		'full_exam.submitted','remediation_full_exam_submission',NEW.`id`,
		json_object('earnedPointsX100',NEW.`earned_points_x100`,'maxPointsX100',NEW.`max_points_x100`,'scoreX100',NEW.`score_x100`,'correctCount',NEW.`correct_count`,'totalCount',NEW.`total_count`,'formalMastery',json('false')),NEW.`created_at`
	FROM `remediation_full_exams` exam
	JOIN `learning_rounds` round ON round.`remediation_cycle_id`=exam.`cycle_id`
	WHERE exam.`id`=NEW.`full_exam_id`;
	UPDATE `learning_rounds`
	SET `status`=CASE WHEN NEW.`all_correct` THEN 'completed' ELSE 'follow_up_ready' END,
		`completed_at`=NEW.`created_at`,
		`summary_json`=json_object('source','full_exam_submission','score',NEW.`earned_points_x100` / 100.0,'maxScore',NEW.`max_points_x100` / 100.0,'correctCount',NEW.`correct_count`,'totalCount',NEW.`total_count`,'formalMastery',json('false')),
		`updated_at`=NEW.`created_at`
	WHERE `id`=(SELECT round.`id` FROM `remediation_full_exams` exam JOIN `learning_rounds` round ON round.`remediation_cycle_id`=exam.`cycle_id` WHERE exam.`id`=NEW.`full_exam_id`);
END;
--> statement-breakpoint

-- Analysis runs are immutable evidence snapshots. A new run is appended when
-- recommendations are refreshed; only the current profile projection changes.
CREATE TRIGGER `learner_growth_analysis_runs_no_update`
BEFORE UPDATE ON `learner_growth_analysis_runs`
BEGIN SELECT RAISE(ABORT,'learner_growth_analysis_runs are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `learner_growth_analysis_runs_no_delete`
BEFORE DELETE ON `learner_growth_analysis_runs`
BEGIN SELECT RAISE(ABORT,'learner_growth_analysis_runs are append-only'); END;
