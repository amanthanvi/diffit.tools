'use client';

import { Command, Maximize2, Minimize2 } from 'lucide-react';
import { Suspense, useCallback, useMemo, useState } from 'react';

import { CommandPalette } from '@/components/command-palette';
import { DiffPane } from '@/components/diff/diff-pane';
import { DiffToolbar } from '@/components/diff/diff-toolbar';
import { DiffViewer } from '@/components/diff/diff-viewer-wrapper';
import { ExportDialog } from '@/components/diff/export-dialog';
import { HistoryPanel } from '@/components/diff/history-panel';
import { ShareDialog } from '@/components/diff/share-dialog';
import { SharedDiffLoader, type SharedDiffPayload } from '@/components/diff/shared-diff-loader';
import { SimpleHeader } from '@/components/layout/simple-header';
import { Button } from '@/components/ui/button';
import { DEFAULT_OPTIONS, type DiffOptions } from '@/components/ui/diff-filters';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { computeDiff } from '@/lib/diff-engine';
import { cn } from '@/lib/utils';
import { type DiffMode, useDiffStore } from '@/stores/diff-store';

const DIFF_MODES: readonly DiffMode[] = ['split', 'unified'];

function isDiffMode(value: unknown): value is DiffMode {
  return DIFF_MODES.includes(value as DiffMode);
}

export default function DiffContent() {
  const {
    leftContent,
    rightContent,
    setLeftContent,
    setRightContent,
    setSyntax,
    setDiffMode,
    clear,
  } = useDiffStore();

  const [options, setOptions] = useState<DiffOptions>(DEFAULT_OPTIONS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  const handleSharedDiff = useCallback(
    (shared: SharedDiffPayload) => {
      setLeftContent(shared.left || '');
      setRightContent(shared.right || '');
      if (shared.syntax) setSyntax(shared.syntax);
      if (isDiffMode(shared.mode)) setDiffMode(shared.mode);
    },
    [setLeftContent, setRightContent, setSyntax, setDiffMode]
  );

  // cmd+F is deliberately absent: it belongs to the browser's find-in-page.
  useHotkeys([
    ['mod+k', () => setShowCommandPalette(true)],
    ['mod+e', () => setShowExportDialog(true)],
    ['mod+shift+s', () => setShowShareDialog(true)],
    ['mod+shift+backspace', () => clear()],
  ]);

  const handleOptionsChange = useCallback(
    (updates: Partial<DiffOptions>) => setOptions((prev) => ({ ...prev, ...updates })),
    []
  );
  const handleReset = useCallback(() => setOptions(DEFAULT_OPTIONS), []);

  // Computed once, here, so the viewer and the export dialog cannot disagree
  // about what the diff is.
  const result = useMemo(
    () =>
      computeDiff(leftContent, rightContent, {
        ignoreWhitespace: options.ignoreWhitespace,
        ignoreCase: options.ignoreCase,
        contextLines: options.contextLines,
      }),
    [leftContent, rightContent, options.ignoreWhitespace, options.ignoreCase, options.contextLines]
  );

  const hasContent = Boolean(leftContent || rightContent);

  return (
    <div className={cn('min-h-screen bg-background', isFullscreen && 'fixed inset-0 z-50')}>
      <Suspense fallback={null}>
        <SharedDiffLoader onLoad={handleSharedDiff} />
      </Suspense>

      {!isFullscreen && <SimpleHeader />}

      <div className={cn('container mx-auto px-4', isFullscreen ? 'h-screen py-4' : 'py-8')}>
        <div className="mb-6 flex items-center justify-between" data-print-hide>
          <h1 className="text-2xl font-semibold tracking-tight">Compare</h1>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowCommandPalette(true)}
              aria-label="Open command palette"
            >
              <Command className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsFullscreen((v) => !v)}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
            <Button variant="outline" onClick={clear} disabled={!hasContent}>
              Clear
            </Button>
          </div>
        </div>

        {/* Two panes. The diff below updates as you type — there is no Compare
            step, because the previous one only revealed a diff that had
            already been recomputed on every keystroke. */}
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2" data-print-hide>
          <DiffPane
            label="Original"
            value={leftContent}
            onChange={setLeftContent}
            className="h-72"
          />
          <DiffPane
            label="Modified"
            value={rightContent}
            onChange={setRightContent}
            className="h-72"
          />
        </div>

        {hasContent && (
          <div className="overflow-hidden rounded-lg border">
            <DiffToolbar
              onExport={() => setShowExportDialog(true)}
              onShare={() => setShowShareDialog(true)}
            />
            <div className="p-4">
              <DiffViewer
                result={result}
                options={options}
                onOptionsChange={handleOptionsChange}
                onReset={handleReset}
              />
            </div>
          </div>
        )}

        {!isFullscreen && <HistoryPanel />}
      </div>

      <CommandPalette open={showCommandPalette} onOpenChange={setShowCommandPalette} />
      <ExportDialog open={showExportDialog} onOpenChange={setShowExportDialog} result={result} />
      <ShareDialog open={showShareDialog} onOpenChange={setShowShareDialog} />
    </div>
  );
}
