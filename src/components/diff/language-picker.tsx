'use client';

import { useId } from 'react';

import { LANGUAGES } from '@/lib/highlighter';
import { cn } from '@/lib/utils';
import { useDiffStore } from '@/stores/diff-store';

/**
 * Chooses the grammar used for syntax highlighting.
 *
 * A native `<select>` rather than a custom listbox: it is one element, it is
 * keyboard- and screen-reader-correct without any work, and on touch devices it
 * opens the platform picker. The previous version of this control was a Radix
 * Select that fed nothing but the share payload — the diff was never
 * highlighted at all.
 */
export function LanguagePicker({ className }: { className?: string }) {
  const syntax = useDiffStore((s) => s.syntax);
  const setSyntax = useDiffStore((s) => s.setSyntax);
  const id = useId();

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <label htmlFor={id} className="text-xs text-muted-foreground">
        Language
      </label>
      <select
        id={id}
        value={syntax}
        onChange={(e) => setSyntax(e.target.value)}
        className="h-8 border border-rule bg-background px-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {LANGUAGES.map((language) => (
          <option key={language.id} value={language.id}>
            {language.label}
          </option>
        ))}
      </select>
    </div>
  );
}
