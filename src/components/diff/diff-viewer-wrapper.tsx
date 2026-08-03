'use client';

import { DiffView } from '@/components/diff/diff-view';
import { DiffFilters, type DiffOptions } from '@/components/ui/diff-filters';
import { DiffInsightsPanel } from '@/components/ui/diff-insights';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useSyntaxTokens } from '@/hooks/use-syntax-tokens';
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
  const leftContent = useDiffStore((s) => s.leftContent);
  const rightContent = useDiffStore((s) => s.rightContent);
  const syntax = useDiffStore((s) => s.syntax);

  // Highlight-then-diff: both documents are tokenised whole and the result is
  // attached to lines by number. Tokenising each line on its own would break
  // every construct that spans lines.
  const tokens = useSyntaxTokens(leftContent, rightContent, syntax);

  // Two ~150px columns is not a split view. Narrow screens get the same diff
  // unified; the toggle still reflects the user's choice for when there is room.
  const wideEnoughForSplit = useMediaQuery('(min-width: 48rem)');

  return (
    <div className="space-y-4">
      <DiffInsightsPanel insights={result.insights} />

      <DiffFilters options={options} onOptionsChange={onOptionsChange} onReset={onReset} />

      <DiffView
        result={result}
        mode={wideEnoughForSplit ? diffMode : 'unified'}
        showLineNumbers={options.showLineNumbers}
        tokens={tokens}
        maxHeight={600}
      />
    </div>
  );
}
