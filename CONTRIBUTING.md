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
npm run dev:cli -- doctor --root /path/to/some/repo
```

## Architecture tour

```
src/cli.ts                 entry point: arg parsing, global flags, exit codes
src/commands/              thin command wrappers (doctor, lint, fix)
src/core/doctor.ts         doctor orchestration: gathers repo facts, runs rules
src/core/lint.ts           lint orchestration: parses files, runs rules
src/rules/doctor/          one file per doctor rule (repo-aware checks)
src/rules/lint/            one file per lint rule (file-content checks)
src/core/types.ts          the findings model: Finding, Severity, rule options
src/fix/                   autofix logic for `fix --dry-run|--apply`
```

Everything a rule produces is a `Finding` (see `src/core/types.ts`): a rule id,
severity (`error` | `warning` | `info`), message, file, and optional location /
fix hint. Commands aggregate findings and render them — plain text, or JSON with
`--json`, and gate on them in `--ci` mode. If you keep your check pure (options +
contents in, findings out), it will work everywhere.

## Adding a rule

1. Create `src/rules/<doctor|lint>/my-rule.ts` exporting:

   ```ts
   export function checkMyRule(opts: RuleOptions, contents: string): Finding[] {
     // return [] when clean; one Finding per problem otherwise
   }
   ```

2. Register it in the relevant core runner (`src/core/doctor.ts` or
   `src/core/lint.ts`).
3. Add tests under `tests/` and, if the rule needs repo fixtures, a fixture
   directory.
4. Run `npm test && npm run lint` and open a PR.

Keep rules conservative: a finding should be something a maintainer would agree
with at least 95% of the time. When in doubt, emit a `warning` instead of an
`error`.

## Commit and PR conventions

- **Conventional Commits** are required: `feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:`, etc. Example: `feat(doctor): detect stale glob refs`.
- Every commit must be signed off for the [DCO](https://developercertificate.org):

  ```bash
  git commit -s -m "feat: add vague-language heuristic"
  ```

  which adds a line like `Signed-off-by: Your Name <you@example.com>`.
- CI must be green (lint + format check + tests on Node 20 and 22).

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](LICENSE).
