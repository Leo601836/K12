import { notFound } from "next/navigation";

import { getRuntimeValue } from "../../../lib/runtime-env";
import { internalPreviewApprovalPresentation } from "../../../lib/internal-preview-approval";
import { MethodologyPreviewClient } from "./methodology-preview-client";

export const dynamic = "force-dynamic";

export default function InternalMethodologyPreviewPage() {
  if (getRuntimeValue("METHODOLOGY_INTERNAL_REVIEW_ENABLED") !== "1") {
    notFound();
  }

  return (
    <MethodologyPreviewClient
      ownerApproval={internalPreviewApprovalPresentation(
        "methodology_analysis_candidates",
      )}
    />
  );
}
