'use client';

import type { DiffInsights } from '../../lib/diff-engine';
import { cn } from '../../lib/utils';

export interface DiffInsightsProps {
  insights: DiffInsights;
  className?: string;
}

/**
 * The sheet's own measurements, drawn as title-block fields.
 *
 * Everything shown here is measured. An earlier version also displayed a
 * "modifications" count and a "0.0% modifications" badge, both driven by a
 * field the engine hardcoded to 0; a "Semantic Analysis" card fed by a field
 * that was never populated; and a density chart whose tooltip claimed line
 * ranges it did not have (the index was a hunk index, the value a ratio).
 *
 * It was three stacked cards, each with a heading and a large number. A
 * drawing states its measurements in a labelled strip, not in cards, and the
 * strip costs a third of the height.
 */
export function DiffInsightsPanel({ insights, className }: DiffInsightsProps) {
  const { similarity, totalChanges, additions, deletions, hunks } = insights;

  return (
    <dl
      className={cn(
        'grid grid-cols-2 border border-rule sm:grid-cols-4 [&>div]:border-rule',
        className
      )}
    >
      <div className="border-b border-r px-3 py-2 sm:border-b-0">
        <dt className="field-label">Similar</dt>
        <dd className="mt-1 font-mono text-sm tabular-nums">{similarity}%</dd>
      </div>

      <div className="border-b px-3 py-2 sm:border-b-0 sm:border-r">
        <dt className="field-label">Changes</dt>
        <dd className="mt-1 font-mono text-sm tabular-nums">{totalChanges}</dd>
      </div>

      <div className="border-r px-3 py-2">
        <dt className="field-label">Added / removed</dt>
        {/* The only place outside the diff itself allowed to use these two
            inks, because it is describing exactly that. */}
        <dd className="mt-1 font-mono text-sm tabular-nums">
          <span className="text-[hsl(var(--diff-added))]">+{additions}</span>
          <span className="mx-1.5 text-rule">/</span>
          <span className="text-[hsl(var(--diff-removed))]">&minus;{deletions}</span>
        </dd>
      </div>

      <div className="px-3 py-2">
        {/* "Hunks", not "blocks": this is the context-merged count the patch
            format uses, and the viewer's revision marks count contiguous runs
            of change instead. The same screen showed "Blocks 1" beside
            "3 of 3" because both were called blocks. */}
        <dt className="field-label">Hunks</dt>
        <dd className="mt-1 font-mono text-sm tabular-nums">{hunks}</dd>
      </div>
    </dl>
  );
}
