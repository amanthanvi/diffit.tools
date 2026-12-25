import type { EditorView } from '@codemirror/view';
import type { Page } from '@playwright/test';
import { type Block, compareTexts } from '../src/diff/compare.ts';
import { random } from '../src/diff/testing.ts';
import { expect, test } from './fixtures.ts';

/**
 * Edits, undo, folds, swaps and changes of view in an order nobody would think
 * of. After every step the page is held against a comparison made from scratch.
 */

declare global {
  interface Window {
    editors: () => EditorView[];
  }
}

interface Seen {
  text: string;
  lines: { line: number; top: number; isMarked: boolean }[];
  /** First and last line of what is folded away. */
  folds: [number, number][];
}

/** What is on screen, once the page has had time to draw it. */
const look = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const box = document.querySelector('#scroller')!.getBoundingClientRect();
    const [a, b] = window.editors().map((view): Seen => {
      const { doc } = view.state;
      const lines: Seen['lines'] = [];
      for (const element of view.contentDOM.querySelectorAll('.cm-line')) {
        const { top, bottom } = element.getBoundingClientRect();
        if (top === bottom || bottom < box.top || top > box.bottom) continue;
        const line = doc.lineAt(view.posAtDOM(element)).number - 1;
        lines.push({ line, top, isMarked: element.matches('.removed, .added') });
      }
      const folds = view.viewportLineBlocks
        .map(({ from, to }): [number, number] => [doc.lineAt(from).number, doc.lineAt(to).number])
        .filter(([first, last]) => last > first)
        .map(([first, last]): [number, number] => [first - 1, last - 1]);
      return { text: doc.toString(), lines, folds };
    });
    const isOn = (name: string) =>
      document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.checked;
    const number = (id: string) =>
      Number(document.querySelector(id)!.textContent!.replace(/\D/g, ''));
    return {
      a,
      b,
      layout: document.querySelector<HTMLElement>('#scroller')!.dataset.layout,
      hasResult: !document.querySelector<HTMLElement>('#result')!.hidden,
      removed: number('#removed-count'),
      added: number('#added-count'),
      options: { ignoreWhitespace: isOn('ignoreWhitespace'), ignoreCase: isOn('ignoreCase') },
    };
  });

function problems(seen: Awaited<ReturnType<typeof look>>): string[] {
  const { a, b, layout, hasResult } = seen;
  if (!a.text || !b.text) return hasResult ? ['shows a result for an empty side'] : [];
  const { blocks, linesA, linesB, removed, added } = compareTexts(a.text, b.text, seen.options);
  const changes = blocks.filter((block) => !block.ignored);
  if (hasResult !== changes.length > 0) return [`${changes.length} changes, shown: ${hasResult}`];
  const found: string[] = [];
  if (hasResult && (seen.removed !== removed || seen.added !== added))
    found.push(`counts −${seen.removed} +${seen.added}, should be −${removed} +${added}`);

  const changed = { a: new Set<number>(), b: new Set<number>() };
  for (const { a0, a1, b0, b1 } of changes) {
    for (let line = a0; line < a1; line++) changed.a.add(line);
    for (let line = b0; line < b1; line++) changed.b.add(line);
  }
  for (const side of layout === 'inline' ? (['b'] as const) : (['a', 'b'] as const)) {
    for (const { line, isMarked } of seen[side].lines)
      if (isMarked !== changed[side].has(line))
        found.push(`${side}${line + 1} is ${isMarked ? '' : 'not '}marked`);
    for (const [first, last] of seen[side].folds)
      for (let line = first; line <= last; line++)
        if (changed[side].has(line)) found.push(`${side}${line + 1} is changed and hidden`);
  }
  if (layout === 'split') {
    const tops = new Map(b.lines.map(({ line, top }) => [line, top]));
    const partner = partners(blocks, linesA, linesB);
    for (const { line, top } of a.lines) {
      const other = tops.get(partner.get(line) ?? -1);
      if (other !== undefined && Math.abs(other - top) >= 1)
        found.push(`a${line + 1} is ${Math.round(other - top)}px off`);
    }
  }
  return found.slice(0, 5);
}

/** For each unchanged line of the original, the line it equals. */
function partners(blocks: Block[], linesA: number, linesB: number): Map<number, number> {
  const pairs = new Map<number, number>();
  let [a, b] = [0, 0];
  for (const { a0, a1, b1 } of [...blocks, { a0: linesA, a1: linesA, b1: linesB }]) {
    while (a < a0) pairs.set(a++, b++);
    [a, b] = [a1, b1];
  }
  return pairs;
}

const WORDS = ['alpha', 'beta', '', '  ', '}', 'return x;', 'é日本', 'a long line '.repeat(20)];

// Others can be tried with `SEEDS=5,6,7 pnpm e2e random`.
const SEEDS = process.env.SEEDS?.split(',').map(Number);

for (const [size, seed, steps] of [
  ...(SEEDS ?? [1, 2, 4]).map((seed) => [90, seed, 120]),
  // Long enough to be compared in the worker.
  ...(SEEDS ?? [3, 72]).map((seed) => [9000, seed, 60]),
]) {
  test(`stays right through random edits of ${size} lines, seed ${seed}`, async ({ app, page }) => {
    test.setTimeout(120_000);
    const below = random(seed);
    const pick = <T>(from: readonly T[]) => from[below(from.length)];
    const part = () => below(10_000) / 10_000;
    await page.addInitScript(() => {
      // CodeMirror has no public way to get from an element to its editor.
      window.editors = () =>
        [...document.querySelectorAll('.cm-content')].map(
          (element) => (element as unknown as { cmTile: { view: EditorView } }).cmTile.view,
        );
    });

    const edit = (side: number, from: number, to: number, insert: string) =>
      page.evaluate(
        ([side, from, to, insert]) => {
          const view = window.editors()[side];
          const at = (x: number) => Math.floor(x * view.state.doc.length);
          view.dispatch({
            changes: { from: at(Math.min(from, to)), to: at(Math.max(from, to)), insert },
            userEvent: 'input',
          });
        },
        [side, from, to, insert] as const,
      );
    const click = (selector: string) =>
      page.evaluate(
        ([selector, x]) => {
          const all = document.querySelectorAll<HTMLElement>(selector);
          all[Math.floor(x * all.length)]?.click();
        },
        [selector, part()] as const,
      );
    const fill = async () => {
      const lines = Array.from(
        { length: size + below(size) },
        (_, i) => (below(10) < 7 ? `row ${i} ` : '') + pick(WORDS),
      );
      const edited = lines.flatMap((line) => {
        const dice = below(20);
        return dice === 0
          ? []
          : dice === 1
            ? [line, pick(WORDS)]
            : dice === 2
              ? [`${line}!`]
              : [line];
      });
      await edit(0, 0, 1, lines.join('\n'));
      await edit(1, 0, 1, edited.join('\n'));
    };
    const type = () => {
      const at = part();
      return edit(below(2), at, at, pick(['x', '\n', '\n\n', 'new\nlines\n', ' ']));
    };
    const remove = () => {
      const at = part();
      return edit(below(2), at, Math.min(1, at + 300 / (size * 40)), '');
    };
    const press = async () => {
      await page.evaluate((side) => window.editors()[side].focus(), below(2));
      const undo = 'ControlOrMeta+z';
      await page.keyboard.press(
        pick([
          undo,
          undo,
          undo,
          'ControlOrMeta+Shift+Z',
          'F7',
          'Shift+F7',
          'Backspace',
          'PageDown',
        ]),
      );
    };
    const scroll = () =>
      page.evaluate((x) => {
        const scroller = document.querySelector('#scroller')!;
        scroller.scrollTop = x * scroller.scrollHeight;
      }, part());
    const takeOne = () => click('#channel [data-take]');
    const actions = {
      type,
      typeMore: type,
      remove,
      removeMore: remove,
      cut: () => edit(below(2), part(), part(), ''),
      press,
      pressMore: press,
      take: takeOne,
      takeMore: takeOne,
      scroll,
      scrollMore: scroll,
      swap: () => click('#swap'),
      unfold: () => click('.fold'),
      hide: () => click('input[name="hideUnchanged"]'),
      wrap: () => click('input[name="wrap"]'),
      view: () => click('input[name="view"]'),
      ignore: () => click('input[name^="ignore"]'),
      resize: () => page.setViewportSize({ width: 800 + below(700), height: 600 + below(400) }),
      ...(size < 1000 && { fill }),
    };

    await app.open();
    await fill();
    const done: string[] = [];
    for (let step = 0; step < steps; step++) {
      const name = pick(Object.keys(actions) as (keyof typeof actions)[]);
      done.push(name);
      await actions[name]!();
      // Now and then, several in a row without waiting for the result.
      if (below(4) === 0) continue;
      await expect
        .poll(async () => problems(await look(page)), {
          message: `after step ${step}: ${done.slice(-8).join(', ')}`,
          intervals: [50, 100, 250],
          timeout: 15_000,
        })
        .toEqual([]);
    }
  });
}
