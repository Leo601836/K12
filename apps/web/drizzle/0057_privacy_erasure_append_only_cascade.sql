-- Keep student evidence immutable during normal application activity, while
-- allowing the database's ON DELETE CASCADE path to honour a verified
-- subject-erasure request. During a parent app_sessions deletion SQLite has
-- already removed the parent row when these child BEFORE DELETE triggers run;
-- direct child deletion while the owning session still exists remains blocked.
DROP TRIGGER IF EXISTS `learner_growth_analysis_runs_no_delete`;
--> statement-breakpoint
CREATE TRIGGER `learner_growth_analysis_runs_no_delete`
BEFORE DELETE ON `learner_growth_analysis_runs`
WHEN EXISTS (
	SELECT 1 FROM `app_sessions` session WHERE session.`id`=OLD.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'learner_growth_analysis_runs are append-only outside verified session erasure');
END;
--> statement-breakpoint

DROP TRIGGER IF EXISTS `specialization_assessments_no_delete`;
--> statement-breakpoint
CREATE TRIGGER `specialization_assessments_no_delete`
BEFORE DELETE ON `specialization_assessments`
WHEN EXISTS (
	SELECT 1 FROM `app_sessions` session WHERE session.`id`=OLD.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization assessments are append-only outside verified session erasure');
END;
--> statement-breakpoint

CREATE TRIGGER `specialization_topic_agent_runs_no_delete`
BEFORE DELETE ON `specialization_topic_agent_runs`
WHEN EXISTS (
	SELECT 1 FROM `app_sessions` session WHERE session.`id`=OLD.`session_id`
)
BEGIN
	SELECT RAISE(ABORT,'specialization topic agent runs are append-only outside verified session erasure');
END;
