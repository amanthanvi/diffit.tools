import { diffLines, diffWordsWithSpace } from 'diff';

export type DiffChangeType = 'added' | 'removed' | 'unchanged';

/** A run of text within a line, marked as added/removed by the word-level diff. */
export interface DiffSegment {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export interface DiffChange {
  type: DiffChangeType;
  oldLineNumber?: number;
  newLineNumber?: number;
  /** The line as it appears on its own side. */
  content: string;
  /**
   * Only set on `unchanged` lines whose two sides are not byte-identical —
   * which happens under ignoreCase/ignoreWhitespace. Without this the split
   * view renders the left text in the right pane.
   */
  rightContent?: string;
  /** Word-level breakdown, present only on lines paired with a counterpart. */
  segments?: DiffSegment[];
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  header: string;
  changes: DiffChange[];
  /** Index range into `DiffResult.changes` that this hunk covers. */
  startIndex: number;
  endIndex: number;
}

export interface DiffInsights {
  totalChanges: number;
  additions: number;
  deletions: number;
  similarity: number;
  hunks: number;
  changeIntensity: number[];
}

export interface DiffResult {
  /** Every line of the comparison, in order. Hunks index into this. */
  changes: DiffChange[];
  hunks: DiffHunk[];
  insights: DiffInsights;
  /**
   * Whether each side's final line lacked a trailing newline. Only the patch
   * writer needs this, but it cannot be recovered from `changes` — and without
   * it every exported patch claims a trailing newline the pasted text does not
   * have, which `git apply` rejects as a context mismatch.
   */
  eof: { oldNoNewline: boolean; newNoNewline: boolean };
}

export interface DiffOptions {
  contextLines?: number;
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
  /** Compute intra-line word segments for paired changed lines. */
  wordDiff?: boolean;
}

const DEFAULT_CONTEXT = 3;

/**
 * Attach word-level segments to adjacent removed/added runs.
 *
 * `diffLines` marks a whole line changed even when one character moved, so a
 * second pass pairs the Nth removed line with the Nth added line of the same
 * run and diffs them by word. Runs of unequal length pair as far as they can;
 * the remainder is a genuine insertion or deletion and gets no segments.
 */
function attachWordSegments(changes: DiffChange[]): void {
  let i = 0;
  while (i < changes.length) {
    if (changes[i].type !== 'removed') {
      i += 1;
      continue;
    }

    const removedStart = i;
    while (i < changes.length && changes[i].type === 'removed') i += 1;
    const addedStart = i;
    while (i < changes.length && changes[i].type === 'added') i += 1;

    const removedCount = addedStart - removedStart;
    const addedCount = i - addedStart;
    const pairs = Math.min(removedCount, addedCount);

    for (let p = 0; p < pairs; p += 1) {
      const before = changes[removedStart + p];
      const after = changes[addedStart + p];
      const parts = diffWordsWithSpace(before.content, after.content);

      before.segments = parts
        .filter((part) => !part.added)
        .map((part) => ({ value: part.value, removed: part.removed || undefined }));
      after.segments = parts
        .filter((part) => !part.removed)
        .map((part) => ({ value: part.value, added: part.added || undefined }));
    }
  }
}

/**
 * Line-diff two documents using the Myers algorithm.
 *
 * Returns the complete line list *and* hunks that index into it, so a caller
 * can render collapsed regions and expand them without recomputing anything.
 */
export function computeDiff(left: string, right: string, options: DiffOptions = {}): DiffResult {
  // diffLines has no ignoreCase option, so case folding is done up front and
  // content is read back from the untouched originals by line index.
  const processedLeft = options.ignoreCase ? left.toLowerCase() : left;
  const processedRight = options.ignoreCase ? right.toLowerCase() : right;

  const origLeftLines = left.split('\n');
  const origRightLines = right.split('\n');

  const parts = diffLines(processedLeft, processedRight, {
    ignoreWhitespace: options.ignoreWhitespace,
  });

  const changes: DiffChange[] = [];
  let oldLine = 1;
  let newLine = 1;
  let additions = 0;
  let deletions = 0;

  for (const part of parts) {
    // `count` is authoritative; deriving it from part.value re-implements the
    // tokenizer and can disagree with it.
    const lineCount = part.count ?? part.value.replace(/\n$/, '').split('\n').length;

    for (let j = 0; j < lineCount; j += 1) {
      if (part.added) {
        changes.push({
          type: 'added',
          newLineNumber: newLine,
          content: origRightLines[newLine - 1] ?? '',
        });
        newLine += 1;
        additions += 1;
      } else if (part.removed) {
        changes.push({
          type: 'removed',
          oldLineNumber: oldLine,
          content: origLeftLines[oldLine - 1] ?? '',
        });
        oldLine += 1;
        deletions += 1;
      } else {
        const leftText = origLeftLines[oldLine - 1] ?? '';
        const rightText = origRightLines[newLine - 1] ?? '';
        changes.push({
          type: 'unchanged',
          oldLineNumber: oldLine,
          newLineNumber: newLine,
          content: leftText,
          // Under ignoreCase/ignoreWhitespace the two sides can differ while
          // still comparing equal.
          rightContent: rightText === leftText ? undefined : rightText,
        });
        oldLine += 1;
        newLine += 1;
      }
    }
  }

  if (options.wordDiff !== false) {
    attachWordSegments(changes);
  }

  const hunks = buildHunks(changes, options.contextLines ?? DEFAULT_CONTEXT);

  const oldTotal = Math.max(oldLine - 1, 0);
  const newTotal = Math.max(newLine - 1, 0);
  const denominator = oldTotal + newTotal;
  // Every line contributes once, so an empty file against an N-line file is
  // 0% similar rather than the 50% a `total * 2` denominator produced.
  const rawSimilarity = denominator === 0 ? 1 : 1 - (additions + deletions) / denominator;
  // Only an identical pair reports 100%. Rounding alone would show "100%
  // similar" next to a non-zero change count for any large-enough document.
  const similarity =
    additions + deletions === 0 ? 100 : Math.min(99, Math.round(rawSimilarity * 100));

  return {
    changes,
    hunks,
    eof: {
      oldNoNewline: left.length > 0 && !left.endsWith('\n'),
      newNoNewline: right.length > 0 && !right.endsWith('\n'),
    },
    insights: {
      totalChanges: additions + deletions,
      additions,
      deletions,
      similarity: Math.max(0, Math.min(100, similarity)),
      hunks: hunks.length,
      changeIntensity: hunks.map((h) => {
        const changed = h.changes.filter((c) => c.type !== 'unchanged').length;
        return h.changes.length > 0 ? changed / h.changes.length : 0;
      }),
    },
  };
}

/**
 * Group changes into hunks of changed lines plus `context` lines either side,
 * merging hunks separated by a gap small enough that collapsing it would save
 * nothing.
 */
function buildHunks(changes: DiffChange[], context: number): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let i = 0;

  while (i < changes.length) {
    while (i < changes.length && changes[i].type === 'unchanged') i += 1;
    if (i >= changes.length) break;

    const startIndex = Math.max(0, i - context);
    let endIndex = i;

    while (i < changes.length) {
      if (changes[i].type !== 'unchanged') {
        i += 1;
        endIndex = i;
      } else {
        const gapStart = i;
        while (i < changes.length && changes[i].type === 'unchanged') i += 1;
        const gapLength = i - gapStart;

        if (i < changes.length && gapLength <= context * 2) {
          endIndex = i;
        } else {
          endIndex = Math.min(gapStart + context, changes.length);
          break;
        }
      }
    }

    const hunkChanges = changes.slice(startIndex, endIndex);
    if (hunkChanges.length === 0) continue;

    hunks.push({
      ...hunkBounds(changes, startIndex, endIndex),
      changes: hunkChanges,
      startIndex,
      endIndex,
    });
  }

  return hunks;
}

/**
 * The `@@` line numbers and counts for `changes[startIndex, endIndex)`.
 *
 * Exported because the patch writer sometimes emits a wider range than the
 * viewer's hunk — a zero-context hunk at EOF needs a line of context that the
 * viewer has no use for — and the two must agree on how a header is derived.
 *
 * Each start scans for a change that actually carries that axis. Taking it
 * from the first entry silently reports a new-side number as oldStart when a
 * range begins with an added line.
 *
 * At zero context a range can be entirely additions, or entirely deletions,
 * and then one axis has no line inside it at all. It still needs an anchor:
 * git's convention is the last line that exists *before* the range with a
 * count of zero, so `@@ -2,0 +3,1 @@` reads "insert after old line 2". Only a
 * range at the very start of that side gets 0.
 */
export function hunkBounds(changes: DiffChange[], startIndex: number, endIndex: number) {
  const slice = changes.slice(startIndex, endIndex);

  const anchor = (axis: 'oldLineNumber' | 'newLineNumber') => {
    const inside = slice.find((c) => c[axis] !== undefined)?.[axis];
    if (inside !== undefined) return inside;
    for (let j = startIndex - 1; j >= 0; j -= 1) {
      const before = changes[j][axis];
      if (before !== undefined) return before;
    }
    return 0;
  };

  const oldStart = anchor('oldLineNumber');
  const newStart = anchor('newLineNumber');
  const oldLines = slice.filter((c) => c.type !== 'added').length;
  const newLines = slice.filter((c) => c.type !== 'removed').length;

  return {
    oldStart,
    oldLines,
    newStart,
    newLines,
    header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
  };
}
