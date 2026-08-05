import { describe, expect, it } from 'vitest';

import { mergeSpans, type SyntaxToken } from './spans';

const text = (spans: { value: string }[]) => spans.map((s) => s.value).join('');

describe('mergeSpans', () => {
  it('returns the plain line when neither channel has anything to say', () => {
    expect(mergeSpans(undefined, undefined, 'const x = 1')).toEqual([{ value: 'const x = 1' }]);
  });

  it('passes syntax tokens through when the line has no counterpart', () => {
    const tokens: SyntaxToken[] = [
      { content: 'const', color: '#f00' },
      { content: ' x', color: '#0f0' },
    ];
    expect(mergeSpans(tokens, undefined, 'const x')).toEqual([
      { value: 'const', color: '#f00' },
      { value: ' x', color: '#0f0' },
    ]);
  });

  it('passes diff segments through when the line is not highlighted', () => {
    const merged = mergeSpans(undefined, [{ value: 'a' }, { value: 'b', added: true }], 'ab');
    expect(merged).toEqual([{ value: 'a' }, { value: 'b', added: true }]);
  });

  it('splits at boundaries from both channels', () => {
    // Tokens:   [const ][x][ = 1]
    // Segments: [const x = ][1 added]
    const tokens: SyntaxToken[] = [
      { content: 'const ', color: '#kw' },
      { content: 'x', color: '#id' },
      { content: ' = 1', color: '#op' },
    ];
    const segments = [{ value: 'const x = ' }, { value: '1', added: true }];

    const merged = mergeSpans(tokens, segments, 'const x = 1');

    expect(text(merged)).toBe('const x = 1');
    expect(merged).toEqual([
      { value: 'const ', color: '#kw' },
      { value: 'x', color: '#id' },
      { value: ' = ', color: '#op' },
      { value: '1', color: '#op', added: true },
    ]);
  });

  it('carries a mark that spans several tokens', () => {
    const tokens: SyntaxToken[] = [
      { content: 'a', color: '#1' },
      { content: 'b', color: '#2' },
      { content: 'c', color: '#3' },
    ];
    const merged = mergeSpans(tokens, [{ value: 'abc', removed: true }], 'abc');

    expect(merged).toHaveLength(3);
    expect(merged.every((s) => s.removed)).toBe(true);
    expect(text(merged)).toBe('abc');
  });

  it('coalesces runs that would render identically', () => {
    // A plain line often arrives as many same-coloured tokens.
    const tokens: SyntaxToken[] = 'hello'.split('').map((c) => ({ content: c, color: '#same' }));
    expect(mergeSpans(tokens, undefined, 'hello')).toEqual([{ value: 'hello', color: '#same' }]);
  });

  it('drops empty runs rather than emitting empty elements', () => {
    const tokens: SyntaxToken[] = [
      { content: '', color: '#1' },
      { content: 'a', color: '#2' },
    ];
    expect(mergeSpans(tokens, [{ value: 'a' }], 'a')).toEqual([{ value: 'a', color: '#2' }]);
  });

  it('never loses text when the two channels disagree on length', () => {
    // Defensive: a grammar that rewrote text would desynchronise the lists.
    const tokens: SyntaxToken[] = [{ content: 'abcdef', color: '#1' }];
    const merged = mergeSpans(tokens, [{ value: 'abc', added: true }], 'abcdef');
    expect(text(merged)).toBe('abcdef');
  });

  it('preserves unicode', () => {
    // The fallback is the line itself; callers always pass it. Offsets are in
    // UTF-16 code units on both sides, so an emoji outside the BMP has to stay
    // intact across a span boundary.
    const line = 'héllo 🎉 wörld';
    const tokens: SyntaxToken[] = [{ content: line, color: '#1' }];
    const merged = mergeSpans(
      tokens,
      [{ value: 'héllo ' }, { value: '🎉 wörld', added: true }],
      line
    );
    expect(text(merged)).toBe(line);
  });

  /**
   * The rendered text comes from the line, never from the tokens.
   *
   * Tokens can lag the text they describe by a keystroke, and reading the
   * output out of them then drops the character just typed — measured at
   * exactly one lost character for a one-character edit. Styling may be wrong
   * for a frame; the text may not.
   */
  it('renders the whole line when the tokens lag behind it', () => {
    const line = 'const abc = 1;';
    // Tokens from one keystroke ago, when the line read "const ab = 1;".
    const stale: SyntaxToken[] = [
      { content: 'const ', color: '#f00' },
      { content: 'ab = 1;', color: '#0f0' },
    ];
    const segments = [{ value: 'const ' }, { value: 'abc', added: true }, { value: ' = 1;' }];

    expect(text(mergeSpans(stale, segments, line))).toBe(line);
    // Same when there is no word diff to walk alongside.
    expect(text(mergeSpans(stale, undefined, line))).toBe(line);
  });

  it('renders the whole line when the tokens overrun it', () => {
    const line = 'const ab = 1;';
    const stale: SyntaxToken[] = [{ content: 'const abcdef = 1;', color: '#f00' }];
    expect(text(mergeSpans(stale, undefined, line))).toBe(line);
  });
});
