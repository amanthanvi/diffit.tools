'use client';

import type { DiffInsights } from '../../lib/diff-engine';
import { cn } from '../../lib/utils';

import { Card, CardContent, CardHeader, CardTitle } from './card';

export interface DiffInsightsProps {
  insights: DiffInsights;
  className?: string;
}

/**
 * Summary of a comparison.
 *
 * Everything shown here is measured. An earlier version also displayed a
 * "modifications" count and a "0.0% modifications" badge, both driven by a
 * field the engine hardcoded to 0; a "Semantic Analysis" card fed by a field
 * that was never populated; and a density chart whose tooltip claimed line
 * ranges it did not have (the index was a hunk index, the value a ratio).
 */
export function DiffInsightsPanel({ insights, className }: DiffInsightsProps) {
  const { similarity, totalChanges, additions, deletions, hunks } = insights;

  return (
    <div className={cn('grid gap-4 sm:grid-cols-3', className)}>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Similarity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tabular-nums">{similarity}%</div>
          <div
            role="progressbar"
            aria-valuenow={similarity}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Similarity"
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div className="h-full bg-primary transition-all" style={{ width: `${similarity}%` }} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Changes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tabular-nums">{totalChanges}</div>
          <div className="mt-2 flex flex-col gap-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-green-600 dark:text-green-400">+ Added</span>
              <span className="font-medium tabular-nums">{additions}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-red-600 dark:text-red-400">− Removed</span>
              <span className="font-medium tabular-nums">{deletions}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Blocks</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tabular-nums">{hunks}</div>
          <p className="mt-2 text-xs text-muted-foreground">
            Contiguous regions of change at the current context setting
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
