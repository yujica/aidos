import type {
  CheckSnapshot,
  Classification,
  PullRequestSnapshot,
} from './types.js';

const PROHIBITED_AUTOMATIC_ACTIONS = [
  'merge a protected branch',
  'deploy to an environment',
  'change credentials or secrets',
  'mutate production data',
  'change infrastructure configuration',
  'close tracking work without an explicit policy',
  'delete branches',
  'expand task scope',
  'make product, schema, or migration decisions',
  'invoke an external AI service',
];

function pendingCheckExists(checks: CheckSnapshot[]): boolean {
  return checks.some((check) =>
    check.status === 'queued' || check.status === 'in_progress' || check.status === 'unknown');
}

function failedRequiredCheckExists(checks: CheckSnapshot[]): boolean {
  return checks.some((check) => {
    if (check.required === false || check.status !== 'completed') return false;
    return check.conclusion === 'failure'
      || check.conclusion === 'timed_out'
      || check.conclusion === 'action_required';
  });
}

function requiredChecksPass(checks: CheckSnapshot[]): boolean {
  const required = checks.filter((check) => check.required !== false);
  return required.every((check) =>
    check.status === 'completed'
      && (check.conclusion === 'success'
        || check.conclusion === 'skipped'
        || check.conclusion === 'neutral'));
}

function observations(snapshot: PullRequestSnapshot): string[] {
  return [
    `repository=${snapshot.repository}`,
    `pullRequest=${snapshot.number}`,
    `state=${snapshot.state}`,
    `draft=${String(snapshot.draft)}`,
    `merged=${String(snapshot.merged)}`,
    `mergeable=${String(snapshot.mergeable)}`,
    `changedFiles=${snapshot.changedFiles?.length ?? 0}`,
  ];
}

function result(
  state: Classification['state'],
  observed: string[],
  recommendedNextAction: string,
  approvalGate: Classification['approvalGate'] = 'none',
): Classification {
  return {
    state,
    observed,
    recommendedNextAction,
    approvalGate,
    prohibitedAutomaticActions: [...PROHIBITED_AUTOMATIC_ACTIONS],
  };
}

export function classifyPullRequest(snapshot: PullRequestSnapshot): Classification {
  const observed = observations(snapshot);

  if (snapshot.humanDecisionRequired) {
    if (snapshot.humanDecisionReason) {
      observed.push(`humanDecisionReason=${snapshot.humanDecisionReason}`);
    }
    return result(
      'blocked_human_decision',
      observed,
      'Stop and request the exact human decision before continuing.',
      'decision',
    );
  }

  if (snapshot.merged) {
    return result(
      'merged',
      observed,
      'Verify post-merge state. Do not close work items or delete branches automatically.',
    );
  }

  if (failedRequiredCheckExists(snapshot.checks)) {
    observed.push('requiredCheckFailure=true');
    return result(
      'checks_failed',
      observed,
      'Return the failure to the implementation owner for an in-scope fix. Keep the pull request unready.',
    );
  }

  if (pendingCheckExists(snapshot.checks)) {
    observed.push('pendingChecks=true');
    return result(
      'waiting_checks',
      observed,
      'Wait for checks to reach a terminal state, refresh the snapshot, and classify again.',
    );
  }

  const pendingAcceptedShould = snapshot.review.acceptedShouldPendingCount ?? 0;
  if (snapshot.review.unresolvedMustCount > 0 || pendingAcceptedShould > 0) {
    observed.push(`unresolvedMustCount=${snapshot.review.unresolvedMustCount}`);
    observed.push(`acceptedShouldPendingCount=${pendingAcceptedShould}`);
    return result(
      'waiting_fix',
      observed,
      'Return accepted findings to the implementation owner and request re-review after the fixes are pushed.',
    );
  }

  if (snapshot.review.reReviewRequired) {
    observed.push('reReviewRequired=true');
    return result(
      'waiting_review',
      observed,
      'Request an independent re-review of the current head before considering readiness.',
    );
  }

  if (snapshot.review.posted && !snapshot.review.resolutionRecorded) {
    observed.push('reviewResolutionRecorded=false');
    return result(
      'review_resolution_required',
      observed,
      'Record the disposition of review findings in the shared workspace.',
    );
  }

  if (snapshot.review.required && !snapshot.review.posted && requiredChecksPass(snapshot.checks)) {
    observed.push('reviewMissing=true');
    return result(
      'waiting_review',
      observed,
      'Request the appropriate independent review and keep the pull request unready.',
    );
  }

  if (!snapshot.draft && snapshot.mergeable === true && requiredChecksPass(snapshot.checks)) {
    observed.push('mergeGateReached=true');
    return result(
      'waiting_human_merge',
      observed,
      'Stop and request explicit human approval for merge.',
      'merge',
    );
  }

  if (snapshot.draft && requiredChecksPass(snapshot.checks)) {
    observed.push('readinessCandidate=true');
    return result(
      'ready_candidate',
      observed,
      'Run a freshness check, then recommend readiness or transition only when policy grants that authority.',
    );
  }

  return result(
    'draft_created',
    observed,
    'Inspect the task contract, complete diff, checks, and review requirements before selecting the next action.',
  );
}
