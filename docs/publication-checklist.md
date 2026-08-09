# Publication checklist

This checklist is mandatory before copying this directory into a public repository.

## Clean-room export

- [ ] Copy only the allow-listed contents of this directory.
- [ ] Initialize an empty repository with a fresh root commit.
- [ ] Do not fork, mirror, or copy history from a private repository.
- [ ] Do not carry hidden files, editor state, build output, archives, or local configuration.
- [ ] Confirm all examples are fictitious.

## Automated validation

- [ ] Run `npm ci` from a generated lockfile or `npm install` for an initial review.
- [ ] Run `npm run verify`.
- [ ] Create an uncommitted private denylist containing every private organization, repository, product, domain, project identifier, operator identity, and distinctive internal term.
- [ ] Run `node scripts/scan-publication.mjs . --denylist config/publication-denylist.txt --denylist /path/to/private-denylist.txt`.
- [ ] Confirm the scanner has both passing and failing tests.
- [ ] Confirm no generated output is committed.

## Manual provenance review

- [ ] Review every path and every line in the export tree.
- [ ] Search for private repository links, issue references, commit identifiers, account names, local paths, email addresses, cloud identifiers, and credential-shaped values.
- [ ] Confirm no screenshot, attachment, sample data, or operational log was copied.
- [ ] Confirm public claims are supported by public evidence.
- [ ] Confirm the license applies to every included file.
- [x] Explicit human authorization is recorded for the included AIDOS material: `yujica` is the stated copyright holder and Apache-2.0 licensor, to the extent the maintainer holds the relevant publication rights. See `NOTICE` and `docs/provenance.md`. This authorization is not a legal audit or an assertion that no third-party rights exist.

## Independent review

- [ ] An independent reviewer examines privacy, provenance, licensing, and security.
- [ ] All blocking findings are resolved and re-reviewed.
- [ ] The review records `reviewedHeadSha`, and it exactly matches the commit selected for publication.

## Public release gate

- [ ] Repository owner and visibility are deliberately selected.
- [ ] The applicant's GitHub profile is publicly visible.
- [ ] Branch protection and private vulnerability reporting are enabled where available.
- [ ] The initial public commit contains only the reviewed export tree.
- [ ] A dependency lockfile is generated and reviewed before the first release.
- [ ] A tagged initial release is published from a verified commit.
- [ ] The public repository URL is inserted into application materials only after publication.
- [ ] The primary-maintainer or core-maintainer role is publicly verifiable.
- [ ] No claim of adoption, usage, or ecosystem importance is made without evidence.

## Codex for Open Source evidence gate

The official program does not publish fixed numerical thresholds. These checks are project safeguards for a truthful, evidence-backed application.

- [ ] The repository remains actively maintained after launch.
- [ ] Public issue triage, pull-request review, fixes, and release-management activity can be cited.
- [ ] Public evidence demonstrates real usage or adoption, or a specific ecosystem-importance case.
- [ ] Current metrics and evidence links are captured on the application date.
- [ ] The required OpenAI organization ID is available.
- [ ] Every form response is within its character limit.
- [ ] An independent reviewer confirms that the application is accurate, complete, non-confidential, and does not describe optional benefits as guaranteed.
- [ ] `docs/codex-for-oss-application.md` contains no unresolved placeholders when submitted.

Do not submit solely because the repository has become public. Public visibility is necessary, but active maintenance and evidence of usage, adoption, or ecosystem importance are central selection signals.
