import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, numbered, test } from './fixtures.ts';

const [A, B] = ['one\ntwo\nthree\n', 'one\n2\nthree\n'];
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** Drop files on the left or right half of the page. */
async function dropFiles(page: Page, files: { name: string; bytes: number[] }[], x = 100) {
  await page.evaluate(
    ([list, clientX]) => {
      const dataTransfer = new DataTransfer();
      for (const { name, bytes } of list)
        dataTransfer.items.add(new File([new Uint8Array(bytes)], name));
      const target = document.elementFromPoint(clientX, 300)!;
      for (const type of ['dragover', 'drop'])
        target.dispatchEvent(
          new DragEvent(type, {
            dataTransfer,
            clientX,
            clientY: 300,
            bubbles: true,
            cancelable: true,
          }),
        );
    },
    [files, x] as const,
  );
}
const file = (name: string, text: string) => ({ name, bytes: [...new TextEncoder().encode(text)] });

test.describe('links', () => {
  test('a copied link opens the same comparison without telling the server', async ({
    app,
    page,
    context,
  }) => {
    await app.open();
    await app.compare(A, `${B}secret`);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('status')).toContainText('Link copied');
    const link = await clipboard(page);

    const other = await context.newPage();
    const requested: string[] = [];
    other.on('request', (request) => requested.push(request.url()));
    await other.goto(link);
    await expect(other.locator('#pane-b .cm-content')).toContainText('secret');
    await expect(other.locator('.summary')).toContainText('2 changes');
    expect(requested.length).toBeGreaterThan(1);
    for (const url of requested) expect(url).not.toContain(new URL(link).hash.slice(3, 40));
  });

  test('a link from the previous version still opens', async ({ app, page }) => {
    const data = btoa(JSON.stringify({ left: 'old left', right: 'old right', syntax: 'text' }));
    await app.open(`/diff?data=${encodeURIComponent(data)}`);
    await expect(app.a).toContainText('old left');
    await expect(app.b).toContainText('old right');
    await expect(page).toHaveURL(/\/#d=/);
  });

  test('a damaged link says so and leaves a working page', async ({ app, page }) => {
    await app.open('/#d=nonsense');
    await expect(page.getByRole('status')).toContainText('damaged or incomplete');
    await app.compare(A, B);
    await expect(app.result).toContainText('1 change');
    await page.reload();
    await expect(app.result).toContainText('1 change');
  });

  test('edits to a shared comparison survive a reload', async ({ app, page }) => {
    await app.open();
    await app.compare(A, B);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page).toHaveURL(/#d=/);
    await app.b.click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('mine');
    await expect(page).not.toHaveURL(/#d=/);
    await page.waitForTimeout(800);
    await page.reload();
    await expect(app.b).toContainText('mine');
  });
});

test('New clears both sides, and undo brings them back', async ({ app, page }) => {
  await app.open();
  await app.compare(A, B);
  await page.getByRole('button', { name: 'New' }).click();
  await expect(app.result).toContainText('Paste two versions');
  await expect(app.a).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.a).toContainText('two');
});

test('opening another link keeps the edits made before it', async ({ app, page, context }) => {
  await app.open();
  await app.compare('shared', 'link');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page).toHaveURL(/#d=/);
  const link = page.url();
  const other = await context.newPage();
  await other.goto('/');
  await other.locator('#pane-a .cm-content').click();
  await other.keyboard.type('unsaved');
  await other.evaluate((url) => {
    location.href = url;
  }, link);
  await expect(other.locator('#pane-a .cm-content')).toContainText('shared');
  await other.getByRole('button', { name: 'Recent' }).click();
  await expect(other.locator('#recent-list')).toContainText('unsaved');
});

test.describe('files', () => {
  test('two dropped files fill both sides and choose the language', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [file('old.ts', 'const a = 1;'), file('new.ts', 'const a = 2;')]);
    await expect(page.getByRole('heading', { name: 'old.ts' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'new.ts' })).toBeVisible();
    await expect(app.result).toContainText('1 change');
    await expect(page.locator('#language option:checked')).toHaveText('Automatic (TypeScript)');
  });

  test('one file goes to the half it was dropped on', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [file('b.txt', 'right')], 1100);
    await expect(app.b).toContainText('right');
    await expect(app.result).toContainText('Now add the original.');
  });

  test('line endings are reported, not shown as changes to every line', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [file('a.txt', 'one\r\ntwo\r\n'), file('b.txt', 'one\ntwo\n')]);
    await expect(app.result).toContainText('Only the line endings differ.');
    await expect(page.locator('.head-a .note')).toHaveText('CRLF line endings');
    await expect(page.locator('.head-b .note')).toHaveText('LF line endings');
  });

  test('a binary file is refused by name', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [{ name: 'photo.png', bytes: [0x89, 0x50, 0x4e, 0x47, 0, 1] }]);
    await expect(page.getByRole('status')).toHaveText('photo.png is not a text file.');
    await expect(app.result).toContainText('Paste two versions');
  });
});

test('formats JSON on both sides without touching its values', async ({ app, page }) => {
  await app.open();
  await app.compare('{"id":12345678901234567890,"a":1}', '{"id":12345678901234567890,"a":2}');
  await page.getByRole('button', { name: 'Format JSON' }).first().click();
  await expect(app.a).toContainText('"id": 12345678901234567890,');
  await expect(page.locator('#pane-b .cm-line.added')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Format JSON' })).toHaveCount(0);
});

test.describe('recent comparisons', () => {
  test('each tab keeps its own, and both are listed', async ({ app, page, context }) => {
    await app.open();
    await app.compare('first', 'first tab');
    const second = await context.newPage();
    await second.goto('/');
    await expect(second.locator('.summary')).toContainText('Paste two versions');
    await second.locator('#pane-a .cm-content').click();
    await second.keyboard.type('second');
    await second.locator('#pane-b .cm-content').click();
    await second.keyboard.type('second tab');
    await second.waitForTimeout(800);
    await second.close();

    await page.reload();
    await expect(app.b).toContainText('first tab');
    await page.getByRole('button', { name: 'Recent' }).click();
    await expect(page.locator('#recent-list .title')).toHaveText(['second tab', 'first tab']);
    await page.locator('#recent-list .item', { hasText: 'second tab' }).click();
    await expect(app.a).toContainText('second');
  });

  test('a deleted one stays deleted, and turning the list off empties it', async ({
    app,
    page,
  }) => {
    await app.open();
    await app.compare('x', 'to delete');
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: 'Recent' }).click();
    await page.getByRole('button', { name: 'Delete to delete' }).click();
    await expect(page.locator('#recent-list li')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByLabel('Syntax').selectOption('python');
    await page.reload();
    await expect(app.result).toContainText('Paste two versions');

    await app.compare('y', 'kept until turned off');
    await page.getByRole('button', { name: 'Recent' }).click();
    await expect(page.locator('#recent-list li')).toHaveCount(1);
    await page.getByRole('checkbox', { name: 'Keep recent comparisons' }).uncheck();
    await expect(page.locator('#recent-list li')).toHaveCount(0);
  });

  test('a duplicated tab gets its own, and does not overwrite the first', async ({
    app,
    page,
    context,
  }) => {
    await app.open();
    await app.compare('a', 'first tab');
    await page.waitForFunction(() => sessionStorage.getItem('diffit:id'));
    await page.getByRole('button', { name: 'Recent' }).click();
    await expect(page.locator('#recent-list li')).toHaveCount(1);
    // Like "Duplicate tab", this copies the session.
    const [copy] = await Promise.all([
      context.waitForEvent('page'),
      page.evaluate(() => void window.open(location.href)),
    ]);
    const editor = copy.getByRole('textbox', { name: 'Changed text' });
    await expect(editor).toHaveText('first tab');
    await editor.fill('second tab');
    await copy.getByRole('button', { name: 'Recent' }).click();
    await expect(copy.locator('#recent-list .title')).toHaveText(['second tab', 'first tab']);
    for (const [tab, text] of [
      [page, 'first tab'],
      [copy, 'second tab'],
    ] as const) {
      await tab.reload();
      await expect(tab.getByRole('textbox', { name: 'Changed text' })).toHaveText(text);
    }
  });

  test('coming back with the Back button does not bring old text back', async ({ app, page }) => {
    await app.open();
    await app.compare('a', 'older');
    // Browsers in tests don't keep pages for the Back button, so pretend.
    await page.evaluate(() => {
      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await app.b.fill('newer');
    await page.getByRole('button', { name: 'Recent' }).click();
    await expect(page.locator('#recent-list .title')).toHaveText(['newer']);
    await page.reload();
    await expect(app.b).toHaveText('newer');
  });

  test('those of the previous version are moved over', async ({ app, page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const old = {
        id: 'diff_1',
        leftContent: 'l',
        rightContent: 'from before',
        syntax: 'text',
        createdAt: '2026-08-01T00:00:00Z',
      };
      localStorage.setItem(
        'recent-diffs-storage',
        JSON.stringify({ state: { recentDiffs: [old] } }),
      );
      localStorage.setItem('diff-storage', '{}');
    });
    await app.open();
    await page.getByRole('button', { name: 'Recent' }).click();
    await expect(page.locator('#recent-list .title')).toHaveText(['from before']);
    expect(await page.evaluate(() => Object.keys(localStorage))).not.toContain('diff-storage');
  });
});

test('the inline view takes a new original that is much longer', async ({ app, page }) => {
  await app.open();
  await app.compare('same\nshort', 'same');
  await page.getByRole('radio', { name: 'Inline' }).check();
  await expect(page.locator('.removed-lines .removed')).toHaveText(['short']);
  await dropFiles(page, [file('long.txt', ['same', ...numbered(60)].join('\n'))]);
  await expect(page.locator('.removed-lines .removed')).toHaveCount(60);
});

test.describe('exports', () => {
  test('a patch keeps what the view ignores, and uses the file name', async ({ app, page }) => {
    await app.open();
    await dropFiles(page, [
      file('a.txt', 'if (x)\r\nend\r\n'),
      file('a.txt', 'if  (x)\r\nend\r\n'),
    ]);
    await app.option('Ignore whitespace');
    await expect(app.result).toContainText('No differences other than whitespace.');
    await page.getByRole('button', { name: 'Export' }).click();
    const [saved] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download patch' }).click(),
    ]);
    expect(saved.suggestedFilename()).toBe('a.txt.patch');
    expect(await readFile(await saved.path(), 'utf8')).toBe(
      '--- a/a.txt\n+++ b/a.txt\n@@ -1,2 +1,2 @@\n-if (x)\r\n+if  (x)\r\n end\r\n',
    );
  });

  test('a file keeps its name and line endings through undo and a reload', async ({
    app,
    page,
  }) => {
    const names = page.locator('.head h2');
    await app.open();
    await dropFiles(page, [file('a.txt', A.replaceAll('\n', '\r\n')), file('b.txt', B)]);
    await expect(names).toHaveText(['a.txt', 'b.txt']);
    await app.a.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await expect(names).toHaveText(['Original', 'b.txt']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(names).toHaveText(['a.txt', 'b.txt']);
    await expect(page.locator('.note')).toHaveText(['CRLF line endings', 'LF line endings']);

    await dropFiles(page, [file('wrong.md', 'wrong')]);
    await expect(names).toHaveText(['wrong.md', 'b.txt']);
    await app.a.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(names).toHaveText(['a.txt', 'b.txt']);

    await page.reload();
    await expect(names).toHaveText(['a.txt', 'b.txt']);
    await expect(page.locator('.note')).toHaveText(['CRLF line endings', 'LF line endings']);
  });

  test('during a long comparison is still of what is on screen', async ({ app, page }) => {
    const lines = numbered(20_000);
    await app.open();
    await app.compare(lines.join('\n'), lines.with(9000, 'changed').join('\n'));
    await expect(app.result).toContainText('1 change');
    await page.keyboard.press('ControlOrMeta+a');
    const [saved] = await Promise.all([
      page.waitForEvent('download'),
      // In one go, so that the comparison can't have finished in between.
      page.evaluate(() => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', 'only this');
        const paste = new ClipboardEvent('paste', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        });
        document.activeElement!.dispatchEvent(paste);
        document.querySelector<HTMLElement>('[data-export="html"]')!.click();
      }),
    ]);
    expect(await readFile(await saved.path(), 'utf8')).toContain('only this');
  });

  test('printing hands over the whole comparison, not the visible part', async ({ app, page }) => {
    await page.addInitScript(() => {
      window.print = () =>
        window.parent.document.body.setAttribute('data-printed', document.body.textContent!);
    });
    const lines = numbered(400);
    await app.open();
    await app.compare(lines.join('\n'), lines.map((x, i) => (i % 40 ? x : `${x}!`)).join('\n'));
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('button', { name: 'Print or save as PDF' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-printed', /line 0 aaaa!/);
    await expect(page.locator('body')).toHaveAttribute('data-printed', /line 360 aaaa!/);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('goes from the first paste to the second to the answer', async ({ app, page }) => {
    await app.open();
    await page.evaluate((text) => navigator.clipboard.writeText(text), A);
    await page.getByRole('button', { name: 'Paste' }).tap();
    await expect(page.getByRole('radio', { name: 'Changed' })).toBeChecked();
    await page.evaluate((text) => navigator.clipboard.writeText(text), B);
    await page.getByRole('button', { name: 'Paste' }).tap();
    await expect(page.getByRole('radio', { name: 'Difference' })).toBeChecked();
    await expect(page.locator('.removed-lines .removed')).toHaveText(['two']);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test('works without a connection after the first visit', async ({ app, page, context }) => {
  await app.open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => caches.keys())).toHaveLength(1);
  await context.setOffline(true);
  await page.reload();
  await app.compare(A, B);
  await expect(app.result).toContainText('1 change');
});

test('the browser itself blocks any attempt to send data', async ({ page }) => {
  await page.goto('/');
  const outcome = await page.evaluate(async () => {
    const blocked: string[] = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      blocked.push(event.effectiveDirective),
    );
    await fetch('https://example.com/?text=secret').catch(() => {});
    await fetch('/?text=secret').catch(() => {});
    new Image().src = 'https://example.com/?text=secret';
    navigator.sendBeacon('https://example.com/', 'secret');
    await new Promise((resolve) => setTimeout(resolve, 300));
    return blocked;
  });
  expect(outcome.filter((x) => x === 'connect-src')).toHaveLength(3);
  expect(outcome).toContain('img-src');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility problems in ${colorScheme}`, async ({ app, page }) => {
    await page.emulateMedia({ colorScheme });
    await app.open();
    const check = async (state: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      const found = violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map((x) => x.html.slice(0, 120))}`,
      );
      expect(found, state).toEqual([]);
    };
    await check('empty');
    await page.getByRole('button', { name: 'See an example' }).click();
    await expect(app.result).toContainText('6 changes');
    await check('side by side');
    await page.getByRole('radio', { name: 'Inline' }).check();
    await page.getByRole('button', { name: 'Options' }).click();
    await check('inline, with options open');
  });
}
