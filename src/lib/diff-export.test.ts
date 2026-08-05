import { describe, expect, it } from 'vitest';

import { computeDiff } from './diff-engine';
import { toStandaloneHtml, toUnifiedPatch } from './diff-export';

const lines = (...xs: string[]) => xs.join('\n');

describe('toUnifiedPatch', () => {
  it('emits headers and prefixed lines', () => {
    const r = computeDiff(lines('a', 'b', 'c'), lines('a', 'x', 'c'));
    const patch = toUnifiedPatch(r);

    // Same path on both sides — differing paths make git treat the patch as a
    // rename and delete the file it is applied to.
    expect(patch).toContain('--- a/comparison.txt');
    expect(patch).toContain('+++ b/comparison.txt');
    expect(patch).toMatch(/@@ -\d+,\d+ \+\d+,\d+ @@/);
    expect(patch).toContain('-b');
    expect(patch).toContain('+x');
    expect(patch).toContain(' a');
    expect(patch.endsWith('\n')).toBe(true);
  });

  it('returns an empty patch when nothing changed', () => {
    expect(toUnifiedPatch(computeDiff('a\nb', 'a\nb'))).toBe('');
  });

  // Pasted text rarely ends in a newline, so this is the common case, not an
  // edge case. Without the marker `git apply` rejects the patch outright:
  // "error: comparison.txt: patch does not apply".
  describe('trailing newline', () => {
    const NO_NEWLINE = '\\ No newline at end of file';

    it('marks a final line with no trailing newline on both sides', () => {
      const patch = toUnifiedPatch(computeDiff('one\ntwo\nthree', 'one\nTWO\nthree'));
      // One marker only: the last line is context, and context ends both files.
      expect(patch.match(/\\ No newline/g)).toHaveLength(1);
      expect(patch.trimEnd().endsWith(NO_NEWLINE)).toBe(true);
    });

    it('omits the marker when both sides end with a newline', () => {
      const patch = toUnifiedPatch(computeDiff('one\ntwo\nthree\n', 'one\nTWO\nthree\n'));
      expect(patch).not.toContain(NO_NEWLINE);
    });

    it('marks only the side that lacks the newline', () => {
      const oldOnly = toUnifiedPatch(computeDiff('one\ntwo', 'one\ntwo\n'));
      const newOnly = toUnifiedPatch(computeDiff('one\ntwo\n', 'one\ntwo'));

      for (const patch of [oldOnly, newOnly]) {
        const lines = patch.split('\n');
        const marker = lines.findIndex((l) => l === NO_NEWLINE);
        expect(marker).toBeGreaterThan(-1);
        // The marker annotates the line above it, so it can never lead a hunk.
        expect(lines[marker - 1]).toMatch(/^[ +-]/);
      }

      expect(oldOnly.split('\n').at(-2)).not.toBe(NO_NEWLINE);
      expect(newOnly.trimEnd().endsWith(NO_NEWLINE)).toBe(true);
    });

    it('does not emit a marker when the last line sits in a collapsed region', () => {
      const filler = Array.from({ length: 40 }, (_, i) => `f${i}`).join('\n');
      // Only the first line changes; the file's last line is far outside the
      // hunk, so the patch never reaches EOF and needs no marker.
      const patch = toUnifiedPatch(computeDiff(`a\n${filler}`, `A\n${filler}`));
      expect(patch).not.toContain(NO_NEWLINE);
    });
  });

  /**
   * At zero context a hunk can hold only additions, or only deletions, leaving
   * one axis with no line inside the hunk to take a number from. The anchor
   * then has to come from the line before the hunk, exactly as `git diff -U0`
   * does it.
   *
   * Anchoring at 0 instead — which is what the `?? 0` fallback did — is not a
   * cosmetic error. `git apply` rejects `@@ -0,0` outright, and
   * `git apply --unidiff-zero` accepts it and inserts at the top of the file,
   * silently editing the wrong place. Both were reproduced against git 2.43
   * before this was fixed.
   */
  describe('zero context', () => {
    const NO_NEWLINE = '\\ No newline at end of file';
    const header = (patch: string) => patch.split('\n').find((l) => l.startsWith('@@'));

    it('anchors a pure insertion to the old line it follows', () => {
      const patch = toUnifiedPatch(
        computeDiff('one\ntwo\nthree\nfour\n', 'one\ntwo\nINSERTED\nthree\nfour\n', {
          contextLines: 0,
        })
      );
      // `git diff -U0` emits `@@ -2,0 +3 @@` for this edit.
      expect(header(patch)).toBe('@@ -2,0 +3,1 @@');
    });

    it('anchors a pure deletion to the new line it follows', () => {
      const patch = toUnifiedPatch(computeDiff('a\nb\nc\nd\n', 'a\nc\nd\n', { contextLines: 0 }));
      // `git diff -U0` emits `@@ -2 +1,0 @@`.
      expect(header(patch)).toBe('@@ -2,1 +1,0 @@');
    });

    it('uses 0 only when the hunk really is at the start of that side', () => {
      const patch = toUnifiedPatch(
        computeDiff('one\ntwo\n', 'FIRST\none\ntwo\n', { contextLines: 0 })
      );
      // Nothing precedes it on the old side, so 0 is the correct anchor here —
      // `git diff -U0` agrees: `@@ -0,0 +1 @@`.
      expect(header(patch)).toBe('@@ -0,0 +1,1 @@');
    });

    /**
     * A patch says "this file gained or lost its trailing newline" by putting
     * the `\ No newline` marker next to a line git can anchor against. At zero
     * context the final hunk can be nothing but the deleted EOF line, and then
     * git strips the *previous* line's terminator along with it — the applied
     * file ends `…b` where it should end `…b\n`.
     *
     * `git diff -U0` has the same hole: its own output for this input, applied
     * with `--unidiff-zero`, loses the newline too. Verified against git 2.43,
     * which is why the fix adds context rather than matching the reference.
     */
    it('carries a context line when the EOF newline state changes', () => {
      const patch = toUnifiedPatch(computeDiff('\nc\nb\nb', '\n\t\nc\nb\n', { contextLines: 0 }), {
        path: 'f.txt',
      });

      // The last hunk reaches back one unchanged line so the marker has an
      // anchor; without it the header is `@@ -4,1 +4,0 @@` and the newline dies.
      expect(patch).toContain('@@ -3,2 +4,1 @@');
      expect(patch.split('\n').slice(-4, -1)).toEqual([' b', '-b', NO_NEWLINE]);
    });

    it('does not add context when both sides agree about the trailing newline', () => {
      const patch = toUnifiedPatch(computeDiff('a\nb\nc\n', 'a\nB\nc\n', { contextLines: 0 }));
      expect(patch).not.toContain(NO_NEWLINE);
      // Still a bare zero-context hunk: nothing widened it.
      expect(patch).toContain('@@ -2,1 +2,1 @@');
      expect(patch.split('\n').filter((l) => l.startsWith(' '))).toEqual([]);
    });

    it('still anchors correctly when context is present', () => {
      const patch = toUnifiedPatch(
        computeDiff('one\ntwo\nthree\nfour\n', 'one\ntwo\nINSERTED\nthree\nfour\n', {
          contextLines: 1,
        })
      );
      expect(header(patch)).toBe('@@ -2,2 +2,3 @@');
    });
  });
});

describe('toStandaloneHtml', () => {
  it('renders the diff, not the two raw inputs', () => {
    const r = computeDiff(lines('a', 'b', 'c'), lines('a', 'x', 'c'));
    const html = toStandaloneHtml(r);

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('class="row removed"');
    expect(html).toContain('class="row added"');
    // The old export emitted two <pre> blocks of raw content side by side.
    expect(html).not.toContain('<h3>Original</h3>');
  });

  it('escapes markup in the content', () => {
    const r = computeDiff('<script>alert(1)</script>', '<b>safe</b>');
    const html = toStandaloneHtml(r);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('reports collapsed regions rather than dropping them silently', () => {
    const left = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 10', 'A').replace('line 90', 'B');
    const html = toStandaloneHtml(computeDiff(left, right, { contextLines: 3 }));
    expect(html).toMatch(/\d+ unchanged lines/);
  });

  it('includes measured stats in the header', () => {
    const r = computeDiff(lines('a', 'b'), lines('a', 'x'));
    const html = toStandaloneHtml(r);
    expect(html).toContain(`${r.insights.similarity}% similar`);
    expect(html).toContain(`${r.insights.additions} added`);
  });
});
