import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initCommand } from '../../src/commands/init.js';
import { checkCommand } from '../../src/commands/check.js';
import { syncCommand } from '../../src/commands/sync.js';
import { parseArgs, runCli } from '../../src/commands/index.js';

function tmpRepo(files: Record<string, string> = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-cmd-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
  return dir;
}

const read = (root: string, rel: string) => fs.readlinkSync(path.join(root, rel));

describe('initCommand', () => {
  it('creates AGENTS.md and links default targets', async () => {
    const root = tmpRepo();
    const res = await initCommand({ root });
    expect(res.exitCode).toBe(0);
    expect(fs.existsSync(path.join(root, 'AGENTS.md'))).toBe(true);
    expect(read(root, 'CLAUDE.md')).toBe('AGENTS.md');
    expect(fs.existsSync(path.join(root, '.github', 'copilot-instructions.md'))).toBe(true);
    expect(res.output).toContain('created AGENTS.md');
    expect(res.output).toContain('linked CLAUDE.md');
  });

  it('is idempotent', async () => {
    const root = tmpRepo();
    await initCommand({ root });
    const second = await initCommand({ root });
    expect(second.output).toContain('ok CLAUDE.md');
  });

  it('never clobbers real files without --force', async () => {
    const root = tmpRepo({ 'CLAUDE.md': '# my precious rules' });
    const res = await initCommand({ root });
    expect(res.output).toContain('skip CLAUDE.md');
    expect(fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')).toBe('# my precious rules');
    // ...but still links the others
    expect(read(root, 'GEMINI.md')).toBe('AGENTS.md');
  });

  it('--force replaces real files and writes backups; --dry-run does not', async () => {
    const root = tmpRepo({ 'CLAUDE.md': '# v1' });
    const dry = await initCommand({ root, force: true, dryRun: true });
    expect(dry.output).toContain('would replace CLAUDE.md');
    expect(fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')).toBe('# v1');

    await initCommand({ root, force: true });
    expect(read(root, 'CLAUDE.md')).toBe('AGENTS.md');
    expect(fs.readFileSync(path.join(root, 'CLAUDE.md.agentsmd.bak'), 'utf8')).toBe('# v1');
  });

  it('honors custom links from the config block', async () => {
    const root = tmpRepo({
      'AGENTS.md': ['```', 'agentsmd:', '  links: [WINDSURF.md]', '```'].join('\n'),
    });
    await initCommand({ root });
    expect(read(root, 'WINDSURF.md')).toBe('AGENTS.md');
    expect(fs.existsSync(path.join(root, 'CLAUDE.md'))).toBe(false);
  });
});

describe('checkCommand', () => {
  it('clean repo exits 0 with all-ok link states', async () => {
    const root = tmpRepo({
      'package-lock.json': '{}',
      'README.md': '# x',
      'AGENTS.md': ['Use npm.', 'See `README.md`.'].join('\n'),
    });
    await initCommand({ root });
    const res = await checkCommand({ root });
    expect(res.exitCode).toBe(0);
    expect(res.output).toContain('All checks passed.');
  });

  it('reports drift findings and broken links with exit 1', async () => {
    const root = tmpRepo({
      'AGENTS.md': ['Use pnpm.', '', 'See `docs/gone.md`.'].join('\n'),
      'package-lock.json': '{}',
    });
    await initCommand({ root });
    fs.rmSync(path.join(root, 'AGENTS.md'));
    fs.writeFileSync(path.join(root, 'AGENTS.md'), 'Use pnpm.\n\nSee `docs/gone.md`.\n');
    fs.symlinkSync('SOMEWHERE-ELSE.md', path.join(root, 'BROKEN.md'));
    // add a broken link to config
    fs.appendFileSync(
      path.join(root, 'AGENTS.md'),
      ['```', 'agentsmd:', '  links: [CLAUDE.md, BROKEN.md]', '```'].join('\n'),
    );
    const res = await checkCommand({ root });
    expect(res.exitCode).toBe(1);
    expect(res.findings.some((f) => f.rule === 'contradicted-convention')).toBe(true);
    expect(res.findings.some((f) => f.rule === 'dead-file-reference')).toBe(true);
    expect(res.findings.some((f) => f.rule === 'link-drift')).toBe(true);
  });

  it('unlinked real files are warnings -> exit 0 normally, exit 1 with --ci', async () => {
    const root = tmpRepo({ 'CLAUDE.md': '# real', 'AGENTS.md': '# canonical' });
    const soft = await checkCommand({ root });
    expect(soft.exitCode).toBe(0);
    expect(soft.findings.some((f) => f.rule === 'unlinked-agent-file')).toBe(true);
    const gate = await checkCommand({ root, ci: true });
    expect(gate.exitCode).toBe(1);
  });

  it('--json emits structured summary', async () => {
    const root = tmpRepo();
    await initCommand({ root });
    const res = await checkCommand({ root, json: true });
    const parsed = JSON.parse(res.output) as { links: unknown[]; summary: { errors: number } };
    expect(Array.isArray(parsed.links)).toBe(true);
    expect(parsed.summary.errors).toBe(0);
  });
});

describe('syncCommand', () => {
  it('repairs drifted links back to canonical', async () => {
    const root = tmpRepo();
    await initCommand({ root });
    fs.rmSync(path.join(root, 'CLAUDE.md'));
    fs.writeFileSync(path.join(root, 'CLAUDE.md'), '# drifted copy');
    // simulate a wrong-target symlink instead of a real file (sync repairs symlinks)
    fs.rmSync(path.join(root, 'CLAUDE.md'));
    fs.symlinkSync('OTHER.md', path.join(root, 'CLAUDE.md'));
    const res = await syncCommand({ root });
    expect(res.output).toContain('repaired CLAUDE.md');
    expect(read(root, 'CLAUDE.md')).toBe('AGENTS.md');
  });

  it('refreshes the auto commands section from package.json scripts', async () => {
    const root = tmpRepo({
      'package.json': JSON.stringify({ scripts: { test: 'vitest run', lint: 'eslint .' } }),
    });
    await initCommand({ root });
    // Overwrite section body with stale junk between markers.
    const abs = path.join(root, 'AGENTS.md');
    const stale = fs
      .readFileSync(abs, 'utf8')
      .replace(/<!-- agentsmd:auto:commands -->[\s\S]*?<!-- \/agentsmd:auto:commands -->/, '<!-- agentsmd:auto:commands -->\nstale junk\n<!-- /agentsmd:auto:commands -->');
    fs.writeFileSync(abs, stale);

    const dry = await syncCommand({ root, dryRun: true });
    expect(dry.output).toContain('would refresh');
    expect(fs.readFileSync(abs, 'utf8')).toContain('stale junk');

    const res = await syncCommand({ root });
    expect(res.output).toContain('refreshed commands section');
    const updated = fs.readFileSync(abs, 'utf8');
    expect(updated).toContain('| `test` |');
    expect(updated).toContain('| `lint` |');
    expect(updated).not.toContain('stale junk');
    // Markers preserved so future syncs keep working.
    expect(updated).toContain('<!-- agentsmd:auto:commands -->');
  });

  it('is a no-op when everything is current', async () => {
    const root = tmpRepo();
    await initCommand({ root });
    await syncCommand({ root });
    const res = await syncCommand({ root });
    expect(res.output).toContain('Nothing to do');
  });
});

describe('CLI dispatch', () => {
  it('parseArgs handles --force/-C/--json', () => {
    const p = parseArgs(['init', '--force', '-C', '/tmp/r', '--json']);
    expect(p._).toEqual(['init']);
    expect(p.force).toBe(true);
    expect(p.root).toBe('/tmp/r');
    expect(p.json).toBe(true);
  });

  it('runCli returns 2 on unknown command', async () => {
    const code = await runCli(['bogus']);
    expect(code).toBe(2);
  });

  it('end-to-end via runCli in a temp dir', async () => {
    const root = tmpRepo({ 'package-lock.json': '{}' });
    expect(await runCli(['--root', root, 'init'])).toBe(0);
    expect(await runCli(['--root', root, 'check'])).toBe(0);
    expect(await runCli(['--root', root, 'sync'])).toBe(0);
    expect(read(root, 'CLAUDE.md')).toBe('AGENTS.md');
  });
});
