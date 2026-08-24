import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runDrift, stripConfigBlock, checkScriptsMentioned } from '../../src/core/drift.js';

function tmpRepo(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-drift-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content, 'utf8');
  }
  return dir;
}

describe('runDrift', () => {
  it('errors when AGENTS.md is missing', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-drift-'));
    const { findings } = await runDrift({ root: dir });
    expect(findings[0].rule).toBe('missing-agents-md');
    expect(findings[0].severity).toBe('error');
  });

  it('flags package-manager contradiction and dead references', async () => {
    const root = tmpRepo({
      'AGENTS.md': [
        '# Instructions',
        '',
        'Use pnpm for all installs.',
        'Read `config/missing.json` before changes.',
        'Match tests with `tests/**/*.nope`.',
      ].join('\n'),
      'package-lock.json': '{}',
    });
    const { findings } = await runDrift({ root });
    const rules = new Set(findings.map((f) => f.rule));
    expect(rules.has('contradicted-convention')).toBe(true);
    expect(rules.has('dead-file-reference')).toBe(true);
    expect(rules.has('dead-glob-reference')).toBe(true);
  });

  it('enforces the token budget from config', async () => {
    const body = Array.from({ length: 300 }, (_, i) => `Line ${i} of reasonably long instruction prose.`).join('\n');
    const root = tmpRepo({
      'AGENTS.md': ['agentsmd:', '  maxTokens: 100', '', body].join('\n'),
    });
    const { findings, tokens } = await runDrift({ root });
    expect(tokens).toBeGreaterThan(100);
    expect(findings.some((f) => f.rule === 'token-budget')).toBe(true);
  });

  it('ignores the config block when scanning prose (no false dead refs)', async () => {
    const root = tmpRepo({
      'AGENTS.md': ['# T', '', '```', 'agentsmd:', '  links: [CLAUDE.md]', '```'].join('\n'),
    });
    const { findings } = await runDrift({ root });
    expect(findings.filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('clean repo passes with zero findings', async () => {
    const root = tmpRepo({
      'AGENTS.md': ['Use npm.', 'See `README.md`.'].join('\n'),
      'package-lock.json': '{}',
      'README.md': '# hi\n',
    });
    const { findings } = await runDrift({ root });
    expect(findings).toEqual([]);
  });
});

describe('checkScriptsMentioned', () => {
  it('flags npm run X where script X is not declared', () => {
    const root = tmpRepo({
      'package.json': JSON.stringify({ scripts: { test: 'vitest' } }),
      'AGENTS.md': ['Run `npm run lint` then `npm run test`.'].join('\n'),
    });
    const lines = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8').split('\n');
    const findings = checkScriptsMentioned(root, 'AGENTS.md', lines);
    expect(findings).toHaveLength(1);
    expect(findings[0].data?.script).toBe('lint');
    expect(findings[0].severity).toBe('error');
  });

  it('accepts declared scripts', () => {
    const root = tmpRepo({
      'package.json': JSON.stringify({ scripts: { test: 'vitest', lint: 'eslint .' } }),
      'AGENTS.md': ['Run `npm run lint` then `npm run test`.'].join('\n'),
    });
    const lines = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8').split('\n');
    expect(checkScriptsMentioned(root, 'AGENTS.md', lines)).toEqual([]);
  });

  it('is silent without package.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-drift-'));
    expect(checkScriptsMentioned(dir, 'AGENTS.md', ['npm run x'])).toEqual([]);
  });
});

describe('stripConfigBlock', () => {
  it('removes only the config block lines', () => {
    const out = stripConfigBlock(['# T', 'agentsmd:', '  links: [A]', '## Next']);
    expect(out).toEqual(['# T', '## Next']);
  });
});
