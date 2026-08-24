# agentsmd

[![CI](https://github.com/Devansh-awat/agentsmd/actions/workflows/ci.yml/badge.svg)](https://github.com/Devansh-awat/agentsmd/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/agentsmd)](https://www.npmjs.com/package/agentsmd)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

One canonical `AGENTS.md` per repo. Every other agent instruction file —
`CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.github/copilot-instructions.md` —
is a symlink to it. Shipped as a Claude Code skill, so the agent itself
maintains it.

<!-- TODO: demo GIF — drop at docs/demo.gif
![agentsmd in action](docs/demo.gif)
-->

## Why symlinks beat generation

Tools like [rulesync](https://github.com/ryoppippi/rulesync) *generate* a copy
of your rules for every supported format. That is N files that can drift: edit
one and the others go stale until the next regen.

`agentsmd` keeps **one** canonical `AGENTS.md` and makes every other format a
symlink pointing at it. There is nothing to drift: there is exactly one file,
and `CLAUDE.md` *is* `AGENTS.md`. Because it ships as a Claude Code skill, the
agent itself can run `init`, `check`, and `sync` to keep it that way — you
never hand-edit four files again.

## Quickstart

Pick one:

**a) Claude Code skill (recommended)**

```bash
# copy the skill into your user skills dir
cp -r skills/agentsmd ~/.claude/skills/

# or install this repo as a Claude Code plugin
claude plugin add github.com/Devansh-awat/agentsmd
```

Then just say: *"set up AGENTS.md"*, *"sync CLAUDE.md"*, or run `/agentsmd init`.

**b) One-off via npx**

```bash
npx agentsmd init
```

**c) Global install**

```bash
npm i -g agentsmd
agentsmd init
```

## Commands

| Command | Flags | What it does | Exit codes |
| --- | --- | --- | --- |
| `init` | `--force`, `--root <dir>` | Create canonical `AGENTS.md` if absent, then symlink every configured link target to it. Real files are skipped with a warning unless `--force` (which backs them up to `<name>.agentsmd.bak`). Broken symlinks are repaired. Idempotent. | `0` success, `2` usage error |
| `check` | `--json`, `--ci`, `--root <dir>` | Drift audit of `AGENTS.md` against repo reality: package-manager contradictions, dead path/glob references, token budget, commands vs `package.json` scripts. | `0` clean/warnings, `1` errors (or any warning with `--ci`), `2` usage error |
| `sync` | `--root <dir>` | Repair links that point anywhere other than `AGENTS.md` (or dangle), regenerate sections listed in frontmatter `autoUpdate` (currently `commands`). | `0` success, `1` failure, `2` usage error |

## Config

Config lives **inside AGENTS.md**, in a fenced yaml-ish block:

````markdown
```yaml
agentsmd:
  links: [CLAUDE.md, GEMINI.md, .cursorrules]
  maxTokens: 2000
  autoUpdate: [commands]
```
````

- `links` — files to symlink to `AGENTS.md`. Default:
  `[CLAUDE.md, GEMINI.md, .cursorrules, .github/copilot-instructions.md]`.
- `maxTokens` — token budget enforced by `check` (default `2000`, ~4 chars/token).
- `autoUpdate` — sections `sync` regenerates between HTML comment markers.
  Currently only `commands`: a generated `## Commands` section built from
  `package.json` scripts, wrapped in
  `<!-- agentsmd:auto:commands --> ... <!-- /agentsmd:auto:commands -->`.

## What check catches

- **Package-manager contradictions** — the doc says "use pnpm" but
  `package-lock.json` exists (`error`).
- **Dead references** — inline code or markdown links pointing at paths or
  globs that don't exist, e.g. `` `src/index.ts` `` after a rename (`warning`).
- **Token bloat** — file grew past `maxTokens`; agents pay for every token on
  every request (`warning`).
- **Phantom commands** — "run `npm run e2e`" but no `e2e` script in
  `package.json` (`warning`).

## CI gate

Fail the build when instructions drift:

```yaml
name: ci
on: [push, pull_request]
jobs:
  agents-md:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx agentsmd check --ci
```

With `--ci`, warnings also fail the build. Drop `--ci` if you only want hard
errors to gate.

## Comparison

| Approach | Drift risk | Who maintains it | Formats |
| --- | --- | --- | --- |
| [rulesync](https://github.com/ryoppippi/rulesync) (generation) | N generated copies; stale until next regen | You re-run the generator | Many formats, regenerated |
| Linters ("AGENTS.md-lint"-style) | Detects drift but keeps N real files | You fix each finding by hand | Audits any file set |
| **agentsmd** (symlinks + skill) | None — one file; other formats are links | The agent itself, via the skill | Any filename you list in `links` |

Honest positioning: rulesync converts *existing* rule formats into each
other's dialects; agentsmd makes multi-format support a filesystem fact and
lets the agent police it. If you need format conversion, use both — they
complement each other.

## Self-check (dogfooding)

This repo dogfoods itself: `AGENTS.md` is the canonical file, and `CLAUDE.md`
and `GEMINI.md` are symlinks to it. `npx agentsmd check --ci` runs in CI on
this very repo.

Actual output of `agentsmd check` run against this repository:

```text
agentsmd check — /home/agent/agentsmd

AGENTS.md: ~205 tokens (budget 2000)
  ok            CLAUDE.md
  ok            GEMINI.md
  ok            .cursorrules
  ok            .github/copilot-instructions.md

  All checks passed.

0 error(s), 0 warning(s).
```

## Windows note

Windows symlinks require Developer Mode (or an elevated `mklink`). Without it:

- On NTFS with Developer Mode enabled, symlinks work normally.
- `mklink` creates true symlinks; junctions (`mklink /J`) work for directories
  only and cannot stand in for these file links.
- Without either, the skill/scripts fall back to writing a stub file that says
  "See AGENTS.md" instead of failing. See [docs/windows.md](docs/windows.md).

CI runners (Linux/macOS) are unaffected.

## Roadmap

- More `autoUpdate` section types (dependencies, directory map, style guide)
- Rule packs (shareable check profiles per language/framework)
- MCP server mode so any agent can query/check AGENTS.md state
- Windows stub automation (auto-replace stubs with real symlinks when Developer Mode is available)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Conventional Commits + DCO required.

## License

[MIT](LICENSE) © Devansh Awatramani
