#!/usr/bin/env node
import { runCli } from './commands/index.js';

runCli(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    console.error('agentsmd: unexpected error:', err instanceof Error ? err.message : err);
    process.exitCode = 2;
  });
