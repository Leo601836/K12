import { notFound } from "next/navigation";

import { getRuntimeValue } from "../../../lib/runtime-env";
import { internalPreviewApprovalPresentation } from "../../../lib/internal-preview-approval";
import { MethodologyStudentPreviewClient } from "./methodology-student-preview-client";

export const dynamic = "force-dynamic";

export default function InternalMethodologyStudentPreviewPage() {
  if (getRuntimeValue("METHODOLOGY_INTERNAL_REVIEW_ENABLED") !== "1") {
    notFound();
  }

  return (
    <MethodologyStudentPreviewClient
      ownerApproval={internalPreviewApprovalPresentation(
        "methodology_analysis_candidates",
      )}
    />
  );
}
