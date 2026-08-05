import { describe, expect, it } from 'vitest';

import { decodeSharePayload, encodeSharePayload } from './share-encoding';

describe('share encoding', () => {
  it('round-trips ASCII', () => {
    const payload = { left: 'const a = 1;', right: 'const a = 2;' };
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  // Plain btoa throws InvalidCharacterError on anything outside Latin-1, which
  // is what the original implementation used.
  it('round-trips emoji, accents and CJK', () => {
    const payload = {
      left: 'café ☕ 日本語 🎉',
      right: 'café ☕ 中文 🎊',
      syntax: 'text',
      mode: 'split',
    };
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  it('produces URL-safe output needing no further escaping', () => {
    // Repeated to make the +, / and = of standard base64 overwhelmingly likely.
    for (let i = 0; i < 200; i += 1) {
      const encoded = encodeSharePayload({ left: `line ${i} ~ ?&=#`, right: `${i}${i}${i}` });
      expect(encoded).not.toMatch(/[+/=]/);
      expect(encodeURIComponent(encoded)).toBe(encoded);
    }
  });

  it('still decodes links made by the previous plain-base64 encoder', () => {
    const payload = { left: 'a', right: 'b' };
    const legacy = btoa(JSON.stringify(payload));
    expect(decodeSharePayload(legacy)).toEqual(payload);
  });

  it('throws on malformed input rather than returning a partial object', () => {
    expect(() => decodeSharePayload('!!!not-base64!!!')).toThrow();
  });
});

describe('compression', () => {
  it('compresses repetitive source far below the raw JSON size', () => {
    const left = Array.from({ length: 400 }, (_, i) => `const value${i} = ${i};`).join('\n');
    const payload = { left, right: left.replace('value7 =', 'value7 = /* changed */') };

    const raw = JSON.stringify(payload).length;
    const encoded = encodeSharePayload(payload).length;

    expect(encoded).toBeLessThan(raw / 3);
    expect(decodeSharePayload(encodeSharePayload(payload))).toEqual(payload);
  });

  it('keeps compressed output URL-safe', () => {
    for (let i = 0; i < 50; i += 1) {
      const encoded = encodeSharePayload({ left: `x${i} ?&=#/+ é☕`, right: `y${i}` });
      expect(encodeURIComponent(encoded)).toBe(encoded);
    }
  });
});

describe('query-string safety', () => {
  // URLSearchParams decodes '+' as a space. lz-string's URI-safe alphabet
  // contains '+', so encoding it away is what keeps round-tripping honest.
  it('survives a real URLSearchParams round trip', () => {
    const payload = {
      left: Array.from({ length: 60 }, (_, i) => `line ${i} with some text`).join('\n'),
      right: Array.from({ length: 60 }, (_, i) => `line ${i} with other text`).join('\n'),
    };
    const url = new URL(`https://diffit.tools/diff?data=${encodeSharePayload(payload)}`);
    const readBack = new URLSearchParams(url.search).get('data');

    expect(readBack).not.toBeNull();
    expect(decodeSharePayload(readBack as string)).toEqual(payload);
  });

  it('never emits a plus sign', () => {
    for (let i = 0; i < 200; i += 1) {
      const encoded = encodeSharePayload({ left: `payload ${i} ${'z'.repeat(i)}`, right: `${i}` });
      expect(encoded).not.toContain('+');
    }
  });
});

describe('the oldest format, whose payloads contain "+"', () => {
  /** Exactly what the original encoder did: `btoa(JSON.stringify(data))`. */
  const originalEncoder = (data: unknown) => btoa(JSON.stringify(data));

  it('survives the query string turning its "+" into spaces', () => {
    // Search until the base64 actually contains a '+', so the test is
    // exercising the real hazard rather than asserting on a lucky string.
    let payload = '';
    let data: { left: string; right: string } | undefined;
    for (let i = 0; i < 500 && !payload.includes('+'); i += 1) {
      data = { left: `alpha ${i}`, right: `beta ${'x'.repeat(i % 17)}~${i}` };
      payload = originalEncoder(data);
    }
    expect(payload).toContain('+');

    // Put it through a real query string, which is what mangles it.
    const returned = new URLSearchParams(`data=${payload}`).get('data');
    expect(returned).not.toBeNull();
    expect(returned).toContain(' ');
    expect(returned).not.toContain('+');

    expect(decodeSharePayload(returned as string)).toEqual(data);
  });

  it('still decodes when no "+" was involved', () => {
    const data = { left: 'a', right: 'b' };
    expect(decodeSharePayload(originalEncoder(data))).toEqual(data);
  });
});

describe('the oldest format, which is Latin-1 rather than UTF-8', () => {
  it('preserves accented text instead of replacing it with U+FFFD', () => {
    // `btoa` accepts anything up to U+00FF and throws above it, so the oldest
    // format can only ever have carried Latin-1 — which is exactly what makes
    // reading it back as Latin-1 correct rather than a guess.
    const data = { left: 'café ñ', right: 'naïve résumé' };
    const payload = btoa(JSON.stringify(data));

    // The hazard is silent: a lenient UTF-8 decode produces valid JSON, so
    // nothing throws and the panes are simply wrong.
    const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));
    const lenient = JSON.parse(new TextDecoder().decode(bytes));
    expect(lenient.left).toContain('�');

    expect(decodeSharePayload(payload)).toEqual(data);
  });

  it('does not misread the UTF-8 format as Latin-1', () => {
    // Emoji and CJK are the case the middle format existed to fix; they must
    // keep decoding as UTF-8 rather than falling into the Latin-1 branch.
    const data = { left: 'héllo 🎉 世界', right: 'ok' };
    const utf8 = new TextEncoder().encode(JSON.stringify(data));
    const base64url = btoa(String.fromCharCode(...utf8))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    expect(decodeSharePayload(base64url)).toEqual(data);
  });
});
