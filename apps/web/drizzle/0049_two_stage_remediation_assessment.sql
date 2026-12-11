ALTER TABLE `remediation_cycles`
ADD COLUMN `assessment_stage` text DEFAULT 'not_ready' NOT NULL
CHECK (`assessment_stage` IN ('not_ready','targeted_ready','targeted_generated','full_generated','finished'));
--> statement-breakpoint
UPDATE `remediation_cycles`
SET `assessment_stage`=CASE
	WHEN `status`='completed' THEN 'finished'
	WHEN `status`='comprehensive_ready' THEN 'targeted_ready'
	ELSE 'not_ready'
END;
--> statement-breakpoint
ALTER TABLE `remediation_targets`
ADD COLUMN `source_type` text DEFAULT 'analysis_finding' NOT NULL
CHECK (`source_type` IN ('analysis_finding','full_exam_result'));
--> statement-breakpoint
ALTER TABLE `remediation_mock_exams`
ADD COLUMN `exam_kind` text DEFAULT 'legacy_comprehensive' NOT NULL
CHECK (`exam_kind` IN ('legacy_comprehensive','targeted_comprehensive'));
--> statement-breakpoint
ALTER TABLE `remediation_mock_exams`
ADD COLUMN `format_version` integer DEFAULT 1 NOT NULL
CHECK (`format_version` > 0);
--> statement-breakpoint
ALTER TABLE `remediation_mock_exams`
ADD COLUMN `total_points_x100` integer
CHECK (`total_points_x100` IS NULL OR `total_points_x100` > 0);
--> statement-breakpoint
ALTER TABLE `remediation_assessment_items`
ADD COLUMN `question_type` text DEFAULT 'single_choice' NOT NULL
CHECK (`question_type` IN ('single_choice','multiple_choice','fill_blank','solution'));
--> statement-breakpoint
ALTER TABLE `remediation_assessment_items`
ADD COLUMN `module` text DEFAULT '薄弱点综合' NOT NULL;
--> statement-breakpoint
ALTER TABLE `remediation_assessment_items`
ADD COLUMN `max_points_x100` integer DEFAULT 500 NOT NULL
CHECK (`max_points_x100` > 0);
--> statement-breakpoint
ALTER TABLE `remediation_assessment_items`
ADD COLUMN `response_schema_json` text DEFAULT '{"kind":"single_choice"}' NOT NULL
CHECK (json_valid(`response_schema_json`) AND json_type(`response_schema_json`)='object');
--> statement-breakpoint
ALTER TABLE `remediation_assessment_items`
ADD COLUMN `grading_spec_json` text DEFAULT '{}' NOT NULL
CHECK (json_valid(`grading_spec_json`) AND json_type(`grading_spec_json`)='object');
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
ADD COLUMN `question_type_snapshot` text DEFAULT 'single_choice' NOT NULL
CHECK (`question_type_snapshot` IN ('single_choice','multiple_choice','fill_blank','solution'));
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
ADD COLUMN `module_snapshot` text DEFAULT '薄弱点综合' NOT NULL;
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
ADD COLUMN `max_points_x100_snapshot` integer DEFAULT 500 NOT NULL
CHECK (`max_points_x100_snapshot` > 0);
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
ADD COLUMN `response_schema_snapshot_json` text DEFAULT '{"kind":"single_choice"}' NOT NULL
CHECK (json_valid(`response_schema_snapshot_json`) AND json_type(`response_schema_snapshot_json`)='object');
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
ADD COLUMN `grading_spec_snapshot_json` text DEFAULT '{}' NOT NULL
CHECK (json_valid(`grading_spec_snapshot_json`) AND json_type(`grading_spec_snapshot_json`)='object');
--> statement-breakpoint
ALTER TABLE `remediation_mock_submissions`
ADD COLUMN `earned_points_x100` integer
CHECK (`earned_points_x100` IS NULL OR `earned_points_x100` >= 0);
--> statement-breakpoint
ALTER TABLE `remediation_mock_submissions`
ADD COLUMN `max_points_x100` integer
CHECK (`max_points_x100` IS NULL OR `max_points_x100` > 0);
--> statement-breakpoint

CREATE TABLE `remediation_full_exam_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`region` text NOT NULL,
	`exam_year` integer NOT NULL,
	`paper_variant` text NOT NULL,
	`title` text NOT NULL,
	`duration_minutes` integer NOT NULL CHECK (`duration_minutes` > 0),
	`total_points_x100` integer NOT NULL CHECK (`total_points_x100` = 15000),
	`question_count` integer NOT NULL CHECK (`question_count` = 19),
	`section_blueprint_json` text NOT NULL CHECK (json_valid(`section_blueprint_json`) AND json_type(`section_blueprint_json`)='array'),
	`source_kind` text DEFAULT 'platform_synthesis_draft' NOT NULL CHECK (`source_kind`='platform_synthesis_draft'),
	`release_status` text DEFAULT 'demo_only' NOT NULL CHECK (`release_status`='demo_only'),
	`usage_scope` text DEFAULT 'remediation_demo_full_exam' NOT NULL CHECK (`usage_scope`='remediation_demo_full_exam'),
	`disclaimer` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CHECK (`grade`='高三' AND `track`='gaokao' AND `subject`='math' AND `region`='河南' AND `exam_year`=2026 AND `paper_variant`='全国一卷')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_templates_slug_uq` ON `remediation_full_exam_templates` (`slug`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_templates_id_version_uq` ON `remediation_full_exam_templates` (`id`,`version`);
--> statement-breakpoint
CREATE INDEX `remediation_full_exam_templates_scope_idx` ON `remediation_full_exam_templates` (`grade`,`track`,`subject`,`region`,`exam_year`,`release_status`);
--> statement-breakpoint

CREATE TABLE `remediation_full_exam_bank_items` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`template_version` integer NOT NULL CHECK (`template_version` > 0),
	`content_card_id` text NOT NULL,
	`content_card_version` integer NOT NULL CHECK (`content_card_version` > 0),
	`slot_number` integer NOT NULL CHECK (`slot_number` BETWEEN 1 AND 19),
	`variant_key` text NOT NULL,
	`section_key` text NOT NULL CHECK (`section_key` IN ('single_choice','multiple_choice','fill_blank','solution')),
	`question_type` text NOT NULL CHECK (`question_type` IN ('single_choice','multiple_choice','fill_blank','solution')),
	`module` text NOT NULL,
	`max_points_x100` integer NOT NULL CHECK (`max_points_x100` > 0),
	`prompt_text` text NOT NULL,
	`options_json` text CHECK (`options_json` IS NULL OR (json_valid(`options_json`) AND json_type(`options_json`)='array')),
	`response_schema_json` text NOT NULL CHECK (json_valid(`response_schema_json`) AND json_type(`response_schema_json`)='object'),
	`grading_spec_json` text NOT NULL CHECK (json_valid(`grading_spec_json`) AND json_type(`grading_spec_json`)='object'),
	`expected_answer` text NOT NULL,
	`explanation` text NOT NULL,
	`source_kind` text DEFAULT 'platform_synthesis_draft' NOT NULL CHECK (`source_kind`='platform_synthesis_draft'),
	`release_status` text DEFAULT 'demo_only' NOT NULL CHECK (`release_status`='demo_only'),
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `remediation_full_exam_templates`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`template_id`,`template_version`) REFERENCES `remediation_full_exam_templates`(`id`,`version`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_card_id`,`content_card_version`) REFERENCES `remediation_content_cards`(`id`,`version`) ON UPDATE no action ON DELETE restrict,
	CHECK (`section_key`=`question_type`),
	CHECK ((`question_type` IN ('single_choice','multiple_choice') AND `options_json` IS NOT NULL) OR (`question_type` IN ('fill_blank','solution') AND `options_json` IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_bank_slot_variant_uq` ON `remediation_full_exam_bank_items` (`template_id`,`template_version`,`slot_number`,`variant_key`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_bank_id_version_uq` ON `remediation_full_exam_bank_items` (`id`,`version`);
--> statement-breakpoint
CREATE INDEX `remediation_full_exam_bank_pool_idx` ON `remediation_full_exam_bank_items` (`template_id`,`template_version`,`slot_number`,`release_status`);
--> statement-breakpoint

CREATE TABLE `remediation_full_exams` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`source_mock_exam_id` text NOT NULL,
	`template_id` text NOT NULL,
	`template_version` integer NOT NULL CHECK (`template_version` > 0),
	`title` text NOT NULL,
	`disclaimer` text NOT NULL,
	`random_seed` text NOT NULL,
	`duration_minutes` integer NOT NULL CHECK (`duration_minutes` > 0),
	`total_points_x100` integer NOT NULL CHECK (`total_points_x100` = 15000),
	`question_count` integer NOT NULL CHECK (`question_count` = 19),
	`status` text DEFAULT 'generated' NOT NULL CHECK (`status` IN ('generated','submitted')),
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_mock_exam_id`) REFERENCES `remediation_mock_exams`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`template_id`) REFERENCES `remediation_full_exam_templates`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`template_id`,`template_version`) REFERENCES `remediation_full_exam_templates`(`id`,`version`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exams_source_mock_uq` ON `remediation_full_exams` (`source_mock_exam_id`);
--> statement-breakpoint
CREATE INDEX `remediation_full_exams_session_status_idx` ON `remediation_full_exams` (`session_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `remediation_full_exams_cycle_idx` ON `remediation_full_exams` (`cycle_id`,`created_at`);
--> statement-breakpoint

CREATE TABLE `remediation_full_exam_items` (
	`id` text PRIMARY KEY NOT NULL,
	`full_exam_id` text NOT NULL,
	`bank_item_id` text NOT NULL,
	`bank_item_version` integer NOT NULL CHECK (`bank_item_version` > 0),
	`content_card_id` text NOT NULL,
	`content_card_version` integer NOT NULL CHECK (`content_card_version` > 0),
	`item_order` integer NOT NULL CHECK (`item_order` BETWEEN 1 AND 19),
	`question_number` integer NOT NULL CHECK (`question_number` BETWEEN 1 AND 19),
	`section_key` text NOT NULL CHECK (`section_key` IN ('single_choice','multiple_choice','fill_blank','solution')),
	`question_type` text NOT NULL CHECK (`question_type` IN ('single_choice','multiple_choice','fill_blank','solution')),
	`module` text NOT NULL,
	`max_points_x100` integer NOT NULL CHECK (`max_points_x100` > 0),
	`prompt_snapshot` text NOT NULL,
	`options_snapshot_json` text CHECK (`options_snapshot_json` IS NULL OR (json_valid(`options_snapshot_json`) AND json_type(`options_snapshot_json`)='array')),
	`response_schema_snapshot_json` text NOT NULL CHECK (json_valid(`response_schema_snapshot_json`) AND json_type(`response_schema_snapshot_json`)='object'),
	`grading_spec_snapshot_json` text NOT NULL CHECK (json_valid(`grading_spec_snapshot_json`) AND json_type(`grading_spec_snapshot_json`)='object'),
	`expected_answer_snapshot` text NOT NULL,
	`explanation_snapshot` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`full_exam_id`) REFERENCES `remediation_full_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bank_item_id`) REFERENCES `remediation_full_exam_bank_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`bank_item_id`,`bank_item_version`) REFERENCES `remediation_full_exam_bank_items`(`id`,`version`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_card_id`,`content_card_version`) REFERENCES `remediation_content_cards`(`id`,`version`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_items_exam_order_uq` ON `remediation_full_exam_items` (`full_exam_id`,`item_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_items_exam_question_uq` ON `remediation_full_exam_items` (`full_exam_id`,`question_number`);
--> statement-breakpoint

CREATE TABLE `remediation_full_exam_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`full_exam_id` text NOT NULL,
	`submitted_answers_json` text NOT NULL CHECK (json_valid(`submitted_answers_json`) AND json_type(`submitted_answers_json`)='array'),
	`results_json` text NOT NULL CHECK (json_valid(`results_json`) AND json_type(`results_json`)='array'),
	`earned_points_x100` integer NOT NULL CHECK (`earned_points_x100` >= 0),
	`max_points_x100` integer NOT NULL CHECK (`max_points_x100` = 15000),
	`score_x100` integer NOT NULL CHECK (`score_x100` BETWEEN 0 AND 10000),
	`correct_count` integer NOT NULL CHECK (`correct_count` >= 0),
	`total_count` integer NOT NULL CHECK (`total_count` = 19),
	`all_correct` integer NOT NULL CHECK (`all_correct` IN (0,1)),
	`formal_mastery` integer DEFAULT false NOT NULL CHECK (`formal_mastery`=false),
	`next_cycle_id` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`full_exam_id`) REFERENCES `remediation_full_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`next_cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE set null,
	CHECK (`earned_points_x100` <= `max_points_x100`),
	CHECK (`correct_count` <= `total_count`),
	CHECK ((`all_correct`=1 AND `correct_count`=`total_count` AND `earned_points_x100`=`max_points_x100` AND `next_cycle_id` IS NULL) OR (`all_correct`=0 AND (`correct_count`<`total_count` OR `earned_points_x100`<`max_points_x100`)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_full_exam_submissions_exam_uq` ON `remediation_full_exam_submissions` (`full_exam_id`);
--> statement-breakpoint
CREATE INDEX `remediation_full_exam_submissions_session_idx` ON `remediation_full_exam_submissions` (`session_id`,`created_at`);
--> statement-breakpoint

CREATE TRIGGER `remediation_full_exam_templates_no_update`
BEFORE UPDATE ON `remediation_full_exam_templates`
BEGIN SELECT RAISE(ABORT,'remediation full exam templates are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_full_exam_templates_no_delete`
BEFORE DELETE ON `remediation_full_exam_templates`
BEGIN SELECT RAISE(ABORT,'remediation full exam templates are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_full_exam_bank_items_no_update`
BEFORE UPDATE ON `remediation_full_exam_bank_items`
BEGIN SELECT RAISE(ABORT,'remediation full exam bank items are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_full_exam_bank_items_no_delete`
BEFORE DELETE ON `remediation_full_exam_bank_items`
BEGIN SELECT RAISE(ABORT,'remediation full exam bank items are append-only'); END;
--> statement-breakpoint

INSERT INTO `remediation_full_exam_templates` (
	`id`,`slug`,`grade`,`track`,`subject`,`region`,`exam_year`,`paper_variant`,
	`title`,`duration_minutes`,`total_points_x100`,`question_count`,
	`section_blueprint_json`,`source_kind`,`release_status`,`usage_scope`,
	`disclaimer`,`version`
) VALUES (
	'full-template-g3-math-henan-2026-v1',
	'g3-math-henan-2026-national-i-demo-v1',
	'高三','gaokao','math','河南',2026,'全国一卷',
	'2026 河南高三数学 150 分完整演示卷',120,15000,19,
	'[{"key":"single_choice","range":"1-8","questionType":"single_choice","count":8,"pointsEach":5,"totalPoints":40},{"key":"multiple_choice","range":"9-11","questionType":"multiple_choice","count":3,"pointsEach":6,"totalPoints":18},{"key":"fill_blank","range":"12-14","questionType":"fill_blank","count":3,"pointsEach":5,"totalPoints":15},{"key":"solution","range":"15-19","questionType":"solution","count":5,"points":[13,15,15,17,17],"totalPoints":77}]',
	'platform_synthesis_draft','demo_only','remediation_demo_full_exam',
	'阶段0.5平台原创合成完整演示卷：仅复现19题、120分钟、150分及混合题型结构，内容只覆盖现有10类Demo卡，并非高考数学全知识覆盖；不是真题、预测题、官方答案或正式评分细则；自动评分仅用于本地Demo。',1
);
--> statement-breakpoint

INSERT INTO `remediation_assessment_items` (
	`id`,`content_card_id`,`purpose`,`difficulty`,`question_type`,`module`,
	`max_points_x100`,`prompt_text`,`options_json`,`expected_answer`,`explanation`,
	`answer_normalization`,`response_schema_json`,`grading_spec_json`,
	`source_kind`,`release_status`,`version`
) VALUES
('assess-mixed-complex-fill-v1','rem-card-complex-v1','independent_comprehensive','gaokao','fill_blank','复数',500,'计算 (1+i)²，结果为____。',NULL,'2i','(1+i)²=1+2i+i²=2i。','trimmed_text','{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["2i"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-approx-fill-v1','rem-card-approximation-v1','independent_comprehensive','gaokao','fill_blank','近似计算',500,'每箱可装 36√2 千克，取 √2≈1.414。要装至少 5000 千克，最少需要____箱。',NULL,'99','每箱约 50.904 千克，5000÷50.904≈98.224，至少需要向上取整为99箱。','trimmed_text','{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["99"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-ellipse-fill-v1','rem-card-ellipse-v1','independent_comprehensive','gaokao','fill_blank','圆锥曲线',500,'椭圆 x²/16+y²/7=1 的离心率为____。',NULL,'3/4','c²=16-7=9，所以 e=c/a=3/4。','trimmed_text','{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["3/4","0.75"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-monotonicity-solution-v1','rem-card-monotonicity-v1','independent_comprehensive','gaokao','solution','函数与导数',1000,'已知 f(x)=x²-4x+3。（1）写出 f(x) 的最大单调递减区间；（2）写出 f(x) 在 [0,3] 上的最小值。',NULL,'{"p1":"(-∞,2]","p2":"-1"}','f′(x)=2x-4；x≤2时递减，区间[0,3]包含顶点x=2，最小值f(2)=-1。','trimmed_text','{"kind":"parts","parts":[{"key":"p1","label":"第（1）问"},{"key":"p2","label":"第（2）问"}]}','{"mode":"parts","parts":[{"key":"p1","pointsX100":500,"accepted":["(-∞,2]","(-infinity,2]"]},{"key":"p2","pointsX100":500,"accepted":["-1"]}]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-derivative-solution-v1','rem-card-derivative-parameter-v1','independent_comprehensive','gaokao','solution','函数与导数',1000,'设 g(x)=x³-3x。（1）写出两个极值点的横坐标；（2）若方程 g(x)+a=0 有三个不同实根，写出 a 的范围。',NULL,'{"p1":"-1,1","p2":"(-2,2)"}','g′(x)=3x²-3，极值点横坐标为-1、1；极大值2、极小值-2，所以-2<a<2。','trimmed_text','{"kind":"parts","parts":[{"key":"p1","label":"第（1）问"},{"key":"p2","label":"第（2）问"}]}','{"mode":"parts","parts":[{"key":"p1","pointsX100":400,"accepted":["-1,1","1,-1"]},{"key":"p2","pointsX100":600,"accepted":["(-2,2)","-2<a<2"]}]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-telescoping-solution-v1','rem-card-telescoping-v1','independent_comprehensive','gaokao','solution','数列',1000,'已知 Sₙ=Σ(k=1到n)1/[k(k+1)]。（1）写出通项的裂项式；（2）写出 Sₙ。',NULL,'{"p1":"1/k-1/(k+1)","p2":"n/(n+1)"}','1/[k(k+1)]=1/k-1/(k+1)，相消后 Sₙ=1-1/(n+1)=n/(n+1)。','trimmed_text','{"kind":"parts","parts":[{"key":"p1","label":"第（1）问"},{"key":"p2","label":"第（2）问"}]}','{"mode":"parts","parts":[{"key":"p1","pointsX100":400,"accepted":["1/k-1/(k+1)"]},{"key":"p2","pointsX100":600,"accepted":["n/(n+1)"]}]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-multiple-set-v1','rem-card-multiple-choice-v1','independent_comprehensive','gaokao','multiple_choice','多项选择',600,'下列命题正确的是（多选）：A. 偶函数图像关于y轴对称；B. 奇函数都经过原点；C. 严格增函数至多有一个零点；D. 周期函数一定有最大值。','["A. 偶函数图像关于y轴对称","B. 奇函数都经过原点","C. 严格增函数至多有一个零点","D. 周期函数一定有最大值"]','AC','A、C正确；奇函数定义域未必含0，周期函数也未必有最大值。','trimmed_text','{"kind":"multiple_choice","minSelections":1,"maxSelections":4}','{"mode":"choice_set","accepted":["AC"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-probability-fill-v1','rem-card-probability-order-v1','independent_comprehensive','gaokao','fill_blank','概率统计',500,'三项独立尝试成功率依次为0.8、0.5、0.2，按成功率降序且首次成功停止，尝试次数期望为____。',NULL,'1.3','E(N)=1+0.2+0.2×0.5=1.3。','trimmed_text','{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["1.3","1.30"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-conic-fill-v1','rem-card-conic-eccentricity-v1','independent_comprehensive','gaokao','fill_blank','圆锥曲线',500,'双曲线 x²/9-y²/16=1 的离心率为____。',NULL,'5/3','c²=9+16=25，e=c/a=5/3。','trimmed_text','{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["5/3"]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-solution-completeness-v1','rem-card-solution-completeness-v1','independent_comprehensive','gaokao','solution','规范表达',1000,'求使 x²-2ax+1≥0 对所有 x∈[0,1] 恒成立的 a 的范围。请分别填写：（1）由 x=1 得到的必要条件；（2）完成充分性验证后的 a 的范围。',NULL,'{"p1":"a≤1","p2":"a≤1"}','代入x=1得a≤1；再按a≤0与0<a≤1分情况检验区间最小值，可证a≤1充分。','trimmed_text','{"kind":"parts","parts":[{"key":"p1","label":"第（1）问"},{"key":"p2","label":"第（2）问"}]}','{"mode":"parts","parts":[{"key":"p1","pointsX100":300,"accepted":["a≤1","a<=1"]},{"key":"p2","pointsX100":700,"accepted":["a≤1","a<=1"]}]}','platform_synthesis_draft','demo_only',1),
('assess-mixed-multiple-fill-v1','rem-card-multiple-choice-v1','independent_comprehensive','gaokao','fill_blank','多项选择',500,'逐项判断：A. 偶函数图像关于y轴对称；B. 奇函数定义域一定包含0；C. 严格增函数至多有一个零点；D. 周期函数一定有最大值。正确选项字母的完整集合为____（按字母顺序填写）。',NULL,'AC','A、C正确；奇函数定义域未必包含0，周期函数也未必有最大值。','trimmed_text','{"kind":"text","label":"完整选项集合"}','{"mode":"accepted_text","accepted":["AC"]}','platform_synthesis_draft','demo_only',1);
--> statement-breakpoint

INSERT INTO `remediation_full_exam_bank_items` (
	`id`,`template_id`,`template_version`,`content_card_id`,`content_card_version`,
	`slot_number`,`variant_key`,`section_key`,`question_type`,`module`,
	`max_points_x100`,`prompt_text`,`options_json`,`response_schema_json`,
	`grading_spec_json`,`expected_answer`,`explanation`,`source_kind`,
	`release_status`,`version`
) VALUES
('full-demo-q01-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-complex-v1',1,1,'a','single_choice','single_choice','复数',500,'计算 (2+i)/(1-i) 的值。','["A. (1+3i)/2","B. (3+i)/2","C. (1-3i)/2","D. (3-i)/2"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["A"]}','A','分子分母同乘1+i，得到(2+i)(1+i)/2=(1+3i)/2。','platform_synthesis_draft','demo_only',1),
('full-demo-q02-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-approximation-v1',1,2,'a','single_choice','single_choice','近似计算',500,'每件产品耗材 18√5 kg，取 √5≈2.236。现有 2015 kg 材料，最多可制作多少件完整产品？','["A. 49","B. 50","C. 51","D. 52"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["B"]}','B','每件约耗材40.248 kg；50件需2012.4 kg，51件超过2015 kg，所以最多50件。','platform_synthesis_draft','demo_only',1),
('full-demo-q03-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-ellipse-v1',1,3,'a','single_choice','single_choice','圆锥曲线',500,'椭圆 x²/a²+y²/9=1（a>3）的离心率为1/2，则 a²=（ ）。','["A. 10","B. 12","C. 15","D. 18"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["B"]}','B','由(a²-9)/a²=1/4，解得a²=12。','platform_synthesis_draft','demo_only',1),
('full-demo-q04-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-conic-eccentricity-v1',1,4,'a','single_choice','single_choice','圆锥曲线',500,'双曲线 x²/12-y²/4=1 的离心率为（ ）。','["A. √3/3","B. 2√3/3","C. √3","D. 2"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["B"]}','B','c²=12+4=16，e=c/a=4/√12=2√3/3。','platform_synthesis_draft','demo_only',1),
('full-demo-q05-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-monotonicity-v1',1,5,'a','single_choice','single_choice','函数与导数',500,'函数 f(x)=x+4/x（x>0）在哪个区间上严格递增？','["A. (0,2]","B. [2,+∞)","C. (0,+∞)","D. [1,4]"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["B"]}','B','f′(x)=1-4/x²；在x≥2时导数非负且函数严格递增。','platform_synthesis_draft','demo_only',1),
('full-demo-q06-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-derivative-parameter-v1',1,6,'a','single_choice','single_choice','函数与导数',500,'方程 x³-3x+a=0 恰有一个实根时，a 的取值范围为（ ）。','["A. [-2,2]","B. (-2,2)","C. (-∞,-2)∪(2,+∞)","D. (-∞,-2]∪[2,+∞)"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["C"]}','C','三次函数的极值高度为a±2；恰有一个实根需a<-2或a>2，端点会出现重根和另一个实根。','platform_synthesis_draft','demo_only',1),
('full-demo-q07-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-telescoping-v1',1,7,'a','single_choice','single_choice','数列',500,'Σ(k=1到10) 1/[(k+1)(k+2)] 的值为（ ）。','["A. 5/12","B. 6/11","C. 9/20","D. 10/11"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["A"]}','A','通项为1/(k+1)-1/(k+2)，相消后为1/2-1/12=5/12。','platform_synthesis_draft','demo_only',1),
('full-demo-q08-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-probability-order-v1',1,8,'a','single_choice','single_choice','概率统计',500,'三项独立尝试成功率分别为0.6、0.5、0.25，同耗时且首次成功即停止。按最优顺序尝试时，尝试次数的期望为（ ）。','["A. 1.45","B. 1.50","C. 1.60","D. 1.75"]','{"kind":"single_choice"}','{"mode":"single_choice","accepted":["C"]}','C','按成功率降序；E(N)=1+0.4+0.4×0.5=1.6。','platform_synthesis_draft','demo_only',1),
('full-demo-q09-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-complex-v1',1,9,'a','multiple_choice','multiple_choice','复数',600,'设 z=1+i，下列结论正确的是（多选）。','["A. 共轭z=1-i","B. z·共轭z=2","C. z²=2i","D. |z|=2"]','{"kind":"multiple_choice","minSelections":1,"maxSelections":4}','{"mode":"choice_set","accepted":["ABC"]}','ABC','共轭、模平方及平方运算分别得到A、B、C正确；|z|=√2。','platform_synthesis_draft','demo_only',1),
('full-demo-q10-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-ellipse-v1',1,10,'a','multiple_choice','multiple_choice','圆锥曲线',600,'对于椭圆 x²/25+y²/9=1，下列结论正确的是（多选）。','["A. 焦距为8","B. 离心率为4/5","C. 点(0,3)在椭圆上","D. 直线x=5与椭圆有两个不同交点"]','{"kind":"multiple_choice","minSelections":1,"maxSelections":4}','{"mode":"choice_set","accepted":["ABC"]}','ABC','c=4，焦距8且e=4/5；(0,3)满足方程；x=5只在顶点相交一次。','platform_synthesis_draft','demo_only',1),
('full-demo-q11-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-multiple-choice-v1',1,11,'a','multiple_choice','multiple_choice','函数与多选审题',600,'设 f(x)=x³-3x，下列结论正确的是（多选）。','["A. f是奇函数","B. f在[1,+∞)上严格递增","C. f(x)=0有3个不同实根","D. f在[-1,1]上的最小值为-1"]','{"kind":"multiple_choice","minSelections":1,"maxSelections":4}','{"mode":"choice_set","accepted":["ABC"]}','ABC','A正确；导数在[1,+∞)非负且函数严格递增；零点为-√3、0、√3；[-1,1]上的最小值为f(1)=-2。','platform_synthesis_draft','demo_only',1),
('full-demo-q12-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-conic-eccentricity-v1',1,12,'a','fill_blank','fill_blank','圆锥曲线',500,'双曲线 x²/9-y²/7=1 的离心率为____。',NULL,'{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["4/3"]}','4/3','c²=9+7=16，所以e=c/a=4/3。','platform_synthesis_draft','demo_only',1),
('full-demo-q13-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-telescoping-v1',1,13,'a','fill_blank','fill_blank','数列',500,'Σ(k=1到20) 1/[k(k+1)]=____。',NULL,'{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["20/21"]}','20/21','通项为1/k-1/(k+1)，相消后为1-1/21=20/21。','platform_synthesis_draft','demo_only',1),
('full-demo-q14-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-probability-order-v1',1,14,'a','fill_blank','fill_blank','概率统计',500,'三项独立同耗时尝试的成功率分别为0.8、0.5、0.4，首次成功即停止。按最优顺序尝试时，尝试次数的期望为____。',NULL,'{"kind":"text","label":"答案"}','{"mode":"accepted_text","accepted":["13/10","1.3","1.30"]}','13/10','按成功率降序；E(N)=1+0.2+0.2×0.5=1.3=13/10。','platform_synthesis_draft','demo_only',1),
('full-demo-q15-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-solution-completeness-v1',1,15,'a','solution','solution','复数与规范表达',1300,'已知 w=(2+i)/(1-i)。（1）将w写成a+bi；（2）若复数z满足|z-w|=1，求|z|的最小值并说明能否取到。',NULL,'{"kind":"long_text","label":"完整过程与答案","maxLength":12000}','{"mode":"rubric_aliases","relatedContentCardIds":["rem-card-complex-v1"],"points":[{"pointsX100":200,"aliases":["同乘1+i","(2+i)(1+i)/2"]},{"pointsX100":300,"aliases":["(1+3i)/2","1/2+3i/2"]},{"pointsX100":200,"aliases":["圆心w","半径1"]},{"pointsX100":200,"aliases":["√10/2","sqrt(10)/2"]},{"pointsX100":300,"aliases":["|w|-1","(√10-2)/2","√10/2-1"]},{"pointsX100":100,"aliases":["可取到","最近点","三角不等式取等"]}]}','（1）w=(1+3i)/2；（2）min|z|=(√10-2)/2，可以取到。','按平台训练性rubric识别有理化、几何圆、最短距离与取等说明；不是官方评分细则。','platform_synthesis_draft','demo_only',1),
('full-demo-q16-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-telescoping-v1',1,16,'a','solution','solution','数列与规范表达',1500,'设 Sₙ=Σ(k=1到n)1/[(k+1)(k+2)]。（1）求Sₙ；（2）求满足Sₙ≥12/25的最小正整数n。',NULL,'{"kind":"long_text","label":"完整过程与答案","maxLength":12000}','{"mode":"rubric_aliases","relatedContentCardIds":["rem-card-solution-completeness-v1"],"points":[{"pointsX100":300,"aliases":["1/(k+1)-1/(k+2)"]},{"pointsX100":300,"aliases":["1/2-1/(n+2)"]},{"pointsX100":200,"aliases":["n/(2(n+2))","n/[2(n+2)]"]},{"pointsX100":400,"aliases":["25n≥24(n+2)","25n>=24(n+2)"]},{"pointsX100":200,"aliases":["n≥48","n>=48"]},{"pointsX100":100,"aliases":["最小为48","n=48"]}]}','Sₙ=n/[2(n+2)]；最小正整数n=48。','按平台训练性rubric识别裂项、相消、不等式和边界核查；不是官方评分细则。','platform_synthesis_draft','demo_only',1),
('full-demo-q17-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-ellipse-v1',1,17,'a','solution','solution','圆锥曲线与规范表达',1500,'椭圆E：x²/a²+y²/b²=1（a>b>0）的离心率为√3/2，且过P(1,1)。（1）求E的方程；（2）若直线y=kx+2与E相切，求k。',NULL,'{"kind":"long_text","label":"完整过程与答案","maxLength":12000}','{"mode":"rubric_aliases","relatedContentCardIds":["rem-card-conic-eccentricity-v1","rem-card-solution-completeness-v1"],"points":[{"pointsX100":300,"aliases":["b²=a²/4","b^2=a^2/4"]},{"pointsX100":300,"aliases":["a²=5","b²=5/4"]},{"pointsX100":100,"aliases":["x²+4y²=5","x^2+4y^2=5"]},{"pointsX100":300,"aliases":["(1+4k²)x²+16kx+11=0","(1+4k^2)x^2+16kx+11=0"]},{"pointsX100":300,"aliases":["Δ=0","判别式为0","k²=11/20","80k²-44=0"]},{"pointsX100":200,"aliases":["±√55/10","sqrt(55)/10"]}]}','E：x²+4y²=5；k=±√55/10。','按平台训练性rubric识别基本量、代点、联立和相切判别式；不是官方评分细则。','platform_synthesis_draft','demo_only',1),
('full-demo-q18-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-derivative-parameter-v1',1,18,'a','solution','solution','函数与导数',1700,'设 fₐ(x)=x³-3ax。（1）讨论fₐ在R上的单调性；（2）若方程fₐ(x)=2有三个不同实根，求a的范围。',NULL,'{"kind":"long_text","label":"完整过程与答案","maxLength":12000}','{"mode":"rubric_aliases","relatedContentCardIds":["rem-card-monotonicity-v1","rem-card-solution-completeness-v1"],"points":[{"pointsX100":200,"aliases":["3(x²-a)","3(x^2-a)"]},{"pointsX100":300,"aliases":["a≤0时在r上严格递增","a<=0时在r上严格递增"]},{"pointsX100":400,"aliases":["-√a","√a","(-√a,√a)"]},{"pointsX100":300,"aliases":["2a^(3/2)","-2a^(3/2)"]},{"pointsX100":300,"aliases":["2<2a^(3/2)","三个交点"]},{"pointsX100":100,"aliases":["a>1"]},{"pointsX100":100,"aliases":["a=1","重根","边界不取"]}]}','a≤0时R上严格递增；a>0时在(-∞,-√a)、(√a,+∞)递增，在(-√a,√a)递减；（2）a>1。','按平台训练性rubric识别导数、分类、极值和严格边界；不是官方评分细则。','platform_synthesis_draft','demo_only',1),
('full-demo-q19-v1','full-template-g3-math-henan-2026-v1',1,'rem-card-probability-order-v1',1,19,'a','solution','solution','概率统计与近似计算',1700,'独立尝试A、B、C的成功率分别为3/4、3/5、2/5，每次耗时分别为3、2、1分钟；首次成功即停止，若全失败则结束。（1）用相邻两项比较说明排序原则；（2）求期望总耗时最小的顺序及期望；（3）将该期望精确到整数秒。',NULL,'{"kind":"long_text","label":"完整过程与答案","maxLength":12000}','{"mode":"rubric_aliases","relatedContentCardIds":["rem-card-approximation-v1","rem-card-solution-completeness-v1"],"points":[{"pointsX100":300,"aliases":["c_i+(1-p_i)c_j","c_j+(1-p_j)c_i"]},{"pointsX100":300,"aliases":["p_i/c_i","成功率/耗时"]},{"pointsX100":200,"aliases":["0.4","0.3","0.25"]},{"pointsX100":200,"aliases":["c→b→a","c-b-a"]},{"pointsX100":300,"aliases":["1+(3/5)*2+(3/5)*(2/5)*3","1+(3/5)·2+(3/5)(2/5)·3"]},{"pointsX100":200,"aliases":["73/25","2.92"]},{"pointsX100":200,"aliases":["175.2","175秒"]}]}','按p/c降序，顺序C→B→A；E=73/25=2.92分钟；精确到整数秒为175秒。','按平台训练性rubric识别相邻交换、排序、期望和最终取整；不是官方评分细则。','platform_synthesis_draft','demo_only',1);
