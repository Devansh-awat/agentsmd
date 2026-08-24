# Contributing to agentsmd
Thanks for your interest in improving `agentsmd`! This document covers setup,
the lay of the land, and how to add a rule.
## Development setup
Requirements: Node.js >= 20 and npm.
```bash
npm install        # install dependencies
npm test           # run the test suite (vitest)
npm run lint       # eslint over src/ and tests/
npm run format:check
npm run build      # compile to dist/
```
For a fast inner loop while hacking on the CLI:
```bash
npm run dev:cli -- init --root /path/to/some/repo
```
## Architecture tour
```
src/cli.ts                        entry point: arg parsing, global flags, exit codes
src/commands/init.ts              init: create AGENTS.md, manage symlinks, --force + backups
src/commands/check.ts             check: drift audit orchestration (--json, --ci)
src/commands/sync.ts              sync: link repair + autoUpdate section regeneration
src/core/config.ts                parse the fenced yaml-ish agentsmd block inside AGENTS.md
src/core/links.ts                 symlink plan/repair primitives (default links, rel targets)
src/core/drift.ts                 findings model plumbing shared by all rules
src/rules/doctor/                 reusable repo-aware checkers (one rule per file):
                                  package-manager contradictions, dead references,
                                  token budget, commands-vs-scripts
skills/agentsmd/scripts/*.mjs     STANDALONE portable copies of the same logic
                                  (stdlib-only ESM; usable when the skill folder is
                                  copied standalone into ~/.claude/skills/)
.claude-plugin/plugin.json        Claude Code plugin manifest (registers the skill)
```
Everything a rule produces is a finding: a rule id, severity
(`error` | `warning`), message, file, and optional line. Commands aggregate
findings and render them — plain text, or JSON with `--json`, and gate on them
in `--ci` mode. If you keep your check pure (options + contents in, findings
out), it will work everywhere.
### Keep both copies in sync
The drift-rule logic exists twice on purpose:
1. the TypeScript source of truth under `src/rules/doctor/`, and
2. self-contained portable copies under `skills/agentsmd/scripts/*.mjs`,
   which must import nothing from `src/`.
**When you change a drift rule, update BOTH.** A rule that behaves differently
in the CLI and the skill is a bug. Mention the port in your PR description.
## Adding a rule
1. Create `src/rules/doctor/my-rule.ts` exporting:
   ```ts
   export function checkMyRule(opts: RuleOptions, contents: string): Finding[] {
     // return [] when clean; one Finding per problem otherwise
   }
   ```
2. Register it in the relevant command runner (`src/commands/check.ts`).
3. Port the same logic into `skills/agentsmd/scripts/check.mjs` (and mirror any
   new fix behavior in `init.mjs`/`sync.mjs` if applicable).
4. Add tests under `tests/` and, if the rule needs repo fixtures, a fixture
   directory.
5. Run `npm test && npm run lint` and open a PR.
Keep rules conservative: a finding should be something a maintainer would agree
with at least 95% of the time. When in doubt, emit a `warning` instead of an
`error`.
## Commit and PR conventions
- **Conventional Commits** are required: `feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:`, etc. Example: `feat(doctor): detect stale glob refs`.
- Every commit must be signed off for the [DCO](https://developercertificate.org):
  ```bash
  git commit -s -m "feat: detect pnpm/npm contradiction"
  ```
  which adds a line like `Signed-off-by: Your Name <you@example.com>`.
- CI must be green (lint + format check + tests on Node 20 and 22).
## License
By contributing, you agree that your contributions will be licensed under the
[MIT License](LICENSE).
