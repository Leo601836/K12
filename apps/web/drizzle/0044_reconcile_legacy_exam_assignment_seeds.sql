-- Reconcile the 31 historical 2023 seed rows introduced by 0021.
-- The append-only registry import is the source of truth for the current
-- projection. These coarse three-subject bundle rows are superseded by the
-- row-level mappings in data/foundation/mappings/gaokao-paper-assignments.jsonl.
DELETE FROM `exam_paper_assignments`
WHERE `exam_year` = 2023
  AND `subject` = 'chinese_math_foreign_language'
  AND `source_document_id` = 'source-gaokao-paper-system-2023'
  AND `verification_status` = 'verified_official_snapshot';
