-- The product owner has approved every contract-valid candidate for protected
-- internal preview. This is a separate approval plane: it never satisfies
-- academic, rights, formal scoring, product, catalog or public-launch gates.
-- Continuous scopes also cover future contract-valid candidates without an
-- artificial volume cap; rejected, quarantined and blocked records are never
-- eligible under the policy evaluator.
CREATE TABLE `internal_preview_approval_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`policy_version` text NOT NULL,
	`scope_key` text NOT NULL,
	`scope_title` text NOT NULL,
	`coverage_mode` text NOT NULL DEFAULT 'continuous_candidate_scope',
	`selector_json` text NOT NULL DEFAULT '{}',
	`eligible_statuses_json` text NOT NULL,
	`blocked_statuses_json` text NOT NULL,
	`contract_validation_required` integer NOT NULL DEFAULT 1,
	`owner_approval_only` integer NOT NULL DEFAULT 1,
	`human_review_required` integer NOT NULL DEFAULT 1,
	`product_eligible` integer NOT NULL DEFAULT 0,
	`formal_course` integer NOT NULL DEFAULT 0,
	`formal_mastery` integer NOT NULL DEFAULT 0,
	`formal_scoring` integer NOT NULL DEFAULT 0,
	`public_catalog_eligible` integer NOT NULL DEFAULT 0,
	`public_launch_approved` integer NOT NULL DEFAULT 0,
	`effective_at` integer NOT NULL,
	`created_at` integer NOT NULL DEFAULT (unixepoch()),
	CONSTRAINT `internal_preview_policy_version_ck` CHECK (length(trim(`policy_version`)) > 0),
	CONSTRAINT `internal_preview_policy_scope_ck` CHECK (`scope_key` IN (
		'g1_math_candidate_path',
		'g3_math_complete_candidate',
		'methodology_analysis_candidates',
		'methodology_teacher_inventory_candidates',
		'g3_nine_subject_knowledge_graph_candidates',
		'g3_math_remediation_demo_candidates',
		'specialization_content_candidates',
		'nationwide_grading_research_candidates',
		'grading_auxiliary_research_candidates'
	)),
	CONSTRAINT `internal_preview_policy_coverage_ck` CHECK (`coverage_mode`='continuous_candidate_scope'),
	CONSTRAINT `internal_preview_policy_json_ck` CHECK (
		json_valid(`selector_json`) AND json_type(`selector_json`)='object'
		AND json_valid(`eligible_statuses_json`) AND json_type(`eligible_statuses_json`)='array'
		AND json_array_length(`eligible_statuses_json`) > 0
		AND json_valid(`blocked_statuses_json`) AND json_type(`blocked_statuses_json`)='array'
		AND json_array_length(`blocked_statuses_json`) > 0
	),
	CONSTRAINT `internal_preview_policy_safety_ck` CHECK (
		`contract_validation_required`=1
		AND `owner_approval_only`=1
		AND `human_review_required`=1
		AND `product_eligible`=0
		AND `formal_course`=0
		AND `formal_mastery`=0
		AND `formal_scoring`=0
		AND `public_catalog_eligible`=0
		AND `public_launch_approved`=0
	),
	CONSTRAINT `internal_preview_policy_time_ck` CHECK (`effective_at` > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `internal_preview_policy_scope_version_uq`
ON `internal_preview_approval_policies` (`scope_key`,`policy_version`);
--> statement-breakpoint
CREATE INDEX `internal_preview_policy_scope_effective_idx`
ON `internal_preview_approval_policies` (`scope_key`,`effective_at`);
--> statement-breakpoint

CREATE TABLE `internal_preview_approval_events` (
	`id` text PRIMARY KEY NOT NULL,
	`policy_id` text NOT NULL,
	`decision` text NOT NULL,
	`actor_type` text NOT NULL DEFAULT 'product_owner',
	`actor_ref` text NOT NULL,
	`instruction_source` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`policy_id`) REFERENCES `internal_preview_approval_policies`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `internal_preview_event_decision_ck` CHECK (`decision` IN ('owner_approved_for_internal_preview','revoked')),
	CONSTRAINT `internal_preview_event_actor_ck` CHECK (`actor_type`='product_owner'),
	CONSTRAINT `internal_preview_event_source_ck` CHECK (length(trim(`actor_ref`)) > 0 AND length(trim(`instruction_source`)) > 0 AND length(trim(`reason`)) > 0),
	CONSTRAINT `internal_preview_event_time_ck` CHECK (`created_at` > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `internal_preview_event_policy_decision_time_uq`
ON `internal_preview_approval_events` (`policy_id`,`decision`,`created_at`);
--> statement-breakpoint
CREATE INDEX `internal_preview_event_policy_time_idx`
ON `internal_preview_approval_events` (`policy_id`,`created_at`);
--> statement-breakpoint

CREATE VIEW `internal_preview_current_owner_approvals` AS
SELECT
	policy.`id` AS `policy_id`,
	policy.`policy_version`,
	policy.`scope_key`,
	policy.`scope_title`,
	policy.`coverage_mode`,
	policy.`selector_json`,
	policy.`eligible_statuses_json`,
	policy.`blocked_statuses_json`,
	event.`decision`,
	event.`actor_ref`,
	event.`instruction_source`,
	event.`reason`,
	event.`created_at` AS `decided_at`,
	policy.`human_review_required`,
	policy.`product_eligible`,
	policy.`formal_course`,
	policy.`formal_mastery`,
	policy.`formal_scoring`,
	policy.`public_catalog_eligible`,
	policy.`public_launch_approved`
FROM `internal_preview_approval_policies` policy
JOIN `internal_preview_approval_events` event ON event.`policy_id`=policy.`id`
WHERE event.`id`=(
	SELECT event_latest.`id`
	FROM `internal_preview_approval_events` event_latest
	JOIN `internal_preview_approval_policies` policy_latest
		ON policy_latest.`id`=event_latest.`policy_id`
	WHERE policy_latest.`scope_key`=policy.`scope_key`
	ORDER BY policy_latest.`effective_at` DESC,
		event_latest.`created_at` DESC,
		event_latest.`id` DESC
	LIMIT 1
);
--> statement-breakpoint

CREATE TRIGGER `internal_preview_policy_no_update`
BEFORE UPDATE ON `internal_preview_approval_policies`
BEGIN SELECT RAISE(ABORT,'internal preview policies are append-only; create a new policy version'); END;
--> statement-breakpoint
CREATE TRIGGER `internal_preview_policy_no_delete`
BEFORE DELETE ON `internal_preview_approval_policies`
BEGIN SELECT RAISE(ABORT,'internal preview policies are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `internal_preview_event_approval_safety`
BEFORE INSERT ON `internal_preview_approval_events`
WHEN NEW.`decision`='owner_approved_for_internal_preview'
	AND NOT EXISTS (
		SELECT 1 FROM `internal_preview_approval_policies` policy
		WHERE policy.`id`=NEW.`policy_id`
			AND policy.`coverage_mode`='continuous_candidate_scope'
			AND policy.`contract_validation_required`=1
			AND policy.`owner_approval_only`=1
			AND policy.`human_review_required`=1
			AND policy.`product_eligible`=0
			AND policy.`formal_course`=0
			AND policy.`formal_mastery`=0
			AND policy.`formal_scoring`=0
			AND policy.`public_catalog_eligible`=0
			AND policy.`public_launch_approved`=0
	)
BEGIN SELECT RAISE(ABORT,'internal preview owner approval cannot satisfy formal or public gates'); END;
--> statement-breakpoint
CREATE TRIGGER `internal_preview_event_no_update`
BEFORE UPDATE ON `internal_preview_approval_events`
BEGIN SELECT RAISE(ABORT,'internal preview approval events are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `internal_preview_event_no_delete`
BEFORE DELETE ON `internal_preview_approval_events`
BEGIN SELECT RAISE(ABORT,'internal preview approval events are append-only'); END;
--> statement-breakpoint

INSERT INTO `internal_preview_approval_policies` (
	`id`,`policy_version`,`scope_key`,`scope_title`,`selector_json`,
	`eligible_statuses_json`,`blocked_statuses_json`,`effective_at`
) VALUES
('internal-preview-policy-g1-math-v1','owner-internal-preview-continuous-v1','g1_math_candidate_path','高一数学候选学习路线','{"domain":"g1_math","artifactKinds":["route","unit","original_practice"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-g3-complete-v1','owner-internal-preview-continuous-v1','g3_math_complete_candidate','高三数学完整效果候选','{"domain":"g3_math","artifactKinds":["knowledge_point","paper_structure","method_card"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-methodology-analysis-v1','owner-internal-preview-continuous-v1','methodology_analysis_candidates','方法论三 Agent 分析候选','{"domain":"methodology_analysis","artifactKinds":["agent_output","resolution","student_projection"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-methodology-inventory-v1','owner-internal-preview-continuous-v1','methodology_teacher_inventory_candidates','教师方法论资料清单候选','{"domain":"methodology_teacher_inventory","artifactKinds":["inventory_event","candidate_match"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-g3-graph-v1','owner-internal-preview-continuous-v1','g3_nine_subject_knowledge_graph_candidates','高三九科知识图谱候选','{"domain":"g3_knowledge_graph","artifactKinds":["node","edge","methodology_match"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-g3-remediation-v1','owner-internal-preview-continuous-v1','g3_math_remediation_demo_candidates','高三数学补弱演示候选','{"domain":"g3_math_remediation","artifactKinds":["method_card","practice","assessment"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-specialization-v1','owner-internal-preview-continuous-v1','specialization_content_candidates','专项训练内容缺口候选','{"domain":"specialization","artifactKinds":["candidate_brief","content_gap"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-grading-national-v1','owner-internal-preview-continuous-v1','nationwide_grading_research_candidates','全国评卷研究库存候选','{"domain":"grading_research","artifactKinds":["source_slot","research_candidate"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400),
('internal-preview-policy-grading-aux-v1','owner-internal-preview-continuous-v1','grading_auxiliary_research_candidates','地方评卷辅助资料候选','{"domain":"grading_auxiliary","artifactKinds":["reference_lead","regional_hypothesis"]}','["candidate_academic_review_required","human_review_required","pending_review","candidate_preview","internal_preview","candidate_pending_review","demo_only","platform_synthesis_draft"]','["rejected","rejected_lead","quarantined","blocked","rights_denied","privacy_blocked","removed","missing","not_publicly_available","unavailable"]',1787846400);
--> statement-breakpoint

INSERT INTO `internal_preview_approval_events` (
	`id`,`policy_id`,`decision`,`actor_ref`,`instruction_source`,`reason`,`created_at`
) VALUES
('internal-preview-approval-g1-math-v1','internal-preview-policy-g1-math-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-g3-complete-v1','internal-preview-policy-g3-complete-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-methodology-analysis-v1','internal-preview-policy-methodology-analysis-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-methodology-inventory-v1','internal-preview-policy-methodology-inventory-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-g3-graph-v1','internal-preview-policy-g3-graph-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-g3-remediation-v1','internal-preview-policy-g3-remediation-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-specialization-v1','internal-preview-policy-specialization-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-grading-national-v1','internal-preview-policy-grading-national-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400),
('internal-preview-approval-grading-aux-v1','internal-preview-policy-grading-aux-v1','owner_approved_for_internal_preview','product_owner:user','user_direct_2026-08-28','用户明确要求内部版本全部批准；仅批准内部预览。',1787846400);
