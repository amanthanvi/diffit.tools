import type { Block, Comparison } from './compare.ts';
import { type CompareOptions, compareWords, type Span } from './words.ts';

export interface HtmlOptions extends CompareOptions {
  nameA?: string;
  nameB?: string;
  /** Unchanged lines to keep around each change. */
  context?: number;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The comparison as one HTML file with no scripts and nothing to load. */
export function toHtml(
  a: string,
  b: string,
  { blocks, added, removed }: Comparison,
  { nameA = 'Original', nameB = 'Changed', context = 3, ...options }: HtmlOptions = {},
): string {
  const linesA = a.split('\n');
  const linesB = b.split('\n');
  const rows: string[] = [];
  const row = (kind: string, old: number | '', now: number | '', sign: string, html: string) =>
    rows.push(
      `<tr${kind && ` class="${kind}"`}><td>${old}</td><td>${now}</td><td>${sign}</td><td>${html}</td></tr>`,
    );

  const visible = blocks.filter((block) => !block.ignored);
  /** Index in `blocks` of the first one that does not end before line `j`. */
  let next = 0;
  /** The number in the original of an unchanged line, if it has one there. */
  const oldNumber = (j: number): number | '' => {
    while (next < blocks.length && blocks[next].b1 <= j) next++;
    const block = blocks[next];
    if (block && block.b0 <= j) {
      // Ignored blocks can have more lines on one side than on the other.
      const row = block.rows.find(({ b }) => b === j);
      return row ? row.a + 1 : '';
    }
    const previous = blocks[next - 1];
    return j + (previous ? previous.a1 - previous.b1 : 0) + 1;
  };
  let j = 0;
  /** Write the unchanged lines up to line `end` of the changed text. */
  const unchanged = (end: number, isFirst: boolean, isLast: boolean) => {
    const keepAfter = isFirst ? 0 : context;
    const keepBefore = isLast ? 0 : context;
    const hidden = end - j - keepAfter - keepBefore;
    while (j < end) {
      if (hidden > 1 && end - j === hidden + keepBefore) {
        rows.push(`<tr class="gap"><td colspan="4">${hidden} unchanged lines</td></tr>`);
        j += hidden;
        continue;
      }
      row('', oldNumber(j), j + 1, '', escapeHtml(linesB[j]));
      j++;
    }
  };

  for (const block of visible) {
    // Between two shown blocks there may be ignored ones, which can hold a
    // different number of lines on each side. The changed text is shown.
    unchanged(block.b0, block === visible[0], false);
    const words = wordSpans(block, linesA, linesB, options);
    for (let i = block.a0; i < block.a1; i++)
      row('del', i + 1, '', '−', mark(linesA[i], words.a.get(i)));
    for (; j < block.b1; j++) row('ins', '', j + 1, '+', mark(linesB[j], words.b.get(j)));
  }
  unchanged(linesB.length, visible.length === 0, true);

  const title =
    nameA === nameB ? escapeHtml(nameA) : `${escapeHtml(nameA)} compared with ${escapeHtml(nameB)}`;
  const ignoring = [
    options.ignoreWhitespace && 'whitespace',
    options.ignoreCase && 'upper and lower case',
  ].filter(Boolean);
  const summary =
    (visible.length ? `Lines: ${removed} removed, ${added} added` : 'No differences') +
    (ignoring.length ? `, ignoring ${ignoring.join(' and ')}` : '');
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>${STYLE}</style>
<h1>${title}</h1>
<p>${summary}</p>
<table>
${rows.join('\n')}
</table>
</html>
`;
}

function wordSpans(block: Block, linesA: string[], linesB: string[], options: CompareOptions) {
  const a = new Map<number, Span[]>();
  const b = new Map<number, Span[]>();
  for (const row of block.rows) {
    if (!row.similar) continue;
    const spans = compareWords(linesA[row.a], linesB[row.b], options);
    a.set(row.a, spans.a);
    b.set(row.b, spans.b);
  }
  return { a, b };
}

function mark(line: string, spans: Span[] = []): string {
  let html = '';
  let at = 0;
  for (const [from, to] of spans) {
    html += `${escapeHtml(line.slice(at, from))}<mark>${escapeHtml(line.slice(from, to))}</mark>`;
    at = to;
  }
  return html + escapeHtml(line.slice(at));
}

const STYLE = `
:root{color-scheme:light dark;--del:#fdeceb;--del-word:#f8c3bf;--ins:#e2f5ec;--ins-word:#a5e0c3;--dim:#6b6b6b;--line:#ddd}
@media(prefers-color-scheme:dark){:root{--del:#3a2221;--del-word:#75332f;--ins:#17312650;--ins-word:#1f6a48;--dim:#999;--line:#3a3a3a}}
body{font:14px/1.5 system-ui,sans-serif;margin:2rem}
h1{font-size:1.125rem;margin:0}
p{color:var(--dim);margin:.25rem 0 1.5rem}
table{border-collapse:collapse;width:100%;font:12px/1.6 ui-monospace,"Cascadia Mono",Menlo,Consolas,monospace}
td{padding:0 .5rem;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}
td:nth-child(-n+3){width:1px;white-space:nowrap;text-align:right;color:var(--dim);user-select:none}
.del{background:var(--del)}.del mark{background:var(--del-word)}
.ins{background:var(--ins)}.ins mark{background:var(--ins-word)}
mark{color:inherit;border-radius:2px}
.gap td{width:auto;text-align:center;color:var(--dim);padding:.25rem;border-block:1px solid var(--line)}
@media print{body{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}tr{break-inside:avoid}}
`;
