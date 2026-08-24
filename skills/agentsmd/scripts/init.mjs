#!/usr/bin/env node
// agentsmd init — create the canonical AGENTS.md and symlink every configured
// link target to it. Self-contained: Node >= 20, stdlib only, no imports from
// the repo's src/. Safe to copy standalone into ~/.claude/skills/.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const DEFAULT_LINKS = [
  'CLAUDE.md',
  'GEMINI.md',
  '.cursorrules',
  '.github/copilot-instructions.md',
];

const TEMPLATE = `# AGENTS.md

Instructions for AI coding agents working in this repository.

\`\`\`yaml
agentsmd:
  links: [CLAUDE.md, GEMINI.md, .cursorrules, .github/copilot-instructions.md]
  maxTokens: 2000
  autoUpdate: [commands]
\`\`\`

## Commands

<!-- agentsmd:auto:commands -->
<!-- /agentsmd:auto:commands -->

## Conventions

- Keep this file short: it is shared by every agent via symlinks.
`;

function usage(code = 2) {
  console.error('usage: init.mjs [--force] [--root <dir>]');
  if (code === 0) console.error('  --force      replace real files with symlinks (writes <name>.agentsmd.bak backups)');
  process.exitCode = code;
}

function parseArgs(argv) {
  const opts = { force: false, root: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (a === '--root') {
      const v = argv[++i];
      if (!v) return usage(), null;
      opts.root = v;
    } else if (a === '--help' || a === '-h') return usage(0), null;
    else return usage(), null;
  }
  return opts;
}

function isWindows() {
  return process.platform === 'win32';
}

/** True when linkPath is an existing symlink resolving to targetAbs. */
function pointsAt(linkPath, targetAbs) {
  let st;
  try {
    st = lstatSync(linkPath);
  } catch {
    return false; // missing
  }
  if (!st.isSymbolicLink()) return false;
  const raw = readlinkSync(linkPath);
  const resolved = path.isAbsolute(raw) ? raw : path.resolve(path.dirname(linkPath), raw);
  return resolved === targetAbs;
}

/**
 * Symlink text that reaches targetAbs from linkPath's directory.
 * Nested targets need ../: .github/copilot-instructions.md -> ../AGENTS.md
 */
function relTarget(linkPath, targetAbs) {
  return path.relative(path.dirname(linkPath), targetAbs).split(path.sep).join('/');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) return;
  const root = path.resolve(opts.root ?? process.cwd());
  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    console.error(`agentsmd: root not found: ${root}`);
    process.exitCode = 2;
    return;
  }

  // 1. Canonical AGENTS.md — create only if absent.
  const agentsPath = path.join(root, 'AGENTS.md');
  if (!existsSync(agentsPath)) {
    writeFileSync(agentsPath, TEMPLATE);
    console.log('created AGENTS.md (canonical)');
  }

  // 2. Link every configured target to it.
  let failed = false;
  for (const rel of DEFAULT_LINKS) {
    const linkPath = path.join(root, rel);

    if (pointsAt(linkPath, agentsPath)) {
      console.log(`ok ${rel} -> AGENTS.md`);
      continue;
    }

    let st = null;
    try {
      st = lstatSync(linkPath);
    } catch {
      /* does not exist */
    }

    if (st && !st.isSymbolicLink()) {
      // Real file (or directory): never clobber without --force.
      if (!opts.force) {
        console.log(`skip ${rel} (real file, use --force)`);
        continue;
      }
      const backup = `${linkPath}.agentsmd.bak`;
      if (!existsSync(backup)) {
        try {
          copyFileSync(linkPath, backup);
          console.log(`backup ${rel} -> ${path.basename(backup)}`);
        } catch (err) {
          console.error(`error ${rel}: cannot back up: ${err.message}`);
          failed = true;
          continue;
        }
      }
      try {
        unlinkSync(linkPath);
      } catch (err) {
        console.error(`error ${rel}: cannot replace: ${err.message}`);
        failed = true;
        continue;
      }
    } else if (st?.isSymbolicLink()) {
      // Broken symlink or symlink to the wrong place: repair.
      try {
        unlinkSync(linkPath);
      } catch (err) {
        console.error(`error ${rel}: cannot remove broken symlink: ${err.message}`);
        failed = true;
        continue;
      }
    }

    if (isWindows()) {
      // Windows without Developer Mode (or on FAT) cannot create the symlink;
      // fall back to a stub pointer so nothing silently diverges.
      try {
        mkdirSync(path.dirname(linkPath), { recursive: true });
        writeFileSync(linkPath, '<!-- agentsmd stub -->\nSee AGENTS.md.\n');
        console.log(`stub ${rel} -> See AGENTS.md (Windows fallback)`);
      } catch (err) {
        console.error(`error ${rel}: ${err.message}`);
        failed = true;
      }
      continue;
    }

    try {
      mkdirSync(path.dirname(linkPath), { recursive: true });
      const target = relTarget(linkPath, agentsPath);
      symlinkSync(target, linkPath);
      console.log(`linked ${rel} -> ${target}`);
    } catch (err) {
      console.error(`error ${rel}: ${err.message}`);
      failed = true;
    }
  }

  process.exitCode = failed ? 1 : 0;
}

main();
