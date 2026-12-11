import { jsonResponse } from "../../../../lib/http";
import {
  authorizeInternalMethodologyRequest,
  internalMethodologyAccessConfig,
} from "../../../../lib/internal-methodology-access";
import { allInternalPreviewApprovalPresentations } from "../../../../lib/internal-preview-approval";
import { getRuntimeValue } from "../../../../lib/runtime-env";

export async function GET(request: Request) {
  const access = await authorizeInternalMethodologyRequest(
    request,
    internalMethodologyAccessConfig(getRuntimeValue),
  );
  if (!access.ok) {
    const headers = access.status === 401
      ? { "WWW-Authenticate": 'Bearer realm="internal-preview-approvals"' }
      : undefined;
    return jsonResponse(
      { error: accessErrorMessage(access.reason) },
      { status: access.status, headers },
    );
  }

  const scopes = allInternalPreviewApprovalPresentations();
  return jsonResponse({
    approvalClass: "owner_internal_preview_only",
    decision: "owner_approved_for_internal_preview",
    coverageMode: "continuous_candidate_scope",
    scopeCount: scopes.length,
    automaticForFutureContractValidCandidates: true,
    rejectedOrQuarantinedAutoApproval: false,
    boundary:
      "仅批准受保护内部预览；未批准教研、权利、正式课程、正式掌握、正式评分、公开目录或公网上线。",
    scopes,
  });
}

function accessErrorMessage(reason: string) {
  if (reason === "disabled") return "内部审阅入口未启用";
  if (reason === "misconfigured") return "内部审阅入口配置不完整";
  if (reason === "missing_credentials") return "需要内部审阅凭据";
  return "当前账号或凭据无内部审阅权限";
}
