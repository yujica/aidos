import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPullRequest } from '../src/classifier.js';
import type { PullRequestSnapshot } from '../src/types.js';

function snapshot(overrides: Partial<PullRequestSnapshot> = {}): PullRequestSnapshot {
  return {
    repository: 'example-org/sample-service',
    number: 17,
    state: 'open',
    draft: true,
    merged: false,
    mergeable: true,
    headSha: 'example-head',
    changedFiles: ['src/example.ts'],
    checksComplete: true,
    checks: [{ name: 'verify', status: 'completed', conclusion: 'success', required: true }],
    review: {
      required: true,
      posted: true,
      reviewedHeadSha: 'example-head',
      resolutionRecorded: true,
      unresolvedMustCount: 0,
    },
    ...overrides,
  };
}

test('blocks on an explicit human decision before valid state transitions', () => {
  const result = classifyPullRequest(snapshot({
    humanDecisionRequired: true,
    humanDecisionReason: 'Product behavior is not specified.',
  }));
  assert.equal(result.state, 'blocked_human_decision');
  assert.equal(result.approvalGate, 'decision');
});

test('fails closed for every non-success required terminal conclusion', () => {
  for (const conclusion of [
    'failure',
    'cancelled',
    'timed_out',
    'action_required',
    'skipped',
    'neutral',
  ] as const) {
    const result = classifyPullRequest(snapshot({
      checks: [{ name: 'verify', status: 'completed', conclusion, required: true }],
    }));
    assert.equal(result.state, 'checks_failed');
  }
});

test('waits for non-terminal checks before review', () => {
  const result = classifyPullRequest(snapshot({
    checks: [{ name: 'verify', status: 'in_progress', conclusion: null, required: true }],
  }));
  assert.equal(result.state, 'waiting_checks');
});

test('requires complete check evidence even when observed checks pass', () => {
  const result = classifyPullRequest(snapshot({ checksComplete: false }));
  assert.equal(result.state, 'waiting_checks');
  assert.equal(result.observed.includes('checkEvidenceIncomplete=true'), true);
});

test('known required failure wins over incomplete check evidence', () => {
  const result = classifyPullRequest(snapshot({
    checksComplete: false,
    checks: [{ name: 'verify', status: 'completed', conclusion: 'failure', required: true }],
  }));
  assert.equal(result.state, 'checks_failed');
});

test('treats empty checks as zero required only when completeness is true', () => {
  assert.equal(classifyPullRequest(snapshot({ checks: [] })).state, 'ready_candidate');
  assert.equal(classifyPullRequest(snapshot({ checks: [], checksComplete: false })).state, 'waiting_checks');
});

test('does not accept a partial successful check set', () => {
  const result = classifyPullRequest(snapshot({
    checksComplete: false,
    checks: [{ name: 'first', status: 'completed', conclusion: 'success', required: true }],
  }));
  assert.equal(result.state, 'waiting_checks');
});

test('requires a posted review when review is required', () => {
  const result = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: false,
      resolutionRecorded: false,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(result.state, 'waiting_review');
});

test('requires the exact reviewed head when review is required', () => {
  const missing = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
      resolutionRecorded: true,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(missing.state, 'waiting_review');
  assert.equal(missing.observed.includes('reviewedHeadShaMissing=true'), true);

  const stale = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
      reviewedHeadSha: 'stale-head',
      resolutionRecorded: true,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(stale.state, 'waiting_review');
  assert.equal(stale.observed.includes('reviewHeadStale=true'), true);
});

test('requires the current head when review is required', () => {
  const withoutHead = snapshot();
  delete withoutHead.headSha;
  const result = classifyPullRequest(withoutHead);
  assert.equal(result.state, 'waiting_review');
  assert.equal(result.observed.includes('headShaMissing=true'), true);
});

test('returns unresolved findings to the implementation owner', () => {
  const result = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
      reviewedHeadSha: 'example-head',
      resolutionRecorded: true,
      unresolvedMustCount: 1,
    },
  }));
  assert.equal(result.state, 'waiting_fix');
});

test('requires visible review resolution', () => {
  const result = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
      reviewedHeadSha: 'example-head',
      resolutionRecorded: false,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(result.state, 'review_resolution_required');
});

test('identifies a ready candidate only with complete checks and current review', () => {
  assert.equal(classifyPullRequest(snapshot()).state, 'ready_candidate');
});

test('stops at the human merge gate only with complete checks and current review', () => {
  const result = classifyPullRequest(snapshot({ draft: false }));
  assert.equal(result.state, 'waiting_human_merge');
  assert.equal(result.approvalGate, 'merge');
});

test('reports merged state without authorizing cleanup', () => {
  const result = classifyPullRequest(snapshot({ merged: true, state: 'closed', draft: false }));
  assert.equal(result.state, 'merged');
  assert.match(result.recommendedNextAction, /Do not close work items or delete branches automatically/);
});

test('closed and unmerged pull requests never receive a readiness recommendation', () => {
  const result = classifyPullRequest(snapshot({ state: 'closed', merged: false }));
  assert.equal(result.state, 'closed_unmerged');
  assert.equal(/\bready\b|merge approval/i.test(result.recommendedNextAction), false);
});

test('fails closed when a typed caller bypasses contradictory-input validation', () => {
  const invalidSnapshots = [
    snapshot({ merged: true, state: 'open', draft: false }),
    snapshot({ merged: true, state: 'closed', draft: true }),
    snapshot({
      review: {
        required: true,
        posted: false,
        reviewedHeadSha: 'example-head',
        resolutionRecorded: false,
        unresolvedMustCount: 0,
      },
    }),
    snapshot({
      checks: [{ name: 'verify', status: 'queued', conclusion: 'success', required: true }],
    }),
    snapshot({
      checks: [{ name: 'verify', status: 'completed', required: true }],
    }),
  ];

  for (const invalid of invalidSnapshots) {
    assert.equal(classifyPullRequest(invalid).state, 'invalid_snapshot');
  }
});
