-- G1 mathematics is deliberately a candidate-preview workflow.  These rows
-- record self-reports and practice evidence; none of them may claim formal
-- mastery or become product-eligible without a separate human review.
CREATE TABLE `g1_math_programs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`profile_id` text,
	`route_id` text NOT NULL,
	`route_digest` text NOT NULL,
	`region` text NOT NULL,
	`exam_year` integer NOT NULL,
	`status` text NOT NULL DEFAULT 'inventory_ready',
	`current_mode` text,
	`exit_threshold_bps` integer NOT NULL DEFAULT 8000,
	`threshold_policy_json` text NOT NULL DEFAULT '{}',
	`threshold_agent_version` text NOT NULL,
	`threshold_evidence_round_count` integer NOT NULL DEFAULT 0,
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`version` integer NOT NULL DEFAULT 1,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT `g1_math_programs_route_digest_ck` CHECK (length(`route_digest`)=64 AND lower(`route_digest`)=`route_digest`),
	CONSTRAINT `g1_math_programs_year_ck` CHECK (`exam_year` BETWEEN 2020 AND 2100),
	CONSTRAINT `g1_math_programs_status_ck` CHECK (`status` IN ('inventory_ready','path_choice_ready','assessment_ready','pending_content','bridge_ready_candidate','g3_bridge_candidate','cancelled')),
	CONSTRAINT `g1_math_programs_mode_ck` CHECK (`current_mode` IS NULL OR `current_mode` IN ('continue_new','check_old')),
	CONSTRAINT `g1_math_programs_threshold_ck` CHECK (`exit_threshold_bps` BETWEEN 7500 AND 8800),
	CONSTRAINT `g1_math_programs_threshold_json_ck` CHECK (json_valid(`threshold_policy_json`) AND json_type(`threshold_policy_json`)='object'),
	CONSTRAINT `g1_math_programs_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `review_status`='pending_review' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0),
	CONSTRAINT `g1_math_programs_version_ck` CHECK (`version` > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_programs_scope_uq` ON `g1_math_programs` (`session_id`,`route_id`,`region`,`exam_year`);
--> statement-breakpoint
CREATE INDEX `g1_math_programs_session_updated_idx` ON `g1_math_programs` (`session_id`,`updated_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_inventory_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`session_id` text NOT NULL,
	`snapshot_version` integer NOT NULL,
	`states_json` text NOT NULL,
	`learned_count` integer NOT NULL,
	`not_learned_count` integer NOT NULL,
	`input_digest` text NOT NULL,
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_inventory_version_ck` CHECK (`snapshot_version` > 0),
	CONSTRAINT `g1_math_inventory_states_ck` CHECK (json_valid(`states_json`) AND json_type(`states_json`)='array' AND json_array_length(`states_json`)=14),
	CONSTRAINT `g1_math_inventory_counts_ck` CHECK (`learned_count` >= 0 AND `not_learned_count` >= 0 AND `learned_count` + `not_learned_count`=14),
	CONSTRAINT `g1_math_inventory_digest_ck` CHECK (length(`input_digest`)=64 AND lower(`input_digest`)=`input_digest`),
	CONSTRAINT `g1_math_inventory_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_inventory_program_version_uq` ON `g1_math_inventory_snapshots` (`program_id`,`snapshot_version`);
--> statement-breakpoint
CREATE INDEX `g1_math_inventory_session_created_idx` ON `g1_math_inventory_snapshots` (`session_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_node_progress` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`session_id` text NOT NULL,
	`node_id` text NOT NULL,
	`node_order` integer NOT NULL,
	`node_title` text NOT NULL,
	`self_reported_state` text NOT NULL,
	`progress_status` text NOT NULL,
	`last_cycle_id` text,
	`last_accuracy_bps` integer,
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_node_progress_order_ck` CHECK (`node_order` BETWEEN 1 AND 14),
	CONSTRAINT `g1_math_node_progress_self_report_ck` CHECK (`self_reported_state` IN ('learned','not_learned')),
	CONSTRAINT `g1_math_node_progress_status_ck` CHECK (`progress_status` IN ('self_reported_learned','needs_learning','candidate_practiced','candidate_checked','needs_explanation','pending_content')),
	CONSTRAINT `g1_math_node_progress_accuracy_ck` CHECK (`last_accuracy_bps` IS NULL OR `last_accuracy_bps` BETWEEN 0 AND 10000),
	CONSTRAINT `g1_math_node_progress_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_node_progress_program_node_uq` ON `g1_math_node_progress` (`program_id`,`node_id`);
--> statement-breakpoint
CREATE INDEX `g1_math_node_progress_session_status_idx` ON `g1_math_node_progress` (`session_id`,`progress_status`,`node_order`);
--> statement-breakpoint

CREATE TABLE `g1_math_path_cycles` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`session_id` text NOT NULL,
	`learning_round_id` text NOT NULL,
	`cycle_number` integer NOT NULL,
	`mode` text NOT NULL,
	`assessment_kind` text NOT NULL,
	`target_nodes_json` text NOT NULL,
	`status` text NOT NULL DEFAULT 'assessment_ready',
	`exit_threshold_bps` integer NOT NULL,
	`threshold_policy_json` text NOT NULL,
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	`completed_at` integer,
	`updated_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`learning_round_id`) REFERENCES `learning_rounds`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_path_cycles_number_ck` CHECK (`cycle_number` > 0),
	CONSTRAINT `g1_math_path_cycles_mode_ck` CHECK (`mode` IN ('continue_new','check_old')),
	CONSTRAINT `g1_math_path_cycles_kind_ck` CHECK (`assessment_kind` IN ('layered_practice','diagnostic_check')),
	CONSTRAINT `g1_math_path_cycles_targets_ck` CHECK (json_valid(`target_nodes_json`) AND json_type(`target_nodes_json`)='array' AND json_array_length(`target_nodes_json`) > 0),
	CONSTRAINT `g1_math_path_cycles_status_ck` CHECK (`status` IN ('assessment_ready','submitted_passed','needs_explanation','pending_content','bridge_ready_candidate')),
	CONSTRAINT `g1_math_path_cycles_threshold_ck` CHECK (`exit_threshold_bps` BETWEEN 7500 AND 8800),
	CONSTRAINT `g1_math_path_cycles_policy_ck` CHECK (json_valid(`threshold_policy_json`) AND json_type(`threshold_policy_json`)='object'),
	CONSTRAINT `g1_math_path_cycles_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_path_cycles_program_number_uq` ON `g1_math_path_cycles` (`program_id`,`cycle_number`);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_path_cycles_round_uq` ON `g1_math_path_cycles` (`learning_round_id`);
--> statement-breakpoint
CREATE INDEX `g1_math_path_cycles_session_created_idx` ON `g1_math_path_cycles` (`session_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_assessment_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`session_id` text NOT NULL,
	`route_digest` text NOT NULL,
	`assessment_kind` text NOT NULL,
	`items_json` text NOT NULL,
	`item_count` integer NOT NULL,
	`exit_threshold_bps` integer NOT NULL,
	`snapshot_digest` text NOT NULL,
	`grading_mode` text NOT NULL DEFAULT 'server_snapshot_exact_v1',
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `g1_math_path_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_assessment_route_digest_ck` CHECK (length(`route_digest`)=64 AND lower(`route_digest`)=`route_digest`),
	CONSTRAINT `g1_math_assessment_kind_ck` CHECK (`assessment_kind` IN ('layered_practice','diagnostic_check')),
	CONSTRAINT `g1_math_assessment_items_ck` CHECK (json_valid(`items_json`) AND json_type(`items_json`)='array' AND json_array_length(`items_json`)=`item_count` AND `item_count` > 0),
	CONSTRAINT `g1_math_assessment_threshold_ck` CHECK (`exit_threshold_bps` BETWEEN 7500 AND 8800),
	CONSTRAINT `g1_math_assessment_digest_ck` CHECK (length(`snapshot_digest`)=64 AND lower(`snapshot_digest`)=`snapshot_digest`),
	CONSTRAINT `g1_math_assessment_grading_ck` CHECK (`grading_mode`='server_snapshot_exact_v1'),
	CONSTRAINT `g1_math_assessment_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_assessment_cycle_uq` ON `g1_math_assessment_snapshots` (`cycle_id`);
--> statement-breakpoint
CREATE INDEX `g1_math_assessment_session_created_idx` ON `g1_math_assessment_snapshots` (`session_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_assessment_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`assessment_id` text NOT NULL,
	`program_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`session_id` text NOT NULL,
	`answers_json` text NOT NULL,
	`results_json` text NOT NULL,
	`correct_count` integer NOT NULL,
	`total_count` integer NOT NULL,
	`accuracy_bps` integer NOT NULL,
	`threshold_bps` integer NOT NULL,
	`passed` integer NOT NULL,
	`grading_mode` text NOT NULL DEFAULT 'server_snapshot_exact_v1',
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`assessment_id`) REFERENCES `g1_math_assessment_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `g1_math_path_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_submission_answers_ck` CHECK (json_valid(`answers_json`) AND json_type(`answers_json`)='array'),
	CONSTRAINT `g1_math_submission_results_ck` CHECK (json_valid(`results_json`) AND json_type(`results_json`)='array'),
	CONSTRAINT `g1_math_submission_counts_ck` CHECK (`total_count` > 0 AND `correct_count` BETWEEN 0 AND `total_count`),
	CONSTRAINT `g1_math_submission_accuracy_ck` CHECK (`accuracy_bps` BETWEEN 0 AND 10000 AND `accuracy_bps`=CAST(round(`correct_count` * 10000.0 / `total_count`) AS integer)),
	CONSTRAINT `g1_math_submission_threshold_ck` CHECK (`threshold_bps` BETWEEN 7500 AND 8800),
	CONSTRAINT `g1_math_submission_pass_ck` CHECK (`passed` IN (0,1) AND `passed`=CASE WHEN `correct_count` * 10000 > `total_count` * `threshold_bps` THEN 1 ELSE 0 END),
	CONSTRAINT `g1_math_submission_grading_ck` CHECK (`grading_mode`='server_snapshot_exact_v1'),
	CONSTRAINT `g1_math_submission_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `g1_math_submission_assessment_uq` ON `g1_math_assessment_submissions` (`assessment_id`);
--> statement-breakpoint
CREATE INDEX `g1_math_submission_session_created_idx` ON `g1_math_assessment_submissions` (`session_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`cycle_id` text,
	`session_id` text NOT NULL,
	`run_type` text NOT NULL,
	`agent_version` text NOT NULL,
	`status` text NOT NULL,
	`input_digest` text NOT NULL,
	`input_json` text NOT NULL,
	`result_json` text NOT NULL,
	`content_status` text NOT NULL DEFAULT 'candidate_preview',
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`completed_at` integer,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `g1_math_path_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_agent_runs_type_ck` CHECK (`run_type` IN ('inventory_analysis','path_selection','assessment_generation','assessment_grading','g3_bridge')),
	CONSTRAINT `g1_math_agent_runs_status_ck` CHECK (`status` IN ('succeeded','pending_content','failed')),
	CONSTRAINT `g1_math_agent_runs_digest_ck` CHECK (length(`input_digest`)=64 AND lower(`input_digest`)=`input_digest`),
	CONSTRAINT `g1_math_agent_runs_input_ck` CHECK (json_valid(`input_json`) AND json_type(`input_json`)='object'),
	CONSTRAINT `g1_math_agent_runs_result_ck` CHECK (json_valid(`result_json`) AND json_type(`result_json`)='object'),
	CONSTRAINT `g1_math_agent_runs_candidate_gate_ck` CHECK (`content_status`='candidate_preview' AND `review_status`='pending_review' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE INDEX `g1_math_agent_runs_session_created_idx` ON `g1_math_agent_runs` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `g1_math_agent_runs_program_type_idx` ON `g1_math_agent_runs` (`program_id`,`run_type`,`created_at`);
--> statement-breakpoint

CREATE TABLE `g1_math_content_gaps` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text NOT NULL,
	`cycle_id` text,
	`agent_run_id` text NOT NULL,
	`session_id` text NOT NULL,
	`node_id` text,
	`gap_type` text NOT NULL,
	`status` text NOT NULL DEFAULT 'open',
	`detail_json` text NOT NULL,
	`review_status` text NOT NULL DEFAULT 'pending_review',
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	FOREIGN KEY (`program_id`) REFERENCES `g1_math_programs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `g1_math_path_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_run_id`) REFERENCES `g1_math_agent_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `g1_math_content_gaps_type_ck` CHECK (`gap_type` IN ('node_not_found','training_content_missing','assessment_content_missing','route_snapshot_mismatch')),
	CONSTRAINT `g1_math_content_gaps_status_ck` CHECK (`status` IN ('open','resolved')),
	CONSTRAINT `g1_math_content_gaps_detail_ck` CHECK (json_valid(`detail_json`) AND json_type(`detail_json`)='object'),
	CONSTRAINT `g1_math_content_gaps_candidate_gate_ck` CHECK (`review_status`='pending_review' AND `human_review_required`=1 AND `product_eligible`=0 AND `formal_mastery`=0)
);
--> statement-breakpoint
CREATE INDEX `g1_math_content_gaps_session_status_idx` ON `g1_math_content_gaps` (`session_id`,`status`,`created_at`);
--> statement-breakpoint

-- Tenant consistency and immutable identities close cross-session references.
CREATE TRIGGER `g1_math_programs_tenant_insert`
BEFORE INSERT ON `g1_math_programs`
WHEN NEW.`profile_id` IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `profiles` WHERE `id`=NEW.`profile_id` AND `session_id`=NEW.`session_id`)
BEGIN SELECT RAISE(ABORT,'g1 math program ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_programs_identity_immutable`
BEFORE UPDATE OF `session_id`,`profile_id`,`route_id`,`route_digest`,`region`,`exam_year` ON `g1_math_programs`
WHEN NEW.`session_id`<>OLD.`session_id` OR NEW.`profile_id` IS NOT OLD.`profile_id` OR NEW.`route_id`<>OLD.`route_id` OR NEW.`route_digest`<>OLD.`route_digest` OR NEW.`region`<>OLD.`region` OR NEW.`exam_year`<>OLD.`exam_year`
BEGIN SELECT RAISE(ABORT,'g1 math program identity is immutable'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_inventory_tenant_insert`
BEFORE INSERT ON `g1_math_inventory_snapshots`
WHEN NOT EXISTS (SELECT 1 FROM `g1_math_programs` WHERE `id`=NEW.`program_id` AND `session_id`=NEW.`session_id`)
BEGIN SELECT RAISE(ABORT,'g1 math inventory ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_node_progress_tenant_insert`
BEFORE INSERT ON `g1_math_node_progress`
WHEN NOT EXISTS (SELECT 1 FROM `g1_math_programs` WHERE `id`=NEW.`program_id` AND `session_id`=NEW.`session_id`)
BEGIN SELECT RAISE(ABORT,'g1 math progress ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_cycles_tenant_insert`
BEFORE INSERT ON `g1_math_path_cycles`
WHEN NOT EXISTS (
	SELECT 1 FROM `g1_math_programs` program JOIN `learning_rounds` round ON round.`id`=NEW.`learning_round_id`
	WHERE program.`id`=NEW.`program_id` AND program.`session_id`=NEW.`session_id` AND round.`session_id`=NEW.`session_id`
)
BEGIN SELECT RAISE(ABORT,'g1 math cycle ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_assessments_tenant_insert`
BEFORE INSERT ON `g1_math_assessment_snapshots`
WHEN NOT EXISTS (
	SELECT 1 FROM `g1_math_path_cycles` cycle JOIN `g1_math_programs` program ON program.`id`=cycle.`program_id`
	WHERE cycle.`id`=NEW.`cycle_id` AND cycle.`program_id`=NEW.`program_id` AND cycle.`session_id`=NEW.`session_id` AND program.`session_id`=NEW.`session_id`
)
BEGIN SELECT RAISE(ABORT,'g1 math assessment ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_submissions_tenant_insert`
BEFORE INSERT ON `g1_math_assessment_submissions`
WHEN NOT EXISTS (
	SELECT 1 FROM `g1_math_assessment_snapshots` assessment
	WHERE assessment.`id`=NEW.`assessment_id` AND assessment.`program_id`=NEW.`program_id` AND assessment.`cycle_id`=NEW.`cycle_id` AND assessment.`session_id`=NEW.`session_id`
)
BEGIN SELECT RAISE(ABORT,'g1 math submission ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_agent_runs_tenant_insert`
BEFORE INSERT ON `g1_math_agent_runs`
WHEN NOT EXISTS (
	SELECT 1 FROM `g1_math_programs` program WHERE program.`id`=NEW.`program_id` AND program.`session_id`=NEW.`session_id`
	AND (NEW.`cycle_id` IS NULL OR EXISTS (SELECT 1 FROM `g1_math_path_cycles` cycle WHERE cycle.`id`=NEW.`cycle_id` AND cycle.`program_id`=NEW.`program_id` AND cycle.`session_id`=NEW.`session_id`))
)
BEGIN SELECT RAISE(ABORT,'g1 math agent run ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_content_gaps_tenant_insert`
BEFORE INSERT ON `g1_math_content_gaps`
WHEN NOT EXISTS (
	SELECT 1 FROM `g1_math_agent_runs` run WHERE run.`id`=NEW.`agent_run_id` AND run.`program_id`=NEW.`program_id` AND run.`session_id`=NEW.`session_id` AND run.`cycle_id` IS NEW.`cycle_id`
)
BEGIN SELECT RAISE(ABORT,'g1 math content gap ownership mismatch'); END;
--> statement-breakpoint

CREATE TRIGGER `g1_math_node_progress_identity_immutable`
BEFORE UPDATE OF `program_id`,`session_id`,`node_id`,`node_order`,`node_title` ON `g1_math_node_progress`
WHEN NEW.`program_id`<>OLD.`program_id` OR NEW.`session_id`<>OLD.`session_id` OR NEW.`node_id`<>OLD.`node_id` OR NEW.`node_order`<>OLD.`node_order` OR NEW.`node_title`<>OLD.`node_title`
BEGIN SELECT RAISE(ABORT,'g1 math progress identity is immutable'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_cycles_identity_immutable`
BEFORE UPDATE OF `program_id`,`session_id`,`learning_round_id`,`cycle_number`,`mode`,`assessment_kind`,`target_nodes_json`,`exit_threshold_bps`,`threshold_policy_json` ON `g1_math_path_cycles`
WHEN NEW.`program_id`<>OLD.`program_id` OR NEW.`session_id`<>OLD.`session_id` OR NEW.`learning_round_id`<>OLD.`learning_round_id` OR NEW.`cycle_number`<>OLD.`cycle_number` OR NEW.`mode`<>OLD.`mode` OR NEW.`assessment_kind`<>OLD.`assessment_kind` OR NEW.`target_nodes_json`<>OLD.`target_nodes_json` OR NEW.`exit_threshold_bps`<>OLD.`exit_threshold_bps` OR NEW.`threshold_policy_json`<>OLD.`threshold_policy_json`
BEGIN SELECT RAISE(ABORT,'g1 math cycle identity is immutable'); END;
--> statement-breakpoint

-- Evidence is append-only during normal operation, but verified session
-- erasure may still cascade after the owning app_sessions row disappears.
CREATE TRIGGER `g1_math_inventory_no_update` BEFORE UPDATE ON `g1_math_inventory_snapshots` BEGIN SELECT RAISE(ABORT,'g1 math inventory snapshots are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_inventory_no_delete` BEFORE DELETE ON `g1_math_inventory_snapshots` WHEN EXISTS (SELECT 1 FROM `app_sessions` WHERE `id`=OLD.`session_id`) BEGIN SELECT RAISE(ABORT,'g1 math inventory snapshots are append-only outside verified session erasure'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_assessments_no_update` BEFORE UPDATE ON `g1_math_assessment_snapshots` BEGIN SELECT RAISE(ABORT,'g1 math assessment snapshots are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_assessments_no_delete` BEFORE DELETE ON `g1_math_assessment_snapshots` WHEN EXISTS (SELECT 1 FROM `app_sessions` WHERE `id`=OLD.`session_id`) BEGIN SELECT RAISE(ABORT,'g1 math assessment snapshots are append-only outside verified session erasure'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_submissions_no_update` BEFORE UPDATE ON `g1_math_assessment_submissions` BEGIN SELECT RAISE(ABORT,'g1 math assessment submissions are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_submissions_no_delete` BEFORE DELETE ON `g1_math_assessment_submissions` WHEN EXISTS (SELECT 1 FROM `app_sessions` WHERE `id`=OLD.`session_id`) BEGIN SELECT RAISE(ABORT,'g1 math assessment submissions are append-only outside verified session erasure'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_agent_runs_no_update` BEFORE UPDATE ON `g1_math_agent_runs` BEGIN SELECT RAISE(ABORT,'g1 math agent runs are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_agent_runs_no_delete` BEFORE DELETE ON `g1_math_agent_runs` WHEN EXISTS (SELECT 1 FROM `app_sessions` WHERE `id`=OLD.`session_id`) BEGIN SELECT RAISE(ABORT,'g1 math agent runs are append-only outside verified session erasure'); END;
--> statement-breakpoint
CREATE TRIGGER `g1_math_content_gaps_identity_immutable`
BEFORE UPDATE OF `program_id`,`cycle_id`,`agent_run_id`,`session_id`,`node_id`,`gap_type` ON `g1_math_content_gaps`
WHEN NEW.`program_id`<>OLD.`program_id` OR NEW.`cycle_id` IS NOT OLD.`cycle_id` OR NEW.`agent_run_id`<>OLD.`agent_run_id` OR NEW.`session_id`<>OLD.`session_id` OR NEW.`node_id` IS NOT OLD.`node_id` OR NEW.`gap_type`<>OLD.`gap_type`
BEGIN SELECT RAISE(ABORT,'g1 math content gap identity is immutable'); END;
