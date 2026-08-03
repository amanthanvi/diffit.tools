'use client';

import { useMemo, useState } from 'react';

import { DiffView } from '@/components/diff/diff-view';
import { useMediaQuery } from '@/hooks/use-media-query';
import { computeDiff } from '@/lib/diff-engine';
import { cn } from '@/lib/utils';

/**
 * The proof on the landing page: a real comparison, computed by the real
 * engine, rendered by the real viewer.
 *
 * Nothing here is a mock. `computeDiff` and `DiffView` are the same modules
 * `/diff` uses, so the landing page shows the product actually running. That is
 * the only proof this project has — there are no customers, metrics or
 * testimonials, and the previous version of this page invented all three.
 *
 * Two things are gone. The autoplay carousel cycled every four seconds, which
 * is faster than a diff can be read, and it reset while you were reading. And
 * the panel above it rendered both raw inputs in full before showing the diff,
 * which is the one thing a diff exists to save you from.
 */

interface Revision {
  /** The revision letter a drafter tags a change with. */
  tag: string;
  subject: string;
  kind: string;
  left: string;
  right: string;
}

const REVISIONS: Revision[] = [
  {
    tag: 'A',
    subject: 'Refactor',
    kind: 'TypeScript',
    left: `export function total(items: Item[]) {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum += items[i].price * items[i].qty;
  }
  return sum;
}`,
    right: `export function total(items: Item[]) {
  return items.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
}`,
  },
  {
    tag: 'B',
    subject: 'Dependency bump',
    kind: 'JSON',
    left: `{
  "name": "acme-web",
  "version": "1.4.0",
  "dependencies": {
    "react": "^17.0.2",
    "webpack": "^4.46.0"
  }
}`,
    right: `{
  "name": "acme-web",
  "version": "2.0.0",
  "dependencies": {
    "react": "^18.2.0",
    "webpack": "^5.88.0",
    "typescript": "^5.4.0"
  },
  "type": "module"
}`,
  },
  {
    tag: 'C',
    subject: 'Contract clause',
    kind: 'Plain text',
    left: `The Supplier shall deliver the Goods within
thirty (30) days of the Order Date.
Payment falls due on delivery.`,
    right: `The Supplier shall deliver the Goods within
fourteen (14) days of the Order Date.
Payment falls due thirty (30) days after
delivery.`,
  },
];

export function DiffDemo({ className }: { className?: string }) {
  const [active, setActive] = useState(0);
  const revision = REVISIONS[active];

  // Two columns of ~120px is not a readable split view. Below that, show the
  // same diff unified rather than shrinking it past the point of use.
  const wideEnoughForSplit = useMediaQuery('(min-width: 40rem)');

  // The product's own engine, not a re-implementation for the marketing page.
  const result = useMemo(
    () => computeDiff(revision.left, revision.right),
    [revision.left, revision.right]
  );

  return (
    <figure className={cn('border border-rule bg-card', className)}>
      {/* Drawn as the revision table on a drawing: tag, subject, and the change
          count the engine actually reported for it. */}
      <div className="flex flex-wrap items-stretch border-b border-rule">
        {REVISIONS.map((rev, i) => {
          const selected = i === active;
          return (
            <button
              key={rev.tag}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={selected}
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2 border-r border-rule px-3 py-2 text-left transition-colors last:border-r-0',
                selected ? 'bg-background' : 'hover:bg-accent/60'
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'delta-tag h-4 w-4 shrink-0 border',
                  selected ? 'border-signal text-signal' : 'border-rule text-muted-foreground'
                )}
              >
                {rev.tag}
              </span>
              <span
                className={cn(
                  'truncate font-mono text-xs',
                  selected ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {rev.subject}
              </span>
            </button>
          );
        })}
      </div>

      <DiffView
        result={result}
        mode={wideEnoughForSplit ? 'split' : 'unified'}
        showLineNumbers
        maxHeight={280}
        className="border-0"
      />

      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule px-3 py-2">
        <span className="field-label">
          Rev {revision.tag} &middot; {revision.kind}
        </span>
        <span className="font-mono text-xs text-muted-foreground">
          {result.insights.additions} added &middot; {result.insights.deletions} removed &middot;{' '}
          {result.insights.hunks} block{result.insights.hunks === 1 ? '' : 's'}
        </span>
      </figcaption>
    </figure>
  );
}
