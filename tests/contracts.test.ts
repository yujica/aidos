import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessBatchMergeItem,
  assessNonProgress,
  assessPostMergeFreshness,
} from '../src/contracts.js';
import type {
  BatchItemEvidence,
  FreshnessEvidence,
} from '../src/contracts.js';

const positiveFreshnessEvidence: FreshnessEvidence = {
  merged_diff: 'supports_fresh',
  sibling_head: 'supports_fresh',
  sibling_diff_scope: 'supports_fresh',
  dependency_state: 'supports_fresh',
  review_applicability: 'supports_fresh',
  checks: 'supports_fresh',
  mergeability: 'supports_fresh',
};

test('allows ordinary bounded progress without requiring a new recovery path', () => {
  const result = assessNonProgress({
    materiallyEquivalentFailureOrApproachWithoutNewEvidence: false,
    investigationBeyondTaskContract: false,
    concreteNewEvidenceOrHypothesisPath: false,
    taskRemainsBounded: true,
  });

  assert.equal(result.decision, 'continue');
  assert.equal(result.nonProgressStopTriggered, false);
  assert.equal(result.continuationPermitted, true);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.scopeAndAuthorityUnchanged, true);
});

test('allows continuation after a stop only with a concrete bounded new path', () => {
  const result = assessNonProgress({
    materiallyEquivalentFailureOrApproachWithoutNewEvidence: true,
    investigationBeyondTaskContract: false,
    concreteNewEvidenceOrHypothesisPath: true,
    taskRemainsBounded: true,
  });

  assert.equal(result.decision, 'continue');
  assert.equal(result.nonProgressStopTriggered, true);
  assert.equal(result.continuationPermitted, true);
  assert.equal(result.scopeAndAuthorityUnchanged, true);
});

test('reselects on equivalent repetition without encoding a retry count', () => {
  const result = assessNonProgress({
    materiallyEquivalentFailureOrApproachWithoutNewEvidence: true,
    investigationBeyondTaskContract: false,
    concreteNewEvidenceOrHypothesisPath: false,
    taskRemainsBounded: true,
  });

  assert.equal(result.decision, 'reselect_execution_profile');
  assert.match(result.reasons.join(' '), /equivalent failures or approaches/);
  assert.equal(result.nonProgressStopTriggered, true);
  assert.equal(result.continuationPermitted, false);
  assert.equal(result.scopeAndAuthorityUnchanged, true);
});

test('reselects when investigation leaves the settled task contract', () => {
  const result = assessNonProgress({
    materiallyEquivalentFailureOrApproachWithoutNewEvidence: false,
    investigationBeyondTaskContract: true,
    concreteNewEvidenceOrHypothesisPath: true,
    taskRemainsBounded: false,
  });

  assert.equal(result.decision, 'reselect_execution_profile');
});

test('fails closed for contradictory non-progress evidence', () => {
  const result = assessNonProgress({
    materiallyEquivalentFailureOrApproachWithoutNewEvidence: false,
    investigationBeyondTaskContract: true,
    concreteNewEvidenceOrHypothesisPath: true,
    taskRemainsBounded: true,
  });

  assert.equal(result.decision, 'reselect_execution_profile');
  assert.equal(result.continuationPermitted, false);
  assert.match(result.reasons.join(' '), /contradictory/);
  assert.equal(result.scopeAndAuthorityUnchanged, true);
});

test('freshness requires positive evidence for every live dimension', () => {
  assert.equal(assessPostMergeFreshness(positiveFreshnessEvidence).verdict, 'fresh');

  for (const status of [
    'requires_refresh',
    'missing',
    'contradictory',
    'ambiguous',
    'unreadable',
  ] as const) {
    const result = assessPostMergeFreshness({
      ...positiveFreshnessEvidence,
      review_applicability: status,
    });
    assert.equal(result.verdict, 'refresh_required');
    assert.deepEqual(result.insufficientEvidence, ['review_applicability']);
  }
});

test('refresh consequences are explicit, deduplicated, and absent for fresh evidence', () => {
  const stale = assessPostMergeFreshness({
    ...positiveFreshnessEvidence,
    checks: 'requires_refresh',
  }, ['revalidate', 'revalidate']);
  assert.deepEqual(stale.requiredConsequences, ['revalidate']);

  const fresh = assessPostMergeFreshness(positiveFreshnessEvidence, ['update_branch']);
  assert.deepEqual(fresh.requiredConsequences, []);
});

const authorization = {
  humanApproved: true,
  orderedItems: [
    { pullRequest: 41, approvedHeadSha: 'head-41' },
    { pullRequest: 42, approvedHeadSha: 'head-42' },
  ],
} as const;

function batchEvidence(overrides: Partial<BatchItemEvidence> = {}): BatchItemEvidence {
  return {
    pullRequest: 42,
    currentHeadSha: 'head-42',
    eligible: true,
    substantiveChangeSinceApproval: false,
    immediatePreMergeGatePassed: true,
    priorItemsMergedAndConfirmed: true,
    postMergeFreshnessFanOutComplete: true,
    ...overrides,
  };
}

test('authorizes the first batch item without a preceding fan-out', () => {
  const result = assessBatchMergeItem(authorization, 0, batchEvidence({
    pullRequest: 41,
    currentHeadSha: 'head-41',
    priorItemsMergedAndConfirmed: false,
    postMergeFreshnessFanOutComplete: false,
  }));

  assert.equal(result.authorized, true);
  assert.equal(result.authority, 'merge_enumerated_item_only');
});

test('authorizes only the exact next batch item after serial gates', () => {
  const result = assessBatchMergeItem(authorization, 1, batchEvidence());
  assert.equal(result.authorized, true);
  assert.equal(result.authority, 'merge_enumerated_item_only');
});

test('rejects a later batch item when the preceding freshness fan-out is incomplete', () => {
  const result = assessBatchMergeItem(
    authorization,
    1,
    batchEvidence({ postMergeFreshnessFanOutComplete: false }),
  );

  assert.equal(result.authorized, false);
  assert.equal(result.authority, 'none');
  assert.match(result.reasons.join(' '), /preceding post-merge freshness fan-out/);
});

test('batch authorization fails closed for order, head, change, eligibility, and serial gates', () => {
  const rejected = [
    assessBatchMergeItem({ ...authorization, humanApproved: false }, 1, batchEvidence()),
    assessBatchMergeItem(authorization, 1, batchEvidence({ pullRequest: 41 })),
    assessBatchMergeItem(authorization, 1, batchEvidence({ currentHeadSha: 'changed-head' })),
    assessBatchMergeItem(authorization, 1, batchEvidence({ substantiveChangeSinceApproval: true })),
    assessBatchMergeItem(authorization, 1, batchEvidence({ eligible: false })),
    assessBatchMergeItem(authorization, 1, batchEvidence({ immediatePreMergeGatePassed: false })),
    assessBatchMergeItem(authorization, 1, batchEvidence({ priorItemsMergedAndConfirmed: false })),
    assessBatchMergeItem(authorization, 2, batchEvidence()),
  ];

  for (const result of rejected) {
    assert.equal(result.authorized, false);
    assert.equal(result.authority, 'none');
    assert.equal(result.reasons.length > 0, true);
  }
});

test('batch authorization rejects malformed exact sets', () => {
  const rejected = [
    assessBatchMergeItem({ humanApproved: true, orderedItems: [] }, 0, batchEvidence()),
    assessBatchMergeItem({
      humanApproved: true,
      orderedItems: [
        { pullRequest: 42, approvedHeadSha: 'head-42' },
        { pullRequest: 42, approvedHeadSha: 'head-42' },
      ],
    }, 0, batchEvidence()),
    assessBatchMergeItem({
      humanApproved: true,
      orderedItems: [{ pullRequest: 42, approvedHeadSha: '' }],
    }, 0, batchEvidence()),
  ];

  for (const result of rejected) assert.equal(result.authorized, false);
});
