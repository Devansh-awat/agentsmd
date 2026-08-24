---
name: agentsmd
description: Trigger: /agentsmd init|sync|check, or user says "update agent instructions", "sync CLAUDE.md", "set up AGENTS.md", "fix agent file drift".
---

# agentsmd — one canonical AGENTS.md, everything else a symlink

You are maintaining agent instruction files. One file is real: `AGENTS.md`.
Every other instruction file (`CLAUDE.md`, `GEMINI.md`, `.cursorrules`,
`.github/copilot-instructions.md`) must be a symlink to it. You keep it that
way. Scripts live in this skill's folder:

- `scripts/init.mjs` — create AGENTS.md + create all symlinks
- `scripts/check.mjs` — audit for drift (read-only)
- `scripts/sync.mjs` — repair links + regenerate auto sections

Run them with `node <script> --root <repo-dir>` from the skill dir, or plain
`npx agentsmd <cmd>` if the package is installed. Always pass `--root` when
the user's repo is not your cwd.

## INIT

1. Run init:
   ```bash
   node scripts/init.mjs --root <repo>
   ```
2. Read the output line by line.
3. If any line says `skip <file> (real file, use --force)`:
   - STOP. Read that real file first.
   - Tell the user what is in it and ask: "replace <file> with a symlink to
     AGENTS.md? A backup goes to <file>.agentsmd.bak."
   - Only after the user says yes, re-run with `--force`.
   - Never add `--force` on your own initiative.
4. Re-run init once more; every link should now print `ok` or `linked`.
5. Show the user the final `AGENTS.md` so they can fill in repo specifics
   (build commands, conventions). Offer to write those in for them.

## CHECK

1. Run check:
   ```bash
   node scripts/check.mjs --root <repo>          # human-readable
   node scripts/check.mjs --root <repo> --json   # machine-readable
   ```
2. Exit codes: `0` = clean or warnings only. `1` = at least one error (or,
   with `--ci`, any warning at all). `2` = bad arguments.
3. Interpret findings by rule:
   - `package-manager` (error): doc names pnpm/yarn/bun but another manager's
     lockfile exists. Fix by correcting the doc to the lockfile's manager.
   - `dead-reference` (warning): path/glob in inline code or a markdown link
     does not exist. Fix by correcting the path or deleting the sentence.
   - `token-budget` (warning): file over `maxTokens` (default 2000, ~4 chars
     per token). Fix by trimming redundancy, never by deleting rules.
   - `unknown-command` (warning): script named in prose but absent from
     package.json scripts. Fix by fixing either side.
   - `link-*`: symlink problems. Fix with sync (below), not by hand.
4. Summarize findings to the user as a short list: rule, file:line, fix.
5. Offer to apply fixes. Content edits go ONLY outside the
   `<!-- agentsmd:auto:... --> ... <!-- /agentsmd:auto:... -->` markers.

## SYNC

1. Run sync:
   ```bash
   node scripts/sync.mjs --root <repo>
   ```
2. Verify links afterwards yourself:
   ```bash
   ls -la CLAUDE.md GEMINI.md .cursorrules .github/copilot-instructions.md
   ```
   Each should read `-> AGENTS.md` (or `-> ../AGENTS.md` inside `.github/`).
3. Sync regenerates sections between `<!-- agentsmd:auto:commands -->` and
   `<!-- /agentsmd:auto:commands -->` markers from package.json scripts.
   Everything outside the markers is untouched.

## Never do this

- Never clobber a real CLAUDE.md (or any real target) silently. Real files
  need the user's explicit OK plus `--force`; a backup copy is mandatory.
- Never edit content between the auto markers by hand — sync will overwrite
  it. Edit package.json instead, then run sync.
- Never create native Windows FAT symlinks without noting Developer Mode
  requirements first. On Windows without Developer Mode the scripts fall
  back to writing a stub file that says "See AGENTS.md" — tell the user that
  happened and why.
- Never delete AGENTS.md. It is the only real file.
