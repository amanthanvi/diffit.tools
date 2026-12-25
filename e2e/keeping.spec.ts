import { readFile } from 'node:fs/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { App, dropFiles, expect, file, linkTo, numbered, test } from './fixtures.ts';

/** The user's text is never lost, and never replaced by an older one. */

const openInSameTab = (page: Page, address: string) =>
  page.evaluate((to) => location.assign(to), address);
const saved = (page: Page) =>
  expect.poll(() => page.evaluate(() => sessionStorage.getItem('diffit:id'))).toBeTruthy();
const titles = (page: Page) => page.locator('#recent-list .title');

async function openRecent(page: Page) {
  await page.getByRole('button', { name: 'Recent' }).click();
  await expect(page.locator('#recent-menu')).toBeVisible();
}
async function keepRecent(page: Page, on: boolean) {
  await openRecent(page);
  await page.getByRole('checkbox', { name: 'Keep recent comparisons' }).setChecked(on);
  await page.keyboard.press('Escape');
}
/** Like "Duplicate tab", this copies the session. */
async function duplicate(page: Page, context: BrowserContext) {
  const [copy] = await Promise.all([
    context.waitForEvent('page'),
    page.evaluate(() => void window.open(location.href)),
  ]);
  return new App(copy);
}

for (const isKept of [true, false]) {
  test(`Back returns to the work a link replaced, with the list ${isKept ? 'on' : 'off'}`, async ({
    app,
    page,
  }) => {
    await app.open();
    await keepRecent(page, isKept);
    await app.compare('mine', 'my own work');
    await openInSameTab(page, await linkTo({ a: 'link', b: 'first link' }));
    await expect(app.b).toHaveText('first link');
    // An edit takes the link out of the address, so both entries look the same.
    await app.b.fill('first link, edited');
    await openInSameTab(page, await linkTo({ a: 'link', b: 'second link' }));
    await expect(app.b).toHaveText('second link');

    await page.goBack();
    await expect(app.b).toHaveText('first link, edited');
    await page.goBack();
    await expect(app.b).toHaveText('my own work');
    await app.b.fill('my own work, edited');
    await page.reload();
    await expect(app.b).toHaveText('my own work, edited');
    await page.goForward();
    await expect(app.b).toHaveText('first link, edited');
    await page.goForward();
    await expect(app.b).toHaveText('second link');
  });

  test(`Back works after an old link too, with the list ${isKept ? 'on' : 'off'}`, async ({
    app,
    page,
  }) => {
    await app.open();
    await keepRecent(page, isKept);
    await app.compare('mine', 'my own work');
    const data = btoa(JSON.stringify({ left: 'old', right: 'an old link', syntax: 'text' }));
    await app.open(`/?data=${encodeURIComponent(data)}`);
    await expect(app.b).toHaveText('an old link');
    await page.goBack();
    await expect(app.b).toHaveText('my own work');
  });

  test(`a reload keeps what was typed last, with the list ${isKept ? 'on' : 'off'}`, async ({
    app,
    page,
  }) => {
    await app.open();
    await keepRecent(page, isKept);
    await app.compare('one', 'two');
    await page.reload();
    await expect(app.b).toHaveText('two');
    await app.b.fill('three');
    await page.reload();
    await expect(app.b).toHaveText('three');
    await openRecent(page);
    await expect(titles(page)).toHaveText(isKept ? ['three'] : []);
  });
}

test('a reload never goes back to an older text because the newer one is large', async ({
  app,
  page,
}) => {
  await app.open();
  await app.compare('small', 'older');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['older']);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    for (const name of ['a.log', 'b.log'])
      dataTransfer.items.add(new File([`${name}\n${'some line\n'.repeat(700_000)}`], name));
    const at = { dataTransfer, clientX: 100, clientY: 300, bubbles: true, cancelable: true };
    document.querySelector('#pane-a')!.dispatchEvent(new DragEvent('drop', at));
  });
  await expect(app.b).toContainText('b.log');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['a.log, b.log']);
  await page.reload();
  await expect(app.b).toContainText('b.log', { timeout: 15_000 });
});

test('asks before leaving with a text that fits nowhere', async ({ app, page }) => {
  await page.addInitScript(() => {
    indexedDB.open = () => {
      throw new Error('blocked');
    };
  });
  await app.open();
  await app.compare('a', 'line of text\n'.repeat(600_000));
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    dialog.accept();
  });
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
  await app.compare('a', 'short');
  await page.reload();
  await expect(app.b).toHaveText('short');
  expect(asked).toHaveLength(1);
});

test('deleting everything empties the list for good, and leaves the screen alone', async ({
  app,
  page,
}) => {
  await app.open();
  await app.compare('a', 'still here');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete all' }).click();
  await expect(titles(page)).toHaveCount(0);
  await page.reload();
  await expect(app.b).toHaveText('still here');
  await openRecent(page);
  await expect(page.locator('#recent-empty')).toBeVisible();
  await expect(titles(page)).toHaveCount(0);
});

test('works on after the browser cleared the data of the site', async ({ app, page, context }) => {
  await app.open();
  await app.compare('a', 'before');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  const devtools = await context.newCDPSession(page);
  const origin = new URL(page.url()).origin;
  await devtools.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
  await app.b.fill('after');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['after']);
  await page.reload();
  await expect(app.b).toHaveText('after');
});

test('newer comparisons push out old ones, but not one that is open', async ({
  app,
  page,
  context,
}) => {
  await app.open();
  await app.compare('a', 'open all along');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  await page.evaluate(async () => {
    const request = indexedDB.open('diffit');
    await new Promise((resolve) => {
      request.onsuccess = resolve;
    });
    const stores = ['comparisons', 'summaries'];
    const transaction = request.result.transaction(stores, 'readwrite');
    for (let i = 0; i < 60; i++) {
      const [id, at] = [`other-${i}`, Date.now() + 60_000 + i];
      transaction.objectStore('comparisons').put({ id, at, a: 'x', b: `newer ${i}` });
      transaction.objectStore('summaries').put({ id, at, title: `newer ${i}`, size: 10 });
    }
    await new Promise((resolve) => {
      transaction.oncomplete = resolve;
    });
    request.result.close();
  });
  const other = new App(await context.newPage());
  await other.open();
  await other.a.fill('makes the list tidy up');
  await openRecent(other.page);
  await expect(titles(other.page).filter({ hasText: 'newer' })).toHaveCount(50);
  await expect(titles(other.page).last()).toHaveText('open all along');
});

test('a duplicated tab gets its own copy, and nothing typed into it is lost', async ({
  app,
  page,
  context,
}) => {
  await app.open();
  await app.compare('a', 'first tab');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  const copy = await duplicate(page, context);
  await expect(copy.b).toHaveText('first tab');
  // At once, before the copy can know that another tab has the same text open.
  await copy.b.fill('second tab');
  await openRecent(copy.page);
  await expect(titles(copy.page)).toHaveText(['second tab', 'first tab']);
  for (const [tab, text] of [
    [app, 'first tab'],
    [copy, 'second tab'],
  ] as const) {
    await tab.page.reload();
    await expect(tab.b).toHaveText(text);
  }
});

test('typing right after opening a recent comparison is not undone by it', async ({
  app,
  page,
  context,
}) => {
  await app.open();
  await app.compare('a', 'shared by two');
  await saved(page);
  await openRecent(page);
  const other = new App(await context.newPage());
  await other.open();
  await openRecent(other.page);
  await titles(other.page).first().click();
  await expect(other.b).toHaveText('shared by two');
  await other.b.fill('typed at once');
  await other.page.waitForTimeout(1200);
  await expect(other.b).toHaveText('typed at once');
  await expect(app.b).toHaveText('shared by two');
  await openRecent(other.page);
  await expect(titles(other.page)).toHaveText(['typed at once', 'shared by two']);
});

test('turning the list off counts in every tab', async ({ app, page, context }) => {
  await app.open();
  const other = new App(await context.newPage());
  await other.open();
  await other.compare('a', 'secret');
  await openRecent(other.page);
  await expect(titles(other.page)).toHaveCount(1);
  await other.page.keyboard.press('Escape');

  await page.bringToFront();
  await keepRecent(page, false);
  await other.page.bringToFront();
  await other.b.fill('another secret');
  await other.option('Wrap long lines', false);
  await other.page.waitForTimeout(900);
  await openRecent(page);
  await expect(titles(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Keep recent' })).not.toBeChecked();
  await page.reload();
  await openRecent(page);
  await expect(page.getByRole('checkbox', { name: 'Keep recent' })).not.toBeChecked();
});

test('clearing both sides and reloading leaves nothing in the list', async ({ app, page }) => {
  await app.open();
  await app.compare('a', 'to be cleared');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await app.a.fill('');
  await app.b.fill('');
  await page.reload();
  await expect(app.result).toContainText('Paste two versions');
  await page.waitForTimeout(800);
  await openRecent(page);
  await expect(titles(page)).toHaveCount(0);
});

test.describe('from the previous version', () => {
  const old = (i: number) => ({
    id: `diff_${i}`,
    leftContent: 'l',
    rightContent: `old ${i}`,
    syntax: 'text',
    createdAt: new Date(Date.UTC(2026, 6, 1, 0, 60 - i)).toISOString(),
  });
  const seed = (page: Page, isBlocked: boolean) =>
    page.addInitScript(
      ([recentDiffs, isBlocked]) => {
        if (isBlocked)
          indexedDB.open = () => {
            throw new Error('blocked');
          };
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        const store = (key: string, state: unknown) =>
          localStorage.setItem(key, JSON.stringify({ state }));
        store('recent-diffs-storage', { recentDiffs });
        store('diff-storage', { leftContent: 'l', rightContent: 'old 0', syntax: 'text' });
      },
      [Array.from({ length: 50 }, (_, i) => old(i)), isBlocked] as const,
    );
  const kept = (page: Page) =>
    page.evaluate(() => Object.keys(localStorage).filter((key) => key.endsWith('-storage')));

  test('all 50 comparisons move over', async ({ app, page }) => {
    await seed(page, false);
    await app.open();
    await openRecent(page);
    await expect(titles(page)).toHaveCount(50);
    await expect(titles(page).first()).toHaveText('old 0');
    expect(await kept(page)).toEqual([]);
  });

  test('a tab that still runs it does not overwrite anything', async ({ app, page }) => {
    await seed(page, false);
    await app.open();
    await openRecent(page);
    await titles(page).getByText('old 0', { exact: true }).click();
    await app.b.fill('old 0, edited here');
    await openRecent(page);
    await expect(titles(page).first()).toHaveText('old 0, edited here');
    await page.evaluate(
      (recentDiffs) =>
        localStorage.setItem('recent-diffs-storage', JSON.stringify({ state: { recentDiffs } })),
      [
        { ...old(99), rightContent: 'typed there', createdAt: new Date().toISOString() },
        old(0),
        old(1),
      ],
    );
    await page.reload();
    await openRecent(page);
    await expect(titles(page).filter({ hasText: /typed there|old [01]\b/ })).toHaveText([
      'typed there',
      'old 0, edited here',
      'old 1',
    ]);
    expect(await kept(page)).toEqual([]);
  });

  test('nothing is deleted when they can not be moved', async ({ app, page }) => {
    await seed(page, true);
    await app.open();
    await openRecent(page);
    await expect(page.locator('#recent-empty')).toBeVisible();
    expect(await kept(page)).toHaveLength(2);
  });
});

test.describe('undo', () => {
  test('takes back a swap on both sides at once', async ({ app, page }) => {
    await app.open();
    await app.compare('AAA', 'BBB');
    await page.getByRole('button', { name: 'Swap' }).click();
    await expect(app.a).toHaveText('BBB');
    await app.a.click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(app.a).toHaveText('AAA');
    await expect(app.b).toHaveText('BBB');
    await page.keyboard.press('ControlOrMeta+Shift+Z');
    await expect(app.a).toHaveText('BBB');
    await expect(app.b).toHaveText('AAA');
    // An edit on the other side since then goes back with it.
    await app.b.click();
    await page.keyboard.type('!');
    await app.a.click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(app.a).toHaveText('AAA');
    await expect(app.b).toHaveText('BBB');
  });

  test('takes back a swap even after more edits than an editor remembers', async ({
    app,
    page,
  }) => {
    await app.open();
    await app.compare('AAA', 'BBB');
    await page.getByRole('button', { name: 'Swap' }).click();
    await app.b.click();
    for (let i = 0; i < 160; i++) {
      await page.keyboard.press('x');
      // Moving the cursor starts a new step.
      await page.keyboard.press(i % 2 ? 'ArrowLeft' : 'End');
    }
    await app.a.click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(app.a).toHaveText('AAA');
    await expect(app.b).toHaveText('BBB');
    await app.b.click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(app.b).toContainText('xxx');
  });

  test('brings back both texts after New, also in the inline view', async ({ app, page }) => {
    await app.open();
    await app.compare('AAA', 'BBB');
    await page.getByRole('radio', { name: 'Inline' }).check();
    await page.getByRole('button', { name: 'New' }).click();
    await expect(app.result).toContainText('Paste two versions');
    await app.b.click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('#pane-b .cm-line')).toHaveText(['BBB']);
    await expect(page.locator('.removed-lines .removed')).toHaveText(['AAA']);
  });
});

test.describe('files', () => {
  const bytes = (name: string, ...parts: (string | number[])[]) => ({
    name,
    bytes: parts.flatMap((x) => (typeof x === 'string' ? [...new TextEncoder().encode(x)] : x)),
  });
  const BOM = [0xef, 0xbb, 0xbf];

  test('that differ in more than their text say so', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [bytes('a.txt', BOM, 'same'), bytes('b.txt', 'same')]);
    await expect(app.result).toContainText('Only the encoding differs.');
    await expect(page.locator('.note')).toHaveText(['UTF-8 with BOM', 'UTF-8']);
    await dropFiles(page, [bytes('a.txt', 'caf', [0xe9], '\r\n'), bytes('b.txt', 'café\n')]);
    await expect(app.result).toContainText('Only the encoding and the line endings differ.');
    await dropFiles(page, [bytes('a.txt', 'a\r\nb\n'), bytes('b.txt', 'a\nb\r\n')]);
    await expect(app.result).toContainText('Both files mix line endings, which are not compared.');
  });

  test('get a patch that fits them, or an explanation', async ({ app, page }) => {
    const patch = async () => {
      await page.getByRole('button', { name: 'Export' }).click();
      await page.getByRole('button', { name: 'Download patch' }).click();
    };
    await app.open();
    await dropFiles(page, [bytes('a.txt', BOM, 'one\r\n'), bytes('a.txt', BOM, 'two\r\n')]);
    await expect(app.result).toContainText('1 change');
    const [download] = await Promise.all([page.waitForEvent('download'), patch()]);
    expect(await readFile(await download.path(), 'utf8')).toContain('-\uFEFFone\r\n+\uFEFFtwo\r\n');
    await dropFiles(page, [bytes('mixed.txt', 'a\r\nb\n'), bytes('b.txt', 'c\n')]);
    await patch();
    await expect(page.locator('#toast')).toContainText('mixed.txt mixes line endings');
  });

  test('keep their name when they were empty', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [file('empty.txt', ''), file('b.txt', 'text')]);
    await expect(page.locator('.head h2')).toHaveText(['empty.txt', 'b.txt']);
    await app.a.click();
    await page.keyboard.type('x');
    await expect(page.locator('.head h2')).toHaveText(['empty.txt', 'b.txt']);
  });
});

test('the note about mixed line endings is there when the text differs too', async ({
  app,
  page,
}) => {
  await app.open();
  await dropFiles(page, [file('a.txt', 'a\r\nb\n'), file('b.txt', 'x\nb\r\n')]);
  await expect(app.result).toContainText('1 change');
  await expect(page.locator('.note')).toHaveText(['Mixed line endings', 'Mixed line endings']);
});

test('the inline view numbers lines right inside an ignored block', async ({ app, page }) => {
  await app.open();
  await app.compare('f(a, b)\nmid\nold', 'f(\na,\nb)\nmid\nnew');
  await app.option('Ignore whitespace');
  await page.getByRole('radio', { name: 'Inline' }).check();
  const numbers = page.locator('#pane-b .cm-line');
  await expect(numbers).toHaveCount(5);
  const shown = await numbers.evaluateAll((lines) =>
    lines.map((line) => line.getAttribute('data-numbers')!.trim().split(/ +/).join('/')),
  );
  // Three lines were made of the first one, so only one of them has a number there.
  expect(shown).toEqual(['1/1', '2', '3', '2/4', '5']);
});

test.describe('when something is slow or fails', () => {
  test.use({ serviceWorkers: 'block' });

  test('a link that could not be read does not take over earlier work', async ({ context }) => {
    // Without the fixture, which would report the failed request as an error.
    const app = new App(await context.newPage());
    const { page } = app;
    await app.open();
    await app.compare('mine', 'my own work');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['my own work']);
    await page.route('**/lz-string*', (route) => route.abort());
    const { default: lz } = await import('lz-string');
    const old = { left: 'l', right: 'the link', syntax: 'text' };
    const data = lz.compressToEncodedURIComponent(JSON.stringify(old)).replaceAll('+', '.');
    await page.goto(`/?data=${data}`);
    await expect(page.locator('#toast')).toContainText('needs a connection');
    await page.unroute('**/lz-string*');
    await page.reload();
    await expect(app.b).toHaveText('the link');
    await app.b.fill('the link, edited');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['the link, edited', 'my own work']);
    await page.keyboard.press('Escape');
    await page.goBack();
    await expect(app.b).toHaveText('my own work');
  });

  test('a save that fails leaves the saved version alone', async ({ app, page }) => {
    await page.addInitScript(() => {
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = function (...values) {
        const request = put.apply(this, values);
        // What a full disk does.
        if (document.body.dataset.full && this.name === 'summaries') this.transaction.abort();
        return request;
      };
    });
    await app.open();
    await app.compare('a', 'saved');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['saved']);
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      document.body.dataset.full = 'yes';
    });
    await app.b.fill('newer');
    await page.waitForTimeout(900);
    await openRecent(page);
    await expect(titles(page)).toHaveText(['saved']);
    await page.reload();
    await expect(app.b).toHaveText('newer');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['newer']);
  });

  test('a reload does not wait for storage', async ({ app, page }) => {
    await app.open();
    await app.compare('a', 'there at once');
    await page.addInitScript(() => {
      indexedDB.open = () => ({}) as IDBOpenDBRequest;
    });
    await page.reload();
    await expect(app.b).toHaveText('there at once');
  });

  test('a link copied late does not put an older text in the address', async ({ app, page }) => {
    await app.open();
    await app.compare('a', 'when it was copied');
    await page.evaluate(() => {
      navigator.clipboard.write = () => new Promise((resolve) => setTimeout(resolve, 500));
    });
    await page.getByRole('button', { name: 'Copy link' }).click();
    await app.b.fill('typed since');
    await expect(page.getByRole('status')).toContainText('Link copied');
    expect(new URL(page.url()).hash).toBe('');
    await page.reload();
    await expect(app.b).toHaveText('typed since');
  });
});

test.describe('with the list off', () => {
  test('settings changed in another tab leave Back alone', async ({ app, page, context }) => {
    await app.open();
    await keepRecent(page, false);
    await app.compare('mine', 'my own work');
    await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
    await expect(app.b).toHaveText('a link');
    const other = new App(await context.newPage());
    await other.open();
    await other.option('Wrap long lines', false);
    await page.goBack();
    await expect(app.b).toHaveText('my own work');
  });

  test('Back still finds the first text after many links', async ({ app, page }) => {
    await app.open();
    await keepRecent(page, false);
    await app.compare('mine', 'my own work');
    for (let i = 1; i <= 14; i++) {
      await openInSameTab(page, await linkTo({ a: 'l', b: `link ${i}` }));
      await expect(app.b).toHaveText(`link ${i}`);
    }
    await page.evaluate(() => window.history.go(-14));
    await expect(app.b).toHaveText('my own work');
  });

  test('asks before leaving when a large text is only behind Back', async ({ app, page }) => {
    await app.open();
    await keepRecent(page, false);
    await app.compare('a', 'line of text\n'.repeat(600_000));
    await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
    await expect(app.b).toHaveText('a link');
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      dialog.accept();
    });
    await page.reload();
    expect(asked).toEqual(['beforeunload']);
  });
});

test.describe('while another tab or the browser deletes things', () => {
  const hide = (page: Page) =>
    page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  const deleteAllIn = async (context: BrowserContext) => {
    const other = new App(await context.newPage());
    await other.open();
    await openRecent(other.page);
    await expect(titles(other.page)).toHaveCount(1);
    await other.page.getByRole('button', { name: 'Delete all' }).click();
    await expect(titles(other.page)).toHaveCount(0);
  };

  test('deleted text does not come back into the list', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'deleted elsewhere');
    await hide(page);
    await deleteAllIn(context);
    await page.reload();
    await expect(app.b).toHaveText('deleted elsewhere');
    await openRecent(page);
    await expect(page.locator('#recent-empty')).toBeVisible();
    await expect(titles(page)).toHaveCount(0);
  });

  test('a large text on screen is not lost without a question', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'line of text\n'.repeat(600_000));
    await openRecent(page);
    await expect(titles(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await deleteAllIn(context);
    const asked: string[] = [];
    page.on('dialog', (dialog) => {
      asked.push(dialog.type());
      dialog.accept();
    });
    await page.reload();
    expect(asked).toEqual(['beforeunload']);
  });

  test('a hidden tab survives losing its session', async ({ app, page }) => {
    await app.open();
    await keepRecent(page, false);
    await app.compare('a', 'still on screen');
    await hide(page);
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(app.b).toHaveText('still on screen');
  });
});

test.describe('a copied link and later versions of the same text', () => {
  test.beforeEach(({ context }) =>
    context.addInitScript(() => {
      navigator.clipboard.write = async () => {};
    }),
  );
  const copyLink = async (page: Page) => {
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect.poll(() => new URL(page.url()).hash).toContain('#d=');
  };

  for (const isKept of [true, false])
    test(`Forward leads to the newer one, with the list ${isKept ? 'on' : 'off'}`, async ({
      app,
      page,
    }) => {
      await app.open();
      await keepRecent(page, isKept);
      await app.compare('a', 'version 1');
      await copyLink(page);
      await page.goto('/diff');
      await expect(app.b).toHaveText('version 1');
      await app.b.fill('version 2');
      await page.goBack();
      await expect(app.b).toHaveText('version 1');
      await page.goForward();
      await expect(app.b).toHaveText('version 2');
      if (!isKept) return;
      await page.goBack();
      await expect(app.b).toHaveText('version 1');
      await app.b.fill('version 1, edited');
      await openRecent(page);
      await expect(titles(page)).toHaveText(['version 1, edited', 'version 2']);
    });

  test('an address with an older one does not pass it off as the newer', async ({ app, page }) => {
    await app.open();
    await app.compare('a', 'version 1');
    await copyLink(page);
    await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
    await expect(app.b).toHaveText('a link');
    await openRecent(page);
    await titles(page).getByText('version 1').click();
    await expect(app.b).toHaveText('version 1');
    await app.b.fill('version 2');
    await page.goBack();
    await expect(app.b).toHaveText('version 1');
    await page.reload();
    await expect(app.b).toHaveText('version 1');
    await app.b.fill('version 1, edited');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['version 1, edited', 'version 2']);
  });

  test('what another tab changed since is not overwritten', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'version 1');
    await copyLink(page);
    await openRecent(page);
    await expect(titles(page)).toHaveText(['version 1']);
    await page.goto('/robots.txt');
    const other = new App(await context.newPage());
    await other.open();
    await openRecent(other.page);
    await titles(other.page).first().click();
    await expect(other.b).toHaveText('version 1');
    await other.b.fill('version 2');
    await openRecent(other.page);
    await expect(titles(other.page)).toHaveText(['version 2']);
    await other.page.close();
    await page.goBack();
    await expect(app.b).toHaveText('version 1');
    await app.b.fill('version 1, edited');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['version 1, edited', 'version 2']);
  });
});

test('a page the browser kept for Back does not overwrite a newer version', async ({
  app,
  page,
  context,
}) => {
  await app.open();
  await app.compare('a', 'version 1');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['version 1']);
  await page.keyboard.press('Escape');
  const event = (type: string) =>
    page.evaluate((x) => {
      dispatchEvent(new PageTransitionEvent(x, { persisted: true }));
    }, type);
  // Browsers in tests don't keep pages for the Back button, so pretend.
  await event('pagehide');
  const other = new App(await context.newPage());
  await other.open();
  await openRecent(other.page);
  await titles(other.page).first().click();
  await expect(other.b).toHaveText('version 1');
  await other.b.fill('version 2');
  await openRecent(other.page);
  await expect(titles(other.page)).toHaveText(['version 2']);
  await other.page.close();
  await event('pageshow');
  await app.b.fill('version 1, edited');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['version 1, edited', 'version 2']);
});

test.describe('duplicating a tab', () => {
  test('works after the list was emptied', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'still on screen');
    await openRecent(page);
    await page.getByRole('button', { name: 'Delete all' }).click();
    await expect(titles(page)).toHaveCount(0);
    const copy = await duplicate(page, context);
    await expect(copy.b).toHaveText('still on screen');
  });

  test('does not list what was deleted', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'deleted');
    await openRecent(page);
    await page.getByRole('button', { name: 'Delete deleted' }).click();
    await expect(titles(page)).toHaveCount(0);
    await page.reload();
    const copy = await duplicate(page, context);
    await expect(copy.b).toHaveText('deleted');
    await copy.page.waitForTimeout(1500);
    await openRecent(copy.page);
    await expect(copy.page.locator('#recent-empty')).toBeVisible();
    await expect(titles(copy.page)).toHaveCount(0);
  });

  test('does not list what was typed while the list was off', async ({ app, page, context }) => {
    await app.open();
    await keepRecent(page, false);
    await app.compare('a', 'not for the list');
    await page.waitForTimeout(800);
    const other = new App(await context.newPage());
    await other.open();
    await keepRecent(other.page, true);
    const copy = await duplicate(page, context);
    await expect(copy.b).toHaveText('not for the list');
    await copy.page.waitForTimeout(1500);
    await openRecent(copy.page);
    await expect(copy.page.locator('#recent-empty')).toBeVisible();
    await expect(titles(copy.page)).toHaveCount(0);
  });

  test('and reloading it at once leaves the original alone', async ({ app, page, context }) => {
    await app.open();
    await app.compare('a', 'original');
    await openRecent(page);
    await expect(titles(page)).toHaveText(['original']);
    const copy = await duplicate(page, context);
    await expect(copy.b).toHaveText('original');
    await copy.b.fill('copy');
    await copy.page.reload();
    await expect(copy.b).toHaveText('copy');
    await copy.page.waitForTimeout(1500);
    await openRecent(copy.page);
    await expect(titles(copy.page)).toHaveText(['copy', 'original']);
  });
});

test('a file that takes long to read does not end up in another comparison', async ({
  app,
  page,
}) => {
  await app.open();
  await app.compare('a', 'my own work');
  await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
  await expect(app.b).toHaveText('a link');
  await page.evaluate(() => {
    const { arrayBuffer } = File.prototype;
    File.prototype.arrayBuffer = async function () {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return arrayBuffer.call(this);
    };
  });
  await dropFiles(page, [file('a.txt', 'slow'), file('b.txt', 'slow')]);
  await page.goBack();
  await expect(page.locator('#toast')).toContainText('Another comparison is open now');
  await expect(app.b).toHaveText('my own work');
});

test('asks before leaving when all storage is blocked', async ({ app, page }) => {
  await page.addInitScript(() => {
    for (const name of ['sessionStorage', 'localStorage', 'indexedDB'])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
  });
  await app.open();
  await app.compare('a', 'short');
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    dialog.accept();
  });
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
  // A link holds its own text.
  await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
  await expect(app.b).toHaveText('a link');
  await page.reload();
  expect(asked).toHaveLength(1);
});

test('asks when there is no room for both this text and an earlier one', async ({ app, page }) => {
  await app.open();
  await keepRecent(page, false);
  await app.compare('a', 'first line\n'.repeat(240_000));
  await openInSameTab(page, await linkTo({ a: 'l', b: 'a link' }));
  await expect(app.b).toHaveText('a link');
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    dialog.accept();
  });
  await page.reload();
  expect(asked).toEqual([]);
  await app.b.click();
  await page.keyboard.press('ControlOrMeta+a');
  await app.paste('second line\n'.repeat(240_000));
  await expect(app.b).toContainText('second line');
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
});

test('what was saved and then deleted elsewhere stays deleted', async ({ app, page, context }) => {
  await app.open();
  await app.compare('a', 'deleted elsewhere');
  await openRecent(page);
  await expect(titles(page)).toHaveCount(1);
  await page.goto('/robots.txt');
  // As if the page was left right when it was saved, before it could note that.
  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((x) => x.startsWith('diffit:work:'))!;
    const work = JSON.parse(sessionStorage.getItem(key)!);
    sessionStorage.setItem(key, JSON.stringify({ ...work, isSaved: false, isWaiting: true }));
  });
  const other = new App(await context.newPage());
  await other.open();
  await openRecent(other.page);
  await other.page.getByRole('button', { name: 'Delete deleted elsewhere' }).click();
  await expect(titles(other.page)).toHaveCount(0);
  await page.goBack();
  await expect(app.b).toHaveText('deleted elsewhere');
  await page.waitForTimeout(900);
  await openRecent(page);
  await expect(page.locator('#recent-empty')).toBeVisible();
  await expect(titles(page)).toHaveCount(0);
});

test('a clock that was ahead does not keep new text out of the list', async ({ app, page }) => {
  await app.open();
  await page.evaluate(() => localStorage.setItem('diffit:emptied', String(Date.now() + 1e7)));
  await app.compare('a', 'typed later');
  await openRecent(page);
  await expect(titles(page)).toHaveText(['typed later']);
});

test('an old link opens without a connection', async ({ app, page, context }) => {
  const { default: lz } = await import('lz-string');
  const old = { left: 'l', right: 'opened offline', syntax: 'text' };
  const data = lz.compressToEncodedURIComponent(JSON.stringify(old)).replaceAll('+', '.');
  await app.open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => caches.keys())).toHaveLength(1);
  await context.setOffline(true);
  await app.open(`/?data=${data}`);
  await expect(app.b).toHaveText('opened offline');
});

test.describe('during a long comparison', () => {
  const long = numbered(60_000);

  test('the print shortcut prints the comparison', async ({ app, page }) => {
    await page.addInitScript(() => {
      window.print = () => window.parent.document.body.setAttribute('data-printed', 'yes');
    });
    await app.open();
    await app.compare(long.join('\n'), 'x');
    await page.keyboard.press('ControlOrMeta+a');
    await page.evaluate((text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      const paste = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(paste);
      const key = { key: 'p', ctrlKey: true, metaKey: true, bubbles: true, cancelable: true };
      const event = new KeyboardEvent('keydown', key);
      document.body.dispatchEvent(event);
      document.body.setAttribute('data-handled', String(event.defaultPrevented));
    }, long.with(10, 'changed').join('\n'));
    await expect(page.locator('body')).toHaveAttribute('data-handled', 'true');
    await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
  });

  test('line numbers are marked beside the lines they belong to', async ({ app, page }) => {
    await app.open();
    await app.option('Hide unchanged lines', false);
    await app.compare(
      long.join('\n'),
      long.map((line, i) => (i % 5 === 2 ? `${line}!` : line)).join('\n'),
    );
    await expect(app.result).toContainText('12,000 changes');
    await app.b.focus();
    await page.keyboard.press('ControlOrMeta+Home');
    const wrong = await page.evaluate(async () => {
      document.execCommand('insertText', false, 'new\nnew\nnew\n');
      await new Promise(requestAnimationFrame);
      const rows = (selector: string) =>
        [...document.querySelectorAll(`#pane-b ${selector}`)].map((element) => ({
          top: Math.round(element.getBoundingClientRect().top),
          isMarked: element.classList.contains('added'),
        }));
      const lines = new Map(rows('.cm-line').map(({ top, isMarked }) => [top, isMarked]));
      return rows('.line-numbers .cm-gutterElement').filter(
        ({ top, isMarked }) => lines.has(top) && lines.get(top) !== isMarked,
      );
    });
    expect(wrong).toEqual([]);
  });
});
