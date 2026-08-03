import Link from 'next/link';

import { SimpleFooter } from '@/components/layout/simple-footer';
import { SimpleHeader } from '@/components/layout/simple-header';
import { DiffDemo } from '@/components/marketing/diff-demo';

/*
DIRECTION CONTRACT
THESIS: A diff is a revision to a sheet. This page owns drafting's formal
apparatus for recording exactly what changed — revision clouds, delta tags, a
revision table, zone coordinates — and refuses the gradient hero over four
icon-tile cards that the category ships and that this page previously was.
OWN-WORLD: Polyester drafting film. Hairline rules, an 8mm grid, graphite
blue-black ink, square corners, no shadows. Survey orange is reserved for
revision marks; red and green are reserved for the diff. Monospace is used for
annotation and measurement, never as costume.
STORY: The visitor sees the instrument already running, reads what it does from
a specification block rather than a sales pitch, and opens the sheet.
FIRST VIEWPORT: Zone letters down the left margin. A two-line statement set
large at the top left, the primary action stamped directly beneath it, and a
live revision-clouded comparison filling the right two-thirds.
FORM: Engineering drawing revision sheet; candidate 5 of the ordered grounded
list; drafting-film staging; seed key a7e0f19c.
*/

/** Zone letters down the sheet's left margin, as on a real drawing. */
const ZONES = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * The specification block.
 *
 * Every row is verifiable against this repository, and the measured ones were
 * measured this session. That constraint is the point: the previous version of
 * this page carried invented testimonials, invented metrics, and claims about
 * WebAssembly, collaboration and version history for features that never
 * existed.
 */
const SPECIFICATION: { item: string; value: string; note: string }[] = [
  {
    item: 'Comparison',
    value: 'Live',
    note: 'Updates as you type. There is no compare step and no button.',
  },
  {
    item: 'Resolution',
    value: 'Word level',
    note: 'A one-character edit tints one character, not the whole line.',
  },
  {
    item: 'Views',
    value: 'Split · unified',
    note: 'Split puts each deletion and its replacement on one row.',
  },
  {
    item: 'Syntax',
    value: '20 languages',
    note: 'Loaded only when you pick one. Nothing ships in the base bundle.',
  },
  {
    item: 'Context',
    value: 'Collapsed',
    note: 'Unchanged regions fold to a count and expand in place.',
  },
  {
    item: 'Scale',
    value: 'Constant DOM',
    // The node count itself is deliberately not stated: it was a single
    // session measurement, pinned by no test, and would go quietly false the
    // moment a row gained an element — on a page whose whole premise is that
    // every row is checkable.
    note: 'Rows are virtualized. Measured flat at 500, 2,000 and 5,000 lines.',
  },
  {
    item: 'Export',
    value: '.patch · HTML · PDF',
    note: 'The patch is verified against git apply, including EOF-newline cases.',
  },
  {
    item: 'Share',
    value: 'In the URL',
    note: 'Compressed into the link itself, and refused outright past 8 kB.',
  },
  {
    item: 'History',
    value: 'This browser',
    note: 'Restore, delete one, or clear all. Never leaves the machine.',
  },
];

export default function HomeContent() {
  return (
    <div className="flex min-h-screen flex-col">
      <SimpleHeader />

      <main className="flex-1">
        {/* ── The sheet ─────────────────────────────────────────────────── */}
        <section className="relative border-b border-rule">
          <div className="mx-auto flex max-w-[112rem] px-4 sm:px-6">
            {/* Left margin: zone coordinates. Decorative, so hidden from
                assistive technology, but it is what makes this a sheet. */}
            <div
              aria-hidden
              className="hidden w-8 shrink-0 flex-col justify-around border-x border-rule py-10 sm:flex"
            >
              {ZONES.map((zone) => (
                <span
                  key={zone}
                  className="text-center font-mono text-[0.625rem] text-muted-foreground"
                >
                  {zone}
                </span>
              ))}
            </div>

            <div className="sheet-grid min-w-0 flex-1 border-r border-rule">
              <div className="grid items-start gap-x-10 gap-y-8 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:py-16">
                <div>
                  <p className="field-label">Sheet 1 of 1 &middot; diffit.tools</p>

                  <h1 className="mt-4 text-[clamp(2.25rem,5.5vw,3.75rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-balance">
                    Find what changed.
                    <span className="mt-1 block text-muted-foreground">
                      Without sending it anywhere.
                    </span>
                  </h1>

                  <p className="mt-6 max-w-[46ch] leading-relaxed text-muted-foreground">
                    Paste two versions of anything and the differences are marked immediately. The
                    comparison runs inside this page — there is no server to send it to, no account,
                    and nothing to install.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href="/diff"
                      className="inline-flex h-11 items-center gap-2.5 border border-signal bg-signal px-6 font-mono text-sm text-signal-ink transition-colors hover:bg-transparent hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span aria-hidden>&#9651;</span>
                      Open the sheet
                    </Link>
                    <a
                      href="#specification"
                      className="inline-flex h-11 items-center border border-rule px-5 font-mono text-sm transition-colors hover:border-rule-strong"
                    >
                      Specification
                    </a>
                  </div>
                </div>

                {/* The thesis, demonstrated. The instrument is already running
                    before a single claim has been made about it. */}
                <DiffDemo className="min-w-0 shadow-none" />
              </div>
            </div>
          </div>
        </section>

        {/* ── Specification block ───────────────────────────────────────── */}
        <section id="specification" className="scroll-mt-14 border-b border-rule">
          <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
            <div className="border-x border-rule">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-4 sm:px-8">
                <h2 className="font-mono text-sm tracking-tight">Specification</h2>
                <p className="field-label">Every row verifiable in the repository</p>
              </div>

              <dl className="divide-y divide-rule">
                {SPECIFICATION.map((row) => (
                  <div
                    key={row.item}
                    className="grid gap-x-6 gap-y-1 px-5 py-3 sm:grid-cols-[10rem_12rem_minmax(0,1fr)] sm:px-8"
                  >
                    <dt className="field-label self-center">{row.item}</dt>
                    <dd className="self-center font-mono text-sm">{row.value}</dd>
                    <dd className="self-center text-sm text-muted-foreground">{row.note}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* ── Notes ─────────────────────────────────────────────────────── */}
        <section className="border-b border-rule">
          <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
            <div className="grid border-x border-rule md:grid-cols-2">
              <div className="border-b border-rule px-5 py-8 sm:px-8 md:border-b-0 md:border-r">
                <p className="field-label">Note 1 &mdash; why in the browser</p>
                <p className="mt-3 max-w-[52ch] leading-relaxed">
                  The things worth comparing are usually the things you would not paste into someone
                  else&rsquo;s server: an unreleased draft, a config file with real hostnames in it,
                  a contract. This tool has no backend, so there is nowhere for it to send them.
                  That is a property of how it is built, not a policy it promises to follow.
                </p>
              </div>

              <div className="px-5 py-8 sm:px-8">
                <p className="field-label">Note 2 &mdash; what is not here</p>
                <p className="mt-3 max-w-[52ch] leading-relaxed">
                  No account, no paywalled features, no upload limit, no analytics, and no adverts.
                  There is also no pricing page, because there is nothing to charge for. The whole
                  thing is a static site and the source is public.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Close ─────────────────────────────────────────────────────── */}
        <section>
          <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
            <div className="sheet-grid flex flex-wrap items-center justify-between gap-6 border-x border-b border-rule px-5 py-12 sm:px-8">
              <p className="max-w-[34ch] text-2xl font-semibold leading-tight tracking-[-0.03em] text-balance">
                Two versions in. One answer out.
              </p>
              <Link
                href="/diff"
                className="inline-flex h-11 items-center gap-2.5 border border-signal bg-signal px-6 font-mono text-sm text-signal-ink transition-colors hover:bg-transparent hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <span aria-hidden>&#9651;</span>
                Open the sheet
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SimpleFooter />
    </div>
  );
}
