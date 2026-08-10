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

const CHECK_STATUSES = new Set(['queued', 'in_progress', 'completed', 'unknown']);
const CHECK_CONCLUSIONS = new Set([
  'success',
  'failure',
  'cancelled',
  'skipped',
  'neutral',
  'timed_out',
  'action_required',
]);

function snapshotContradictions(snapshot: PullRequestSnapshot): string[] {
  const reasons: string[] = [];

  if (snapshot.merged && snapshot.state === 'open') reasons.push('merged=true with state=open');
  if (snapshot.merged && snapshot.draft) reasons.push('merged=true with draft=true');

  if (!snapshot.review.posted) {
    if (snapshot.review.reviewedHeadSha !== undefined) {
      reasons.push('reviewedHeadSha without a posted review');
    }
    if (snapshot.review.resolutionRecorded) {
      reasons.push('review resolution without a posted review');
    }
    if (snapshot.review.unresolvedMustCount > 0
      || (snapshot.review.acceptedShouldPendingCount ?? 0) > 0) {
      reasons.push('review finding counts without a posted review');
    }
  }

  for (const check of snapshot.checks) {
    if (!CHECK_STATUSES.has(check.status)) {
      reasons.push(`check ${check.name} has an invalid status`);
      continue;
    }
    if (check.status === 'completed') {
      if (check.conclusion === undefined
        || check.conclusion === null
        || !CHECK_CONCLUSIONS.has(check.conclusion)) {
        reasons.push(`completed check ${check.name} lacks a supported conclusion`);
      }
    } else if (check.conclusion !== undefined && check.conclusion !== null) {
      reasons.push(`non-terminal check ${check.name} has a terminal conclusion`);
    }
  }

  return reasons;
}

function pendingCheckExists(checks: CheckSnapshot[]): boolean {
  return checks.some((check) =>
    check.status === 'queued' || check.status === 'in_progress' || check.status === 'unknown');
}

function failedRequiredCheckExists(checks: CheckSnapshot[]): boolean {
  return checks.some((check) => {
    if (check.required === false || check.status !== 'completed') return false;
    return check.conclusion !== 'success';
  });
}

function requiredChecksPass(checks: CheckSnapshot[]): boolean {
  const required = checks.filter((check) => check.required !== false);
  return required.every((check) =>
    check.status === 'completed'
      && check.conclusion === 'success');
}

function observations(snapshot: PullRequestSnapshot): string[] {
  return [
    `repository=${snapshot.repository}`,
    `pullRequest=${snapshot.number}`,
    `state=${snapshot.state}`,
    `draft=${String(snapshot.draft)}`,
    `merged=${String(snapshot.merged)}`,
    `mergeable=${String(snapshot.mergeable)}`,
    `checksComplete=${String(snapshot.checksComplete)}`,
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

  const contradictions = snapshotContradictions(snapshot);
  if (contradictions.length > 0) {
    observed.push(...contradictions.map((reason) => `invalidSnapshot=${reason}`));
    return result(
      'invalid_snapshot',
      observed,
      'Reject this snapshot, refresh authoritative pull-request evidence, and keep the pull request unready.',
    );
  }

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

  if (snapshot.state === 'closed') {
    return result(
      'closed_unmerged',
      observed,
      'Keep the closed pull request unready. Reopen or replace it only through an explicit human workflow.',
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

  if (!snapshot.checksComplete) {
    observed.push('checkEvidenceIncomplete=true');
    return result(
      'waiting_checks',
      observed,
      'Refresh the complete required-check set and keep the pull request unready.',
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

  if (snapshot.review.required && snapshot.review.posted) {
    if (!snapshot.headSha) {
      observed.push('headShaMissing=true');
      return result(
        'waiting_review',
        observed,
        'Refresh the current pull-request head and request review bound to that exact head.',
      );
    }
    if (!snapshot.review.reviewedHeadSha) {
      observed.push('reviewedHeadShaMissing=true');
      return result(
        'waiting_review',
        observed,
        'Record the exact reviewed head and keep the pull request unready.',
      );
    }
    if (snapshot.review.reviewedHeadSha !== snapshot.headSha) {
      observed.push(`reviewedHeadSha=${snapshot.review.reviewedHeadSha}`);
      observed.push('reviewHeadStale=true');
      return result(
        'waiting_review',
        observed,
        'Request an independent re-review of the current head and keep the pull request unready.',
      );
    }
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
