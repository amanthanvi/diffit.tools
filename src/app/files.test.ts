import { describe, expect, it } from 'vitest';
import { decodeText, normalizeLineEndings } from './files.ts';

describe('decodeText', () => {
  it('reads UTF-8, with or without a byte order mark', () => {
    expect(decodeText(new TextEncoder().encode('é ☕'))).toBe('é ☕');
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe('a');
  });

  it('reads the UTF-16 that Windows tools write', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0, 0x0a, 0]))).toBe('a\n');
    expect(decodeText(new Uint8Array([0xfe, 0xff, 0, 0x61]))).toBe('a');
  });

  it('falls back to Windows-1252 when the bytes are not UTF-8', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });

  it('refuses binary data', () => {
    expect(decodeText(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBeNull();
  });
});

it('normalizes line endings and reports what they were', () => {
  expect(normalizeLineEndings('a\nb')).toEqual({ text: 'a\nb', lineEnding: 'LF' });
  expect(normalizeLineEndings('a\r\nb\r\n')).toEqual({ text: 'a\nb\n', lineEnding: 'CRLF' });
  expect(normalizeLineEndings('a\r\nb\n')).toEqual({ text: 'a\nb\n', lineEnding: 'mixed' });
  expect(normalizeLineEndings('a\rb')).toEqual({ text: 'a\nb', lineEnding: 'mixed' });
});
