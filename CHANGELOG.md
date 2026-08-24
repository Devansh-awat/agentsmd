# Changelog
All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
## [0.1.0] - 2026-08-24
Initial release of the symlink-based agent instruction manager.
### Added
- Symlink strategy: ONE canonical `AGENTS.md` per repo; every other agent
  instruction file (`CLAUDE.md`, `GEMINI.md`, `.cursorrules`,
  `.github/copilot-instructions.md`) is a symlink to it — nothing to drift.
- `init` command: creates the canonical `AGENTS.md` (simple template) if
  absent, then symlinks every configured link target to it. Real files are
  skipped with a warning unless `--force`, which replaces them and writes a
  one-time backup copy to `<name>.agentsmd.bak`. Broken symlinks are repaired;
  re-runs are idempotent. Exit 0 on success, 2 on usage error.
- `check` command: drift audit of `AGENTS.md` against repo reality —
  package-manager marker contradictions (says pnpm but `package-lock.json`
  exists), referenced paths/globs in inline code or markdown links that don't
  exist, token budget (default 2000, ~4 chars/token), and commands mentioned in
  prose vs scripts declared in `package.json`. `--json` prints machine-readable
  output; `--ci` gates on warnings as well as errors. Exit codes: 0
  clean/warnings, 1 error (or warnings under `--ci`), 2 usage error.
- `sync` command: repairs links that point anywhere other than `AGENTS.md`
  (or dangle) and regenerates sections listed in the frontmatter `autoUpdate`
  option — currently `commands`, a generated `## Commands` section from
  `package.json` scripts wrapped in `<!-- agentsmd:auto:commands -->` markers.
  Only content between the markers is touched.
- In-file config: a fenced yaml-ish block inside `AGENTS.md` with `links`,
  `maxTokens`, and `autoUpdate`.
- Claude Code skill at `skills/agentsmd/` (SKILL.md plus self-contained,
  stdlib-only portable copies of init/check/sync under `scripts/`) so agents
  themselves can set up and maintain the files.
- Claude Code plugin manifest at `.claude-plugin/plugin.json`.
[0.1.0]: https://github.com/Devansh-awat/agentsmd/releases/tag/v0.1.0
