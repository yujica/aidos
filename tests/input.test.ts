import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSnapshot } from '../src/input.js';

const valid = {
  repository: 'example-org/sample-service',
  number: 17,
  state: 'open',
  draft: true,
  merged: false,
  mergeable: null,
  checksComplete: true,
  checks: [],
  review: {
    required: false,
    posted: false,
    resolutionRecorded: false,
    unresolvedMustCount: 0
  }
};

test('parses a valid snapshot', () => {
  assert.equal(parseSnapshot(JSON.stringify(valid)).number, 17);
});

test('rejects an empty repository', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({ ...valid, repository: '' })),
    /repository must be a non-empty string/,
  );
});

test('rejects an invalid pull request state', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({ ...valid, state: 'pending' })),
    /state must be open or closed/,
  );
});

test('rejects a malformed check instead of trusting nested input', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({
      ...valid,
      checks: [{ name: 'verify', status: 'completed', conclusion: 'invented' }],
    })),
    /checks\[0\]\.conclusion is invalid/,
  );
});

test('rejects a malformed check status', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({
      ...valid,
      checks: [{ name: 'verify', status: 'finished', conclusion: 'success' }],
    })),
    /checks\[0\]\.status is invalid/,
  );
});

test('requires explicit check completeness', () => {
  const { checksComplete: _omitted, ...missingCompleteness } = valid;
  assert.throws(
    () => parseSnapshot(JSON.stringify(missingCompleteness)),
    /checksComplete must be boolean/,
  );
});

test('allows a null conclusion only while a check is non-terminal', () => {
  const parsed = parseSnapshot(JSON.stringify({
    ...valid,
    checks: [{ name: 'verify', status: 'in_progress', conclusion: null, required: true }],
  }));
  assert.equal(parsed.checks[0]?.conclusion, null);
});

test('rejects a terminal conclusion on a non-terminal check', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({
      ...valid,
      checks: [{ name: 'verify', status: 'queued', conclusion: 'success' }],
    })),
    /cannot have a terminal conclusion before status is completed/,
  );
});

test('rejects a completed check without a supported conclusion', () => {
  for (const conclusion of [undefined, null]) {
    const check = conclusion === undefined
      ? { name: 'verify', status: 'completed' }
      : { name: 'verify', status: 'completed', conclusion };
    assert.throws(
      () => parseSnapshot(JSON.stringify({ ...valid, checks: [check] })),
      /conclusion must be a supported terminal conclusion/,
    );
  }
});

test('rejects a malformed review count', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({
      ...valid,
      review: { ...valid.review, unresolvedMustCount: -1 },
    })),
    /review\.unresolvedMustCount must be a non-negative integer/,
  );
});

test('rejects malformed changed-file entries', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({ ...valid, changedFiles: ['src/example.ts', ''] })),
    /changedFiles must be an array of non-empty strings/,
  );
});

test('rejects merged snapshots that are open or draft', () => {
  assert.throws(
    () => parseSnapshot(JSON.stringify({ ...valid, merged: true, state: 'open' })),
    /merged=true contradicts state=open/,
  );
  assert.throws(
    () => parseSnapshot(JSON.stringify({
      ...valid,
      merged: true,
      state: 'closed',
      draft: true,
    })),
    /merged=true contradicts draft=true/,
  );
});

test('rejects review evidence without a posted review', () => {
  const invalidReviews = [
    { ...valid.review, reviewedHeadSha: 'example-head' },
    { ...valid.review, resolutionRecorded: true },
    { ...valid.review, unresolvedMustCount: 1 },
    { ...valid.review, acceptedShouldPendingCount: 1 },
  ];

  for (const review of invalidReviews) {
    assert.throws(
      () => parseSnapshot(JSON.stringify({ ...valid, review })),
      /requires review\.posted=true|finding counts require review\.posted=true/,
    );
  }
});
