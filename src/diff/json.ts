/**
 * Put JSON on separate lines without changing any value.
 *
 * `JSON.stringify(JSON.parse(text))` would round 12345678901234567890, drop
 * duplicate keys and rewrite 1.0 as 1. In a comparison tool those are the
 * differences someone may be looking for, so this only moves whitespace.
 *
 * Returns null when the text is not a JSON object or array.
 */
export function formatJson(text: string): string | null {
  if (!/^\s*[[{]/.test(text)) return null;
  try {
    JSON.parse(text);
  } catch {
    return null;
  }

  let out = '';
  let depth = 0;
  /** Whether the previous token opened an object or array. */
  let fresh = false;
  const newline = () => `\n${'  '.repeat(depth)}`;
  for (const [token] of text.matchAll(TOKEN)) {
    if (token === '}' || token === ']') {
      depth--;
      out += fresh ? token : newline() + token;
      fresh = false;
      continue;
    }
    out += fresh ? newline() + token : token;
    fresh = token === '{' || token === '[';
    if (fresh) depth++;
    else if (token === ',') out += newline();
    else if (token === ':') out += ' ';
  }
  return text.endsWith('\n') ? `${out}\n` : out;
}

/** A string, a bracket or separator, or a run of anything else. */
const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|[[\]{},:]|[^\s"[\]{},:]+/g;
