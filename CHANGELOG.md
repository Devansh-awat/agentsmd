# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-08-24

Initial release.

### Added

- `doctor` command: audits AI-agent instruction files against the actual repo — dead file references and globs, commands that fail when run, conventions contradicted by configuration (e.g. "use pnpm" while `package-lock.json` exists), cross-file duplication between AGENTS.md / CLAUDE.md / .cursorrules / copilot-instructions.md, and broken relative links.
- `lint` command: structural checks for instruction files — token-bloat limits, heading hierarchy, vague-language heuristics, and conflicting duplicate rules.
- `fix` command: comments out dead references and suggests symlinks/includes for duplicated content. Supports `--dry-run` (default preview) and `--apply`.
- CI mode via `--ci`: machine gate that exits non-zero on any error finding (or warning), suitable for GitHub Actions.
- `--json` flag for machine-readable output across commands.
- Global flags: `--root` to target a repository path, `--file` to audit a single instruction file.

[0.1.0]: https://github.com/Devansh-awat/agentsmd/releases/tag/v0.1.0
