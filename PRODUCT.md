# Product

<!-- impeccable:product-schema 1 -->

> **Provenance.** Most of this record was inferred from the repository when the
> interview went unanswered. Inferred items are marked _(inferred)_ and should
> be confirmed before they are treated as settled. Facts read directly out of
> the code are unmarked. **Design ambition is confirmed** — see below.
>
> Still open: which claim the product should lead on. It shapes the copy rather
> than the look.

## Platform

web

## Users

**Confirmed.** Developers first, and never only developers. The product itself
already leans that way — 20 syntax grammars, a unified patch export written to
be accepted by `git apply`, hunks with configurable context — and that lean is
correct.

What "never only developers" binds, concretely:

- Nothing may require knowing a term of art. Hunk, patch, unified, context: a
  person who does not know these words must still be able to read the diff and
  find what changed.
- Controls say what they do in plain language. The developer-facing power lives
  one layer down, not in the labels.
- No feature may assume code. Syntax highlighting stays opt-in and off by
  default, because plain text is a first-class input, not a degraded one.

The second audience is anyone with two versions of a piece of text and no
appetite for installing something: writers comparing drafts, ops staff
comparing config dumps, people checking a contract revision. They arrive by
search, in the middle of another task, and they leave as soon as they have the
answer.

The job is always the same and always urgent: _what actually changed between
these two things, and can I trust the answer._ Nobody comes here to spend time.

## Product Purpose

Show precisely what differs between two pieces of text, immediately, without an
account and without the text leaving the browser.

Success is a visitor pasting twice, reading the answer, and going back to
whatever they were really doing. A session that lasts four minutes is a failure
mode, not engagement.

## Positioning

_(inferred, but verifiable in this repository)_ The category leader for this
search term uploads your text to a server, requires an account for real-time
comparison, and paywalls the useful parts.

This product has no server to upload to. That is not a promise about conduct;
it is a structural fact — the app is a static export with no backend, no
database, no authentication, and no environment variables. Sharing works by
compressing the whole comparison into the URL rather than storing it anywhere.

Three claims follow, all true of the code as it stands:

1. Nothing is uploaded. There is nowhere to upload it to.
2. No account, no paywall, no gated features.
3. No analytics and no ad code — there is currently none of either in the
   codebase.

Any future change that makes one of these false must also change this file.

## Operating Context

Reached mid-task, usually from search, usually with the two texts already on
the clipboard. Often one of two browser tabs. Frequently on a work machine
where installing a diff tool is not an option, which is a large part of why a
web-based one gets used at all.

Both light and dark are real usage conditions; the app follows the system
theme.

The comparison is often something the visitor would not paste into someone
else's server — an unreleased draft, a config file with hostnames in it, a
contract. That is the whole reason the privacy property matters here rather
than being a generic reassurance.

## Capabilities and Constraints

Confirmed from the code:

- Live comparison as you type. There is no compare step and no button.
- Line diff via Myers (the `diff` package), with word-level intra-line
  segments on lines the engine could pair.
- Split and unified views. Split pairs each deletion with its replacement.
- Syntax highlighting, 20 languages, via Shiki, loaded on demand.
- Unchanged regions collapse to `N unchanged lines` and expand in place.
- Rows are virtualized: DOM node count is constant regardless of diff size.
- Change navigation across change blocks.
- Export: unified `.patch` (verified against real `git apply`), standalone
  HTML, and PDF.
- Share by compressing the comparison into the URL, refusing past a hard
  ceiling rather than emitting a link that will break.
- Recent comparisons kept in `localStorage`, restorable, individually
  deletable, clearable.
- Undo and redo, debounced.
- Ignore case, ignore whitespace, adjustable context.

Constraints that are not negotiable:

- Static export. No server-side rendering at request time, no API routes, no
  environment variables, no secrets.
- Every page must prerender to real HTML. This site previously shipped 6,917
  bytes of empty HTML to crawlers; search is a primary acquisition channel and
  that must not recur.
- Documents above 200 kB are not syntax-highlighted, deliberately.
- One surface. The tool is at `/`; `/diff` renders the same page only so that
  previously shared `/diff?data=` links keep working, and is canonicalised and
  noindexed.

Explicitly undecided:

- _(inferred)_ Which positioning claim to lead on. Not confirmed.
- Whether analytics will ever be added. Currently none.

## Brand Commitments

- The name is **diffit.tools**.
- `public/favicon.ico` is the only brand asset in the repository. There is no
  logo, no wordmark, no typeface commitment, no palette file.
- _(inferred)_ Nothing about the current visual treatment is load-bearing. It
  is evidence of what exists, not a constraint on what replaces it.

## Evidence on Hand

The product itself is the only evidence. There are no customers, no
testimonials, no usage numbers, no press, no case studies, and no benchmarks.

This matters because the previous landing page invented all of it — fabricated
testimonials from named people, invented metrics, and claims about WebAssembly,
real-time collaboration, and version history for features that did not exist.
All of it was removed in phase 0. **Future work must not reintroduce social
proof, statistics, or capability claims that cannot be demonstrated on the
page itself.**

What _can_ be demonstrated honestly: the tool working, live, on the page. A
real diff is better proof than a number.

## Design Ambition

**Confirmed.** Quiet excellence blended with invisible utility.

No signature look, but every detail correct — spacing, type scale, contrast,
state. The visual world may be legible in the details, and never anywhere else.
Concretely, and these are binding:

- Expression lives in small precise moments: a gutter mark, a field label, a
  delta tag. Never in a hero, a decorative frame, or an ornamental section.
- Nothing decorative sits behind working text. No grid, no texture, no wash
  under anything a person is reading.
- The tool surface is close to expressionless. If a treatment competes with the
  answer for attention, the answer wins and the treatment goes.
- Fewer, quieter colours. A design that needs a second accent to work has not
  finished editing itself.

This is why the site is a single surface with the tool at the root.

Not yet satisfied: the diff still fills changed rows with a colour wash, and
reading text through a tint is the largest legibility cost a diff can pay. Both
candidate directions under consideration drop row fills for that reason. Until
one is chosen, this is a known gap between the stated ambition and the build,
not a decision to keep the fills.

## Product Principles

1. **The answer, not the app.** Every pixel spent on chrome is a pixel not
   spent on the diff. Time-to-answer is the metric.
2. **Claim only what the code does.** This project has already shipped a page
   full of invented proof once. Demonstrate rather than assert.
3. **Privacy is structural, not promised.** There is no backend. Design so that
   this is evident rather than merely stated.
4. **Legible before clever.** A diff people misread is worse than a plain one.
   Conventional signals — red for removed, green for added — stay conventional.
5. **Nothing decorative that does not work.** The prior version shipped
   controls with no handlers, a counter that was a hardcoded number, and a
   chart that was a solid rectangle. Every visible control does something or it
   does not ship.

## Accessibility & Inclusion

No formal standard has been mandated _(inferred: none is recorded anywhere in
the repository)_. Two product-specific requirements hold regardless:

- Diff colour must never be the only channel carrying meaning. The `+`/`-`
  markers and line numbers carry it too.
- Dark mode is a first-class condition, not an afterthought, and diff colours
  must meet contrast requirements in both themes.
