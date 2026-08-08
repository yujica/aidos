import type { Classification, PullRequestSnapshot } from './types.js';

export function formatMarkdownReport(
  snapshot: PullRequestSnapshot,
  classification: Classification,
): string {
  const lines = [
    '# AIDOS Dispatcher Report',
    '',
    `- Repository: \`${snapshot.repository}\``,
    `- Pull request: \`${snapshot.number}\``,
    `- Head: \`${snapshot.headSha ?? 'not supplied'}\``,
    `- State: **${classification.state}**`,
    `- Approval gate: **${classification.approvalGate}**`,
    '',
    '## Observed',
    '',
    ...classification.observed.map((item) => `- ${item}`),
    '',
    '## Recommended next action',
    '',
    classification.recommendedNextAction,
    '',
    '## Actions not performed',
    '',
    ...classification.prohibitedAutomaticActions.map((item) => `- ${item}`),
    '',
  ];

  return lines.join('\n');
}
