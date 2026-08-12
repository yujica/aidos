# AIDOS

AIDOS is an experimental, human-governed framework for coordinating AI coding agents through durable GitHub state.

It treats development orchestration as a small operating system:

- **GitHub is shared memory.** Issues, pull requests, reviews, checks, and decisions are the durable state.
- **A coordinator selects one next action.** Work is reduced to a bounded task with explicit scope and completion criteria.
- **Workers are replaceable processes.** Each implementation task has one owner, one branch, and one pull request.
- **Humans retain authority.** Merge, deployment, data mutation, credentials, and product or schema decisions remain explicit approval gates.
- **Automation starts read-only.** The included dispatcher classifies a supplied pull-request snapshot and recommends a next action. It does not call GitHub or modify anything.

## Status

AIDOS is an early public reference implementation. The current release provides documentation, a deterministic read-only classifier and orchestration contract helpers, a Markdown report CLI, tests, and a publication leak scanner. It is not an autonomous merge or deployment service.

## Core flow

```text
Human request
    |
    v
Coordinator reconstructs state from GitHub
    |
    v
One bounded task contract
    |
    v
Implementation owner -> branch -> pull request
    |
    v
Checks and independent review
    |
    +--> fixes and re-review
    |
    v
Human approval gate for merge or other consequential action
```

## Quick start

Requirements: Node.js 20 or newer.

```bash
npm ci
npm run verify
npm run report -- examples/ready-candidate.json
```

The report command reads a local JSON file. No network request is made.

## What is included

- `src/`: snapshot types, classifier, report formatter, and CLI.
- `tests/`: state-machine and input-validation tests.
- `examples/`: fictitious pull-request snapshots.
- `docs/architecture.md`: system model and state transitions.
- `docs/governance.md`: authority boundaries and operating rules.
- `scripts/scan-publication.mjs`: fail-closed publication scanner.
- `docs/publication-checklist.md`: clean-room export and release gate.

## Non-goals

AIDOS does not:

- start external AI sessions;
- merge pull requests;
- deploy software;
- write to databases or cloud services;
- manage credentials;
- replace product ownership or security review;
- infer approval from vague continuation commands.

## Design constraints

1. Durable decisions belong in the shared workspace, not only in chat history.
2. One task has one implementation owner to avoid duplicate work.
3. Review findings are resolved explicitly and visibly.
4. Unstable facts are refreshed before state-changing actions.
5. Consequential operations stop at a named human approval gate.
6. Read-only observation and write authority are separate capabilities.

Workers that repeat materially equivalent attempts without new evidence, or that
move beyond a settled task contract, stop and return control to the coordinator.
Changing an execution profile, model, or tool never changes task scope or
authority. In a multi-pull-request portfolio, every merge triggers a fail-closed
freshness re-evaluation of each remaining active/Ready sibling. Human merge
approval remains per pull request unless a human approves one exact, ordered,
bounded batch under the serial contract in `docs/governance.md`.

Readiness additionally requires an explicitly complete check snapshot. Required
checks pass only with `status: "completed"` and `conclusion: "success"`;
`skipped` and `neutral` are fail-closed for required checks. When review is
required, `review.reviewedHeadSha` must exactly match the current `headSha`.

## License

Apache License 2.0. See `LICENSE`.
