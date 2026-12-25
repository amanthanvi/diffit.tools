import {
  type EditorState,
  Facet,
  type Line,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Text,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  GutterMarker,
  gutter,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import type { Block, Comparison, Row } from '../diff/compare.ts';
import { type CompareOptions, compareWords, type LineSpans, type Span } from '../diff/words.ts';

import { FoldWidget } from './folds.ts';
import { Spacer } from './spacer.ts';

export type Side = 'a' | 'b';

/**
 * The comparison both editors draw, with the very texts it was made from. An
 * editor can be ahead of it while a long comparison is running.
 */
export interface Shown {
  comparison: Comparison;
  options: CompareOptions;
  /** A state and not just a text, for the syntax colours of removed lines. */
  a: EditorState;
  b: Text;
  /** Word marks, worked out when a line first scrolls into view. */
  words: Map<number, LineSpans>;
}

export const setShown = StateEffect.define<Shown | null>();
export const setCurrent = StateEffect.define<Block | null>();

export const sideOf = Facet.define<Side, Side>({ combine: (sides) => sides[0] });

export const shownField = StateField.define<Shown | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setShown)) return effect.value;
    return value;
  },
});

/** The block that next and previous last went to. */
export const currentField = StateField.define<Block | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setCurrent)) return effect.value;
    return value;
  },
});

/** How many characters wide the line numbers of both texts are. */
export const digitsFor = (a: Text, b: Text) => String(Math.max(a.lines, b.lines, 10)).length;

const startOf = (block: Block, side: Side) => (side === 'a' ? block.a0 : block.b0);
const endOf = (block: Block, side: Side) => (side === 'a' ? block.a1 : block.b1);

/** Index of the first block that ends after `line`. */
export function blockIndexAt(blocks: Block[], line: number, side: Side): number {
  let low = 0;
  let high = blocks.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (endOf(blocks[mid], side) <= line) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** The block that contains `line`, unless its difference is being ignored. */
export function blockAt(shown: Shown | null, line: number, side: Side): Block | undefined {
  if (!shown) return undefined;
  const block = shown.comparison.blocks[blockIndexAt(shown.comparison.blocks, line, side)];
  return block && !block.ignored && startOf(block, side) <= line ? block : undefined;
}

/** The changed words of a line, or none if the line has no earlier version. */
export function wordsAt(shown: Shown, block: Block, line: number, side: Side): Span[] {
  const row = rowAt(block.rows, line, side);
  if (!row?.similar) return [];
  let spans = shown.words.get(row.a);
  if (!spans) {
    spans = compareWords(
      shown.a.doc.line(row.a + 1).text,
      shown.b.line(row.b + 1).text,
      shown.options,
    );
    shown.words.set(row.a, spans);
  }
  return spans[side];
}

function rowAt(rows: Row[], line: number, side: Side): Row | undefined {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (rows[mid][side] < line) low = mid + 1;
    else high = mid;
  }
  return rows[low]?.[side] === line ? rows[low] : undefined;
}

const lineStyle = {
  a: Decoration.line({ class: 'removed', attributes: { role: 'deletion' } }),
  b: Decoration.line({ class: 'added', attributes: { role: 'insertion' } }),
};
/** Spaces get a dot and tabs an arrow, but only where they are the difference. */
const wordStyles = (tagName: string) => ({
  text: Decoration.mark({ tagName, class: 'word' }),
  spaces: Decoration.mark({ tagName, class: 'word spaces' }),
  tab: Decoration.mark({ tagName, class: 'word tab' }),
});
const wordStyle = { a: wordStyles('del'), b: wordStyles('ins') };

function decorate(view: EditorView): DecorationSet {
  const { state } = view;
  const shown = state.field(shownField);
  const builder = new RangeSetBuilder<Decoration>();
  if (!shown) return builder.finish();
  const side = state.facet(sideOf);

  for (const { from, to } of view.visibleRanges) {
    for (let at = from; at <= to; ) {
      const line = state.doc.lineAt(at);
      const block = blockAt(shown, line.number - 1, side);
      if (block) {
        if (line.from >= from) builder.add(line.from, line.from, lineStyle[side]);
        for (const [start, end] of wordsAt(shown, block, line.number - 1, side)) {
          if (line.from + end < from || line.from + start > to) continue;
          const text = line.text.slice(start, end);
          if (text.trim() !== '') {
            builder.add(line.from + start, line.from + end, wordStyle[side].text);
            continue;
          }
          for (let k = 0; k < text.length; ) {
            const isTab = text[k] === '\t';
            let next = k + 1;
            while (!isTab && next < text.length && text[next] !== '\t') next++;
            const style = isTab ? wordStyle[side].tab : wordStyle[side].spaces;
            builder.add(line.from + start + k, line.from + start + next, style);
            k = next;
          }
        }
      }
      at = line.to + 1;
    }
  }
  return builder.finish();
}

const highlights = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    /** The text changed and its new comparison is still being made. */
    private stale = false;

    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }

    update(update: ViewUpdate) {
      const { startState, state } = update;
      const fresh = startState.field(shownField) !== state.field(shownField);
      if (fresh) this.stale = false;
      else if (update.docChanged) this.stale = true;

      // The old line numbers don't fit a changed text. Until the new ones come,
      // the marks that are there move along with it.
      if (this.stale) this.decorations = this.decorations.map(update.changes);
      else if (fresh || update.viewportChanged) this.decorations = decorate(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Whether a line is marked as changed. Holds while the next comparison is still being made. */
export function isMarked(view: EditorView, line: Line): boolean {
  const shown = view.state.field(shownField);
  if (!shown) return false;
  const side = view.state.facet(sideOf);
  if ((side === 'a' ? shown.a.doc : shown.b) === view.state.doc)
    return blockAt(shown, line.number - 1, side) !== undefined;
  // The comparison counts the lines of an older text, but its marks have moved along.
  let isFound = false;
  view.plugin(highlights)?.decorations.between(line.from, line.from, (from, _, { spec }) => {
    if (from === line.from && spec === lineStyle[side].spec) isFound = true;
  });
  return isFound;
}

/** A line number, and a sign so that colour is never the only cue. */
class LineMarker extends GutterMarker {
  private readonly number: number;
  private readonly sign: string;
  override elementClass: string;

  constructor(number: number, side: Side | null, current: boolean) {
    super();
    this.number = number;
    this.sign = side === 'a' ? '−' : side === 'b' ? '+' : '';
    this.elementClass = side
      ? `${side === 'a' ? 'removed' : 'added'}${current ? ' current' : ''}`
      : '';
  }

  override eq(other: LineMarker) {
    return this.number === other.number && this.elementClass === other.elementClass;
  }

  override toDOM() {
    const dom = document.createElement('span');
    dom.className = 'line-number';
    dom.textContent = String(this.number);
    dom.dataset.sign = this.sign;
    return dom;
  }
}

/** Continues what is beside it, a spacer or hidden lines, across the gutter. */
class SpacerMarker extends GutterMarker {
  override elementClass: string;

  constructor(elementClass: string) {
    super();
    this.elementClass = elementClass;
  }

  override eq(other: SpacerMarker) {
    return this.elementClass === other.elementClass;
  }
}

export const lineNumbers = gutter({
  class: 'line-numbers',
  widgetMarker(view, widget) {
    if (widget instanceof FoldWidget) return new SpacerMarker('fold-gutter');
    if (!(widget instanceof Spacer)) return null;
    const own = view.state.facet(sideOf) === 'a' ? 'removed' : 'added';
    return new SpacerMarker(widget.kind === 'absent' ? 'absent' : own);
  },
  lineMarker(view, block) {
    const { state } = view;
    const line = state.doc.lineAt(block.from);
    const side = state.facet(sideOf);
    const isChanged = isMarked(view, line);
    const current = state.field(currentField);
    const isCurrent =
      isChanged && !!current && blockAt(state.field(shownField), line.number - 1, side) === current;
    return new LineMarker(line.number, isChanged ? side : null, isCurrent);
  },
  lineMarkerChange: ({ startState, state }) =>
    startState.field(shownField) !== state.field(shownField) ||
    startState.field(currentField) !== state.field(currentField),
});

export const changes = [shownField, currentField, highlights];
