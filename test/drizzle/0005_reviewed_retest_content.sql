INSERT OR IGNORE INTO `questions` (
	`id`, `node_id`, `content_unit_id`, `kind`, `prompt`, `options_json`,
	`answer_rule_json`, `explanation`, `hints_json`, `evidence_type`,
	`review_status`, `version`
) VALUES (
	'q-gaokao-monotonicity-retest-v1',
	'node-h3-gaokao-function-property-v1',
	'unit-h3-gaokao-monotonicity-v1',
	'single_choice',
	'函数 f(x)=x²+4x+1 在下列哪个区间上严格单调递增？',
	'[{"id":"a","text":"(-∞,+∞)"},{"id":"b","text":"[-2,+∞)"},{"id":"c","text":"(-∞,-2]"},{"id":"d","text":"[-4,0]"}]',
	'{"type":"exact","answer":"b"}',
	'f(x)=(x+2)²-3，对称轴为 x=-2；抛物线开口向上，所以在 [-2,+∞) 上严格单调递增。',
	'["先把二次函数配方并确定对称轴。","比较各区间与对称轴 x=-2 的位置。"]',
	'independent_retest',
	'published',
	'q-gaokao-monotonicity-retest-v1'
);
