import path from 'node:path';
import { CANONICAL, parseConfig } from '../core/config.js';
import { ensureSymlink, type LinkState } from '../core/links.js';
import { TEMPLATE } from './template.js';

export interface InitOptions {
  root: string;
  force?: boolean;
  dryRun?: boolean;
  json?: boolean;
}

export interface InitOutcome {
  exitCode: number;
  output: string;
}

const ACTION_VERBS: Record<string, string> = {
  created: 'linked',
  repaired: 'repaired',
  replaced: 'replaced',
  kept: 'ok',
  skipped: 'skip',
  'would-replace': 'would replace',
  'would-create': 'would link',
  'would-repair': 'would repair',
  error: 'error',
};

export async function initCommand(opts: InitOptions): Promise<InitOutcome> {
  const root = path.resolve(opts.root);
  const fs = await import('node:fs');
  const canonicalAbs = path.resolve(root, CANONICAL);
  const lines: string[] = [];

  // 1. Canonical file.
  if (!fs.existsSync(canonicalAbs)) {
    if (opts.dryRun) {
      lines.push(`would create ${CANONICAL}`);
    } else {
      fs.writeFileSync(canonicalAbs, TEMPLATE, 'utf8');
      lines.push(`created ${CANONICAL}`);
    }
  }

  // 2. Config (from existing canonical or defaults).
  const cfg = parseConfig(root);

  // 3. Links.
  const results: LinkState[] = [];
  for (const rel of cfg.links) {
    const res = ensureSymlink(root, rel, {
      force: opts.force,
      dryRun: opts.dryRun,
    });
    results.push(res.state);
    const verb = ACTION_VERBS[res.action] ?? res.action;
    let line = `${verb} ${rel}`;
    if (res.action === 'skipped') line += ' (real file, use --force)';
    if (res.backup) line += ` [backup: ${path.basename(res.backup)}]`;
    if (res.error) line += ` (${res.error})`;
    lines.push(line);
  }

  const blocked = results.some((r) => r.status === 'real-file');
  if (blocked) lines.push('Some targets are real files; re-run with --force to replace them (backups written).');

  return { exitCode: 0, output: lines.join('\n') };
}
