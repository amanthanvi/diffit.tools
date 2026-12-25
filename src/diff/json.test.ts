import { describe, expect, it } from 'vitest';
import { formatJson } from './json.ts';

describe('formatJson', () => {
  it('lays out objects and arrays like JSON.stringify does', () => {
    const value = {
      a: 1,
      b: [1, { c: null }, [], {}, [[2]]],
      'd:,{': 'x "y" \\ {z}',
      e: { f: true },
    };
    expect(formatJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
    expect(formatJson(JSON.stringify(value, null, 4))).toBe(JSON.stringify(value, null, 2));
  });

  it('keeps numbers, escapes and duplicate keys exactly as written', () => {
    expect(formatJson('{"id":12345678901234567890,"n":1.0,"s":"\\u00e9","n":2}')).toBe(
      '{\n  "id": 12345678901234567890,\n  "n": 1.0,\n  "s": "\\u00e9",\n  "n": 2\n}',
    );
  });

  it('keeps a final newline', () => {
    expect(formatJson('[1]\n')).toBe('[\n  1\n]\n');
  });

  it('refuses anything that is not a JSON object or array', () => {
    for (const text of ['', '12', 'hello', '{a: 1}', '{"a": 1,}', '[1'])
      expect(formatJson(text)).toBeNull();
  });
});
