'use client';

import { useCallback, useMemo, useState } from 'react';

import { DiffView } from '@/components/diff/diff-view';
import { DEFAULT_OPTIONS, DiffFilters } from '@/components/ui/diff-filters';
import type { DiffOptions } from '@/components/ui/diff-filters';
import { DiffInsightsPanel } from '@/components/ui/diff-insights';
import { computeDiff } from '@/lib/diff-engine';
import { useDiffStore } from '@/stores/diff-store';

export function DiffViewer() {
  const { leftContent, rightContent, diffMode } = useDiffStore();
  const [options, setOptions] = useState<DiffOptions>(DEFAULT_OPTIONS);

  const handleOptionsChange = useCallback((updates: Partial<DiffOptions>) => {
    setOptions((prev) => ({ ...prev, ...updates }));
  }, []);

  const handleReset = useCallback(() => setOptions(DEFAULT_OPTIONS), []);

  // The diff is pure and fast (a 5,000-line comparison runs in well under a
  // frame), so it is derived during render rather than pushed into state by an
  // effect — which is what previously cascaded a render on every keystroke.
  const result = useMemo(
    () =>
      computeDiff(leftContent || '', rightContent || '', {
        ignoreWhitespace: options.ignoreWhitespace,
        ignoreCase: options.ignoreCase,
        contextLines: options.contextLines,
      }),
    [leftContent, rightContent, options.ignoreWhitespace, options.ignoreCase, options.contextLines]
  );

  if (!leftContent && !rightContent) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        Enter or paste text in both panes to see the diff
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <DiffInsightsPanel insights={result.insights} className="mb-4" />

      <DiffFilters
        options={options}
        onOptionsChange={handleOptionsChange}
        onReset={handleReset}
        className="mb-4"
      />

      <DiffView
        result={result}
        mode={diffMode}
        showLineNumbers={options.showLineNumbers}
        height={600}
      />
    </div>
  );
}
