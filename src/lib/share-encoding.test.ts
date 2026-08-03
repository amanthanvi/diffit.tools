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
