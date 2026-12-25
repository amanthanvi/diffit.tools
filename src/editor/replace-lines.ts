import type { ChangeSpec, Text } from '@codemirror/state';

/**
 * The change that replaces lines `[start, end)` with other lines.
 *
 * Newlines separate lines, so there is one fewer than there are lines. Adding
 * or removing whole lines has to take a neighbouring newline along, and which
 * one depends on whether a line follows.
 */
export function replaceLines(doc: Text, start: number, end: number, lines: string[]): ChangeSpec {
  const insert = lines.join('\n');
  if (end > start && lines.length > 0) {
    return { from: doc.line(start + 1).from, to: doc.line(end).to, insert };
  }
  if (lines.length > 0) {
    return start < doc.lines
      ? { from: doc.line(start + 1).from, insert: `${insert}\n` }
      : { from: doc.length, insert: `\n${insert}` };
  }
  if (end === start) return [];
  if (end < doc.lines) return { from: doc.line(start + 1).from, to: doc.line(end + 1).from };
  return { from: start > 0 ? doc.line(start).to : 0, to: doc.length };
}
