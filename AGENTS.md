# AGENTS.md

Instructions for AI coding agents working in this repository.

## Build & test

<!-- agentsmd:auto:commands -->
| Script | Command |
| --- | --- |
| `build` | `tsc -p tsconfig.json && chmod +x dist/cli.js` |
| `dev:cli` | `npm run -s build && node dist/cli.js` |
| `test` | `vitest run` |
| `test:watch` | `vitest` |
| `lint` | `eslint src tests` |
| `format` | `prettier --write "src/**/*.ts" "tests/**/*.ts"` |
| `format:check` | `prettier --check "src/**/*.ts" "tests/**/*.ts"` |
| `prepublishOnly` | `npm run build` |
<!-- /agentsmd:auto:commands -->

## Conventions

- Follow the existing code style; do not introduce new formatting tools.
- Keep this file under the token budget configured below.

## Agent tooling config

<!-- agentsmd configuration; parsed by agentsmd init/check/sync -->
```
agentsmd:
  links: [CLAUDE.md, GEMINI.md, .cursorrules, .github/copilot-instructions.md]
  maxTokens: 2000
  autoUpdate: [commands]
```
