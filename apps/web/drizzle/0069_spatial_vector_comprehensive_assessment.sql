INSERT INTO `remediation_assessment_items` (
  `id`,`content_card_id`,`purpose`,`difficulty`,`question_type`,`module`,
  `max_points_x100`,`prompt_text`,`options_json`,`expected_answer`,`explanation`,
  `answer_normalization`,`response_schema_json`,`grading_spec_json`,
  `source_kind`,`release_status`,`version`
) VALUES
('assess-spatial-vector-angle-solution-v1','rem-card-spatial-vector-angle-v1','independent_comprehensive','gaokao','solution','空间向量',1000,'平面 α 的法向量为 n₁=(1,1,1)，平面 β 的法向量为 n₂=(1,-1,1)。（1）计算 n₁·n₂ 及两个法向量的模；（2）求两平面锐角 θ 的 cosθ。',NULL,'{"p1":"1;√3,√3","p2":"1/3"}','点积 n₁·n₂=1-1+1=1，两个法向量的模均为 √3。两平面锐角满足 cosθ=|n₁·n₂|/(|n₁||n₂|)=1/3。','trimmed_text','{"kind":"parts","parts":[{"key":"p1","label":"第（1）问"},{"key":"p2","label":"第（2）问"}]}','{"mode":"parts","parts":[{"key":"p1","pointsX100":500,"accepted":["1;√3,√3","1;√3 √3","1,√3,√3"]},{"key":"p2","pointsX100":500,"accepted":["1/3","0.3333"]}]}','platform_synthesis_draft','demo_only',1);
--> statement-breakpoint
INSERT INTO `remediation_explanation_details` (
  `id`,`assessment_item_id`,`explanation_steps_json`,`source_kind`,`release_status`,`detail_version`
) VALUES (
  'assess-spatial-vector-angle-solution-v1-detail-v1',
  'assess-spatial-vector-angle-solution-v1',
  '["目标识别：分别确认两个法向量所属的平面，再用法向量计算平面锐角。","方法选择：先用坐标求点积和模长；平面锐角余弦取点积绝对值除以模长乘积。","分步推导：①n₁·n₂=1×1+1×(-1)+1×1=1；②|n₁|=|n₂|=√(1+1+1)=√3；③两平面锐角满足 cosθ=|1|/(√3×√3)=1/3。","答案核对：第（1）问为点积 1、模长 √3 和 √3；第（2）问 cosθ=1/3。代回公式可得 1/3。","易错提醒：两平面锐角使用法向量点积的绝对值；不要遗漏模长，也不要把平面角和有向法向量夹角混为一谈。"]',
  'platform_synthesis_draft','demo_only',1
);
