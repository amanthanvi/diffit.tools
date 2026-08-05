import type { DiffSegment } from './diff-engine';

/** A syntax token as Shiki emits it: a run of text with one colour. */
export interface SyntaxToken {
  content: string;
  color?: string;
}

/** A run of text carrying both a syntax colour and a word-diff mark. */
export interface Span {
  value: string;
  color?: string;
  added?: boolean;
  removed?: boolean;
}

function push(out: Span[], span: Span): void {
  if (span.value === '') return;

  // Coalesce runs that would render identically. Shiki emits a token per
  // grammar scope, so an unstyled line can arrive as a dozen tokens that all
  // become the same <span>.
  const last = out[out.length - 1];
  if (
    last &&
    last.color === span.color &&
    last.added === span.added &&
    last.removed === span.removed
  ) {
    last.value += span.value;
    return;
  }

  out.push(span);
}

/**
 * Merge syntax tokens with word-level diff segments over the same line.
 *
 * Both describe spans of one string and their boundaries do not nest, so they
 * cannot be rendered as nested elements. They compose because they use
 * different channels — syntax sets text colour, the word diff sets background
 * tint — so this walks the two ordered interval lists together and emits the
 * intersection, where each output run carries both.
 *
 * Either input may be absent: an unhighlighted line has no tokens, and a line
 * with no counterpart has no segments.
 *
 * **The rendered text always comes from `fallback`.** Tokens and segments
 * contribute only lengths and styling. Both are supposed to describe exactly
 * this string, but when they don't — tokens lagging a keystroke behind, or a
 * grammar that rewrites what it tokenises — reading the text out of them drops
 * or duplicates characters on screen. Slicing `fallback` instead means a
 * mismatch can only ever cost colour, and the line a user reads is the line
 * that is actually there.
 */
export function mergeSpans(
  tokens: readonly SyntaxToken[] | undefined,
  segments: readonly DiffSegment[] | undefined,
  fallback: string
): Span[] {
  const out: Span[] = [];
  let pos = 0;

  /** Style the next `length` characters of the line. */
  const emit = (length: number, style: Omit<Span, 'value'>) => {
    push(out, { ...style, value: fallback.substr(pos, length) });
    pos += length;
  };

  if (!tokens?.length && !segments?.length) return [{ value: fallback }];

  if (!tokens?.length) {
    for (const seg of segments!) emit(seg.value.length, { added: seg.added, removed: seg.removed });
  } else if (!segments?.length) {
    for (const token of tokens) emit(token.content.length, { color: token.color });
  } else {
    let ti = 0;
    let si = 0;
    let tOffset = 0;
    let sOffset = 0;

    while (ti < tokens.length && si < segments.length) {
      const token = tokens[ti];
      const segment = segments[si];
      const take = Math.min(token.content.length - tOffset, segment.value.length - sOffset);

      emit(take, { color: token.color, added: segment.added, removed: segment.removed });

      tOffset += take;
      sOffset += take;
      if (tOffset >= token.content.length) {
        ti += 1;
        tOffset = 0;
      }
      if (sOffset >= segment.value.length) {
        si += 1;
        sOffset = 0;
      }
    }
  }

  // Whatever the two lists failed to account for between them. Empty in the
  // normal case, since both describe the whole line.
  if (pos < fallback.length) push(out, { value: fallback.slice(pos) });

  return out;
}
