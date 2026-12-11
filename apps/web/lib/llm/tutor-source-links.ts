export type TutorSourceLinkKind =
  | "analysis"
  | "plan"
  | "cycle"
  | "target";

export interface TutorSourceLink {
  kind: TutorSourceLinkKind;
  sourceId: string;
  paperId: string;
  analysisId?: string;
  planId?: string;
  cycleId?: string;
}

export interface TutorRequestedSourceIds {
  paperId?: string;
  analysisId?: string;
  planId?: string;
  cycleId?: string;
}

export interface ResolvedTutorSourceIds {
  paperId?: string;
  analysisId?: string;
  planId?: string;
  cycleId?: string;
}

export class TutorSourceLinkConflictError extends Error {
  readonly field: keyof ResolvedTutorSourceIds;

  constructor(field: keyof ResolvedTutorSourceIds) {
    super(`tutor source ${field} conflict`);
    this.field = field;
  }
}

/**
 * Reconciles already owner-scoped database rows. A browser-supplied source id
 * can narrow the context, but it cannot choose a different paper, analysis,
 * plan or remediation cycle from the linked server records.
 */
export function reconcileTutorSourceLinks(
  requested: TutorRequestedSourceIds,
  links: TutorSourceLink[],
): ResolvedTutorSourceIds {
  const resolved: ResolvedTutorSourceIds = { ...requested };
  for (const link of links) {
    mergeId(resolved, "paperId", link.paperId);
    if (link.kind === "analysis") {
      mergeId(resolved, "analysisId", link.sourceId);
    }
    if (link.kind === "plan") {
      mergeId(resolved, "planId", link.sourceId);
    }
    if (link.kind === "cycle") {
      mergeId(resolved, "cycleId", link.sourceId);
    }
    if (link.analysisId) mergeId(resolved, "analysisId", link.analysisId);
    if (link.planId) mergeId(resolved, "planId", link.planId);
    if (link.cycleId) mergeId(resolved, "cycleId", link.cycleId);
  }
  return resolved;
}

function mergeId(
  resolved: ResolvedTutorSourceIds,
  field: keyof ResolvedTutorSourceIds,
  value: string,
) {
  const current = resolved[field];
  if (current && current !== value) {
    throw new TutorSourceLinkConflictError(field);
  }
  resolved[field] = value;
}
