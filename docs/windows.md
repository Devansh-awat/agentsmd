# agentsmd on Windows

The whole point of `agentsmd` is that `CLAUDE.md` etc. are **symlinks** to the
canonical `AGENTS.md`. Windows makes symlinks awkward, so here is exactly what
happens.

## Why Windows is different

On POSIX systems any user can create a symlink. On Windows, creating one needs
elevated rights — unless Developer Mode is on.

| Situation | Result |
| --- | --- |
| NTFS + Developer Mode enabled | Symlinks work normally; nothing to do. |
| Elevated prompt using `mklink` | Works: `mklink CLAUDE.md AGENTS.md`. |
| FAT / exFAT volumes | No symlink support at all. |
| Neither of the above | Falls back to stub files (below). |

Note: junctions (`mklink /J`) only apply to directories and cannot stand in for
these per-file links.

## The stub-file fallback

When `init`/`sync` run on Windows and the OS refuses to create the symlink,
the scripts do not fail the run. Instead they write a small stub file:

```markdown
<!-- agentsmd stub -->
See AGENTS.md.
```

This keeps every tool working (they read the file and get pointed at
`AGENTS.md`) while making it obvious in `check` output which links are stubs
rather than real symlinks — the agent maintaining the repo can convert them
later.

## Converting stubs to real symlinks

Once Developer Mode is enabled (Settings → Privacy & security → For
developers → Developer Mode) or you switch to an elevated shell, re-run:

```bash
npx agentsmd sync
```

Stub files are replaced by proper symlinks to `AGENTS.md`.

## CI runners are unaffected

GitHub Actions runners for `windows-latest` have Developer Mode available and
Linux/macOS runners create symlinks natively, so
`npx agentsmd check --ci` behaves identically across platforms in CI.
