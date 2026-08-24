import { initCommand } from './init.js';
import { checkCommand } from './check.js';
import { syncCommand } from './sync.js';

export interface ParsedArgs {
  _: string[];
  json: boolean;
  ci: boolean;
  dryRun: boolean;
  apply: boolean;
  force: boolean;
  root: string | undefined;
  files: string[];
  help: boolean;
  version: boolean;
}

const FLAGS = new Set(['json', 'ci', 'dry-run', 'apply', 'force', 'f', 'help', 'h', 'version', 'v']);

export function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    _: [],
    json: false,
    ci: false,
    dryRun: false,
    apply: false,
    force: false,
    root: undefined,
    files: [],
    help: false,
    version: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' || arg === '-C') {
      parsed.root = argv[++i];
    } else if (arg.startsWith('--file=')) {
      parsed.files.push(arg.slice('--file='.length));
    } else if (arg.startsWith('-')) {
      const flag = arg.replace(/^-+/, '');
      if (!FLAGS.has(flag)) continue;
      if (flag === 'json') parsed.json = true;
      else if (flag === 'ci') { parsed.ci = true; parsed.json = true; }
      else if (flag === 'dry-run') parsed.dryRun = true;
      else if (flag === 'apply') parsed.apply = true;
      else if (flag === 'force' || flag === 'f') parsed.force = true;
      else if (flag === 'help' || flag === 'h') parsed.help = true;
      else parsed.version = true;
    } else {
      parsed._.push(arg);
    }
  }
  return parsed;
}

const HELP = `agentsmd - one canonical AGENTS.md; every other agent file is a symlink

Usage:
  agentsmd <command> [options]

Commands:
  init          Create AGENTS.md (if missing) and symlink agent files to it
                (CLAUDE.md, GEMINI.md, .cursorrules, copilot-instructions.md).
                Real files are never clobbered without --force (backup kept).
  check         Audit drift: AGENTS.md claims vs repo reality (package manager,
                dead paths/globs, unknown scripts, token budget) + link state.
  sync          Repair broken/wrong-target symlinks and refresh auto sections.

Options:
  --root <dir>  Repo root (defaults to cwd).
  --force       With init: replace real files with symlinks (.agentsmd.bak backup).
  --dry-run     Show what would change without writing.
  --ci          CI gate mode: JSON output, exit 1 on errors OR warnings.
  --json        Machine-readable JSON output.

Exit codes:
  0  clean (or warnings only, without --ci)
  1  drift found (errors, or any warning with --ci)
  2  usage error

Examples:
  npx agentsmd init
  npx agentsmd check --ci
  npx agentsmd sync --dry-run

Docs: https://github.com/Devansh-awat/agentsmd`;

const VERSION = '0.1.0';

interface CommandResult {
  exitCode: number;
  output: string;
}

export async function runCli(argv: string[]): Promise<number> {
  const parsed = parseArgs(argv);
  const command = parsed._[0];

  if (parsed.version && !command) {
    console.log(VERSION);
    return 0;
  }
  if (!command || parsed.help) {
    console.log(HELP);
    return command ? 0 : 0;
  }

  const shared = { root: parsed.root ?? process.cwd(), json: parsed.json };

  let result: CommandResult;
  switch (command) {
    case 'init':
      result = await initCommand({ ...shared, force: parsed.force, dryRun: parsed.dryRun });
      break;
    case 'check':
      result = await checkCommand({ ...shared, ci: parsed.ci });
      break;
    case 'sync':
      result = await syncCommand({ ...shared, dryRun: parsed.dryRun });
      break;
    default:
      console.error(`Unknown command: ${command}\n`);
      console.log(HELP);
      return 2;
  }

  if (result.output) console.log(result.output);
  return result.exitCode;
}
