'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronsUpDown } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { DiffChange, DiffResult, DiffSegment } from '@/lib/diff-engine';
import { buildRows, changeAnchors, type DiffRow } from '@/lib/diff-rows';
import { cn } from '@/lib/utils';

export type DiffViewMode = 'split' | 'unified';

export interface DiffViewProps {
  result: DiffResult;
  mode?: DiffViewMode;
  showLineNumbers?: boolean;
  /** Scroll-container height in pixels. */
  height?: number;
  className?: string;
}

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
 * Renders a line's text, highlighting only the words that actually changed
 * when the engine paired it with a counterpart.
 */
function LineContent({ change, side }: { change: DiffChange; side: 'old' | 'new' }) {
  const text = side === 'new' ? (change.rightContent ?? change.content) : change.content;

  if (!change.segments) return <>{text}</>;

  return (
    <>
      {change.segments.map((seg: DiffSegment, i: number) => (
        <span
          key={i}
          className={cn(
            seg.removed && 'rounded-sm bg-red-500/25 dark:bg-red-400/25',
            seg.added && 'rounded-sm bg-green-500/25 dark:bg-green-400/25'
          )}
        >
          {seg.value}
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
  height = 600,
  className,
}: DiffViewProps) {
  // Expansion is presentational, so it lives here rather than in the options
  // that trigger a recompute.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => buildRows(result, expanded), [result, expanded]);
  const anchors = useMemo(() => changeAnchors(rows), [rows]);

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

    const { change } = row;

    if (mode === 'split') {
      const showLeft = change.type === 'removed' || change.type === 'unchanged';
      const showRight = change.type === 'added' || change.type === 'unchanged';
      return (
        <div className="flex h-full font-mono text-sm">
          <div className="flex min-w-0 flex-1">
            {showLineNumbers && <LineNumber value={change.oldLineNumber} />}
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden whitespace-pre px-2',
                change.type === 'removed' && 'bg-red-500/10 text-red-900 dark:text-red-200'
              )}
            >
              {showLeft && <LineContent change={change} side="old" />}
            </div>
          </div>
          <div className="w-px shrink-0 bg-border" />
          <div className="flex min-w-0 flex-1">
            {showLineNumbers && <LineNumber value={change.newLineNumber} />}
            <div
              className={cn(
                'min-w-0 flex-1 overflow-hidden whitespace-pre px-2',
                change.type === 'added' && 'bg-green-500/10 text-green-900 dark:text-green-200'
              )}
            >
              {showRight && <LineContent change={change} side="new" />}
            </div>
          </div>
        </div>
      );
    }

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
          <LineContent change={change} side={change.type === 'added' ? 'new' : 'old'} />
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
        style={{ height }}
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
