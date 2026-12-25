import { describe, expect, it } from 'vitest';
import { type Comparison, compareTexts } from './compare.ts';
import { random } from './testing.ts';
import { compareWords } from './words.ts';

const text = (...lines: string[]) => lines.join('\n');
const shape = ({ blocks }: Comparison) => blocks.map((x) => [x.a0, x.a1, x.b0, x.b1]);
const pairs = ({ blocks }: Comparison) =>
  blocks.flatMap((x) => x.rows.filter((row) => row.similar).map((row) => [row.a, row.b]));

describe('compareTexts', () => {
  it('reports nothing for equal texts', () => {
    expect(compareTexts('a\nb', 'a\nb').blocks).toEqual([]);
  });

  it('reports a replaced line once, on both sides', () => {
    const result = compareTexts('a\nb\nc', 'a\nx\nc');
    expect(shape(result)).toEqual([[1, 2, 1, 2]]);
    expect([result.removed, result.added]).toEqual([1, 1]);
  });

  it('shows a trailing newline as the empty line an editor shows', () => {
    expect(shape(compareTexts('a', 'a\n'))).toEqual([[1, 1, 1, 2]]);
  });

  it('reconstructs both documents from its blocks', () => {
    const next = random(7);
    const words = ['', '  ', 'if (x) {', '}', 'return', 'foo(bar)', '\tbaz', 'the end'];
    const make = () => Array.from({ length: next(40) }, () => words[next(words.length)]).join('\n');
    for (let round = 0; round < 3000; round++) {
      const [a, b] = [make(), make()];
      const [linesA, linesB] = [a.split('\n'), b.split('\n')];
      const { blocks } = compareTexts(a, b);
      const rebuilt: string[] = [];
      let at = 0;
      for (const block of blocks) {
        rebuilt.push(...linesA.slice(at, block.a0), ...linesB.slice(block.b0, block.b1));
        at = block.a1;
        let previous = { a: block.a0 - 1, b: block.b0 - 1 };
        for (const row of block.rows) {
          expect(row.a > previous.a && row.b > previous.b).toBe(true);
          expect(row.a < block.a1 && row.b < block.b1).toBe(true);
          previous = row;
        }
      }
      rebuilt.push(...linesA.slice(at));
      expect(rebuilt.join('\n')).toBe(b);
    }
  });

  it('places an inserted function on its own boundaries', () => {
    const one = ['function one() {', '  return 1;', '}', ''];
    const two = ['function two() {', '  return 2;', '}', ''];
    const three = ['function three() {', '  return 3;', '}', ''];
    const result = compareTexts(text(...one, ...three), text(...one, ...two, ...three));
    expect(shape(result)).toEqual([[4, 4, 4, 8]]);
  });

  it('pairs an edited line with its new version, not with its neighbour', () => {
    const result = compareTexts(
      text('start', 'const port = 8080;', 'end'),
      text('start', '// Overridden in production.', 'const port = 9090;', 'end'),
    );
    expect(pairs(result)).toEqual([[1, 2]]);
  });
});

describe('ignoring whitespace', () => {
  const ignoreWhitespace = true;

  it('hides changes to indentation and spacing', () => {
    expect(compareTexts('if(x){\n\ty\n}', 'if (x) {\n  y\n}', { ignoreWhitespace }).blocks).toEqual(
      [],
    );
  });

  it('hides a line that was only rewrapped, but keeps its position', () => {
    const { blocks, added, removed } = compareTexts('f(a, b)\nz', 'f(\n  a,\n  b\n)\nz', {
      ignoreWhitespace,
    });
    expect(blocks).toMatchObject([{ a0: 0, a1: 1, b0: 0, b1: 4, ignored: true }]);
    expect([removed, added]).toEqual([0, 0]);
  });

  it('still reports a changed word', () => {
    const { blocks } = compareTexts('a  b', 'a c', { ignoreWhitespace });
    expect(blocks[0].ignored).toBe(false);
  });
});

it('ignores case only when asked', () => {
  expect(compareTexts('Hello', 'hello').blocks).toHaveLength(1);
  expect(compareTexts('Hello', 'hello', { ignoreCase: true }).blocks).toEqual([]);
});

describe('compareWords', () => {
  const marked = (a: string, b: string, options = {}) => {
    const spans = compareWords(a, b, options);
    return [spans.a.map(([x, y]) => a.slice(x, y)), spans.b.map(([x, y]) => b.slice(x, y))];
  };

  it('marks the words that changed and nothing else', () => {
    expect(marked('port: 8080 # dev', 'port: 9090 # dev')).toEqual([['8080'], ['9090']]);
  });

  it('marks one phrase instead of alternating words and spaces', () => {
    expect(marked('the quick brown fox', 'the slow red fox')).toEqual([
      ['quick brown'],
      ['slow red'],
    ]);
  });

  it('marks an added sentence from its own start', () => {
    expect(marked('Come early.', 'Come early. Bring a friend.')).toEqual([
      [],
      [' Bring a friend.'],
    ]);
  });

  it('marks whitespace when whitespace is what changed', () => {
    expect(marked('a b', 'a  b')).toEqual([[' '], ['  ']]);
    expect(marked('a b', 'a  b', { ignoreWhitespace: true })).toEqual([[], []]);
  });

  it('marks single characters in text without spaces', () => {
    expect(marked('今日は晴れです', '今日は雨です')).toEqual([['晴れ'], ['雨']]);
  });

  it('does not split an emoji in half', () => {
    expect(marked('ok 👍', 'ok 👎')).toEqual([['👍'], ['👎']]);
  });

  it('handles a very long line', () => {
    const long = 'x'.repeat(500_000);
    expect(marked(`${long}1${long}`, `${long}2${long}`)).toEqual([['1'], ['2']]);
  });
});
