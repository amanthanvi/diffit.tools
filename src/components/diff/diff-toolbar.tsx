'use client';

import { Columns2, Download, FileText, Redo, Share2, Undo } from 'lucide-react';

import { LanguagePicker } from '@/components/diff/language-picker';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useDiffStore } from '@/stores/diff-store';

export interface DiffToolbarProps {
  onExport: () => void;
  onShare: () => void;
}

/**
 * Actions over the rendered diff.
 *
 * Deliberately small. An earlier version also carried a "Lines" toggle whose
 * state went nowhere, Filter and Find buttons with no click handlers at all, a
 * language picker that fed only the share payload, and a "1 of 5" change
 * counter whose total was a hardcoded useState(5). Change navigation now lives
 * in the diff view, where it can count real blocks.
 *
 * The export and share dialogs are owned by the page. This component used to
 * render its own copies as a fallback, which meant every dialog on /diff was
 * mounted twice with two independent open states.
 */
export function DiffToolbar({ onExport, onShare }: DiffToolbarProps) {
  const { diffMode, setDiffMode, canUndo, canRedo, undo, redo } = useDiffStore();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-secondary/40 px-3 py-2">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          value={diffMode}
          onValueChange={(value) => {
            if (value === 'split' || value === 'unified') setDiffMode(value);
          }}
          className="border border-rule bg-background"
        >
          <ToggleGroupItem value="split" aria-label="Split view" className="gap-1.5 text-xs">
            <Columns2 className="h-3.5 w-3.5" />
            Split
          </ToggleGroupItem>
          <ToggleGroupItem value="unified" aria-label="Unified view" className="gap-1.5 text-xs">
            <FileText className="h-3.5 w-3.5" />
            Unified
          </ToggleGroupItem>
        </ToggleGroup>

        <LanguagePicker />
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={undo}
          disabled={!canUndo}
          aria-label="Undo"
          className="h-8 w-8"
        >
          <Undo className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={redo}
          disabled={!canRedo}
          aria-label="Redo"
          className="h-8 w-8"
        >
          <Redo className="h-4 w-4" />
        </Button>

        <Button variant="ghost" size="sm" onClick={onShare} className="gap-1.5">
          <Share2 className="h-4 w-4" />
          Share
        </Button>
        <Button variant="ghost" size="sm" onClick={onExport} className="gap-1.5">
          <Download className="h-4 w-4" />
          Export
        </Button>
      </div>
    </div>
  );
}
