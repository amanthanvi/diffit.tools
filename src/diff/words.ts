import { diffSequences } from './sequence.ts';

export interface CompareOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

/** A changed run of characters inside one line: `[from, to)`. */
export type Span = [from: number, to: number];

export interface LineSpans {
  a: Span[];
  b: Span[];
}

/**
 * A word, a run of spaces, or one symbol. Chinese, Japanese and Thai are
 * written without spaces, so there each character stands alone; otherwise a
 * whole sentence would count as one changed word.
 */
const TOKEN =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]|[\p{L}\p{M}\p{N}_]+|\s+|./gsu;

/** Past this, a line is data rather than text, and word marks cost too much. */
const LONGEST_LINE = 20_000;

export function tokenize(text: string): string[] {
  return text.match(TOKEN) ?? [];
}

const isSpace = (token: string) => /^\s/.test(token);

/** Which characters changed between two versions of one line. */
export function compareWords(a: string, b: string, options: CompareOptions = {}): LineSpans {
  if (a.length > LONGEST_LINE || b.length > LONGEST_LINE) return compareEnds(a, b);

  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  const ids = new Map<string, number>();
  const intern = (token: string) => {
    let key = options.ignoreCase ? token.toLowerCase() : token;
    if (options.ignoreWhitespace && isSpace(token)) key = ' ';
    const id = ids.get(key) ?? ids.size;
    ids.set(key, id);
    return id;
  };
  const changed = diffSequences(Int32Array.from(tokensA, intern), Int32Array.from(tokensB, intern));
  startAtSpaces(tokensA, changed.a, changed.b);
  startAtSpaces(tokensB, changed.b, changed.a);
  return {
    a: spans(tokensA, changed.a, options),
    b: spans(tokensB, changed.b, options),
  };
}

/**
 * Adding " Bring a friend." after "Come early." can also be read as adding
 * ". Bring a friend" before the last full stop. Both are correct. Move the mark
 * along until it starts at a space, which is how a person would describe it.
 */
function startAtSpaces(tokens: string[], changed: Uint8Array, other: Uint8Array): void {
  let j = 0;
  for (let i = 0; i < tokens.length; i++, j++) {
    let start = i;
    while (i < tokens.length && changed[i]) i++;
    const facing = j;
    while (j < other.length && other[j]) j++;
    if (i === start || j !== facing) continue;
    while (
      i < tokens.length &&
      !changed[i] &&
      j < other.length &&
      !other[j] &&
      tokens[start] === tokens[i] &&
      !isSpace(tokens[start])
    ) {
      changed[start++] = 0;
      changed[i++] = 1;
      j++;
    }
  }
}

function spans(tokens: string[], changed: Uint8Array, options: CompareOptions): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (let i = 0; i < tokens.length; i++) {
    const end = at + tokens[i].length;
    const ignored = options.ignoreWhitespace && isSpace(tokens[i]);
    if (changed[i] && !ignored) {
      const last = out[out.length - 1];
      if (last && last[1] === at) last[1] = end;
      else out.push([at, end]);
    } else if (!changed[i] && isBridge(tokens, changed, i)) {
      // A single space or symbol between two changed words is matched by luck.
      // Marking across it leaves one phrase instead of confetti.
      const last = out[out.length - 1];
      if (last && last[1] === at) last[1] = end;
    }
    at = end;
  }
  return out;
}

function isBridge(tokens: string[], changed: Uint8Array, i: number): boolean {
  return (
    tokens[i].length === 1 &&
    /[\s\p{P}]/u.test(tokens[i]) &&
    i > 0 &&
    i + 1 < tokens.length &&
    changed[i - 1] === 1 &&
    changed[i + 1] === 1 &&
    !isSpace(tokens[i - 1]) &&
    !isSpace(tokens[i + 1])
  );
}

/** Everything between the common start and the common end. */
function compareEnds(a: string, b: string): LineSpans {
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;
  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const span = (length: number): Span[] => (length - end > start ? [[start, length - end]] : []);
  return { a: span(a.length), b: span(b.length) };
}
