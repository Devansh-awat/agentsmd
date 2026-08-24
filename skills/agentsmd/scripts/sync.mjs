#!/usr/bin/env node
// agentsmd sync — repair link drift and regenerate auto sections in AGENTS.md.
// Self-contained: Node >= 20, stdlib only, no imports from the repo's src/.
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DEFAULT_LINKS = [
  'CLAUDE.md',
  'GEMINI.md',
  '.cursorrules',
  '.github/copilot-instructions.md',
];

function usage(code = 2) {
  console.error('usage: sync.mjs [--root <dir>]');
  process.exitCode = code;
}

function parseArgs(argv) {
  const opts = { root: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') {
      const v = argv[++i];
      if (!v) return usage(), null;
      opts.root = v;
    } else if (a === '--help' || a === '-h') return usage(0), null;
    else return usage(), null;
  }
  return opts;
}

// ---------------------------------------------------------------------------
// Config (same fenced yaml-ish block as init/check)
// ---------------------------------------------------------------------------

export function parseAgentsMdConfig(text) {
  const cfg = { links: null, autoUpdate: null };
  const fence = /```[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = fence.exec(text)) !== null) {
    if (!/^agentsmd:\s*$/m.test(m[1])) continue;
    for (const line of m[1].split('\n')) {
      let kv;
      if ((kv = line.match(/^\s*links:\s*\[(.*)\]/))) cfg.links = splitList(kv[1]);
      else if ((kv = line.match(/^\s*autoUpdate:\s*\[(.*)\]/))) cfg.autoUpdate = splitList(kv[1]);
    }
  }
  return cfg;
}

function splitList(s) {
  return s
    .split(',')
    .map((x) => x.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
}

/** Symlink text that reaches targetAbs from linkPath's directory. */
function relTarget(linkPath, targetAbs) {
  return path.relative(path.dirname(linkPath), targetAbs).split(path.sep).join('/');
}

/** True when linkPath is an existing symlink resolving to targetAbs. */
function pointsAt(linkPath, targetAbs) {
  let st;
  try {
    st = lstatSync(linkPath);
  } catch {
    return false;
  }
  if (!st.isSymbolicLink()) return false;
  const raw = readlinkSync(linkPath);
  const resolved = path.isAbsolute(raw) ? raw : path.resolve(path.dirname(linkPath), raw);
  return resolved === targetAbs;
}

// ---------------------------------------------------------------------------
// autoUpdate: commands
// ---------------------------------------------------------------------------

const OPEN = '<!-- agentsmd:auto:commands -->';
const CLOSE = '<!-- /agentsmd:auto:commands -->';

/** Build the marked commands block (markers inclusive, heading exclusive). */
function renderCommandsBlock(scripts) {
  const lines = [OPEN];
  const names = Object.keys(scripts);
  if (names.length === 0) {
    lines.push('<!-- no scripts found in package.json -->');
  } else {
    for (const name of names) {
      lines.push(`- \`${name}\`: \`${scripts[name]}\``);
    }
  }
  lines.push(CLOSE);
  return lines.join('\n');
}

/**
 * Replace ONLY the content between the markers. If there is no marker pair,
 * append a new "## Commands" section (heading included) at the end.
 */
function applyCommandsSection(text, block) {
  const openIdx = text.indexOf(OPEN);
  const closeIdx = text.indexOf(CLOSE);
  if (openIdx !== -1 && closeIdx !== -1 && closeIdx > openIdx) {
    return text.slice(0, openIdx) + block + text.slice(closeIdx + CLOSE.length);
  }
  if (openIdx !== -1 || closeIdx !== -1) {
    // stray half-pair: refuse to guess, report instead of corrupting
    return null;
  }
  return text.replace(/\n+$/, '') + '\n\n## Commands\n\n' + block + '\n';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) return;
  const root = path.resolve(opts.root ?? process.cwd());
  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    console.error(`agentsmd: root not found: ${root}`);
    process.exitCode = 2;
    return;
  }

  const agentsPath = path.join(root, 'AGENTS.md');
  if (!existsSync(agentsPath)) {
    console.error('sync: AGENTS.md not found — run `agentsmd init` first.');
    process.exitCode = 1;
    return;
  }

  let failed = false;

  // --- 1. repair links -------------------------------------------------------
  const cfg = parseAgentsMdConfig(readFileSync(agentsPath, 'utf8'));
  for (const rel of cfg.links ?? DEFAULT_LINKS) {
    const linkPath = path.join(root, rel);

    if (pointsAt(linkPath, agentsPath)) {
      console.log(`ok ${rel} -> AGENTS.md`);
      continue;
    }

    let st = null;
    try {
      st = lstatSync(linkPath);
    } catch {
      /* missing */
    }

    if (st && !st.isSymbolicLink()) {
      // sync never clobbers real files — that is init --force's job
      console.log(`skip ${rel} (real file, run \`init --force\` to convert)`);
      continue;
    }

    try {
      if (st) unlinkSync(linkPath);
      mkdirSync(path.dirname(linkPath), { recursive: true });
      const target = relTarget(linkPath, agentsPath);
      symlinkSync(target, linkPath);
      console.log(st ? `relinked ${rel} -> ${target}` : `created ${rel} -> ${target}`);
    } catch (err) {
      console.error(`error ${rel}: ${err.message}`);
      failed = true;
    }
  }

  // --- 2. regenerate auto sections -------------------------------------------
  let text = readFileSync(agentsPath, 'utf8');
  const autoUpdate = cfg.autoUpdate ?? [];
  if (autoUpdate.includes('commands')) {
    let scripts = {};
    const pkgPath = path.join(root, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {};
      } catch {
        console.error('warn: package.json unparseable; leaving commands section unchanged');
      }
    }
    const updated = applyCommandsSection(text, renderCommandsBlock(scripts));
    if (updated === null) {
      console.error('error: malformed agentsmd:auto:command markers in AGENTS.md — fix by hand');
      failed = true;
    } else if (updated !== text) {
      writeFileSync(agentsPath, updated);
      console.log(`regenerated <!-- agentsmd:auto:commands --> (${Object.keys(scripts).length} script(s))`);
      text = updated;
    } else {
      console.log('ok commands section up to date');
    }
  }
  for (const extra of autoUpdate.filter((k) => k !== 'commands')) {
    console.log(`skip autoUpdate:${extra} (not supported yet)`);
  }

  process.exitCode = failed ? 1 : 0;
}

main();
