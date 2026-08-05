/*
DIRECTION CONTRACT
THESIS: A diff is a revision, and a diff is a character grid. The board carries
drafting's apparatus for recording exactly what changed — revision marks, delta
tags, a revision table — on a warm ground where colour rides the text rather
than the row. It refuses the gradient hero over icon-tile cards the category
ships, and it refuses the tinted rows the category also ships.
OWN-WORLD: Nightboard. Warm charcoal by night, parchment by day — never pure
black on pure white. Colour is carried by text, never by the row behind it, so
nothing is read through a tint. Five inks and no more; amber tags a revision;
chrome is box-drawn where it can be, from the content's own characters.
STORY: The visitor arrives already able to work. Anything that is not the tool
sits below it, reads in under a minute, and is skippable.
FIRST VIEWPORT: The tool. Two panes and the comparison, nothing above them but
a single hairline of chrome.
FORM: Revision sheet blended with the dial-up board — the sheet's discipline on
the board's warmth and character-grid construction. Chosen from the re-roll.
*/

import { cn } from '@/lib/utils';

/**
 * Everything that is not the tool.
 *
 * Three claims carry the product and none leads: it is better made, nothing is
 * gated, and nothing is uploaded. The first is demonstrated rather than
 * asserted — the specification table is the argument, and the tool running
 * above it is the evidence. The competition is never named: a comparative
 * claim would have to be maintained as someone else's product changes, and a
 * stale one would be a false claim on a page whose premise is that every row
 * is checkable.
 *
 * It sits below the working area because someone arriving at a diff tool came
 * to compare two things, not to read about comparing two things. There is no
 * hero, no demo, and no second route — the demo existed to prove the tool
 * worked, and the tool is now the first thing on the page, so it proves
 * itself.
 *
 * Every row of the specification is verifiable against this repository. The
 * previous version of this content carried invented testimonials, invented
 * metrics, and claims about WebAssembly, collaboration and version history for
 * features that never existed.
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
    // moment a row gained an element.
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

/**
 * Free and open, stated as three checkable facts.
 *
 * "No analytics" is deliberately public. Saying it out loud means adding
 * analytics later would require editing this file and the page, which is
 * exactly the friction it is there to create.
 */
const TERMS: { title: string; body: string }[] = [
  {
    title: 'Nothing is gated',
    body:
      'No account, no sign-in, no paywalled features, and no limit on how much you paste. ' +
      'There is no pricing page, because there is nothing to charge for.',
  },
  {
    title: 'No analytics, no ads',
    body:
      'There is no tracking code and no advertising anywhere in this site, and none is planned. ' +
      'It is written down here so that adding any would mean changing this page first.',
  },
  {
    title: 'Free and open source, MIT',
    body:
      'Read the source, open a pull request, fork it, or host your own copy — the build is a ' +
      'folder of static files with no services behind it, so it runs anywhere. MIT is the most ' +
      'permissive common licence, and that is the point.',
  },
];

export function AboutStrip() {
  return (
    <div data-print-hide>
      <section className="border-t border-rule">
        <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
          {/* The board's signature, spent once, and outside the working area:
              a rule made of the content's own characters. */}
          <div aria-hidden className="box-rule border-x border-rule px-2 pt-2">
            {'\u2500'.repeat(400)}
          </div>
          <div className="border-x border-rule px-5 pb-10 pt-6 sm:px-8">
            <h2 className="max-w-[24ch] text-[clamp(1.5rem,3vw,2.1rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-balance">
              Find what changed.
              <span className="block text-muted-foreground">Without sending it anywhere.</span>
            </h2>
            <p className="mt-4 max-w-[62ch] leading-relaxed text-muted-foreground">
              The things worth comparing are usually the things you would not paste into someone
              else&rsquo;s server: an unreleased draft, a config file with real hostnames in it, a
              contract. This tool has no backend, so there is nowhere for it to send them. That is a
              property of how it is built, not a policy it promises to follow.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
          <div className="border-x border-rule">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-3 sm:px-8">
              <h2 className="font-mono text-sm tracking-tight">Specification</h2>
              <p className="field-label">Every row verifiable in the repository</p>
            </div>

            <dl className="divide-y divide-rule">
              {SPECIFICATION.map((row) => (
                <div
                  key={row.item}
                  className="grid gap-x-6 gap-y-1 px-5 py-2.5 sm:grid-cols-[9rem_11rem_minmax(0,1fr)] sm:px-8"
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

      {/* The other two claims, as title-block fields rather than as a
          paragraph: each is a short checkable fact, and a list of facts reads
          faster than a sentence containing the same facts. */}
      <section className="border-t border-rule">
        <div className="mx-auto max-w-[112rem] px-4 sm:px-6">
          <div className="grid border-x border-rule md:grid-cols-3">
            {TERMS.map((term, i) => (
              <div
                key={term.title}
                className={cn(
                  'px-5 py-6 sm:px-8',
                  i < TERMS.length - 1 && 'border-b border-rule md:border-b-0 md:border-r'
                )}
              >
                <p className="field-label">{term.title}</p>
                <p className="mt-2.5 max-w-[42ch] text-sm leading-relaxed text-muted-foreground">
                  {term.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
