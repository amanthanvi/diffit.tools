'use client';

import { useTheme } from 'next-themes';
import { useDeferredValue, useEffect, useState } from 'react';

import { highlightDocument, isHighlightable, type ThemeName } from '@/lib/highlighter';
import type { SyntaxToken } from '@/lib/spans';

export interface SyntaxTokens {
  /** One token array per line, indexed from 0. Empty when highlighting is off. */
  left: SyntaxToken[][];
  right: SyntaxToken[][];
}

const NONE: SyntaxTokens = { left: [], right: [] };

interface Cached extends SyntaxTokens {
  source: { left: string; right: string; language: string; theme: ThemeName };
}

/**
 * Tokenise both documents for syntax highlighting.
 *
 * Highlighting is a whole-document operation and the documents change on every
 * keystroke, so the inputs are deferred: typing stays at React's urgent
 * priority while tokenising runs behind it.
 */
export function useSyntaxTokens(left: string, right: string, language: string): SyntaxTokens {
  const { resolvedTheme } = useTheme();
  const theme: ThemeName = resolvedTheme === 'dark' ? 'dark' : 'light';

  const deferredLeft = useDeferredValue(left);
  const deferredRight = useDeferredValue(right);
  const enabled = isHighlightable(language, deferredLeft, deferredRight);

  const [cached, setCached] = useState<Cached | null>(null);

  useEffect(() => {
    if (!enabled) return;

    // Tokenising is async, and a fast typist outruns it. Without this guard an
    // earlier run can resolve last and paint tokens for text that is gone.
    let cancelled = false;

    Promise.all([
      highlightDocument(deferredLeft, language, theme),
      highlightDocument(deferredRight, language, theme),
    ])
      .then(([l, r]) => {
        if (cancelled) return;
        setCached({
          left: l,
          right: r,
          source: { left: deferredLeft, right: deferredRight, language, theme },
        });
      })
      .catch(() => {
        // A grammar that fails to load leaves the diff unhighlighted, which is
        // the same as not choosing a language. Nothing to report.
        if (!cancelled) setCached(null);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, deferredLeft, deferredRight, language, theme]);

  if (!enabled || !cached) return NONE;

  // Only use tokens that belong to exactly these inputs. Otherwise the frame
  // between a change and its tokens paints the previous document's colours
  // against the new text.
  //
  // Checked against the *live* strings, not the deferred ones. The diff on
  // screen is computed from `left`/`right`, so those are the only inputs these
  // tokens have to agree with; validating against the deferred copies means
  // asking whether the tokens match some other, older document. Dropping
  // highlighting for a frame costs colour. Keeping mismatched tokens costs
  // characters — see the note in `mergeSpans`.
  const { source } = cached;
  const fresh =
    source.left === left &&
    source.right === right &&
    source.language === language &&
    source.theme === theme;

  return fresh ? cached : NONE;
}
