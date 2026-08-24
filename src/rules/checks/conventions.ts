import fs from 'node:fs';
import path from 'node:path';
import type { AnalyzerOptions, Finding } from '../../core/types.js';

interface ConventionProbe {
  rule: string;
  /** Regex over instruction-file text that asserts a convention. */
  claim: RegExp;
  /** Repo files whose existence contradicts the claim. */
  contradictingFiles: string[];
  message: (found: string) => string;
}

const PROBES: ConventionProbe[] = [
  {
    rule: 'contradicted-convention',
    claim: /\buse (pnpm|yarn|bun|npm)\b/i,
    contradictingFiles: ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock'],
    message: (found) => `Doc claims a package manager, but lockfile '${found}' suggests otherwise.`,
  },
  {
    rule: 'claimed-tool-not-installed',
    claim: /\b(prettier|eslint|biome|ruff|black|golangci-lint)\b/i,
    contradictingFiles: [], // handled specially via package.json / pyproject
    message: (tool) => `Doc references '${tool}' but it does not appear to be configured in this repo.`,
  },
];

const LINT_TOOL_CONFIG_HINTS: Record<string, string[]> = {
  prettier: [
    '.prettierrc', '.prettierrc.json', '.prettierrc.yml', '.prettierrc.js',
    '.prettierrc.cjs', 'prettier.config.js', 'prettier.config.mjs', '.prettierrc.toml',
  ],
  eslint: ['.eslintrc', '.eslintrc.json', '.eslintrc.js', '.eslintrc.cjs', 'eslint.config.js', 'eslint.config.mjs'],
  biome: ['biome.json'],
  ruff: ['ruff.toml', '.ruff.toml'],
  black: ['pyproject.toml'], // weak signal; only flagged if pyproject absent entirely
  'golangci-lint': ['.golangci.yml', '.golangci.yaml'],
};

/**
 * Detect conventions asserted in prose contradicted by repo config:
 * e.g. "use pnpm" when package-lock.json exists, or claiming prettier
 * when no prettier config exists.
 */
export function checkConventions(
  opts: AnalyzerOptions,
  contents: Map<string, string[]>,
): Finding[] {
  const findings: Finding[] = [];
  const root = path.resolve(opts.root);

  for (const [rel, lines] of contents) {
    const text = lines.join('\n');

    // Package-manager contradiction.
    const pmClaim = PROBES[0];
    const pmMatch = pmClaim.claim.exec(text);
    if (pmMatch) {
      const claimed = pmMatch[1].toLowerCase();
      for (const lock of pmClaim.contradictingFiles) {
        const lockPm = lockfileOwner(lock);
        if (lockPm && lockPm !== claimed && fs.existsSync(path.join(root, lock))) {
          findings.push({
            rule: pmClaim.rule,
            severity: 'error',
            message: `Says "use ${claimed}" but '${lock}' exists — this repo uses ${lockPm}.`,
            file: rel,
            line: findLine(lines, pmMatch),
            data: { claimed, lockfile: lock },
          });
          break;
        }
      }
    }

    // Claimed lint/format tool without config.
    const toolProbe = PROBES[1];
    const seenTools = new Set<string>();
    const toolRe = new RegExp(toolProbe.claim.source, 'gi');
    let m: RegExpExecArray | null;
    while ((m = toolRe.exec(text))) {
      const tool = m[1].toLowerCase();
      if (seenTools.has(tool)) continue;
      seenTools.add(tool);
      const hints = LINT_TOOL_CONFIG_HINTS[tool] ?? [];
      const hasConfig = hints.some((h) => fs.existsSync(path.join(root, h)));
      // Also accept devDependency declarations.
      const hasDep = declaredInPackageJson(root, tool) || declaredInPyproject(root, tool);
      if (!hasConfig && !hasDep) {
        findings.push({
          rule: toolProbe.rule,
          severity: 'warning',
          message: `Mentions '${tool}' but it is not installed/configured anywhere in this repo.`,
          file: rel,
          line: lineOf(text, m.index),
          data: { tool },
        });
      }
    }
  }
  return findings;
}

function lockfileOwner(lock: string): string | null {
  if (lock.startsWith('package-lock')) return 'npm';
  if (lock.startsWith('pnpm-lock')) return 'pnpm';
  if (lock.startsWith('yarn.lock')) return 'yarn';
  if (lock.startsWith('bun.lock')) return 'bun';
  return null;
}

function declaredInPackageJson(root: string, pkg: string): boolean {
  try {
    const raw = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
    const pkgJson = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
      if (pkgJson[section] && Object.keys(pkgJson[section]).some((k) => k === pkg || k.split('/').pop() === pkg)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function declaredInPyproject(root: string, tool: string): boolean {
  try {
    const raw = fs.readFileSync(path.join(root, 'pyproject.toml'), 'utf8');
    return new RegExp(`^\\s*\\[${tool}\\]|${tool}\\s*=`, 'm').test(raw);
  } catch {
    return false;
  }
}

function findLine(lines: string[], match: RegExpExecArray): number {
  const idx = match.index;
  let acc = 0;
  for (let i = 0; i < lines.length; i++) {
    acc += lines[i].length + 1;
    if (acc > idx) return i + 1;
  }
  return 1;
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}
