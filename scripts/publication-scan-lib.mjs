import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, relative, resolve } from 'node:path';

const SKIPPED_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'coverage']);
const SKIPPED_FILES = new Set(['.git']);
const TEXT_EXTENSIONS = new Set([
  '.cjs', '.css', '.html', '.js', '.json', '.jsx', '.md', '.mjs', '.mts',
  '.sh', '.ts', '.tsx', '.txt', '.yaml', '.yml'
]);
const TEXT_BASENAMES = new Set(['.gitignore', 'LICENSE', 'NOTICE']);

function extension(path) {
  const name = basename(path);
  const index = name.lastIndexOf('.');
  return index < 0 ? '' : name.slice(index);
}

function supportedTextPath(path) {
  return TEXT_BASENAMES.has(basename(path)) || TEXT_EXTENSIONS.has(extension(path));
}

export function readDenylist(paths) {
  const entries = [];
  for (const path of paths) {
    const content = readFileSync(path, 'utf8');
    for (const raw of content.split(/\r?\n/)) {
      const value = raw.trim();
      if (value && !value.startsWith('#')) entries.push(value);
    }
  }
  return entries;
}

export function inspectTree(root) {
  const absoluteRoot = resolve(root);
  const files = [];
  const findings = [];

  function walk(current) {
    for (const entry of readdirSync(current)) {
      const full = resolve(current, entry);
      const rel = relative(absoluteRoot, full).replaceAll('\\', '/');
      const stats = lstatSync(full);

      if (stats.isSymbolicLink()) {
        findings.push({ path: rel, reason: 'symbolic link is not allowed' });
      } else if (stats.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry)) walk(full);
      } else if (stats.isFile()) {
        if (!SKIPPED_FILES.has(rel)) files.push(full);
      } else {
        findings.push({ path: rel, reason: 'unsupported filesystem entry' });
      }
    }
  }

  walk(absoluteRoot);
  return { files, findings };
}

function builtInFindings(relativePath, content) {
  const findings = [];
  const secretPatterns = [
    new RegExp(`${['g', 'hp_'].join('')}[A-Za-z0-9]{20,}`, 'u'),
    new RegExp(`${['github', '_pat_'].join('')}[A-Za-z0-9_]{20,}`, 'u'),
    new RegExp(`${['s', 'k-'].join('')}[A-Za-z0-9_-]{20,}`, 'u'),
    new RegExp(`${['AI', 'za'].join('')}[A-Za-z0-9_-]{20,}`, 'u'),
  ];
  const privateKeyMarker = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
  const localPathMarkers = [['/', 'Users/'].join(''), ['/', 'home/'].join(''), ['C:', '\\'].join('')];

  if (/[^\x00-\x7F]/u.test(relativePath) || /[\u3040-\u30ff\u3400-\u9fff]/u.test(content)) {
    findings.push('non-ASCII project-specific text');
  }
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu.test(content)) {
    findings.push('email address');
  }
  if (/https?:\/\/(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+/iu.test(content)) {
    findings.push('concrete GitHub repository URL');
  }
  if (/\b[0-9a-f]{40}\b/iu.test(content) || /\b[0-9a-f]{64}\b/iu.test(content)) {
    findings.push('commit- or hash-shaped value');
  }
  if (secretPatterns.some((pattern) => pattern.test(content))) {
    findings.push('credential prefix');
  }
  if (content.includes(privateKeyMarker)) findings.push('private-key marker');
  if (localPathMarkers.some((marker) => content.includes(marker))) findings.push('local filesystem path');
  if (/\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\s*[:=]\s*["'][^"']{8,}["']/iu.test(content)) {
    findings.push('credential assignment');
  }
  return findings;
}

export function scanTree(root, denylistPaths = []) {
  const absoluteRoot = resolve(root);
  const denylist = readDenylist(denylistPaths);
  const denylistAbsolute = new Set(denylistPaths.map((path) => resolve(path)));
  const inspected = inspectTree(root);
  const findings = [...inspected.findings];

  for (const path of denylistAbsolute) {
    const rel = relative(absoluteRoot, path).replaceAll('\\', '/');
    const insideRoot = rel !== '' && rel !== '..' && !rel.startsWith('../');
    if (insideRoot && rel !== 'config/publication-denylist.txt') {
      findings.push({ path: rel, reason: 'private denylist must remain outside the publication root' });
    }
  }

  for (const file of inspected.files) {
    const rel = relative(resolve(root), file).replaceAll('\\', '/');
    if (!supportedTextPath(rel)) {
      findings.push({ path: rel, reason: 'unsupported or binary file type' });
      continue;
    }

    let content;
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
    } catch {
      findings.push({ path: rel, reason: 'invalid UTF-8 or binary content in text file' });
      continue;
    }
    if (content.includes('\u0000')) {
      findings.push({ path: rel, reason: 'binary control character in text file' });
      continue;
    }

    if (!denylistAbsolute.has(resolve(file))) {
      for (const item of denylist) {
        if (rel.toLowerCase().includes(item.toLowerCase())
          || content.toLowerCase().includes(item.toLowerCase())) {
          findings.push({ path: rel, reason: `denylist match: ${item}` });
        }
      }
    }

    for (const reason of builtInFindings(rel, content)) {
      findings.push({ path: rel, reason });
    }
  }

  return findings;
}
