import { readFileSync } from 'node:fs';
import { classifyPullRequest } from './classifier.js';
import { parseSnapshot } from './input.js';
import { formatMarkdownReport } from './report.js';

export function createReport(raw: string): string {
  const snapshot = parseSnapshot(raw);
  return formatMarkdownReport(snapshot, classifyPullRequest(snapshot));
}

export function runCli(argv: string[]): void {
  const inputFile = argv[2];
  if (!inputFile) {
    throw new Error('Usage: npm run report -- <snapshot.json>');
  }
  process.stdout.write(createReport(readFileSync(inputFile, 'utf8')));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    runCli(process.argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
