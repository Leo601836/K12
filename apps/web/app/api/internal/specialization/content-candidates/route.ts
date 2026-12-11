import { desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../../db";
import {
  specializationContentCandidateQueue,
  specializationContentCandidateQueueEvents,
} from "../../../../../db/schema";
import { jsonResponse, publicError } from "../../../../../lib/http";
import {
  authorizeInternalMethodologyRequest,
  internalMethodologyAccessConfig,
} from "../../../../../lib/internal-methodology-access";
import { internalPreviewApprovalPresentation } from "../../../../../lib/internal-preview-approval";
import { getRuntimeValue } from "../../../../../lib/runtime-env";

export async function GET(request: Request) {
  const access = await authorizeInternalMethodologyRequest(
    request,
    internalMethodologyAccessConfig(getRuntimeValue),
  );
  if (!access.ok) {
    const headers = access.status === 401
      ? { "WWW-Authenticate": 'Bearer realm="specialization-content-review"' }
      : undefined;
    return jsonResponse(
      { error: accessErrorMessage(access.reason) },
      { status: access.status, headers },
    );
  }

  try {
    const db = getDb();
    const candidates = await db
      .select()
      .from(specializationContentCandidateQueue)
      .where(eq(specializationContentCandidateQueue.reviewStatus, "pending_review"))
      .orderBy(desc(specializationContentCandidateQueue.createdAt))
      .limit(100);
    const events = candidates.length === 0
      ? []
      : await db
          .select()
          .from(specializationContentCandidateQueueEvents)
          .where(
            inArray(
              specializationContentCandidateQueueEvents.candidateId,
              candidates.map((candidate) => candidate.id),
            ),
          )
          .orderBy(desc(specializationContentCandidateQueueEvents.createdAt));
    const eventsByCandidate = new Map<string, typeof events>();
    for (const event of events) {
      const current = eventsByCandidate.get(event.candidateId) ?? [];
      current.push(event);
      eventsByCandidate.set(event.candidateId, current);
    }

    return jsonResponse({
      boundary: "internal_candidate_briefs_only_not_student_facing_or_product_eligible",
      ownerApproval: internalPreviewApprovalPresentation(
        "specialization_content_candidates",
      ),
      candidateOnly: true,
      productEligible: false,
      humanReviewRequired: true,
      candidates: candidates.map((candidate) => ({
        id: candidate.id,
        programId: candidate.programId,
        programTopicId: candidate.programTopicId,
        gapId: candidate.gapId,
        canonicalNodeId: candidate.canonicalNodeId,
        requestedTopic: candidate.requestedTopic,
        normalizedTopic: candidate.normalizedTopic,
        candidateKind: candidate.candidateKind,
        candidateBrief: safeJsonObject(candidate.candidatePayloadJson),
        workflowStatus: candidate.workflowStatus,
        reviewStatus: candidate.reviewStatus,
        humanReviewRequired: true,
        productEligible: false,
        formalMastery: false,
        agentVersion: candidate.agentVersion,
        createdAt: candidate.createdAt.toISOString(),
        events: (eventsByCandidate.get(candidate.id) ?? []).map((event) => ({
          id: event.id,
          eventType: event.eventType,
          actorKind: event.actorKind,
          reviewerRef: event.reviewerRef,
          evidence: safeJsonObject(event.evidenceJson),
          createdAt: event.createdAt.toISOString(),
        })),
      })),
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function safeJsonObject(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function accessErrorMessage(reason: string) {
  if (reason === "disabled") return "内部审阅入口未启用";
  if (reason === "misconfigured") return "内部审阅入口配置不完整";
  if (reason === "missing_credentials") return "需要内部审阅凭据";
  return "当前账号或凭据无内部审阅权限";
}
