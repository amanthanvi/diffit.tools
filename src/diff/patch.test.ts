import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toPatch } from './patch.ts';
import { random } from './testing.ts';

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
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'diffit-patch-'));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    // Git for Windows can rewrite line endings, which is not what this tests.
    execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: dir });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  // Each file is one case, and git applies them all in one process.
  it('turns the original into the changed text, byte for byte', () => {
    const next = random(11);
    const words = ['', 'a', 'b', 'c', '  d', '\te', 'é ☕', 'long line of text'];
    const make = () => {
      const body = Array.from({ length: 1 + next(14) }, () => words[next(words.length)]).join('\n');
      return next(2) ? `${body}\n` : body;
    };
    const cases = Array.from({ length: 400 }, (_, i) => ({
      name: `f${i}.txt`,
      a: make(),
      b: make(),
    })).filter(({ a, b }) => a !== b && a !== '' && b !== '');

    for (const context of [1, 3]) {
      for (const { name, a } of cases) writeFileSync(join(dir, name), a);
      const all = cases.map(({ name, a, b }) => toPatch(a, b, { nameA: name, context })).join('');
      execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: dir, input: all });
      for (const { name, b } of cases) expect(readFileSync(join(dir, name), 'utf8')).toBe(b);
    }
  });
});
