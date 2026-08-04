'use client';

import Link from 'next/link';

import { GithubIcon } from '@/components/icons/github';
import { ThemeToggle } from '@/components/theme-toggle';

/**
 * The board's top edge.
 *
 * A single hairline and the name in the board's own monospace. There is no
 * navigation because there is nowhere to navigate — the site is one surface,
 * and a nav bar listing the page you are already on is chrome for its own sake.
 */
export function SimpleHeader() {
  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-rule bg-background/95 backdrop-blur-sm"
      data-print-hide
    >
      <div className="mx-auto flex h-12 max-w-[112rem] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-baseline gap-2.5 font-mono">
          {/* The delta is the whole mark — no logo tile. It is set in chrome
              rather than in the amber that tags revisions, because here it is
              a wordmark and not a mark against a change. */}
          <span aria-hidden className="text-signal">
            &#9651;
          </span>
          <span className="text-sm font-semibold tracking-tight">diffit.tools</span>
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <a
            href="https://github.com/amanthanvi/diffit.tools"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Source on GitHub"
            className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <GithubIcon className="h-4 w-4" />
          </a>
        </div>
      </div>
    </header>
  );
}
