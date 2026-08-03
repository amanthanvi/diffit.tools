'use client';

import { Clock, RotateCcw, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useHydrated } from '@/hooks/use-hydrated';
import { cn } from '@/lib/utils';
import { useDiffStore } from '@/stores/diff-store';
import { useRecentDiffsStore } from '@/stores/recent-diffs-store';

function relativeTime(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

/**
 * Recent comparisons, restored from localStorage.
 *
 * The store behind this has always existed and always been written to, but
 * nothing ever read it back — there was no history UI and no route to one, so
 * it accumulated up to 50 full copies of everything compared, invisibly. If
 * the tool is going to keep them, they have to be visible and removable.
 */
export function HistoryPanel() {
  const { recentDiffs, removeDiff, clearAll } = useRecentDiffsStore();
  const loadDiff = useDiffStore((s) => s.loadDiff);
  const currentDiffId = useDiffStore((s) => s.currentDiffId);

  // Rendered from localStorage, so it must not render during SSR — the server
  // has no entries and would disagree with the first client paint.
  const hydrated = useHydrated();

  if (!hydrated || recentDiffs.length === 0) return null;

  return (
    <section className="mt-6 border border-rule" data-print-hide>
      {/* The revision table. On a drawing it records every revision to the
          sheet, in order, with its tag — which is exactly what this is. */}
      <div className="flex items-center justify-between border-b border-rule px-3 py-2">
        <h2 className="flex items-center gap-2 font-mono text-xs">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          Revision history
        </h2>
        <Button variant="ghost" size="sm" onClick={clearAll} className="h-7 gap-1.5 text-xs">
          <Trash2 className="h-3.5 w-3.5" />
          Clear all
        </Button>
      </div>

      <div
        aria-hidden
        className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-3 border-b border-rule px-3 py-1.5"
      >
        <span className="field-label">Rev</span>
        <span className="field-label">Subject</span>
        <span className="field-label">Recorded</span>
      </div>

      <ul className="divide-y divide-rule">
        {recentDiffs.map((diff, index) => (
          <li key={diff.id} className="flex items-center gap-3 px-3 py-1.5 text-sm">
            {/* Revisions are numbered from the oldest, the way a drawing does
                it, so a comparison keeps its number as newer ones land. */}
            <span
              aria-hidden
              className={cn(
                'delta-tag h-4 w-6 shrink-0 border',
                diff.id === currentDiffId
                  ? 'border-signal text-signal'
                  : 'border-rule text-muted-foreground'
              )}
            >
              {recentDiffs.length - index}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
              {diff.leftContent.split('\n')[0]?.slice(0, 80) || '(empty)'}
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
              {diff.leftLines}/{diff.rightLines} lines ·{' '}
              {diff.id === currentDiffId ? 'open now' : relativeTime(diff.createdAt)}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => loadDiff(diff.id)}
              disabled={diff.id === currentDiffId}
              className="shrink-0 gap-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => removeDiff(diff.id)}
              aria-label="Delete this comparison"
              className="h-8 w-8 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </li>
        ))}
      </ul>

      <p className="mt-2 text-xs text-muted-foreground">
        Saved in this browser only — never uploaded. Clearing removes them permanently.
      </p>
    </section>
  );
}
