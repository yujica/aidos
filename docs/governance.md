# Governance and operating contract

## Roles

A small AIDOS deployment may use these logical roles:

- **Human operator:** launches sessions and approves consequential actions.
- **Coordinator:** reconstructs current state, selects one next action, and assigns the appropriate capability.
- **Implementation owner:** performs one bounded task on one branch and pull request.
- **Independent reviewer:** evaluates the complete change without owning its implementation.
- **Verifier:** checks objective evidence such as tests, static analysis, or deployment status.

A person or tool may hold several low-risk roles, but implementation and independent final review should remain separate when risk warrants it.

## One-task invariant

For implementation work:

```text
one task = one implementation owner = one branch = one pull request
```

This invariant reduces duplicate work, conflicting patches, and ambiguous accountability. Parallel work should use independent tasks with non-overlapping ownership.

## Authority is capability-specific

Model quality does not grant permission. Every actor receives an explicit capability set. A strong model with read-only authority remains read-only.

Execution-profile, model, or tool reselection also preserves the original task
scope and capability set. It is an execution choice, never an authority grant.

## Licensing and publication authority

The public repository maintainer, using the public identity `yujica`, is the
stated copyright holder and Apache-2.0 licensor for included AIDOS material, to
the extent the maintainer holds the relevant publication rights. The maintainer
has explicitly authorized this Apache-2.0 release within that scope. AIDOS and
its originating development are personal development independent of the
maintainer's employer. This authorization does not represent a legal audit or
assert that no third-party rights exist.

Typical human approval gates include:

- merge to a protected branch;
- production or customer-facing deployment;
- credentials and infrastructure changes;
- destructive or live data operations;
- schema and migration decisions;
- product behavior decisions;
- task-scope expansion;
- branch deletion or irreversible cleanup.

Merge approval is per pull request by default. A human may instead grant one
bounded batch-merge authorization only by naming the exact ordered pull-request
set and approved head for each item. That authorization grants merge authority
only for those enumerated items in that order. It grants no deployment, release,
data, credential, infrastructure, scope, schema, migration, product, cleanup, or
other consequential authority.

Batch execution is serial, never parallel. Immediately before each item, the
operator runs the complete merge gate against live evidence. The operator then
merges one item, confirms the result, and completes the post-merge freshness
fan-out before considering the next. The first item has no preceding merge and
therefore no preceding fan-out requirement; every later item requires that
preceding fan-out to be complete. Reordering, an ineligible item, incomplete
evidence, or a substantive change to an item stops the batch and invalidates the
affected approval rather than widening it.

## Review contract

Review findings should be classified by impact, for example:

- **Must:** blocks readiness or merge.
- **Should:** valuable and normally accepted when safe and in scope.
- **Nit:** optional polish.

Each finding receives a visible disposition: accepted, partially accepted, rejected with rationale, deferred with tracking, or invalidated by changed evidence. A fix that materially changes behavior or the reviewed head requires re-review.

## Stop conditions

Stop and ask for a decision when:

- two reasonable interpretations would produce different behavior;
- the requested change requires scope expansion;
- sources of truth conflict materially;
- a schema or migration choice is unresolved;
- credentials, deployment, or live data access would be required;
- review is not converging and additional complexity is accumulating;
- the actor lacks the required capability.

Also stop and return the task to the coordinator for execution-profile/model/tool
reselection when materially equivalent failures or approaches repeat without new
evidence, or investigation would run beyond the settled task contract. Ordinary
bounded progress may continue without a new recovery path. After a stop, continue
only with a concrete, bounded new evidence or hypothesis path; contradictory
evidence fails closed to reselection. No fixed retry count is normative, and
external benchmark or cost claims are not project performance evidence unless the
project verifies them.

Stopping is a correct state transition, not a failed run.

## Repository neutrality

The public AIDOS project must use fictitious examples and must never depend on a private product repository. Integrators should keep organization-specific policy in their own repositories and expose only the minimum snapshot required by the classifier.
