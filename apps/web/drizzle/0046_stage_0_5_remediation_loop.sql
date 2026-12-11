CREATE TABLE `remediation_content_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`topic_key` text NOT NULL,
	`title` text NOT NULL,
	`match_terms_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`match_terms_json`) AND json_type(`match_terms_json`)='array'),
	`knowledge_explanation` text NOT NULL,
	`method_steps_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`method_steps_json`) AND json_type(`method_steps_json`)='array'),
	`common_mistakes_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`common_mistakes_json`) AND json_type(`common_mistakes_json`)='array'),
	`source_kind` text DEFAULT 'platform_synthesis_draft' NOT NULL CHECK (`source_kind`='platform_synthesis_draft'),
	`release_status` text DEFAULT 'demo_only' NOT NULL CHECK (`release_status`='demo_only'),
	`usage_scope` text DEFAULT 'remediation_demo' NOT NULL CHECK (`usage_scope`='remediation_demo'),
	`disclaimer` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CHECK (`grade`='高三' AND `track`='gaokao' AND `subject`='math')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_content_cards_slug_uq` ON `remediation_content_cards` (`slug`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_content_cards_id_version_uq` ON `remediation_content_cards` (`id`,`version`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_content_cards_topic_version_uq` ON `remediation_content_cards` (`topic_key`,`version`);
--> statement-breakpoint
CREATE INDEX `remediation_content_cards_scope_idx` ON `remediation_content_cards` (`grade`,`track`,`subject`,`release_status`);
--> statement-breakpoint
CREATE TABLE `remediation_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`content_card_id` text NOT NULL,
	`tier` text NOT NULL CHECK (`tier` IN ('easy','medium','gaokao')),
	`tier_order` integer NOT NULL CHECK (`tier_order` BETWEEN 1 AND 3),
	`prompt_text` text NOT NULL,
	`options_json` text CHECK (`options_json` IS NULL OR (json_valid(`options_json`) AND json_type(`options_json`)='array')),
	`expected_answer` text NOT NULL,
	`explanation` text NOT NULL,
	`answer_normalization` text DEFAULT 'choice_uppercase' NOT NULL CHECK (`answer_normalization` IN ('choice_uppercase','trimmed_text')),
	`source_kind` text DEFAULT 'platform_synthesis_draft' NOT NULL CHECK (`source_kind`='platform_synthesis_draft'),
	`release_status` text DEFAULT 'demo_only' NOT NULL CHECK (`release_status`='demo_only'),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`tier`='easy' AND `tier_order`=1) OR (`tier`='medium' AND `tier_order`=2) OR (`tier`='gaokao' AND `tier_order`=3))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_exercises_card_tier_uq` ON `remediation_exercises` (`content_card_id`,`tier`);
--> statement-breakpoint
CREATE INDEX `remediation_exercises_card_order_idx` ON `remediation_exercises` (`content_card_id`,`tier_order`);
--> statement-breakpoint
CREATE TABLE `remediation_cycles` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`paper_id` text NOT NULL,
	`analysis_id` text NOT NULL,
	`study_plan_id` text NOT NULL,
	`parent_cycle_id` text,
	`cycle_number` integer NOT NULL CHECK (`cycle_number` > 0),
	`status` text DEFAULT 'learning' NOT NULL CHECK (`status` IN ('learning','comprehensive_ready','completed')),
	`mode` text DEFAULT 'demo' NOT NULL CHECK (`mode`='demo'),
	`mastery_policy` text DEFAULT 'demo_attempt_completion' NOT NULL CHECK (`mastery_policy`='demo_attempt_completion'),
	`disclaimer` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`paper_id`) REFERENCES `paper_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`analysis_id`) REFERENCES `paper_analyses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`study_plan_id`) REFERENCES `study_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_cycles_plan_number_uq` ON `remediation_cycles` (`study_plan_id`,`cycle_number`);
--> statement-breakpoint
CREATE INDEX `remediation_cycles_session_status_idx` ON `remediation_cycles` (`session_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `remediation_cycles_analysis_idx` ON `remediation_cycles` (`analysis_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `remediation_targets` (
	`id` text PRIMARY KEY NOT NULL,
	`cycle_id` text NOT NULL,
	`content_card_id` text NOT NULL,
	`content_card_version` integer NOT NULL CHECK (`content_card_version` > 0),
	`target_order` integer NOT NULL CHECK (`target_order` > 0),
	`source_finding_key` text NOT NULL,
	`target_kind` text NOT NULL CHECK (`target_kind` IN ('knowledge','method','calculation','reading','format')),
	`priority` text NOT NULL CHECK (`priority` IN ('critical','high','medium','low')),
	`title` text NOT NULL,
	`finding_explanation` text NOT NULL,
	`recommended_action` text NOT NULL,
	`evidence_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='array'),
	`status` text DEFAULT 'locked' NOT NULL CHECK (`status` IN ('current','locked','demo_mastered')),
	`mastery_status` text DEFAULT 'not_mastered' NOT NULL CHECK (`mastery_status` IN ('not_mastered','demo_mastered')),
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`started_at` integer,
	`mastered_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_card_id`,`content_card_version`) REFERENCES `remediation_content_cards`(`id`,`version`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`status`='demo_mastered' AND `mastery_status`='demo_mastered') OR (`status`<>'demo_mastered' AND `mastery_status`='not_mastered'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_targets_cycle_order_uq` ON `remediation_targets` (`cycle_id`,`target_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_targets_cycle_finding_uq` ON `remediation_targets` (`cycle_id`,`source_finding_key`);
--> statement-breakpoint
CREATE INDEX `remediation_targets_cycle_status_idx` ON `remediation_targets` (`cycle_id`,`status`,`target_order`);
--> statement-breakpoint
CREATE TABLE `remediation_target_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`target_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`tier` text NOT NULL CHECK (`tier` IN ('easy','medium','gaokao')),
	`attempt_order` integer NOT NULL CHECK (`attempt_order` BETWEEN 1 AND 3),
	`submitted_answer` text NOT NULL,
	`normalized_answer` text NOT NULL,
	`expected_answer_snapshot` text NOT NULL,
	`is_correct` integer NOT NULL CHECK (`is_correct` IN (0,1)),
	`mastery_policy` text NOT NULL CHECK (`mastery_policy`='demo_attempt_completion'),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `remediation_targets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `remediation_exercises`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`tier`='easy' AND `attempt_order`=1) OR (`tier`='medium' AND `attempt_order`=2) OR (`tier`='gaokao' AND `attempt_order`=3))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_target_attempts_target_tier_uq` ON `remediation_target_attempts` (`target_id`,`tier`);
--> statement-breakpoint
CREATE INDEX `remediation_target_attempts_cycle_idx` ON `remediation_target_attempts` (`session_id`,`cycle_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `remediation_mock_exams` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`cycle_id` text NOT NULL,
	`mock_number` integer NOT NULL CHECK (`mock_number` > 0),
	`title` text NOT NULL,
	`disclaimer` text NOT NULL,
	`random_seed` text NOT NULL,
	`status` text DEFAULT 'generated' NOT NULL CHECK (`status` IN ('generated','submitted')),
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_exams_cycle_number_uq` ON `remediation_mock_exams` (`cycle_id`,`mock_number`);
--> statement-breakpoint
CREATE INDEX `remediation_mock_exams_session_status_idx` ON `remediation_mock_exams` (`session_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE TABLE `remediation_mock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`mock_exam_id` text NOT NULL,
	`target_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`item_order` integer NOT NULL CHECK (`item_order` > 0),
	`prompt_snapshot` text NOT NULL,
	`options_snapshot_json` text CHECK (`options_snapshot_json` IS NULL OR (json_valid(`options_snapshot_json`) AND json_type(`options_snapshot_json`)='array')),
	`expected_answer_snapshot` text NOT NULL,
	`explanation_snapshot` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`mock_exam_id`) REFERENCES `remediation_mock_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `remediation_targets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `remediation_exercises`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_items_exam_order_uq` ON `remediation_mock_items` (`mock_exam_id`,`item_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_items_exam_target_uq` ON `remediation_mock_items` (`mock_exam_id`,`target_id`);
--> statement-breakpoint
CREATE TABLE `remediation_mock_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`mock_exam_id` text NOT NULL,
	`submitted_answers_json` text NOT NULL CHECK (json_valid(`submitted_answers_json`) AND json_type(`submitted_answers_json`)='array'),
	`results_json` text NOT NULL CHECK (json_valid(`results_json`) AND json_type(`results_json`)='array'),
	`score_x100` integer NOT NULL CHECK (`score_x100` BETWEEN 0 AND 10000),
	`correct_count` integer NOT NULL CHECK (`correct_count` >= 0),
	`total_count` integer NOT NULL CHECK (`total_count` > 0),
	`all_correct` integer NOT NULL CHECK (`all_correct` IN (0,1)),
	`next_cycle_id` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mock_exam_id`) REFERENCES `remediation_mock_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`next_cycle_id`) REFERENCES `remediation_cycles`(`id`) ON UPDATE no action ON DELETE set null,
	CHECK (`correct_count` <= `total_count`),
	CHECK ((`all_correct`=1 AND `correct_count`=`total_count` AND `next_cycle_id` IS NULL) OR (`all_correct`=0 AND `correct_count`<`total_count`))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_submissions_exam_uq` ON `remediation_mock_submissions` (`mock_exam_id`);
--> statement-breakpoint
CREATE INDEX `remediation_mock_submissions_session_idx` ON `remediation_mock_submissions` (`session_id`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER `remediation_content_cards_no_update`
BEFORE UPDATE ON `remediation_content_cards`
BEGIN SELECT RAISE(ABORT,'CHECK constraint failed: remediation content cards are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_content_cards_no_delete`
BEFORE DELETE ON `remediation_content_cards`
BEGIN SELECT RAISE(ABORT,'remediation content cards are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_exercises_no_update`
BEFORE UPDATE ON `remediation_exercises`
BEGIN SELECT RAISE(ABORT,'remediation exercises are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_exercises_no_delete`
BEFORE DELETE ON `remediation_exercises`
BEGIN SELECT RAISE(ABORT,'remediation exercises are append-only'); END;
--> statement-breakpoint
INSERT INTO `remediation_content_cards` (`id`,`slug`,`grade`,`track`,`subject`,`topic_key`,`title`,`match_terms_json`,`knowledge_explanation`,`method_steps_json`,`common_mistakes_json`,`source_kind`,`release_status`,`usage_scope`,`disclaimer`,`version`) VALUES
('rem-card-complex-v1','complex-number-symbols-v1','高三','gaokao','math','complex','复数化简与几何意义','["复数","虚数","共轭","模","i²","符号"]','复数写成 z=a+bi，其中 i²=-1。共轭复数为 a-bi；复数的模表示复平面上对应点到原点的距离。分式化简常用分母的共轭复数有理化。','["先判断题目要求的是代数化简、共轭、模还是几何距离。","代数式统一整理为 a+bi；复分式的分子分母同乘分母的共轭。","几何条件转换成复平面中的点到点距离。","最后复查 i²=-1、负号、等号边界和最值是否能取到。"]','["误把 i² 写成 1。","有理化时只给分母乘共轭。","把复数的模直接当作实部或虚部。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5平台合成演示卡：非高考真题、非预测题、非正式题库内容；本卡结果不参与正式掌握认定。',1),
('rem-card-approximation-v1','approximation-rounding-v1','高三','gaokao','math','approximation','近似计算、取整与最少量','["近似","估算","取整","四舍五入","整数","至少","最少","覆盖"]','近似计算要保留保护位，并在最后一步按题意取整。普通“精确到整数”用四舍五入；“至少需要多少”即使小数部分很小也必须向上取整。','["圈出题目要求的精度以及“至少、最多、整数”等关键词。","中间计算保留足够保护位，不提前取整。","在最后一步使用四舍五入、向上取整或向下取整。","把相邻整数代回数量约束，复查是否满足题意。"]','["中间步骤过早取整导致累计误差。","把“至少需要”误用四舍五入。","只算出小数结果，没有按题意转成整数。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5平台合成演示卡：非高考真题、非预测题、非正式题库内容；本卡结果不参与正式掌握认定。',1),
('rem-card-ellipse-v1','ellipse-equation-v1','高三','gaokao','math','ellipse','椭圆标准式与直线联立','["椭圆","圆锥曲线","焦点","离心率","标准方程","相切","判别式","韦达"]','椭圆标准式中 a>b>0，且 c²=a²-b²、离心率 e=c/a。求参数时常用代点、基本量关系；直线与椭圆的位置关系可由联立后二次方程的判别式判断。','["先依据长轴方向写准标准式并确认 a>b>0。","列出 c²=a²-b²、e=c/a 等基本关系。","把已知点代入椭圆方程，与基本关系联立。","涉及直线时联立消元，使用判别式或韦达定理。","回代检查 a>b>0、交点个数以及根是否有效。"]','["把 c²=a²-b² 写反。","未根据分母大小判断长轴方向。","联立后漏掉判别式与有效根检查。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5平台合成演示卡：非高考真题、非预测题、非正式题库内容；本卡结果不参与正式掌握认定。',1),
('rem-card-monotonicity-v1','function-monotonicity-v1','高三','gaokao','math','monotonicity','函数单调性与参数恒成立','["函数单调","单调性","递增","递减","增区间","减区间","导数符号","恒成立"]','判断单调性必须先确定定义域。可用配方、基本函数性质或导数符号；含参数时要把“在给定区间恒成立”转成导数不等式，并单独检查端点与导数等于零的孤立点。','["先写定义域和需要判断的区间。","选择配方、复合函数性质或求导。","画出符号区间并对应递增、递减区间。","含参数时把区间内恒成立条件转换为参数范围。","检查端点能否取到，以及孤立的导数零点是否影响严格单调。"]','["忽略定义域直接求导。","由某一点导数为零误判函数不严格单调。","参数题只检验部分区间而没有做恒成立判断。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5平台合成演示卡：非高考真题、非预测题、非正式题库内容；本卡结果不参与正式掌握认定。',1);
--> statement-breakpoint
INSERT INTO `remediation_exercises` (`id`,`content_card_id`,`tier`,`tier_order`,`prompt_text`,`options_json`,`expected_answer`,`explanation`) VALUES
('rem-ex-complex-easy-v1','rem-card-complex-v1','easy',1,'复数 z=2-3i 的共轭复数是（ ）。','["A. -2+3i","B. 2+3i","C. 2-3i","D. -2-3i"]','B','共轭复数只改变虚部符号，所以 2-3i 的共轭是 2+3i。'),
('rem-ex-complex-medium-v1','rem-card-complex-v1','medium',2,'(1+i)/(1-i) 等于（ ）。','["A. 1","B. -1","C. i","D. -i"]','C','分子分母同乘 1+i，得到 (1+i)²/2=2i/2=i。'),
('rem-ex-complex-gaokao-v1','rem-card-complex-v1','gaokao',3,'若复数 z 满足 |z-2i|=1，则 |z-1| 的最小值为（ ）。','["A. √5-1","B. √5","C. √5+1","D. 1"]','A','z 对应的点在以 (0,2) 为圆心、半径为 1 的圆上；点 (1,0) 到圆心距离为 √5，所以到圆上点的最小距离为 √5-1。'),
('rem-ex-approximation-easy-v1','rem-card-approximation-v1','easy',1,'已知 √3≈1.732，将 315√3 精确到整数，结果为（ ）。','["A. 545","B. 546","C. 550","D. 551"]','B','315×1.732=545.58，精确到整数为 546。'),
('rem-ex-approximation-medium-v1','rem-card-approximation-v1','medium',2,'已知 √2≈1.414，将 84√2+35 精确到整数，结果为（ ）。','["A. 153","B. 154","C. 155","D. 156"]','B','84×1.414+35=153.776，精确到整数为 154。'),
('rem-ex-approximation-gaokao-v1','rem-card-approximation-v1','gaokao',3,'某设备每台可覆盖 48√3 平方米，√3≈1.732。要覆盖至少 10000 平方米，最少需要（ ）台。','["A. 120","B. 121","C. 122","D. 123"]','B','每台约覆盖 83.136 平方米，10000÷83.136≈120.285；题目要求至少覆盖，需向上取整为 121。'),
('rem-ex-ellipse-easy-v1','rem-card-ellipse-v1','easy',1,'椭圆 x²/9+y²/4=1 的焦点为（ ）。','["A. (±√5,0)","B. (0,±√5)","C. (±3,0)","D. (0,±2)"]','A','长轴在 x 轴上，c²=a²-b²=9-4=5，所以焦点是 (±√5,0)。'),
('rem-ex-ellipse-medium-v1','rem-card-ellipse-v1','medium',2,'椭圆 x²/a²+y²/b²=1（a>b>0）的离心率为 1/2，且点 (0,√3) 在椭圆上，则 a²=（ ）。','["A. 3","B. 4","C. 5","D. 6"]','B','代点得 b²=3；e²=c²/a²=1/4，又 c²=a²-b²，所以 (a²-3)/a²=1/4，解得 a²=4。'),
('rem-ex-ellipse-gaokao-v1','rem-card-ellipse-v1','gaokao',3,'直线 y=kx+2 与椭圆 x²/4+y²=1 相切，则 k²=（ ）。','["A. 1/4","B. 1/2","C. 3/4","D. 1"]','C','代入得 (k²+1/4)x²+4kx+3=0。相切时判别式为 0：16k²-12(k²+1/4)=0，故 k²=3/4。'),
('rem-ex-monotonicity-easy-v1','rem-card-monotonicity-v1','easy',1,'函数 f(x)=x²-2x 的递增区间是（ ）。','["A. (-∞,0]","B. (-∞,1]","C. [1,+∞)","D. [0,+∞)"]','C','f(x)=(x-1)²-1，图像在对称轴 x=1 的右侧递增。'),
('rem-ex-monotonicity-medium-v1','rem-card-monotonicity-v1','medium',2,'函数 f(x)=ln x-x 的递增区间是（ ）。','["A. (-∞,0)","B. (0,1)","C. (1,+∞)","D. (0,+∞)"]','B','定义域为 x>0，f′(x)=1/x-1；当 0<x<1 时 f′(x)>0。'),
('rem-ex-monotonicity-gaokao-v1','rem-card-monotonicity-v1','gaokao',3,'函数 f(x)=x³-3ax 在 R 上严格递增，则 a 的取值范围是（ ）。','["A. a<0","B. a≤0","C. a≥0","D. a>0"]','B','f′(x)=3(x²-a)。要使其在 R 上非负，需 a≤0；a=0 时 f(x)=x³ 仍在 R 上严格递增。');
--> statement-breakpoint
INSERT INTO `remediation_content_cards` (`id`,`slug`,`grade`,`track`,`subject`,`topic_key`,`title`,`match_terms_json`,`knowledge_explanation`,`method_steps_json`,`common_mistakes_json`,`source_kind`,`release_status`,`usage_scope`,`disclaimer`,`version`) VALUES
('rem-card-derivative-parameter-v1','derivative-parameter-discussion-v1','高三','gaokao','math','derivative_parameter_discussion','导数参数分类与边界核查','["导数","参数讨论","参数范围","恒成立","临界点","零点个数","边界","漏等号"]','含参数的导数题先明确函数定义域和目标区间，再把“对所有 x 成立”“零点个数”或“最值边界”翻译成参数约束。需要严格核查孤立的 f′(x)=0、开闭端点以及等号是否遗漏。','["写出定义域、目标区间和需要证明或求解的条件。","求导，并把单调、恒成立、零点个数等语言翻译成导数条件。","分离参数，或研究辅助函数的极值与根的位置。","单独检查边界、重根、端点和等号。","把参数范围代回原问题验证充分性。"]','["只得到必要条件，没有代回验证充分性。","分类讨论遗漏临界值或等号。","把孤立导数零点误判为不能严格单调。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；不使用教师候选方法，Demo 默认掌握不构成正式掌握。',1),
('rem-card-telescoping-v1','telescoping-sequence-sum-v1','高三','gaokao','math','telescoping_sequence_sum','裂项相消数列求和','["数列求和","裂项","相消","通项","分式","根式有理化","末项","数列"]','裂项相消是把通项拆成相邻表达式之差，使中间项成对消去，只保留首项和末项。常见错误是漏掉整体系数、写错末项下标或在最后化简时出错。','["观察分母或根式中的相邻结构，选择待裂项形式。","反向通分，核对裂项后的倍数。","展开前两三项和末一两项，标出相消关系。","保留首尾并写准最后一项下标。","用 n=1 代回原和式校验。"]','["裂项时漏乘整体系数。","相消后把末项下标写成 n。","得到首尾式后代数化简出错。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；不使用教师候选方法，Demo 默认掌握不构成正式掌握。',1),
('rem-card-multiple-choice-v1','multiple-choice-exact-set-checking-v1','高三','gaokao','math','multiple_choice_exact_set_checking','多选题逐项判断与完整集合','["多选","漏选","选项","正确命题","集合完整性","exact match","逐项判断"]','多选题必须逐项判断真伪，得到完整真值向量后再与选项集合比对。阶段0.5使用“陈述①至④加候选集合”的元选择题做精确判分，少选和多选都视为错误。','["圈出题目要求的是完整正确集合，而不是任意一个正确命题。","对每条陈述独立判断，不受上一条结论影响。","检查定义域、端点、反例和存在量词。","写出完整真值表或正确陈述编号集合。","与候选集合逐字核对后作答。"]','["找到一个正确命题就停止检查。","忽略定义域或用单个样例代替证明。","判断正确但最终漏选或多选。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；不使用教师候选方法，Demo 默认掌握不构成正式掌握。',1),
('rem-card-probability-order-v1','probability-expectation-order-v1','高三','gaokao','math','probability_expectation_order','首次成功停止的期望与顺序','["概率","数学期望","期望","首次成功","尝试次数","先后顺序","独立事件","尾和公式"]','若按顺序尝试并在首次成功时停止，则 E(N)=ΣP(N≥k)=1+q₁+q₁q₂+…，其中 qᵢ 是前面相应步骤的失败概率。同成本且相互独立时，把成功率较高的尝试放在前面能使期望尝试次数更小；总体成功概率可不随顺序改变，但 E(N) 会改变。','["明确停止规则、最多尝试次数以及独立性假设。","定义尝试次数 N，并写出各个尾概率 P(N≥k)。","使用尾和公式得到失败概率的连乘和。","用相邻交换比较，确定高成功率优先。","区分总体成功概率与期望尝试次数。"]','["把期望次数误写成成功概率之和。","忽略首次成功后停止的条件。","认为总体成功概率不变就意味着期望也不变。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；不使用教师候选方法，Demo 默认掌握不构成正式掌握。',1);
--> statement-breakpoint
INSERT INTO `remediation_exercises` (`id`,`content_card_id`,`tier`,`tier_order`,`prompt_text`,`options_json`,`expected_answer`,`explanation`) VALUES
('rem-ex-derivative-parameter-easy-v1','rem-card-derivative-parameter-v1','easy',1,'函数 fₐ(x)=x²-2ax 在 [1,+∞) 上递增，则 a 的取值范围是（ ）。','["A. a≤1","B. a<1","C. a≥1","D. a>1"]','A','fₐ′(x)=2(x-a)。要在 x≥1 时均有 fₐ′(x)≥0，只需且必须 a≤1；a=1 时函数在该区间仍递增。'),
('rem-ex-derivative-parameter-medium-v1','rem-card-derivative-parameter-v1','medium',2,'函数 fₐ(x)=x³-3ax 的导函数在 (-2,2) 内恰有两个不同零点，则 a 的范围是（ ）。','["A. 0<a<4","B. 0≤a≤4","C. a>0","D. a≥4"]','A','fₐ′(x)=3(x²-a)，两个不同零点为 ±√a。要求二者都在 (-2,2) 内，得到 0<a<4。'),
('rem-ex-derivative-parameter-gaokao-v1','rem-card-derivative-parameter-v1','gaokao',3,'对任意 x≥0，不等式 eˣ≥1+x+ax² 恒成立，则 a 的最大值是（ ）。','["A. 0","B. 1/2","C. 1","D. e-2"]','B','令 x→0⁺ 可得 a≤1/2。取 a=1/2，设 h=eˣ-1-x-x²/2，则 h″=eˣ-1≥0、h′(0)=h(0)=0，所以 h≥0，故最大值为 1/2。'),
('rem-ex-telescoping-easy-v1','rem-card-telescoping-v1','easy',1,'Σ(k=1 到 5) 1/[k(k+1)] 的值为（ ）。','["A. 1/6","B. 2/3","C. 5/6","D. 1"]','C','1/[k(k+1)]=1/k-1/(k+1)，相消后为 1-1/6=5/6。'),
('rem-ex-telescoping-medium-v1','rem-card-telescoping-v1','medium',2,'Σ(k=1 到 8) 1/(√k+√(k+1)) 的值为（ ）。','["A. √2","B. 2","C. 2√2","D. 3"]','B','有理化得 1/(√k+√(k+1))=√(k+1)-√k，相消后为 √9-√1=2。'),
('rem-ex-telescoping-gaokao-v1','rem-card-telescoping-v1','gaokao',3,'Sₙ=Σ(k=1 到 n) 1/[k(k+1)(k+2)]，则 Sₙ=（ ）。','["A. n(n+3)/[4(n+1)(n+2)]","B. n(n+3)/[2(n+1)(n+2)]","C. 1/4-1/[2(n+2)]","D. 1/2-1/[2(n+1)(n+2)]"]','A','通项等于 1/2·[1/(k(k+1))-1/((k+1)(k+2))]，相消得 1/4-1/[2(n+1)(n+2)]，化简即选项 A。'),
('rem-ex-multiple-choice-easy-v1','rem-card-multiple-choice-v1','easy',1,'判断：①对任意实数 x，x²≥0；②对任意实数 x，√(x²)=x；③对任意实数 x，|x|≥x；④a²=b² 可推出 a=b。正确陈述的完整集合是（ ）。','["A. {①}","B. {①,③}","C. {①,②,③}","D. {①,③,④}"]','B','①正确；②在 x<0 时不成立；③正确；④还可能 a=-b。因此完整集合为 {①,③}。'),
('rem-ex-multiple-choice-medium-v1','rem-card-multiple-choice-v1','medium',2,'设 f(x)=x+1/x，定义域为 R\\{0}。判断：①f 为奇函数；②f 在 (1,+∞) 上递增；③方程 f(x)=2 有两个不同实根；④值域为 (-∞,-2]∪[2,+∞)。正确陈述的完整集合是（ ）。','["A. {①,②}","B. {①,②,④}","C. {①,③,④}","D. {②,④}"]','B','①由 f(-x)=-f(x) 成立；②导数 1-1/x² 在 x>1 时为正；③方程化为 (x-1)²=0，只有一个不同实根；④正确。'),
('rem-ex-multiple-choice-gaokao-v1','rem-card-multiple-choice-v1','gaokao',3,'设 g(x)=ln x-x+1（x>0）。判断：①对任意 x>0，g(x)≤0；②g 在 (0,1) 上递增；③方程 g(x)=-1 恰有两个正根；④方程 g(x)=0 恰有两个正根。正确陈述的完整集合是（ ）。','["A. {①,②}","B. {①,③}","C. {①,②,③}","D. {①,②,③,④}"]','C','g′(x)=1/x-1，函数先增后减，在 x=1 处最大值为 0，所以①②正确；水平线 y=-1 与两支各交一次，③正确；g=0 仅在 x=1 处成立，④错误。'),
('rem-ex-probability-order-easy-v1','rem-card-probability-order-v1','easy',1,'依次进行两次相互独立的尝试，第一次成功概率为 0.6；仅第一次失败时才进行第二次，第二次成功概率为 0.5。尝试次数 N 的数学期望为（ ）。','["A. 1.2","B. 1.4","C. 1.5","D. 1.8"]','B','一定进行第一次，进行第二次的概率是 0.4，所以 E(N)=1+0.4=1.4。'),
('rem-ex-probability-order-medium-v1','rem-card-probability-order-v1','medium',2,'A、B、C 三项独立尝试的成功率分别为 0.2、0.8、0.5，成功即停止。使期望尝试次数最小的顺序是（ ）。','["A. B→C→A","B. C→B→A","C. A→C→B","D. B→A→C"]','A','同成本独立尝试应按成功率从高到低排列，即 B(0.8)、C(0.5)、A(0.2)。'),
('rem-ex-probability-order-gaokao-v1','rem-card-probability-order-v1','gaokao',3,'三项独立尝试 A、B、C 的成功率依次为 1/2、2/3、3/4，成功即停止且至多各试一次。按最优顺序尝试时，期望尝试次数为（ ）。','["A. 5/4","B. 4/3","C. 17/12","D. 3/2"]','B','最优顺序为 C→B→A。E(N)=1+(1-3/4)+(1-3/4)(1-2/3)=1+1/4+1/12=4/3。');
