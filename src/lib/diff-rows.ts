import type { DiffChange, DiffResult } from './diff-engine';

/**
 * A single rendered row: either one line of the diff, or a collapsed run of
 * unchanged lines between two hunks.
 *
 * A line row carries up to one change per side. An unchanged line has both. A
 * pure deletion has only `left`, a pure insertion only `right` — and in split
 * mode a deletion paired with its replacement has both, with differing types.
 */
export type DiffRow =
  | { kind: 'line'; left?: DiffChange; right?: DiffChange; key: string }
  | { kind: 'gap'; count: number; startIndex: number; endIndex: number; key: string };

export interface BuildRowsOptions {
  /**
   * Put a removed line and the added line that replaced it on the same row.
   *
   * This is what makes a split view side-by-side. Without it every change costs
   * two rows — the deletion opposite an empty cell, then an empty cell opposite
   * the insertion — which is both twice as tall and harder to compare.
   * Meaningless in unified mode, where the two sides share one column.
   */
  pairSides?: boolean;
}

function lineRow(change: DiffChange, index: number): DiffRow {
  if (change.type === 'unchanged') {
    return { kind: 'line', left: change, right: change, key: `l${index}` };
  }
  return change.type === 'removed'
    ? { kind: 'line', left: change, key: `l${index}` }
    : { kind: 'line', right: change, key: `l${index}` };
}

/**
 * Flatten a diff into rows, collapsing the unchanged regions between hunks.
 *
 * The engine returns hunks that index into the complete change list, so a gap
 * is just the slice between one hunk's end and the next one's start — no
 * derivation from line numbers, and expanding is a slice rather than a
 * recompute.
 */
export function buildRows(
  result: DiffResult,
  expanded: ReadonlySet<string>,
  options: BuildRowsOptions = {}
): DiffRow[] {
  const rows: DiffRow[] = [];
  const { changes, hunks } = result;

  if (hunks.length === 0) {
    // No changes: show everything rather than an empty pane.
    return changes.map(lineRow);
  }

  const pushGap = (startIndex: number, endIndex: number) => {
    const count = endIndex - startIndex;
    if (count <= 0) return;
    const key = `g${startIndex}-${endIndex}`;
    if (expanded.has(key)) {
      for (let i = startIndex; i < endIndex; i += 1) rows.push(lineRow(changes[i], i));
    } else {
      rows.push({ kind: 'gap', count, startIndex, endIndex, key });
    }
  };

  pushGap(0, hunks[0].startIndex);

  hunks.forEach((hunk, h) => {
    for (let i = hunk.startIndex; i < hunk.endIndex; i += 1) rows.push(lineRow(changes[i], i));
    const next = hunks[h + 1];
    pushGap(hunk.endIndex, next ? next.startIndex : changes.length);
  });

  return options.pairSides ? pairSides(rows) : rows;
}

/**
 * Zip each run of deletions with the run of insertions that follows it.
 *
 * The Nth deletion pairs with the Nth insertion, which is the same pairing the
 * engine used to compute word-level segments — so the two halves of a row are
 * exactly the two lines whose intra-line highlighting describes each other.
 * An uneven run leaves the surplus lines unpaired, because they are genuine
 * insertions or deletions with no counterpart.
 */
function pairSides(rows: DiffRow[]): DiffRow[] {
  const out: DiffRow[] = [];
  let i = 0;

  while (i < rows.length) {
    const row = rows[i];
    if (row.kind !== 'line' || row.right || !row.left || row.left.type !== 'removed') {
      out.push(row);
      i += 1;
      continue;
    }

    const removed: DiffRow[] = [];
    while (i < rows.length) {
      const r = rows[i];
      if (r.kind !== 'line' || r.right || r.left?.type !== 'removed') break;
      removed.push(r);
      i += 1;
    }

    const added: DiffRow[] = [];
    while (i < rows.length) {
      const r = rows[i];
      if (r.kind !== 'line' || r.left || r.right?.type !== 'added') break;
      added.push(r);
      i += 1;
    }

    for (let p = 0; p < Math.max(removed.length, added.length); p += 1) {
      const left = removed[p];
      const right = added[p];
      out.push({
        kind: 'line',
        left: left?.kind === 'line' ? left.left : undefined,
        right: right?.kind === 'line' ? right.right : undefined,
        // Both keys, so a row is still uniquely identified after pairing.
        key: `${left?.key ?? ''}:${right?.key ?? ''}`,
      });
    }
  }

  return out;
}

/** A contiguous run of changed rows: the region a drafter would cloud. */
export interface ChangeBlock {
  /** First row index of the block. */
  start: number;
  /** One past the last row index. */
  end: number;
}

/**
 * Group the rendered rows into contiguous runs of change.
 *
 * These are the navigable units and the regions the viewer marks. They are
 * derived from rows rather than from `DiffResult.hunks` because a hunk carries
 * its context lines, and marking the context as changed would be a lie.
 */
export function changeBlocks(rows: DiffRow[]): ChangeBlock[] {
  const blocks: ChangeBlock[] = [];

  rows.forEach((row, i) => {
    const isChange =
      row.kind === 'line' && (row.left?.type === 'removed' || row.right?.type === 'added');
    if (!isChange) return;

    const previous = blocks[blocks.length - 1];
    if (previous && previous.end === i) previous.end = i + 1;
    else blocks.push({ start: i, end: i + 1 });
  });

  return blocks;
}

/** Row indices that start a change block, for prev/next navigation. */
export function changeAnchors(rows: DiffRow[]): number[] {
  return changeBlocks(rows).map((block) => block.start);
}
