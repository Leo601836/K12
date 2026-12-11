export type AnalysisLogicalAttempt = 1 | 2;

export interface ProviderRequestBudget {
  readonly limit: number;
  used: number;
  readonly logicalAttempts: Set<AnalysisLogicalAttempt>;
}

const MAX_OVERLOAD_RETRIES_PER_CALL = 2;

export function createProviderRequestBudget(limit: number): ProviderRequestBudget {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new TypeError("provider request budget must be a positive integer");
  }
  return { limit, used: 0, logicalAttempts: new Set() };
}

export function remainingProviderRequests(budget: ProviderRequestBudget) {
  return Math.max(0, budget.limit - budget.used);
}

export function providerOverloadRetriesForBudget(budget: ProviderRequestBudget) {
  return Math.max(
    0,
    Math.min(
      MAX_OVERLOAD_RETRIES_PER_CALL,
      remainingProviderRequests(budget) - 1,
    ),
  );
}

export function consumeProviderRequest(
  budget: ProviderRequestBudget,
  logicalAttempt?: AnalysisLogicalAttempt,
) {
  if (remainingProviderRequests(budget) < 1) return false;
  budget.used += 1;
  if (logicalAttempt) budget.logicalAttempts.add(logicalAttempt);
  return true;
}
