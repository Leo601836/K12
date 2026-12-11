-- Independent foreign keys prove that each referenced row exists, but do not
-- prove that every row belongs to the same student and specialization program.
-- These guards close that cross-session/cross-program isolation gap.
CREATE TRIGGER `specialization_programs_tenant_insert`
BEFORE INSERT ON `specialization_programs`
WHEN NOT EXISTS (
	SELECT 1
	FROM `paper_cases` paper
	JOIN `paper_analyses` analysis
	  ON analysis.`id`=NEW.`source_analysis_id`
	 AND analysis.`paper_id`=paper.`id`
	 AND analysis.`session_id`=paper.`session_id`
	WHERE paper.`id`=NEW.`source_paper_id`
	  AND paper.`session_id`=NEW.`session_id`
	  AND (
		NEW.`profile_id` IS NULL OR EXISTS (
			SELECT 1 FROM `profiles` profile
			WHERE profile.`id`=NEW.`profile_id`
			  AND profile.`session_id`=NEW.`session_id`
		)
	  )
	  AND (
		NEW.`source_round_id` IS NULL OR EXISTS (
			SELECT 1 FROM `learning_rounds` round
			WHERE round.`id`=NEW.`source_round_id`
			  AND round.`session_id`=NEW.`session_id`
		)
	  )
)
BEGIN
	SELECT RAISE(ABORT,'specialization program ownership mismatch');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_programs_tenant_identity_immutable`
BEFORE UPDATE OF `session_id`,`profile_id`,`source_paper_id`,`source_analysis_id`,`source_round_id`
ON `specialization_programs`
WHEN NEW.`session_id`<>OLD.`session_id`
	OR NEW.`profile_id` IS NOT OLD.`profile_id`
	OR NEW.`source_paper_id`<>OLD.`source_paper_id`
	OR NEW.`source_analysis_id`<>OLD.`source_analysis_id`
	OR NEW.`source_round_id` IS NOT OLD.`source_round_id`
BEGIN
	SELECT RAISE(ABORT,'specialization program ownership is immutable');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_topic_agent_runs_tenant_insert`
BEFORE INSERT ON `specialization_topic_agent_runs`
WHEN NOT EXISTS (
	SELECT 1
	FROM `specialization_programs` program
	WHERE program.`id`=NEW.`program_id`
	  AND program.`session_id`=NEW.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization topic agent run ownership mismatch');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_content_gaps_tenant_insert`
BEFORE INSERT ON `specialization_content_gaps`
WHEN NOT EXISTS (
	SELECT 1
	FROM `specialization_programs` program
	JOIN `specialization_program_topics` topic
	  ON topic.`id`=NEW.`program_topic_id`
	 AND topic.`program_id`=program.`id`
	JOIN `specialization_topic_agent_runs` run
	  ON run.`id`=NEW.`agent_run_id`
	 AND run.`program_id`=program.`id`
	 AND run.`session_id`=program.`session_id`
	WHERE program.`id`=NEW.`program_id`
	  AND program.`session_id`=NEW.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization content gap ownership mismatch');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_content_gaps_tenant_update`
BEFORE UPDATE OF `session_id`,`program_id`,`program_topic_id`,`agent_run_id`
ON `specialization_content_gaps`
WHEN NEW.`session_id`<>OLD.`session_id`
	OR NEW.`program_id`<>OLD.`program_id`
	OR NEW.`program_topic_id`<>OLD.`program_topic_id`
	OR NEW.`agent_run_id`<>OLD.`agent_run_id`
BEGIN
	SELECT RAISE(ABORT,'specialization content gap ownership is immutable');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_assessments_tenant_insert`
BEFORE INSERT ON `specialization_assessments`
WHEN NOT EXISTS (
	SELECT 1 FROM `specialization_programs` program
	WHERE program.`id`=NEW.`program_id`
	  AND program.`session_id`=NEW.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization assessment ownership mismatch');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_assessments_tenant_identity_immutable`
BEFORE UPDATE OF `program_id`,`session_id` ON `specialization_assessments`
WHEN NEW.`program_id`<>OLD.`program_id` OR NEW.`session_id`<>OLD.`session_id`
BEGIN
	SELECT RAISE(ABORT,'specialization assessment ownership is immutable');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_assessment_items_program_insert`
BEFORE INSERT ON `specialization_assessment_items`
WHEN NOT EXISTS (
	SELECT 1
	FROM `specialization_assessments` assessment
	JOIN `specialization_program_topics` topic
	  ON topic.`id`=NEW.`program_topic_id`
	JOIN `specialization_programs` program
	  ON program.`id`=assessment.`program_id`
	 AND program.`id`=topic.`program_id`
	 AND program.`session_id`=assessment.`session_id`
	WHERE assessment.`id`=NEW.`assessment_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization assessment item program mismatch');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_assessment_items_identity_immutable`
BEFORE UPDATE OF `assessment_id`,`program_topic_id` ON `specialization_assessment_items`
WHEN NEW.`assessment_id`<>OLD.`assessment_id`
	OR NEW.`program_topic_id`<>OLD.`program_topic_id`
BEGIN
	SELECT RAISE(ABORT,'specialization assessment item ownership is immutable');
END;
