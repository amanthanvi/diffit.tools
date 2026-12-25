import type { Page } from '@playwright/test';
import { expect, linkTo, numbered, test } from './fixtures.ts';

const textFile = (name: string, text: string) => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});

test('the buttons above each side say which side they are for', async ({ app, page }) => {
  await app.open();
  for (const name of ['Paste', 'Open file', 'Copy'])
    for (const side of ['the original', 'the changed text'])
      await expect(
        page.getByRole('button', { name: new RegExp(`^${name}.*${side}$`) }),
      ).toHaveCount(1);
});

test.describe('a file that takes long to read', () => {
  /** Files are read only once `finish` is called with their name. It resolves when that is done. */
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const gates = new Map<string, PromiseWithResolvers<void>>();
      const gate = (name: string) => {
        const found = gates.get(name) ?? Promise.withResolvers<void>();
        gates.set(name, found);
        return found;
      };
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        await gate(this.name).promise;
        const bytes = await read.call(this);
        // By then, the page has done everything it does with the file.
        setTimeout(gate(`${this.name} done`).resolve);
        return bytes;
      };
      Object.assign(window, {
        finish: (name: string) => {
          gate(name).resolve();
          return gate(`${name} done`).promise;
        },
      });
    });
  });

  const choose = async (page: Page, side: 'a' | 'b', ...files: [name: string, text: string][]) => {
    const chooser = page.waitForEvent('filechooser');
    await page.locator(`.head-${side} [data-action=open]`).click();
    await (await chooser).setFiles(files.map(([name, text]) => textFile(name, text)));
  };
  const finish = (page: Page, name: string) =>
    page.evaluate(
      (file) => (window as unknown as { finish(name: string): Promise<void> }).finish(file),
      name,
    );

  test('does not replace what was typed in the meantime', async ({ app, page }) => {
    await app.open();
    await choose(page, 'a', ['slow.txt', 'from the file']);
    await app.a.click();
    await page.keyboard.type('typed');
    await finish(page, 'slow.txt');
    await expect(page.getByRole('status')).toContainText('slow.txt was not opened');
    await expect(app.a).toHaveText('typed');
  });

  test('does not take a phone away from what is being typed', async ({ app, page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await app.open();
    await choose(page, 'a', ['slow.txt', 'from the file']);
    await app.a.click();
    await page.keyboard.type('typed');
    await finish(page, 'slow.txt');
    await page.keyboard.type(' more');
    await expect(app.a).toHaveText('typed more');
    await expect(page.getByRole('radio', { name: 'Original' })).toBeChecked();
  });

  test('does not replace a file that was chosen after it', async ({ app, page }) => {
    await app.open();
    await choose(page, 'a', ['first.txt', 'first']);
    await choose(page, 'a', ['second.txt', 'second']);
    await finish(page, 'second.txt');
    await expect(app.a).toHaveText('second');
    await finish(page, 'first.txt');
    await expect(app.a).toHaveText('second');
    await expect(page.getByRole('heading', { name: 'second.txt' })).toBeVisible();
    // Right now: a message goes away by itself, so waiting for that proves nothing.
    expect(await page.locator('#toast').isVisible()).toBe(false);
  });

  test('does not end up in a new comparison', async ({ app, page }) => {
    await app.open();
    await app.b.click();
    await page.keyboard.type('changed');
    // The side it is for is empty both before and after.
    await choose(page, 'a', ['slow.txt', 'from the file']);
    await page.getByRole('button', { name: 'New' }).click();
    await finish(page, 'slow.txt');
    await expect(page.getByRole('status')).toContainText('Another comparison is open now');
    await expect(app.result).toContainText('Paste two versions');
  });

  test('is reported along with a problem on the other side', async ({ app, page }) => {
    await app.open();
    await choose(page, 'a', ['one.txt', 'one'], ['two.pdf', '%PDF-1.4']);
    await app.a.click();
    await page.keyboard.type('typed');
    await finish(page, 'one.txt');
    await finish(page, 'two.pdf');
    await expect(page.getByRole('status')).toContainText('two.pdf is not a text file.');
    await expect(page.getByRole('status')).toContainText('one.txt was not opened');
  });
});

test('nothing is said about a slow file that was replaced', async ({ app, page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'slow.txt') await new Promise((resolve) => setTimeout(resolve, 700));
      const bytes = await read.call(this);
      setTimeout(() => document.body.setAttribute(`data-read-${this.name[0]}`, ''));
      return bytes;
    };
  });
  await app.open();
  const choose = async (name: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.locator('.head-a [data-action=open]').click();
    await (await chooser).setFiles(textFile(name, name));
  };
  await choose('slow.txt');
  await page.getByRole('button', { name: 'New' }).click();
  await choose('fast.txt');
  await expect(app.a).toHaveText('fast.txt');
  await expect(page.locator('body')).toHaveAttribute('data-read-s', '');
  // Right now: a message goes away by itself, so waiting for that proves nothing.
  expect(await page.locator('#toast').isVisible()).toBe(false);
});

test('an empty file shows its name', async ({ app, page }) => {
  await app.open();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.head-a [data-action=open]').click();
  await (await chooser).setFiles(textFile('empty.txt', ''));
  await expect(page.getByRole('heading', { name: 'empty.txt' })).toBeVisible();
});

test('a third file is not left out in silence', async ({ app, page }) => {
  await app.open();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.head-a [data-action=open]').click();
  await (await chooser).setFiles(['1', '2', '3'].map((name) => textFile(`${name}.txt`, name)));
  await expect(page.getByRole('heading', { name: '2.txt' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Only the first two files are compared.');
});

test('one undo brings the texts back, however often New was pressed', async ({ app, page }) => {
  await app.open();
  await app.compare('a', 'b');
  const button = page.getByRole('button', { name: 'New' });
  await button.click();
  await button.click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.a).toHaveText('a');
  await expect(app.b).toHaveText('b');
});

test.describe('the keyboard keeps its place', () => {
  test('after showing the rest of a long removed part', async ({ app, page }) => {
    await app.open();
    await app.compare(Array.from({ length: 600 }, (_, i) => `old ${i}`).join('\n'), 'new');
    await page.getByRole('radio', { name: 'Inline' }).check();
    await page.getByRole('button', { name: '200 more removed lines' }).press('Enter');
    await expect(page.locator('.inline-line.removed')).toHaveCount(600);
    const next = page.locator('.inline-line.removed').nth(400);
    await expect(next).toBeFocused();
    // The page scrolls, if it is going to, once the new height has been measured.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await expect(next).toBeInViewport();
  });

  test('after deleting every recent comparison', async ({ app, page }) => {
    await app.open();
    await app.compare('a', 'b');
    await page.getByRole('button', { name: 'Recent' }).click();
    await page.getByRole('button', { name: 'Delete all' }).press('Enter');
    await expect(page.getByRole('checkbox', { name: 'Keep recent comparisons' })).toBeFocused();
  });
});

test('Alt+Down opens the list of a select instead of moving to a change', async ({ app, page }) => {
  await app.open();
  await app.compare('a\nb\nc', 'x\nb\ny');
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByLabel('Syntax').focus();
  await page.evaluate(() =>
    addEventListener('keydown', (event) => {
      document.body.dataset.prevented = String(event.defaultPrevented);
    }),
  );
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('body')).toHaveAttribute('data-prevented', 'false');
  await expect(page.locator('#position')).toHaveText('2 changes');
  // The browser can't close while the list is open.
  await page.keyboard.press('Escape');
});

test('counts are announced in the singular and the plural', async ({ app, page }) => {
  await app.open();
  await app.compare('a\nb', 'a\nc');
  const announcer = page.locator('#announcer');
  await expect(announcer).toHaveText('1 change, 1 line removed, 1 added');
  await app.b.click();
  await page.keyboard.press('ControlOrMeta+a');
  await app.paste('c');
  await expect(announcer).toHaveText('1 change, 2 lines removed, 1 added');
});

test('the chosen view stands out in high contrast mode', async ({ app, page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await app.open();
  const background = (view: string) =>
    page
      .locator(`input[name="view"][value="${view}"] + span`)
      .evaluate((element) => getComputedStyle(element).backgroundColor);
  const selected = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = 'forced-color-adjust: none; background: SelectedItem';
    const { backgroundColor } = getComputedStyle(probe);
    probe.remove();
    return backgroundColor;
  });
  expect(await background('split')).toBe(selected);
  expect(await background('inline')).not.toBe(selected);
});

test('an exported page prints in light colours, whatever the theme', async ({ app, page }) => {
  await app.open();
  await app.compare('a', 'b');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download HTML' }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk);
  await page.emulateMedia({ colorScheme: 'light', media: 'screen' });
  await page.setContent(Buffer.concat(chunks).toString());
  const colours = () =>
    page.evaluate(() =>
      ['.del', '.ins', '.del td'].map((selector) => {
        const { backgroundColor, color } = getComputedStyle(document.querySelector(selector)!);
        return [backgroundColor, color];
      }),
    );
  const light = await colours();
  await page.emulateMedia({ colorScheme: 'dark', media: 'screen' });
  expect(await colours()).not.toEqual(light);
  await page.emulateMedia({ colorScheme: 'dark', media: 'print' });
  expect(await colours()).toEqual(light);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('a tap on hidden lines does not open the keyboard', async ({ app, page }) => {
    const a = numbered(40).join('\n');
    await app.open(await linkTo({ a, b: `${a}\nnew` }));
    const hidden = page.getByRole('button', { name: /unchanged lines$/ });
    await hidden.tap();
    await expect(hidden).toHaveCount(0);
    // It opens whenever an editor gets the focus.
    await expect(page.locator('.cm-content:focus')).toHaveCount(0);
  });
});

test('the buttons of the bar keep their names without their words', async ({ app, page }) => {
  await app.open();
  for (const width of [1000, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const name of ['New', 'Recent', 'Options', 'Export', 'Copy link'])
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('the longest result fits in the bar', async ({ app, page }) => {
  await app.open();
  const lines = (word: string) =>
    Array.from({ length: 1200 }, (_, i) => `${i}\n${word}`).join('\n');
  await app.compare(lines('old'), lines('new'));
  await app.option('Ignore whitespace');
  await app.option('Ignore case');
  await page.getByRole('button', { name: 'Next change' }).click();
  await expect(app.result).toContainText('of 1,200 changes, ignoring whitespace and case');
  for (const width of [761, 768, 800, 821, 1000, 1181]) {
    await page.setViewportSize({ width, height: 700 });
    expect((await page.locator('.bar').boundingBox())!.height, `at ${width}px`).toBe(48);
  }
});

test('the first message fits beside the controls and in the bar', async ({ app, page }) => {
  await app.open();
  const message = page.locator('.summary > :visible');
  for (const width of [1181, 1200, 1280, 1366, 1920]) {
    await page.setViewportSize({ width, height: 700 });
    // A taller bar would push the texts down, and let them jump up at the first paste.
    expect((await page.locator('.bar').boundingBox())!.height, `at ${width}px`).toBe(48);
    const { x: end } = (await page.locator('.segments.wide-only').boundingBox())!;
    for (const box of await Promise.all((await message.all()).map((part) => part.boundingBox())))
      expect(box!.x + box!.width, `at ${width}px`).toBeLessThan(end);
  }
});
