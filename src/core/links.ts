import fs from 'node:fs';
import path from 'node:path';
import { CANONICAL } from './config.js';

export type LinkStatus = 'ok' | 'missing-canonical' | 'broken' | 'wrong-target' | 'real-file' | 'absent';

export interface LinkState {
  /** Repo-relative link path. */
  path: string;
  status: LinkStatus;
  /** Where a symlink currently points, if it is one. */
  target?: string;
}

function readLink(abs: string): string | null {
  try {
    return fs.readlinkSync(abs);
  } catch {
    return null;
  }
}

/** Classify one link path relative to the canonical file. */
export function classifyLink(root: string, rel: string, canonical = CANONICAL): LinkState {
  const abs = path.resolve(root, rel);
  const canonicalAbs = path.resolve(root, canonical);

  let st: fs.Stats;
  try {
    st = fs.lstatSync(abs);
  } catch {
    return { path: rel, status: 'absent' };
  }

  if (st.isSymbolicLink()) {
    const target = readLink(abs) ?? '';
    const resolvedTarget = path.resolve(path.dirname(abs), target);
    if (!fs.existsSync(resolvedTarget)) {
      // Could be a broken symlink to something else entirely.
      if (resolvedTarget === canonicalAbs && !fs.existsSync(canonicalAbs)) {
        return { path: rel, status: 'missing-canonical', target };
      }
      return { path: rel, status: 'broken', target };
    }
    if (resolvedTarget === canonicalAbs) return { path: rel, status: 'ok', target };
    return { path: rel, status: 'wrong-target', target };
  }

  return { path: rel, status: 'real-file' };
}

/**
 * Create/repair a symlink rel -> canonical.
 * Returns the resulting LinkState. Never touches real files unless
 * `force` — and even then writes `<rel>.agentsmd.bak` first.
 */
export function ensureSymlink(
  root: string,
  rel: string,
  opts: { force?: boolean; canonical?: string; dryRun?: boolean } = {},
): { state: LinkState; action: 'created' | 'repaired' | 'replaced' | 'kept' | 'skipped' | 'would-replace' | 'error'; backup?: string; error?: string } {
  const canonical = opts.canonical ?? CANONICAL;
  const prev = classifyLink(root, rel, canonical);

  if (prev.status === 'ok') return { state: prev, action: 'kept' };

  const abs = path.resolve(root, rel);
  const doIt = !opts.dryRun;

  if (prev.status === 'real-file') {
    if (!opts.force) return { state: prev, action: 'skipped' };
    const backup = `${rel}.agentsmd.bak`;
    if (doIt) {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.copyFileSync(abs, path.resolve(root, backup));
      fs.rmSync(abs);
      fs.symlinkSync(canonical, abs);
    }
    return { state: { path: rel, status: 'ok' }, action: opts.dryRun ? 'would-replace' : 'replaced', backup };
  }

  // absent / broken / wrong-target / missing-canonical -> create or repair
  if (doIt) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    // A dangling symlink still "exists" to lstat but not to existsSync,
    // so decide via lstat before replacing.
    let isLink = false;
    try {
      isLink = fs.lstatSync(abs).isSymbolicLink();
    } catch {
      isLink = false;
    }
    if (isLink) fs.rmSync(abs);
    // Target must be relative to the LINK's directory for portable repos.
    const relTarget = path.relative(path.dirname(abs), path.resolve(root, canonical));
    fs.symlinkSync(relTarget || canonical, abs);
  }
  const action =
    prev.status === 'absent' ? (opts.dryRun ? 'would-create' as never : 'created') : opts.dryRun ? ('would-repair' as never) : 'repaired';
  return { state: { path: rel, status: 'ok' }, action };
}
