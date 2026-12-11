DROP TRIGGER IF EXISTS `remediation_cycles_active_plan_required`;
--> statement-breakpoint
CREATE TRIGGER `remediation_cycles_owned_origin_plan_required`
BEFORE INSERT ON `remediation_cycles`
WHEN NOT EXISTS (
	SELECT 1 FROM `study_plans`
	WHERE `study_plans`.`id`=NEW.`study_plan_id`
		AND `study_plans`.`session_id`=NEW.`session_id`
		AND (
			(`study_plans`.`status`='active' AND NEW.`origin_plan_status`='active')
			OR
			(`study_plans`.`status`='completed' AND NEW.`origin_plan_status`='completed')
		)
)
BEGIN SELECT RAISE(ABORT,'remediation cycle requires an owned active plan or preserved legacy completed plan'); END;
--> statement-breakpoint
INSERT INTO `remediation_content_cards` (`id`,`slug`,`grade`,`track`,`subject`,`topic_key`,`title`,`match_terms_json`,`knowledge_explanation`,`method_steps_json`,`common_mistakes_json`,`source_kind`,`release_status`,`usage_scope`,`disclaimer`,`version`) VALUES
('rem-card-conic-eccentricity-v1','conic-eccentricity-distinction-v1','高三','gaokao','math','conic_eccentricity_distinction','椭圆与双曲线离心率辨析','["双曲线","双曲线离心率","离心率误用","椭圆的离心率公式","离心率公式的区别","圆锥曲线性质混淆","误把离心率","c²=a²+b²","e>1"]','椭圆与双曲线都用 e=c/a，但基本量关系不同：椭圆满足 c²=a²-b² 且 0<e<1；双曲线满足 c²=a²+b² 且 e>1。先辨曲线类型，再确定 a 所在的实轴或长轴方向，不能用 c/b 代替离心率。','["先由方程中的加减号辨认椭圆或双曲线。","按标准式确定 a²、b²；椭圆取较大分母为 a²，双曲线取正项分母为 a²。","椭圆使用 c²=a²-b²，双曲线使用 c²=a²+b²。","统一使用 e=c/a，并用椭圆 e<1、双曲线 e>1 复核。"]','["双曲线仍套用 c²=a²-b²。","把双曲线负项分母当作 a²。","把离心率误写成 c/b。","算出结果后不检查 e 的范围。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；不使用待审方法论，Demo 默认掌握不构成正式掌握。',1),
('rem-card-solution-completeness-v1','solution-completeness-scoring-v1','高三','gaokao','math','solution_completeness_scoring','解答题步骤完整性与评分表达','["步骤完整性","步骤跳跃","未完成最后一问","最后一问","逻辑链","解答题","评分点","作答完整","过程不完整","逐问作答"]','演示中的完整解答按“逐问清单”和“条件→关键公式→推导→结论”组织。每一问都要有可检查的依据；涉及函数、参数或最值时，还要写定义域、端点、分类边界以及必要条件的充分性验证。只写结果、只写“同理”或漏答最后一问，都不能替代完整逻辑链。','["先列出全部小问并在草稿与答题区逐问对应。","每问依次写已知条件、采用的公式或定理、关键推导和明确结论。","函数与参数题补定义域、符号区间、端点和分类边界。","由特殊值取得必要条件后，必须代回或用最值证明充分性。","提交前按小问编号核对是否漏问、跳步或缺少结论。"]','["完成第一问后漏掉后续小问。","只写导数或方程，直接跳到单调性或参数结论。","用必要条件直接充当充分条件。","写“同理可得”却没有给出通项、求和或证明链。"]','platform_synthesis_draft','demo_only','remediation_demo','阶段0.5原创平台合成演示卡：非高考真题、非预测题、非正式题库；本卡是平台演示表达规范，不代表具体地区正式评分细则。',1);
--> statement-breakpoint
INSERT INTO `remediation_exercises` (`id`,`content_card_id`,`tier`,`tier_order`,`prompt_text`,`options_json`,`expected_answer`,`explanation`,`answer_normalization`,`source_kind`,`release_status`) VALUES
('rem-ex-conic-eccentricity-easy-v1','rem-card-conic-eccentricity-v1','easy',1,'双曲线 x²/9-y²/16=1 的离心率为（ ）。','["A. 4/3","B. 5/3","C. 3/5","D. 5/4"]','B','双曲线中 a²=9、b²=16，故 c²=a²+b²=25，e=c/a=5/3>1。','choice_uppercase','platform_synthesis_draft','demo_only'),
('rem-ex-conic-eccentricity-medium-v1','rem-card-conic-eccentricity-v1','medium',2,'椭圆 x²/25+y²/9=1 的离心率为 e₁，双曲线 x²/9-y²/16=1 的离心率为 e₂，则 e₁+e₂=（ ）。','["A. 13/15","B. 29/15","C. 37/15","D. 49/15"]','C','椭圆有 c²=25-9=16，e₁=4/5；双曲线有 c²=9+16=25，e₂=5/3，所以 e₁+e₂=12/15+25/15=37/15。','choice_uppercase','platform_synthesis_draft','demo_only'),
('rem-ex-conic-eccentricity-gaokao-v1','rem-card-conic-eccentricity-v1','gaokao',3,'双曲线 Cₘ：x²/m-y²/(m-4)=1（m>4）的离心率为 √6/2，则 m=（ ）。','["A. 6","B. 8","C. 10","D. 12"]','B','a²=m、b²=m-4，所以 e²=(a²+b²)/a²=(2m-4)/m。由 e²=3/2 得 2-4/m=3/2，解得 m=8。','choice_uppercase','platform_synthesis_draft','demo_only'),
('rem-ex-solution-completeness-easy-v1','rem-card-solution-completeness-v1','easy',1,'一道解答题有两问，作答完整解决第（1）问，却没有回答第（2）问。最准确的评价是（ ）。','["A. 第一问正确即可视为全题完成","B. 未完成全部小问，需要按题号逐问作答","C. 在末尾写“同理”即可代替第二问","D. 只补一个最终答案即可"]','B','解答题应逐问对应；第（1）问正确不能替代第（2）问的过程与结论。','choice_uppercase','platform_synthesis_draft','demo_only'),
('rem-ex-solution-completeness-medium-v1','rem-card-solution-completeness-v1','medium',2,'证明函数在某区间单调时，只写出导数式便直接下结论。最需要补充的是（ ）。','["A. 定义域以及导数在整个目标区间的符号依据","B. 把函数图像画得更大","C. 重抄一遍题目条件","D. 删除导数式只保留结论"]','A','从导数式到单调性结论之间，需要明确函数定义域，并说明导数在整个目标区间内的符号。','choice_uppercase','platform_synthesis_draft','demo_only'),
('rem-ex-solution-completeness-gaokao-v1','rem-card-solution-completeness-v1','gaokao',3,'要证明 x²-2ax+1≥0 对所有 x∈[0,1] 恒成立，仅代入 x=1 得到 a≤1。下一步不可缺少的是（ ）。','["A. 直接把 a≤1 当作充分条件","B. 用区间最值或配方分情况验证 a≤1 的充分性","C. 再任取一个数代入即可","D. 只写“所以结论成立”"]','B','代入 x=1 只得到必要条件。还需验证：a≤0 时函数在区间递增且最小值为 1；0<a≤1 时顶点 x=a 在区间内，最小值 1-a²≥0，因此 a≤1 确为充分条件。','choice_uppercase','platform_synthesis_draft','demo_only');
--> statement-breakpoint
INSERT INTO `remediation_assessment_items` (`id`,`content_card_id`,`purpose`,`difficulty`,`prompt_text`,`options_json`,`expected_answer`,`explanation`,`answer_normalization`,`source_kind`,`release_status`,`version`) VALUES
('assess-conic-hyperbola-ecc-v1','rem-card-conic-eccentricity-v1','independent_comprehensive','gaokao','双曲线 x²/16-y²/9=1 的离心率为（ ）。','["A. 3/4","B. 4/5","C. 5/4","D. 5/3"]','C','a²=16、b²=9，双曲线满足 c²=a²+b²=25，所以 e=c/a=5/4。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-conic-shared-focus-v1','rem-card-conic-eccentricity-v1','independent_comprehensive','gaokao','椭圆 x²/36+y²/b²=1（0<b²<36）与双曲线 x²/9-y²/16=1 的焦距相同，则 b²=（ ）。','["A. 9","B. 11","C. 20","D. 25"]','B','双曲线 c²=9+16=25，焦距为 2c=10。椭圆焦距相同，故 c²=25；又 c²=36-b²，所以 b²=11。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-solution-endpoints-v1','rem-card-solution-completeness-v1','independent_comprehensive','gaokao','求函数在闭区间上的最值时，作答只求出区间内驻点并比较驻点函数值。为补全逻辑，最关键的是（ ）。','["A. 只保留驻点中较大的函数值","B. 计算两个端点函数值，并与有效驻点函数值统一比较","C. 删除闭区间条件","D. 把驻点改称零点"]','B','闭区间最值候选包括端点和区间内有效驻点；必须把所有候选函数值统一比较后再写最大值、最小值及对应点。','choice_uppercase','platform_synthesis_draft','demo_only',1),
('assess-solution-sequence-proof-v1','rem-card-solution-completeness-v1','independent_comprehensive','gaokao','一道两问数列题只完整完成第（1）问；第（2）问仅写“同理可得”，没有公式。最恰当的补充是（ ）。','["A. “同理”二字已经足够","B. 只写第（2）问最终数值","C. 展开通项或递推关系、求和推导，并给出明确结论","D. 再抄一遍第（1）问"]','C','第（2）问必须有可检查的独立推导：写清通项或递推关系，完成求和或证明步骤，再给出与问题对应的结论。','choice_uppercase','platform_synthesis_draft','demo_only',1);
