import { describe, expect, it } from 'vitest';

import { computeDiff, type DiffChange } from './diff-engine';
import { buildRows, changeAnchors } from './diff-rows';

const doc = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`).join('\n');

describe('buildRows', () => {
  it('collapses the unchanged region between two hunks into one gap row', () => {
    const left = doc(100);
    const right = left.replace('line 10', 'A').replace('line 90', 'B');
    const rows = buildRows(computeDiff(left, right, { contextLines: 3 }), new Set());

    const gaps = rows.filter((r) => r.kind === 'gap');
    // head gap, middle gap, tail gap
    expect(gaps.length).toBe(3);
    expect(gaps.every((g) => g.kind === 'gap' && g.count > 0)).toBe(true);
  });

  it('accounts for every line exactly once across rows and gaps', () => {
    const left = doc(100);
    const right = left.replace('line 10', 'A').replace('line 90', 'B');
    const result = computeDiff(left, right, { contextLines: 3 });
    const rows = buildRows(result, new Set());

    const shown = rows.filter((r) => r.kind === 'line').length;
    const hidden = rows.reduce((n, r) => (r.kind === 'gap' ? n + r.count : n), 0);
    expect(shown + hidden).toBe(result.changes.length);
  });

  it('expands a gap in place when its key is in the expanded set', () => {
    const left = doc(100);
    const right = left.replace('line 10', 'A').replace('line 90', 'B');
    const result = computeDiff(left, right, { contextLines: 3 });

    const collapsed = buildRows(result, new Set());
    const gap = collapsed.find((r) => r.kind === 'gap');
    if (gap?.kind !== 'gap') throw new Error('expected a gap');

    const expanded = buildRows(result, new Set([gap.key]));
    expect(expanded.filter((r) => r.kind === 'line').length).toBe(
      collapsed.filter((r) => r.kind === 'line').length + gap.count
    );
  });

  it('shows every line and no gaps when the documents are identical', () => {
    const result = computeDiff(doc(20), doc(20));
    const rows = buildRows(result, new Set());
    expect(rows.every((r) => r.kind === 'line')).toBe(true);
    expect(rows.length).toBe(result.changes.length);
  });

  it('emits no gap when the whole document is one hunk', () => {
    const result = computeDiff('a\nb\nc', 'x\ny\nz');
    expect(buildRows(result, new Set()).some((r) => r.kind === 'gap')).toBe(false);
  });

  it('gives an unchanged line both sides and a changed line only its own', () => {
    const rows = buildRows(computeDiff('a\nb', 'a\nB'), new Set());
    const lines = rows.filter((r) => r.kind === 'line');

    expect(lines[0]).toMatchObject({ left: { type: 'unchanged' }, right: { type: 'unchanged' } });
    expect(lines[1].kind === 'line' && lines[1].right).toBeUndefined();
    expect(lines[2].kind === 'line' && lines[2].left).toBeUndefined();
  });
});

describe('buildRows with pairSides', () => {
  it('puts a deletion and its replacement on one row', () => {
    const result = computeDiff('a\nb\nc', 'a\nB\nc');
    const unpaired = buildRows(result, new Set());
    const paired = buildRows(result, new Set(), { pairSides: true });

    // One row saved: the deletion and the insertion now share a row.
    expect(paired.length).toBe(unpaired.length - 1);

    const changed = paired.find((r) => r.kind === 'line' && r.left?.type === 'removed');
    expect(changed).toMatchObject({ left: { content: 'b' }, right: { content: 'B' } });
  });

  it('pairs the Nth deletion with the Nth insertion', () => {
    const rows = buildRows(computeDiff('a\nb\nc', 'A\nB\nC'), new Set(), { pairSides: true });
    const pairs = rows
      .filter((r) => r.kind === 'line' && r.left?.type === 'removed')
      .map((r) => (r.kind === 'line' ? [r.left?.content, r.right?.content] : []));

    expect(pairs).toEqual([
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
    ]);
  });

  it('leaves surplus lines unpaired when the runs are uneven', () => {
    // Two lines become four: two pairs, then two insertions with no
    // counterpart. Those must not borrow a left side from anywhere.
    const rows = buildRows(computeDiff('a\nb', 'A\nB\nC\nD'), new Set(), { pairSides: true });
    const lines = rows.filter((r) => r.kind === 'line');

    expect(lines.filter((r) => r.kind === 'line' && r.left && r.right)).toHaveLength(2);
    expect(lines.filter((r) => r.kind === 'line' && !r.left && r.right)).toHaveLength(2);
  });

  it('never loses or duplicates a line', () => {
    const left = doc(60);
    const right = left.replace('line 10', 'A').replace('line 40', 'B\nextra');
    const result = computeDiff(left, right, { contextLines: 3 });
    const rows = buildRows(result, new Set(), { pairSides: true });

    const seen = new Set<DiffChange>();
    for (const row of rows) {
      if (row.kind !== 'line') continue;
      if (row.left) seen.add(row.left);
      if (row.right) seen.add(row.right);
    }
    const hidden = rows.reduce((n, r) => (r.kind === 'gap' ? n + r.count : n), 0);

    expect(seen.size + hidden).toBe(result.changes.length);
  });

  it('gives every row a unique key', () => {
    const left = doc(60);
    const right = left.replace('line 10', 'A').replace('line 40', 'B');
    const rows = buildRows(computeDiff(left, right), new Set(), { pairSides: true });

    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
});

describe('changeAnchors', () => {
  it('returns one anchor per contiguous change block, not per changed line', () => {
    const left = doc(100);
    const right = left.replace('line 10', 'A').replace('line 11', 'B').replace('line 90', 'C');
    const rows = buildRows(computeDiff(left, right, { contextLines: 3 }), new Set());

    // Two edited regions; each contributes one removed run and one added run.
    expect(changeAnchors(rows).length).toBeGreaterThanOrEqual(2);
    expect(changeAnchors(rows).length).toBeLessThanOrEqual(4);
  });

  it('returns nothing when there are no changes', () => {
    const rows = buildRows(computeDiff(doc(10), doc(10)), new Set());
    expect(changeAnchors(rows)).toEqual([]);
  });
});
