/**
 * Minimal markdown helpers shared by analyzers and fixers.
 * No dependency on a full markdown parser — we only need headings,
 * lines, links, inline code spans and fenced blocks.
 */

export interface Heading {
  level: number;
  text: string;
  line: number; // 1-based
}

export function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

export function extractHeadings(lines: string[]): Heading[] {
  const headings: Heading[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isFence(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m) {
      headings.push({ level: m[1].length, text: m[2].trim(), line: i + 1 });
    }
  }
  return headings;
}

export function isFence(line: string): boolean {
  return /^\s*(```|~~~)/.test(line);
}

/** Strip fenced code blocks from markdown source. */
export function stripCodeFences(lines: string[]): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const line of lines) {
    if (isFence(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out;
}

/** Extract markdown links [text](target) outside code fences. */
export function extractLinks(
  lines: string[],
): { text: string; target: string; line: number }[] {
  const links: { text: string; target: string; line: number }[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isFence(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const re = /\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      links.push({ text: m[1], target: m[2], line: i + 1 });
    }
  }
  return links;
}

const TOKEN_CHARS_PER_TOKEN = 4;

/** Rough token estimate (~4 chars/token) good enough for bloat checks. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / TOKEN_CHARS_PER_TOKEN);
}
