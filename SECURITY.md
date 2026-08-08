# Security policy

## Supported versions

Security fixes target the latest released version and the default branch.

## Reporting a vulnerability

Use the repository’s private vulnerability-reporting feature when available. Do not open a public issue containing secrets, private identifiers, exploit details against a real system, or sensitive logs.

Include:

- affected version or commit;
- impact and prerequisites;
- a minimal fictitious reproduction;
- suggested mitigation, if known.

## Security boundary

The reference classifier is local and read-only. Integrations that add network access or write capabilities are separate security boundaries and require their own threat model, permission review, tests, and release decision.
