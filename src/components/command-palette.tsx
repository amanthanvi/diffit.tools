'use client';

import { useRouter } from 'next/navigation';

import { CommandPalette as UICommandPalette } from '@/components/ui/command-palette';
import { useDiffStore } from '@/stores/diff-store';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Commands for the diff page.
 *
 * Every entry here does something. Earlier versions offered "Import File" and
 * "Export Diff", which clicked `#file-upload-left` and `[data-export-trigger]`
 * — neither selector existed anywhere in the codebase, and an `instanceof`
 * guard made both fail silently. "Create New Diff" merely navigated to the
 * page you were already on.
 *
 * This component no longer registers its own cmd+k; the page owns that, and
 * having both meant two listeners racing for the same state.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { clear } = useDiffStore();

  const commands = [
    {
      group: 'Navigation',
      items: [
        { label: 'Go to Home', keywords: ['home', 'landing'], onSelect: () => router.push('/') },
        {
          label: 'Go to Compare',
          keywords: ['diff', 'compare', 'tool'],
          onSelect: () => router.push('/diff'),
        },
      ],
    },
    {
      group: 'Actions',
      items: [
        {
          label: 'Clear both panes',
          keywords: ['clear', 'reset', 'empty', 'new'],
          onSelect: () => clear(),
        },
      ],
    },
  ];

  return <UICommandPalette open={open} onOpenChange={onOpenChange} commands={commands} />;
}
