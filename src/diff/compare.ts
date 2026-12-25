import { diffSequences } from './sequence.ts';
import { slideChanges } from './slide.ts';
import { type CompareOptions, tokenize } from './words.ts';

export type { CompareOptions } from './words.ts';

/**
 * Lines `[a0, a1)` on one side against `[b0, b1)` on the other, counted from
 * zero. An empty range is where the other side's lines would go.
 */
export interface LineRange {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

/** A run of lines that differs. */
export interface Block extends LineRange {
  /**
   * Lines that sit opposite each other, in order. `similar` rows are two
   * versions of one line and get word marks. The others only share a row
   * because putting them side by side takes less space.
   */
  rows: Row[];
  /** Differs only in ways the options ignore, such as where a line breaks. */
  ignored: boolean;
}

/**
 * The line of the original beside an unmarked line of the changed text, if there
 * is one. `next` is the index of the first block that ends after the line.
 */
export function lineInOriginal(blocks: Block[], next: number, line: number): number | undefined {
  const block = blocks[next];
  // An ignored block can have more lines on one side than on the other.
  if (block && block.b0 <= line) return block.rows.find(({ b }) => b === line)?.a;
  const previous = blocks[next - 1];
  return line + (previous ? previous.a1 - previous.b1 : 0);
}

export interface Row {
  a: number;
  b: number;
  similar: boolean;
}

export interface Comparison {
  blocks: Block[];
  linesA: number;
  linesB: number;
  /** Totals over the blocks that are not ignored. */
  removed: number;
  added: number;
}

/** Below this, two lines are different lines, not versions of one line. */
const SIMILAR = 0.3;

/** Line pairs scored per comparison before falling back to pairing by position. */
const PAIRING_BUDGET = 400_000;

export function compareTexts(a: string, b: string, options: CompareOptions = {}): Comparison {
  const linesA = a.split('\n');
  const linesB = b.split('\n');
  const comparison: Comparison = {
    blocks: [],
    linesA: linesA.length,
    linesB: linesB.length,
    removed: 0,
    added: 0,
  };
  const budget = { left: PAIRING_BUDGET };
  for (const range of changedRanges(linesA, linesB, options)) {
    const { a0, a1, b0, b1 } = range;
    const removed = linesA.slice(a0, a1);
    const added = linesB.slice(b0, b1);
    const ignored = Boolean(options.ignoreWhitespace) && sameInk(removed, added, options);
    comparison.blocks.push({
      ...range,
      rows: pairLines(removed, added, a0, b0, budget),
      ignored,
    });
    if (!ignored) {
      comparison.removed += a1 - a0;
      comparison.added += b1 - b0;
    }
  }
  return comparison;
}

/** The runs of lines without a counterpart, in order. */
export function changedRanges(
  linesA: string[],
  linesB: string[],
  options: CompareOptions = {},
): LineRange[] {
  const [idsA, idsB] = intern(linesA, linesB, options);
  const changed = diffSequences(idsA, idsB, { anchors: true });
  slideChanges(idsA, linesA, changed.a, changed.b);
  slideChanges(idsB, linesB, changed.b, changed.a);

  const ranges: LineRange[] = [];
  let i = 0;
  let j = 0;
  while (i < linesA.length || j < linesB.length) {
    const a0 = i;
    const b0 = j;
    while (i < linesA.length && changed.a[i]) i++;
    while (j < linesB.length && changed.b[j]) j++;
    if (i > a0 || j > b0) ranges.push({ a0, a1: i, b0, b1: j });
    i++;
    j++;
  }
  return ranges;
}

/** Give equal lines equal numbers, where "equal" depends on the options. */
function intern(
  linesA: string[],
  linesB: string[],
  { ignoreCase, ignoreWhitespace }: CompareOptions,
): [Int32Array, Int32Array] {
  const ids = new Map<string, number>();
  const idOf = (line: string) => {
    let key = ignoreWhitespace ? line.replace(/\s+/g, '') : line;
    if (ignoreCase) key = key.toLowerCase();
    const id = ids.get(key) ?? ids.size;
    ids.set(key, id);
    return id;
  };
  return [Int32Array.from(linesA, idOf), Int32Array.from(linesB, idOf)];
}

/** Whether two runs of lines hold the same characters once spacing is gone. */
function sameInk(a: string[], b: string[], { ignoreCase }: CompareOptions): boolean {
  const strip = (lines: string[]) => {
    const text = lines.join('').replace(/\s+/g, '');
    return ignoreCase ? text.toLowerCase() : text;
  };
  return strip(a) === strip(b);
}

/**
 * Decide which removed line faces which added line.
 *
 * Pairing the first with the first and so on breaks as soon as a line is
 * inserted above an edited one. This finds the order-preserving pairing with
 * the most text in common instead.
 */
function pairLines(
  removed: string[],
  added: string[],
  a0: number,
  b0: number,
  budget: { left: number },
): Row[] {
  const m = removed.length;
  const n = added.length;
  if (m === 0 || n === 0) return [];

  const rows: Row[] = [];
  const fillTo = (a: number, b: number, fromA: number, fromB: number) => {
    const shared = Math.min(a - fromA, b - fromB);
    for (let k = 0; k < shared; k++) {
      rows.push({ a: a0 + fromA + k, b: b0 + fromB + k, similar: false });
    }
  };

  if (m * n > budget.left) {
    fillTo(m, n, 0, 0);
    // Equally long runs are most often the same lines edited in place.
    if (m === n) {
      for (const [k, row] of rows.entries())
        row.similar = similarity(removed[k], added[k]) >= SIMILAR;
    }
    return rows;
  }
  budget.left -= m * n;

  const bagsA = removed.map(bag);
  const bagsB = added.map(bag);
  const width = n + 1;
  const best = new Float64Array((m + 1) * width);
  const taken = new Uint8Array(m * n);
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const score = overlap(bagsA[i], bagsB[j]);
      const skip = Math.max(best[(i + 1) * width + j], best[i * width + j + 1]);
      const take = score >= SIMILAR ? score + best[(i + 1) * width + j + 1] : -1;
      if (take >= skip) taken[i * n + j] = 1;
      best[i * width + j] = Math.max(take, skip);
    }
  }

  let i = 0;
  let j = 0;
  let fromA = 0;
  let fromB = 0;
  while (i < m && j < n) {
    if (taken[i * n + j]) {
      fillTo(i, j, fromA, fromB);
      rows.push({ a: a0 + i, b: b0 + j, similar: true });
      fromA = ++i;
      fromB = ++j;
    } else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i++;
    else j++;
  }
  fillTo(m, n, fromA, fromB);
  return rows;
}

interface Bag {
  words: string[];
  weight: number;
}

/** The words of a line, sorted, so that two bags can be merged in one pass. */
function bag(line: string): Bag {
  const words = tokenize(line.length > 2000 ? line.slice(0, 2000) : line.toLowerCase()).filter(
    (word) => word.trim() !== '',
  );
  words.sort();
  return { words, weight: words.reduce((sum, word) => sum + word.length, 0) };
}

/** Shared characters as a fraction of all characters, from 0 to 1. */
function overlap(a: Bag, b: Bag): number {
  if (a.weight === 0 || b.weight === 0) return a.weight === b.weight ? 1 : 0;
  // The best case is that the shorter line is contained in the longer one.
  if ((2 * Math.min(a.weight, b.weight)) / (a.weight + b.weight) < SIMILAR) return 0;
  let shared = 0;
  let i = 0;
  let j = 0;
  while (i < a.words.length && j < b.words.length) {
    if (a.words[i] === b.words[j]) {
      shared += a.words[i].length;
      i++;
      j++;
    } else if (a.words[i] < b.words[j]) i++;
    else j++;
  }
  return (2 * shared) / (a.weight + b.weight);
}

function similarity(a: string, b: string): number {
  return overlap(bag(a), bag(b));
}
