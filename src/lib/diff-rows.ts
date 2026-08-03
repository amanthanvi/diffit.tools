import type { DiffChange, DiffResult } from './diff-engine';

/**
 * A single rendered row: either one line of the diff, or a collapsed run of
 * unchanged lines between two hunks.
 */
export type DiffRow =
  | { kind: 'line'; change: DiffChange; key: string }
  | { kind: 'gap'; count: number; startIndex: number; endIndex: number; key: string };

/**
 * Flatten a diff into rows, collapsing the unchanged regions between hunks.
 *
 * The engine returns hunks that index into the complete change list, so a gap
 * is just the slice between one hunk's end and the next one's start — no
 * derivation from line numbers, and expanding is a slice rather than a
 * recompute.
 */
export function buildRows(result: DiffResult, expanded: ReadonlySet<string>): DiffRow[] {
  const rows: DiffRow[] = [];
  const { changes, hunks } = result;

  if (hunks.length === 0) {
    // No changes: show everything rather than an empty pane.
    return changes.map((change, i) => ({ kind: 'line', change, key: `l${i}` }));
  }

  const pushGap = (startIndex: number, endIndex: number) => {
    const count = endIndex - startIndex;
    if (count <= 0) return;
    const key = `g${startIndex}-${endIndex}`;
    if (expanded.has(key)) {
      for (let i = startIndex; i < endIndex; i += 1) {
        rows.push({ kind: 'line', change: changes[i], key: `l${i}` });
      }
    } else {
      rows.push({ kind: 'gap', count, startIndex, endIndex, key });
    }
  };

  pushGap(0, hunks[0].startIndex);

  hunks.forEach((hunk, h) => {
    for (let i = hunk.startIndex; i < hunk.endIndex; i += 1) {
      rows.push({ kind: 'line', change: changes[i], key: `l${i}` });
    }
    const next = hunks[h + 1];
    pushGap(hunk.endIndex, next ? next.startIndex : changes.length);
  });

  return rows;
}

/** Row indices that start a change block, for prev/next navigation. */
export function changeAnchors(rows: DiffRow[]): number[] {
  const anchors: number[] = [];
  let inRun = false;

  rows.forEach((row, i) => {
    const isChange = row.kind === 'line' && row.change.type !== 'unchanged';
    if (isChange && !inRun) anchors.push(i);
    inRun = isChange;
  });

  return anchors;
}
