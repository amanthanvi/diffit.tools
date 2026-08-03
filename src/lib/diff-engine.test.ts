import { describe, expect, it } from 'vitest';

import { computeDiff, toUnifiedPatch } from './diff-engine';

const lines = (...xs: string[]) => xs.join('\n');

describe('computeDiff', () => {
  it('reports no changes for identical input', () => {
    const r = computeDiff('a\nb\nc', 'a\nb\nc');
    expect(r.insights.additions).toBe(0);
    expect(r.insights.deletions).toBe(0);
    expect(r.insights.similarity).toBe(100);
    expect(r.hunks).toHaveLength(0);
  });

  // The deleted Rust stub compared positionally, so inserting one line at the
  // top reported every following line as changed.
  it('treats an insertion at the top as one added line', () => {
    const r = computeDiff(lines('b', 'c', 'd'), lines('a', 'b', 'c', 'd'));
    expect(r.insights.additions).toBe(1);
    expect(r.insights.deletions).toBe(0);
    expect(r.changes.filter((c) => c.type === 'unchanged')).toHaveLength(3);
  });

  it('scores an empty document against a full one as 0% similar, not 50%', () => {
    const r = computeDiff('', lines('a', 'b', 'c', 'd'));
    expect(r.insights.similarity).toBe(0);
  });

  it('scores two entirely different documents as 0% similar', () => {
    const r = computeDiff(lines('a', 'b'), lines('x', 'y'));
    expect(r.insights.similarity).toBe(0);
  });

  it('scores a mostly-identical document as highly similar', () => {
    const left = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 5', 'line five');
    expect(computeDiff(left, right).insights.similarity).toBeGreaterThan(90);
  });

  it('never emits a line number for the wrong side', () => {
    const r = computeDiff(lines('a', 'b'), lines('a', 'x', 'b'));
    for (const c of r.changes) {
      if (c.type === 'added') expect(c.oldLineNumber).toBeUndefined();
      if (c.type === 'removed') expect(c.newLineNumber).toBeUndefined();
    }
  });
});

describe('hunks', () => {
  it('covers the full change list via startIndex/endIndex', () => {
    const left = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 10', 'CHANGED').replace('line 90', 'CHANGED');
    const r = computeDiff(left, right, { contextLines: 3 });

    expect(r.hunks.length).toBe(2);
    for (const h of r.hunks) {
      expect(r.changes.slice(h.startIndex, h.endIndex)).toEqual(h.changes);
    }
  });

  // The previous implementation dropped these lines with no record of how
  // many, so the viewer could not say "N unchanged lines" without guessing.
  it('leaves the skipped region recoverable between hunks', () => {
    const left = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 10', 'CHANGED').replace('line 90', 'CHANGED');
    const r = computeDiff(left, right, { contextLines: 3 });

    const [first, second] = r.hunks;
    const gap = r.changes.slice(first.endIndex, second.startIndex);
    expect(gap.length).toBeGreaterThan(0);
    expect(gap.every((c) => c.type === 'unchanged')).toBe(true);
  });

  it('merges hunks separated by a gap smaller than twice the context', () => {
    const left = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 10', 'A').replace('line 13', 'B');
    const r = computeDiff(left, right, { contextLines: 3 });
    expect(r.hunks).toHaveLength(1);
  });

  it('honours contextLines', () => {
    const left = Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 30', 'CHANGED');
    expect(computeDiff(left, right, { contextLines: 1 }).hunks[0].changes.length).toBeLessThan(
      computeDiff(left, right, { contextLines: 5 }).hunks[0].changes.length
    );
  });
});

describe('word-level segments', () => {
  it('marks only the changed words within a modified line', () => {
    const r = computeDiff('the quick brown fox', 'the quick red fox');
    const removed = r.changes.find((c) => c.type === 'removed');
    const added = r.changes.find((c) => c.type === 'added');

    expect(removed?.segments?.some((s) => s.removed && s.value.includes('brown'))).toBe(true);
    expect(added?.segments?.some((s) => s.added && s.value.includes('red'))).toBe(true);
    // The unchanged words must not be marked.
    expect(removed?.segments?.some((s) => !s.removed && s.value.includes('the'))).toBe(true);
  });

  it('reassembles the original line from its segments', () => {
    const r = computeDiff('alpha beta gamma', 'alpha delta gamma');
    for (const c of r.changes) {
      if (c.segments) {
        expect(c.segments.map((s) => s.value).join('')).toBe(c.content);
      }
    }
  });

  it('leaves unpaired insertions without segments', () => {
    // Trailing newlines matter: 'a' and 'a\n' are different tokens to
    // diffLines, so without them this is a remove+add rather than an append.
    const r = computeDiff('a\n', 'a\nb\nc\n');
    const added = r.changes.filter((c) => c.type === 'added');
    expect(added.length).toBe(2);
    expect(added.every((c) => c.segments === undefined)).toBe(true);
  });
});

describe('ignoreCase / ignoreWhitespace', () => {
  it('treats case-only differences as unchanged', () => {
    const r = computeDiff('Hello', 'hello', { ignoreCase: true });
    expect(r.insights.additions).toBe(0);
    expect(r.insights.deletions).toBe(0);
  });

  // The split view previously rendered the left text in both panes for these.
  it('keeps the right-hand text when the two sides differ but compare equal', () => {
    const r = computeDiff('Hello', 'hello', { ignoreCase: true });
    const unchanged = r.changes.find((c) => c.type === 'unchanged');
    expect(unchanged?.content).toBe('Hello');
    expect(unchanged?.rightContent).toBe('hello');
  });

  it('treats indentation-only differences as unchanged when ignoring whitespace', () => {
    const r = computeDiff('  a', '\ta', { ignoreWhitespace: true });
    expect(r.insights.totalChanges).toBe(0);
  });
});

describe('toUnifiedPatch', () => {
  it('emits headers and prefixed lines', () => {
    const r = computeDiff(lines('a', 'b', 'c'), lines('a', 'x', 'c'));
    const patch = toUnifiedPatch(r);

    expect(patch).toContain('--- a/original');
    expect(patch).toContain('+++ b/modified');
    expect(patch).toMatch(/@@ -\d+,\d+ \+\d+,\d+ @@/);
    expect(patch).toContain('-b');
    expect(patch).toContain('+x');
    expect(patch).toContain(' a');
    expect(patch.endsWith('\n')).toBe(true);
  });

  it('returns an empty patch when nothing changed', () => {
    expect(toUnifiedPatch(computeDiff('a\nb', 'a\nb'))).toBe('');
  });
});

describe('similarity reporting', () => {
  it('reserves 100% for identical documents', () => {
    const left = Array.from({ length: 300 }, (_, i) => `line ${i}`).join('\n');
    const right = left.replace('line 4', 'CHANGED');
    const r = computeDiff(left, right);

    expect(r.insights.totalChanges).toBeGreaterThan(0);
    // 2 changes in 600 lines rounds to 100% without the guard.
    expect(r.insights.similarity).toBeLessThan(100);
    expect(r.insights.similarity).toBe(99);
  });
});
