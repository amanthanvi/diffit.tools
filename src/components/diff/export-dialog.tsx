'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import type { DiffResult } from '@/lib/diff-engine';
import { toStandaloneHtml, toUnifiedPatch } from '@/lib/diff-export';
import { printHtml } from '@/lib/print-html';

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The diff as rendered, filters and all. HTML and PDF serialise this. */
  result: DiffResult;
  /**
   * The same comparison, serialised for applying rather than for reading: the
   * ignore filters off, and never fewer than one line of context. Identical to
   * `result` when neither override applies.
   */
  patchResult: DiffResult;
  /**
   * Whether `patchResult` carries changes the viewer is hiding. Only the
   * ignore filters cause that; restoring context adds surrounding text, not
   * changes, so it needs no disclosure.
   */
  patchIncludesFilteredChanges: boolean;
}

type Format = 'patch' | 'html' | 'pdf';

const FORMATS: { value: Format; label: string; hint: string }[] = [
  { value: 'patch', label: 'Unified patch (.patch)', hint: 'Applies with git apply' },
  { value: 'html', label: 'HTML', hint: 'Standalone file of the rendered diff' },
  { value: 'pdf', label: 'PDF', hint: 'Opens your browser print dialog' },
];

function download(content: string, filename: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Export the computed diff.
 *
 * Every format here serialises the *diff*. The previous version offered four
 * formats that all dumped the two raw inputs instead, and every menu item
 * called the same argument-less handler, so the choice had no effect. Markdown
 * and JSON are gone: neither had a consumer, and the Markdown writer did not
 * escape fences, so exporting content containing ``` produced broken output.
 */
export function ExportDialog({
  open,
  onOpenChange,
  result,
  patchResult,
  patchIncludesFilteredChanges,
}: ExportDialogProps) {
  const [format, setFormat] = useState<Format>('patch');
  const { toast } = useToast();

  const handleExport = () => {
    const stamp = new Date();
    const slug = stamp.toISOString().slice(0, 19).replace(/[:T]/g, '-');

    try {
      if (format === 'pdf') {
        onOpenChange(false);
        // The same document the HTML export produces, so the PDF contains the
        // whole diff. Printing the page would capture only the handful of rows
        // the virtualizer has mounted.
        printHtml(toStandaloneHtml(result, { timestamp: stamp.toISOString() }));
        return;
      }

      if (format === 'patch') {
        const patch = toUnifiedPatch(patchResult);
        if (!patch) {
          toast({ title: 'Nothing to export', description: 'The two sides are identical.' });
          return;
        }
        download(patch, `diff-${slug}.patch`, 'text/x-patch');
      } else {
        download(
          toStandaloneHtml(result, { timestamp: stamp.toISOString() }),
          `diff-${slug}.html`,
          'text/html'
        );
      }

      toast({ title: 'Exported', description: `Saved as ${format.toUpperCase()}` });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Export failed',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export diff</DialogTitle>
          <DialogDescription>
            {result.insights.totalChanges} change
            {result.insights.totalChanges === 1 ? '' : 's'} across {result.insights.hunks} block
            {result.insights.hunks === 1 ? '' : 's'}.
          </DialogDescription>
        </DialogHeader>

        <RadioGroup
          value={format}
          onValueChange={(v) => setFormat(v as Format)}
          className="gap-3 py-2"
        >
          {FORMATS.map((option) => (
            <div key={option.value} className="flex items-start gap-3">
              <RadioGroupItem value={option.value} id={option.value} className="mt-1" />
              <Label htmlFor={option.value} className="cursor-pointer font-normal">
                <span className="block font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {option.value === 'patch' && patchIncludesFilteredChanges
                    ? 'Applies with git apply. Includes the changes your filters hide, or it would not reproduce the revised side.'
                    : option.hint}
                </span>
              </Label>
            </div>
          ))}
        </RadioGroup>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} className="gap-2">
            <Download className="h-4 w-4" />
            Export
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
