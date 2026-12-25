import { describe, expect, it } from 'vitest';
import { compareTexts } from './compare.ts';
import { toHtml } from './html.ts';

const html = (a: string, b: string, options = {}) =>
  toHtml(a, b, compareTexts(a, b, options), options);
const numbers = (text: string) =>
  [...text.matchAll(/<tr[^>]*><td>(\d*)<\/td><td>(\d*)<\/td>/g)].map((m) => [m[1], m[2]].join('/'));

describe('toHtml', () => {
  it('escapes the compared text and the file names', () => {
    const out = html('<script>alert(1)</script>', '"b" & c', { nameA: '<i>' });
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<i>');
    expect(out).toContain('&quot;b&quot; &amp; c');
  });

  it('numbers both sides and marks the changed words', () => {
    const out = html('a\nport 80\nc', 'a\nport 90\nnew\nc');
    expect(numbers(out)).toEqual(['1/1', '2/', '/2', '/3', '3/4']);
    expect(out).toContain('port <mark>80</mark>');
    expect(out).toContain('port <mark>90</mark>');
  });

  it('says so when it leaves differences out', () => {
    expect(html('a b', 'a  b', { ignoreWhitespace: true })).toContain(
      'No differences, ignoring whitespace',
    );
  });

  it('says how many unchanged lines it left out', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i}`);
    const out = html(lines.join('\n'), lines.with(25, 'x').join('\n'));
    expect(out).toContain('22 unchanged lines');
    expect(out).toContain('21 unchanged lines');
    expect(numbers(out)).toHaveLength(8);
  });

  it('numbers lines right between an ignored block and the next change', () => {
    const out = html('a\n\nb\nc\nold', 'a\nb\nc\nnew', { ignoreWhitespace: true });
    expect(numbers(out)).toEqual(['1/1', '3/2', '4/3', '5/', '/4']);
  });

  it('keeps numbering right after a block that was ignored', () => {
    const out = html('f(a, b)\nmid\nx', 'f(\na,\nb)\nmid\ny', { ignoreWhitespace: true });
    expect(numbers(out).slice(-2)).toEqual(['3/', '/5']);
  });
});
