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
