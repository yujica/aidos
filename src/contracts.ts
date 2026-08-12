export type NonProgressDecision = 'continue' | 'reselect_execution_profile';

export interface NonProgressEvidence {
  materiallyEquivalentFailureOrApproachWithoutNewEvidence: boolean;
  investigationBeyondTaskContract: boolean;
  concreteNewEvidenceOrHypothesisPath: boolean;
  taskRemainsBounded: boolean;
}

export interface NonProgressAssessment {
  decision: NonProgressDecision;
  reasons: string[];
  nonProgressStopTriggered: boolean;
  continuationPermitted: boolean;
  scopeAndAuthorityUnchanged: true;
}

export function assessNonProgress(evidence: NonProgressEvidence): NonProgressAssessment {
  const reasons: string[] = [];
  const contradictoryEvidence =
    (evidence.investigationBeyondTaskContract && evidence.taskRemainsBounded)
    || (!evidence.investigationBeyondTaskContract && !evidence.taskRemainsBounded);
  const nonProgressStopTriggered =
    evidence.materiallyEquivalentFailureOrApproachWithoutNewEvidence
    || evidence.investigationBeyondTaskContract;

  if (evidence.materiallyEquivalentFailureOrApproachWithoutNewEvidence) {
    reasons.push('materially equivalent failures or approaches are repeating without new evidence');
  }
  if (evidence.investigationBeyondTaskContract) {
    reasons.push('investigation has moved beyond the settled task contract');
  }
  if (contradictoryEvidence) {
    reasons.push('non-progress evidence is contradictory and cannot establish a safe continuation');
  }
  if (nonProgressStopTriggered && !evidence.concreteNewEvidenceOrHypothesisPath) {
    reasons.push('no concrete new evidence or hypothesis path is available');
  }
  if (nonProgressStopTriggered && !evidence.taskRemainsBounded) {
    reasons.push('the continuation path is not bounded by the task contract');
  }

  const continuationPermitted = !nonProgressStopTriggered || (
    !contradictoryEvidence
    && evidence.concreteNewEvidenceOrHypothesisPath
    && evidence.taskRemainsBounded
  );

  return {
    decision: continuationPermitted ? 'continue' : 'reselect_execution_profile',
    reasons,
    nonProgressStopTriggered,
    continuationPermitted,
    scopeAndAuthorityUnchanged: true,
  };
}

export type FreshnessEvidenceStatus =
  | 'supports_fresh'
  | 'requires_refresh'
  | 'missing'
  | 'contradictory'
  | 'ambiguous'
  | 'unreadable';

export type FreshnessEvidenceKind =
  | 'merged_diff'
  | 'sibling_head'
  | 'sibling_diff_scope'
  | 'dependency_state'
  | 'review_applicability'
  | 'checks'
  | 'mergeability';

export type FreshnessEvidence = Record<FreshnessEvidenceKind, FreshnessEvidenceStatus>;

export type RefreshConsequence =
  | 'update_branch'
  | 'revalidate'
  | 'rereview'
  | 'recheck_scope_or_dependencies';

export interface FreshnessAssessment {
  verdict: 'fresh' | 'refresh_required';
  insufficientEvidence: FreshnessEvidenceKind[];
  requiredConsequences: RefreshConsequence[];
}

export function assessPostMergeFreshness(
  evidence: FreshnessEvidence,
  requiredConsequences: RefreshConsequence[] = [],
): FreshnessAssessment {
  const insufficientEvidence = (Object.entries(evidence) as [FreshnessEvidenceKind, FreshnessEvidenceStatus][])
    .filter(([, status]) => status !== 'supports_fresh')
    .map(([kind]) => kind);

  return {
    verdict: insufficientEvidence.length === 0 ? 'fresh' : 'refresh_required',
    insufficientEvidence,
    requiredConsequences: insufficientEvidence.length === 0
      ? []
      : [...new Set(requiredConsequences)],
  };
}

export interface BatchMergeItem {
  pullRequest: number;
  approvedHeadSha: string;
}

export interface BatchMergeAuthorization {
  humanApproved: boolean;
  orderedItems: readonly BatchMergeItem[];
}

export interface BatchItemEvidence {
  pullRequest: number;
  currentHeadSha: string;
  eligible: boolean;
  substantiveChangeSinceApproval: boolean;
  immediatePreMergeGatePassed: boolean;
  priorItemsMergedAndConfirmed: boolean;
  postMergeFreshnessFanOutComplete: boolean;
}

export interface BatchItemAssessment {
  authorized: boolean;
  reasons: string[];
  authority: 'merge_enumerated_item_only' | 'none';
}

export function assessBatchMergeItem(
  authorization: BatchMergeAuthorization,
  itemIndex: number,
  evidence: BatchItemEvidence,
): BatchItemAssessment {
  const approved = authorization.orderedItems[itemIndex];
  const reasons: string[] = [];
  const pullRequests = authorization.orderedItems.map((item) => item.pullRequest);

  if (!authorization.humanApproved) reasons.push('explicit human batch approval is absent');
  if (authorization.orderedItems.length === 0) reasons.push('the approved ordered set is empty');
  if (new Set(pullRequests).size !== pullRequests.length) {
    reasons.push('the approved ordered set contains duplicate pull requests');
  }
  if (authorization.orderedItems.some((item) =>
    !Number.isInteger(item.pullRequest) || item.pullRequest <= 0 || item.approvedHeadSha.trim() === '')) {
    reasons.push('the approved ordered set contains a malformed item');
  }
  if (!Number.isInteger(itemIndex) || itemIndex < 0) reasons.push('the item index is invalid');
  if (!approved) reasons.push('the item is not in the exact approved ordered set');
  if (approved && evidence.pullRequest !== approved.pullRequest) {
    reasons.push('the pull request is not the next approved item');
  }
  if (approved && evidence.currentHeadSha !== approved.approvedHeadSha) {
    reasons.push('the current head does not match the approved head');
  }
  if (evidence.substantiveChangeSinceApproval) {
    reasons.push('substantive change invalidated this item approval');
  }
  if (!evidence.eligible) reasons.push('the item is not currently eligible');
  if (!evidence.immediatePreMergeGatePassed) reasons.push('the immediate pre-merge gate did not pass');
  if (itemIndex > 0 && !evidence.priorItemsMergedAndConfirmed) {
    reasons.push('prior items were not merged and confirmed serially');
  }
  if (itemIndex > 0 && !evidence.postMergeFreshnessFanOutComplete) {
    reasons.push('the preceding post-merge freshness fan-out is incomplete');
  }

  return {
    authorized: reasons.length === 0,
    reasons,
    authority: reasons.length === 0 ? 'merge_enumerated_item_only' : 'none',
  };
}
