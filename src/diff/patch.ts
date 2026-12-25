import { changedRanges, type LineRange } from './compare.ts';

export interface PatchOptions {
  nameA?: string;
  nameB?: string;
  /** Unchanged lines around each change. `git apply` needs at least one. */
  context?: number;
}

const NO_NEWLINE = '\\ No newline at end of file';

/**
 * Write the difference as a unified patch that `git apply` accepts.
 *
 * This compares the texts again instead of reusing what is on screen. A patch
 * has to reproduce the changed text exactly, so it can't skip what the view
 * was told to ignore. It also counts lines differently: an editor shows "a\n"
 * as two lines, and git sees one line that ends in a newline.
 */
export function toPatch(
  a: string,
  b: string,
  { nameA = 'original.txt', nameB = nameA, context = 3 }: PatchOptions = {},
): string {
  const [linesA, openA] = gitLines(a);
  const [linesB, openB] = gitLines(b);
  const endA = linesA.length;
  const endB = linesB.length;
  const hunks = group(changedRanges(keys(linesA, openA), keys(linesB, openB)), context);
  if (hunks.length === 0) return '';

  // Git takes something like a date at the end of a name for a timestamp, unless
  // a tab marks where the name ends.
  const header = (name: string) => (/\s/.test(name) ? `${name}\t` : name);
  const out = [`--- a/${header(nameA)}`, `+++ b/${header(nameB)}`];
  const write = (sign: string, line: string, last: boolean) => {
    out.push(sign + line);
    if (last) out.push(NO_NEWLINE);
  };
  for (const hunk of hunks) {
    const first = hunk[0];
    const last = hunk[hunk.length - 1];
    const before = Math.min(context, first.a0, first.b0);
    const after = Math.min(context, endA - last.a1, endB - last.b1);
    const fromA = first.a0 - before;
    const fromB = first.b0 - before;
    const countA = last.a1 + after - fromA;
    const countB = last.b1 + after - fromB;
    // An empty side is numbered by the line before it.
    const startA = countA === 0 ? fromA : fromA + 1;
    const startB = countB === 0 ? fromB : fromB + 1;
    out.push(`@@ -${startA},${countA} +${startB},${countB} @@`);

    let at = fromA;
    for (const { a0, a1, b0, b1 } of hunk) {
      for (; at < a0; at++) write(' ', linesA[at], false);
      for (; at < a1; at++) write('-', linesA[at], openA && at === endA - 1);
      for (let j = b0; j < b1; j++) write('+', linesB[j], openB && j === endB - 1);
    }
    for (; at < last.a1 + after; at++) write(' ', linesA[at], openA && at === endA - 1);
  }
  return `${out.join('\n')}\n`;
}

/** The lines of a text, and whether the last one is missing its newline. */
function gitLines(text: string): [lines: string[], open: boolean] {
  const lines = text.split('\n');
  const open = lines[lines.length - 1] !== '';
  if (!open) lines.pop();
  return [lines, open];
}

/** A last line without a newline differs from the same line with one. */
function keys(lines: string[], open: boolean): string[] {
  return open ? lines.with(-1, `${lines[lines.length - 1]}\n`) : lines;
}

/** Put changes whose context would touch into one hunk. */
function group(changes: LineRange[], context: number): LineRange[][] {
  const hunks: LineRange[][] = [];
  for (const change of changes) {
    const hunk = hunks[hunks.length - 1];
    if (hunk && change.a0 - hunk[hunk.length - 1].a1 <= context * 2) hunk.push(change);
    else hunks.push([change]);
  }
  return hunks;
}
