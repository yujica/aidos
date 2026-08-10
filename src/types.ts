export type DispatcherState =
  | 'draft_created'
  | 'waiting_checks'
  | 'checks_failed'
  | 'waiting_review'
  | 'review_resolution_required'
  | 'waiting_fix'
  | 'ready_candidate'
  | 'waiting_human_merge'
  | 'merged'
  | 'closed_unmerged'
  | 'invalid_snapshot'
  | 'blocked_human_decision';

export type CheckStatus = 'queued' | 'in_progress' | 'completed' | 'unknown';

export type CheckConclusion =
  | 'success'
  | 'failure'
  | 'cancelled'
  | 'skipped'
  | 'neutral'
  | 'timed_out'
  | 'action_required'
  | null;

export interface CheckSnapshot {
  name: string;
  status: CheckStatus;
  conclusion?: CheckConclusion;
  required?: boolean;
}

export interface ReviewSnapshot {
  required: boolean;
  posted: boolean;
  reviewedHeadSha?: string;
  resolutionRecorded: boolean;
  unresolvedMustCount: number;
  acceptedShouldPendingCount?: number;
  reReviewRequired?: boolean;
}

export interface PullRequestSnapshot {
  repository: string;
  number: number;
  state: 'open' | 'closed';
  draft: boolean;
  merged: boolean;
  mergeable: boolean | null;
  headSha?: string;
  changedFiles?: string[];
  checksComplete: boolean;
  checks: CheckSnapshot[];
  review: ReviewSnapshot;
  humanDecisionRequired?: boolean;
  humanDecisionReason?: string;
}

export interface Classification {
  state: DispatcherState;
  observed: string[];
  recommendedNextAction: string;
  approvalGate: 'none' | 'merge' | 'decision';
  prohibitedAutomaticActions: string[];
}
