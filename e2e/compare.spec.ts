import { expect, numbered, test } from './fixtures.ts';

test('pasting twice shows the difference', async ({ app, page }) => {
  await app.open();
  // No click needed: the page is ready for the first paste.
  await expect(app.a).toBeFocused();
  await app.compare('host: localhost\nport: 80\nend', 'host: localhost\nport: 443\nend');
  await expect(app.result).toContainText('1 change');
  await expect(page.locator('#pane-a .cm-line.removed .word')).toHaveText('80');
  await expect(page.locator('#pane-b .cm-line.added .word')).toHaveText('443');
});

test('editing either side updates the difference in place', async ({ app, page }) => {
  await app.open();
  await app.compare('one\ntwo\nthree', 'one\n2\nthree');
  await expect(app.result).toContainText('1 change');
  await page.locator('#pane-b .cm-line', { hasText: '2' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('two');
  await expect(app.result).toContainText('No differences.');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.result).toContainText('1 change');
});

test('keeps matching lines level when one side has more of them', async ({ app }) => {
  const lines = numbered(300);
  const edited = lines.flatMap((line, i) =>
    i % 17 === 3 ? [] : i % 13 === 5 ? [`${line} edited`, 'new one', 'new two'] : [line],
  );
  await app.open();
  await app.option('Hide unchanged lines', false);
  await app.compare(lines.join('\n'), edited.join('\n'));
  await app.expectAligned();
  for (const top of [900, 2600, 4400, 1200]) {
    await app.page.locator('#scroller').evaluate((element, y) => element.scrollTo(0, y), top);
    await app.expectAligned();
  }
});

test('keeps matching lines level when long lines wrap on one side only', async ({ app, page }) => {
  const lines = numbered(400);
  const long = (i: number) => `${'some more words '.repeat((i % 5) * 9)}(${i})`;
  const edited = lines.map((line, i) => (i % 7 === 2 ? `${line} ${long(i)}` : line));
  await app.open();
  await app.option('Hide unchanged lines', false);
  await app.compare(lines.join('\n'), edited.join('\n'));
  await app.expectAligned();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('F7');
    await app.expectAligned(3);
  }
  await page.locator('#scroller').evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await app.expectAligned();
  await page.locator('#scroller').evaluate((element) => element.scrollBy(0, -3000));
  await app.expectAligned();
  await page.setViewportSize({ width: 900, height: 700 });
  await app.expectAligned();
});

test('stays level without wrapping, and scrolls both sides sideways together', async ({
  app,
  page,
}) => {
  const lines = numbered(60);
  await app.open();
  await app.option('Wrap long lines', false);
  await app.compare(
    lines.join('\n'),
    lines.with(9, `${lines[9]} ${'wide '.repeat(200)}`).join('\n'),
  );
  await app.expectAligned();
  await page.locator('#pane-b .scrollbar').evaluate((element) => element.scrollTo(400, 0));
  await expect
    .poll(() => page.locator('#pane-b .cm-scroller').evaluate((element) => element.scrollLeft))
    .toBe(400);
});

test('hides long unchanged stretches and opens them on both sides', async ({ app, page }) => {
  const lines = numbered(200);
  await app.open();
  await app.compare(lines.join('\n'), lines.with(100, 'changed').join('\n'));
  await expect(page.locator('#pane-a .fold')).toHaveText([
    '97 unchanged lines',
    '96 unchanged lines',
  ]);
  await app.expectAligned();
  await page.locator('#pane-b .fold').first().click();
  await expect(page.locator('#pane-a .fold')).toHaveCount(1);
  await expect(page.locator('#pane-b .fold')).toHaveCount(1);
  await app.expectAligned();
});

test('moves between changes with the keyboard and the buttons', async ({ app, page }) => {
  const lines = numbered(500);
  const edited = lines.with(50, 'x').with(250, 'y').with(450, 'z');
  await app.open();
  await app.option('Hide unchanged lines', false);
  await app.compare(lines.join('\n'), edited.join('\n'));
  // The first change comes into view by itself.
  await expect(page.locator('#pane-b .cm-line.added')).toBeInViewport();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(app.result).toContainText('1 of 3 changes');
  await page.keyboard.press('F7');
  await expect(app.result).toContainText('2 of 3 changes');
  await expect(page.locator('#pane-b .cm-line', { hasText: /^y$/ })).toBeInViewport();
  await page.getByRole('button', { name: 'Next change' }).click();
  await page.getByRole('button', { name: 'Next change' }).click();
  await expect(app.result).toContainText('1 of 3 changes');
  await page.keyboard.press('Shift+F7');
  await expect(app.result).toContainText('3 of 3 changes');
});

test('takes a change from one side to the other, and can undo it', async ({ app, page }) => {
  await app.open();
  await app.compare('a\nb\nc\nd', 'a\nB\nc\nd\ne');
  await expect(app.result).toContainText('2 changes');
  await page.getByRole('button', { name: 'Use the original on both sides' }).first().click();
  await expect(app.result).toContainText('1 change');
  await expect(app.b).toContainText('b');
  const takeChanged = page.getByRole('button', { name: 'Use the changed text on both sides' });
  await expect(takeChanged).toHaveCount(1);
  await takeChanged.click();
  await expect(app.result).toContainText('No differences.');
  await app.a.focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.result).toContainText('1 change');
});

test('a second click on the same button does not touch other lines', async ({ app, page }) => {
  await app.open();
  await app.compare('a\nb\nc\nd', 'a\nnew\nmore\nc\nD');
  await page
    .getByRole('button', { name: 'Use the original on both sides, line 2' })
    .evaluate((button: HTMLElement) => {
      button.click();
      button.click();
    });
  await expect(app.result).toContainText('1 change');
  await expect(page.locator('#pane-b .cm-line')).toHaveText(['a', 'b', 'c', 'D']);
  await expect(app.b).toBeFocused();
});

test('typing during a long comparison ends with the right answer', async ({ app, page }) => {
  const lines = numbered(30_000);
  await app.open();
  await app.option('Hide unchanged lines', false);
  await app.compare(lines.join('\n'), lines.with(5, 'x').join('\n'));
  await expect(app.result).toContainText('1 change');
  await app.b.focus();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.type('a\nb\nc\n');
  await page.locator('#scroller').evaluate((element) => element.scrollTo(0, 5000));
  await expect(app.result).toContainText('2 changes');
  await app.expectAligned();
});

test('the inline view shows removed lines between the others', async ({ app, page }) => {
  await app.open();
  await app.compare('a\nport 80\nc\ngone', 'a\nport 443\nc');
  await page.getByRole('radio', { name: 'Inline' }).check();
  await expect(app.a).toBeHidden();
  await expect(page.locator('.removed-lines .removed')).toHaveText(['port 80', 'gone']);
  await expect(page.locator('.removed-lines .word')).toHaveText('80');
  await app.b.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('\ngone');
  await expect(app.result).toContainText('1 change');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Inline' })).toBeChecked();
});

test('says so when only ignored differences are left', async ({ app }) => {
  await app.open();
  await app.compare('if (a) {\n  b();\n}', 'if (a) {\n\tb();\n}');
  await expect(app.result).toContainText('1 change');
  await expect(app.page.locator('#pane-b .tab')).toHaveCount(1);
  await app.option('Ignore whitespace');
  await expect(app.result).toContainText('No differences other than whitespace.');
  await app.b.click();
  await app.page.keyboard.type('x');
  await expect(app.result).toContainText('1 change, ignoring whitespace');
});

test('finds text that is not on screen', async ({ app, page }) => {
  const lines = numbered(2000);
  await app.open();
  await app.compare(lines.join('\n'), lines.with(3, 'x').join('\n'));
  await page.keyboard.press('ControlOrMeta+f');
  await page.getByPlaceholder('Find in the changed text').pressSequentially('line 1500 ');
  await page.keyboard.press('Enter');
  await expect(page.locator('#pane-b .cm-searchMatch-selected')).toBeInViewport();
  await app.expectAligned();
});

test('compares large files without blocking the page', async ({ app, page }) => {
  const lines = Array.from({ length: 120_000 }, (_, i) => `2026-01-01 id=${i} took ${i % 977}ms`);
  const edited = lines.map((line, i) => (i % 400 === 7 ? line.replace('took', 'needed') : line));
  await app.open();
  await app.compare(lines.join('\n'), edited.join('\n'));
  await expect(app.result).toContainText('300 changes', { timeout: 15_000 });
  await app.expectAligned();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+F7');
  await expect(app.result).toContainText('296 of 300 changes');
  await app.expectAligned();
});

test('stays level with more changes than it can line up at once', async ({ app, page }) => {
  const lines = numbered(9000);
  const edited = lines.flatMap((line, i) =>
    i % 9 === 1 ? [] : i % 9 === 5 ? [`${line} edited`, `extra ${i}`, `extra ${i} more`] : [line],
  );
  await app.open();
  await app.compare(lines.join('\n'), edited.join('\n'));
  await expect(app.result).toContainText('2,000 changes');
  await app.expectAligned();
  for (const share of [0.5, 0.1, 0.93]) {
    await page
      .locator('#scroller')
      .evaluate((element, part) => element.scrollTo(0, element.scrollHeight * part), share);
    await app.expectAligned();
  }
  await page.keyboard.press('Shift+F7');
  await app.expectAligned();
});
