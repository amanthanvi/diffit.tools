import { RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';
import type { Block } from '../diff/compare.ts';
import { blockIndexAt, type Shown } from './changes.ts';
import { EPSILON, type Kind, Spacer } from './spacer.ts';

/**
 * Keeps matching lines of the two editors at the same height.
 *
 * Both editors sit in one scrolling element, so they can't drift apart while
 * scrolling. What differs is the height of their lines: one side has lines the
 * other lacks, and a long line can wrap on one side only. The shorter side gets
 * an empty spacer wherever that happens.
 */

export const setSpacers = StateEffect.define<DecorationSet>();

export const spacerField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(spacers, tr) {
    for (const effect of tr.effects) if (effect.is(setSpacers)) return effect.value;
    return spacers.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Walks one editor from top to bottom, comparing old spacers with new ones. */
class Walk {
  private readonly view: EditorView;
  private readonly old;
  private readonly builder = new RangeSetBuilder<Decoration>();
  private oldTotal = 0;
  private newTotal = 0;
  private count = 0;

  constructor(view: EditorView) {
    this.view = view;
    this.old = view.state.field(spacerField).iter();
  }

  private position(line: number): number {
    const { doc } = this.view.state;
    return line < doc.lines ? doc.line(line + 1).from : doc.length;
  }

  /** Where the top of `line` will be, given the spacers added so far. */
  top(line: number): number {
    const { doc } = this.view.state;
    const atEnd = line >= doc.lines;
    const position = this.position(line);
    while (this.old.value && (atEnd || this.old.from < position)) {
      this.oldTotal += (this.old.value.spec.widget as Spacer).height;
      this.old.next();
    }
    const block = this.view.lineBlockAt(position);
    return (atEnd ? block.bottom : block.top) - this.oldTotal + this.newTotal;
  }

  add(line: number, height: number, kind: Kind): void {
    const position = this.position(line);
    const side = line < this.view.state.doc.lines ? -1 : 1;
    const widget = new Spacer(height, kind);
    this.builder.add(position, position, Decoration.widget({ widget, block: true, side }));
    this.newTotal += height;
    this.count++;
  }

  /** Apply the new spacers, unless they are the ones already there. */
  finish(): boolean {
    const spacers = this.builder.finish();
    const before = this.view.state.field(spacerField);
    if (this.count === before.size) {
      const x = before.iter();
      const y = spacers.iter();
      while (x.value && y.value && x.from === y.from && x.value.eq(y.value)) {
        x.next();
        y.next();
      }
      if (!x.value && !y.value) return false;
    }
    this.view.dispatch({ effects: setSpacers.of(spacers) });
    return true;
  }
}

/** Lines to look at beyond the visible ones. */
const MARGIN = 20;

/**
 * Off-screen changes to line up in one pass. With more of them than this, some
 * are skipped until they come near. The next one that isn't makes up for the
 * difference, so what is on screen is always level.
 */
const FAR_LIMIT = 400;

/** Returns whether anything moved. */
export function alignEditors(a: EditorView, b: EditorView, shown: Shown | null): boolean {
  const walkA = new Walk(a);
  const walkB = new Walk(b);
  if (!shown) return [walkA.finish(), walkB.finish()].some(Boolean);

  const sync = (lineA: number, lineB: number, kind: Kind) => {
    const gap = walkA.top(lineA) - walkB.top(lineB);
    if (gap < -EPSILON) walkA.add(lineA, -gap, kind);
    else if (gap > EPSILON) walkB.add(lineB, gap, kind);
  };

  const { blocks, linesA, linesB } = shown.comparison;
  const near = visibleLines(a, b);
  // Lines that count as equal can still wrap differently once their spacing is
  // allowed to differ, so then every visible line is checked.
  const inexact = Boolean(shown.options.ignoreCase || shown.options.ignoreWhitespace);

  let endA = 0;
  let endB = 0;
  /** Whether the two sides are known to be level after the last change. */
  let level = true;
  const syncUnchanged = (untilA: number) => {
    // Heights above the visible part are partly estimates, so start level.
    const start = Math.max(near.a0, near.b0 - endB + endA);
    const first = Math.max(endA, start);
    const last = Math.min(untilA - 1, inexact ? near.a1 : start);
    for (let line = first; line <= last; line++) sync(line, line - endA + endB, 'pad');
    if (first <= last) level = true;
  };

  const stride = Math.ceil(blocks.length / FAR_LIMIT);
  for (const [index, block] of blocks.entries()) {
    syncUnchanged(block.a0);
    if (isNear(block, near)) {
      if (!level) sync(block.a0, block.b0, 'absent');
      let nextA = block.a0;
      let nextB = block.b0;
      for (const row of block.rows) {
        if (row.a !== nextA || row.b !== nextB) sync(row.a, row.b, 'absent');
        nextA = row.a + 1;
        nextB = row.b + 1;
        // A line that wraps on one side is evened out right below itself.
        sync(nextA, nextB, 'pad');
      }
      if (block.a1 !== nextA || block.b1 !== nextB) sync(block.a1, block.b1, 'absent');
      level = true;
    } else {
      level = index % stride === 0;
      if (level) sync(block.a1, block.b1, 'absent');
    }
    endA = block.a1;
    endB = block.b1;
  }
  syncUnchanged(linesA);
  sync(linesA, linesB, 'pad');
  return [walkA.finish(), walkB.finish()].some(Boolean);
}

interface Near {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

function visibleLines(a: EditorView, b: EditorView): Near {
  const range = ({ state: { doc }, viewport }: EditorView) => [
    doc.lineAt(viewport.from).number - 1 - MARGIN,
    doc.lineAt(viewport.to).number + MARGIN,
  ];
  const [a0, a1] = range(a);
  const [b0, b1] = range(b);
  return { a0, a1, b0, b1 };
}

const isNear = (block: Block, near: Near) =>
  (block.a1 >= near.a0 && block.a0 <= near.a1) || (block.b1 >= near.b0 && block.b0 <= near.b1);

/** The line of one side that faces `line` of the other, for unchanged lines. */
export function facing(blocks: Block[], line: number, from: 'a' | 'b'): number {
  const previous = blocks[blockIndexAt(blocks, line, from) - 1];
  if (!previous) return line;
  return from === 'a' ? line - previous.a1 + previous.b1 : line - previous.b1 + previous.a1;
}
