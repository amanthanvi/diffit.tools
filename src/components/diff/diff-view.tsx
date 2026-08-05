'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronsUpDown } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { SyntaxTokens } from '@/hooks/use-syntax-tokens';
import type { DiffChange, DiffResult } from '@/lib/diff-engine';
import { buildRows, changeBlocks, type DiffRow } from '@/lib/diff-rows';
import { mergeSpans, type SyntaxToken } from '@/lib/spans';
import { cn } from '@/lib/utils';

export type DiffViewMode = 'split' | 'unified';

export interface DiffViewProps {
  result: DiffResult;
  mode?: DiffViewMode;
  showLineNumbers?: boolean;
  /** Per-line syntax tokens, or empty arrays when highlighting is off. */
  tokens?: SyntaxTokens;
  /** Cap on the scroll-container height in pixels; short diffs shrink to fit. */
  maxHeight?: number;
  className?: string;
}

const NO_TOKENS: SyntaxTokens = { left: [], right: [] };

/** Estimated row height in px. Rows are single-line and non-wrapping. */
const ROW_HEIGHT = 21;

function LineNumber({ value }: { value?: number }) {
  return (
    <span className="inline-block w-12 shrink-0 select-none pr-2 text-right text-xs text-muted-foreground">
      {value ?? ''}
    </span>
  );
}

/**
 * Renders a line's text with two independent channels: syntax colour on the
 * text, and a low-alpha mark on the words that actually changed.
 *
 * They cannot nest — a token boundary and a word-diff boundary fall wherever
 * they fall — so `mergeSpans` flattens them into one run list carrying both.
 *
 * When a language is picked, Shiki's inline colour wins on the text and the
 * side is still carried by three other channels: the word mark, the +/- glyph,
 * and the line numbers. Colour is never the only signal.
 */
function LineContent({
  change,
  side,
  tokens,
}: {
  change: DiffChange;
  side: 'old' | 'new';
  tokens: SyntaxToken[][];
}) {
  const text = side === 'new' ? (change.rightContent ?? change.content) : change.content;
  const lineNumber = side === 'new' ? change.newLineNumber : change.oldLineNumber;
  const lineTokens = lineNumber === undefined ? undefined : tokens[lineNumber - 1];

  // Nothing to compose: no highlighting and no counterpart.
  if (!lineTokens?.length && !change.segments) return <>{text}</>;

  return (
    <>
      {mergeSpans(lineTokens, change.segments, text).map((span, i) => (
        <span
          key={i}
          style={span.color ? { color: span.color } : undefined}
          className={cn(
            span.removed && 'bg-[hsl(var(--diff-removed))]/22',
            span.added && 'bg-[hsl(var(--diff-added))]/22'
          )}
        >
          {span.value}
        </span>
      ))}
    </>
  );
}

function GapRow({ count, onExpand }: { count: number; onExpand: () => void }) {
  return (
    <button
      type="button"
      onClick={onExpand}
      className="flex w-full items-center gap-2 border-y border-rule/60 bg-muted/50 px-3 font-mono text-[0.6875rem] text-muted-foreground transition-colors hover:bg-muted"
      style={{ height: ROW_HEIGHT }}
    >
      <ChevronsUpDown className="h-3 w-3 shrink-0" />
      <span>
        {count.toLocaleString()} unchanged {count === 1 ? 'line' : 'lines'}
      </span>
    </button>
  );
}

export function DiffView({
  result,
  mode = 'split',
  showLineNumbers = true,
  tokens = NO_TOKENS,
  maxHeight = 600,
  className,
}: DiffViewProps) {
  // Expansion is presentational, so it lives here rather than in the options
  // that trigger a recompute.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(
    () => buildRows(result, expanded, { pairSides: mode === 'split' }),
    [result, expanded, mode]
  );
  const blocks = useMemo(() => changeBlocks(rows), [rows]);

  // Row index -> the change block it belongs to, so a row can draw its own
  // revision mark without scanning the block list on every render.
  const blockOfRow = useMemo(() => {
    const map = new Map<number, number>();
    blocks.forEach((block, b) => {
      for (let i = block.start; i < block.end; i += 1) map.set(i, b);
    });
    return map;
  }, [blocks]);

  /**
   * Which change block the navigator is pointing at.
   *
   * Clamped on read rather than reset in an effect. Editing the panes or
   * toggling a filter can shrink the block list under a stored index, and the
   * counter then read impossibly — `△3 of 1` — with no row marked active until
   * a click happened to wrap it back into range. Deriving the clamp keeps the
   * displayed value inside the list for the render that shrank it, with no
   * second render and nothing for React 19's set-state-in-effect rule to
   * catch. The stored index survives, so undoing the edit returns you to where
   * you were.
   */
  const [storedBlock, setActiveBlock] = useState(0);
  const activeBlock = Math.min(storedBlock, Math.max(0, blocks.length - 1));

  /**
   * Width the content needs before a line has to be clipped.
   *
   * Virtualized rows are absolutely positioned, so they never widen their
   * scroller no matter how long a line is — the overflow-auto container only
   * ever measured itself, and long lines were simply unreachable. Sizing the
   * spacer explicitly gives the scroller something to scroll.
   */
  const contentWidth = useMemo(() => {
    let longestLeft = 0;
    let longestRight = 0;
    for (const row of rows) {
      if (row.kind !== 'line') continue;
      if (row.left) longestLeft = Math.max(longestLeft, row.left.content.length);
      const right = row.right;
      if (right) {
        longestRight = Math.max(longestRight, (right.rightContent ?? right.content).length);
      }
    }

    const gutter = 1.5; // the revision gutter, in rem
    const numbers = showLineNumbers ? 3 : 0; // one line-number column, in rem
    // `ch` is the mono advance width, so a line of N characters is N ch wide.
    if (mode === 'split') {
      // Twice the wider side, not the sum of the two.
      //
      // The panes are `flex-1`, so they divide this width evenly however
      // asymmetric the content is. Sizing it to the sum gave a 1,000-character
      // line opposite a short replacement about half the room it needed — and
      // each pane is `overflow-hidden`, so scrolling the row could never
      // reveal the clipped tail. Measured at 1280px: 3,930px of the line was
      // unreachable. Doubling the wider side gives each pane that side's full
      // width, and keeps the two columns equal, which is what a split view is.
      const widest = Math.max(longestLeft, longestRight);
      return `calc(${gutter}rem + 1px + 2 * (${numbers}rem + ${widest}ch + 1rem))`;
    }
    return `calc(${gutter}rem + ${numbers * 2}rem + 1rem + ${Math.max(longestLeft, longestRight)}ch + 1rem)`;
  }, [rows, mode, showLineNumbers]);

  // Shrink to fit. A ten-line diff previously reserved the full 600px, leaving
  // most of the page empty below it.
  const viewportHeight = Math.min(maxHeight, Math.max(rows.length * ROW_HEIGHT, ROW_HEIGHT));

  // TanStack Virtual returns functions that cannot be memoized; that is how
  // the library is designed and there is no alternative API.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 24,
  });

  const expand = useCallback((key: string) => {
    setExpanded((prev) => new Set(prev).add(key));
  }, []);

  const renderRow = (row: DiffRow, index: number) => {
    if (row.kind === 'gap') {
      return <GapRow count={row.count} onExpand={() => expand(row.key)} />;
    }

    const block = blockOfRow.get(index);
    const marked = block !== undefined;

    if (mode === 'split') {
      return (
        <div className="flex h-full font-mono text-sm">
          <RevisionGutter
            block={block}
            first={marked && blocks[block].start === index}
            active={block === activeBlock}
          />
          <div className="flex min-w-0 flex-1">
            {showLineNumbers && <LineNumber value={row.left?.oldLineNumber} />}
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden whitespace-pre px-2',
                // Colour is carried by the text. Nothing is read through a
                // tint — the single largest legibility decision in the design.
                row.left?.type === 'removed' && 'text-[hsl(var(--diff-removed))]',
                // An empty cell opposite an insertion. The faintest possible
                // wash marks the gap as intentional rather than as a line that
                // failed to render.
                !row.left && 'bg-muted/40'
              )}
            >
              {row.left && <LineContent change={row.left} side="old" tokens={tokens.left} />}
            </div>
          </div>
          <div className="w-px shrink-0 bg-border" />
          <div className="flex min-w-0 flex-1">
            {showLineNumbers && <LineNumber value={row.right?.newLineNumber} />}
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden whitespace-pre px-2',
                row.right?.type === 'added' && 'text-[hsl(var(--diff-added))]',
                !row.right && 'bg-muted/40'
              )}
            >
              {row.right && <LineContent change={row.right} side="new" tokens={tokens.right} />}
            </div>
          </div>
        </div>
      );
    }

    // Unified rows are never paired, so exactly one side describes the line —
    // except for context lines, where both sides are the same change.
    const change = row.left ?? row.right;
    if (!change) return null;
    const side = row.left ? 'old' : 'new';

    return (
      <div
        className={cn(
          'flex h-full items-center font-mono text-sm',
          change.type === 'added' && 'text-[hsl(var(--diff-added))]',
          change.type === 'removed' && 'text-[hsl(var(--diff-removed))]'
        )}
      >
        <RevisionGutter
          block={block}
          first={marked && blocks[block].start === index}
          active={block === activeBlock}
        />
        {showLineNumbers && (
          <>
            <LineNumber value={change.oldLineNumber} />
            <LineNumber value={change.newLineNumber} />
          </>
        )}
        <span className="w-4 shrink-0 select-none text-center">
          {change.type === 'added' ? '+' : change.type === 'removed' ? '-' : ' '}
        </span>
        <span className="min-w-0 flex-1 overflow-hidden whitespace-pre pr-4">
          <LineContent
            change={change}
            side={side}
            tokens={side === 'new' ? tokens.right : tokens.left}
          />
        </span>
      </div>
    );
  };

  return (
    <div className={cn('relative border border-rule bg-card', className)} data-print-area>
      <div
        ref={scrollRef}
        className="overflow-auto"
        // A literal style, not an interpolated Tailwind class — `h-[${n}px]`
        // is never emitted by the JIT, which is why this had no height before.
        style={{ height: viewportHeight }}
      >
        {/* `min-width` rather than `width`, so a short diff still fills the
            container and a long one scrolls instead of being cut off. */}
        <div
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize(), minWidth: contentWidth }}
        >
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={rows[item.index].key}
              data-row-index={item.index}
              className="absolute inset-x-0 top-0"
              style={{ height: item.size, transform: `translateY(${item.start}px)` }}
            >
              {renderRow(rows[item.index], item.index)}
            </div>
          ))}
        </div>
      </div>

      {blocks.length > 0 && (
        <ChangeNav
          count={blocks.length}
          at={activeBlock}
          onGo={(next) => {
            setActiveBlock(next);
            virtualizer.scrollToIndex(blocks[next].start, { align: 'center' });
          }}
        />
      )}
    </div>
  );
}

/**
 * The revision gutter.
 *
 * On a drawing, an altered region is circled with a revision cloud and tagged
 * with a delta carrying the revision number. This is that, at 21px row height:
 * a signal rule down the whole changed run, and the delta tag on its first row
 * only. A literal scalloped cloud at this scale would read as noise.
 *
 * It is decoration in the accessibility sense — the change is already carried
 * by the +/- marker, the line numbers and the tint — so it is hidden from
 * assistive technology rather than announced three times.
 */
function RevisionGutter({
  block,
  first,
  active,
}: {
  block: number | undefined;
  first: boolean;
  active: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-full w-6 shrink-0 select-none items-center justify-center border-l-2',
        block === undefined
          ? 'border-transparent'
          : active
            ? 'border-tag bg-tag/10'
            : 'border-tag/45'
      )}
    >
      {first && block !== undefined && (
        <span className={cn('delta-tag leading-none', active ? 'text-signal' : 'text-signal/60')}>
          &#9651;
          {block + 1}
        </span>
      )}
    </span>
  );
}

/** Step through the change blocks. The count is real; it was once a hardcoded 5. */
function ChangeNav({
  count,
  at,
  onGo,
}: {
  count: number;
  at: number;
  onGo: (next: number) => void;
}) {
  const go = (delta: number) => onGo((at + delta + count) % count);

  return (
    <div
      className="flex items-center justify-end gap-1 border-t border-rule px-2 py-1"
      data-print-hide
    >
      <span className="mr-1 font-mono text-[0.625rem] tabular-nums text-muted-foreground">
        <span className="text-tag">&#9651;{at + 1}</span> of {count}
      </span>
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Previous change"
        className="h-6 w-6 font-mono text-muted-foreground transition-colors hover:text-foreground"
      >
        &lsaquo;
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Next change"
        className="h-6 w-6 font-mono text-muted-foreground transition-colors hover:text-foreground"
      >
        &rsaquo;
      </button>
    </div>
  );
}
