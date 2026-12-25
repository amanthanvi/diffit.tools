import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { RangeSetBuilder, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import { highlightTree } from '@lezer/highlight';
import { lineInOriginal } from '../diff/compare.ts';
import type { Span } from '../diff/words.ts';
import { blockIndexAt, digitsFor, isMarked, type Shown, shownField, wordsAt } from './changes.ts';
import { highlightStyle } from './theme.ts';

/**
 * The inline view: the changed text, still editable, with the lines that were
 * removed from the original drawn in between.
 */

/** More removed lines than this in one place wait behind a button. */
const MOST_LINES = 400;
/** Hiding fewer than this would not be worth the button. */
const FEWEST_HIDDEN = 50;

interface Piece {
  text: string;
  className: string;
}

interface RemovedLine {
  number: string;
  pieces: Piece[];
}

class RemovedWidget extends WidgetType {
  private readonly lines: RemovedLine[];
  private readonly key: string;

  constructor(lines: RemovedLine[]) {
    super();
    this.lines = lines;
    this.key = JSON.stringify(lines);
  }

  override eq(other: RemovedWidget) {
    return this.key === other.key;
  }

  private get visible() {
    const { length } = this.lines;
    return length > MOST_LINES + FEWEST_HIDDEN ? MOST_LINES : length;
  }

  override get estimatedHeight() {
    return this.visible * 20;
  }

  override toDOM(view: EditorView) {
    const dom = document.createElement('div');
    dom.className = 'removed-lines';
    const draw = (lines: RemovedLine[]) => {
      for (const { number, pieces } of lines) {
        const line = dom.appendChild(document.createElement('div'));
        line.className = 'inline-line removed';
        line.role = 'deletion';
        line.dataset.numbers = number;
        line.dataset.sign = '−';
        for (const { text, className } of pieces) {
          const isWord = className.endsWith('word');
          const span = line.appendChild(document.createElement(isWord ? 'del' : 'span'));
          span.className = className;
          span.textContent = text;
        }
        if (pieces.length === 0) line.appendChild(document.createElement('br'));
      }
    };
    const visible = this.visible;
    draw(this.lines.slice(0, visible));
    if (this.lines.length > visible) {
      const more = dom.appendChild(document.createElement('button'));
      more.type = 'button';
      more.className = 'fold';
      more.textContent = `${(this.lines.length - visible).toLocaleString()} more removed lines`;
      more.addEventListener('click', () => {
        const hadFocus = more === more.ownerDocument.activeElement;
        more.remove();
        draw(this.lines.slice(visible));
        view.requestMeasure();
        if (!hadFocus) return;
        // The button is gone. Carry on reading at the first line it held back.
        const next = dom.children[visible] as HTMLElement;
        next.tabIndex = -1;
        next.addEventListener('blur', () => {
          // Another window took the focus. This line gets it back.
          if (next === next.ownerDocument.activeElement) return;
          next.removeAttribute('tabindex');
        });
        next.focus({ preventScroll: true });
      });
    }
    return dom;
  }

  override ignoreEvent() {
    return true;
  }
}

/** Cut a line where either its syntax colour or its word mark changes. */
function piecesOf(text: string, words: Span[], styles: [number, number, string][]): Piece[] {
  const cuts = new Set([0, text.length]);
  for (const [from, to] of words) cuts.add(from).add(to);
  for (const [from, to] of styles) cuts.add(from).add(to);
  const at = [...cuts].sort((x, y) => x - y);
  const pieces: Piece[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const word = words.some(([from, to]) => from <= at[i] && at[i] < to);
    const style = styles.find(([from, to]) => from <= at[i] && at[i] < to)?.[2] ?? '';
    pieces.push({
      text: text.slice(at[i], at[i + 1]),
      className: `${style}${word ? ' word' : ''}`,
    });
  }
  return pieces;
}

function removedDecorations(shown: Shown): DecorationSet {
  const { a: state, b: doc } = shown;
  const builder = new RangeSetBuilder<Decoration>();
  const digits = digitsFor(state.doc, doc);
  for (const block of shown.comparison.blocks) {
    if (block.ignored || block.a0 === block.a1) continue;
    const from = state.doc.line(block.a0 + 1).from;
    const to = state.doc.line(block.a1).to;
    const styles: [number, number, string][] = [];
    if (to - from < 50_000) {
      const tree = ensureSyntaxTree(state, to, 20) ?? syntaxTree(state);
      highlightTree(
        tree,
        highlightStyle,
        (start, end, name) => styles.push([start, end, name]),
        from,
        to,
      );
    }

    const lines: RemovedLine[] = [];
    let k = 0;
    for (let line = block.a0; line < block.a1; line++) {
      const { text, from: start, to: end } = state.doc.line(line + 1);
      const own: [number, number, string][] = [];
      while (k < styles.length && styles[k][1] <= start) k++;
      for (let s = k; s < styles.length && styles[s][0] < end; s++) {
        const [x, y, name] = styles[s];
        own.push([Math.max(x, start) - start, Math.min(y, end) - start, name]);
      }
      lines.push({
        number: `${String(line + 1).padStart(digits)} ${' '.repeat(digits)}`,
        pieces: piecesOf(text, wordsAt(shown, block, line, 'a'), own),
      });
    }

    const atEnd = block.b0 >= doc.lines;
    const position = atEnd ? doc.length : doc.line(block.b0 + 1).from;
    builder.add(
      position,
      position,
      Decoration.widget({ widget: new RemovedWidget(lines), block: true, side: atEnd ? 1 : -1 }),
    );
  }
  return builder.finish();
}

const removedField = StateField.define<DecorationSet>({
  create(state) {
    const shown = state.field(shownField);
    return shown?.b === state.doc ? removedDecorations(shown) : Decoration.none;
  },
  update(value, tr) {
    const shown = tr.state.field(shownField);
    if (shown === tr.startState.field(shownField)) return value.map(tr.changes);
    return shown ? removedDecorations(shown) : Decoration.none;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Both line numbers, drawn by CSS from an attribute on each line. */
const inlineNumbers = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = this.number(view);
    }

    update(update: ViewUpdate) {
      const { startState, state } = update;
      if (
        update.docChanged ||
        update.viewportChanged ||
        startState.field(shownField) !== state.field(shownField)
      )
        this.decorations = this.number(update.view);
    }

    number(view: EditorView): DecorationSet {
      const { state } = view;
      const builder = new RangeSetBuilder<Decoration>();
      const shown = state.field(shownField);
      const digits = digitsFor(shown?.a.doc ?? state.doc, state.doc);
      for (const { from, to } of view.visibleRanges) {
        for (let at = from; at <= to; ) {
          const line = state.doc.lineAt(at);
          const index = line.number - 1;
          const added = isMarked(view, line);
          let old = '';
          // With lines added since the comparison, its numbers are off for a moment.
          if (shown?.b.lines === state.doc.lines && !added) {
            const { blocks } = shown.comparison;
            const original = lineInOriginal(blocks, blockIndexAt(blocks, index, 'b'), index);
            if (original !== undefined) old = String(original + 1);
          }
          builder.add(
            line.from,
            line.from,
            Decoration.line({
              class: 'inline-line',
              attributes: {
                'data-numbers': `${old.padStart(digits)} ${String(line.number).padStart(digits)}`,
                'data-sign': added ? '+' : '',
              },
            }),
          );
          at = line.to + 1;
        }
      }
      return builder.finish();
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

export const inlineView = [removedField, inlineNumbers];
