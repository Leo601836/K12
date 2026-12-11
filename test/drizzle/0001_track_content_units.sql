INSERT OR IGNORE INTO `content_units` (
	`id`, `node_id`, `title`, `unit_type`, `content_json`, `rubric_json`,
	`review_status`, `version`
) VALUES
(
	'unit-h3-qiangji-monotonicity-v1',
	'node-h3-qiangji-function-property-v1',
	'含参数函数单调性：从图像位置到必要充分性',
	'guided_lesson',
	'{"stages":["直觉","定义","例题","作业","方法","迁移"],"approvedContext":"参数 a 改变二次函数对称轴的位置；必须同时检查必要性、充分性与临界值。"}',
	'{"required":["结构转化","必要性","充分性","临界值"]}',
	'published',
	'math-monotonicity-qiangji-v1'
),
(
	'unit-h1-competition-monotonicity-v1',
	'node-h1-competition-definition-v1',
	'严格单调性：从量词语言到定义证明',
	'guided_lesson',
	'{"stages":["直觉","定义","例题","作业","方法","迁移"],"approvedContext":"严格单调性证明必须明确同一区间、任取两点、自变量先后与函数值严格关系。"}',
	'{"required":["同一区间","任取两点","前提方向","严格关系","结论范围"]}',
	'published',
	'math-monotonicity-competition-v1'
);
