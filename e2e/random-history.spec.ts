import { random } from '../src/diff/testing.ts';
import { App, expect, linkTo, test } from './fixtures.ts';

/**
 * Typing, links, Back, reloads, deletions and other tabs, in an order nobody
 * would think of. A model says what has to be on screen and in the list.
 */

interface Work {
  a: string;
  b: string;
  isListed?: boolean;
}

/** One step in the browser's history. */
interface Entry {
  work: Work;
  /** What the address itself holds, if it is a link. */
  link?: Work;
}

const titleOf = ({ a, b }: Work) => b || a;
const isSame = (x: Work, y: Work) => x.a === y.a && x.b === y.b;

// Others can be tried with `SEEDS=5,6,7 pnpm e2e random-history`.
const SEEDS = process.env.SEEDS?.split(',').map(Number) ?? [1, 4, 305];

for (const seed of SEEDS) {
  test(`always shows the right text, seed ${seed}`, async ({ app, page, context }) => {
    test.setTimeout(120_000);
    // The real clipboard is shared with everything else on the computer.
    await context.addInitScript(() => {
      navigator.clipboard.write = async () => {};
    });
    const below = random(seed);
    const pick = <T>(from: readonly T[]) => from[below(from.length)];

    const works: Work[] = [];
    const add = (work: Work) => {
      works.push(work);
      return work;
    };
    let entries: Entry[] = [{ work: add({ a: '', b: '' }) }];
    let at = 0;
    let hasList = true;
    let count = 0;
    const done: string[] = [];

    const edit = (work: Work, change: Partial<Work>) => {
      Object.assign(work, change);
      work.isListed = hasList && titleOf(work) !== '';
    };
    /** Another entry of the history is on screen now. */
    const arrive = (index: number) => {
      at = index;
      const entry = entries[at];
      // An address keeps its text, also when the comparison has changed since.
      if (entry.link && !isSame(entry.link, entry.work)) entry.work = add({ ...entry.link });
    };
    const follow = (entry: Entry) => {
      entries = [...entries.slice(0, at + 1), entry];
      arrive(at + 1);
    };
    const lose = (work: Work) => {
      work.isListed = false;
      if (work !== entries[at].work) Object.assign(work, { a: '', b: '' });
    };
    /** Listed comparisons that can be told apart by their title. */
    const listed = () => {
      const all = works.filter((x) => x.isListed);
      return all.filter((x) => all.every((y) => x === y || titleOf(x) !== titleOf(y)));
    };

    const other = new App(await context.newPage());
    /** Open the list, wait until it is up to date, and close it again if it is still open. */
    const withList = async (tab: App, action: () => Promise<unknown>) => {
      const menu = tab.page.locator('#recent-menu');
      await tab.page.evaluate(() => {
        document.querySelector('#recent-list')!.innerHTML = '<li data-outdated></li>';
      });
      await tab.page.getByRole('button', { name: 'Recent' }).click();
      await expect(tab.page.locator('[data-outdated]')).toHaveCount(0);
      await action();
      if (await menu.isVisible()) await tab.page.keyboard.press('Escape');
    };
    const choose = (tab: App, work: Work) =>
      tab.page.locator('#recent-list .title').getByText(titleOf(work), { exact: true }).click();
    const checkList = () =>
      withList(app, async () => {
        const titles = await page.locator('#recent-list .title').allTextContents();
        const expected = works.filter((x) => x.isListed).map(titleOf);
        const message = `the list after ${done.slice(-12).join(', ')}`;
        expect(titles.sort(), message).toEqual(expected.sort());
      });
    const deleteAll = (tab: App) =>
      withList(tab, async () => {
        const button = tab.page.getByRole('button', { name: 'Delete all' });
        if (!(await button.isVisible())) return;
        await button.click();
        for (const work of works) lose(work);
        await tab.page.waitForTimeout(50);
      });
    const type = async () => {
      const { work } = entries[at];
      entries[at].link = undefined;
      edit(work, { b: `text ${++count}` });
      await app.b.fill(work.b);
    };
    const back = (steps: number) => async () => {
      if (at < steps) return;
      arrive(at - steps);
      await page.evaluate((n) => window.history.go(-n), steps);
    };

    const actions = {
      type,
      typeMore: type,
      typeAgain: type,
      link: async () => {
        const link = { a: `a${++count}`, b: `link ${count}` };
        const address = await linkTo(link);
        await page.evaluate((to) => location.assign(to), address);
        follow({ work: add({ ...link }), link });
      },
      oldLink: async () => {
        const link = { a: `a${++count}`, b: `old link ${count}` };
        const data = btoa(JSON.stringify({ left: link.a, right: link.b, syntax: 'text' }));
        await page.goto(`/?data=${encodeURIComponent(data)}`);
        follow({ work: add({ ...link }), link });
      },
      copyLink: async () => {
        const { work } = entries[at];
        if (titleOf(work) === '') return;
        await page.getByRole('button', { name: 'Copy link' }).click();
        await expect.poll(() => page.evaluate(() => location.hash)).toContain('#d=');
        entries[at].link = { a: work.a, b: work.b };
      },
      /** As with a bookmark. Another path, because the same address would be a reload. */
      openSiteAgain: async () => {
        await page.goto(new URL(page.url()).pathname === '/' ? '/diff' : '/');
        follow({ work: entries[at].work });
      },
      back: back(1),
      backMore: back(1),
      backTwice: back(2),
      forward: async () => {
        if (at === entries.length - 1) return;
        arrive(at + 1);
        await page.evaluate(() => window.history.forward());
      },
      reload: () => page.reload(),
      reloadMore: () => page.reload(),
      leaveSite: async () => {
        await page.goto('/robots.txt');
        entries = entries.slice(0, at + 1);
        await page.goBack();
      },
      startNew: async () => {
        await page.getByRole('button', { name: 'New' }).click();
        entries[at] = { work: add({ a: '', b: '' }) };
      },
      swapTwice: async () => {
        const { work } = entries[at];
        if (titleOf(work) === '') return;
        entries[at].link = undefined;
        await page.getByRole('button', { name: 'Swap' }).click();
        await page.getByRole('button', { name: 'Swap' }).click();
        edit(work, {});
      },
      swapAndUndo: async () => {
        const { work } = entries[at];
        if (titleOf(work) === '') return;
        entries[at].link = undefined;
        await page.getByRole('button', { name: 'Swap' }).click();
        await pick([app.a, app.b]).focus();
        await page.keyboard.press('ControlOrMeta+z');
        edit(work, {});
      },
      checkList,
      openRecent: async () => {
        await checkList();
        const choices = listed();
        if (choices.length === 0) return;
        const work = pick(choices);
        await withList(app, () => choose(app, work));
        // Choosing the one that is open does nothing.
        if (work !== entries[at].work) entries[at] = { work };
      },
      deleteOne: async () => {
        const choices = listed();
        if (choices.length === 0) return;
        const work = pick(choices);
        await withList(app, () =>
          page.getByRole('button', { name: `Delete ${titleOf(work)}`, exact: true }).click(),
        );
        lose(work);
      },
      deleteAll: () => deleteAll(app),
      deleteAllElsewhere: () => deleteAll(other),
      toggleList: () =>
        withList(app, async () => {
          hasList = !hasList;
          await page.getByRole('checkbox', { name: 'Keep recent' }).setChecked(hasList);
          const { work } = entries[at];
          if (hasList) edit(work, {});
          else for (const each of works) lose(each);
          await page.waitForTimeout(150);
        }),
      settingElsewhere: () =>
        other.page.evaluate(() => document.querySelector<HTMLElement>('[name="wrap"]')!.click()),
      editElsewhere: async () => {
        const choices = listed().filter((x) => x !== entries[at].work);
        if (choices.length === 0) return;
        const work = pick(choices);
        // Whatever this tab still has to save has to be there first.
        await checkList();
        await withList(other, () => choose(other, work));
        await expect(other.page.getByRole('button', { name: 'Copy link' })).toBeEnabled();
        edit(work, { b: `elsewhere ${++count}` });
        await other.b.fill(work.b);
        await withList(other, async () => {});
        // So that it is not open there anymore.
        await other.page.getByRole('button', { name: 'New' }).click();
      },
      duplicateTab: async () => {
        const { work } = entries[at];
        // Before the text is saved, a copy of the tab has nothing to show.
        await page.waitForTimeout(800);
        const [page2] = await Promise.all([
          context.waitForEvent('page'),
          page.evaluate(() => void window.open(location.href)),
        ]);
        const copy = new App(page2);
        await expect(copy.b).toHaveText(work.b || /Paste/);
        const own = add({ ...work });
        edit(own, { b: `copy ${++count}` });
        await copy.b.fill(own.b);
        if (below(2)) await page2.reload();
        await expect(copy.b).toHaveText(own.b);
        await page2.waitForTimeout(700);
        await withList(copy, async () => {});
        await page2.close();
      },
      /** Another tab saves something large. */
      busyStorage: () =>
        other.page.evaluate(() => {
          const request = indexedDB.open('diffit');
          request.onsuccess = () => {
            const stores = ['comparisons', 'summaries'];
            const store = request.result.transaction(stores, 'readwrite').objectStore(stores[0]);
            const end = performance.now() + 700;
            const keepBusy = () => {
              if (performance.now() < end) store.get('nothing').onsuccess = keepBusy;
              else request.result.close();
            };
            keepBusy();
          };
        }),
    };

    await other.open();
    await app.open();
    for (let step = 0; step < 50; step++) {
      const name = pick(Object.keys(actions) as (keyof typeof actions)[]);
      done.push(name);
      await actions[name]();
      // Now and then, go on without waiting for the result. Or give it time to be saved.
      const dice = below(5);
      if (dice === 0 && name.startsWith('type')) continue;
      const read = () =>
        page
          .evaluate(() =>
            ['a', 'b'].map((side) =>
              [...document.querySelectorAll(`#pane-${side} .cm-line`)]
                .map((line) => (line.querySelector('.cm-placeholder') ? '' : line.textContent))
                .join('\n'),
            ),
          )
          .catch(() => 'on its way to another page');
      const { a, b } = entries[at].work;
      await expect
        .poll(read, { message: `after step ${step}: ${done.slice(-12).join(', ')}` })
        .toEqual([a, b]);
      if (dice === 1) await page.waitForTimeout(800);
    }
    await checkList();
  });
}
