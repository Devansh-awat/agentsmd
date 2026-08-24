import type { Finding } from '../core/types.js';

/**
 * Exit codes: 0 = clean or warnings (without --ci); 1 = any error, or
 * any warning in --ci gate mode; 2 is reserved for usage errors.
 */
export function exitCodeFor(findings: Finding[], ci: boolean): number {
  const errors = findings.some((f) => f.severity === 'error');
  const warnings = findings.some((f) => f.severity === 'warning');
  if (errors) return 1;
  if (ci && warnings) return 1;
  return 0;
}
