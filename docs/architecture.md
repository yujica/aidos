# Architecture

## System boundary

AIDOS coordinates development work; it is not the system that executes privileged operations. The reference implementation accepts a caller-supplied snapshot, derives a state, and produces a recommendation.

```text
GitHub or another shared workspace
          |
          | read or manually export snapshot
          v
Snapshot adapter (outside this release)
          |
          v
Pure classifier -> Markdown report
          |
          v
Human or authorized coordinator chooses the next action
```

The classifier has no network client and no credential input. This makes its behavior deterministic, testable, and safe to run on fixture data.

## Durable state model

The shared workspace should hold:

- task contract: goal, scope, acceptance criteria, stop conditions;
- implementation identity: owner, branch, pull request, current head;
- validation: the explicit completeness of the check set, required checks, and their terminal results;
- review: findings, severity, resolution, re-review status, and the exact reviewed head;
- authority: any unresolved human decision or consequential approval gate;
- completion evidence: merge, post-merge checks, and remaining work.

Chat transcripts can assist an active session, but they are not a durable source of truth.

## Dispatcher states

| State | Meaning | Default next action |
| --- | --- | --- |
| `draft_created` | Work exists but readiness evidence is incomplete. | Inspect the full task and pull-request state. |
| `waiting_checks` | At least one observed check is non-terminal. | Refresh after checks finish. |
| `checks_failed` | A required check failed. | Return an in-scope fix to the owner. |
| `waiting_review` | Independent review or re-review is required. | Request review of the current head. |
| `review_resolution_required` | Review exists but findings lack visible disposition. | Record decisions in the shared workspace. |
| `waiting_fix` | Accepted findings remain open. | Fix, push, and re-review as required. |
| `ready_candidate` | Evidence appears sufficient while the pull request remains draft. | Run a freshness check and apply the readiness policy. |
| `waiting_human_merge` | The pull request is ready and mergeable. | Stop at explicit human merge approval. |
| `merged` | Merge is observed. | Verify post-merge state without automatic cleanup. |
| `closed_unmerged` | The pull request is closed without a merge. | Keep it unready unless a human explicitly reopens or replaces it. |
| `invalid_snapshot` | Evidence is malformed or internally contradictory. | Reject it and refresh authoritative state. |
| `blocked_human_decision` | A product, scope, schema, migration, or risk decision is unresolved. | Stop and request the exact decision. |

## Precedence

Classification follows safety-first precedence:

1. invalid or contradictory snapshot;
2. unresolved human decision;
3. merged state;
4. closed-unmerged state;
5. known failed required checks;
6. incomplete check evidence;
7. non-terminal checks;
8. missing or stale exact-head review binding;
9. unresolved accepted findings;
10. required re-review;
11. missing review resolution;
12. missing review;
13. human merge gate;
14. readiness candidate;
15. initial draft state.

This order prevents a superficially green pull request from bypassing a higher-priority blocker.

## Check evidence contract

`checksComplete` states whether the supplied array is the complete observed check
set. An empty array means zero required checks only when `checksComplete` is
`true`. Missing, false, or incomplete evidence cannot reach readiness or the
human merge gate. A known required failure remains blocking even if completeness
is false.

Non-terminal checks (`queued`, `in_progress`, or `unknown`) may omit their
conclusion or use `null`, but cannot carry a terminal conclusion. A completed
check must carry one supported conclusion. Required checks pass only with
`success`; `failure`, `cancelled`, `timed_out`, `action_required`, `skipped`, and
`neutral` all fail closed. Optional checks do not satisfy or fail the required
check gate.

## Exact-head review contract

When review is required, a posted review is evidence only when both `headSha` and
`review.reviewedHeadSha` are present and equal. Missing or stale binding returns
to `waiting_review`. A reviewed head, resolution, or non-zero finding count
without a posted review is contradictory input.

## Freshness contract

A snapshot is evidence only for the moment and revision it represents. Before any state-changing action, refresh facts that can drift, including:

- pull-request head;
- draft or ready status;
- checks;
- reviews and unresolved threads;
- mergeability;
- base-branch changes;
- task scope and human decisions.

The classifier cannot prove freshness. The caller owns snapshot provenance and refresh timing.

### Post-merge freshness fan-out

After every observed merge, the coordinator re-evaluates every remaining active
or Ready sibling. `fresh` requires positive evidence for all of the following:

- the actual merged diff and changed paths;
- the sibling's current head and current diff/scope;
- current dependency state;
- applicability of review to the current head and merged base;
- current checks; and
- current mergeability.

The actual merged diff and changed paths may be read once for that merge event
and reused across sibling comparisons. Every sibling-specific fact is read live
for that event. A freshness verdict is never reused across a later merge or a
later Ready/merge decision. Absence of detected overlap is not positive evidence.
Missing, contradictory, ambiguous, or unreadable evidence fails closed to
refresh-required, using existing unready or review/check states as appropriate.

Freshness and refresh consequences are separate decisions. Updating a branch,
revalidating, re-reviewing, or rechecking scope/dependencies is required only
when the live evidence identifies that consequence. `assessPostMergeFreshness`
implements the deterministic, fail-closed portion without reading a network or
performing a write.

### Bounded batch-merge sequence

A human may replace repeated per-PR merge approvals with one authorization for
an exact ordered set of eligible pull requests and approved head SHAs. Execution
remains serial:

```text
full immediate pre-merge gate
  -> merge one enumerated PR
  -> confirm its result
  -> post-merge freshness fan-out to all live siblings
  -> consider the next enumerated PR
```

Before each merge, the next item's current head, eligibility, checks, review,
mergeability, dependencies, scope, and applicable human decisions are read
again. The first item has no preceding merge, so it has no preceding fan-out
requirement. Every later item requires the preceding item to have been merged
and confirmed and its post-merge freshness fan-out to have completed. A
substantive change invalidates that item's approval. Failure or incomplete
evidence stops the sequence; it does not authorize skipping or reordering.
`assessBatchMergeItem` checks the exact-item, exact-head, and serial
preconditions only. It is not a merge executor.

## Non-progress contract

An implementation or reasoning worker stops when materially equivalent failures
or approaches repeat without new evidence, or when investigation would continue
beyond the settled task contract. Ordinary bounded progress does not need a new
recovery hypothesis. Once a stop condition occurs, continuation is permitted
only with a concrete new evidence or hypothesis path that remains bounded by the
same task contract; otherwise the task returns to the coordinator for
execution-profile, model, or tool reselection. Contradictory stop and
continuation evidence, such as simultaneously claiming that investigation is
outside the task contract and that the continuation remains within it, fails
closed to reselection.

This is an evidence rule, not a fixed retry-count policy. Reselection cannot
expand scope, capability, or authority. External benchmark or cost claims may
inform profile selection but are not verified project performance evidence.
`assessNonProgress` exposes this decision as a deterministic pure helper.

## Extension points

Future adapters may read GitHub, GitLab, or another workspace. They should remain separate from the pure classifier and must declare capabilities explicitly:

- read-only observation;
- comment or metadata writes;
- readiness transitions;
- merge or deployment authority.

Adding a read adapter must not silently add write authority.
