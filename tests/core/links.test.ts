import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { classifyLink, ensureSymlink } from '../../src/core/links.js';

function tmpRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-link-'));
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# canonical\n');
  return dir;
}

describe('classifyLink', () => {
  it('classifies ok symlinks', () => {
    const root = tmpRepo();
    fs.symlinkSync('AGENTS.md', path.join(root, 'CLAUDE.md'));
    expect(classifyLink(root, 'CLAUDE.md').status).toBe('ok');
  });

  it('classifies absent, real-file, wrong-target and broken', () => {
    const root = tmpRepo();
    fs.writeFileSync(path.join(root, 'REAL.md'), '# real');
    fs.writeFileSync(path.join(root, 'OTHER.md'), '# other');
    fs.symlinkSync('OTHER.md', path.join(root, 'WRONG.md'));
    fs.symlinkSync('GONE.md', path.join(root, 'BROKEN.md'));
    expect(classifyLink(root, 'MISSING.md').status).toBe('absent');
    expect(classifyLink(root, 'REAL.md').status).toBe('real-file');
    expect(classifyLink(root, 'WRONG.md').status).toBe('wrong-target');
    expect(classifyLink(root, 'BROKEN.md').status).toBe('broken');
  });

  it('accepts absolute symlink targets to the canonical file', () => {
    const root = tmpRepo();
    fs.symlinkSync(path.join(root, 'AGENTS.md'), path.join(root, 'CLAUDE.md'));
    expect(classifyLink(root, 'CLAUDE.md').status).toBe('ok');
  });
});

describe('ensureSymlink', () => {
  it('creates missing links and keeps correct ones idempotently', () => {
    const root = tmpRepo();
    expect(ensureSymlink(root, 'CLAUDE.md').action).toBe('created');
    expect(fs.readlinkSync(path.join(root, 'CLAUDE.md'))).toBe('AGENTS.md');
    expect(ensureSymlink(root, 'CLAUDE.md').action).toBe('kept');
  });

  it('repairs broken and wrong-target links', () => {
    const root = tmpRepo();
    fs.symlinkSync('NOPE.md', path.join(root, 'B.md'));
    fs.symlinkSync('OTHER.md', path.join(root, 'W.md'));
    expect(ensureSymlink(root, 'B.md').action).toBe('repaired');
    expect(ensureSymlink(root, 'W.md').action).toBe('repaired');
    expect(classifyLink(root, 'B.md').status).toBe('ok');
  });

  it('skips real files without --force; replaces with backup when forced', () => {
    const root = tmpRepo();
    fs.writeFileSync(path.join(root, 'R.md'), '# precious content');

    const skipped = ensureSymlink(root, 'R.md');
    expect(skipped.action).toBe('skipped');
    expect(fs.readFileSync(path.join(root, 'R.md'), 'utf8')).toBe('# precious content');

    const forced = ensureSymlink(root, 'R.md', { force: true });
    expect(forced.action).toBe('replaced');
    expect(forced.backup).toBeDefined();
    expect(fs.readFileSync(path.resolve(root, forced.backup!), 'utf8')).toBe('# precious content');
    expect(fs.readlinkSync(path.join(root, 'R.md'))).toBe('AGENTS.md');
  });

  it('dry-run reports intent without touching disk', () => {
    const root = tmpRepo();
    fs.writeFileSync(path.join(root, 'D.md'), '# real');
    const res = ensureSymlink(root, 'D.md', { force: true, dryRun: true });
    expect(res.action).toBe('would-replace');
    expect(fs.readFileSync(path.join(root, 'D.md'), 'utf8')).toBe('# real'); // untouched
  });

  it('creates parent directories for nested link paths', () => {
    const root = tmpRepo();
    const res = ensureSymlink(root, '.github/copilot-instructions.md');
    expect(res.action).toBe('created');
    expect(fs.existsSync(path.join(root, '.github', 'copilot-instructions.md'))).toBe(true);
  });
});
