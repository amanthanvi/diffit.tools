'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { GithubIcon } from '@/components/icons/github';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Overview', href: '/' },
  { name: 'Sheet', href: '/diff' },
];

/**
 * The sheet's top edge.
 *
 * Drawn as drawing furniture rather than as a web nav bar: a single hairline
 * along the bottom, the sheet number set in the drawing's own monospace, and
 * the active route marked the way a drafter marks the current sheet — a rule
 * under it, not a colour change. Everything here reads from the theme tokens;
 * the previous version hardcoded gray-* and blue-* and ignored them entirely.
 */
export function SimpleHeader() {
  const pathname = usePathname();

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-rule bg-background/95 backdrop-blur-sm"
      data-print-hide
    >
      <div className="mx-auto flex h-12 max-w-[112rem] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-baseline gap-2.5 font-mono">
          {/* The delta is the drafter's revision symbol, and it is the whole
              mark. No logo tile. */}
          <span aria-hidden className="text-signal">
            &#9651;
          </span>
          <span className="text-sm font-semibold tracking-tight">diffit.tools</span>
        </Link>

        <nav className="flex items-center gap-5">
          {navigation.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'border-b-2 py-3 font-mono text-xs tracking-wide transition-colors',
                  active
                    ? 'border-signal text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {item.name}
              </Link>
            );
          })}
        </nav>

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
