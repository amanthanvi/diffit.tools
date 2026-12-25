import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { encodeShare, type SharedComparison } from '../src/app/share.ts';

/** Lines that are all different, so a line can be recognised on both sides. */
export const numbered = (count: number) =>
  Array.from({ length: count }, (_, i) => `line ${i} ${'abcdefgh'[i % 8].repeat(4)}`);

export class App {
  readonly page: Page;
  readonly a: Locator;
  readonly b: Locator;
  readonly result: Locator;

  constructor(page: Page) {
    this.page = page;
    this.a = page.getByRole('textbox', { name: 'Original text' });
    this.b = page.getByRole('textbox', { name: 'Changed text' });
    this.result = page.locator('.summary');
  }

  async open(path = '/') {
    await this.page.goto(path);
    await expect(this.a.or(this.b).first()).toBeVisible();
  }

  /** Paste for real, through the clipboard and the keyboard. */
  async paste(text: string) {
    await this.page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await this.page.keyboard.press('ControlOrMeta+v');
  }

  /** What someone does: open the page, paste, paste. */
  async compare(a: string, b: string) {
    if (!(await this.a.evaluate((element) => element === document.activeElement)))
      await this.a.click();
    await this.paste(a);
    await expect(this.b).toBeFocused();
    await this.paste(b);
    await expect(this.result).not.toContainText('Now add');
  }

  async option(name: string, on = true) {
    await this.page.getByRole('button', { name: 'Options' }).click();
    await this.page.getByRole('checkbox', { name }).setChecked(on);
    await this.page.keyboard.press('Escape');
  }

  /**
   * How far apart the two sides draw the lines they have in common, in pixels,
   * and how many such lines were on screen to compare.
   */
  async misalignment() {
    return this.page.evaluate(() => {
      const box = document.querySelector('#scroller')!.getBoundingClientRect();
      const tops = (pane: string) => {
        const found = new Map<string, number>();
        for (const line of document.querySelectorAll(`${pane} .cm-line`)) {
          const { top, bottom } = line.getBoundingClientRect();
          const text = line.textContent ?? '';
          if (text && bottom > box.top && top < box.bottom) found.set(text, top);
        }
        return found;
      };
      const [a, b] = [tops('#pane-a'), tops('#pane-b')];
      const shared = [...a.keys()].filter((text) => b.has(text));
      return {
        lines: shared.length,
        worst: Math.max(0, ...shared.map((text) => Math.abs(a.get(text)! - b.get(text)!))),
      };
    });
  }

  async expectAligned(atLeast = 5) {
    await expect
      .poll(async () => {
        const { lines, worst } = await this.misalignment();
        return lines >= atLeast ? worst : `only ${lines} lines in common on screen`;
      })
      .toBeLessThan(1);
  }
}

/** Drop files on the left or right half of the page. */
export async function dropFiles(page: Page, files: { name: string; bytes: number[] }[], x = 100) {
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
export const file = (name: string, text: string) => ({
  name,
  bytes: [...new TextEncoder().encode(text)],
});

export const linkTo = async (shared: SharedComparison) => `/${await encodeShare(shared)}`;

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await use(new App(page));
    expect(errors, 'errors in the browser console').toEqual([]);
  },
});

export { expect };
