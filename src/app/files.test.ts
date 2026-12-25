import { describe, expect, it } from 'vitest';
import { decodeText, normalizeLineEndings, rawTexts, sourceDifferences } from './files.ts';

describe('decodeText', () => {
  it('reads UTF-8, with or without a byte order mark', () => {
    expect(decodeText(new TextEncoder().encode('é ☕'))).toEqual({
      text: 'é ☕',
      encoding: 'UTF-8',
    });
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toEqual({
      text: 'a',
      encoding: 'UTF-8 with BOM',
    });
  });

  it('reads the UTF-16 that Windows tools write', () => {
    const little = decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0, 0x0a, 0]));
    expect(little).toEqual({ text: 'a\n', encoding: 'UTF-16 LE' });
    const big = decodeText(new Uint8Array([0xfe, 0xff, 0, 0x61]));
    expect(big).toEqual({ text: 'a', encoding: 'UTF-16 BE' });
  });

  it('falls back to Windows-1252 when the bytes are not UTF-8', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toEqual({
      text: 'café',
      encoding: 'Windows-1252',
    });
  });

  it('refuses binary data', () => {
    expect(decodeText(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBeNull();
    expect(decodeText(new TextEncoder().encode('%PDF-1.4\n1 0 obj'))).toBeNull();
  });
});

describe('rawTexts', () => {
  const texts = { a: 'x\n', b: 'y\n' };

  it('puts back what the files used', () => {
    const windows = { lineEnding: 'CRLF', encoding: 'UTF-8 with BOM' } as const;
    const unix = { lineEnding: 'LF', encoding: 'UTF-8' } as const;
    expect(rawTexts(texts, { a: windows, b: unix })).toEqual({ a: '\uFEFFx\r\n', b: 'y\n' });
    // What was pasted is meant for the file beside it.
    expect(rawTexts(texts, { a: windows, b: {} })).toEqual({ a: '\uFEFFx\r\n', b: '\uFEFFy\r\n' });
    expect(rawTexts({ a: 'x', b: '' }, { a: windows, b: {} }).b).toBe('');
  });

  it('refuses what git could not apply', () => {
    const name = 'a.txt';
    expect(() => rawTexts(texts, { a: {}, b: { name, lineEnding: 'mixed' } })).toThrow(
      /a.txt mixes/,
    );
    for (const encoding of ['Windows-1252', 'UTF-16 LE'] as const)
      expect(() => rawTexts(texts, { a: { name, encoding }, b: {} })).toThrow(/not UTF-8/);
  });
});

it('names what differs besides the text, if both sides are files', () => {
  const [bom, plain] = [{ encoding: 'UTF-8 with BOM' }, { encoding: 'UTF-8' }] as const;
  expect(sourceDifferences(bom, plain)).toEqual(['the encoding']);
  expect(sourceDifferences(bom, {})).toEqual([]);
  expect(sourceDifferences({ ...bom, lineEnding: 'LF' }, { ...plain, lineEnding: 'CRLF' })).toEqual(
    ['the encoding', 'the line endings'],
  );
});

it('normalizes line endings and reports what they were', () => {
  expect(normalizeLineEndings('a\nb')).toEqual({ text: 'a\nb', lineEnding: 'LF' });
  expect(normalizeLineEndings('a\r\nb\r\n')).toEqual({ text: 'a\nb\n', lineEnding: 'CRLF' });
  expect(normalizeLineEndings('a\r\nb\n')).toEqual({ text: 'a\nb\n', lineEnding: 'mixed' });
  expect(normalizeLineEndings('a\rb')).toEqual({ text: 'a\nb', lineEnding: 'mixed' });
});
