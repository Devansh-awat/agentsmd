import fs from 'node:fs';
import path from 'node:path';

export interface AgentsmdConfig {
  /** Files that should be symlinks to AGENTS.md. */
  links: string[];
  /** Token budget for AGENTS.md (warn above). */
  maxTokens: number;
  /** Sections the skill/scripts may auto-refresh. */
  autoUpdate: string[];
  /** Raw canonical file name. */
  canonical: string;
}

export const DEFAULT_LINKS = ['CLAUDE.md', 'GEMINI.md', '.cursorrules', '.github/copilot-instructions.md'];
export const DEFAULT_MAX_TOKENS = 2000;
export const CANONICAL = 'AGENTS.md';

const DEFAULT_CONFIG: AgentsmdConfig = {
  links: DEFAULT_LINKS,
  maxTokens: DEFAULT_MAX_TOKENS,
  autoUpdate: ['commands'],
  canonical: CANONICAL,
};

/**
 * Extract the `agentsmd:` config block from a canonical AGENTS.md.
 * Accepts a fenced block whose first non-empty line is `agentsmd:` with
 * YAML-list-style entries beneath it. Missing file or block -> defaults.
 */
export function parseConfig(root: string, canonical = CANONICAL): AgentsmdConfig {
  let raw: string;
  try {
    raw = fs.readFileSync(path.resolve(root, canonical), 'utf8');
  } catch {
    return { ...DEFAULT_CONFIG };
  }
  return parseConfigText(raw);
}

/** Parse from text; exported for tests. */
export function parseConfigText(text: string): AgentsmdConfig {
  const cfg: AgentsmdConfig = { ...DEFAULT_CONFIG };
  const lines = text.split(/\r?\n/);
  let inBlock = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) continue; // ignore fence markers themselves
    const header = /^agentsmd:\s*$/.exec(line.trim());
    if (!inBlock && header) {
      inBlock = true;
      continue;
    }
    if (!inBlock) continue;
    // A non-indented, non-empty line ends the block.
    if (line.trim().length > 0 && !/^\s/.test(line)) break;

    const list = /^\s+(links|maxTokens|max_tokens|autoUpdate)\s*:\s*\[(.*)\]\s*$/.exec(line)
      ?? /^\s+(links|maxTokens|max_tokens|autoUpdate)\s*:\s*(.+?)\s*$/.exec(line);
    if (!list) continue;
    const key = list[1];
    const value = list[2].trim();
    if (key === 'maxTokens' || key === 'max_tokens') {
      const n = Number.parseInt(value, 10);
      if (Number.isFinite(n)) cfg.maxTokens = n;
    } else {
      const items = value
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
      if (key === 'links') cfg.links = items;
      else cfg.autoUpdate = items;
    }
  }
  return cfg;
}

/** Serialize a config block for embedding in a template AGENTS.md. */
export function serializeConfig(cfg: Partial<AgentsmdConfig> = {}): string {
  const links = cfg.links ?? DEFAULT_LINKS;
  const maxTokens = cfg.maxTokens ?? DEFAULT_MAX_TOKENS;
  const autoUpdate = cfg.autoUpdate ?? ['commands'];
  return [
    '<!-- agentsmd configuration; parsed by agentsmd init/check/sync -->',
    '```',
    'agentsmd:',
    `  links: [${links.join(', ')}]`,
    `  maxTokens: ${maxTokens}`,
    `  autoUpdate: [${autoUpdate.join(', ')}]`,
    '```',
  ].join('\n');
}
