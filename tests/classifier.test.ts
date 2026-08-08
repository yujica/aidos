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
    checks: [{ name: 'verify', status: 'completed', conclusion: 'success', required: true }],
    review: {
      required: true,
      posted: false,
      resolutionRecorded: false,
      unresolvedMustCount: 0,
    },
    ...overrides,
  };
}

test('blocks on an explicit human decision before all other transitions', () => {
  const result = classifyPullRequest(snapshot({
    humanDecisionRequired: true,
    humanDecisionReason: 'Product behavior is not specified.',
  }));
  assert.equal(result.state, 'blocked_human_decision');
  assert.equal(result.approvalGate, 'decision');
});

test('classifies a required check failure', () => {
  const result = classifyPullRequest(snapshot({
    checks: [{ name: 'verify', status: 'completed', conclusion: 'failure', required: true }],
  }));
  assert.equal(result.state, 'checks_failed');
});

test('waits for checks before review', () => {
  const result = classifyPullRequest(snapshot({
    checks: [{ name: 'verify', status: 'in_progress', conclusion: null, required: true }],
  }));
  assert.equal(result.state, 'waiting_checks');
});

test('returns unresolved findings to the implementation owner', () => {
  const result = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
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
      resolutionRecorded: false,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(result.state, 'review_resolution_required');
});

test('identifies a ready candidate while the pull request is draft', () => {
  const result = classifyPullRequest(snapshot({
    review: {
      required: true,
      posted: true,
      resolutionRecorded: true,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(result.state, 'ready_candidate');
});

test('stops at the human merge gate', () => {
  const result = classifyPullRequest(snapshot({
    draft: false,
    review: {
      required: true,
      posted: true,
      resolutionRecorded: true,
      unresolvedMustCount: 0,
    },
  }));
  assert.equal(result.state, 'waiting_human_merge');
  assert.equal(result.approvalGate, 'merge');
});

test('reports merged state without authorizing cleanup', () => {
  const result = classifyPullRequest(snapshot({ merged: true, state: 'closed', draft: false }));
  assert.equal(result.state, 'merged');
  assert.match(result.recommendedNextAction, /Do not close work items or delete branches automatically/);
});
