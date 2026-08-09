import type {
  CheckConclusion,
  CheckSnapshot,
  CheckStatus,
  PullRequestSnapshot,
  ReviewSnapshot,
} from './types.js';

const CHECK_STATUSES = new Set<CheckStatus>([
  'queued',
  'in_progress',
  'completed',
  'unknown',
]);

const CHECK_CONCLUSIONS = new Set<Exclude<CheckConclusion, null>>([
  'success',
  'failure',
  'cancelled',
  'skipped',
  'neutral',
  'timed_out',
  'action_required',
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${field} must be boolean.`);
  return value;
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${field} must be a non-empty string.`);
  }
  return value;
}

function requireNonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${field} must be a non-negative integer.`);
  }
  return value;
}

function parseCheck(value: unknown, index: number): CheckSnapshot {
  const field = `checks[${index}]`;
  if (!isObject(value)) throw new Error(`${field} must be an object.`);

  const name = requireNonEmptyString(value.name, `${field}.name`);
  if (typeof value.status !== 'string' || !CHECK_STATUSES.has(value.status as CheckStatus)) {
    throw new Error(`${field}.status is invalid.`);
  }

  const check: CheckSnapshot = {
    name,
    status: value.status as CheckStatus,
  };

  if (value.conclusion !== undefined) {
    if (value.conclusion !== null
      && (typeof value.conclusion !== 'string'
        || !CHECK_CONCLUSIONS.has(value.conclusion as Exclude<CheckConclusion, null>))) {
      throw new Error(`${field}.conclusion is invalid.`);
    }
    check.conclusion = value.conclusion as CheckConclusion;
  }

  if (check.status === 'completed') {
    if (check.conclusion === undefined || check.conclusion === null) {
      throw new Error(
        `${field}.conclusion must be a supported terminal conclusion when status is completed.`,
      );
    }
  } else if (check.conclusion !== undefined && check.conclusion !== null) {
    throw new Error(`${field} cannot have a terminal conclusion before status is completed.`);
  }

  if (value.required !== undefined) {
    check.required = requireBoolean(value.required, `${field}.required`);
  }

  return check;
}

function parseReview(value: unknown): ReviewSnapshot {
  if (!isObject(value)) throw new Error('review must be an object.');

  const review: ReviewSnapshot = {
    required: requireBoolean(value.required, 'review.required'),
    posted: requireBoolean(value.posted, 'review.posted'),
    resolutionRecorded: requireBoolean(value.resolutionRecorded, 'review.resolutionRecorded'),
    unresolvedMustCount: requireNonNegativeInteger(
      value.unresolvedMustCount,
      'review.unresolvedMustCount',
    ),
  };

  if (value.reviewedHeadSha !== undefined) {
    review.reviewedHeadSha = requireNonEmptyString(
      value.reviewedHeadSha,
      'review.reviewedHeadSha',
    );
  }

  if (value.acceptedShouldPendingCount !== undefined) {
    review.acceptedShouldPendingCount = requireNonNegativeInteger(
      value.acceptedShouldPendingCount,
      'review.acceptedShouldPendingCount',
    );
  }
  if (value.reReviewRequired !== undefined) {
    review.reReviewRequired = requireBoolean(
      value.reReviewRequired,
      'review.reReviewRequired',
    );
  }

  if (!review.posted) {
    if (review.reviewedHeadSha !== undefined) {
      throw new Error('review.reviewedHeadSha requires review.posted=true.');
    }
    if (review.resolutionRecorded) {
      throw new Error('review.resolutionRecorded requires review.posted=true.');
    }
    if (review.unresolvedMustCount > 0
      || (review.acceptedShouldPendingCount ?? 0) > 0) {
      throw new Error('review finding counts require review.posted=true.');
    }
  }

  return review;
}

export function parseSnapshot(raw: string): PullRequestSnapshot {
  const value: unknown = JSON.parse(raw);
  if (!isObject(value)) throw new Error('Snapshot must be a JSON object.');

  const repository = requireNonEmptyString(value.repository, 'repository');
  if (typeof value.number !== 'number' || !Number.isInteger(value.number) || value.number < 1) {
    throw new Error('number must be a positive integer.');
  }
  if (value.state !== 'open' && value.state !== 'closed') {
    throw new Error('state must be open or closed.');
  }
  if (value.mergeable !== null && typeof value.mergeable !== 'boolean') {
    throw new Error('mergeable must be boolean or null.');
  }
  if (!Array.isArray(value.checks)) throw new Error('checks must be an array.');

  const snapshot: PullRequestSnapshot = {
    repository,
    number: value.number,
    state: value.state,
    draft: requireBoolean(value.draft, 'draft'),
    merged: requireBoolean(value.merged, 'merged'),
    mergeable: value.mergeable,
    checksComplete: requireBoolean(value.checksComplete, 'checksComplete'),
    checks: value.checks.map(parseCheck),
    review: parseReview(value.review),
  };

  if (snapshot.merged && snapshot.state === 'open') {
    throw new Error('merged=true contradicts state=open.');
  }
  if (snapshot.merged && snapshot.draft) {
    throw new Error('merged=true contradicts draft=true.');
  }

  if (value.headSha !== undefined) {
    snapshot.headSha = requireNonEmptyString(value.headSha, 'headSha');
  }
  if (value.changedFiles !== undefined) {
    if (!Array.isArray(value.changedFiles)
      || value.changedFiles.some((item) => typeof item !== 'string' || item.trim() === '')) {
      throw new Error('changedFiles must be an array of non-empty strings.');
    }
    snapshot.changedFiles = [...value.changedFiles] as string[];
  }
  if (value.humanDecisionRequired !== undefined) {
    snapshot.humanDecisionRequired = requireBoolean(
      value.humanDecisionRequired,
      'humanDecisionRequired',
    );
  }
  if (value.humanDecisionReason !== undefined) {
    snapshot.humanDecisionReason = requireNonEmptyString(
      value.humanDecisionReason,
      'humanDecisionReason',
    );
  }

  return snapshot;
}
