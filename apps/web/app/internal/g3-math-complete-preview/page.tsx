import { notFound } from "next/navigation";

import preview from "../../../../../data/methodology/analysis-runs/g3-math-complete-preview-20260809.json";
import { internalPreviewApprovalPresentation } from "../../../lib/internal-preview-approval";
import { getRuntimeValue } from "../../../lib/runtime-env";
import styles from "./preview.module.css";

export const dynamic = "force-dynamic";

const difficulty: Record<string,string> = { easy:"基础", easy_medium:"基础—中等", medium:"中等", medium_high:"中等—较难", challenging:"挑战", high:"高难" };
const ownerApproval = internalPreviewApprovalPresentation(
  "g3_math_complete_candidate",
);

export default function G3MathCompletePreviewPage() {
  if (getRuntimeValue("METHODOLOGY_INTERNAL_REVIEW_ENABLED") !== "1") notFound();
  return <main className={styles.page}>
    <header className={styles.hero}>
      <div><span>阶段 0.5 · 内部候选预览</span><h1>2026 河南高三数学完整效果</h1><p>全国一卷 · 12 个模块 · 66 个子知识点 · 19 题结构分析 · 评分表达边界</p></div>
      <a href="/product/">返回学生产品</a>
    </header>
    <section className={styles.warning}><strong>{ownerApproval.statusLabel} · 未正式发布</strong><span>{ownerApproval.boundary} 后续合同有效候选自动适用，拒绝、隔离或阻断项不适用；题干、官方答案和官方逐题评分细则当前覆盖均为 0。</span></section>
    <section className={styles.metrics}>
      <Metric value={preview.coverage.parentDomains} label="知识模块" />
      <Metric value={preview.coverage.knowledgePoints} label="子知识点" />
      <Metric value={preview.coverage.paperQuestions} label="逐题结构" />
      <Metric value={preview.paperProfile.totalScore} label="试卷总分" />
    </section>
    <section className={styles.panel}><h2>三 Agent 本轮输出</h2><div className={styles.agentGrid}>{preview.agents.map((agent,index)=><article key={agent.role}><span>Agent {index+1}</span><h3>{agent.coverage}</h3><p>{agent.contribution}</p></article>)}</div></section>
    <section className={styles.panel}><h2>2026 全国一卷逐题分析</h2><p className={styles.boundary}>{preview.paperProfile.evidenceBoundary}</p><div className={styles.questionGrid}>{preview.questions.map(q=><article key={q.number}><div><b>第 {q.number} 题</b><span>{q.type} · {q.score} 分</span></div><h3>{q.module}</h3><p>{q.focus}</p><div className={styles.tags}>{q.competencies.map(x=><span key={x}>{x}</span>)}</div><small>难度：{difficulty[q.difficulty] ?? q.difficulty} · {q.evidence_level}</small></article>)}</div></section>
    <section className={styles.panel}><h2>阅卷与评分风格</h2><p className={styles.boundary}>{preview.scoringStyle.boundary}</p><ul>{preview.scoringStyle.safePrinciples.map(x=><li key={x}>{x}</li>)}</ul></section>
    <section className={styles.panel}><h2>全部知识点与方法卡</h2><div className={styles.domainStack}>{preview.domains.map(domain=><details key={domain.id}><summary><div><span>{domain.phase}</span><h3>{domain.title}</h3><p>{domain.summary}</p></div><b>{domain.knowledgePoints.length} 个知识点</b></summary><div className={styles.workflow}><strong>模块流程</strong><ol>{domain.workflow.map(x=><li key={x}>{x}</li>)}</ol></div><div className={styles.knowledgeGrid}>{domain.knowledgePoints.map(point=><article key={point.id}><span>{point.id}</span><h4>{point.title}</h4><p>{point.objective}</p><dl><dt>识别信号</dt><dd>{point.analysisTemplate.recognitionSignals.join("、")}</dd><dt>首选方法</dt><dd>{point.analysisTemplate.primaryMethod}</dd><dt>自检</dt><dd>{point.analysisTemplate.selfChecks.join("；")}</dd><dt>易错</dt><dd>{point.analysisTemplate.pitfalls.join("；")}</dd></dl><small>{point.analysisTemplate.boundary}</small></article>)}</div></details>)}</div></section>
  </main>;
}

function Metric({value,label}:{value:number;label:string}) { return <div><strong>{value}</strong><span>{label}</span></div>; }
