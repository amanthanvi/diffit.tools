import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toPatch } from './patch.ts';
import { random } from './testing.ts';

const run = promisify(execFile);

describe('toPatch', () => {
  it('writes nothing when nothing changed', () => {
    expect(toPatch('a\nb', 'a\nb')).toBe('');
  });

  it('writes headers, context and changes', () => {
    expect(toPatch('a\nb\nc\n', 'a\nx\nc\n', { nameA: 'f.txt' })).toBe(
      '--- a/f.txt\n+++ b/f.txt\n@@ -1,3 +1,3 @@\n a\n-b\n+x\n c\n',
    );
  });

  it('marks a missing final newline on the side that lacks it', () => {
    expect(toPatch('a\n', 'a')).toContain('-a\n+a\n\\ No newline at end of file\n');
    expect(toPatch('a', 'a\n')).toContain('-a\n\\ No newline at end of file\n+a\n');
  });

  it('splits distant changes into hunks', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`);
    const edited = lines.with(2, 'x').with(35, 'y');
    expect(toPatch(lines.join('\n'), edited.join('\n')).match(/^@@/gm)).toHaveLength(2);
  });
});

describe('git apply', () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'diffit-patch-'));
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  const next = random(11);
  const words = ['', 'a', 'b', 'c', '  d', '\te', 'é ☕', 'long line of text'];
  const make = (isWindows: boolean) => {
    const body = Array.from({ length: 1 + next(14) }, () => words[next(words.length)]).join('\n');
    const text = next(2) ? `${body}\n` : body;
    return isWindows ? `\uFEFF${text.replaceAll('\n', '\r\n')}` : text;
  };
  const cases = Array.from({ length: 400 }, (_, i) => ({
    // Git takes a date at the end of a name for something else if it can.
    name: i % 3 === 0 ? `notes ${i} 2024-01-02` : `f${i}.txt`,
    a: make(i % 4 === 0),
    b: make(i % 4 === 0),
  })).filter(({ a, b }) => a !== b && a !== '' && b !== '');

  // Each file is one case, and git applies them all in one process.
  it.concurrent.each([1, 3])(
    'turns the original into the changed text, byte for byte, with %i lines of context',
    async (context) => {
      const cwd = join(root, String(context));
      await mkdir(cwd);
      await run('git', ['init', '-q'], { cwd });
      const all = cases.map(({ name, a, b }) => toPatch(a, b, { nameA: name, context })).join('');
      await Promise.all([
        writeFile(join(cwd, 'all.patch'), all),
        ...cases.map(({ name, a }) => writeFile(join(cwd, name), a)),
      ]);
      // Git for Windows can rewrite line endings, which is not what this tests.
      const exact = ['-c', 'core.autocrlf=false'];
      await run('git', [...exact, 'apply', '--whitespace=nowarn', 'all.patch'], { cwd });
      const results = await Promise.all(cases.map(({ name }) => readFile(join(cwd, name), 'utf8')));
      expect(results).toEqual(cases.map(({ b }) => b));
    },
    // Writing this many files can be slow on a busy machine.
    30_000,
  );
});
