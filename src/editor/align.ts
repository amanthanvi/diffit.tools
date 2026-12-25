import { type Range, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';
import type { Shown } from './changes.ts';
import { EPSILON, type Kind, Spacer } from './spacer.ts';

/**
 * Keeps matching lines of the two editors at the same height.
 *
 * Both editors sit in one scrolling element, so they can't drift apart while
 * scrolling. What differs is the height of their lines: one side has lines the
 * other lacks, and a long line can wrap on one side only. The shorter side gets
 * an empty spacer wherever that happens.
 *
 * CodeMirror only measures the lines that are in the page: the visible ones and
 * some around them. All other heights are estimates, which differ between the
 * sides and change when a spacer is added. So the lines outside the page go
 * first, and need only be about right. The lines in the page then make up for
 * whatever is left, once, from measured heights.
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

/** Two lines whose tops belong at the same height. */
interface Point {
  a: number;
  b: number;
  /** What a spacer above one of them would stand for. */
  kind: Kind;
  /** Whether it belongs to a change or a stretch that is at least partly in the page. */
  isNear: boolean;
}

/** A first and a last line. */
type Lines = [first: number, last: number];

const contains = ([first, last]: Lines, line: number) => first <= line && line <= last;
const isSameLines = (x: Lines, y: Lines) => x[0] === y[0] && x[1] === y[1];

/** Replaces some of the spacers in one editor, from top to bottom. */
class Walk {
  private readonly view: EditorView;
  /** Whether the spacers above this line are the ones to replace. */
  private readonly replaces: (line: number) => boolean;
  private readonly old: { line: number; range: Range<Decoration> }[] = [];
  private readonly added: Range<Decoration>[] = [];
  private readonly addedTo = new Set<number>();
  private passed = 0;
  /** How far the replacements made so far move everything below them. */
  private shift: number;

  constructor(view: EditorView, replaces: (line: number) => boolean) {
    this.view = view;
    this.replaces = replaces;
    this.shift = drift(view);
    const { doc } = view.state;
    for (const at = view.state.field(spacerField).iter(); at.value; at.next()) {
      const line = at.value.spec.side > 0 ? doc.lines : doc.lineAt(at.from).number - 1;
      this.old.push({ line, range: at.value.range(at.from) });
    }
  }

  /** Where the top of `line` will be. Has to be asked in the order of the lines. */
  top(line: number): number {
    const { doc } = this.view.state;
    const atEnd = line >= doc.lines;
    const position = this.position(line);
    for (; this.passed < this.old.length; this.passed++) {
      const { line: own, range } = this.old[this.passed];
      if (!atEnd && range.from >= position) break;
      if (this.replaces(own)) this.shift -= widgetOf(range).height;
    }
    const block = this.view.lineBlockAt(position);
    return (atEnd ? block.bottom : block.top) + this.shift;
  }

  add(line: number, height: number, kind: Kind): void {
    if (!this.replaces(line)) return;
    this.added.push(this.spacer(line, height, kind));
    this.addedTo.add(line);
    this.shift += height;
  }

  /**
   * Put the new spacers in the page and tell whether that changed anything.
   *
   * With `keepPlaces`, one that is no longer needed stays without a height. If it
   * went, the estimate for the lines around it would change, and that can be the
   * very thing that made it necessary: it would come and go forever.
   */
  finish(keepPlaces: boolean): boolean {
    const replaced = this.old.filter(({ line }) => this.replaces(line));
    if (keepPlaces) {
      for (const { line, range } of replaced) {
        if (this.addedTo.has(line)) continue;
        this.added.push(this.spacer(line, 0, widgetOf(range).kind));
        this.addedTo.add(line);
      }
    }
    const before = replaced.map(({ range }) => range);
    if (isSame(Decoration.set(this.added, true), Decoration.set(before, true))) return false;
    const kept = this.old.filter(({ line }) => !this.replaces(line)).map(({ range }) => range);
    const spacers = Decoration.set([...kept, ...this.added], true);
    this.view.dispatch({ effects: setSpacers.of(spacers) });
    return true;
  }

  private position(line: number): number {
    const { doc } = this.view.state;
    return line < doc.lines ? doc.line(line + 1).from : doc.length;
  }

  private spacer(line: number, height: number, kind: Kind): Range<Decoration> {
    const side = line < this.view.state.doc.lines ? -1 : 1;
    const widget = new Spacer(height, kind);
    return Decoration.widget({ widget, block: true, side }).range(this.position(line));
  }
}

/**
 * How much lower the lines in the page are drawn than CodeMirror says they are.
 *
 * It draws one empty element for each run of lines that are not in the page, as
 * tall as it thinks they are up to the end of the last one. Its estimate for a
 * single line can reach a little past the end of the run.
 */
function drift(view: EditorView): number {
  const { viewport, state } = view;
  // The ends of the selection are always in the page, so a run can end there too.
  const { anchor, head } = state.selection.main;
  const ends = new Set([viewport.from]);
  for (const position of [anchor, head]) {
    const { from } = view.lineBlockAt(position);
    if (from < viewport.from) ends.add(from);
  }
  let sum = 0;
  for (const end of ends)
    if (end > 0) sum += view.lineBlockAt(end - 1).bottom - view.lineBlockAt(end).top;
  return sum;
}

const widgetOf = ({ value }: Range<Decoration>) => value.spec.widget as Spacer;

function isSame(x: DecorationSet, y: DecorationSet): boolean {
  if (x.size !== y.size) return false;
  const [i, j] = [x.iter(), y.iter()];
  for (; i.value && j.value; i.next(), j.next())
    if (i.from !== j.from || !i.value.eq(j.value)) return false;
  return true;
}

/** Far more than it takes for the estimates to settle. */
const MOST_PASSES = 10;

/** With `isNew`, the spacers that are there were made for another comparison. */
export function alignEditors(
  a: EditorView,
  b: EditorView,
  shown: Shown | null,
  isNew: boolean,
): void {
  for (let pass = 1; pass <= MOST_PASSES; pass++) {
    const pageA = linesInPage(a);
    const pageB = linesInPage(b);
    const points = shown ? pointsOf(shown, pageA, pageB, startsInPage(a)) : [];
    const measured = sectionOf(points, (x) => contains(pageA, x.a) && contains(pageB, x.b));
    // What is far away can stay as it is for as long as the comparison does. The
    // exception is when the sides are so far apart that they share no line here.
    const rough = isNew || !measured ? EVERYTHING : sectionOf(points, (x) => x.isNear);

    const keepPlaces = pass > 1 || !isNew;
    const hasMoved = level(a, b, points, rough, measured, keepPlaces);
    // The estimates have changed along with it, so see whether it is still right.
    if (hasMoved && pass < MOST_PASSES) continue;
    if (measured) level(a, b, points, measured, null, false);

    // Spacers can push lines out of the page, and others into it.
    if (isSameLines(pageA, linesInPage(a)) && isSameLines(pageB, linesInPage(b))) return;
  }
}

/** The points from one index to another, and with them the lines in between. */
type Section = [first: number, last: number];

const EVERYTHING: Section = [0, Number.POSITIVE_INFINITY];

function sectionOf(points: Point[], includes: (point: Point) => boolean): Section | null {
  const first = points.findIndex(includes);
  return first < 0 ? null : [first, points.findLastIndex(includes)];
}

/** Level the points of one section, except for those of another. Tells whether anything moved. */
function level(
  a: EditorView,
  b: EditorView,
  points: Point[],
  section: Section | null,
  except: Section | null,
  keepPlaces: boolean,
): boolean {
  if (!section) return false;
  const linesOf = (side: 'a' | 'b', [first, last]: Section): Lines => [
    first === 0 ? 0 : points[first][side],
    points[last]?.[side] ?? last,
  ];
  const covers = (side: 'a' | 'b') => {
    const own = linesOf(side, section);
    const others = except && linesOf(side, except);
    return (line: number) => contains(own, line) && !(others && contains(others, line));
  };
  const walkA = new Walk(a, covers('a'));
  const walkB = new Walk(b, covers('b'));
  for (let i = section[0]; i <= section[1] && i < points.length; i++) {
    if (except && contains(except, i)) continue;
    const point = points[i];
    const gap = walkA.top(point.a) - walkB.top(point.b);
    if (gap < -EPSILON) walkA.add(point.a, -gap, point.kind);
    else if (gap > EPSILON) walkB.add(point.b, gap, point.kind);
  }
  return [walkA.finish(keepPlaces), walkB.finish(keepPlaces)].some(Boolean);
}

function linesInPage({ state: { doc }, viewport }: EditorView): Lines {
  return [doc.lineAt(viewport.from).number - 1, doc.lineAt(viewport.to).number];
}

/** The same without what is folded away: of a fold, only its first line. */
const startsInPage = ({ state: { doc }, viewportLineBlocks }: EditorView): number[] =>
  viewportLineBlocks.map((block) => doc.lineAt(block.from).number - 1);

/**
 * Changes outside the page to line up. With more of them than this, some are
 * left out. The next one that isn't makes up for the difference.
 */
const FAR_LIMIT = 400;

/** Everything that has to be level, from top to bottom. */
function pointsOf(
  { comparison, options }: Shown,
  inA: Lines,
  inB: Lines,
  startsInA: number[],
): Point[] {
  const { blocks, linesA, linesB } = comparison;
  const points: Point[] = [];
  // Lines that count as equal can still wrap differently once their spacing is
  // allowed to differ, so then every one of them in the page is checked.
  const inexact = Boolean(options.ignoreCase || options.ignoreWhitespace);

  let endA = 0;
  let endB = 0;
  /** Whether the last change was left out. */
  let isOwed = false;
  /** Index in `startsInA`. */
  let next = 0;
  const addUnchanged = (untilA: number) => {
    // The first line in the page on both sides. All before it are estimates.
    const start = Math.max(inA[0], inB[0] - endB + endA);
    if (start >= untilA) return;
    const add = (a: number) => points.push({ a, b: a - endA + endB, kind: 'pad', isNear });
    const isNear = true;
    if (start >= endA) {
      add(start);
      isOwed = false;
    }
    if (!inexact) {
      // And the last one, or a spacer from before could stay in between.
      const last = Math.min(untilA - 1, inA[1], inB[1] - endB + endA);
      if (last > Math.max(start, endA)) add(last);
      return;
    }
    while (startsInA[next] <= Math.max(start, endA)) next++;
    while (startsInA[next] < untilA) add(startsInA[next++]);
  };

  const stride = Math.ceil(blocks.length / FAR_LIMIT);
  for (const [index, { a0, a1, b0, b1, rows }] of blocks.entries()) {
    addUnchanged(a0);
    const isNear = (a1 >= inA[0] && a0 <= inA[1]) || (b1 >= inB[0] && b0 <= inB[1]);
    if (isNear) {
      let a = a0;
      let b = b0;
      for (const row of rows) {
        const isInPage = contains(inA, row.a) || contains(inB, row.b);
        if (isInPage) {
          if (isOwed || row.a !== a || row.b !== b)
            points.push({ a: row.a, b: row.b, kind: 'absent', isNear });
          // A line that wraps on one side is evened out right below itself.
          points.push({ a: row.a + 1, b: row.b + 1, kind: 'pad', isNear });
        }
        isOwed = !isInPage;
        a = row.a + 1;
        b = row.b + 1;
      }
      if (isOwed || a !== a1 || b !== b1) points.push({ a: a1, b: b1, kind: 'absent', isNear });
      isOwed = false;
    } else {
      isOwed = index % stride !== 0;
      if (!isOwed) points.push({ a: a1, b: b1, kind: 'absent', isNear });
    }
    endA = a1;
    endB = b1;
  }
  addUnchanged(linesA);
  const isNear = linesA <= inA[1] || linesB <= inB[1];
  points.push({ a: linesA, b: linesB, kind: 'pad', isNear });
  return points;
}
