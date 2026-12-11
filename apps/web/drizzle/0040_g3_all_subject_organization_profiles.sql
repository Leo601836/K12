ALTER TABLE `knowledge_graph_releases`
ADD COLUMN `organization_profile` text NOT NULL DEFAULT 'legacy_two_subject_v1'
CHECK (length(trim(`organization_profile`)) > 0);
--> statement-breakpoint

ALTER TABLE `knowledge_graph_releases`
ADD COLUMN `organization_label` text NOT NULL DEFAULT '按学科知识结构与考试任务组织'
CHECK (length(trim(`organization_label`)) > 0);
--> statement-breakpoint

UPDATE `knowledge_graph_releases`
SET
  `organization_profile` = CASE `subject`
    WHEN 'math' THEN 'knowledge_first_with_question_type_tags'
    WHEN 'chinese' THEN 'question_task_first'
    ELSE `organization_profile`
  END,
  `organization_label` = CASE `subject`
    WHEN 'math' THEN '知识点为主，结合题型与参数变化'
    WHEN 'chinese' THEN '试卷题目任务为主，结合文本证据与表达'
    ELSE `organization_label`
  END
WHERE `grade` = 'g3' AND `track` = 'gaokao';

