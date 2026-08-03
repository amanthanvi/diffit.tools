'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronsUpDown } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { SyntaxTokens } from '@/hooks/use-syntax-tokens';
import type { DiffChange, DiffResult } from '@/lib/diff-engine';
import { buildRows, changeAnchors, type DiffRow } from '@/lib/diff-rows';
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
 * text, and a background tint on the words that actually changed.
 *
 * They cannot nest — a token boundary and a word-diff boundary fall wherever
 * they fall — so `mergeSpans` flattens them into one run list carrying both.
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
            span.removed && 'rounded-sm bg-red-500/25 dark:bg-red-400/25',
            span.added && 'rounded-sm bg-green-500/25 dark:bg-green-400/25'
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
      className="flex w-full items-center gap-2 bg-muted/40 px-4 text-xs text-muted-foreground hover:bg-muted"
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
  const anchors = useMemo(() => changeAnchors(rows), [rows]);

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

  const renderRow = (row: DiffRow) => {
    if (row.kind === 'gap') {
      return <GapRow count={row.count} onExpand={() => expand(row.key)} />;
    }

    if (mode === 'split') {
      return (
        <div className="flex h-full font-mono text-sm">
          <div className="flex min-w-0 flex-1">
            {showLineNumbers && <LineNumber value={row.left?.oldLineNumber} />}
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden whitespace-pre px-2',
                row.left?.type === 'removed' && 'bg-red-500/10 text-red-900 dark:text-red-200',
                // An empty cell opposite an insertion. Tinting it marks the
                // gap as intentional rather than as a line that failed to
                // render.
                !row.left && 'bg-muted/30'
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
                row.right?.type === 'added' && 'bg-green-500/10 text-green-900 dark:text-green-200',
                !row.right && 'bg-muted/30'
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
          change.type === 'added' && 'bg-green-500/10 text-green-900 dark:text-green-200',
          change.type === 'removed' && 'bg-red-500/10 text-red-900 dark:text-red-200'
        )}
      >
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
    <div className={cn('relative rounded-md border', className)} data-print-area>
      <div
        ref={scrollRef}
        className="overflow-auto"
        // A literal style, not an interpolated Tailwind class — `h-[${n}px]`
        // is never emitted by the JIT, which is why this had no height before.
        style={{ height: viewportHeight }}
      >
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={rows[item.index].key}
              data-row-index={item.index}
              className="absolute inset-x-0 top-0"
              style={{ height: item.size, transform: `translateY(${item.start}px)` }}
            >
              {renderRow(rows[item.index])}
            </div>
          ))}
        </div>
      </div>

      {anchors.length > 0 && (
        <ChangeNav
          anchors={anchors}
          onGo={(rowIndex) => virtualizer.scrollToIndex(rowIndex, { align: 'center' })}
        />
      )}
    </div>
  );
}

function ChangeNav({ anchors, onGo }: { anchors: number[]; onGo: (rowIndex: number) => void }) {
  const [at, setAt] = useState(0);

  const go = (delta: number) => {
    const next = (at + delta + anchors.length) % anchors.length;
    setAt(next);
    onGo(anchors[next]);
  };

  return (
    <div
      className="flex items-center justify-end gap-2 border-t px-3 py-1 text-xs text-muted-foreground"
      data-print-hide
    >
      <button type="button" onClick={() => go(-1)} className="px-2 hover:text-foreground">
        ‹
      </button>
      <span>
        {at + 1} of {anchors.length} {anchors.length === 1 ? 'change' : 'changes'}
      </span>
      <button type="button" onClick={() => go(1)} className="px-2 hover:text-foreground">
        ›
      </button>
    </div>
  );
}
