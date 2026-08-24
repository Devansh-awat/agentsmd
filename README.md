# agentsmd

[![CI](https://github.com/Devansh-awat/agentsmd/actions/workflows/ci.yml/badge.svg)](https://github.com/Devansh-awat/agentsmd/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/agents-md-tool.svg)](https://www.npmjs.com/package/agents-md-tool)
[![npm downloads](https://img.shields.io/npm/dm/agents-md-tool.svg)](https://www.npmjs.com/package/agents-md-tool)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Health checks for your AI-agent instruction files — against the repo they actually live in.**

`AGENTS.md`, `CLAUDE.md`, `.cursorrules`, and `.github/copilot-instructions.md`
are the first thing every coding agent reads. They rot fast, silently, and
expensively.

## Why

Instruction files are promises about a codebase, and codebases don't sit still.
Files get renamed, scripts move, package managers switch from pnpm to npm,
directories are deleted — and nobody re-reads the markdown. The result is
*instruction rot*: agents dutifully run commands that no longer exist, follow
conventions that were reversed months ago, and burn context window on three
copies of the same rule that now disagree with each other. Worse, every agent
and every teammate inherits the same stale advice, so the rot compounds instead
of getting noticed. `agentsmd` treats these files like any other part of your
build: checked against reality, linted for bloat, and gated in CI so drift gets
caught at PR time instead of at agent-confusion time.

<!-- ![agentsmd demo](docs/demo.gif) -->

## Quickstart

```bash
# Audit instruction files against the actual repository
npx agents-md-tool doctor

# Lint for structure, bloat, and vague language
npx agents-md-tool lint

# Preview (then apply) safe fixes
npx agents-md-tool fix --dry-run
npx agents-md-tool fix --apply
```

Sample `doctor` output:

```text
$ npx agents-md-tool doctor

Scanning /Users/dev/project — found 3 instruction file(s)

AGENTS.md
  ✖ error   doctor/dead-file-ref      References "docs/architecture.md" — no such file
  ⚠ warning doctor/command-fails       `pnpm typecheck` exits 127 — pnpm not installed;
                                        lockfile present: package-lock.json (npm)
  ⚠ warning doctor/convention-mismatch   Says "use pnpm" but package-lock.json exists

CLAUDE.md
  ⚠ warning doctor/duplicate-content     Lines 12–19 duplicate AGENTS.md lines 40–47
                                         → consider symlink or include instead of copying
  ℹ info    doctor/broken-link           Relative link [setup](./SETUP.md) target missing

.cursorrules
  ✖ error   doctor/glob-no-match         Glob "src/**/*.spec.ts" matches nothing

3 errors, 4 warnings across 3 files
Run `npx agents-md-tool fix --dry-run` to preview fixes.
```

## Commands

| Command | What it does |
| --- | --- |
| `doctor` | Audits instruction files against the real repo: dead file refs and globs, shell commands that fail, conventions contradicted by config (says pnpm, lockfile says npm), cross-file duplication, broken relative links. |
| `lint` | Checks the files themselves: token-bloat limits, heading hierarchy, vague-language heuristics ("appropriately", "as needed", …), conflicting duplicate rules within and across files. |
| `fix` | Suggests and applies safe fixes: comments out dead references, proposes symlinks/includes for duplicated content. `--dry-run` previews; `--apply` writes. |

## Flags

| Flag | Applies to | Effect |
| --- | --- | --- |
| `--root <dir>` | all | Target repository root (default: cwd). |
| `--file <path>` | all | Audit a single instruction file. |
| `--ci` | all | Gate mode: JSON output + exit `1` on errors or warnings. |
| `--json` | all | Machine-readable JSON output. |

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Clean, or warnings only without `--ci`. |
| `1` | Any error-level finding, or `--ci` gate failure (errors **or** warnings). |
| `2` | Usage error (bad flags, missing paths). |

## CI gate

Drop this into your workflow to fail PRs that introduce instruction rot:

```yaml
name: agentsmd
on: [pull_request]

jobs:
  docs-health:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx agents-md-tool doctor --ci
```

With `--json`, output pipes cleanly into other tooling:
`npx agents-md-tool lint --json | jq '.findings | length'`.

## Configuration

Zero-config by design: sensible defaults, nothing to write before your first
run. Per-rule thresholds (token limits, severity overrides, ignores) are on the
roadmap.

## How it compares

There are good tools in the adjacent lanes — here's where `agentsmd` fits.

- **[rulesync](https://github.com/dyoshikawa/rulesync)** syncs and generates
  instruction files *between formats* (AGENTS.md → CLAUDE.md → .cursorrules…).
  That solves authoring-once; it doesn't tell you whether what you authored is
  still true. `agentsmd` doesn't generate anything — it health-checks your files
  against the actual repo. The two complement each other: rulesync keeps your
  copies consistent, `agentsmd` keeps them correct.
- **agents-md-lint** does shallow structural linting — headings, length,
  formatting. Useful, and `agentsmd` includes those checks under `lint`, but
  structural checks alone can't see that the referenced script was deleted last
  sprint. Only repo-aware checking can, which is why `doctor`, `fix`, and CI
  gates are the core of this tool, not an add-on.

| Capability | rulesync | agents-md-lint | agentsmd |
| --- | :-: | :-: | :-: |
| Generate/sync between instruction formats | ✓ | – | – |
| Structural lint (headings, size) | – | ✓ | ✓ |
| Repo-aware doctor (dead refs, failing commands, contradicted conventions) | – | – | ✓ |
| Autofix (`fix --dry-run` / `--apply`) | partial | – | ✓ |
| CI gate (`--ci`, exit codes, `--json`) | – | partial | ✓ |

## Design principles

1. **Reality over prose.** Every claim in an instruction file is checkable
   against the repo; if it isn't true, that's a finding, not an opinion.
2. **Conservative by default.** A finding should be right ~always; uncertain
   checks warn instead of error.
3. **Zero config to start.** Run one command, get value. Configuration only
   exists to turn things down, not up.
4. **Machine-friendly.** Stable exit codes and `--json` everywhere, so CI gates
   and editors can consume results.
5. **Fixes are safe.** `fix --apply` only makes changes you'd make by hand:
   commenting out dead references, deduplicating via links — never rewriting
   meaning.

## Roadmap

- Rule packs marketplace (framework- and language-specific check bundles)
- MCP server mode so agents can query their own instruction health
- Expanded autofix coverage beyond dead refs and duplication
- Custom thresholds and per-rule configuration files

## Self-check (dogfooding)

<!-- SELF-DOGFOOD-OUTPUT: paste agentsmd doctor output here -->

## Contributing

Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for setup,
architecture notes, how to add a rule, and the commit/DCO conventions.
Please open an issue before large changes so we can agree on scope.

## License

[MIT](LICENSE) © Devansh Awatramani
