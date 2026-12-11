"use client";

import { FormEvent, useState } from "react";

type PreviewResponse = {
  boundary?: string;
  ownerApproval?: OwnerApprovalPresentation;
  candidates?: unknown[];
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

export function MethodologyPreviewClient({
  ownerApproval,
}: {
  ownerApproval: OwnerApprovalPresentation;
}) {
  const [releaseId, setReleaseId] = useState(defaultReleaseId);
  const [nodeId, setNodeId] = useState(defaultNodeId);
  const [token, setToken] = useState("");
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "ready">(
    "idle",
  );

  async function loadCandidates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reviewToken = token;
    setToken("");
    setStatus("loading");
    setResult(null);
    const query = new URLSearchParams({ releaseId, nodeId });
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
    const payload = (await response.json()) as PreviewResponse;
    setResult(payload);
    setStatus(response.ok ? "ready" : "error");
  }

  return (
    <main
      style={{
        maxWidth: 960,
        margin: "0 auto",
        padding: "40px 24px 80px",
        fontFamily: "system-ui, sans-serif",
        color: "#172033",
      }}
    >
      <p style={{ color: "#8a4f08", fontWeight: 700, marginBottom: 8 }}>
        {ownerApproval.statusLabel} · 禁止学生端与推荐系统消费
      </p>
      <h1 style={{ marginTop: 0 }}>方法论三 Agent 候选预览</h1>
      <p style={{ lineHeight: 1.7 }}>
        此页面只展示仍待教研、版权和隐私审核的分析候选。页面不会把候选写入公开知识图谱，令牌仅保存在当前页面内存中。
      </p>
      <p style={{ lineHeight: 1.7, padding: 12, background: "#fff7ed" }}>
        {ownerApproval.boundary} 后续新增且通过合同校验的候选自动适用；拒绝、隔离或阻断项不会自动批准。
      </p>
      <ul style={{ lineHeight: 1.8 }}>
        <li>学术主张仍待人工逐项核对。</li>
        <li>来源和权利仅为 link-only，未获得转载或推荐许可。</li>
        <li>一数的年级阶段保持 unknown，不得标成高三专属。</li>
        <li>这里的内部批准不等于教研、权利、正式推荐或发布批准。</li>
      </ul>

      <form
        onSubmit={loadCandidates}
        style={{ display: "grid", gap: 16, margin: "28px 0" }}
      >
        <label style={{ display: "grid", gap: 6 }}>
          图谱发布 ID
          <input
            value={releaseId}
            onChange={(event) => setReleaseId(event.target.value)}
            required
            maxLength={120}
            style={{ padding: 10 }}
          />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          知识节点 ID
          <input
            value={nodeId}
            onChange={(event) => setNodeId(event.target.value)}
            required
            maxLength={120}
            style={{ padding: 10 }}
          />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          本地审阅令牌（托管环境已配置审阅邮箱时可留空）
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="off"
            maxLength={512}
            style={{ padding: 10 }}
          />
        </label>
        <button
          type="submit"
          disabled={status === "loading"}
          style={{ padding: "11px 18px", width: "fit-content" }}
        >
          {status === "loading" ? "读取中…" : "读取内部候选"}
        </button>
      </form>

      {result?.error ? (
        <p role="alert" style={{ color: "#a21d25" }}>
          {result.error}
        </p>
      ) : null}
      {status === "ready" ? (
        <section>
          <h2>候选结果</h2>
          <p>{result?.boundary}</p>
          <p>
            {(result?.ownerApproval ?? ownerApproval).statusLabel} ·
            {(result?.ownerApproval ?? ownerApproval).policyVersion}
          </p>
          <pre
            style={{
              overflow: "auto",
              padding: 16,
              background: "#f3f5f8",
              borderRadius: 8,
              whiteSpace: "pre-wrap",
            }}
          >
            {JSON.stringify(result?.candidates ?? [], null, 2)}
          </pre>
        </section>
      ) : null}
    </main>
  );
}
