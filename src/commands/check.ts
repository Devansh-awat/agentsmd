import path from 'node:path';
import { parseConfig } from '../core/config.js';
import { classifyLink, type LinkState } from '../core/links.js';
import { runDrift } from '../core/drift.js';
import type { Finding } from '../core/types.js';
import { exitCodeFor } from './exit-code.js';

export interface CheckOptions {
  root: string;
  ci?: boolean;
  json?: boolean;
}

export interface CheckOutcome {
  exitCode: number;
  output: string;
  findings: Finding[];
}

export async function checkCommand(opts: CheckOptions): Promise<CheckOutcome> {
  const root = path.resolve(opts.root);
  const cfg = parseConfig(root);
  const { findings, tokens } = await runDrift({ root, maxTokens: cfg.maxTokens });

  const links: LinkState[] = cfg.links.map((rel) => classifyLink(root, rel));

  // Broken/wrong-target links are drift too.
  for (const link of links) {
    if (link.status === 'broken' || link.status === 'wrong-target' || link.status === 'missing-canonical') {
      findings.push({
        rule: 'link-drift',
        severity: 'error',
        message: `${link.path} is ${link.status}${link.target ? ` (points to ${link.target})` : ''}; expected a symlink to AGENTS.md. Run \`agentsmd sync\`.`,
        file: link.path,
        data: { status: link.status },
      });
    }
    if (link.status === 'real-file') {
      findings.push({
        rule: 'unlinked-agent-file',
        severity: 'warning',
        message: `${link.path} is a real file, not a symlink to AGENTS.md. Run \`agentsmd init --force\` to replace it (backup kept).`,
        file: link.path,
      });
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;

  if (opts.json) {
    const output = JSON.stringify(
      {
        root,
        canonical: 'AGENTS.md',
        links,
        tokens,
        findings,
        summary: { errors, warnings },
      },
      null,
      2,
    );
    return { exitCode: exitCodeFor(findings, opts.ci ?? false), output, findings };
  }

  const lines: string[] = [`agentsmd check — ${root}`, ''];
  lines.push(`AGENTS.md: ~${tokens} tokens (budget ${cfg.maxTokens})`);
  for (const l of links) {
    const mark = { ok: 'ok', broken: 'BROKEN', 'wrong-target': 'WRONG-TARGET', 'real-file': 'REAL FILE', absent: 'absent', 'missing-canonical': 'NO CANONICAL' }[l.status];
    lines.push(`  ${mark.padEnd(13)} ${l.path}`);
  }
  lines.push('');
  for (const f of sortFindings(findings)) {
    lines.push(`  [${f.severity}] ${f.file}${f.line ? `:${f.line}` : ''} — ${f.rule}: ${f.message}`);
  }
  if (findings.length === 0) lines.push('  All checks passed.');
  lines.push('');
  lines.push(`${errors} error(s), ${warnings} warning(s).`);
  return { exitCode: exitCodeFor(findings, opts.ci ?? false), output: lines.join('\n'), findings };
}

function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0));
}
