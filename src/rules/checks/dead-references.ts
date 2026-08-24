import fs from 'node:fs';
import path from 'node:path';
import { minimatch } from 'minimatch';
import type { AnalyzerOptions, Finding } from '../../core/types.js';
import { extractLinks, isFence } from '../../core/markdown.js';
import { extractInlineCodePaths } from './ref-paths.js';

const GLOB_CHARS = /[*?[\]{}]/;

/** Recursively collect repo-relative file paths under root (skips heavy dirs). */
export function listRepoFiles(root: string): Set<string> {
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cache']);
  const files = new Set<string>();
  function walk(dir: string, rel: string): void {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!skip.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name), r);
      } else if (e.isFile()) {
        files.add(r);
      }
    }
  }
  walk(root, '');
  return files;
}

/**
 * Detect references to paths/globs in prose or inline code that don't exist:
 * - markdown links to relative targets
 * - `inline code` path-like spans
 */
export function checkDeadReferences(
  opts: AnalyzerOptions,
  contents: Map<string, string[]>,
): Finding[] {
  const findings: Finding[] = [];

  for (const [rel, lines] of contents) {
    const absFileDir = path.dirname(path.resolve(opts.root, rel));

    // Markdown relative links.
    for (const link of extractLinks(lines)) {
      if (/^[a-z]+:/i.test(link.target) || link.target.startsWith('#') || link.target.startsWith('mailto:')) continue;
      const clean = link.target.split('#')[0];
      if (!clean) continue;
      const resolved = path.resolve(absFileDir, clean);
      const insideRoot = path.resolve(opts.root) === resolved || resolved.startsWith(path.resolve(opts.root) + path.sep);
      if (!insideRoot) continue; // external-ish; not our problem
      if (!fs.existsSync(resolved)) {
        findings.push({
          rule: 'dead-file-reference',
          severity: 'error',
          message: `Links to '${link.target}' which does not exist in the repo.`,
          file: rel,
          line: link.line,
          data: { target: link.target },
          fix: {
            kind: 'comment-out',
            description: `Comment out dead link to '${link.target}'.`,
          },
        });
      }
    }

    // Inline-code path-like references and globs (outside fences).
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (isFence(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;

      for (const span of extractInlineCodePaths(line)) {
        const isGlob = GLOB_CHARS.test(span);
        if (isGlob) {
          if (!globMatchesAnything(span, opts.root)) {
            findings.push({
              rule: 'dead-glob-reference',
              severity: 'warning',
              message: `Glob '${span}' matches no files in the repo.`,
              file: rel,
              line: i + 1,
              data: { glob: span },
            });
          }
          continue;
        }
        // Plain path mention.
        const candidates = [
          path.resolve(opts.root, span),
          path.resolve(absFileDir, span),
        ];
        const exists = candidates.some((c) => {
          if (!fs.existsSync(c)) return false;
          const res = path.resolve(c);
          return res === path.resolve(opts.root) || res.startsWith(path.resolve(opts.root) + path.sep);
        });
        if (!exists && looksLikeRealPath(span)) {
          findings.push({
            rule: 'dead-file-reference',
            severity: 'error',
            message: `References '${span}' which does not exist in the repo.`,
            file: rel,
            line: i + 1,
            data: { target: span },
            fix: {
              kind: 'comment-out',
              description: `Comment out reference to missing path '${span}'.`,
            },
          });
        }
      }
    }
  }
  return findings;
}

/** Heuristic: does this span look like an intentional path vs random code? */
function looksLikeRealPath(span: string): boolean {
  if (span.length < 3) return false;
  if (!/[./]/.test(span)) return false;
  // Exclude obvious commands, flags, urls.
  if (/\s/.test(span)) return false;
  if (span.startsWith('-')) return false;
  return /\.[a-z0-9]{1,8}$/i.test(span) || span.endsWith('/');
}

function globMatchesAnything(pattern: string, root: string): boolean {
  // Normalize pattern relative to root.
  const mm = new minimatch.Minimatch(pattern, { dot: true });
  for (const f of listRepoFiles(root)) {
    if (mm.match(f) || mm.match(`./${  f}`)) return true;
    // Also allow patterns like src/*.ts matching files directly under root/src
    try {
      if (mm.match(path.relative(root, path.resolve(root, f)))) return true;
    } catch {
      /* noop */
    }
  }
  return false;
}
