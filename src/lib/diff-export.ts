import type { DiffChange, DiffResult } from './diff-engine';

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

  for (const hunk of hunks) {
    out.push(hunk.header);

    for (let i = hunk.startIndex; i < hunk.endIndex; i += 1) {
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
  :root { color-scheme: light dark; }
  body { font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 2rem; }
  h1 { font-size: 1.25rem; margin: 0 0 .25rem; }
  .meta { color: #6b7280; font-size: .8125rem; margin-bottom: 1.5rem; }
  .diff { border: 1px solid #e5e7eb; border-radius: 6px; overflow: hidden;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
  .row { display: flex; white-space: pre; }
  .row.added { background: #e6ffed; }
  .row.removed { background: #ffeef0; }
  .n { width: 3.5em; flex: none; text-align: right; padding-right: .75em;
       color: #9ca3af; user-select: none; }
  .s { width: 1.5em; flex: none; text-align: center; user-select: none; }
  .c { flex: 1; }
  .gap { background: #f3f4f6; color: #6b7280; padding: .25rem .75rem; font-size: .75rem; }
  @media (prefers-color-scheme: dark) {
    body { background: #0b0f19; color: #e5e7eb; }
    .diff { border-color: #1f2937; }
    .row.added { background: #06301a; }
    .row.removed { background: #3b0d12; }
    .gap { background: #111827; }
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
