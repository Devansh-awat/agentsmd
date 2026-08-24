import { describe, expect, it } from 'vitest';
import { parseConfigText, serializeConfig, parseConfig } from '../../src/core/config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('parseConfigText', () => {
  it('returns defaults for empty text', () => {
    const cfg = parseConfigText('# just docs\n');
    expect(cfg.links).toContain('CLAUDE.md');
    expect(cfg.maxTokens).toBe(2000);
    expect(cfg.autoUpdate).toEqual(['commands']);
  });

  it('parses a full config block', () => {
    const text = [
      '# AGENTS.md',
      '```',
      'agentsmd:',
      '  links: [CLAUDE.md, GEMINI.md]',
      '  maxTokens: 1500',
      '  autoUpdate: [commands, structure]',
      '```',
    ].join('\n');
    const cfg = parseConfigText(text);
    expect(cfg.links).toEqual(['CLAUDE.md', 'GEMINI.md']);
    expect(cfg.maxTokens).toBe(1500);
    expect(cfg.autoUpdate).toEqual(['commands', 'structure']);
  });

  it('stops at the first non-indented line after the header', () => {
    const text = ['agentsmd:', '  links: [A.md]', '## Section', '  maxTokens: 99'].join('\n');
    const cfg = parseConfigText(text);
    expect(cfg.links).toEqual(['A.md']);
    expect(cfg.maxTokens).toBe(2000); // not consumed — block ended
  });
});

describe('serializeConfig', () => {
  it('round-trips through parseConfigText', () => {
    const cfg = parseConfigText(serializeConfig({ links: ['X.md'], maxTokens: 500 }));
    expect(cfg.links).toEqual(['X.md']);
    expect(cfg.maxTokens).toBe(500);
  });
});

describe('parseConfig (from disk)', () => {
  it('falls back to defaults when AGENTS.md is absent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmd-cfg-'));
    expect(parseConfig(dir).maxTokens).toBe(2000);
  });
});
