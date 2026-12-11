/**
 * Methodology fusion agent (agent 2).
 *
 * This module is intentionally provider-neutral. The caller injects a
 * `generate(payload)` adapter, while this module owns prompt construction,
 * evidence sufficiency checks, output validation, and fail-closed behavior.
 */

import {
  CANDIDATE_STATUS,
  STYLE_POLICY,
} from "./contracts.mjs";

export const FUSION_AGENT_VERSION = "methodology-fusion-agent-v1";
export const FUSION_RESULT_SCHEMA_VERSION = "methodology-fusion-result-v1";
export const FUSION_STYLE_POLICY = STYLE_POLICY;

const FIXED_STATUS = CANDIDATE_STATUS;
const MIN_TEACHERS = 2;
const MIN_EVIDENCE_COVERAGE_BPS = 6_000;

const PROHIBITED_METRIC_KEY =
  /(?:^|_)(?:followers?|fans?|views?|plays?|likes?|comments?|danmaku|coins?|favorites?|shares?|popularity|engagement)(?:_|$)|^(?:publicMetrics|followerCount|fanCount|viewCount|playCount|likeCount|commentCount|danmakuCount|coinCount|favoriteCount|shareCount|popularityScore|engagementRate)$/i;
const PROHIBITED_RAW_CONTENT_KEY =
  /(?:^|_)(?:transcript|subtitle|asr|ocr|comment_text|comments_text|danmaku_text|raw_text|full_text|media_file)(?:_|$)|^(?:commentText|commentsText|danmakuText|rawText|fullText|mediaFile)$/i;
const PROHIBITED_EVALUATION_TEXT =
  /粉丝(?:数|量|多|少)?|播放量|点赞量|评论量|弹幕量|互动量|热度高|热度低|\bfollower(?:s| count)?\b|\bview(?:s| count)?\b|\bplay count\b|\bpopularity\b|\bengagement rate\b/i;
const PROHIBITED_APPROVAL_VALUES = new Set([
  "approved",
  "auto_approved",
  "published",
  "publishable",
  "recommended",
  "production_ready",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function firstString(...values) {
  for (const value of values.flat()) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function uniqueStrings(values) {
  return [
    ...new Set(
      asArray(values)
        .filter((value) => typeof value === "string" && value.trim())
        .map((value) => value.trim()),
    ),
  ];
}

function evidenceRefsFrom(value) {
  if (!isRecord(value)) return [];
  return uniqueStrings([
    ...asArray(value.evidenceRefs),
    ...asArray(value.evidence_ids),
    ...asArray(value.evidenceIds),
    ...asArray(value.sourceEvidenceIds),
    ...asArray(value.source_evidence_ids),
  ]);
}

function teacherFromExtraction(extraction, index) {
  const teacher = isRecord(extraction.teacher) ? extraction.teacher : {};
  const suppliedName = firstString(
    teacher.suppliedName,
    teacher.supplied_name,
    extraction.suppliedName,
    extraction.supplied_name,
    extraction.teacherName,
    extraction.teacher_name,
    extraction.teacher_supplied_name,
  );
  const displayName = firstString(
    teacher.displayName,
    teacher.display_name,
    teacher.name,
    extraction.resolvedDisplayName,
    extraction.resolved_display_name,
    suppliedName,
  );
  const teacherKey = firstString(
    teacher.teacherKey,
    teacher.teacher_key,
    teacher.teacherId,
    teacher.teacher_id,
    teacher.id,
    extraction.teacherKey,
    extraction.teacher_key,
    extraction.teacherId,
    extraction.teacher_id,
    suppliedName,
    displayName,
    `teacher-${index + 1}`,
  );
  return { teacherKey, suppliedName: suppliedName || displayName, displayName };
}

function relevantAgent1Videos(extraction, knowledgeNodeId) {
  const videos = asArray(extraction.videos).filter(isRecord);
  if (!knowledgeNodeId) return videos;
  return videos.filter((video) => {
    const nodeIds = uniqueStrings([
      ...asArray(video.knowledge_node_ids),
      ...asArray(video.knowledgeNodeIds),
    ]);
    // An unassigned video is an evidence gap, not evidence for every node.
    return nodeIds.includes(knowledgeNodeId);
  });
}

function evidenceFromExtraction(extraction, knowledgeNodeId) {
  const rows = [
    ...asArray(extraction.evidence),
    ...asArray(extraction.evidenceItems),
    ...asArray(extraction.evidence_items),
    ...asArray(extraction.sourceEvidence),
    ...asArray(extraction.source_evidence),
    ...asArray(extraction.evidencePackets),
    ...asArray(extraction.evidence_packets),
  ];
  for (const video of relevantAgent1Videos(extraction, knowledgeNodeId)) {
    const candidates = asArray(video.methodology_candidates).filter(isRecord);
    const refs = uniqueStrings([
      ...asArray(video.evidence_refs),
      ...asArray(video.evidenceRefs),
      ...candidates.flatMap((candidate) => [
        ...asArray(candidate.evidence_refs),
        ...asArray(candidate.evidenceRefs),
      ]),
    ]);
    for (const evidenceId of refs) {
      rows.push({
        evidenceId,
        evidenceType: "validated_agent1_evidence_reference",
        contentId: firstString(
          video.inventory_event_id,
          video.inventoryEventId,
          video.native_content_id,
          video.nativeContentId,
        ),
      });
    }
  }
  const byId = new Map();
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const evidenceId = firstString(
      row.evidenceId,
      row.evidence_id,
      row.id,
      row.inventoryEventId,
      row.inventory_event_id,
      row.contentId,
      row.content_id,
      row.nativeContentId,
      row.native_content_id,
    );
    if (!evidenceId || byId.has(evidenceId)) continue;
    byId.set(evidenceId, {
      evidenceId,
      evidenceType: firstString(
        row.evidenceType,
        row.evidence_type,
        row.evidenceClass,
        row.evidence_class,
        row.kind,
        row.source,
        "structured_claim_evidence",
      ),
      contentId: firstString(
        row.contentId,
        row.content_id,
        row.inventoryEventId,
        row.inventory_event_id,
        row.nativeContentId,
        row.native_content_id,
      ),
      title: firstString(row.title),
      canonicalUrl: firstString(row.canonicalUrl, row.canonical_url),
      publishedAt: firstString(row.publishedAt, row.published_at),
    });
  }
  return [...byId.values()];
}

function methodologyFromExtraction(extraction, knowledgeNodeId) {
  // Only the extractor contract's per-video candidates are trusted. Legacy
  // top-level methodology fields bypass video/node/evidence validation.
  // A narrow compatibility path remains for standalone, pre-contract fusion
  // fixtures; real extractor outputs always carry agent_version.
  if (!extraction.agent_version && !extraction.agentVersion) {
    for (const candidate of [
      extraction.methodology,
      extraction.methodologyCandidate,
      extraction.methodology_candidate,
      extraction.extractedMethodology,
      extraction.extracted_methodology,
    ]) {
      if (isRecord(candidate)) return candidate;
    }
  }
  const candidates = relevantAgent1Videos(extraction, knowledgeNodeId)
    .flatMap((video) =>
      asArray(video.methodology_candidates).filter(isRecord)
    );
  if (candidates.length > 0) {
    const expanded = {
      invariantCore: [],
      applicabilityConditions: [],
      conditionalBranches: [],
      steps: [],
      selfChecks: [],
      commonErrors: [],
      limitations: [],
    };
    for (const candidate of candidates) {
      const evidenceRefs = uniqueStrings([
        ...asArray(candidate.evidence_refs),
        ...asArray(candidate.evidenceRefs),
      ]);
      const candidateKey = firstString(
        candidate.methodology_key,
        candidate.methodologyKey,
      );
      const candidateName = firstString(
        candidate.methodology_name,
        candidate.methodologyName,
      );
      if (candidateName) {
        expanded.invariantCore.push({
          id: candidateKey,
          claim: candidateName,
          evidenceRefs,
        });
      }
      for (const action of uniqueStrings(candidate.steps)) {
        expanded.steps.push({ action, evidenceRefs });
      }
      for (const check of uniqueStrings([
        ...asArray(candidate.self_checks),
        ...asArray(candidate.selfChecks),
      ])) {
        expanded.selfChecks.push({ check, evidenceRefs });
      }
      for (const error of uniqueStrings([
        ...asArray(candidate.common_mistakes),
        ...asArray(candidate.commonMistakes),
      ])) {
        expanded.commonErrors.push({ error, evidenceRefs });
      }
      for (const claim of uniqueStrings(candidate.limitations)) {
        expanded.limitations.push({ claim, evidenceRefs });
      }
      for (const condition of uniqueStrings([
        ...asArray(candidate.problem_signals),
        ...asArray(candidate.problemSignals),
        ...asArray(candidate.applicability),
      ])) {
        expanded.applicabilityConditions.push({ condition, evidenceRefs });
      }
      for (const when of uniqueStrings([
        ...asArray(candidate.selection_rules),
        ...asArray(candidate.selectionRules),
      ])) {
        expanded.conditionalBranches.push({
          when,
          evidenceRefs,
        });
      }
    }
    return expanded;
  }
  return {};
}

const CLAIM_LIST_FIELDS = [
  "invariantCore",
  "invariant_core",
  "core",
  "coreMethods",
  "core_methods",
  "principles",
  "applicabilityConditions",
  "applicability_conditions",
  "conditions",
  "conditionalBranches",
  "conditional_branches",
  "steps",
  "methodSteps",
  "method_steps",
  "selfChecks",
  "self_checks",
  "pitfalls",
  "limitations",
  "commonErrors",
  "common_errors",
  "counterexamples",
  "claims",
];

function claimsFromMethodology(methodology) {
  const inheritedRefs = evidenceRefsFrom(methodology);
  const claims = [];
  for (const field of CLAIM_LIST_FIELDS) {
    for (const [index, claim] of asArray(methodology[field]).entries()) {
      if (typeof claim === "string") {
        if (claim.trim()) {
          claims.push({
            key: `${field}:${index}`,
            text: claim.trim(),
            evidenceRefs: inheritedRefs,
          });
        }
        continue;
      }
      if (!isRecord(claim)) continue;
      const text = firstString(
        claim.claim,
        claim.action,
        claim.principle,
        claim.condition,
        claim.when,
        claim.check,
        claim.error,
        claim.case,
        claim.position,
        claim.description,
      );
      if (!text) continue;
      claims.push({
        key: firstString(
          claim.claimKey,
          claim.claim_key,
          claim.id,
          `${field}:${index}`,
        ),
        text,
        stance: firstString(claim.stance, claim.position, claim.decision),
        evidenceRefs: uniqueStrings([
          ...evidenceRefsFrom(claim),
          ...inheritedRefs,
        ]),
      });
    }
  }
  return claims;
}

function normalizeExplicitConflict(conflict, fallbackId) {
  if (!isRecord(conflict)) return null;
  const issue = firstString(
    conflict.issue,
    conflict.description,
    conflict.question,
    conflict.claimKey,
    conflict.claim_key,
  );
  if (!issue) return null;
  return {
    conflictId: firstString(
      conflict.conflictId,
      conflict.conflict_id,
      conflict.id,
      fallbackId,
    ),
    issue,
    positions: asArray(conflict.positions)
      .filter(isRecord)
      .map((position) => ({
        teacherKey: firstString(
          position.teacherKey,
          position.teacher_key,
          position.teacherId,
          position.teacher_id,
          position.teacher,
        ),
        position: firstString(
          position.position,
          position.claim,
          position.stance,
          position.description,
        ),
        evidenceRefs: evidenceRefsFrom(position),
      }))
      .filter((position) => position.position),
  };
}

function normalizeFusionInput(input) {
  if (!isRecord(input)) {
    throw new TypeError("Fusion input must be an object.");
  }
  const subject = firstString(input.subject, input.subjectCode, input.subject_code);
  const sourceNode = isRecord(input.knowledgeNode)
    ? input.knowledgeNode
    : isRecord(input.node)
      ? input.node
      : {};
  const knowledgeNode = {
    id: firstString(
      sourceNode.id,
      sourceNode.nodeId,
      sourceNode.node_id,
      input.knowledgeNodeId,
      input.knowledge_node_id,
      input.nodeId,
      input.node_id,
    ),
    title: firstString(
      sourceNode.title,
      sourceNode.name,
      input.knowledgeNodeTitle,
      input.knowledge_node_title,
    ),
  };
  const extractionRows = [
    ...asArray(input.extractionResults),
    ...asArray(input.agent1Outputs),
    ...asArray(input.teacherExtractions),
  ];
  const extractions = extractionRows.map((row, index) => {
    const extraction = isRecord(row) ? row : {};
    const teacher = teacherFromExtraction(extraction, index);
    const evidence = evidenceFromExtraction(extraction, knowledgeNode.id);
    const methodology = methodologyFromExtraction(
      extraction,
      knowledgeNode.id,
    );
    const claims = claimsFromMethodology(methodology);
    const evidenceIds = new Set(evidence.map((item) => item.evidenceId));
    const supportedClaims = claims.filter(
      (claim) =>
        claim.evidenceRefs.length > 0
        && claim.evidenceRefs.every((reference) => evidenceIds.has(reference)),
    );
    return {
      extractionId: firstString(
        extraction.extractionId,
        extraction.extraction_id,
        extraction.id,
        `extraction-${index + 1}`,
      ),
      subject: firstString(
        extraction.subject,
        extraction.subjectCode,
        extraction.subject_code,
      ),
      knowledgeNodeId: firstString(
        extraction.knowledgeNodeId,
        extraction.knowledge_node_id,
        extraction.nodeId,
        extraction.node_id,
        relevantAgent1Videos(extraction, knowledgeNode.id).length > 0
          ? knowledgeNode.id
          : "",
      ),
      status: firstString(extraction.status),
      teacher,
      evidence,
      methodology,
      claims,
      supportedClaimCount: supportedClaims.length,
      totalClaimCount: claims.length,
    };
  });

  const conflicts = [];
  const explicitConflictSources = [
    ...asArray(input.knownConflicts),
    ...asArray(input.known_conflicts),
    ...asArray(input.evidenceConflicts),
    ...asArray(input.evidence_conflicts),
  ];
  for (const extraction of extractionRows) {
    if (!isRecord(extraction)) continue;
    explicitConflictSources.push(
      ...asArray(extraction.conflicts),
      ...asArray(extraction.disagreements),
    );
  }
  for (const [index, conflict] of explicitConflictSources.entries()) {
    const normalized = normalizeExplicitConflict(
      conflict,
      `explicit-conflict-${index + 1}`,
    );
    if (normalized) conflicts.push(normalized);
  }

  const claimsByKey = new Map();
  for (const extraction of extractions) {
    for (const claim of extraction.claims) {
      if (!claim.stance || claim.key.includes(":")) continue;
      const positions = claimsByKey.get(claim.key) ?? [];
      positions.push({
        teacherKey: extraction.teacher.teacherKey,
        position: claim.stance,
        evidenceRefs: claim.evidenceRefs,
      });
      claimsByKey.set(claim.key, positions);
    }
  }
  for (const [claimKey, positions] of claimsByKey) {
    if (
      new Set(positions.map((position) => position.position.toLowerCase())).size
      < 2
    ) {
      continue;
    }
    const conflictId = `claim:${claimKey}`;
    if (conflicts.some((conflict) => conflict.conflictId === conflictId)) continue;
    conflicts.push({
      conflictId,
      issue: claimKey,
      positions,
    });
  }

  return {
    runId: firstString(input.runId, input.run_id),
    subject,
    knowledgeNode,
    extractions,
    conflicts,
  };
}

function assessEvidence(normalized) {
  const teachers = new Map();
  let totalClaims = 0;
  let supportedClaims = 0;
  let usableResults = 0;
  const invalidScope = [];

  for (const extraction of normalized.extractions) {
    const key = extraction.teacher.teacherKey;
    const state = teachers.get(key) ?? {
      teacherKey: key,
      suppliedName: extraction.teacher.suppliedName,
      displayName: extraction.teacher.displayName,
      evidenceIds: new Set(),
      resultCount: 0,
      totalClaims: 0,
      supportedClaims: 0,
    };
    state.resultCount += 1;
    state.totalClaims += extraction.totalClaimCount;
    state.supportedClaims += extraction.supportedClaimCount;
    for (const item of extraction.evidence) {
      state.evidenceIds.add(item.evidenceId);
    }
    teachers.set(key, state);
    totalClaims += extraction.totalClaimCount;
    supportedClaims += extraction.supportedClaimCount;
    if (
      extraction.totalClaimCount > 0
      && extraction.supportedClaimCount > 0
      && extraction.evidence.length > 0
    ) {
      usableResults += 1;
    }
    if (extraction.subject && extraction.subject !== normalized.subject) {
      invalidScope.push(
        `${extraction.extractionId}:subject=${extraction.subject}`,
      );
    }
    if (
      extraction.knowledgeNodeId
      && extraction.knowledgeNodeId !== normalized.knowledgeNode.id
    ) {
      invalidScope.push(
        `${extraction.extractionId}:knowledgeNodeId=${extraction.knowledgeNodeId}`,
      );
    }
  }

  const teacherRows = [...teachers.values()].map((teacher) => ({
    ...teacher,
    evidenceIds: [...teacher.evidenceIds],
  }));
  const usableTeacherRows = teacherRows.filter(
    (teacher) =>
      teacher.totalClaims > 0
      && teacher.supportedClaims > 0
      && teacher.evidenceIds.length > 0,
  );
  const ratioBps =
    totalClaims === 0
      ? 0
      : Math.floor((supportedClaims * 10_000) / totalClaims);
  const gaps = [];
  if (!normalized.subject) {
    gaps.push({
      code: "missing_subject",
      message: "A subject is required before subject-level fusion.",
    });
  }
  if (!normalized.knowledgeNode.id || !normalized.knowledgeNode.title) {
    gaps.push({
      code: "missing_knowledge_node",
      message: "A stable knowledge-node id and title are required.",
    });
  }
  if (teacherRows.length < MIN_TEACHERS) {
    gaps.push({
      code: "insufficient_teacher_coverage",
      message: `Fusion requires at least ${MIN_TEACHERS} distinct teachers.`,
    });
  }
  if (usableTeacherRows.length < MIN_TEACHERS) {
    gaps.push({
      code: "insufficient_evidence_bearing_teachers",
      message: `At least ${MIN_TEACHERS} teachers need evidence-linked method claims.`,
    });
  }
  if (ratioBps < MIN_EVIDENCE_COVERAGE_BPS) {
    gaps.push({
      code: "insufficient_evidence_coverage",
      message:
        `Evidence-linked claim coverage is ${ratioBps} bps; `
        + `${MIN_EVIDENCE_COVERAGE_BPS} bps is required.`,
    });
  }
  if (invalidScope.length > 0) {
    gaps.push({
      code: "mixed_subject_or_node_scope",
      message: "Agent 1 outputs do not all target the requested subject and node.",
      details: invalidScope,
    });
  }
  const incompleteConflicts = normalized.conflicts.filter((conflict) => {
    if (conflict.positions.length < 2) return true;
    return conflict.positions.some((position) => {
      const teacher = teachers.get(position.teacherKey);
      return (
        !teacher
        || position.evidenceRefs.length === 0
        || position.evidenceRefs.some(
          (reference) => !teacher.evidenceIds.has(reference),
        )
      );
    });
  });
  if (incompleteConflicts.length > 0) {
    gaps.push({
      code: "incomplete_conflict_evidence",
      message:
        "One or more conflicts lack two teacher positions with traceable evidence.",
      details: incompleteConflicts.map((conflict) => conflict.conflictId),
    });
  }

  return {
    sourceResultCount: normalized.extractions.length,
    supportedSourceResultCount: usableResults,
    teacherCount: teacherRows.length,
    teachersWithUsableEvidence: usableTeacherRows.length,
    totalClaimCount: totalClaims,
    supportedClaimCount: supportedClaims,
    ratioBps,
    teachers: teacherRows,
    sufficient: gaps.length === 0,
    gaps,
  };
}

function sanitizeForPrompt(value, seen = new WeakSet()) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForPrompt(item, seen));
  }
  if (!isRecord(value)) {
    return typeof value === "string" && value.length > 1_200
      ? `${value.slice(0, 1_200)}…`
      : value;
  }
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    if (PROHIBITED_METRIC_KEY.test(key) || PROHIBITED_RAW_CONTENT_KEY.test(key)) {
      continue;
    }
    output[key] = sanitizeForPrompt(item, seen);
  }
  seen.delete(value);
  return output;
}

/**
 * Build the complete prompt for the provider adapter.
 */
export function buildFusionPrompt(input) {
  const normalized = normalizeFusionInput(input);
  const evidence = assessEvidence(normalized);
  const promptInput = sanitizeForPrompt({
    runId: normalized.runId,
    subject: normalized.subject,
    knowledgeNode: normalized.knowledgeNode,
    evidenceSummary: {
      sourceResultCount: evidence.sourceResultCount,
      supportedSourceResultCount: evidence.supportedSourceResultCount,
      teacherCount: evidence.teacherCount,
      teachersWithUsableEvidence: evidence.teachersWithUsableEvidence,
      totalClaimCount: evidence.totalClaimCount,
      supportedClaimCount: evidence.supportedClaimCount,
      ratioBps: evidence.ratioBps,
    },
    extractionResults: normalized.extractions.map((extraction) => ({
      extractionId: extraction.extractionId,
      subject: extraction.subject,
      knowledgeNodeId: extraction.knowledgeNodeId,
      status: extraction.status,
      teacher: extraction.teacher,
      evidence: extraction.evidence,
      methodology: extraction.methodology,
    })),
    knownConflicts: normalized.conflicts,
  });

  return [
    `你是学科方法论融合 Agent（${FUSION_AGENT_VERSION}）。`,
    "任务：只根据第 1 Agent 的结构化证据，对同一学科、同一知识节点的多位教师方法进行融合。",
    "",
    "不可违反的规则：",
    "1. 逐位教师列出有证据支持的方法特长、限制和适用条件；这是方法边界分析，不评价教师人格或整体水平。",
    "2. 粉丝数、播放量、点赞、评论、弹幕和热度不得用于判断教学优劣、决定取舍或提高置信度。",
    "3. 不得补写视频、字幕、评论或帖子中未由输入证据支持的内容，也不得模仿教师个人措辞、身份或声音。",
    "4. 冲突证据必须保留为条件分支、待复核分歧或反例，不得制造虚假共识。",
    "5. 融合候选必须包含：不变核心、条件分支、顺序步骤、选择矩阵、自检、易错纠正、反例、教师来源归因和保留分歧。",
    `6. status 必须严格为 ${FIXED_STATUS}；你无权批准、发布或推荐。`,
    `   style_policy 必须严格为 ${FUSION_STYLE_POLICY}。`,
    "7. 若证据覆盖不足，reviewDisposition 必须为 human_review_required，fusedMethod 各数组保持为空，并在 gaps 中明确缺口。",
    "8. 每个实质结论都必须给出 evidenceRefs；融合结论还必须给出 teacherRefs。",
    "",
    "仅输出一个 JSON 对象，不要 Markdown。输出字段契约：",
    JSON.stringify({
      agentVersion: FUSION_AGENT_VERSION,
      schemaVersion: FUSION_RESULT_SCHEMA_VERSION,
      style_policy: FUSION_STYLE_POLICY,
      subject: "<same as input>",
      knowledgeNode: { id: "<same as input>", title: "<same as input>" },
      status: FIXED_STATUS,
      reviewDisposition:
        "academic_review_required | human_review_required",
      evidenceCoverage: {
        sourceResultCount: 0,
        supportedSourceResultCount: 0,
        teacherCount: 0,
        teachersWithUsableEvidence: 0,
        totalClaimCount: 0,
        supportedClaimCount: 0,
        ratioBps: 0,
      },
      teacherAssessments: [
        {
          teacherKey: "<stable input teacher key>",
          suppliedName: "<input supplied name>",
          strengths: [
            {
              claim: "<evidence-supported method strength>",
              evidenceRefs: ["<evidence id>"],
            },
          ],
          limitations: [
            {
              claim: "<evidence-supported method boundary>",
              evidenceRefs: ["<evidence id>"],
            },
          ],
          applicableConditions: [
            {
              condition: "<when it applies>",
              evidenceRefs: ["<evidence id>"],
            },
          ],
        },
      ],
      fusedMethod: {
        invariantCore: [
          {
            claim: "<cross-teacher invariant>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>", "<teacher key>"],
          },
        ],
        conditionalBranches: [
          {
            when: "<condition>",
            thenSteps: ["<step>"],
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        steps: [
          {
            sequence: 1,
            action: "<action>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        selectionMatrix: [
          {
            condition: "<observable condition>",
            choose: "<method branch>",
            avoid: "<optional unsuitable branch>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        selfChecks: [
          {
            check: "<check>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        commonErrors: [
          {
            error: "<error>",
            correction: "<correction>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        counterexamples: [
          {
            case: "<counterexample>",
            whyMethodFails: "<failure reason>",
            adjustment: "<adjustment>",
            evidenceRefs: ["<evidence id>"],
            teacherRefs: ["<teacher key>"],
          },
        ],
        teacherAttributions: [
          {
            teacherKey: "<teacher key>",
            contribution: "<contribution>",
            evidenceRefs: ["<evidence id>"],
          },
        ],
      },
      preservedDisagreements: [
        {
          conflictId: "<known conflict id>",
          issue: "<issue>",
          positions: [
            {
              teacherKey: "<teacher key>",
              position: "<position>",
              evidenceRefs: ["<evidence id>"],
            },
          ],
          resolution: "preserve_as_branch | human_review_required | unresolved",
          reason: "<why the disagreement remains>",
          sourceConflictIds: ["<known conflict id>"],
        },
      ],
      gaps: [],
    }),
    "",
    "输入：",
    JSON.stringify(promptInput),
  ].join("\n");
}

function visit(value, visitor, path = "$", seen = new WeakSet()) {
  visitor(value, path);
  if (Array.isArray(value)) {
    value.forEach((item, index) => visit(item, visitor, `${path}[${index}]`, seen));
    return;
  }
  if (!isRecord(value) || seen.has(value)) return;
  seen.add(value);
  for (const [key, item] of Object.entries(value)) {
    visitor({ key, value: item }, `${path}.${key}`);
    visit(item, visitor, `${path}.${key}`, seen);
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateReferenceArray({
  item,
  field,
  path,
  allowed,
  errors,
  minimum = 1,
}) {
  const refs = uniqueStrings(item?.[field]);
  if (refs.length < minimum) {
    errors.push(`${path}.${field} must contain at least ${minimum} reference(s).`);
  }
  for (const reference of refs) {
    if (!allowed.has(reference)) {
      errors.push(`${path}.${field} contains unknown reference ${reference}.`);
    }
  }
  return refs;
}

function validateClaimItems({
  items,
  path,
  textFields,
  evidenceIds,
  teacherKeys,
  errors,
  requireTeachers = true,
  minimum = 1,
}) {
  if (!Array.isArray(items) || items.length < minimum) {
    errors.push(`${path} must contain at least ${minimum} item(s).`);
    return;
  }
  items.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${itemPath} must be an object.`);
      return;
    }
    for (const field of textFields) {
      if (!isNonEmptyString(item[field])) {
        errors.push(`${itemPath}.${field} must be a non-empty string.`);
      }
    }
    validateReferenceArray({
      item,
      field: "evidenceRefs",
      path: itemPath,
      allowed: evidenceIds,
      errors,
    });
    if (requireTeachers) {
      validateReferenceArray({
        item,
        field: "teacherRefs",
        path: itemPath,
        allowed: teacherKeys,
        errors,
      });
    }
  });
}

/**
 * Validate a proposed fusion result without mutating it.
 *
 * @returns {{ok: boolean, errors: string[], evidenceAssessment: object}}
 */
export function validateFusionResult(result, input) {
  const normalized = normalizeFusionInput(input);
  const assessment = assessEvidence(normalized);
  const errors = [];
  if (!isRecord(result)) {
    return {
      ok: false,
      errors: ["Fusion result must be an object."],
      evidenceAssessment: assessment,
    };
  }

  if (result.agentVersion !== FUSION_AGENT_VERSION) {
    errors.push(`agentVersion must be ${FUSION_AGENT_VERSION}.`);
  }
  if (result.schemaVersion !== FUSION_RESULT_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${FUSION_RESULT_SCHEMA_VERSION}.`);
  }
  if (result.style_policy !== FUSION_STYLE_POLICY) {
    errors.push(`style_policy must be ${FUSION_STYLE_POLICY}.`);
  }
  if (result.status !== FIXED_STATUS) {
    errors.push(`status must be ${FIXED_STATUS}.`);
  }
  if (result.subject !== normalized.subject) {
    errors.push("subject must match the fusion input.");
  }
  if (
    !isRecord(result.knowledgeNode)
    || result.knowledgeNode.id !== normalized.knowledgeNode.id
    || result.knowledgeNode.title !== normalized.knowledgeNode.title
  ) {
    errors.push("knowledgeNode id and title must match the fusion input.");
  }
  if (
    !["academic_review_required", "human_review_required"].includes(
      result.reviewDisposition,
    )
  ) {
    errors.push(
      "reviewDisposition must require academic review or human review.",
    );
  }
  if (!assessment.sufficient && result.reviewDisposition !== "human_review_required") {
    errors.push("Insufficient evidence must produce human_review_required.");
  }
  const gapCodes = new Set(
    asArray(result.gaps)
      .filter(isRecord)
      .map((gap) => gap.code)
      .filter(isNonEmptyString),
  );
  const blockingExecutionGap = [
    "missing_generation_adapter",
    "generation_failed",
    "invalid_model_output",
  ].some((code) => gapCodes.has(code));
  const requiresSubstantiveFusion =
    assessment.sufficient && !blockingExecutionGap;
  if (
    gapCodes.has("invalid_model_output")
    && result.modelOutputRejected !== true
  ) {
    errors.push(
      "invalid_model_output must set modelOutputRejected=true for auditability.",
    );
  }

  visit(result, (value, path) => {
    if (
      isRecord(value)
      && typeof value.key === "string"
      && (
        PROHIBITED_METRIC_KEY.test(value.key)
        || PROHIBITED_RAW_CONTENT_KEY.test(value.key)
      )
    ) {
      errors.push(`${path} contains prohibited field ${value.key}.`);
    }
    if (
      typeof value === "string"
      && PROHIBITED_EVALUATION_TEXT.test(value)
      && !/^\$\.gaps\[\d+\]\.details(?:\[|$)/.test(path)
    ) {
      errors.push(`${path} uses popularity/engagement as fusion evidence.`);
    }
    if (
      isRecord(value)
      && typeof value.key === "string"
      && /(?:status|decision|approval|recommendation)/i.test(value.key)
      && typeof value.value === "string"
      && PROHIBITED_APPROVAL_VALUES.has(value.value.toLowerCase())
    ) {
      errors.push(`${path} attempts to approve, publish, or recommend.`);
    }
  });

  const coverage = result.evidenceCoverage;
  if (!isRecord(coverage)) {
    errors.push("evidenceCoverage must be an object.");
  } else {
    for (const key of [
      "sourceResultCount",
      "supportedSourceResultCount",
      "teacherCount",
      "teachersWithUsableEvidence",
      "totalClaimCount",
      "supportedClaimCount",
      "ratioBps",
    ]) {
      if (coverage[key] !== assessment[key]) {
        errors.push(
          `evidenceCoverage.${key} must equal the computed value ${assessment[key]}.`,
        );
      }
    }
  }

  const teacherKeys = new Set(
    assessment.teachers.map((teacher) => teacher.teacherKey),
  );
  const globalEvidenceIds = new Set(
    assessment.teachers.flatMap((teacher) => teacher.evidenceIds),
  );
  const expectedTeacherNames = new Map(
    assessment.teachers.map((teacher) => [
      teacher.teacherKey,
      teacher.suppliedName,
    ]),
  );
  const teacherEvidence = new Map(
    assessment.teachers.map((teacher) => [
      teacher.teacherKey,
      new Set(teacher.evidenceIds),
    ]),
  );

  const assessments = asArray(result.teacherAssessments);
  const seenTeachers = new Set();
  if (assessments.length !== teacherKeys.size) {
    errors.push("teacherAssessments must contain every input teacher exactly once.");
  }
  assessments.forEach((teacher, index) => {
    const path = `teacherAssessments[${index}]`;
    if (!isRecord(teacher) || !teacherKeys.has(teacher.teacherKey)) {
      errors.push(`${path}.teacherKey must reference an input teacher.`);
      return;
    }
    if (seenTeachers.has(teacher.teacherKey)) {
      errors.push(`${path}.teacherKey is duplicated.`);
    }
    seenTeachers.add(teacher.teacherKey);
    if (teacher.suppliedName !== expectedTeacherNames.get(teacher.teacherKey)) {
      errors.push(`${path}.suppliedName must preserve the supplied teacher name.`);
    }
    const allowedEvidence = teacherEvidence.get(teacher.teacherKey);
    const minimum = requiresSubstantiveFusion ? 1 : 0;
    validateClaimItems({
      items: teacher.strengths,
      path: `${path}.strengths`,
      textFields: ["claim"],
      evidenceIds: allowedEvidence,
      teacherKeys,
      errors,
      requireTeachers: false,
      minimum,
    });
    validateClaimItems({
      items: teacher.limitations,
      path: `${path}.limitations`,
      textFields: ["claim"],
      evidenceIds: allowedEvidence,
      teacherKeys,
      errors,
      requireTeachers: false,
      minimum,
    });
    validateClaimItems({
      items: teacher.applicableConditions,
      path: `${path}.applicableConditions`,
      textFields: ["condition"],
      evidenceIds: allowedEvidence,
      teacherKeys,
      errors,
      requireTeachers: false,
      minimum,
    });
  });
  for (const teacherKey of teacherKeys) {
    if (!seenTeachers.has(teacherKey)) {
      errors.push(`teacherAssessments is missing ${teacherKey}.`);
    }
  }

  const fused = isRecord(result.fusedMethod) ? result.fusedMethod : {};
  const minimumFusedItems = requiresSubstantiveFusion ? 1 : 0;
  validateClaimItems({
    items: fused.invariantCore,
    path: "fusedMethod.invariantCore",
    textFields: ["claim"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  if (requiresSubstantiveFusion) {
    asArray(fused.invariantCore).forEach((item, index) => {
      if (uniqueStrings(item?.teacherRefs).length < MIN_TEACHERS) {
        errors.push(
          `fusedMethod.invariantCore[${index}].teacherRefs must show cross-teacher agreement.`,
        );
      }
    });
  }
  validateClaimItems({
    items: fused.conditionalBranches,
    path: "fusedMethod.conditionalBranches",
    textFields: ["when"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  asArray(fused.conditionalBranches).forEach((branch, index) => {
    if (
      !Array.isArray(branch?.thenSteps)
      || branch.thenSteps.length === 0
      || branch.thenSteps.some((step) => !isNonEmptyString(step))
    ) {
      errors.push(
        `fusedMethod.conditionalBranches[${index}].thenSteps must contain executable steps.`,
      );
    }
  });
  validateClaimItems({
    items: fused.steps,
    path: "fusedMethod.steps",
    textFields: ["action"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  asArray(fused.steps).forEach((step, index) => {
    if (step?.sequence !== index + 1) {
      errors.push(
        `fusedMethod.steps[${index}].sequence must equal ${index + 1}.`,
      );
    }
  });
  validateClaimItems({
    items: fused.selectionMatrix,
    path: "fusedMethod.selectionMatrix",
    textFields: ["condition", "choose"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  validateClaimItems({
    items: fused.selfChecks,
    path: "fusedMethod.selfChecks",
    textFields: ["check"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  validateClaimItems({
    items: fused.commonErrors,
    path: "fusedMethod.commonErrors",
    textFields: ["error", "correction"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  validateClaimItems({
    items: fused.counterexamples,
    path: "fusedMethod.counterexamples",
    textFields: ["case", "whyMethodFails", "adjustment"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    minimum: minimumFusedItems,
  });
  validateClaimItems({
    items: fused.teacherAttributions,
    path: "fusedMethod.teacherAttributions",
    textFields: ["contribution"],
    evidenceIds: globalEvidenceIds,
    teacherKeys,
    errors,
    requireTeachers: false,
    minimum: minimumFusedItems,
  });
  const attributionKeys = new Set();
  asArray(fused.teacherAttributions).forEach((attribution, index) => {
    if (!teacherKeys.has(attribution?.teacherKey)) {
      errors.push(
        `fusedMethod.teacherAttributions[${index}].teacherKey is unknown.`,
      );
    } else {
      attributionKeys.add(attribution.teacherKey);
      const allowed = teacherEvidence.get(attribution.teacherKey);
      for (const ref of uniqueStrings(attribution.evidenceRefs)) {
        if (!allowed.has(ref)) {
          errors.push(
            `fusedMethod.teacherAttributions[${index}].evidenceRefs `
            + `contains evidence not owned by ${attribution.teacherKey}.`,
          );
        }
      }
    }
  });
  if (requiresSubstantiveFusion) {
    for (const teacherKey of teacherKeys) {
      if (!attributionKeys.has(teacherKey)) {
        errors.push(`teacherAttributions is missing ${teacherKey}.`);
      }
    }
  }

  const preserved = asArray(result.preservedDisagreements);
  const preservedConflictIds = new Set();
  preserved.forEach((disagreement, index) => {
    const path = `preservedDisagreements[${index}]`;
    if (!isRecord(disagreement)) {
      errors.push(`${path} must be an object.`);
      return;
    }
    if (!isNonEmptyString(disagreement.conflictId)) {
      errors.push(`${path}.conflictId is required.`);
    } else {
      preservedConflictIds.add(disagreement.conflictId);
    }
    if (!isNonEmptyString(disagreement.issue)) {
      errors.push(`${path}.issue is required.`);
    }
    if (
      !["preserve_as_branch", "human_review_required", "unresolved"].includes(
        disagreement.resolution,
      )
    ) {
      errors.push(`${path}.resolution must preserve rather than erase conflict.`);
    }
    if (!isNonEmptyString(disagreement.reason)) {
      errors.push(`${path}.reason is required.`);
    }
    const positions = asArray(disagreement.positions);
    if (positions.length < 2 && assessment.sufficient) {
      errors.push(`${path}.positions must retain at least two positions.`);
    }
    positions.forEach((position, positionIndex) => {
      const positionPath = `${path}.positions[${positionIndex}]`;
      if (!isRecord(position) || !teacherKeys.has(position.teacherKey)) {
        errors.push(`${positionPath}.teacherKey must reference an input teacher.`);
        return;
      }
      if (!isNonEmptyString(position.position)) {
        errors.push(`${positionPath}.position is required.`);
      }
      validateReferenceArray({
        item: position,
        field: "evidenceRefs",
        path: positionPath,
        allowed: teacherEvidence.get(position.teacherKey),
        errors,
      });
    });
    const sourceConflictIds = new Set(
      uniqueStrings(disagreement.sourceConflictIds),
    );
    if (
      isNonEmptyString(disagreement.conflictId)
      && !sourceConflictIds.has(disagreement.conflictId)
    ) {
      errors.push(`${path}.sourceConflictIds must include conflictId.`);
    }
  });
  for (const conflict of normalized.conflicts) {
    if (!preservedConflictIds.has(conflict.conflictId)) {
      errors.push(
        `Known conflict ${conflict.conflictId} must be retained in preservedDisagreements.`,
      );
    }
  }

  if (!Array.isArray(result.gaps)) {
    errors.push("gaps must be an array.");
  }
  if (
    !assessment.sufficient
    && !asArray(result.gaps).some(
      (gap) =>
        isRecord(gap)
        && assessment.gaps.some((expected) => expected.code === gap.code),
    )
  ) {
    errors.push("Insufficient evidence must be represented in gaps.");
  }

  return { ok: errors.length === 0, errors, evidenceAssessment: assessment };
}

function emptyFusedMethod() {
  return {
    invariantCore: [],
    conditionalBranches: [],
    steps: [],
    selectionMatrix: [],
    selfChecks: [],
    commonErrors: [],
    counterexamples: [],
    teacherAttributions: [],
  };
}

function safeConflictRows(normalized, assessment) {
  const teacherKeys = new Set(
    assessment.teachers.map((teacher) => teacher.teacherKey),
  );
  const teacherEvidence = new Map(
    assessment.teachers.map((teacher) => [
      teacher.teacherKey,
      new Set(teacher.evidenceIds),
    ]),
  );
  return normalized.conflicts.map((conflict) => ({
    conflictId: conflict.conflictId,
    issue: conflict.issue,
    positions: conflict.positions.filter(
      (position) =>
        teacherKeys.has(position.teacherKey)
        && position.evidenceRefs.length > 0
        && position.evidenceRefs.every((ref) =>
          teacherEvidence.get(position.teacherKey).has(ref)
        ),
    ),
    resolution: "human_review_required",
    reason: "The evidence conflict is retained for independent academic review.",
    sourceConflictIds: [conflict.conflictId],
  }));
}

function buildGapResult(
  normalized,
  assessment,
  additionalGaps = [],
  options = {},
) {
  return {
    agentVersion: FUSION_AGENT_VERSION,
    schemaVersion: FUSION_RESULT_SCHEMA_VERSION,
    style_policy: FUSION_STYLE_POLICY,
    subject: normalized.subject,
    knowledgeNode: normalized.knowledgeNode,
    status: FIXED_STATUS,
    reviewDisposition: "human_review_required",
    evidenceCoverage: {
      sourceResultCount: assessment.sourceResultCount,
      supportedSourceResultCount: assessment.supportedSourceResultCount,
      teacherCount: assessment.teacherCount,
      teachersWithUsableEvidence: assessment.teachersWithUsableEvidence,
      totalClaimCount: assessment.totalClaimCount,
      supportedClaimCount: assessment.supportedClaimCount,
      ratioBps: assessment.ratioBps,
    },
    teacherAssessments: assessment.teachers.map((teacher) => ({
      teacherKey: teacher.teacherKey,
      suppliedName: teacher.suppliedName,
      strengths: [],
      limitations: [],
      applicableConditions: [],
    })),
    fusedMethod: emptyFusedMethod(),
    preservedDisagreements: safeConflictRows(normalized, assessment),
    gaps: [...assessment.gaps, ...additionalGaps],
    ...(options.modelOutputRejected ? { modelOutputRejected: true } : {}),
  };
}

function parseGeneratedResult(generated) {
  if (typeof generated === "string") {
    return JSON.parse(generated);
  }
  if (!isRecord(generated)) {
    throw new TypeError("The generation adapter returned no JSON object.");
  }
  for (const key of ["output", "result", "json"]) {
    if (isRecord(generated[key])) return generated[key];
  }
  for (const key of ["outputText", "output_text", "text"]) {
    if (typeof generated[key] === "string") {
      return JSON.parse(generated[key]);
    }
  }
  return generated;
}

/**
 * Execute the fusion agent. Provider/model behavior is injected by the caller.
 * Invalid or unsafe model output fails closed into a human-review gap result.
 */
export async function runFusionAgent({ input, generate }) {
  const normalized = normalizeFusionInput(input);
  const assessment = assessEvidence(normalized);
  if (!assessment.sufficient) {
    return buildGapResult(normalized, assessment);
  }
  if (typeof generate !== "function") {
    return buildGapResult(
      normalized,
      assessment,
      [
        {
          code: "missing_generation_adapter",
          message: "A generation adapter is required for evidence-backed fusion.",
        },
      ],
    );
  }

  let proposed;
  try {
    const generated = await generate({
      agent: "methodology_fusion",
      agentVersion: FUSION_AGENT_VERSION,
      schemaVersion: FUSION_RESULT_SCHEMA_VERSION,
      style_policy: FUSION_STYLE_POLICY,
      prompt: buildFusionPrompt(input),
      input: sanitizeForPrompt(input),
    });
    proposed = parseGeneratedResult(generated);
  } catch (error) {
    return buildGapResult(
      normalized,
      assessment,
      [
        {
          code: "generation_failed",
          message:
            error instanceof Error
              ? `Fusion generation failed: ${error.name}.`
              : "Fusion generation failed.",
        },
      ],
    );
  }

  const validation = validateFusionResult(proposed, input);
  if (!validation.ok) {
    return buildGapResult(
      normalized,
      assessment,
      [
        {
          code: "invalid_model_output",
          message: "Generated fusion was rejected by the evidence contract.",
          details: validation.errors,
        },
      ],
      { modelOutputRejected: true },
    );
  }
  return proposed;
}
