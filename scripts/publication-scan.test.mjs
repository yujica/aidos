import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { scanTree } from './publication-scan-lib.mjs';

function fixture() {
  return mkdtempSync(join(tmpdir(), 'aidos-scan-'));
}

test('passes neutral content', () => {
  const root = fixture();
  try {
    writeFileSync(join(root, 'README.md'), '# Sample\nNeutral content.\n');
    assert.deepEqual(scanTree(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores Git metadata files used by linked worktrees', () => {
  const root = fixture();
  try {
    writeFileSync(join(root, '.git'), 'gitdir: /neutral/worktree/metadata\n');
    writeFileSync(join(root, 'README.md'), '# Sample\nNeutral content.\n');
    assert.deepEqual(scanTree(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects a private denylist value', () => {
  const root = fixture();
  try {
    const denylist = join(root, 'denylist.txt');
    writeFileSync(denylist, 'SECRET_PROJECT_NAME\n');
    writeFileSync(join(root, 'README.md'), 'This mentions SECRET_PROJECT_NAME.\n');
    const findings = scanTree(root, [denylist]);
    assert.equal(findings.some((finding) => finding.reason.includes('denylist match')), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('detects credential-shaped content', () => {
  const root = fixture();
  try {
    const prefix = ['g', 'hp_'].join('');
    writeFileSync(join(root, 'bad.txt'), `${prefix}abcdefghijklmnopqrstuvwxyz\n`);
    const findings = scanTree(root);
    assert.equal(findings.some((finding) => finding.reason === 'credential prefix'), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects unsupported or binary file types', () => {
  const root = fixture();
  try {
    writeFileSync(join(root, 'screenshot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const findings = scanTree(root);
    assert.equal(
      findings.some((finding) => finding.reason === 'unsupported or binary file type'),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects symbolic links instead of following them', () => {
  const root = fixture();
  try {
    const outside = join(root, 'outside.txt');
    writeFileSync(outside, 'Neutral content.\n');
    symlinkSync(outside, join(root, 'linked.txt'));
    const findings = scanTree(root);
    assert.equal(
      findings.some((finding) => finding.reason === 'symbolic link is not allowed'),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects a symbolic link even when its name is normally skipped', () => {
  const root = fixture();
  try {
    const outside = join(root, 'outside.txt');
    writeFileSync(outside, 'Neutral content.\n');
    symlinkSync(outside, join(root, 'dist'));
    const findings = scanTree(root);
    assert.equal(
      findings.some((finding) => finding.path === 'dist'
        && finding.reason === 'symbolic link is not allowed'),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects binary content disguised with a text extension', () => {
  const root = fixture();
  try {
    writeFileSync(join(root, 'notes.txt'), Buffer.from([0xff, 0xfe, 0x00, 0x01]));
    const findings = scanTree(root);
    assert.equal(
      findings.some((finding) => finding.reason === 'invalid UTF-8 or binary content in text file'),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects a private denylist stored inside the publication root', () => {
  const root = fixture();
  try {
    const denylist = join(root, 'private-denylist.txt');
    writeFileSync(denylist, 'PRIVATE_SOURCE_NAME\n');
    writeFileSync(join(root, 'README.md'), 'Neutral content.\n');
    const findings = scanTree(root, [denylist]);
    assert.equal(
      findings.some((finding) => finding.reason === 'private denylist must remain outside the publication root'),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
