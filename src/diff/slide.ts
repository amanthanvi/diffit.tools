/**
 * Choose where an insertion or deletion starts when several places are equally
 * correct.
 *
 * Adding a function next to a similar one can be described as inserting
 * `… } function b() {` or `function b() { … }`. Both are valid diffs of the
 * same length, and only the second is how a person would put it. The scoring is
 * the "indent heuristic" that git has used by default since 2.14: prefer
 * boundaries at blank lines and at shallow indentation.
 */

const MAX_BLANKS = 20;
const INDENT_WEIGHT = 60;
/** A long repetitive region offers many positions. The nearest are enough. */
const MAX_SHIFT = 200;

interface Split {
  atEnd: boolean;
  indent: number;
  blanksBefore: number;
  indentBefore: number;
  blanksAfter: number;
  indentAfter: number;
}

/** Width of the leading whitespace, or -1 for a blank line. */
function indentOf(line: string): number {
  let width = 0;
  for (let i = 0; i < line.length; i++) {
    const code = line.charCodeAt(i);
    if (code === 32) width++;
    else if (code === 9) width += 8 - (width % 8);
    else if (code !== 13) return Math.min(width, 200);
  }
  return -1;
}

function measure(lines: string[], at: number): Split {
  const split: Split = {
    atEnd: at >= lines.length,
    indent: at >= lines.length ? -1 : indentOf(lines[at]),
    blanksBefore: 0,
    indentBefore: -1,
    blanksAfter: 0,
    indentAfter: -1,
  };
  for (let i = at - 1; i >= 0; i--) {
    split.indentBefore = indentOf(lines[i]);
    if (split.indentBefore !== -1) break;
    if (++split.blanksBefore === MAX_BLANKS) {
      split.indentBefore = 0;
      break;
    }
  }
  for (let i = at + 1; i < lines.length; i++) {
    split.indentAfter = indentOf(lines[i]);
    if (split.indentAfter !== -1) break;
    if (++split.blanksAfter === MAX_BLANKS) {
      split.indentAfter = 0;
      break;
    }
  }
  return split;
}

function score(split: Split): { indent: number; penalty: number } {
  let penalty = 0;
  if (split.indentBefore === -1 && split.blanksBefore === 0) penalty += 1;
  if (split.atEnd) penalty += 21;

  const blanksAfter = split.indent === -1 ? 1 + split.blanksAfter : 0;
  const blanks = split.blanksBefore + blanksAfter;
  penalty += -30 * blanks + 6 * blanksAfter;

  const indent = split.indent !== -1 ? split.indent : split.indentAfter;
  if (indent !== -1 && split.indentBefore !== -1 && indent !== split.indentBefore) {
    if (indent > split.indentBefore) penalty += blanks ? 10 : -4;
    else if (split.indentAfter !== -1 && split.indentAfter > indent) penalty += blanks ? 17 : 24;
    else penalty += blanks ? 17 : 23;
  }
  return { indent, penalty };
}

/**
 * Slide every one-sided change on `lines` to its most readable position.
 *
 * `changed` marks the lines without a counterpart, and `other` does the same
 * for the opposite document. Both are walked in step, so a change that faces
 * one on the other side is recognised as a replacement and left where it is.
 */
export function slideChanges(
  ids: Int32Array,
  lines: string[],
  changed: Uint8Array,
  other: Uint8Array,
): void {
  const n = ids.length;
  let i = 0;
  let j = 0;
  while (i < n) {
    const start = i;
    while (i < n && changed[i]) i++;
    const facing = j;
    while (j < other.length && other[j]) j++;

    if (i > start && j === facing) {
      const shift = bestShift(ids, lines, changed, other, start, i, j);
      changed.fill(0, start, i);
      changed.fill(1, start + shift, i + shift);
      if (shift > 0) {
        i += shift;
        j += shift;
      }
    }
    // Step over the unchanged pair that ended both runs.
    i++;
    j++;
  }
}

/** How far to move the change `[start, end)`, which sits before `other[j]`. */
function bestShift(
  ids: Int32Array,
  lines: string[],
  changed: Uint8Array,
  other: Uint8Array,
  start: number,
  end: number,
  j: number,
): number {
  // Moving by one is the same edit when the line it leaves equals the line it
  // takes in. Stop before touching another change on either side.
  let up = 0;
  while (
    up < MAX_SHIFT &&
    start - up > 0 &&
    j - up > 0 &&
    !changed[start - up - 1] &&
    !other[j - up - 1] &&
    ids[start - up - 1] === ids[end - up - 1]
  ) {
    up++;
  }
  let down = 0;
  while (
    down < MAX_SHIFT &&
    end + down < ids.length &&
    j + down < other.length &&
    !changed[end + down] &&
    !other[j + down] &&
    ids[start + down] === ids[end + down]
  ) {
    down++;
  }
  if (up === 0 && down === 0) return 0;

  let best = -up;
  let bestIndent = Number.POSITIVE_INFINITY;
  let bestPenalty = 0;
  for (let shift = -up; shift <= down; shift++) {
    const top = score(measure(lines, start + shift));
    const bottom = score(measure(lines, end + shift));
    const indent = top.indent + bottom.indent;
    const penalty = top.penalty + bottom.penalty;
    // Equal scores go to the later position, which is also git's choice.
    if (INDENT_WEIGHT * Math.sign(indent - bestIndent) + (penalty - bestPenalty) <= 0) {
      best = shift;
      bestIndent = indent;
      bestPenalty = penalty;
    }
  }
  return best;
}
