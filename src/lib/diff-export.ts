import { hunkBounds, type DiffChange, type DiffResult } from './diff-engine';

/**
 * Serialise a diff as a unified patch that `git apply` accepts.
 *
 * Both headers name the *same* path. There are no filenames here — the two
 * sides are pasted text — and naming them differently (`a/original` →
 * `b/modified`) makes git read the patch as a rename, so applying it would
 * delete the file being patched instead of editing it in place. `path` is a
 * placeholder callers are expected to edit to match their own tree.
 */
export function toUnifiedPatch(result: DiffResult, { path = 'comparison.txt' } = {}): string {
  const { changes, hunks, eof } = result;
  if (hunks.length === 0) return '';

  // The marker belongs after whichever emitted line is last in its own file —
  // which is not necessarily the last line of the patch, since the final line
  // can be a deletion on one side and an addition on the other.
  const lastOld = findLastIndex(changes, (c) => c.type !== 'added');
  const lastNew = findLastIndex(changes, (c) => c.type !== 'removed');

  const out = [`--- a/${path}`, `+++ b/${path}`];

  /**
   * Whether the last hunk has to carry a line of context it would not
   * otherwise have.
   *
   * A patch encodes "this file gained or lost its trailing newline" by putting
   * the `\ No newline` marker next to a line git can anchor against. At zero
   * context the final hunk can be nothing but the deleted EOF line, and then
   * there is no anchor: git strips the previous line's terminator along with
   * the deleted line, so a file that should end `…b\n` ends `…b`.
   *
   * `git diff -U0` has the same hole — its own output, applied with
   * `--unidiff-zero`, loses the newline on this input too — so this is one
   * place worth being better than the reference rather than bug-compatible
   * with it. One leading context line is enough, and was verified to be.
   */
  const needsEofContext = eof.oldNoNewline !== eof.newNoNewline;

  for (const [h, hunk] of hunks.entries()) {
    let start = hunk.startIndex;

    if (
      needsEofContext &&
      h === hunks.length - 1 &&
      changes[start]?.type !== 'unchanged' &&
      changes[start - 1]?.type === 'unchanged' &&
      // Never reach back into a hunk already emitted; that would duplicate it.
      start - 1 >= (hunks[h - 1]?.endIndex ?? 0)
    ) {
      start -= 1;
    }

    out.push(
      start === hunk.startIndex ? hunk.header : hunkBounds(changes, start, hunk.endIndex).header
    );

    for (let i = start; i < hunk.endIndex; i += 1) {
      const change = changes[i];
      const prefix = change.type === 'added' ? '+' : change.type === 'removed' ? '-' : ' ';
      out.push(prefix + change.content);

      // A context line ends both files, so it takes at most one marker.
      const endsOld = i === lastOld && eof.oldNoNewline && change.type !== 'added';
      const endsNew = i === lastNew && eof.newNoNewline && change.type !== 'removed';
      if (endsOld || endsNew) out.push(NO_NEWLINE);
    }
  }

  return out.join('\n') + '\n';
}

const NO_NEWLINE = '\\ No newline at end of file';

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (predicate(items[i])) return i;
  }
  return -1;
}

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c
  );
}

function renderRow(change: DiffChange, showLineNumbers: boolean): string {
  const sign = change.type === 'added' ? '+' : change.type === 'removed' ? '-' : ' ';
  const numbers = showLineNumbers
    ? `<span class="n">${change.oldLineNumber ?? ''}</span><span class="n">${change.newLineNumber ?? ''}</span>`
    : '';
  return `<div class="row ${change.type}">${numbers}<span class="s">${sign}</span><span class="c">${escapeHtml(change.content)}</span></div>`;
}

export interface HtmlExportOptions {
  showLineNumbers?: boolean;
  timestamp?: string;
  title?: string;
}

/**
 * Serialise the computed diff as a standalone HTML document.
 *
 * This renders the *diff* — collapsed regions and all. The previous export
 * emitted the two raw inputs side by side, which was not a diff at all, and
 * its line numbering used a single CSS counter for the whole block so every
 * line rendered as "1".
 */
export function toStandaloneHtml(result: DiffResult, options: HtmlExportOptions = {}): string {
  const { showLineNumbers = true, timestamp, title = 'Diff' } = options;
  const { insights, changes, hunks } = result;

  const body: string[] = [];
  let cursor = 0;

  for (const hunk of hunks) {
    if (hunk.startIndex > cursor) {
      body.push(`<div class="gap">${hunk.startIndex - cursor} unchanged lines</div>`);
    }
    for (let i = hunk.startIndex; i < hunk.endIndex; i += 1) {
      body.push(renderRow(changes[i], showLineNumbers));
    }
    cursor = hunk.endIndex;
  }
  if (changes.length > cursor) {
    body.push(`<div class="gap">${changes.length - cursor} unchanged lines</div>`);
  }
  if (hunks.length === 0) {
    body.push('<div class="gap">No changes</div>');
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  /* The app's world, hardcoded. This file has to stand alone with no
     stylesheet behind it, so the tokens cannot be referenced — but an export
     that looks nothing like the tool it came from is a worse outcome than a
     duplicated palette. Same rules apply: warm ground, square corners, and
     colour carried by the text rather than by the row behind it. */
  :root { color-scheme: light dark; }
  body { font: 14px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         margin: 2rem; background: #f4f2ec; color: #24262a; }
  h1 { font-size: 1.125rem; font-weight: 600; letter-spacing: -.01em; margin: 0 0 .35rem; }
  .meta { color: #8b8e88; font-size: .75rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          letter-spacing: .04em; margin-bottom: 1.5rem; }
  .diff { border: 1px solid #cfcabd; background: #fbfaf6;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
  .row { display: flex; white-space: pre; }
  .row.added { color: #35682a; }
  .row.removed { color: #9c3b30; }
  .n { width: 3.5em; flex: none; text-align: right; padding-right: .75em;
       color: #a9a89f; user-select: none; }
  .s { width: 1.5em; flex: none; text-align: center; user-select: none; }
  .c { flex: 1; }
  .gap { border-top: 1px solid #e2ded1; border-bottom: 1px solid #e2ded1;
         color: #8b8e88; padding: .25rem .75rem; font-size: .6875rem; }
  @media (prefers-color-scheme: dark) {
    body { background: #14171a; color: #d8d2c4; }
    .diff { background: #191d21; border-color: #38414a; }
    .row.added { color: #8fbe72; }
    .row.removed { color: #cf8a80; }
    .n { color: #5c666c; }
    .gap { border-color: #2b333a; color: #6f7a80; }
  }
  /* Colour is the only channel that print can drop, and the +/- glyph and the
     line numbers already carry the same information, so nothing is lost if a
     printer ignores this. */
  @media print {
    body { margin: 0; }
    .diff { break-inside: auto; }
    .row { break-inside: avoid; }
  }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p class="meta">${insights.similarity}% similar &middot; ${insights.additions} added &middot; ${insights.deletions} removed${timestamp ? ` &middot; ${escapeHtml(timestamp)}` : ''}</p>
<div class="diff">
${body.join('\n')}
</div>
</body>
</html>
`;
}
