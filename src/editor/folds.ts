import {
  type EditorSelection,
  type EditorState,
  type Range,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Text,
} from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import type { Comparison } from '../diff/compare.ts';

/** Unchanged lines `[a0, a1)`, which are also `[b0, b0 + a1 - a0)`. */
export interface Fold {
  a0: number;
  a1: number;
  b0: number;
}

/** Unchanged lines left visible around a change, and the shortest run worth hiding. */
const CONTEXT = 3;
const SHORTEST = 6;

export function foldsFor({ blocks, linesA }: Comparison): Fold[] {
  const folds: Fold[] = [];
  if (!blocks.some((block) => !block.ignored)) return folds;
  let a = 0;
  let b = 0;
  const add = (end: number, first: boolean, last: boolean) => {
    const from = a + (first ? 0 : CONTEXT);
    const to = end - (last ? 0 : CONTEXT);
    if (to - from >= SHORTEST) folds.push({ a0: from, a1: to, b0: b + from - a });
  };
  for (const block of blocks) {
    add(block.a0, a === 0 && b === 0, false);
    a = block.a1;
    b = block.b1;
  }
  add(linesA, false, true);
  return folds;
}

/** Whether every line of a fold is still opposite the line it was folded with. */
export function stillUnchanged({ blocks }: Comparison, { a0, a1, b0 }: Fold): boolean {
  let low = 0;
  let high = blocks.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (blocks[mid].a1 <= a0) low = mid + 1;
    else high = mid;
  }
  const next = blocks[low];
  const previous = blocks[low - 1];
  const offset = previous ? previous.b1 - previous.a1 : 0;
  return b0 - a0 === offset && (!next || (next.a0 >= a1 && next.a1 > a0));
}

export const setFolds = StateEffect.define<DecorationSet>();

export class FoldWidget extends WidgetType {
  readonly lines: number;
  private readonly open: (view: EditorView, dom: HTMLElement) => void;

  constructor(lines: number, open: (view: EditorView, dom: HTMLElement) => void) {
    super();
    this.lines = lines;
    this.open = open;
  }

  override eq(other: FoldWidget) {
    return this.lines === other.lines;
  }

  override get estimatedHeight() {
    return 28;
  }

  override toDOM(view: EditorView) {
    const dom = document.createElement('button');
    dom.type = 'button';
    dom.className = 'fold';
    dom.textContent = `${this.lines.toLocaleString()} unchanged lines`;
    dom.title = 'Show these lines';
    dom.addEventListener('click', (event) => {
      // With focus here, it moves on to the editor, which opens a phone's keyboard.
      if (['touch', 'pen'].includes((event as PointerEvent).pointerType)) dom.blur();
      this.open(view, dom);
    });
    return dom;
  }

  override ignoreEvent() {
    return true;
  }
}

export function foldDecorations(
  doc: Text,
  folds: Fold[],
  side: 'a' | 'b',
  open: (view: EditorView, dom: HTMLElement) => void,
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { a0, a1, b0 } of folds) {
    const first = side === 'a' ? a0 : b0;
    const from = doc.line(first + 1).from;
    const to = doc.line(first + a1 - a0).to;
    const widget = new FoldWidget(a1 - a0, open);
    builder.add(from, to, Decoration.replace({ widget, block: true }));
  }
  return builder.finish();
}

export const foldField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(folds, tr) {
    for (const effect of tr.effects) if (effect.is(setFolds)) return effect.value;
    return tr.docChanged ? folds.map(tr.changes) : folds;
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    EditorView.atomicRanges.of((view) => view.state.field(field)),
  ],
});

export interface FoldedLines {
  range: Range<Decoration>;
  start: number;
  end: number;
  /** Whether it still hides complete lines, and as many as it says. */
  isWhole: boolean;
}

/** Where the folds are now. Edits move them, and can cut one short. */
export function foldedIn(state: EditorState): FoldedLines[] {
  const { doc } = state;
  const found: FoldedLines[] = [];
  for (const cursor = state.field(foldField).iter(); cursor.value; cursor.next()) {
    const first = doc.lineAt(cursor.from);
    const last = doc.lineAt(cursor.to);
    const { lines } = cursor.value.spec.widget as FoldWidget;
    found.push({
      range: cursor.value.range(cursor.from, cursor.to),
      start: first.number - 1,
      end: last.number,
      isWhole:
        cursor.from === first.from &&
        cursor.to === last.to &&
        last.number - first.number + 1 === lines,
    });
  }
  return found;
}

/** The fold that hides the end of the selection, as after a search. */
export function hiddenSelection(folds: DecorationSet, { main }: EditorSelection): number | null {
  let hidden: number | null = null;
  folds.between(main.head, main.head, (from, to) => {
    if (main.head > from && main.head < to) hidden = from;
  });
  return hidden;
}
