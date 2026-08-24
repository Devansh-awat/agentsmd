import fs from 'node:fs';
import path from 'node:path';
import { parseConfig } from '../core/config.js';
import { ensureSymlink } from '../core/links.js';

export interface SyncOptions {
  root: string;
  dryRun?: boolean;
  json?: boolean;
}

export interface SyncOutcome {
  exitCode: number;
  output: string;
}

/**
 * Repair link drift and refresh auto-update sections.
 * Only content between the HTML comment markers is touched.
 */
export async function syncCommand(opts: SyncOptions): Promise<SyncOutcome> {
  const root = path.resolve(opts.root);
  const cfg = parseConfig(root);
  const lines: string[] = [];

  // 1. Links.
  for (const rel of cfg.links) {
    const res = ensureSymlink(root, rel, { dryRun: opts.dryRun });
    if (res.action !== 'kept') {
      const verb = res.action === 'skipped' ? 'skip (real file; init --force required)' : res.action;
      lines.push(`${verb} ${rel}`);
    }
  }

  // 2. Auto sections.
  if (cfg.autoUpdate.includes('commands')) {
    const changed = updateCommandsSection(root, opts.dryRun);
    if (changed) lines.push(opts.dryRun ? 'would refresh ## Commands section' : 'refreshed commands section');
  }

  if (lines.length === 0) lines.push('Nothing to do — links ok, auto sections current.');
  return { exitCode: 0, output: lines.join('\n') };
}

const BEGIN = '<!-- agentsmd:auto:commands -->';
const END = '<!-- /agentsmd:auto:commands -->';

/** Regenerate the commands section from package.json scripts. */
function updateCommandsSection(root: string, dryRun?: boolean): boolean {
  const abs = path.resolve(root, 'AGENTS.md');
  let text: string;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch {
    return false;
  }
  if (!text.includes(BEGIN) || !text.includes(END)) return false;

  const generated = generateCommands(root);
  const start = text.indexOf(BEGIN);
  const end = text.indexOf(END);
  if (end < start) return false;
  const next = `${text.slice(0, start + BEGIN.length)  }\n${  generated  }\n${  text.slice(end)}`;
  if (next === text) return false;
  if (!dryRun) fs.writeFileSync(abs, next, 'utf8');
  return true;
}

export function generateCommands(root: string): string {
  const pkgPath = path.resolve(root, 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> };
    const scripts = Object.entries(pkg.scripts ?? {});
    if (scripts.length === 0) return '_No package.json scripts found._';
    const rows = scripts.map(([name, cmd]) => `| \`${name}\` | \`${cmd}\` |`).join('\n');
    return ['| Script | Command |', '| --- | --- |', rows].join('\n');
  } catch {
    return '_package.json unreadable._';
  }
}
