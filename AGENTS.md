## Imported Claude Cowork project instructions

Build an AI education website to make student understand what knowledge they have not mastered and improve their study and achievements, especially for Chinese senior high school students and for Gaokao

## User-directed methodology data rules

- A teacher or account name explicitly supplied by the user is a `highest` priority discovery and review target. Preserve the exact supplied name and record the instruction source and time.
- When several public accounts are plausible matches for the same supplied name and subject, select the subject-compatible senior-high-school teaching account with the largest publicly observable follower count as the primary account. Record every compared candidate, follower count or `unavailable`, observation time, source URL, and selection or rejection reason. A larger account must not win when public evidence shows a wrong person, wrong subject/stage, unrelated content, or a reupload/materials account. Follower count is an identity-disambiguation heuristic only, never a content-quality grade or recommendation approval.
- For every explicitly supplied teacher, collect all publicly enumerable senior-high-school teaching videos from the latest ten-year window. Do not use high/medium quality grading as an acquisition filter; every in-scope video and the teacher directive remain `highest` acquisition priority.
- Keep account-scope inventory events distinct from globally unique platform content IDs, and report cross-account duplicates explicitly. Clearly out-of-scope items belong in a row-level exclusion ledger; uncertain items stay `pending_classification` so quality judgment cannot silently drop possible high-school teaching videos.
- Acquisition priority never bypasses identity disambiguation, rights/privacy limits, platform access restrictions, or human academic approval. Collected links remain `pending_review` until separately approved for recommendation.
- Apply the same ten-year, no-quality-grading, `highest` acquisition policy to every teacher or account the user supplies in the future.
- Within the same knowledge point, assign a higher recency rank to the newer publication year and date. Keep acquisition priority separate from recency rank and recommendation status.
- Teacher methodology content in this workflow belongs to the `gaokao` track. Add evidence-backed grade-stage labels (`g1`, `g2`, `g3`, `all`, or `unknown`) and revision-round labels (`daily`, `first_round`, `second_round`, `third_round`, `sprint`, or `unknown`). Keep `unknown` when public evidence is insufficient.
- Every completed task must report the task scope, actions, additions/updates, validation results, unresolved gaps, and files changed.
- At important update checkpoints, update the necessary source-of-truth files such as data registries, reports, README, and HANDOFF, and explicitly tell the user what was updated. The user may also request these updates at any time.
- Follow `docs/USER_PRIORITY_TEACHER_POLICY.md` for the canonical data contract and audit rules.
