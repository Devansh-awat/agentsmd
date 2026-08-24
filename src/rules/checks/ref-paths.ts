

/** Extract inline-code spans from a single line that look like paths. */
export function extractInlineCodePaths(line: string): string[] {
  const spans: string[] = [];
  const re = /`([^`]+)`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const span = m[1].trim();
    if (span) spans.push(span);
  }
  return spans.filter(isPathLike);
}

function isPathLike(span: string): boolean {
  // Skip commands, flags, env vars, urls, plain words.
  if (/\s/.test(span)) return false;
  if (/^[a-z][a-z0-9-]*:\/\//i.test(span)) return false;
  if (span.startsWith('-') || span.startsWith('$')) return false;
  return /[*?[\]{}]/.test(span) || /\.[a-z0-9]{1,8}$/i.test(span) || span.includes('/');
}
