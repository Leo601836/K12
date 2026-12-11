ALTER TABLE `remediation_cycles`
ADD COLUMN `origin_plan_status` text DEFAULT 'active' NOT NULL
CHECK (`origin_plan_status` IN ('active','completed','demo_completed'));
--> statement-breakpoint
CREATE TRIGGER `remediation_cycles_active_plan_required`
BEFORE INSERT ON `remediation_cycles`
WHEN NOT EXISTS (
	SELECT 1 FROM `study_plans`
	WHERE `study_plans`.`id`=NEW.`study_plan_id`
		AND `study_plans`.`session_id`=NEW.`session_id`
		AND `study_plans`.`status`='active'
)
BEGIN SELECT RAISE(ABORT,'remediation cycle requires an active owned study plan'); END;
--> statement-breakpoint
CREATE TABLE `remediation_assessment_items` (
	`id` text PRIMARY KEY NOT NULL,
	`content_card_id` text NOT NULL,
	`purpose` text DEFAULT 'independent_comprehensive' NOT NULL CHECK (`purpose`='independent_comprehensive'),
	`difficulty` text DEFAULT 'gaokao' NOT NULL CHECK (`difficulty`='gaokao'),
	`prompt_text` text NOT NULL,
	`options_json` text CHECK (`options_json` IS NULL OR (json_valid(`options_json`) AND json_type(`options_json`)='array')),
	`expected_answer` text NOT NULL,
	`explanation` text NOT NULL,
	`answer_normalization` text DEFAULT 'choice_uppercase' NOT NULL CHECK (`answer_normalization` IN ('choice_uppercase','trimmed_text')),
	`source_kind` text DEFAULT 'platform_synthesis_draft' NOT NULL CHECK (`source_kind`='platform_synthesis_draft'),
	`release_status` text DEFAULT 'demo_only' NOT NULL CHECK (`release_status`='demo_only'),
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`content_card_id`) REFERENCES `remediation_content_cards`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_assessment_items_card_version_uq`
ON `remediation_assessment_items` (`content_card_id`,`id`,`version`);
--> statement-breakpoint
CREATE INDEX `remediation_assessment_items_pool_idx`
ON `remediation_assessment_items` (`content_card_id`,`purpose`,`difficulty`,`release_status`);
--> statement-breakpoint
CREATE TRIGGER `remediation_assessment_items_no_update`
BEFORE UPDATE ON `remediation_assessment_items`
BEGIN SELECT RAISE(ABORT,'remediation assessment items are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `remediation_assessment_items_no_delete`
BEFORE DELETE ON `remediation_assessment_items`
BEGIN SELECT RAISE(ABORT,'remediation assessment items are append-only'); END;
--> statement-breakpoint
DROP INDEX IF EXISTS `remediation_mock_items_exam_order_uq`;
--> statement-breakpoint
DROP INDEX IF EXISTS `remediation_mock_items_exam_target_uq`;
--> statement-breakpoint
ALTER TABLE `remediation_mock_items`
RENAME TO `remediation_mock_items_legacy_v1`;
--> statement-breakpoint
CREATE TABLE `remediation_mock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`mock_exam_id` text NOT NULL,
	`target_id` text NOT NULL,
	`exercise_id` text,
	`assessment_item_id` text,
	`item_order` integer NOT NULL CHECK (`item_order` > 0),
	`prompt_snapshot` text NOT NULL,
	`options_snapshot_json` text CHECK (`options_snapshot_json` IS NULL OR (json_valid(`options_snapshot_json`) AND json_type(`options_snapshot_json`)='array')),
	`expected_answer_snapshot` text NOT NULL,
	`explanation_snapshot` text NOT NULL,
	`answer_normalization_snapshot` text DEFAULT 'choice_uppercase' NOT NULL CHECK (`answer_normalization_snapshot` IN ('choice_uppercase','trimmed_text')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`mock_exam_id`) REFERENCES `remediation_mock_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `remediation_targets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `remediation_exercises`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`assessment_item_id`) REFERENCES `remediation_assessment_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK ((`exercise_id` IS NULL) <> (`assessment_item_id` IS NULL))
);
--> statement-breakpoint
INSERT INTO `remediation_mock_items` (
	`id`,`mock_exam_id`,`target_id`,`exercise_id`,`assessment_item_id`,`item_order`,
	`prompt_snapshot`,`options_snapshot_json`,`expected_answer_snapshot`,
	`explanation_snapshot`,`answer_normalization_snapshot`,`created_at`
)
SELECT
	`id`,`mock_exam_id`,`target_id`,`exercise_id`,NULL,`item_order`,
	`prompt_snapshot`,`options_snapshot_json`,`expected_answer_snapshot`,
	`explanation_snapshot`,'choice_uppercase',`created_at`
FROM `remediation_mock_items_legacy_v1`;
--> statement-breakpoint
DROP TABLE `remediation_mock_items_legacy_v1`;
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_items_exam_order_uq`
ON `remediation_mock_items` (`mock_exam_id`,`item_order`);
--> statement-breakpoint
CREATE UNIQUE INDEX `remediation_mock_items_exam_target_uq`
ON `remediation_mock_items` (`mock_exam_id`,`target_id`);
--> statement-breakpoint
ALTER TABLE `remediation_mock_submissions`
ADD COLUMN `formal_mastery` integer DEFAULT false NOT NULL
CHECK (`formal_mastery`=false);
--> statement-breakpoint
INSERT INTO `remediation_assessment_items` (
	`id`,`content_card_id`,`purpose`,`difficulty`,`prompt_text`,`options_json`,
	`expected_answer`,`explanation`,`answer_normalization`,`source_kind`,
	`release_status`,`version`
) VALUES
('assess-complex-locus-v1','rem-card-complex-v1','independent_comprehensive','gaokao','若复数 z 满足 |z-(1+i)|=2，则 |z+1| 的最小值为（ ）。','["A. √5-2","B. 2","C. √5","D. √5+2"]','A','z 对应的点在以 (1,1) 为圆心、半径为 2 的圆上。点 (-1,0) 到圆心的距离为 √5，故到圆上点的最短距离为 √5-2。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-complex-conjugate-v1','rem-card-complex-v1','independent_comprehensive','gaokao','若复数 z 满足 z+2·共轭z=3+i，则 |z|=（ ）。','["A. 1","B. √2","C. 2","D. √5"]','B','令 z=a+bi，则 z+2·共轭z=3a-bi=3+i，解得 a=1、b=-1，所以 |z|=√2。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-approx-ceiling-v1','rem-card-approximation-v1','independent_comprehensive','gaokao','每段材料长 36√2 米，取 √2≈1.414。累计长度达到至少 5000 米，最少需要完整材料（ ）段。','["A. 97","B. 98","C. 99","D. 100"]','C','每段约长 50.904 米；98 段共 4988.592 米，不足 5000 米，99 段共 5039.496 米，故选 99。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-approx-floor-v1','rem-card-approximation-v1','independent_comprehensive','gaokao','每件产品耗材 25√5 厘米，取 √5≈2.236。现有 5000 厘米材料，最多可制作完整产品（ ）件。','["A. 88","B. 89","C. 90","D. 91"]','B','每件耗材约 55.9 厘米；89 件需 4975.1 厘米，90 件需 5031 厘米，故最多制作 89 件。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-ellipse-point-ecc-v1','rem-card-ellipse-v1','independent_comprehensive','gaokao','椭圆 x²/a²+y²/b²=1（a>b>0）的离心率为 √3/2，且点 (2,1) 在椭圆上，则 a²=（ ）。','["A. 4","B. 6","C. 8","D. 10"]','C','由 e²=3/4 得 b²=a²(1-e²)=a²/4。代入点 (2,1)，有 4/a²+1/(a²/4)=8/a²=1，故 a²=8。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-ellipse-tangent-v1','rem-card-ellipse-v1','independent_comprehensive','gaokao','直线 y=kx+3 与椭圆 x²/9+y²/4=1 相切，则 k²=（ ）。','["A. 1/9","B. 1/3","C. 1/2","D. 5/9"]','D','联立消元得 (4+9k²)x²+54kx+45=0。相切时判别式为 0，即 1296k²-720=0，所以 k²=5/9。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-monotonicity-rational-v1','rem-card-monotonicity-v1','independent_comprehensive','gaokao','函数 f(x)=x+a/x（x>0）在 [2,+∞) 上严格递增，则 a 的取值范围是（ ）。','["A. a<4","B. a≤4","C. a≥4","D. a>4"]','B','f′(x)=(x²-a)/x²。要在 x≥2 时恒有 f′(x)≥0，需 a≤4；a=4 时仅在端点导数为 0，函数仍严格递增。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-monotonicity-exp-v1','rem-card-monotonicity-v1','independent_comprehensive','gaokao','函数 f(x)=x²e^(-x)（x>0）的单调性为（ ）。','["A. 在 (0,+∞) 上递增","B. 在 (0,+∞) 上递减","C. 在 (0,2) 上递增，在 (2,+∞) 上递减","D. 在 (0,2) 上递减，在 (2,+∞) 上递增"]','C','f′(x)=xe^(-x)(2-x)。当 0<x<2 时导数为正，当 x>2 时导数为负。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-derivative-ln-boundary-v1','rem-card-derivative-parameter-v1','independent_comprehensive','gaokao','若对任意 x>0 都有 ln x≤a(x-1)，则 a 的值为（ ）。','["A. 0","B. 1/2","C. 1","D. e-1"]','C','x>1 时要求 a≥ln x/(x-1)，其上确界为 1；0<x<1 时除以负数后要求 a≤ln x/(x-1)，其下确界为 1。因此 a=1，且 ln x≤x-1 保证充分性。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-derivative-cubic-roots-v1','rem-card-derivative-parameter-v1','independent_comprehensive','gaokao','方程 x³-3x+a=0 恰有三个不同实根，则 a 的取值范围是（ ）。','["A. [-2,2]","B. (-2,2)","C. (-∞,-2]∪[2,+∞)","D. R"]','B','设 h(x)=x³-3x+a。要有三个不同实根，需极大值 h(-1)=a+2>0 且极小值 h(1)=a-2<0，故 -2<a<2。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-telescoping-odd-v1','rem-card-telescoping-v1','independent_comprehensive','gaokao','Σ(k=1 到 n) 1/[(2k-1)(2k+1)]（n≥1）等于（ ）。','["A. n/(2n+1)","B. 2n/(2n+1)","C. n/(n+1)","D. 1/(2n+1)"]','A','通项等于 1/2·[1/(2k-1)-1/(2k+1)]，相消后为 1/2·[1-1/(2n+1)]=n/(2n+1)。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-telescoping-root-v1','rem-card-telescoping-v1','independent_comprehensive','gaokao','Sₙ=Σ(k=1 到 n) 1/[√(k+1)+√(k-1)]（n≥2），则 Sₙ=（ ）。','["A. √(n+1)-1","B. [√n+√(n+1)]/2","C. [√n+√(n+1)-1]/2","D. [√n+√(n+1)-√2]/2"]','C','通项有理化为 [√(k+1)-√(k-1)]/2，跨两项相消后只剩 [√n+√(n+1)-1]/2。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-multiple-polynomial-v1','rem-card-multiple-choice-v1','independent_comprehensive','gaokao','设 h(x)=x³-3x。判断：①h 是奇函数；②h 在 R 上递增；③h(x)=0 有 3 个不同实根；④h 在 [-1,1] 上的最大值为 2。正确陈述的完整集合是（ ）。','["A. {①,③}","B. {①,②,③}","C. {①,③,④}","D. {②,④}"]','C','①正确；h′(x)=3x²-3 在 (-1,1) 内为负，②错误；零点为 -√3、0、√3，③正确；h 在 [-1,1] 上递减且 h(-1)=2，④正确。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-multiple-probability-v1','rem-card-multiple-choice-v1','independent_comprehensive','gaokao','设相关期望与方差均存在。判断：①独立事件 A、B 有 P(A∩B)=P(A)P(B)；②P(A∩B)=0 必能推出 A、B 独立；③E(X+Y)=E(X)+E(Y)；④Var(X+Y)=Var(X)+Var(Y) 恒成立。正确陈述的完整集合是（ ）。','["A. {①}","B. {①,③}","C. {①,②,③}","D. {①,③,④}"]','B','①是独立事件定义；②可用概率均非零的互斥事件反驳；③期望线性恒成立；④还需要协方差为 0。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-prob-order-tail-v1','rem-card-probability-order-v1','independent_comprehensive','gaokao','三项独立尝试的成功率分别为 0.7、0.4、0.2，同成本且首次成功即停止。按最优顺序尝试时，实际尝试次数的期望为（ ）。','["A. 1.42","B. 1.48","C. 1.52","D. 1.60"]','B','按成功率降序尝试。E(N)=1+(1-0.7)+(1-0.7)(1-0.4)=1+0.3+0.18=1.48。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-prob-order-cost-v1','rem-card-probability-order-v1','independent_comprehensive','gaokao','独立尝试 A 的成功率为 0.6、耗时 2 分钟，B 的成功率为 0.8、耗时 4 分钟。首次成功即停止，若首项失败再做另一项。期望总耗时较小的方案与数值是（ ）。','["A. A→B，3.6 分钟","B. B→A，4.4 分钟","C. A→B，4.4 分钟","D. 两者均为 4.0 分钟"]','A','A 先时，期望耗时为 2+0.4×4=3.6 分钟；B 先时为 4+0.2×2=4.4 分钟。','choice_uppercase','platform_synthesis_draft','demo_only',1);
