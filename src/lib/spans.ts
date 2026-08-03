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
 */
export function mergeSpans(
  tokens: readonly SyntaxToken[] | undefined,
  segments: readonly DiffSegment[] | undefined,
  fallback: string
): Span[] {
  const out: Span[] = [];

  if (!tokens?.length) {
    if (!segments?.length) return [{ value: fallback }];
    for (const seg of segments) {
      push(out, { value: seg.value, added: seg.added, removed: seg.removed });
    }
    return out;
  }

  if (!segments?.length) {
    for (const token of tokens) push(out, { value: token.content, color: token.color });
    return out;
  }

  let ti = 0;
  let si = 0;
  let tOffset = 0;
  let sOffset = 0;

  while (ti < tokens.length && si < segments.length) {
    const token = tokens[ti];
    const segment = segments[si];
    const tRemaining = token.content.length - tOffset;
    const sRemaining = segment.value.length - sOffset;
    const take = Math.min(tRemaining, sRemaining);

    // Take the text from the token: Shiki normalises nothing, but the segment
    // list is rebuilt from the same source, so either works — using one
    // consistently avoids interleaving two representations.
    push(out, {
      value: token.content.substr(tOffset, take),
      color: token.color,
      added: segment.added,
      removed: segment.removed,
    });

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

  // The two lists should cover the same string, but a grammar that rewrites
  // text would break that assumption silently. Emitting the tail keeps the
  // line complete rather than truncated.
  for (; ti < tokens.length; ti += 1) {
    push(out, { value: tokens[ti].content.slice(tOffset), color: tokens[ti].color });
    tOffset = 0;
  }

  return out;
}
