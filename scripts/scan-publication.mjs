#!/usr/bin/env node
import { resolve } from 'node:path';
import { scanTree } from './publication-scan-lib.mjs';

function parseArgs(argv) {
  const root = argv[2] ?? '.';
  const denylists = [];
  for (let index = 3; index < argv.length; index += 1) {
    if (argv[index] !== '--denylist' || !argv[index + 1]) {
      throw new Error('Usage: node scripts/scan-publication.mjs <root> [--denylist <file>]...');
    }
    denylists.push(argv[index + 1]);
    index += 1;
  }
  return { root, denylists };
}

try {
  const { root, denylists } = parseArgs(process.argv);
  const findings = scanTree(resolve(root), denylists.map((path) => resolve(path)));
  if (findings.length > 0) {
    console.error('Publication scan failed:');
    for (const finding of findings) console.error(`- ${finding.path}: ${finding.reason}`);
    process.exitCode = 1;
  } else {
    console.log('Publication scan passed.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
