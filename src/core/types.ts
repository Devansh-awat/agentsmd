/**
 * Core shared types for agentsmd.
 *
 * Every analyzer/rule produces `Finding`s; commands consume them and
 * render human or JSON output. Keep this file dependency-free.
 */

export type Severity = 'error' | 'warning' | 'info';

export type FixKind =
  /** Comment out the offending line(s); reversible, safe. */
  | 'comment-out'
  /** Replace text in place. */
  | 'replace'
  /** Suggestion only; cannot be auto-applied safely. */
  | 'manual';

/** A single issue found by an analyzer or rule. */
export interface Finding {
  /** Stable rule id, e.g. "dead-file-reference". */
  rule: string;
  severity: Severity;
  message: string;
  /** Repo-relative file path the finding is about. */
  file: string;
  /** 1-based line number in that file, if known. */
  line?: number;
  /** Extra machine-readable context (e.g. referenced path, command). */
  data?: Record<string, unknown>;
  /**
   * Suggested fix. Present when the finding is auto-fixable or has a
   * concrete suggestion for `fix`.
   */
  fix?: FixSuggestion;
}

export interface FixSuggestion {
  kind: FixKind;
  /**
   * Exact original line content to match (for comment-out / replace).
   * For `replace`, `replacement` is the new line.
   */
  original?: string;
  replacement?: string;
  description: string;
}

/** Result of analyzing a whole repo. */
export interface Report {
  findings: Finding[];
  /** Instruction files that were analyzed (repo-relative). */
  filesScanned: string[];
}

/** Options accepted by every analyzer. */
export interface AnalyzerOptions {
  /** Absolute path to the repository root. */
  root: string;
  /** Repo-relative paths of instruction files to analyze. */
  files: string[];
}
