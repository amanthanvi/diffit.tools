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
import { SimpleFooter } from '@/components/layout/simple-footer';
import { SimpleHeader } from '@/components/layout/simple-header';
import { AboutStrip } from '@/components/marketing/about-strip';
import { Button } from '@/components/ui/button';
import { DEFAULT_OPTIONS, type DiffOptions } from '@/components/ui/diff-filters';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { useMediaQuery } from '@/hooks/use-media-query';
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
    diffMode,
    loadShared,
    clear,
  } = useDiffStore();

  const [options, setOptions] = useState<DiffOptions>(DEFAULT_OPTIONS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  // One atomic action rather than four setters: applying a share link has to
  // clear the persisted currentDiffId, or the debounced save that the content
  // setters schedule overwrites the visitor's own history entry.
  const handleSharedDiff = useCallback(
    (shared: SharedDiffPayload) =>
      loadShared({
        left: shared.left || '',
        right: shared.right || '',
        syntax: shared.syntax,
        mode: isDiffMode(shared.mode) ? shared.mode : undefined,
      }),
    [loadShared]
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

  /**
   * The diff a `.patch` has to serialise, which is not always the one on
   * screen.
   *
   * Every control in the filter bar is a *viewing* control. A patch is not a
   * view — it is a transformation that has to apply, and to reproduce the
   * right-hand pane when it does — so two of them are overridden here:
   *
   * Ignore case and Ignore whitespace hide changes. Serialising the filtered
   * result silently dropped those edits, so a patch exported with Ignore case
   * on applied cleanly and left the file wrong, and two panes differing only
   * by ignored text exported nothing at all under a message claiming they were
   * identical.
   *
   * Context 0 produces hunks that plain `git apply` rejects outright — every
   * case measured, replacement, insertion and deletion alike. They need
   * `--unidiff-zero`, which nobody moving a slider labelled Context has agreed
   * to. One line is enough to make the export universally applyable, and it is
   * the honest reading of a control that means "show me less", not "emit a
   * patch that needs a flag".
   *
   * HTML and PDF keep every filter, because those really are renderings of
   * what is on screen.
   */
  const filtered = options.ignoreWhitespace || options.ignoreCase;
  const patchContext = Math.max(1, options.contextLines);
  const patchResult = useMemo(
    () =>
      filtered || patchContext !== options.contextLines
        ? computeDiff(leftContent, rightContent, { contextLines: patchContext })
        : result,
    [filtered, patchContext, options.contextLines, result, leftContent, rightContent]
  );

  const hasContent = Boolean(leftContent || rightContent);

  // The stored preference is kept, but a viewport too narrow for two readable
  // columns renders unified regardless. The toolbar is told both so it can show
  // what is actually happening instead of the preference.
  const splitAvailable = useMediaQuery('(min-width: 48rem)');
  const effectiveMode = splitAvailable ? diffMode : 'unified';

  return (
    <div
      className={cn(
        'flex min-h-screen flex-col bg-background',
        isFullscreen && 'fixed inset-0 z-50'
      )}
    >
      <Suspense fallback={null}>
        <SharedDiffLoader onLoad={handleSharedDiff} />
      </Suspense>

      {!isFullscreen && <SimpleHeader />}

      <main
        className={cn(
          'mx-auto w-full max-w-[112rem] px-4 sm:px-6',
          isFullscreen ? 'h-screen py-4' : 'py-6'
        )}
      >
        <div
          className="mb-4 flex items-center justify-between gap-4 border-b border-rule pb-3"
          data-print-hide
        >
          <div className="min-w-0">
            <h1 className="font-mono text-lg tracking-tight">Compare two versions of anything</h1>
            {/* "Nothing is stored" was false: both panes persist to
                localStorage so a reload keeps your work, and recents keeps up
                to 50 comparisons. The guarantee this tool can actually make is
                about the network, not the disk — so say that, and say where the
                text does live. A page whose premise is that every claim is
                checkable cannot afford a comfortable one. */}
            <p className="mt-0.5 text-sm text-muted-foreground">
              Nothing is uploaded. No account. Your text stays in this browser.
            </p>
          </div>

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
        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2" data-print-hide>
          <DiffPane
            label="Original"
            value={leftContent}
            onChange={setLeftContent}
            className="h-64"
          />
          <DiffPane
            label="Revised"
            value={rightContent}
            onChange={setRightContent}
            className="h-64"
          />
        </div>

        {hasContent ? (
          <div className="border border-rule">
            <DiffToolbar
              onExport={() => setShowExportDialog(true)}
              onShare={() => setShowShareDialog(true)}
              mode={effectiveMode}
              splitAvailable={splitAvailable}
            />
            <div className="p-3">
              <DiffViewer
                result={result}
                mode={effectiveMode}
                options={options}
                onOptionsChange={handleOptionsChange}
                onReset={handleReset}
              />
            </div>
          </div>
        ) : (
          /* The empty state says what to do, in the sheet's own voice, rather
             than leaving a blank region below the panes. */
          <div className="border border-rule px-5 py-12 text-center" data-print-hide>
            <p className="font-mono text-sm">Nothing to compare yet</p>
            <p className="mx-auto mt-2 max-w-[44ch] text-sm text-muted-foreground">
              Type, paste, or drop a file into either pane above. The comparison appears here as you
              type — there is no button to press.
            </p>
          </div>
        )}

        {!isFullscreen && <HistoryPanel />}
      </main>

      {/* Everything that is not the tool lives below the tool. */}
      {!isFullscreen && (
        <>
          <AboutStrip />
          <SimpleFooter />
        </>
      )}

      <CommandPalette open={showCommandPalette} onOpenChange={setShowCommandPalette} />
      <ExportDialog
        open={showExportDialog}
        onOpenChange={setShowExportDialog}
        result={result}
        patchResult={patchResult}
        patchIncludesFilteredChanges={filtered}
      />
      <ShareDialog open={showShareDialog} onOpenChange={setShowShareDialog} />
    </div>
  );
}
