/**
 * A paper model request may legitimately run for up to five minutes. The
 * lease is deliberately a little longer, so a healthy request is not taken
 * over while a provider timeout is still in progress.
 */
export const paperRunLeaseMilliseconds = 6 * 60 * 1_000;

export function paperRunLeaseExpiredBefore(now: Date) {
  return new Date(now.getTime() - paperRunLeaseMilliseconds);
}

export function hasFreshPaperRunLease(
  paper: {
    status: string;
    activeRunId: string | null;
    leaseStartedAt: Date | null;
  },
  processingStatus: "extracting" | "analyzing",
  now: Date,
) {
  return (
    paper.status === processingStatus &&
    paper.activeRunId !== null &&
    paper.leaseStartedAt !== null &&
    paper.leaseStartedAt.getTime() > paperRunLeaseExpiredBefore(now).getTime()
  );
}
