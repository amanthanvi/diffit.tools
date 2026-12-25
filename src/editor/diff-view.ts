import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { closeSearchPanel, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import {
  Compartment,
  EditorState,
  type Extension,
  type StateEffect,
  type Text,
  type Transaction,
} from '@codemirror/state';
import {
  BlockType,
  Decoration,
  type DecorationSet,
  EditorView,
  highlightSpecialChars,
  keymap,
  panels,
  type ViewUpdate,
} from '@codemirror/view';
import type { Block, Comparison } from '../diff/compare.ts';
import { Comparer } from '../diff/comparer.ts';
import type { CompareOptions } from '../diff/words.ts';
import { alignEditors, setSpacers, spacerField } from './align.ts';
import {
  changes,
  lineNumbers,
  type Shown,
  type Side,
  setCurrent,
  setShown,
  shownField,
  sideOf,
} from './changes.ts';
import {
  foldDecorations,
  foldField,
  foldsFor,
  hiddenSelection,
  setFolds,
  stillUnchanged,
} from './folds.ts';
import { inlineView, setOriginal } from './removed.ts';
import { replaceLines } from './replace-lines.ts';
import { Spacer } from './spacer.ts';
import { theme } from './theme.ts';

/** `a` and `b` show one editor on its own, for screens too narrow for two. */
export type Layout = 'split' | 'inline' | 'a' | 'b';

export interface DiffViewElements {
  /** The one element that scrolls, holding both panes and the channel. */
  scroller: HTMLElement;
  a: HTMLElement;
  b: HTMLElement;
  /** Between the panes: one entry per visible change. */
  channel: HTMLElement;
  /** The strip that shows where in the document the changes are. */
  map: HTMLCanvasElement;
}

export interface DiffViewOptions {
  elements: DiffViewElements;
  placeholder: Record<Side, Extension>;
  /** The text of a side changed, by typing or otherwise. */
  onEdit: (side: Side) => void;
  /** A paste filled a whole side. */
  onPaste: (side: Side) => void;
  /** Where the search bar goes. Inside an editor it would push the text down. */
  searchBar: HTMLElement;
  /** The comparison, the current change or the layout changed. */
  onUpdate: () => void;
}

const SEARCH_PHRASES = {
  next: 'Next',
  previous: 'Previous',
  all: 'Select all',
  'match case': 'Match case',
  regexp: 'Regular expression',
  'by word': 'Whole word',
  replace: 'Replace',
  'replace all': 'Replace all',
};

const LABEL = { a: 'Original text', b: 'Changed text' };

/** Both sides share one search bar, so it has to say which one it searches. */
const PHRASES = {
  a: { ...SEARCH_PHRASES, Find: 'Find in the original' },
  b: { ...SEARCH_PHRASES, Find: 'Find in the changed text' },
};

export class DiffView {
  readonly a: EditorView;
  readonly b: EditorView;
  comparison: Comparison | null = null;
  /** The change that next and previous last went to. */
  current: Block | null = null;
  layout: Layout = 'split';

  private readonly options: DiffViewOptions;
  private readonly comparer = new Comparer((comparison) => this.show(comparison));
  private readonly language = new Compartment();
  private readonly wrapping = new Compartment();
  private readonly mode = new Compartment();
  private compareOptions: CompareOptions = {};
  private languageExtension: Extension = [];
  private wrap = true;
  private hideUnchanged = true;
  /** Fold and jump to the first change once the next comparison is in. */
  private arriving = false;
  private lastUsed: Side = 'a';
  private frame = 0;
  private alignQueued = false;

  constructor(options: DiffViewOptions) {
    this.options = options;
    const { elements } = options;
    this.a = this.createView('a', elements.a);
    this.b = this.createView('b', elements.b);
    elements.channel.addEventListener('click', (event) => this.onChannelClick(event));
    elements.map.addEventListener('pointerdown', (event) => this.onMapClick(event));
    elements.scroller.addEventListener('scroll', () => this.schedule(), { passive: true });
    new ResizeObserver(() => {
      // CodeMirror skips a resize that comes right after an edit.
      this.a.requestMeasure();
      this.b.requestMeasure();
      this.schedule();
    }).observe(elements.scroller);
    this.linkHorizontalScroll();
  }

  /* Texts */

  text(side: Side): string {
    return this[side].state.doc.toString();
  }

  isEmpty(side: Side): boolean {
    return this[side].state.doc.length === 0;
  }

  /** Replace what is on screen with other texts, which also clears undo. */
  load(texts: Partial<Record<Side, string>>): void {
    for (const side of ['a', 'b'] as const) {
      const text = texts[side];
      if (text !== undefined) this[side].setState(this.createState(side, text));
    }
    this.options.elements.scroller.scrollTop = 0;
    this.arriving = true;
    this.compare();
  }

  /** Replace one text in a way that undo can take back. */
  replace(side: Side, text: string, arriving = true): void {
    const view = this[side];
    this.arriving ||= arriving;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      selection: { anchor: 0 },
      userEvent: 'input.replace',
    });
  }

  /* Settings */

  setCompareOptions(options: CompareOptions): void {
    this.compareOptions = options;
    this.arriving = true;
    this.compare();
  }

  setWrap(wrap: boolean): void {
    this.wrap = wrap;
    this.both({ effects: this.wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) });
    this.schedule();
  }

  setHideUnchanged(hide: boolean): void {
    this.hideUnchanged = hide;
    this.fold();
  }

  setLanguage(extension: Extension): void {
    this.languageExtension = extension;
    this.both({ effects: this.language.reconfigure(extension) });
    if (this.layout === 'inline') this.passOriginal();
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    const { elements } = this.options;
    elements.scroller.dataset.layout = layout;
    this.both({ effects: this.mode.reconfigure(this.modeExtension()) });
    this.passOriginal();
    this.alignSoon();
    this.options.onUpdate();
  }

  private modeExtension(): Extension {
    return this.layout === 'inline' ? inlineView : lineNumbers;
  }

  private passOriginal(): void {
    const original =
      this.layout === 'inline' ? { state: this.a.state, digits: this.digits() } : null;
    this.b.dispatch({ effects: setOriginal.of(original) });
  }

  private digits(): number {
    return String(Math.max(this.a.state.doc.lines, this.b.state.doc.lines, 10)).length;
  }

  /**
   * Both sides leave the same room for line numbers, so the same line wraps at
   * the same place on both. Changing that room rewraps the text, which
   * CodeMirror only notices when told to look.
   */
  private sizeLineNumbers(): void {
    const { style } = this.options.elements.scroller;
    const digits = String(this.digits());
    if (style.getPropertyValue('--digits') === digits) return;
    style.setProperty('--digits', digits);
    this.a.requestMeasure();
    this.b.requestMeasure();
  }

  /* Moving around */

  /** The changes worth visiting. */
  get changes(): Block[] {
    return this.comparison?.blocks.filter((block) => !block.ignored) ?? [];
  }

  /** Go to the next (1) or previous (-1) change, wrapping around at the ends. */
  step(direction: 1 | -1): void {
    const { changes } = this;
    if (changes.length === 0) return;
    let index = this.current ? changes.indexOf(this.current) : -1;
    if (index < 0) {
      const line = this.firstVisibleLine();
      const next = changes.findIndex((block) => block.b0 >= line);
      const start = next < 0 ? changes.length : next;
      index = direction === 1 ? start - 1 : start;
    }
    this.goTo(changes[(index + direction + changes.length) % changes.length]);
  }

  goTo(block: Block): void {
    this.current = block;
    // Go by the side that has the lines. It is also the only one on screen in
    // the single layouts.
    const side: Side =
      this.layout === 'inline' || this.layout === 'b'
        ? 'b'
        : this.layout === 'a' || block.b0 === block.b1
          ? 'a'
          : 'b';
    for (const [own, line] of [
      ['a', block.a0],
      ['b', block.b0],
    ] as const) {
      const view = this[own];
      const { doc } = view.state;
      const anchor = doc.line(Math.min(line + 1, doc.lines)).from;
      const effects: StateEffect<unknown>[] = [setCurrent.of(block)];
      if (own === side)
        effects.push(EditorView.scrollIntoView(anchor, { y: 'start', yMargin: 96 }));
      view.dispatch({ selection: { anchor }, effects });
    }
    this.schedule();
    this.options.onUpdate();
  }

  private firstVisibleLine(): number {
    const { scroller } = this.options.elements;
    const view = this.b;
    const top = scroller.getBoundingClientRect().top - view.documentTop;
    const block = view.lineBlockAtHeight(Math.max(0, top));
    return view.state.doc.lineAt(block.from).number - 1;
  }

  /** Make one side equal to the other for a single change. */
  take(block: Block, from: Side): void {
    // The button may be left over from before the last edit. Its line numbers
    // would then point at other text.
    if (this.isComparing || !this.comparison?.blocks.includes(block)) return;
    const to = from === 'a' ? 'b' : 'a';
    const source = this[from].state.doc;
    const range = { a: [block.a0, block.a1], b: [block.b0, block.b1] };
    const [start, end] = range[from];
    const lines = Array.from({ length: end - start }, (_, i) => source.line(start + i + 1).text);
    const { doc } = this[to].state;
    const [first] = range[to];
    this[to].dispatch({
      changes: replaceLines(doc, first, range[to][1], lines),
      userEvent: 'input.take',
    });
    // The button is gone with the change. Carry on where it was.
    const { doc: result } = this[to].state;
    this[to].dispatch({
      selection: { anchor: result.line(Math.min(first + 1, result.lines)).from },
    });
    this[to].focus();
  }

  /** The editor that a page-wide command, such as search, should act on. */
  get active(): EditorView {
    if (this.layout === 'inline' || this.layout === 'b') return this.b;
    return this.layout === 'a' ? this.a : this[this.lastUsed];
  }

  openSearch(): void {
    const { active } = this;
    closeSearchPanel(active === this.a ? this.b : this.a);
    openSearchPanel(active);
  }

  /* Comparing */

  /** Whether a long comparison is still running. */
  get isComparing(): boolean {
    return this.comparer.isBusy;
  }

  private compare(): void {
    if (this.isEmpty('a') || this.isEmpty('b')) {
      this.comparer.cancel();
      this.show(null);
      return;
    }
    const result = this.comparer.compare(this.text('a'), this.text('b'), this.compareOptions);
    if (result) this.show(result);
  }

  private show(comparison: Comparison | null): void {
    for (const { view, effects } of this.showing(comparison)) view.dispatch({ effects });
    this.afterShow();
  }

  /** The effects that put a comparison on screen. The documents must be current. */
  private showing(comparison: Comparison | null, docs?: Record<Side, Text>) {
    this.comparison = comparison;
    this.current = null;
    const a = docs?.a ?? this.a.state.doc;
    const b = docs?.b ?? this.b.state.doc;
    const shown: Shown | null = comparison && {
      comparison,
      options: this.compareOptions,
      linesA: (line) => a.line(line + 1).text,
      linesB: (line) => b.line(line + 1).text,
      words: new Map(),
    };
    const effects = [setShown.of(shown), setCurrent.of(null)];
    return [
      { view: this.a, effects },
      { view: this.b, effects },
    ];
  }

  private afterShow(): void {
    this.sizeLineNumbers();
    if (this.layout === 'inline') this.passOriginal();
    if (this.arriving) {
      this.fold();
      if (this.comparison) {
        this.arriving = false;
        this.revealFirstChange();
      }
    } else this.dropStaleFolds();
    this.alignSoon();
    this.options.onUpdate();
  }

  private revealFirstChange(): void {
    const [first] = this.changes;
    if (!first) return;
    const { doc } = this.b.state;
    const position = doc.line(Math.min(first.b0 + 1, doc.lines)).from;
    this.b.dispatch({
      effects: EditorView.scrollIntoView(position, { y: 'nearest', yMargin: 96 }),
    });
  }

  /* Folding */

  private fold(): void {
    const folds = this.comparison && this.hideUnchanged ? foldsFor(this.comparison) : [];
    for (const side of ['a', 'b'] as const) {
      const decorations = foldDecorations(this[side].state.doc, folds, side, (view, dom) => {
        const position = view.posAtDOM(dom);
        const hadFocus = dom === dom.ownerDocument.activeElement;
        this.unfold(view, position);
        if (!hadFocus) return;
        view.dispatch({ selection: { anchor: position } });
        view.focus();
      });
      this[side].dispatch({ effects: setFolds.of(decorations) });
    }
    this.schedule();
  }

  /** Both editors hold the same folds in the same order, so they open in pairs. */
  private unfold(view: EditorView, position: number): void {
    let index = 0;
    let found = -1;
    for (const cursor = view.state.field(foldField).iter(); cursor.value; cursor.next(), index++)
      if (cursor.from <= position && position <= cursor.to) found = index;
    if (found >= 0) this.keepFolds((_, i) => i !== found);
  }

  private keepFolds(keep: (position: Record<Side, number>, index: number) => boolean): void {
    const starts = { a: positions(this.a), b: positions(this.b) };
    // An edit that reached into a fold removed it on one side only.
    const paired = starts.a.length === starts.b.length;
    const kept = starts.a.map((a, i) => paired && keep({ a, b: starts.b[i] }, i));
    if (paired && kept.every(Boolean)) return;
    for (const side of ['a', 'b'] as const) {
      const all = this[side].state.field(foldField);
      let index = 0;
      const folds = all.update({ filter: () => kept[index++] ?? false });
      this[side].dispatch({ effects: setFolds.of(paired ? folds : Decoration.none) });
    }
    this.schedule();
  }

  /** After an edit, a hidden line may no longer be an unchanged one. */
  private dropStaleFolds(): void {
    const { comparison } = this;
    if (!comparison) {
      this.keepFolds(() => false);
      return;
    }
    const line = (side: Side, position: number) => this[side].state.doc.lineAt(position).number - 1;
    const ends: number[] = [];
    for (const c = this.a.state.field(foldField).iter(); c.value; c.next()) ends.push(c.to);
    this.keepFolds(({ a, b }, i) =>
      stillUnchanged(comparison, {
        a0: line('a', a),
        a1: line('a', ends[i]) + 1,
        b0: line('b', b),
      }),
    );
  }

  /* The editors */

  private createView(side: Side, parent: HTMLElement): EditorView {
    return new EditorView({
      parent,
      state: this.createState(side, ''),
      dispatchTransactions: (transactions, view) => this.dispatch(side, transactions, view),
    });
  }

  private createState(side: Side, doc: string): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        sideOf.of(side),
        this.mode.of(this.modeExtension()),
        changes,
        spacerField,
        foldField,
        history(),
        search({ top: true }),
        EditorState.phrases.of(PHRASES[side]),
        panels({ topContainer: this.options.searchBar }),
        EditorView.scrollMargins.of(() => ({ top: 40 })),
        highlightSpecialChars(),
        EditorState.tabSize.of(4),
        this.wrapping.of(this.wrap ? EditorView.lineWrapping : []),
        this.language.of(this.languageExtension),
        this.options.placeholder[side],
        theme,
        EditorView.contentAttributes.of({ 'aria-label': LABEL[side] }),
        EditorView.updateListener.of((update) => this.onViewUpdate(side, update)),
        keymap.of([
          // Alt+Up and Alt+Down move between changes here, not lines.
          ...defaultKeymap.filter(({ key }) => !/^(Shift-)?Alt-Arrow(Up|Down)$/.test(key ?? '')),
          ...historyKeymap,
          ...searchKeymap,
        ]),
      ],
    });
  }

  private dispatch(side: Side, transactions: readonly Transaction[], view: EditorView): void {
    if (!transactions.some((tr) => tr.docChanged)) {
      view.update(transactions);
      return;
    }

    const last = transactions[transactions.length - 1];
    const wasEmpty = transactions[0].startState.doc.length === 0;
    const isPaste = transactions.some((tr) => tr.isUserEvent('input.paste'));
    const fillsSide = isPaste && (wasEmpty || replacesAll(transactions[0]));
    if (fillsSide) this.arriving = true;

    const docs = { a: this.a.state.doc, b: this.b.state.doc, [side]: last.newDoc };
    const empty = docs.a.length === 0 || docs.b.length === 0;
    const comparison = empty
      ? null
      : this.comparer.compare(docs.a.toString(), docs.b.toString(), this.compareOptions);
    if (empty) this.comparer.cancel();

    if (fillsSide) {
      // An editor leaves the cursor after what was pasted. Here the start is the
      // part to look at, and the other side is empty next to it.
      const toStart = EditorView.scrollIntoView(0);
      transactions = [
        ...transactions,
        last.state.update({ selection: { anchor: 0 }, effects: toStart }),
      ];
    }
    if (comparison || empty) {
      // The edit and its new highlights go to the screen as one update.
      for (const { view: target, effects } of this.showing(comparison, docs)) {
        const { state } = transactions[transactions.length - 1];
        if (target === view) view.update([...transactions, state.update({ effects })]);
        else target.update([target.state.update({ effects })]);
      }
      this.afterShow();
    } else {
      view.update(transactions);
      this.options.onUpdate();
    }
    this.options.onEdit(side);
    if (fillsSide) this.options.onPaste(side);
  }

  private onViewUpdate(side: Side, update: ViewUpdate): void {
    if (update.focusChanged && update.view.hasFocus) this.lastUsed = side;
    if (update.selectionSet) {
      const hidden = hiddenSelection(update.state.field(foldField), update.state.selection);
      if (hidden !== null) {
        this.unfold(update.view, hidden);
        // Whatever selected this scrolled to where it was while still hidden.
        const { head } = update.state.selection.main;
        update.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) });
      }
    }
    const isOwn = update.transactions.some((tr) => tr.effects.some((e) => e.is(setSpacers)));
    if ((update.heightChanged || update.viewportChanged || update.geometryChanged) && !isOwn)
      this.alignSoon();
  }

  private both(spec: { effects: StateEffect<unknown> }): void {
    // During construction the second editor does not exist yet.
    this.a.dispatch(spec);
    this.b.dispatch(spec);
  }

  /* Layout that depends on measured heights */

  /** Draw the change map again, for new colours. */
  redraw(): void {
    this.mapDrawnFor = '';
    this.schedule();
  }

  /** Redraw what sits around the text, once, before the next paint. */
  private schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.drawChannel();
      this.drawMapIfChanged();
    });
  }

  /**
   * Line the two sides up again as soon as the current task ends. That is still
   * before the next paint, and it covers both editors with one pass.
   */
  private alignSoon(): void {
    if (this.alignQueued) return;
    this.alignQueued = true;
    queueMicrotask(() => {
      this.alignQueued = false;
      this.align();
    });
  }

  private align(): void {
    const shown = this.layout === 'split' ? this.a.state.field(shownField) : null;
    // While a long text is being compared, the last comparison no longer fits.
    if (shown && (this.isComparing || !this.fits(shown.comparison))) return;
    alignEditors(this.a, this.b, shown);
    this.schedule();
  }

  private fits({ linesA, linesB }: Comparison): boolean {
    return linesA === this.a.state.doc.lines && linesB === this.b.state.doc.lines;
  }

  /** One entry beside each visible change, with a button for each direction. */
  private drawChannel(): void {
    const { channel } = this.options.elements;
    const { comparison } = this;
    const links: HTMLElement[] = [];
    if (this.layout === 'split' && comparison && !this.isComparing && this.fits(comparison)) {
      const existing = new Map<Block, HTMLElement>();
      for (const link of channel.children) {
        const block = this.links.get(link as HTMLElement);
        if (block) existing.set(block, link as HTMLElement);
      }
      const { doc } = this.b.state;
      const { viewport } = this.b;
      const first = doc.lineAt(viewport.from).number - 1;
      const last = doc.lineAt(viewport.to).number;
      for (const block of this.changes) {
        if (block.b1 < first || block.b0 > last) continue;
        const link = existing.get(block) ?? this.createLink(block);
        const a = this.extent(this.a, block.a0, block.a1);
        const b = this.extent(this.b, block.b0, block.b1);
        const top = Math.min(
          a?.top ?? Number.POSITIVE_INFINITY,
          b?.top ?? Number.POSITIVE_INFINITY,
        );
        link.style.top = `${top}px`;
        link.style.height = `${Math.max(a?.bottom ?? 0, b?.bottom ?? 0) - top}px`;
        for (const [name, extent] of Object.entries({ a, b })) {
          link.style.setProperty(`--${name}-top`, `${(extent?.top ?? top) - top}px`);
          link.style.setProperty(
            `--${name}-height`,
            `${extent ? extent.bottom - extent.top : 0}px`,
          );
        }
        link.classList.toggle('current', block === this.current);
        links.push(link);
      }
    }
    if (links.length !== channel.children.length || links.some((x, i) => x !== channel.children[i]))
      channel.replaceChildren(...links);
  }

  private readonly links = new WeakMap<HTMLElement, Block>();

  private createLink(block: Block): HTMLElement {
    const template =
      this.options.elements.channel.ownerDocument.querySelector<HTMLTemplateElement>(
        '#link-template',
      )!;
    const link = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    this.links.set(link, block);
    for (const button of link.querySelectorAll('button'))
      button.ariaLabel = `${button.title}, line ${Math.max(block.b0, 0) + 1}`;
    return link;
  }

  /** Top and bottom of some lines, from the top of the pane, without spacers. */
  private extent(view: EditorView, start: number, end: number) {
    if (start === end) return null;
    const { doc } = view.state;
    const text = (line: number) => {
      const block = view.lineBlockAt(doc.line(line).from);
      if (!Array.isArray(block.type)) return block;
      return block.type.find((part) => part.type === BlockType.Text) ?? block;
    };
    // Where the other side wraps onto more rows, the colour continues below.
    const after = view.lineBlockAt(doc.line(Math.min(end + 1, doc.lines)).from);
    let pad = 0;
    for (const { widget } of Array.isArray(after.type) ? after.type : [])
      if (widget instanceof Spacer && widget.kind === 'pad') pad = widget.height;
    const { top: padding } = view.documentPadding;
    return { top: text(start + 1).top + padding, bottom: text(end).bottom + pad + padding };
  }

  private onChannelClick(event: MouseEvent): void {
    const button = (event.target as Element).closest<HTMLElement>('[data-take]');
    const link = button?.closest<HTMLElement>('.link');
    const block = link && this.links.get(link);
    if (block) this.take(block, button!.dataset.take as Side);
  }

  private mapDrawnFor = '';
  private mapComparison: Comparison | null = null;
  private mapTimer = 0;

  /**
   * The map depends on the comparison and on heights, not on where the page is
   * scrolled to. Heights are refined while scrolling, by amounts too small to
   * see here, so those redraws can wait until it stops.
   */
  private drawMapIfChanged(): void {
    const { map, scroller } = this.options.elements;
    const key = [this.layout, map.clientWidth, map.clientHeight, scroller.scrollHeight].join();
    const isNew = this.mapComparison !== this.comparison;
    if (!isNew && key === this.mapDrawnFor) return;
    clearTimeout(this.mapTimer);
    const draw = () => {
      this.mapDrawnFor = key;
      this.mapComparison = this.comparison;
      this.drawMap();
    };
    if (isNew || this.mapDrawnFor === '') draw();
    else this.mapTimer = window.setTimeout(draw, 150);
  }

  /** Mark every change on the strip beside the scrollbar. */
  private drawMap(): void {
    const { map, scroller } = this.options.elements;
    const { changes } = this;
    // It keeps its space when empty. Taking it later would rewrap the text.
    map.classList.toggle('empty', changes.length === 0);
    const scale = devicePixelRatio;
    const width = map.clientWidth;
    const height = map.clientHeight;
    map.width = width * scale;
    map.height = height * scale;
    const context = map.getContext('2d')!;
    context.scale(scale, scale);
    const style = getComputedStyle(map);
    const colors = {
      a: style.getPropertyValue('--removed-ink'),
      b: style.getPropertyValue('--added-ink'),
    };
    const ratio = height / Math.max(scroller.scrollHeight, height);
    // From the top of what scrolls to the first line of text.
    const offset = this.b.documentTop - scroller.getBoundingClientRect().top + scroller.scrollTop;

    const draw = (
      view: EditorView,
      start: number,
      end: number,
      color: string,
      x: number,
      w: number,
    ) => {
      const { doc } = view.state;
      const top = view.lineBlockAt(doc.line(Math.min(start + 1, doc.lines)).from).top;
      const bottom = view.lineBlockAt(doc.line(Math.min(Math.max(end, 1), doc.lines)).from).bottom;
      context.fillStyle = color;
      context.fillRect(x, (top + offset) * ratio, w, Math.max(2, (bottom - top) * ratio));
    };
    // Past a few thousand marks they overlap, so drawing every one is waste.
    const every = Math.ceil(changes.length / 3000);
    for (let i = 0; i < changes.length; i += every) {
      const { a0, a1, b0, b1 } = changes[i];
      const isSplit = this.layout === 'split' || this.layout === 'a';
      if (a1 > a0 && isSplit) draw(this.a, a0, a1, colors.a, 2, 4);
      else if (a1 > a0) draw(this.b, b0, b0 + 1, colors.a, 2, 4);
      if (b1 > b0 && this.layout !== 'a') draw(this.b, b0, b1, colors.b, 6, 4);
    }
  }

  private onMapClick(event: PointerEvent): void {
    const { map, scroller } = this.options.elements;
    const go = ({ clientY }: PointerEvent) => {
      const { top, height } = map.getBoundingClientRect();
      const at = ((clientY - top) / height) * scroller.scrollHeight;
      scroller.scrollTop = at - scroller.clientHeight / 2;
    };
    go(event);
    map.setPointerCapture(event.pointerId);
    map.addEventListener('pointermove', go);
    map.addEventListener('lostpointercapture', () => map.removeEventListener('pointermove', go), {
      once: true,
    });
    event.preventDefault();
  }

  /**
   * Without wrapping, a pane's own scrollbar would sit at the end of the
   * document, out of sight. Each pane gets one that sticks to the bottom of the
   * window, and all four scroll together.
   */
  private linkHorizontalScroll(): void {
    const bars = [this.options.elements.a, this.options.elements.b].map((pane) => {
      const bar = pane.appendChild(document.createElement('div'));
      bar.className = 'scrollbar';
      bar.appendChild(document.createElement('div'));
      return bar;
    });
    const views = [this.a, this.b];
    const all = [...bars, ...views.map((view) => view.scrollDOM)];
    let from: Element | null = null;
    for (const element of all) {
      element.addEventListener(
        'scroll',
        () => {
          if (from && from !== element) return;
          from = element;
          for (const other of all) if (other !== element) other.scrollLeft = element.scrollLeft;
          requestAnimationFrame(() => {
            from = null;
          });
        },
        { passive: true },
      );
    }
    const size = new ResizeObserver(() => {
      for (const [i, view] of views.entries()) {
        const { scrollWidth, clientWidth } = view.scrollDOM;
        bars[i].hidden = scrollWidth <= clientWidth;
        (bars[i].firstElementChild as HTMLElement).style.width = `${scrollWidth}px`;
      }
    });
    for (const view of views) {
      size.observe(view.contentDOM);
      size.observe(view.scrollDOM);
    }
  }
}

const positions = (view: EditorView): number[] => {
  const out: number[] = [];
  const folds: DecorationSet = view.state.field(foldField);
  for (const cursor = folds.iter(); cursor.value; cursor.next()) out.push(cursor.from);
  return out;
};

function replacesAll(tr: Transaction): boolean {
  let all = false;
  tr.changes.iterChangedRanges((from, to) => {
    if (from === 0 && to === tr.startState.doc.length) all = true;
  });
  return all;
}
