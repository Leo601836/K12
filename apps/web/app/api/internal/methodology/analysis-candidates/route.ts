import { and, desc, eq, inArray, sql } from "drizzle-orm";

import g3SequencesTeachingRun from "../../../../../../../data/methodology/analysis-runs/codex-g3-math-sequences-teaching-20260728.json";

import { getDb } from "../../../../../db";
import {
  methodologyAnalysisAgentEvidenceLinks,
  methodologyAnalysisAgentOutputEvents,
  methodologyAnalysisAgentResolutionEvents,
  methodologyAnalysisAgentRuns,
  knowledgeNodes,
} from "../../../../../db/schema";
import { jsonResponse, publicError } from "../../../../../lib/http";
import {
  authorizeInternalMethodologyRequest,
  internalMethodologyAccessConfig,
} from "../../../../../lib/internal-methodology-access";
import { internalPreviewApprovalPresentation } from "../../../../../lib/internal-preview-approval";
import { getRuntimeValue } from "../../../../../lib/runtime-env";

const identifierPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;

export async function GET(request: Request) {
  const access = await authorizeInternalMethodologyRequest(
    request,
    internalMethodologyAccessConfig(getRuntimeValue),
  );
  if (!access.ok) {
    const headers =
      access.status === 401
        ? { "WWW-Authenticate": 'Bearer realm="methodology-internal-review"' }
        : undefined;
    return jsonResponse(
      { error: accessErrorMessage(access.reason) },
      { status: access.status, headers },
    );
  }

  try {
    const ownerApproval = internalPreviewApprovalPresentation(
      "methodology_analysis_candidates",
    );
    const url = new URL(request.url);
    const releaseId = requiredIdentifier(url, "releaseId");
    const nodeId = requiredIdentifier(url, "nodeId");
    const presentation = presentationMode(url);
    const db = getDb();
    const resolutions = await db
      .select({
        id: methodologyAnalysisAgentResolutionEvents.id,
        pipelineId: methodologyAnalysisAgentResolutionEvents.pipelineId,
        releaseId: methodologyAnalysisAgentResolutionEvents.releaseId,
        nodeId: methodologyAnalysisAgentResolutionEvents.nodeId,
        subject: methodologyAnalysisAgentResolutionEvents.subject,
        agreementStatus: methodologyAnalysisAgentResolutionEvents.agreementStatus,
        resolutionJson: methodologyAnalysisAgentResolutionEvents.resolutionJson,
        finalStatus: methodologyAnalysisAgentResolutionEvents.finalStatus,
        evidenceGateStatus:
          methodologyAnalysisAgentResolutionEvents.evidenceGateStatus,
        productGateStatus:
          methodologyAnalysisAgentResolutionEvents.productGateStatus,
        createdAt: methodologyAnalysisAgentResolutionEvents.createdAt,
      })
      .from(methodologyAnalysisAgentResolutionEvents)
      .where(
        and(
          eq(methodologyAnalysisAgentResolutionEvents.releaseId, releaseId),
          eq(methodologyAnalysisAgentResolutionEvents.nodeId, nodeId),
          eq(methodologyAnalysisAgentResolutionEvents.gateSchemaVersion, "v2"),
          eq(
            methodologyAnalysisAgentResolutionEvents.productGateStatus,
            "internal_preview",
          ),
          sql`${methodologyAnalysisAgentResolutionEvents.id} IN (
            SELECT current_gate.id
            FROM methodology_analysis_current_gate_statuses AS current_gate
            WHERE current_gate.release_id=${releaseId}
              AND current_gate.node_id=${nodeId}
              AND current_gate.gate_schema_version='v2'
              AND current_gate.product_gate_status='internal_preview'
          )`,
        ),
      )
      .orderBy(desc(methodologyAnalysisAgentResolutionEvents.createdAt))
      .limit(20);

    if (resolutions.length === 0) {
      return jsonResponse({
        boundary:
          "internal_candidates_owner_approved_for_preview_not_formally_approved_or_recommended",
        ownerApproval,
        presentation,
        releaseId,
        nodeId,
        candidates: [],
      });
    }

    const pipelineIds = [...new Set(resolutions.map((item) => item.pipelineId))];
    const outputs = await db
      .select({
        id: methodologyAnalysisAgentOutputEvents.id,
        pipelineId: methodologyAnalysisAgentRuns.pipelineId,
        agentRole: methodologyAnalysisAgentRuns.agentRole,
        outputKind: methodologyAnalysisAgentOutputEvents.outputKind,
        teacherName: methodologyAnalysisAgentOutputEvents.teacherName,
        payloadJson: methodologyAnalysisAgentOutputEvents.payloadJson,
        evidenceLinkIdsJson:
          methodologyAnalysisAgentOutputEvents.evidenceLinkIdsJson,
        evidenceCoverageBps:
          methodologyAnalysisAgentOutputEvents.evidenceCoverageBps,
        confidenceBps: methodologyAnalysisAgentOutputEvents.confidenceBps,
        decisionStatus: methodologyAnalysisAgentOutputEvents.decisionStatus,
        producedAt: methodologyAnalysisAgentOutputEvents.producedAt,
        createdAt: methodologyAnalysisAgentOutputEvents.createdAt,
      })
      .from(methodologyAnalysisAgentOutputEvents)
      .innerJoin(
        methodologyAnalysisAgentRuns,
        eq(
          methodologyAnalysisAgentRuns.id,
          methodologyAnalysisAgentOutputEvents.agentRunId,
        ),
      )
      .where(
        and(
          inArray(methodologyAnalysisAgentRuns.pipelineId, pipelineIds),
          eq(methodologyAnalysisAgentOutputEvents.releaseId, releaseId),
          eq(methodologyAnalysisAgentOutputEvents.nodeId, nodeId),
        ),
      )
      .orderBy(desc(methodologyAnalysisAgentOutputEvents.producedAt));

    const frozenOutputsFor = (resolution: (typeof resolutions)[number]) =>
      outputs.filter(
        (item) =>
          item.pipelineId === resolution.pipelineId &&
          item.producedAt.getTime() <= resolution.createdAt.getTime() &&
          item.createdAt.getTime() <= resolution.createdAt.getTime(),
      );

    if (presentation === "student") {
      const node = await db
        .select({
          title: knowledgeNodes.title,
          grade: knowledgeNodes.grade,
          track: knowledgeNodes.track,
          subject: knowledgeNodes.subject,
        })
        .from(knowledgeNodes)
        .where(eq(knowledgeNodes.id, nodeId))
        .limit(1);
      if (node.length === 0) {
        return jsonResponse({
          boundary: "internal_student_interface_simulation_not_published",
          ownerApproval,
          presentation,
          context: null,
          candidates: [],
        });
      }
      const teachingMethodology = internalTeachingMethodologyFor(
        releaseId,
        nodeId,
      );
      return jsonResponse({
        boundary: "internal_student_interface_simulation_not_published",
        ownerApproval,
        presentation,
        context: node[0],
        candidates: resolutions
          .map((resolution) =>
            studentPresentationCandidate(
              resolution,
              frozenOutputsFor(resolution),
              teachingMethodology,
            ),
          )
          .filter((candidate) => candidate !== null),
      });
    }

    const evidenceIds = [
      ...new Set(outputs.flatMap((item) => safeStringArray(item.evidenceLinkIdsJson))),
    ];
    const evidence =
      evidenceIds.length === 0
        ? []
        : await db
            .select({
              id: methodologyAnalysisAgentEvidenceLinks.id,
              evidenceClass: methodologyAnalysisAgentEvidenceLinks.evidenceClass,
              inventoryEventId:
                methodologyAnalysisAgentEvidenceLinks.inventoryEventId,
              evidenceLocatorJson:
                methodologyAnalysisAgentEvidenceLinks.evidenceLocatorJson,
              evidenceDigest: methodologyAnalysisAgentEvidenceLinks.evidenceDigest,
              supportsMethodSteps:
                methodologyAnalysisAgentEvidenceLinks.supportsMethodSteps,
              rightsClass: methodologyAnalysisAgentEvidenceLinks.rightsClass,
              privacyClass: methodologyAnalysisAgentEvidenceLinks.privacyClass,
              sourceObservedAt:
                methodologyAnalysisAgentEvidenceLinks.sourceObservedAt,
              observationSha256:
                methodologyAnalysisAgentEvidenceLinks.observationSha256,
              authorized: methodologyAnalysisAgentEvidenceLinks.authorized,
              authorizationBasis:
                methodologyAnalysisAgentEvidenceLinks.authorizationBasis,
            })
            .from(methodologyAnalysisAgentEvidenceLinks)
            .where(inArray(methodologyAnalysisAgentEvidenceLinks.id, evidenceIds));
    const evidenceById = new Map(evidence.map((item) => [item.id, item]));

    return jsonResponse({
      boundary:
        "internal_candidates_owner_approved_for_preview_not_formally_approved_or_recommended",
      ownerApproval,
      releaseId,
      nodeId,
      candidates: resolutions.map((resolution) => ({
        id: resolution.id,
        pipelineId: resolution.pipelineId,
        subject: resolution.subject,
        agreementStatus: resolution.agreementStatus,
        evidenceGateStatus: resolution.evidenceGateStatus,
        productGateStatus: resolution.productGateStatus,
        finalStatus: resolution.finalStatus,
        resolution: safeJsonObject(resolution.resolutionJson),
        createdAt: resolution.createdAt,
        outputs: frozenOutputsFor(resolution)
          .map((item) => {
            const linkedEvidence = safeStringArray(item.evidenceLinkIdsJson)
              .map((id) => evidenceById.get(id))
              .filter((value) => value !== undefined)
              .map(publicEvidenceReceipt);
            return {
              id: item.id,
              agentRole: item.agentRole,
              outputKind: item.outputKind,
              teacherName: item.teacherName,
              candidate: safeJsonObject(item.payloadJson),
              evidenceCoverageBps: item.evidenceCoverageBps,
              confidenceBps: item.confidenceBps,
              decisionStatus: item.decisionStatus,
              producedAt: item.producedAt,
              evidence: linkedEvidence,
            };
          }),
      })),
    });
  } catch (error) {
    if (error instanceof InternalQueryError) {
      return jsonResponse({ error: error.message }, { status: 400 });
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function requiredIdentifier(url: URL, name: string) {
  const value = (url.searchParams.get(name) ?? "").trim();
  if (!identifierPattern.test(value)) {
    throw new InternalQueryError(`${name} 无效`);
  }
  return value;
}

function presentationMode(url: URL): "audit" | "student" {
  const value = (url.searchParams.get("presentation") ?? "audit").trim();
  if (value === "audit" || value === "student") return value;
  throw new InternalQueryError("presentation 无效");
}

function accessErrorMessage(reason: string) {
  if (reason === "disabled") return "内部审阅入口未启用";
  if (reason === "misconfigured") return "内部审阅入口配置不完整";
  if (reason === "missing_credentials") return "需要内部审阅凭据";
  return "当前账号或凭据无内部审阅权限";
}

function safeStringArray(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function safeJsonObject(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function studentPresentationCandidate(
  resolution: {
    agreementStatus: string;
    evidenceGateStatus: string;
    productGateStatus: string;
    finalStatus: string;
    resolutionJson: string;
  },
  outputs: Array<{
    agentRole: string;
    outputKind: string;
    teacherName: string | null;
    payloadJson: string;
    decisionStatus: string;
  }>,
  teachingMethodology: ReturnType<typeof internalTeachingMethodologyFor>,
) {
  if (
    resolution.evidenceGateStatus !== "ready" ||
    resolution.productGateStatus !== "internal_preview" ||
    resolution.finalStatus !== "human_review_required"
  ) {
    return null;
  }
  const resolutionPayload = safeJsonObject(resolution.resolutionJson);
  const extractorOutputs = outputs.filter((item) => item.agentRole === "extractor");
  if (
    extractorOutputs.length === 0 ||
    extractorOutputs.length > 4 ||
    extractorOutputs.some(
      (item) =>
        item.outputKind !== "video_extraction" ||
        item.decisionStatus !== "candidate_academic_review_required" ||
        !item.teacherName,
    )
  ) {
    return null;
  }
  const extractorBranches = extractorOutputs.map((item) => {
      const payload = safeJsonObject(item.payloadJson);
      const candidateType = allowedValue(payload.candidateType, [
        "learning_activity_sequence",
        "course_sequence",
      ]);
      const activitySteps = strictProjectedStringArray(payload.steps, true);
      const courseSequence = strictProjectedStringArray(
        payload.courseSequence,
        true,
      );
      const steps =
        candidateType === "learning_activity_sequence"
          ? activitySteps
          : courseSequence;
      const methodLabels = strictProjectedStringArray(
        payload.methodLabels,
        true,
      );
      const gradeStages = strictProjectedStringArray(payload.gradeStages);
      const supportBoundary = allowedValue(payload.supportBoundary, [
        "learning_activity_sequence_only",
        "course_sequence_and_method_labels_only",
      ]);
      const teacherName = safeProjectedString(item.teacherName, 80);
      if (
        !candidateType ||
        !steps ||
        steps.length === 0 ||
        !methodLabels ||
        !gradeStages ||
        gradeStages.length === 0 ||
        gradeStages.some(
          (value) => !["g1", "g2", "g3", "all", "unknown"].includes(value),
        ) ||
        !supportBoundary ||
        !teacherName
      ) {
        return null;
      }
      return {
        teacherName,
        candidateType,
        steps,
        methodLabels,
        gradeStages,
        supportBoundary,
        decisionStatus: "candidate_academic_review_required",
      };
    });
  if (
    extractorBranches.some((branch) => branch === null) ||
    new Set(extractorBranches.map((branch) => branch?.teacherName)).size !==
      extractorBranches.length
  ) {
    return null;
  }
  const fusionOutputs = outputs.filter((item) => item.agentRole === "fusion");
  if (
    fusionOutputs.length !== 1 ||
    fusionOutputs[0].outputKind !== "subject_fusion" ||
    fusionOutputs[0].decisionStatus !== "candidate_academic_review_required"
  ) {
    return null;
  }
  const fusionOutput = fusionOutputs.find(
    (item) =>
      item.agentRole === "fusion" &&
      item.outputKind === "subject_fusion" &&
      item.decisionStatus === "candidate_academic_review_required",
  );
  const fusionPayload = fusionOutput
    ? safeJsonObject(fusionOutput.payloadJson)
    : {};
  const fusionMode = allowedValue(fusionPayload.mode, [
    "teacher_attributed_complementary_branches_only",
  ]);
  const fusionGaps = strictProjectedStringArray(fusionPayload.gaps);
  const allowedFusionGaps = new Set([
    "no_evidenced_cross_teacher_method_overlap",
    "internal_algorithm_not_evidenced",
    "selection_rules_not_evidenced",
    "self_checks_and_failure_modes_not_evidenced",
    "grade_stage_unresolved_for_yishu",
    "one_node_canary_only",
  ]);
  if (
    !fusionMode ||
    !fusionGaps ||
    fusionGaps.length === 0 ||
    fusionGaps.some((gap) => !allowedFusionGaps.has(gap))
  ) {
    return null;
  }
  const reviewerOutputs = outputs.filter((item) => item.agentRole === "reviewer");
  if (
    reviewerOutputs.length !== 1 ||
    reviewerOutputs[0].outputKind !== "independent_review" ||
    reviewerOutputs[0].decisionStatus !== "candidate_academic_review_required"
  ) {
    return null;
  }
  const reviewerPayload = safeJsonObject(reviewerOutputs[0].payloadJson);
  const boundaryViolations = strictProjectedStringArray(
    reviewerPayload.claimBoundaryViolations,
    true,
  );
  if (
    reviewerPayload.baselineLockedBeforeUpstream !== true ||
    boundaryViolations === null ||
    reviewerPayload.evidenceRefsCompleteness !== "complete_for_claimed_scope" ||
    reviewerPayload.agreementStatus !== resolution.agreementStatus ||
    reviewerPayload.allowedUse !== "protected_internal_review_queue_only" ||
    reviewerPayload.recommendationStatus !== "pending_review"
  ) {
    return null;
  }
  const unifiedSteps = strictProjectedStringArray(
    fusionPayload.unifiedSteps,
    true,
  );
  if (unifiedSteps === null) return null;
  return {
    reviewBoundary: "内部审阅模拟学生界面，未向学生发布，也不是正式推荐",
    agreementStatus: resolution.agreementStatus,
    evidenceGateStatus: resolution.evidenceGateStatus,
    productGateStatus: resolution.productGateStatus,
    finalStatus: resolution.finalStatus,
    recommendationStatus: "pending_review",
    studentFacingEligible: false,
    publicationEligible: false,
    gradeBoundaryStatus:
      safeProjectedString(resolutionPayload.gradeBoundary, 240)?.includes(
        "unknown",
      ) === true
        ? "contains_unknown_source_stage"
        : "requires_human_confirmation",
    remainingHumanGates: [
      "academic_claim_review",
      "rights_and_retention_review",
      "grade_boundary_review",
      "recommendation_approval",
    ],
    branches: extractorBranches.filter((branch) => branch !== null),
    synthesis: {
      mode: fusionMode,
      gaps: fusionGaps,
      hasUnifiedSteps: unifiedSteps.length > 0,
      hasSelectionMatrix:
        Array.isArray(fusionPayload.selectionMatrix) &&
        fusionPayload.selectionMatrix.length > 0,
      hasSelfChecks:
        Array.isArray(fusionPayload.selfChecks) &&
        fusionPayload.selfChecks.length > 0,
      hasCommonErrors:
        Array.isArray(fusionPayload.commonErrors) &&
        fusionPayload.commonErrors.length > 0,
    },
    reviewer: {
      baselineLockedBeforeUpstream: true,
      claimBoundaryViolationsFound: boundaryViolations.length > 0,
      evidenceRefsCompleteForClaimedScope: true,
      extractorCoverageComplete: completeCoverageRatio(
        reviewerPayload.extractorTeacherCoverage,
        extractorBranches.length,
      ),
      fusionClaimCoverageComplete: completeCoverageRatio(
        reviewerPayload.fusionClaimCoverage,
      ),
      allowedUse: "protected_internal_review_queue_only",
    },
    teachingMethodology,
  };
}

function internalTeachingMethodologyFor(releaseId: string, nodeId: string) {
  if (
    releaseId !== g3SequencesTeachingRun.scope.knowledgeGraphReleaseId ||
    nodeId !== g3SequencesTeachingRun.scope.knowledgeNodeId ||
    g3SequencesTeachingRun.executionMode.agentCount !== 3 ||
    g3SequencesTeachingRun.resolution.contentStatus !==
      "candidate_academic_review_required" ||
    g3SequencesTeachingRun.resolution.recommendationStatus !== "pending_review" ||
    g3SequencesTeachingRun.resolution.productGateStatus !== "internal_preview" ||
    g3SequencesTeachingRun.resolution.studentFacingEligible !== false ||
    g3SequencesTeachingRun.resolution.publicationEligible !== false
  ) {
    return null;
  }
  return {
    sourceClass: "platform_three_agent_synthesis_not_teacher_attributed",
    contentStatus: "candidate_academic_review_required",
    recommendationStatus: "pending_review",
    studentFacingEligible: false,
    publicationEligible: false,
    agentCount: 3,
    agents: g3SequencesTeachingRun.agents.map((agent) => ({
      role: agent.role,
      contribution: agent.contribution,
    })),
    ...g3SequencesTeachingRun.studentProjection,
  };
}

function safeProjectedString(value: unknown, maxLength = 240) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= maxLength
    ? normalized
    : null;
}

function strictProjectedStringArray(value: unknown, optional = false) {
  if (value === undefined && optional) return [];
  if (!Array.isArray(value) || value.length > 24) return null;
  const projected = value.map((item) => safeProjectedString(item));
  return projected.some((item) => item === null)
    ? null
    : (projected as string[]);
}

function allowedValue(value: unknown, allowed: readonly string[]) {
  const candidate = safeProjectedString(value, 80);
  return candidate && allowed.includes(candidate) ? candidate : null;
}

function completeCoverageRatio(value: unknown, expectedTotal?: number) {
  const candidate = safeProjectedString(value, 16);
  const match = candidate?.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!match) return false;
  const covered = Number(match[1]);
  const total = Number(match[2]);
  return (
    total > 0 &&
    covered === total &&
    (expectedTotal === undefined || total === expectedTotal)
  );
}

function publicEvidenceReceipt(
  item: EvidenceReceiptRow,
) {
  const receipt = safeJsonObject(item.evidenceLocatorJson);
  const sourceUrl =
    typeof receipt.source_url === "string" ? receipt.source_url : null;
  const locator =
    receipt.locator && typeof receipt.locator === "object"
      ? receipt.locator
      : {};
  return {
    id: item.id,
    evidenceClass: item.evidenceClass,
    inventoryEventId: item.inventoryEventId,
    sourceUrl,
    locator,
    evidenceDigest: item.evidenceDigest,
    observationSha256: item.observationSha256,
    supportsMethodSteps: item.supportsMethodSteps,
    rightsClass: item.rightsClass,
    privacyClass: item.privacyClass,
    sourceObservedAt: item.sourceObservedAt,
    authorized: item.authorized,
    authorizationBasis: item.authorizationBasis,
  };
}

class InternalQueryError extends Error {}

interface EvidenceReceiptRow {
  id: string;
  evidenceClass: string;
  inventoryEventId: string | null;
  evidenceLocatorJson: string;
  evidenceDigest: string;
  supportsMethodSteps: boolean;
  rightsClass: string;
  privacyClass: string;
  sourceObservedAt: Date | null;
  observationSha256: string | null;
  authorized: boolean | null;
  authorizationBasis: string | null;
}
