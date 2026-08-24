import { serializeConfig } from '../core/config.js';

/** Template written by `agentsmd init` when no AGENTS.md exists. */
export const TEMPLATE = `# AGENTS.md

Instructions for AI coding agents working in this repository.

## Build & test

<!-- agentsmd:auto:commands -->
(agentsmd will generate this section from package.json scripts on \`sync\`)
<!-- /agentsmd:auto:commands -->

## Conventions

- Follow the existing code style; do not introduce new formatting tools.
- Keep this file under the token budget configured below.

## Agent tooling config

${serializeConfig()}
`;
