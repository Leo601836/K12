"use client";

import { FormEvent, useState } from "react";

import styles from "./methodology-student-preview.module.css";

type StudentPreviewContext = {
  title?: string;
  grade?: string;
  track?: string;
  subject?: string;
};

type StudentPreviewBranch = {
  teacherName?: string | null;
  candidateType?: string | null;
  steps?: string[];
  methodLabels?: string[];
  gradeStages?: string[];
  supportBoundary?: string | null;
  unsupported?: string[];
  decisionStatus?: string;
};

type TeachingAgentSummary = {
  role?: string;
  contribution?: string;
};

type TeachingWorkflowStep = {
  step?: number;
  title?: string;
  action?: string;
};

type TeachingSelectionRule = {
  signal?: string;
  choose?: string;
  check?: string;
};

type TeachingMethodStep = {
  title?: string;
  action?: string;
};

type TeachingMethodCard = {
  id?: string;
  sourceClass?: string;
  teacherEvidenceCoverage?: string;
  knowledgeNodeId?: string;
  knowledgePoint?: string;
  learningGoal?: string;
  examPoints?: string[];
  questionTypes?: string[];
  techniques?: string[];
  signals?: string[];
  steps?: TeachingMethodStep[];
  tips?: string[];
  selfChecks?: string[];
  pitfalls?: string[];
  boundaries?: string[];
  workedExample?: {
    question?: string;
    walkthrough?: string[];
  };
};

type StudentTeachingMethodology = {
  sourceClass?: string;
  contentStatus?: string;
  recommendationStatus?: string;
  studentFacingEligible?: boolean;
  publicationEligible?: boolean;
  agentCount?: number;
  agents?: TeachingAgentSummary[];
  title?: string;
  subtitle?: string;
  sourceLabel?: string;
  statusLabel?: string;
  workflow?: TeachingWorkflowStep[];
  selectionGuide?: TeachingSelectionRule[];
  methods?: TeachingMethodCard[];
  practiceFlow?: string[];
};

type StudentPreviewCandidate = {
  reviewBoundary?: string;
  agreementStatus?: string;
  evidenceGateStatus?: string;
  productGateStatus?: string;
  finalStatus?: string;
  recommendationStatus?: string | null;
  studentFacingEligible?: boolean;
  publicationEligible?: boolean;
  gradeBoundaryStatus?: string;
  remainingHumanGates?: string[];
  branches?: StudentPreviewBranch[];
  synthesis?: {
    mode?: string | null;
    gaps?: string[];
    hasUnifiedSteps?: boolean;
    hasSelectionMatrix?: boolean;
    hasSelfChecks?: boolean;
    hasCommonErrors?: boolean;
  };
  reviewer?: {
    baselineLockedBeforeUpstream?: boolean;
    claimBoundaryViolationsFound?: boolean;
    evidenceRefsCompleteForClaimedScope?: boolean;
    extractorCoverageComplete?: boolean;
    fusionClaimCoverageComplete?: boolean;
    allowedUse?: string;
  };
  teachingMethodology?: StudentTeachingMethodology | null;
};

type StudentPreviewResponse = {
  boundary?: string;
  ownerApproval?: OwnerApprovalPresentation;
  presentation?: string;
  context?: StudentPreviewContext;
  candidates?: StudentPreviewCandidate[];
  error?: string;
};

type OwnerApprovalPresentation = {
  decision: "owner_approved_for_internal_preview";
  statusLabel: string;
  policyVersion: string;
  coverageMode: "continuous_candidate_scope";
  boundary: string;
};

const defaultReleaseId = "kg-release-g3-gaokao-math-v1";
const defaultNodeId = "g3-math-sequences";

export function MethodologyStudentPreviewClient({
  ownerApproval,
}: {
  ownerApproval: OwnerApprovalPresentation;
}) {
  const [releaseId, setReleaseId] = useState(defaultReleaseId);
  const [nodeId, setNodeId] = useState(defaultNodeId);
  const [token, setToken] = useState("");
  const [result, setResult] = useState<StudentPreviewResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "ready">(
    "idle",
  );

  async function loadCandidates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reviewToken = token;
    setToken("");
    setStatus("loading");
    setResult(null);
    const query = new URLSearchParams({
      releaseId,
      nodeId,
      presentation: "student",
    });
    try {
      const response = await fetch(
        `/api/internal/methodology/analysis-candidates?${query}`,
        {
          cache: "no-store",
          credentials: "same-origin",
          headers: reviewToken
            ? { Authorization: `Bearer ${reviewToken}` }
            : undefined,
        },
      );
      const payload = (await response.json()) as StudentPreviewResponse;
      setResult(payload);
      setStatus(response.ok ? "ready" : "error");
    } catch {
      setResult({ error: "内部候选读取失败，请确认本地服务仍在运行。" });
      setStatus("error");
    }
  }

  const candidates = result?.candidates ?? [];
  const previewContext = result?.context ?? {
    title: "数列",
    grade: "g3",
    track: "gaokao",
    subject: "math",
  };

  return (
    <div className={`${styles.shell} studentMethodologyShell`}>
      <a className={styles.skipLink} href="#mainContent">
        跳到主要内容
      </a>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <a className={styles.logo} href="/product/" aria-label="返回学生产品首页">
            <span className={styles.logoMark}>智</span>
            <span>
              <strong>智胜高中AI</strong>
              <small>三赛道智能教与学</small>
            </span>
          </a>
          <nav className={styles.nav} aria-label="学生学习路径预演">
            {[
              "试卷中心",
              "诊断报告",
              "补弱计划",
              "专项训练",
              "再测验证",
            ].map((item, index) => (
              <span
                className={index === 2 ? styles.navActive : styles.navItem}
                key={item}
              >
                <span className={styles.stepNum}>{index + 1}</span>
                {item}
              </span>
            ))}
          </nav>
          <a className={styles.productReturn} href="/product/">
            公开学生产品
          </a>
          <div className={styles.userChip} aria-label="内部审阅身份">
            <span className={styles.avatar}>审</span>
            <span>
              <strong>内部审阅</strong>
              <small>学生界面预演</small>
            </span>
          </div>
        </div>
      </header>

      <section className={styles.contextShell} aria-label="学习上下文">
        <div className={styles.contextInner}>
          <ContextChoice label="学习年级" value={gradeLabel(previewContext.grade)} />
          <ContextChoice label="学习赛道" value={trackLabel(previewContext.track)} />
          <ContextChoice label="学科" value={subjectLabel(previewContext.subject)} />
          <ContextChoice label="当前知识点" value={previewContext.title ?? "知识节点"} />
        </div>
      </section>

      <div
        className={styles.reviewBoundary}
        data-review-boundary="internal-student-simulation"
        role="alert"
      >
        <strong>{ownerApproval.statusLabel} · 内部审阅模拟学生界面</strong>
        <span>
          当前内容已获所有者内部预览批准，但仍待人工审核、未获权利批准、未向学生发布，也不是正式推荐；所有学习动作保持关闭。合同有效的新候选自动适用，拒绝或隔离项不适用。
        </span>
      </div>

      <main className={styles.page} id="mainContent" tabIndex={-1}>
        <details className={styles.accessPanel} open={status !== "ready"}>
          <summary>内部审阅访问</summary>
          <form className={styles.accessForm} onSubmit={loadCandidates}>
            <label>
              <span>图谱发布 ID</span>
              <input
                value={releaseId}
                onChange={(event) => setReleaseId(event.target.value)}
                required
                maxLength={120}
                readOnly
              />
            </label>
            <label>
              <span>知识节点 ID</span>
              <input
                value={nodeId}
                onChange={(event) => setNodeId(event.target.value)}
                required
                maxLength={120}
                readOnly
              />
            </label>
            <label>
              <span>本地审阅令牌</span>
              <input
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
                maxLength={512}
              />
            </label>
            <button type="submit" disabled={status === "loading"}>
              {status === "loading" ? "正在生成…" : "生成内部学生视图"}
            </button>
          </form>
        </details>

        {result?.error ? (
          <p className={styles.error} role="alert">
            {result.error}
          </p>
        ) : null}

        {status === "ready" && candidates.length === 0 ? (
          <section className={styles.emptyState}>
            <strong>当前节点没有可供内部预演的候选</strong>
            <p>只有当前 gate 仍为 internal_preview 的最新决议才会出现在这里。</p>
          </section>
        ) : null}

        {status === "ready"
          ? candidates.map((candidate, index) => (
              <StudentCandidateView
                candidate={candidate}
                context={previewContext}
                key={`${candidate.reviewBoundary ?? "candidate"}-${index}`}
              />
            ))
          : null}
      </main>

      <footer className={styles.footer}>
        <span>智胜高中AI · 方法路径学生界面同构预览</span>
        <span>真实学生端只允许读取已批准内容；本页面始终保持内部隔离。</span>
      </footer>
    </div>
  );
}

function ContextChoice({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.contextChoice}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StudentCandidateView({
  candidate,
  context,
}: {
  candidate: StudentPreviewCandidate;
  context: StudentPreviewContext;
}) {
  const branches = candidate.branches ?? [];
  const teachingMethodology = candidate.teachingMethodology;
  const teachingMethodCount = teachingMethodology?.methods?.length ?? 0;
  const missingSections = [
    !candidate.synthesis?.hasUnifiedSteps ? "统一方法步骤" : null,
    !candidate.synthesis?.hasSelectionMatrix ? "方法选择规则" : null,
    !candidate.synthesis?.hasSelfChecks ? "自检点" : null,
    !candidate.synthesis?.hasCommonErrors ? "常见错误" : null,
    "反例与失效条件",
  ].filter((item): item is string => Boolean(item));

  return (
    <>
      <div className={styles.contextLine}>
        <span className={styles.tagTrack}>{gradeLabel(context.grade)}</span>
        <span className={styles.tagTrack}>{trackLabel(context.track)}</span>
        <span className={styles.tag}>{subjectLabel(context.subject)}</span>
        <span className={styles.tag}>{context.title ?? "知识节点"}</span>
        <span className={styles.tagWarning}>待教研审核</span>
      </div>

      <section className={styles.hero}>
        <div className={styles.heroGrid}>
          <div>
            <p className={styles.eyebrow}>方法路径 · 内部学生视图预演</p>
            <h1>
              {teachingMethodology?.title ?? `${context.title ?? "知识节点"}方法路径`}
            </h1>
            <p className={styles.heroLead}>
              {teachingMethodology?.subtitle ??
                "当前只能展示公开证据明确支持的活动顺序、课程顺序和方法标签；不能把它们合并成统一解法。"}
            </p>
            <div className={styles.heroNotice}>
              <span>本轮已经形成的内部候选</span>
              <strong>
                {teachingMethodCount > 0
                  ? `${teachingMethodCount} 个知识点方法卡 + ${teachingMethodology?.selectionGuide?.length ?? 0} 条选法规则`
                  : `先完成 ${candidate.remainingHumanGates?.length ?? 0} 项人工门禁，再决定是否进入真实学生产品`}
              </strong>
            </div>
          </div>
          <aside className={styles.heroSide}>
            <small>当前可用范围</small>
            <strong>仅内部预演</strong>
            <p>学生端：未开放</p>
            <div className={styles.heroMetrics}>
              <span>证据门禁：{gateLabel(candidate.evidenceGateStatus)}</span>
              <span>产品门禁：{gateLabel(candidate.productGateStatus)}</span>
              <span>最终状态：{gateLabel(candidate.finalStatus)}</span>
              <span>推荐状态：{gateLabel(candidate.recommendationStatus)}</span>
            </div>
          </aside>
        </div>
      </section>

      {teachingMethodology ? (
        <TeachingMethodologyView methodology={teachingMethodology} />
      ) : null}

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>教师公开证据的三 Agent 审查链</h2>
            <p>这一层只说明教师证据实际支持到哪里，不把平台新编算法归因给教师。</p>
          </div>
          <span className={styles.tagWarning}>
            {gateLabel(candidate.agreementStatus)}
          </span>
        </div>
        <div className={styles.agentGrid}>
          <article className={styles.agentCard}>
            <span>Agent 1 · Extractor</span>
            <strong>提取 {branches.length} 条署名候选分支</strong>
            <p>只保留公开证据支持的活动顺序、课程顺序与方法标签。</p>
          </article>
          <article className={styles.agentCard}>
            <span>Agent 2 · Fusion</span>
            <strong>互补分支，不能合成统一算法</strong>
            <p>统一步骤、选法规则、自检与常见错误仍缺少证据。</p>
          </article>
          <article className={styles.agentCard}>
            <span>Agent 3 · Reviewer</span>
            <strong>
              {candidate.reviewer?.claimBoundaryViolationsFound
                ? "发现边界问题，投影应停止"
                : "独立复核未发现越界主张"}
            </strong>
            <p>
              基线先锁定；Extractor 来源覆盖
              {candidate.reviewer?.extractorCoverageComplete ? "完整" : "待确认"}，
              Fusion 主张覆盖
              {candidate.reviewer?.fusionClaimCoverageComplete ? "完整" : "待确认"}。
            </p>
          </article>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>候选方法路径</h2>
            <p>来源署名只说明证据归属，不代表教师推荐或平台推荐。</p>
          </div>
          <span className={styles.tagWarning}>{branches.length} 条候选分支</span>
        </div>
        <div className={styles.branchGrid}>
          {branches.map((branch, index) => (
            <article className={styles.branchCard} key={`${branch.teacherName}-${index}`}>
              <div className={styles.branchHead}>
                <div>
                  <span>来源归因</span>
                  <h3>{branch.teacherName ?? "来源待确认"}</h3>
                </div>
                <span className={styles.reviewPill}>待教研审核</span>
              </div>
              <p className={styles.branchType}>{branchTitle(branch.candidateType)}</p>
              <div className={styles.gradeRow}>
                {(branch.gradeStages ?? ["unknown"]).map((grade) => (
                  <span key={grade}>{gradeStageLabel(grade)}</span>
                ))}
              </div>
              <ol className={styles.stepList}>
                {(branch.steps ?? []).map((step, stepIndex) => (
                  <li key={`${step}-${stepIndex}`}>
                    <span>{stepIndex + 1}</span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
              {(branch.methodLabels ?? []).length > 0 ? (
                <div className={styles.methodBlock}>
                  <h4>公开方法标签</h4>
                  <div className={styles.methodTags}>
                    {branch.methodLabels?.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className={styles.supportBoundary}>
                <strong>证据支持边界</strong>
                <span>{supportBoundaryLabel(branch.supportBoundary)}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.reviewLayout}>
          <article className={styles.card}>
            <div className={styles.cardKicker}>Fusion 结论的学生表达预演</div>
            <h2>当前不能合并成一套统一方法</h2>
            <p>
              {branches.length} 条分支在同一“{context.title ?? "知识节点"}”节点下互补，但现有证据没有证明它们共享同一内部算法。
            </p>
            <div className={styles.missingGrid}>
              {missingSections.map((item) => (
                <div key={item}>
                  <span>尚无证据</span>
                  <strong>{item}</strong>
                </div>
              ))}
            </div>
            <ul className={styles.gapList}>
              {(candidate.synthesis?.gaps ?? []).map((gap) => (
                <li key={gap}>{gapLabel(gap)}</li>
              ))}
            </ul>
          </article>

          <aside className={styles.card}>
            <div className={styles.cardKicker}>发布门禁</div>
            <h2>真实学生端仍未开放</h2>
            <div className={styles.statusList}>
              <StatusRow label="学生可见资格" value={candidate.studentFacingEligible ? "已通过" : "未通过"} />
              <StatusRow label="发布资格" value={candidate.publicationEligible ? "已通过" : "未通过"} />
              <StatusRow label="推荐资格" value={gateLabel(candidate.recommendationStatus)} />
              <StatusRow label="年级边界" value={gradeBoundaryLabel(candidate.gradeBoundaryStatus)} />
              <StatusRow label="三 Agent 共识" value={gateLabel(candidate.agreementStatus)} />
              <StatusRow label="最终状态" value={gateLabel(candidate.finalStatus)} />
            </div>
            <h3 className={styles.gateTitle}>仍需人工完成</h3>
            <ul className={styles.gateList}>
              {(candidate.remainingHumanGates ?? []).map((gate) => (
                <li key={gate}>{humanGateLabel(gate)}</li>
              ))}
            </ul>
            <div className={styles.actionLock}>
              <strong>学生动作全部关闭</strong>
              <span>学习计划接入、训练接入和 AI Tutor 引用均须审核后开放。</span>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

function TeachingMethodologyView({
  methodology,
}: {
  methodology: StudentTeachingMethodology;
}) {
  const methods = methodology.methods ?? [];
  const workflow = methodology.workflow ?? [];
  const selectionGuide = methodology.selectionGuide ?? [];

  return (
    <>
      <section className={styles.section} data-teaching-methodology="three-agent">
        <div className={styles.sectionHeading}>
          <div>
            <h2>本轮 3 Agent 的可教学结果</h2>
            <p>{methodology.sourceLabel ?? "平台教学综合候选"}</p>
          </div>
          <span className={styles.tagWarning}>
            {methodology.statusLabel ?? "待教研审核"}
          </span>
        </div>
        <div className={styles.agentGrid}>
          {(methodology.agents ?? []).map((agent, index) => (
            <article className={styles.agentCard} key={`${agent.role}-${index}`}>
              <span>Agent {index + 1} · {teachingAgentLabel(agent.role)}</span>
              <strong>{teachingAgentHeadline(agent.role, methods)}</strong>
              <p>{agent.contribution ?? "分析贡献待确认。"}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>数列题统一六步流程</h2>
            <p>这是一套检查流程，不是“万能秒杀公式”；每一步都要求留下可核对的数学产物。</p>
          </div>
          <span className={styles.tagTrack}>{workflow.length} 步</span>
        </div>
        <ol className={styles.workflowGrid}>
          {workflow.map((item, index) => (
            <li key={`${item.title}-${index}`}>
              <span>{item.step ?? index + 1}</span>
              <div>
                <strong>{item.title ?? "步骤待确认"}</strong>
                <p>{item.action ?? "步骤内容待确认。"}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>看到什么结构，选什么方法</h2>
            <p>先找题面信号，再说明选法理由，最后检查该方法最容易失效的边界。</p>
          </div>
          <span className={styles.tagTrack}>{selectionGuide.length} 条选法规则</span>
        </div>
        <div className={styles.selectionTable} role="table" aria-label="数列方法选择规则">
          <div className={styles.selectionHead} role="row">
            <strong role="columnheader">题面信号</strong>
            <strong role="columnheader">首选方法</strong>
            <strong role="columnheader">必须检查</strong>
          </div>
          {selectionGuide.map((item, index) => (
            <div className={styles.selectionRow} role="row" key={`${item.signal}-${index}`}>
              <span role="cell">{item.signal}</span>
              <strong role="cell">{item.choose}</strong>
              <span role="cell">{item.check}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>知识点 × 考点 × 做题方法</h2>
            <p>每张卡都包含识别信号、逐步解法、技巧、自检、易错点、边界和一个完整例子。</p>
          </div>
          <span className={styles.tagTrack}>{methods.length} 个知识点</span>
        </div>
        <div className={styles.methodCardStack}>
          {methods.map((method, index) => (
            <TeachingMethodCardView
              key={method.id ?? `${method.knowledgePoint}-${index}`}
              method={method}
              index={index}
            />
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <article className={styles.practiceCard}>
          <div>
            <div className={styles.cardKicker}>从“看懂”到“会做”</div>
            <h2>例题之后不是立刻判定掌握</h2>
            <p>按同构、迁移、混合选法和独立再测逐级验证；页面当前只预演流程，不写入学生进度。</p>
          </div>
          <ol className={styles.practiceRail}>
            {(methodology.practiceFlow ?? []).map((item, index) => (
              <li key={`${item}-${index}`}>
                <span>{index + 1}</span>
                <p>{item}</p>
              </li>
            ))}
          </ol>
        </article>
      </section>
    </>
  );
}

function TeachingMethodCardView({
  method,
  index,
}: {
  method: TeachingMethodCard;
  index: number;
}) {
  return (
    <details className={styles.teachingMethodCard} open={index === 0}>
      <summary>
        <div>
          <span>知识点 {index + 1}</span>
          <h3>{method.knowledgePoint ?? "知识点待确认"}</h3>
          <p>{method.learningGoal}</p>
        </div>
        <strong>{method.examPoints?.length ?? 0} 个关联考点</strong>
      </summary>
      <div className={styles.teachingMethodBody}>
        <div className={styles.methodMetaRow}>
          <div>
            <span>题型</span>
            <div className={styles.methodTags}>
              {(method.questionTypes ?? []).map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
          <div>
            <span>方法工具</span>
            <div className={styles.methodTags}>
              {(method.techniques ?? []).map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.examPointBlock}>
          <strong>挂载考点</strong>
          <div>
            {(method.examPoints ?? []).map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>

        <div className={styles.signalBlock}>
          <h4>先看这些识别信号</h4>
          <ul>
            {(method.signals ?? []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className={styles.methodStepsBlock}>
          <h4>做题步骤</h4>
          <ol className={styles.stepList}>
            {(method.steps ?? []).map((step, stepIndex) => (
              <li key={`${step.title}-${stepIndex}`}>
                <span>{stepIndex + 1}</span>
                <p>
                  <strong>{step.title}</strong>
                  {step.action}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.workedExample}>
          <span>完整例子</span>
          <h4>{method.workedExample?.question ?? "例题待教研补充"}</h4>
          <ol>
            {(method.workedExample?.walkthrough ?? []).map((item, stepIndex) => (
              <li key={`${item}-${stepIndex}`}>{item}</li>
            ))}
          </ol>
        </div>

        <div className={styles.methodSupportGrid}>
          <MethodSupportList title="技巧" items={method.tips} tone="tip" />
          <MethodSupportList title="提交前自检" items={method.selfChecks} tone="check" />
          <MethodSupportList title="常见易错" items={method.pitfalls} tone="warning" />
          <MethodSupportList title="适用边界" items={method.boundaries} tone="boundary" />
        </div>
      </div>
    </details>
  );
}

function MethodSupportList({
  title,
  items,
  tone,
}: {
  title: string;
  items?: string[];
  tone: "tip" | "check" | "warning" | "boundary";
}) {
  return (
    <section className={styles.methodSupportCard} data-tone={tone}>
      <h4>{title}</h4>
      <ul>
        {(items ?? []).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function teachingAgentLabel(value?: string) {
  const labels: Record<string, string> = {
    method_analyst: "方法提取",
    teaching_mapper: "教学映射",
    independent_reviewer: "独立审校",
  };
  return value ? labels[value] ?? "分析角色" : "分析角色";
}

function teachingAgentHeadline(
  value: string | undefined,
  methods: TeachingMethodCard[],
) {
  if (value === "method_analyst") {
    return `形成 ${methods.length} 个知识点的可执行方法卡`;
  }
  if (value === "teaching_mapper") {
    const examPointCount = new Set(
      methods.flatMap((method) => method.examPoints ?? []),
    ).size;
    return `挂载 ${examPointCount} 个考点与真实学习闭环`;
  }
  if (value === "independent_reviewer") {
    return "补齐特例、反例、自检与失效边界";
  }
  return "分析结果待确认";
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.statusRow}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function branchTitle(value?: string | null) {
  if (value === "learning_activity_sequence") return "例题到同类题迁移的活动顺序";
  if (value === "course_sequence") return "数列课程顺序与方法标签";
  return "方法路径候选";
}

function supportBoundaryLabel(value?: string | null) {
  if (value === "learning_activity_sequence_only") return "仅支持学习活动顺序，不支持内部算法、选法或效果结论。";
  if (value === "course_sequence_and_method_labels_only") return "仅支持课程顺序与公开方法标签，不支持把标签扩写成完整算法。";
  return "证据边界待人工确认。";
}

function gradeStageLabel(value: string) {
  if (value === "g3") return "高三证据范围";
  if (value === "g1") return "高一证据范围";
  if (value === "g2") return "高二证据范围";
  if (value === "all") return "全高中证据范围";
  return "年级待确认";
}

function gapLabel(value: string) {
  const labels: Record<string, string> = {
    no_evidenced_cross_teacher_method_overlap: "未发现跨教师共同方法证据",
    internal_algorithm_not_evidenced: "内部算法没有证据",
    grade_stage_unresolved_for_yishu: "该来源的年级阶段仍待确认",
    one_node_canary_only: "当前仅完成数列单节点试验",
  };
  return labels[value] ?? "仍有未解决的证据缺口";
}

function humanGateLabel(value: string) {
  const labels: Record<string, string> = {
    academic_claim_review: "学术主张审核",
    rights_and_retention_review: "权利与留存审核",
    grade_boundary_review: "年级边界审核",
    recommendation_approval: "推荐批准",
  };
  return labels[value] ?? value;
}

function gateLabel(value?: string | null) {
  const labels: Record<string, string> = {
    ready: "当前范围证据齐备",
    internal_preview: "内部预览",
    human_review_required: "待人工审核",
    candidate_academic_review_required: "待学术审核",
    pending_review: "待审核",
    resolved_after_discussion: "讨论后收敛",
  };
  return value ? labels[value] ?? "待确认" : "待确认";
}

function gradeBoundaryLabel(value?: string | null) {
  if (value === "contains_unknown_source_stage") return "存在来源年级待确认";
  if (value === "requires_human_confirmation") return "仍需人工确认";
  return "待确认";
}

function gradeLabel(value?: string) {
  return value === "g3" ? "高三" : "年级待确认";
}

function trackLabel(value?: string) {
  return value === "gaokao" ? "普通高考" : "赛道待确认";
}

function subjectLabel(value?: string) {
  return value === "math" ? "数学" : "学科待确认";
}
