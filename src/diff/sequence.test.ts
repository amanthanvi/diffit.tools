import { describe, expect, it } from 'vitest';
import { diffSequences } from './sequence.ts';
import { random } from './testing.ts';

function lcsLength(a: Int32Array, b: Int32Array): number {
  let previous = new Int32Array(b.length + 1);
  for (const x of a) {
    const row = new Int32Array(b.length + 1);
    for (let j = 0; j < b.length; j++)
      row[j + 1] = x === b[j] ? previous[j] + 1 : Math.max(previous[j + 1], row[j]);
    previous = row;
  }
  return previous[b.length];
}

const kept = (values: Int32Array, changed: Uint8Array) =>
  Array.from(values).filter((_, i) => !changed[i]);

function pair(next: (below: number) => number, longest: number) {
  const alphabet = 1 + next(12);
  const make = () => Int32Array.from({ length: next(longest) }, () => next(alphabet));
  return [make(), make()] as const;
}

describe('diffSequences', () => {
  it('finds a shortest edit script', () => {
    const next = random(1);
    for (let round = 0; round < 4000; round++) {
      const [a, b] = pair(next, 28);
      const { a: removed, b: added } = diffSequences(a, b);
      const common = kept(a, removed);
      expect(kept(b, added)).toEqual(common);
      expect(common.length).toBe(lcsLength(a, b));
    }
  });

  it('keeps both sides consistent when it anchors on unique elements', () => {
    const next = random(2);
    for (let round = 0; round < 4000; round++) {
      const [a, b] = pair(next, 60);
      const { a: removed, b: added } = diffSequences(a, b, { anchors: true });
      expect(kept(b, added)).toEqual(kept(a, removed));
    }
  });

  it('stays correct past the cost limit', () => {
    const next = random(3);
    const make = () => Int32Array.from({ length: 6000 }, () => next(40));
    const a = make();
    const b = make();
    const { a: removed, b: added } = diffSequences(a, b);
    expect(kept(b, added)).toEqual(kept(a, removed));
  });

  it('stays fast on long sequences with nothing obvious to anchor on', () => {
    const next = random(4);
    const make = () => Int32Array.from({ length: 100_000 }, () => next(5000));
    const started = performance.now();
    diffSequences(make(), make(), { anchors: true });
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
