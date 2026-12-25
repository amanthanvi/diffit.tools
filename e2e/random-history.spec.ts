import { random } from '../src/diff/testing.ts';
import { App, expect, linkTo, test } from './fixtures.ts';

/**
 * Typing, links, Back, reloads and deletions in an order nobody would think of.
 * A model of the browser's history says what has to be on screen after each.
 */

interface Work {
  text: string;
  /** The address still holds it, so it can't get lost. */
  isLink?: boolean;
  isListed?: boolean;
}

// Others can be tried with `SEEDS=5,6,7 pnpm e2e random-history`.
const SEEDS = process.env.SEEDS?.split(',').map(Number) ?? [1, 4, 9];

for (const seed of SEEDS) {
  test(`always shows the right text, seed ${seed}`, async ({ app, page, context }) => {
    test.setTimeout(120_000);
    const below = random(seed);
    const pick = <T>(from: readonly T[]) => from[below(from.length)];

    const works: Work[] = [{ text: '' }];
    let history = [works[0]];
    let at = 0;
    let hasList = true;
    let count = 0;
    const done: string[] = [];
    const add = (work: Work) => {
      works.push(work);
      return work;
    };
    /** The user emptied the list. Only what is on screen, or in an address, is left. */
    const forget = () => {
      for (const work of works) {
        work.isListed = false;
        if (work !== history[at] && !work.isLink) work.text = '';
      }
    };
    const follow = (work: Work) => {
      history = [...history.slice(0, at + 1), add(work)];
      at++;
    };

    const other = new App(await context.newPage());
    const menu = async (tab: App, action: () => Promise<unknown>) => {
      const list = tab.page.locator('#recent-menu');
      await tab.page.getByRole('button', { name: 'Recent' }).click();
      await expect(list).toBeVisible();
      await action();
      if (await list.isVisible()) await tab.page.keyboard.press('Escape');
    };
    const deleteAll = (tab: App) =>
      menu(tab, async () => {
        // The list is there a moment after the menu.
        await tab.page.waitForTimeout(150);
        const button = tab.page.getByRole('button', { name: 'Delete all' });
        if (!(await button.isVisible())) return;
        await button.click();
        await expect(tab.page.locator('#recent-list li')).toHaveCount(0);
        forget();
      });
    const type = async () => {
      const work = history[at];
      work.text = `text ${++count}`;
      work.isLink = false;
      work.isListed = hasList;
      await app.b.fill(work.text);
    };

    const actions = {
      type,
      typeMore: type,
      typeAgain: type,
      link: async () => {
        const text = `link ${++count}`;
        const address = await linkTo({ a: 'a', b: text });
        await page.evaluate((to) => location.assign(to), address);
        follow({ text, isLink: true });
      },
      oldLink: async () => {
        const text = `old link ${++count}`;
        const data = btoa(JSON.stringify({ left: 'a', right: text, syntax: 'text' }));
        await page.goto(`/?data=${encodeURIComponent(data)}`);
        follow({ text, isLink: true });
      },
      back: async () => {
        if (at === 0) return;
        at--;
        await page.goBack();
      },
      backMore: async () => {
        if (at < 2) return;
        at -= 2;
        await page.evaluate(() => window.history.go(-2));
      },
      forward: async () => {
        if (at === history.length - 1) return;
        at++;
        await page.goForward();
      },
      reload: () => page.reload(),
      reloadMore: () => page.reload(),
      leaveSite: async () => {
        await page.goto('/robots.txt');
        history = history.slice(0, at + 1);
        await page.goBack();
      },
      startNew: async () => {
        await page.getByRole('button', { name: 'New' }).click();
        history[at] = add({ text: '' });
      },
      openRecent: () =>
        menu(app, async () => {
          const titles = page.locator('#recent-list .title');
          const listed = works.filter((x) => x.isListed && x.text).map((x) => x.text);
          await expect
            .poll(async () => (await titles.allTextContents()).sort(), {
              message: `the list after ${done.slice(-10).join(', ')}`,
            })
            .toEqual(listed.sort());
          if (listed.length === 0) return;
          const text = pick(listed);
          await titles.getByText(text, { exact: true }).click();
          history[at] = works.find((x) => x.text === text)!;
        }),
      deleteAll: () => deleteAll(app),
      deleteAllElsewhere: () => deleteAll(other),
      toggleList: () =>
        menu(app, async () => {
          hasList = !hasList;
          await page.getByRole('checkbox', { name: 'Keep recent' }).setChecked(hasList);
          if (!hasList) forget();
          else history[at].isListed = true;
          await page.waitForTimeout(150);
        }),
      settingElsewhere: () =>
        other.page.evaluate(() => document.querySelector<HTMLElement>('[name="wrap"]')!.click()),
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
    for (let step = 0; step < 60; step++) {
      const name = pick(Object.keys(actions) as (keyof typeof actions)[]);
      done.push(name);
      await actions[name]();
      // Now and then, go on without waiting for the result. Or give it time to be saved.
      const dice = below(5);
      if (dice === 0 && name.startsWith('type')) continue;
      await expect
        .poll(
          () =>
            page
              .evaluate(() =>
                [...document.querySelectorAll('#pane-b .cm-line')]
                  .map((line) => (line.querySelector('.cm-placeholder') ? '' : line.textContent))
                  .join('\n'),
              )
              .catch(() => 'on its way to another page'),
          { message: `after step ${step}: ${done.slice(-10).join(', ')}` },
        )
        .toBe(history[at].text);
      if (dice === 1) await page.waitForTimeout(800);
    }
  });
}
