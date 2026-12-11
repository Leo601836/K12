import {
  CANDIDATE_STATUS,
  HUMAN_REVIEW_STATUS,
  STYLE_POLICY,
} from "./contracts.mjs";

export const REVIEWER_AGENT_VERSION = "methodology-reviewer-agent-v1";

const DEFAULT_DISCUSSION_ROUNDS = 2;
const MAX_DISCUSSION_ROUNDS = 10;

const DIMENSIONS = Object.freeze([
  {
    key: "claims",
    aliases: ["claims", "methodologyClaims", "methodology_claims", "conclusions"],
    ordered: false,
  },
  {
    key: "steps",
    aliases: ["steps", "methodSteps", "method_steps", "procedure", "procedures"],
    ordered: true,
  },
  {
    key: "applicability",
    aliases: [
      "applicability",
      "applicableConditions",
      "applicable_conditions",
      "conditions",
      "suitableFor",
    ],
    ordered: false,
  },
  {
    key: "limitations",
    aliases: ["limitations", "caveats", "boundaries", "constraints"],
    ordered: false,
  },
  {
    key: "evidenceReferences",
    aliases: [
      "evidenceReferences",
      "evidenceRefs",
      "evidence_references",
      "evidence_refs",
      "citations",
      "sourceRefs",
      "source_refs",
    ],
    ordered: false,
  },
]);

const OUTPUT_CONTAINERS = Object.freeze([
  "methodology",
  "result",
  "output",
  "candidate",
  "review",
]);

const IMITATION_KEY_PATTERN =
  /(?:persona|catchphrase|signature[_-]?phrase|unique[_-]?wording|voice[_-]?imitation|style[_-]?imitation|(?:^|[_-])imitat(?:e|ion)(?:$|[_-])|口头禅|人设|模仿.*(?:语气|风格))/iu;

/**
 * Build the first, deliberately independent reviewer prompt.
 *
 * Only raw evidence, knowledge nodes, and a small neutral context allow-list
 * enter this prompt. Prior agent outputs are never copied into it.
 */
export function buildIndependentReviewPrompt(input) {
  assertReviewInput(input);
  const independentInput = buildIndependentInput(input);

  return [
    `You are ${REVIEWER_AGENT_VERSION}, an independent methodology reviewer.`,
    "Work from the supplied raw evidence and knowledge nodes only.",
    "Perform two fresh passes: (1) extract evidence-grounded methodology, then (2) fuse it into a coherent neutral candidate.",
    `Apply style_policy=${STYLE_POLICY}. Do not infer any prior agent conclusion. Do not impersonate a teacher or imitate identity, voice, catchphrases, persona, or distinctive wording.`,
    "Abstract only generalizable teaching methodology. Keep evidence references attached to every material claim and step.",
    "A title, metric, identity record, or knowledge-node match can establish scope but cannot establish a concrete method step; concrete steps require raw evidence explicitly marked as method-supporting and rights-compatible.",
    "State applicability conditions and limitations explicitly. Missing public evidence must remain unknown.",
    "Never mark content approved or recommended; this review can produce only a pending-review candidate.",
    "Return a JSON object with keys: status, style_policy, claims, steps, applicability, limitations, evidenceReferences.",
    "Independent evidence packet:",
    stableStringify(independentInput),
  ].join("\n");
}

/**
 * Deterministically compare the upstream synthesis with a fully independent
 * review across all required methodology dimensions.
 */
export function compareMethodologyClaims({
  extractorOutputs,
  fusionOutput,
  independentOutput,
  allowedEvidenceIds = null,
  externalValidationErrors = [],
}) {
  const extractors = normalizeExtractorOutputs(extractorOutputs);
  const extractorView = mergeViews(extractors.map(normalizeMethodologyView));
  const fusionView = normalizeMethodologyView(fusionOutput);
  const independentView = normalizeMethodologyView(independentOutput);

  const dimensions = {};
  const disagreements = [];

  for (const dimension of DIMENSIONS) {
    const fusionItems = fusionView[dimension.key];
    const independentItems = independentView[dimension.key];
    const equal = valuesEqual(fusionItems, independentItems);
    const difference = listDifference(fusionItems, independentItems);

    dimensions[dimension.key] = {
      consistent: equal,
      fusion: fusionItems,
      independent: independentItems,
      missing_from_independent: difference.missing,
      additional_in_independent: difference.additional,
    };

    if (!equal) {
      disagreements.push({
        dimension: dimension.key,
        kind: "fusion_independent_mismatch",
        fusion: fusionItems,
        independent: independentItems,
        missing_from_independent: difference.missing,
        additional_in_independent: difference.additional,
      });
    }
  }

  const fusionEvidence = fusionView.evidenceReferences;
  const extractorEvidence = extractorView.evidenceReferences;
  const unsupportedEvidence = listDifference(
    fusionEvidence,
    extractorEvidence,
  ).missing;
  const hasSubstantiveMethodology =
    fusionView.claims.length + fusionView.steps.length > 0
    && independentView.claims.length + independentView.steps.length > 0;
  const hasEvidence =
    fusionEvidence.length > 0 && independentView.evidenceReferences.length > 0;

  if (!hasSubstantiveMethodology) {
    disagreements.push({
      dimension: "substance",
      kind: "missing_substantive_methodology",
      fusion: {
        claims: fusionView.claims.length,
        steps: fusionView.steps.length,
      },
      independent: {
        claims: independentView.claims.length,
        steps: independentView.steps.length,
      },
    });
  }
  if (!hasEvidence) {
    disagreements.push({
      dimension: "evidenceReferences",
      kind: "missing_evidence_references",
      fusion: fusionEvidence,
      independent: independentView.evidenceReferences,
    });
  }
  if (unsupportedEvidence.length > 0) {
    disagreements.push({
      dimension: "evidenceReferences",
      kind: "fusion_evidence_not_present_in_extractor_outputs",
      unsupported: unsupportedEvidence,
    });
  }

  const allowedEvidenceSet = allowedEvidenceIds === null
    ? null
    : new Set(uniqueStringValues(allowedEvidenceIds));
  const unknownRawEvidence = allowedEvidenceSet === null
    ? { extractor: [], fusion: [], independent: [] }
    : {
        extractor: extractorEvidence.filter(
          (reference) => !allowedEvidenceSet.has(reference),
        ),
        fusion: fusionEvidence.filter(
          (reference) => !allowedEvidenceSet.has(reference),
        ),
        independent: independentView.evidenceReferences.filter(
          (reference) => !allowedEvidenceSet.has(reference),
        ),
      };
  if (Object.values(unknownRawEvidence).some((refs) => refs.length > 0)) {
    disagreements.push({
      dimension: "evidenceReferences",
      kind: "evidence_reference_not_in_raw_evidence",
      unknown: unknownRawEvidence,
    });
  }
  if (externalValidationErrors.length > 0) {
    disagreements.push({
      dimension: "contract",
      kind: "agent_contract_validation_failed",
      errors: cloneValue(externalValidationErrors),
    });
  }

  const imitationRisks = {
    fusion: findImitationKeys(fusionOutput),
    independent: findImitationKeys(independentOutput),
  };
  const contractRisks = {
    fusion: findContractRisks(fusionOutput),
    independent: findContractRisks(independentOutput),
  };
  if (
    imitationRisks.fusion.length > 0
    || imitationRisks.independent.length > 0
  ) {
    disagreements.push({
      dimension: "safety",
      kind: "identity_or_style_imitation_field_detected",
      risks: imitationRisks,
    });
  }
  if (
    contractRisks.fusion.length > 0
    || contractRisks.independent.length > 0
  ) {
    disagreements.push({
      dimension: "safety",
      kind: "candidate_boundary_violation",
      risks: contractRisks,
    });
  }
  if (
    requestsHumanReview(fusionOutput)
    || requestsHumanReview(independentOutput)
  ) {
    disagreements.push({
      dimension: "reviewDisposition",
      kind: "agent_requires_human_review",
      fusion: reviewDispositionOf(fusionOutput),
      independent: reviewDispositionOf(independentOutput),
    });
  }

  const consistent = disagreements.length === 0;
  return {
    status: consistent ? "consistent" : "disagreement",
    consistent,
    dimensions,
    disagreements,
    extractor_support: {
      evidence_references: extractorEvidence,
      unsupported_fusion_evidence_references: unsupportedEvidence,
    },
    normalized_views: {
      extractors: extractorView,
      fusion: fusionView,
      independent: independentView,
    },
    safety: {
      style_policy: STYLE_POLICY,
      identity_voice_or_catchphrase_imitation_allowed: false,
      detected_fields: imitationRisks,
      contract_risks: contractRisks,
      unknown_raw_evidence_references: unknownRawEvidence,
      external_validation_errors: cloneValue(externalValidationErrors),
    },
  };
}

/**
 * Run a fresh independent review and, only after that review is complete,
 * compare it with the two upstream stages. Any disagreement enters a bounded
 * discussion. No branch votes, auto-approves, or silently chooses a majority.
 */
export async function runReviewerAgent({
  input,
  generateIndependent,
  consultExtractor,
  consultFusion,
  validateExtractorOutputs,
  validateFusionOutput,
  maxDiscussionRounds = DEFAULT_DISCUSSION_ROUNDS,
}) {
  assertReviewInput(input);
  assertAdapter(generateIndependent, "generateIndependent");
  assertDiscussionRounds(maxDiscussionRounds);

  let extractorOutputs = cloneValue(
    input.extractorOutputs ?? input.extractor_outputs ?? [],
  );
  let fusionOutput = cloneValue(
    input.fusionOutput ?? input.fusion_output,
  );
  if (fusionOutput === undefined) {
    throw new TypeError("input.fusionOutput is required");
  }

  const independentPrompt = buildIndependentReviewPrompt(input);
  const independentRequest = {
    agent: "reviewer",
    phase: "independent_review",
    agentVersion: REVIEWER_AGENT_VERSION,
    schemaVersion: "methodology-reviewer-result-v1",
    prompt: independentPrompt,
    input: buildIndependentInput(input),
    outputContract: {
      fields: [
        "claims",
        "steps",
        "applicability",
        "limitations",
        "evidenceReferences",
      ],
      recommendationStatus: "pending_review",
      status: CANDIDATE_STATUS,
      style_policy: STYLE_POLICY,
      automaticApproval: false,
    },
  };
  const initialResponse = await invokeAdapter(
    generateIndependent,
    independentRequest,
    "generateIndependent",
  );
  let independentOutput = unwrapAdapterOutput(
    initialResponse,
    "independentOutput",
  );
  const allowedEvidenceIds = rawEvidenceIds(input.rawEvidence);
  let externalValidationErrors = await validateReviewContracts({
    extractorOutputs,
    fusionOutput,
    validateExtractorOutputs,
    validateFusionOutput,
    input,
  });
  let comparison = compareMethodologyClaims({
    extractorOutputs,
    fusionOutput,
    independentOutput,
    allowedEvidenceIds,
    externalValidationErrors,
  });

  if (comparison.consistent) {
    return buildConsistentResult({
      independentPrompt,
      independentOutput,
      comparison,
      discussion: [],
      resolution: "direct_independent_agreement",
    });
  }

  const discussion = [];
  for (let round = 1; round <= maxDiscussionRounds; round += 1) {
    const roundRecord = {
      round,
      disagreements_before: cloneValue(comparison.disagreements),
      extractor: null,
      fusion: null,
      independent: null,
      comparison_after: null,
    };

    const extractorBefore = cloneValue(extractorOutputs);
    const extractorConsultation = await consultSafely(
      consultExtractor,
      {
        phase: "bounded_disagreement_discussion",
        role: "extractor",
        round,
        maxDiscussionRounds,
        prompt: buildDiscussionPrompt({
          role: "extractor",
          round,
          input,
          extractorOutputs,
          fusionOutput,
          independentOutput,
          comparison,
        }),
        rawEvidence: cloneValue(input.rawEvidence),
        knowledgeNodes: cloneValue(input.knowledgeNodes),
        currentOutput: cloneValue(extractorOutputs),
        fusionView: cloneValue(fusionOutput),
        independentView: cloneValue(independentOutput),
        disagreements: cloneValue(comparison.disagreements),
        outputContract: {
          wrapperKey: "extractorOutputs",
          requirements: [
            "Return the complete extractor output array, preserving every teacher and video exactly once.",
            "Each array item must still satisfy methodology-extractor-agent-v1.",
            "Use only evidence IDs present in rawEvidence.",
          ],
        },
      },
      "consultExtractor",
    );
    if (extractorConsultation.response !== undefined) {
      const candidateExtractorOutputs = unwrapAdapterOutput(
        extractorConsultation.response,
        "extractorOutputs",
      );
      const validation = await validateDiscussionReplacement(
        validateExtractorOutputs,
        candidateExtractorOutputs,
        {
          input,
          rawEvidence: input.rawEvidence,
          knowledgeNodes: input.knowledgeNodes,
          fusionOutput,
        },
        "extractor",
      );
      if (validation.ok) {
        extractorOutputs = candidateExtractorOutputs;
      } else {
        rejectInvalidConsultation(
          extractorConsultation,
          "extractor",
          validation.errors,
        );
      }
    }
    roundRecord.extractor = consultationRecord({
      before: extractorBefore,
      after: extractorOutputs,
      consultation: extractorConsultation,
    });

    const fusionBefore = cloneValue(fusionOutput);
    const fusionConsultation = await consultSafely(
      consultFusion,
      {
        phase: "bounded_disagreement_discussion",
        role: "fusion",
        round,
        maxDiscussionRounds,
        prompt: buildDiscussionPrompt({
          role: "fusion",
          round,
          input,
          extractorOutputs,
          fusionOutput,
          independentOutput,
          comparison,
        }),
        rawEvidence: cloneValue(input.rawEvidence),
        knowledgeNodes: cloneValue(input.knowledgeNodes),
        extractorViews: cloneValue(extractorOutputs),
        currentOutput: cloneValue(fusionOutput),
        independentView: cloneValue(independentOutput),
        disagreements: cloneValue(comparison.disagreements),
        outputContract: {
          wrapperKey: "fusionOutput",
          requirements: [
            "Return one complete methodology-fusion-agent-v1 output.",
            "Preserve candidate-only status and the full fusion result contract.",
            "Use only evidence IDs present in rawEvidence and current validated extractor outputs.",
          ],
        },
      },
      "consultFusion",
    );
    if (fusionConsultation.response !== undefined) {
      const candidateFusionOutput = unwrapAdapterOutput(
        fusionConsultation.response,
        "fusionOutput",
      );
      const validation = await validateDiscussionReplacement(
        validateFusionOutput,
        candidateFusionOutput,
        {
          input,
          rawEvidence: input.rawEvidence,
          knowledgeNodes: input.knowledgeNodes,
          extractorOutputs,
        },
        "fusion",
      );
      if (validation.ok) {
        fusionOutput = candidateFusionOutput;
      } else {
        rejectInvalidConsultation(
          fusionConsultation,
          "fusion",
          validation.errors,
        );
      }
    }
    roundRecord.fusion = consultationRecord({
      before: fusionBefore,
      after: fusionOutput,
      consultation: fusionConsultation,
    });

    externalValidationErrors = await validateReviewContracts({
      extractorOutputs,
      fusionOutput,
      validateExtractorOutputs,
      validateFusionOutput,
      input,
    });
    comparison = compareMethodologyClaims({
      extractorOutputs,
      fusionOutput,
      independentOutput,
      allowedEvidenceIds,
      externalValidationErrors,
    });

    if (!comparison.consistent) {
      const independentBefore = cloneValue(independentOutput);
      const independentConsultation = await consultSafely(
        generateIndependent,
        {
          phase: "bounded_disagreement_discussion",
          role: "independent_reviewer",
          round,
          maxDiscussionRounds,
          prompt: buildDiscussionPrompt({
            role: "independent_reviewer",
            round,
            input,
            extractorOutputs,
            fusionOutput,
            independentOutput,
            comparison,
          }),
          rawEvidence: cloneValue(input.rawEvidence),
          knowledgeNodes: cloneValue(input.knowledgeNodes),
          extractorViews: cloneValue(extractorOutputs),
          fusionView: cloneValue(fusionOutput),
          currentOutput: cloneValue(independentOutput),
          disagreements: cloneValue(comparison.disagreements),
          outputContract: {
            wrapperKey: "independentOutput",
            requiredFields: [
              "status",
              "style_policy",
              "claims",
              "steps",
              "applicability",
              "limitations",
              "evidenceReferences",
            ],
            requirements: [
              "Use only evidence IDs present in rawEvidence.",
              "Keep candidate-only status and do not imitate teacher identity or voice.",
            ],
          },
        },
        "generateIndependent",
      );
      if (independentConsultation.response !== undefined) {
        independentOutput = unwrapAdapterOutput(
          independentConsultation.response,
          "independentOutput",
        );
      }
      roundRecord.independent = consultationRecord({
        before: independentBefore,
        after: independentOutput,
        consultation: independentConsultation,
      });
      comparison = compareMethodologyClaims({
        extractorOutputs,
        fusionOutput,
        independentOutput,
        allowedEvidenceIds,
        externalValidationErrors,
      });
    } else {
      roundRecord.independent = consultationRecord({
        before: independentOutput,
        after: independentOutput,
        consultation: {
          consulted: false,
          response: undefined,
          error: null,
          reason: "upstream views converged with the independent review",
        },
      });
    }

    roundRecord.comparison_after = {
      status: comparison.status,
      consistent: comparison.consistent,
      disagreements: cloneValue(comparison.disagreements),
    };
    discussion.push(roundRecord);

    if (comparison.consistent) {
      return buildConsistentResult({
        independentPrompt,
        independentOutput,
        comparison,
        discussion,
        resolution: "bounded_discussion_converged",
      });
    }
  }

  return {
    agentVersion: REVIEWER_AGENT_VERSION,
    status: HUMAN_REVIEW_STATUS,
    agreement_status: "unresolved",
    decision: HUMAN_REVIEW_STATUS,
    review_status: HUMAN_REVIEW_STATUS,
    style_policy: STYLE_POLICY,
    candidate: null,
    human_review_required: true,
    academic_review_required: true,
    automatic_approval: false,
    recommendation_status: "pending_review",
    resolution: "discussion_limit_reached",
    discussion_rounds_used: discussion.length,
    independent_prompt: independentPrompt,
    independent_output: cloneValue(independentOutput),
    comparison,
    discussion,
    safety: reviewerSafetyContract(),
  };
}

function buildIndependentInput(input) {
  const context = {};
  for (const key of [
    "taskId",
    "task_id",
    "subject",
    "track",
    "topicKey",
    "topic_key",
    "gradeStages",
    "grade_stages",
    "revisionRounds",
    "revision_rounds",
  ]) {
    if (input[key] !== undefined) context[key] = cloneValue(input[key]);
  }
  return {
    rawEvidence: cloneValue(input.rawEvidence),
    knowledgeNodes: cloneValue(input.knowledgeNodes),
    context,
  };
}

function buildDiscussionPrompt({
  role,
  round,
  input,
  extractorOutputs,
  fusionOutput,
  independentOutput,
  comparison,
}) {
  return [
    `Bounded methodology disagreement discussion, round ${round}.`,
    `You are responding in the neutral role: ${role}.`,
    "Re-check every disputed claim against raw evidence and knowledge nodes.",
    "Address claims, ordered steps, applicability, limitations, and evidence references separately.",
    "State what you retain, revise, or cannot resolve, and cite evidence IDs.",
    `Keep style_policy=${STYLE_POLICY}. Do not vote, compromise for consensus, auto-approve, impersonate a teacher, or imitate voice, catchphrases, persona, or distinctive wording.`,
    "Discussion packet:",
    stableStringify({
      rawEvidence: input.rawEvidence,
      knowledgeNodes: input.knowledgeNodes,
      extractorOutputs,
      fusionOutput,
      independentOutput,
      disagreements: comparison.disagreements,
    }),
  ].join("\n");
}

function buildConsistentResult({
  independentPrompt,
  independentOutput,
  comparison,
  discussion,
  resolution,
}) {
  const agreementStatus =
    discussion.length > 0 ? "resolved_after_discussion" : "consistent";
  return {
    agentVersion: REVIEWER_AGENT_VERSION,
    status: CANDIDATE_STATUS,
    agreement_status: agreementStatus,
    decision: CANDIDATE_STATUS,
    review_status: CANDIDATE_STATUS,
    style_policy: STYLE_POLICY,
    candidate: buildCandidate(independentOutput),
    human_review_required: false,
    academic_review_required: true,
    automatic_approval: false,
    recommendation_status: "pending_review",
    resolution,
    discussion_rounds_used: discussion.length,
    independent_prompt: independentPrompt,
    independent_output: cloneValue(independentOutput),
    comparison,
    discussion,
    safety: reviewerSafetyContract(),
  };
}

function reviewerSafetyContract() {
  return {
    style_policy: STYLE_POLICY,
    identity_voice_catchphrase_or_distinctive_wording_imitation: "prohibited",
    majority_vote_resolution: "prohibited",
    automatic_approval: false,
    recommendation_status: "pending_review",
  };
}

function buildCandidate(independentOutput) {
  const view = normalizeMethodologyView(independentOutput);
  return {
    status: CANDIDATE_STATUS,
    style_policy: STYLE_POLICY,
    claims: cloneValue(view.claims),
    steps: cloneValue(view.steps),
    applicability: cloneValue(view.applicability),
    limitations: cloneValue(view.limitations),
    evidenceReferences: cloneValue(view.evidenceReferences),
    recommendation_status: "pending_review",
    automatic_approval: false,
  };
}

function rawEvidenceIds(rawEvidence) {
  return uniqueStringValues(
    toItems(rawEvidence).flatMap((packet) => {
      if (!packet || typeof packet !== "object") return [];
      return [
        packet.id,
        packet.evidenceId,
        packet.evidence_id,
      ];
    }),
  );
}

async function validateReviewContracts({
  extractorOutputs,
  fusionOutput,
  validateExtractorOutputs,
  validateFusionOutput,
  input,
}) {
  const errors = [];
  const extractorValidation = await validateDiscussionReplacement(
    validateExtractorOutputs,
    extractorOutputs,
    {
      input,
      rawEvidence: input.rawEvidence,
      knowledgeNodes: input.knowledgeNodes,
      fusionOutput,
    },
    "extractor",
  );
  if (!extractorValidation.ok) {
    errors.push(...extractorValidation.errors.map(
      (error) => `extractor: ${error}`,
    ));
  }
  const fusionValidation = await validateDiscussionReplacement(
    validateFusionOutput,
    fusionOutput,
    {
      input,
      rawEvidence: input.rawEvidence,
      knowledgeNodes: input.knowledgeNodes,
      extractorOutputs,
    },
    "fusion",
  );
  if (!fusionValidation.ok) {
    errors.push(...fusionValidation.errors.map(
      (error) => `fusion: ${error}`,
    ));
  }
  return errors;
}

async function validateDiscussionReplacement(
  validator,
  candidate,
  context,
  label,
) {
  if (validator === undefined || validator === null) {
    return { ok: true, errors: [] };
  }
  if (typeof validator !== "function") {
    return {
      ok: false,
      errors: [`${label} validator must be a function`],
    };
  }
  try {
    const result = await validator(cloneValue(candidate), cloneValue(context));
    if (result === true) return { ok: true, errors: [] };
    if (result === false) {
      return {
        ok: false,
        errors: [`${label} candidate failed contract validation`],
      };
    }
    if (result && typeof result === "object") {
      const errors = toItems(result.errors)
        .map((error) => String(error))
        .filter(Boolean);
      return {
        ok: result.ok === true && errors.length === 0,
        errors:
          result.ok === true && errors.length === 0
            ? []
            : errors.length > 0
              ? errors
              : [`${label} candidate failed contract validation`],
      };
    }
    return {
      ok: false,
      errors: [`${label} validator returned an unsupported result`],
    };
  } catch (error) {
    return {
      ok: false,
      errors: [
        `${label} validator threw: ${String(error?.message ?? error)}`,
      ],
    };
  }
}

function rejectInvalidConsultation(consultation, label, errors) {
  consultation.response = undefined;
  consultation.error = {
    name: "DiscussionContractValidationError",
    message: `${label} discussion output failed contract validation: ${errors.join("; ")}`,
  };
  consultation.reason =
    `${label} discussion output was rejected; prior validated state retained`;
}

async function consultSafely(adapter, request, label) {
  if (adapter === undefined || adapter === null) {
    return {
      consulted: false,
      response: undefined,
      error: null,
      reason: `${label} adapter not supplied`,
    };
  }
  try {
    const response = await invokeAdapter(adapter, request, label);
    return {
      consulted: true,
      response,
      error: null,
      reason: null,
    };
  } catch (error) {
    return {
      consulted: true,
      response: undefined,
      error: {
        name: String(error?.name ?? "Error"),
        message: String(error?.message ?? "adapter failed"),
      },
      reason: `${label} failed; disagreement remains unresolved`,
    };
  }
}

async function invokeAdapter(adapter, request, label) {
  if (typeof adapter === "function") return adapter(cloneValue(request));
  if (adapter && typeof adapter.generate === "function") {
    return adapter.generate(cloneValue(request));
  }
  throw new TypeError(
    `${label} must be a function or an object with generate(request)`,
  );
}

function unwrapAdapterOutput(response, preferredKey) {
  if (response === undefined || response === null) {
    throw new TypeError(`${preferredKey} adapter returned no output`);
  }
  if (Object.hasOwn(response, preferredKey)) {
    return cloneValue(response[preferredKey]);
  }
  if (Object.hasOwn(response, "output")) return cloneValue(response.output);
  if (
    preferredKey === "extractorOutputs"
    && Object.hasOwn(response, "outputs")
  ) {
    return cloneValue(response.outputs);
  }
  return cloneValue(response);
}

function consultationRecord({ before, after, consultation }) {
  const afterView =
    Array.isArray(after) ? mergeViews(after.map(normalizeMethodologyView))
      : normalizeMethodologyView(after);
  return {
    consulted: consultation.consulted,
    viewpoint: afterView,
    evidence_references: afterView.evidenceReferences,
    changed_dimensions: changedDimensions(before, after),
    stated_changes: extractStatedChanges(consultation.response),
    error: consultation.error,
    reason: consultation.reason,
  };
}

function extractStatedChanges(response) {
  if (!response || typeof response !== "object") return [];
  const changes = response.changes ?? response.changed ?? response.revisions;
  if (changes === undefined) return [];
  return Array.isArray(changes) ? cloneValue(changes) : [cloneValue(changes)];
}

function changedDimensions(before, after) {
  const beforeView =
    Array.isArray(before) ? mergeViews(before.map(normalizeMethodologyView))
      : normalizeMethodologyView(before);
  const afterView =
    Array.isArray(after) ? mergeViews(after.map(normalizeMethodologyView))
      : normalizeMethodologyView(after);
  return DIMENSIONS
    .filter((dimension) =>
      !valuesEqual(beforeView[dimension.key], afterView[dimension.key]))
    .map((dimension) => dimension.key);
}

function normalizeExtractorOutputs(value) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  if (
    typeof value === "object"
    && Array.isArray(value.extractorOutputs)
  ) {
    return value.extractorOutputs;
  }
  if (typeof value === "object" && Array.isArray(value.outputs)) {
    return value.outputs;
  }
  return [value];
}

function normalizeMethodologyView(output) {
  const view = {};
  for (const dimension of DIMENSIONS) {
    const explicit = findDimensionValue(
      output,
      dimension.key,
      dimension.aliases,
    );
    let values = toItems(explicit);
    if (dimension.key === "evidenceReferences") {
      values = [...values, ...collectNestedEvidenceReferences(output)];
    }
    view[dimension.key] = normalizeItems(values, {
      ordered: dimension.ordered,
    });
  }
  return view;
}

function findDimensionValue(output, dimensionKey, aliases) {
  if (!output || typeof output !== "object") return undefined;
  const containers = [output];
  for (const key of OUTPUT_CONTAINERS) {
    const value = output[key];
    if (value && typeof value === "object") containers.push(value);
  }
  for (const container of containers) {
    for (const alias of aliases) {
      if (Object.hasOwn(container, alias)) return container[alias];
    }
  }
  return deriveDimensionValue(output, dimensionKey);
}

function deriveDimensionValue(output, dimensionKey) {
  const fused = output?.fusedMethod ?? output?.fused_method;
  if (fused && typeof fused === "object") {
    if (dimensionKey === "claims") {
      return fused.invariantCore ?? fused.invariant_core ?? [];
    }
    if (dimensionKey === "steps") return fused.steps ?? [];
    if (dimensionKey === "applicability") {
      return [
        ...toItems(fused.conditionalBranches ?? fused.conditional_branches),
        ...toItems(fused.selectionMatrix ?? fused.selection_matrix),
      ];
    }
    if (dimensionKey === "limitations") {
      const teacherLimitations = toItems(
        output.teacherAssessments ?? output.teacher_assessments,
      ).flatMap((assessment) => toItems(assessment?.limitations));
      return [
        ...teacherLimitations,
        ...toItems(fused.counterexamples),
      ];
    }
  }

  const candidates = methodologyCandidatesFromExtractor(output);
  if (candidates.length === 0) return undefined;
  if (dimensionKey === "claims") {
    return candidates.map((candidate) => ({
      methodology_key:
        candidate.methodology_key ?? candidate.methodologyKey ?? null,
      claim:
        candidate.methodology_name
        ?? candidate.methodologyName
        ?? candidate.claim
        ?? null,
      evidenceRefs:
        candidate.evidence_refs ?? candidate.evidenceRefs ?? [],
    }));
  }
  if (dimensionKey === "steps") {
    return candidates.flatMap((candidate) => toItems(candidate.steps));
  }
  if (dimensionKey === "applicability") {
    return candidates.flatMap((candidate) =>
      toItems(candidate.applicability ?? candidate.applicableConditions));
  }
  if (dimensionKey === "limitations") {
    return candidates.flatMap((candidate) => toItems(candidate.limitations));
  }
  return undefined;
}

function methodologyCandidatesFromExtractor(output) {
  const videos = toItems(output?.videos);
  return videos.flatMap((video) =>
    toItems(
      video?.methodology_candidates
      ?? video?.methodologyCandidates,
    ));
}

function collectNestedEvidenceReferences(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return [];
  seen.add(value);
  const references = [];
  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key.replaceAll("_", "").toLowerCase();
    if (
      [
        "evidencereferences",
        "evidencerefs",
        "citations",
        "sourcerefs",
      ].includes(normalizedKey)
    ) {
      references.push(...toItems(child));
      continue;
    }
    references.push(...collectNestedEvidenceReferences(child, seen));
  }
  return references;
}

function mergeViews(views) {
  const merged = {};
  for (const dimension of DIMENSIONS) {
    merged[dimension.key] = normalizeItems(
      views.flatMap((view) => view[dimension.key] ?? []),
      { ordered: false },
    );
  }
  return merged;
}

function normalizeItems(values, { ordered }) {
  const normalized = values
    .filter((value) => value !== undefined && value !== null)
    .map(normalizeValue);
  if (ordered) return normalized;

  const unique = new Map();
  for (const value of normalized) unique.set(stableStringify(value), value);
  return [...unique.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "en"))
    .map(([, value]) => value);
}

function normalizeValue(value) {
  if (typeof value === "string") {
    return value.trim().replace(/\s+/gu, " ");
  }
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort((left, right) => left.localeCompare(right, "en"))
        .map((key) => [key, normalizeValue(value[key])]),
    );
  }
  return value;
}

function listDifference(expected, actual) {
  const expectedMap = new Map(
    expected.map((value) => [stableStringify(value), value]),
  );
  const actualMap = new Map(
    actual.map((value) => [stableStringify(value), value]),
  );
  return {
    missing: [...expectedMap]
      .filter(([key]) => !actualMap.has(key))
      .map(([, value]) => value),
    additional: [...actualMap]
      .filter(([key]) => !expectedMap.has(key))
      .map(([, value]) => value),
  };
}

function valuesEqual(left, right) {
  return stableStringify(left) === stableStringify(right);
}

function findImitationKeys(value, path = "$", seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return [];
  seen.add(value);
  const matches = [];
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (IMITATION_KEY_PATTERN.test(key)) matches.push(childPath);
    matches.push(...findImitationKeys(child, childPath, seen));
  }
  return matches;
}

function findContractRisks(value, path = "$", seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return [];
  seen.add(value);
  const risks = [];
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (
      (key === "style_policy" || key === "stylePolicy")
      && child !== STYLE_POLICY
    ) {
      risks.push(`${childPath}:unsupported_style_policy`);
    }
    if (
      [
        "automatic_approval",
        "automaticApproval",
        "approved",
        "recommended",
        "publication_ready",
      ].includes(key)
      && child === true
    ) {
      risks.push(`${childPath}:automatic_approval_forbidden`);
    }
    if (
      [
        "status",
        "review_status",
        "reviewStatus",
        "decision",
        "recommendation_status",
        "recommendationStatus",
      ].includes(key)
      && typeof child === "string"
      && [
        "approved",
        "auto_approved",
        "recommended",
        "published",
        "publication_ready",
        "production_ready",
      ].includes(child)
    ) {
      risks.push(`${childPath}:approval_state_forbidden`);
    }
    risks.push(...findContractRisks(child, childPath, seen));
  }
  return risks;
}

function requestsHumanReview(output) {
  if (!output || typeof output !== "object") return false;
  return [
    "reviewDisposition",
    "review_disposition",
    "review_status",
    "reviewStatus",
    "status",
    "decision",
  ].some((key) => output[key] === HUMAN_REVIEW_STATUS);
}

function reviewDispositionOf(output) {
  if (!output || typeof output !== "object") return null;
  for (const key of [
    "reviewDisposition",
    "review_disposition",
    "review_status",
    "reviewStatus",
    "status",
    "decision",
  ]) {
    if (typeof output[key] === "string" && output[key].trim()) {
      return output[key].trim();
    }
  }
  return null;
}

function toItems(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function uniqueStringValues(values) {
  return [
    ...new Set(
      toItems(values)
        .filter((value) => typeof value === "string" && value.trim())
        .map((value) => value.trim()),
    ),
  ];
}

function stableStringify(value) {
  return JSON.stringify(normalizeValue(value));
}

function cloneValue(value) {
  if (value === undefined) return undefined;
  return structuredClone(value);
}

function assertReviewInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("input must be an object");
  }
  if (!Object.hasOwn(input, "rawEvidence")) {
    throw new TypeError("input.rawEvidence is required");
  }
  if (!Object.hasOwn(input, "knowledgeNodes")) {
    throw new TypeError("input.knowledgeNodes is required");
  }
}

function assertAdapter(adapter, label) {
  if (
    typeof adapter !== "function"
    && !(adapter && typeof adapter.generate === "function")
  ) {
    throw new TypeError(
      `${label} must be a function or an object with generate(request)`,
    );
  }
}

function assertDiscussionRounds(value) {
  if (
    !Number.isInteger(value)
    || value < 1
    || value > MAX_DISCUSSION_ROUNDS
  ) {
    throw new RangeError(
      `maxDiscussionRounds must be an integer from 1 to ${MAX_DISCUSSION_ROUNDS}`,
    );
  }
}
