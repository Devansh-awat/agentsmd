import fs from 'node:fs';
import path from 'node:path';
import type { Finding, Severity } from './types.js';
import { checkConventions } from '../rules/checks/conventions.js';
import { checkDeadReferences } from '../rules/checks/dead-references.js';

export interface DriftOptions {
  root: string;
  canonical?: string;
  maxTokens?: number;
  /** Skip command-execution checks (offline CI without binaries). */
  noExec?: boolean;
}

/**
 * Drift audit: verify AGENTS.md claims against repo reality.
 * Reuses the repo-aware checkers (dead references, package-manager
 * contradictions) and adds token budget + scripts-mentioned checks.
 */
export async function runDrift(opts: DriftOptions): Promise<{ findings: Finding[]; tokens: number }> {
  const canonical = opts.canonical ?? 'AGENTS.md';
  const abs = path.resolve(opts.root, canonical);
  let text = '';
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch {
    return {
      findings: [
        {
          rule: 'missing-agents-md',
          severity: 'error',
          message: `No ${canonical} found. Run \`agentsmd init\` first.`,
          file: canonical,
        },
      ],
      tokens: 0,
    };
  }
  const lines = text.split(/\r?\n/);
  const contents = new Map([[canonical, lines]]);

  // Strip the agentsmd config block so it isn't scanned as prose.
  const stripped = stripConfigBlock(lines);
  contents.set(canonical, stripped);

  const findings: Finding[] = [];
  findings.push(...checkDeadReferences({ root: opts.root, files: [canonical] }, contents));
  findings.push(...checkConventions({ root: opts.root, files: [canonical] }, contents));
  findings.push(...checkTokenBudget(stripped.join('\n'), canonical, opts.maxTokens ?? 2000));
  findings.push(...checkScriptsMentioned(opts.root, canonical, stripped));

  return { findings, tokens: estimateTokens(stripped.join('\n')) };
}

/** Remove the fenced agentsmd config block from consideration. */
export function stripConfigBlock(lines: string[]): string[] {
  const out: string[] = [];
  let inBlock = false;
  for (const line of lines) {
    if (/^agentsmd:\s*$/.test(line.trim())) {
      inBlock = true;
      continue;
    }
    if (inBlock) {
      if (line.trim().length > 0 && !/^\s/.test(line)) inBlock = false;
      else continue;
    }
    out.push(line);
  }
  return out;
}

function checkTokenBudget(text: string, file: string, maxTokens: number): Finding[] {
  const tokens = estimateTokens(text);
  if (tokens <= maxTokens) return [];
  return [
    {
      rule: 'token-budget',
      severity: 'warning',
      message: `~${tokens} tokens exceeds maxTokens=${maxTokens}. Trim or move detail into linked docs.`,
      file,
      data: { tokens, max: maxTokens },
    },
  ];
}

/**
 * Commands mentioned in AGENTS.md that aren't package.json scripts.
 * Mentions like "npm run lint" when package.json has no "lint" script.
 */
export function checkScriptsMentioned(root: string, canonical: string, lines: string[]): Finding[] {
  const pkgPath = path.resolve(root, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  let scripts: Record<string, unknown> = {};
  try {
    scripts = (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, unknown> }).scripts ?? {};
  } catch {
    return [];
  }

  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    // `-` after "run" means flags (e.g. `npm run -s build`), not a script name.
    const re = /\b(?:npm|pnpm|yarn|bun)\s+run\s+(?!-)([a-zA-Z0-9:_-]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(lines[i]))) {
      const script = m[1];
      if (seen.has(script)) continue;
      seen.add(script);
      if (!(script in scripts)) {
        findings.push({
          rule: 'unknown-script',
          severity: 'error',
          message: `'${m[0]}' refers to a script missing from package.json.`,
          file: canonical,
          line: i + 1,
          data: { script },
        });
      }
    }
  }
  return findings;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export type { Severity };
