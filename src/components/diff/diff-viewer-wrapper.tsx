'use client';

import { DiffView } from '@/components/diff/diff-view';
import { DiffFilters, type DiffOptions } from '@/components/ui/diff-filters';
import { DiffInsightsPanel } from '@/components/ui/diff-insights';
import type { DiffResult } from '@/lib/diff-engine';
import { useDiffStore } from '@/stores/diff-store';

export interface DiffViewerProps {
  result: DiffResult;
  options: DiffOptions;
  onOptionsChange: (updates: Partial<DiffOptions>) => void;
  onReset: () => void;
}

/**
 * Presentation only. The diff itself is computed by the page and passed in, so
 * export and share see exactly the result on screen — previously it was
 * computed here and exposed to nobody, which is why every export format
 * serialised the raw inputs instead of the diff.
 */
export function DiffViewer({ result, options, onOptionsChange, onReset }: DiffViewerProps) {
  const diffMode = useDiffStore((s) => s.diffMode);

  return (
    <div className="space-y-4">
      <DiffInsightsPanel insights={result.insights} />

      <DiffFilters options={options} onOptionsChange={onOptionsChange} onReset={onReset} />

      <DiffView
        result={result}
        mode={diffMode}
        showLineNumbers={options.showLineNumbers}
        height={600}
      />
    </div>
  );
}
