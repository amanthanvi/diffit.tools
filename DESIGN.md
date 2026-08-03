---
name: diffit.tools
description: A client-side text diff tool drawn as an engineering drawing revision sheet.
colors:
  sheet: 'hsl(205 30% 96%)'
  field: 'hsl(205 32% 98%)'
  ink: 'hsl(212 42% 15%)'
  ink-muted: 'hsl(208 16% 38%)'
  rule: 'hsl(205 20% 76%)'
  rule-strong: 'hsl(208 26% 52%)'
  grid: 'hsl(205 24% 85%)'
  signal: 'hsl(22 88% 45%)'
  signal-ink: 'hsl(205 32% 98%)'
  muted: 'hsl(205 24% 91%)'
  accent: 'hsl(205 26% 88%)'
  destructive: 'hsl(0 72% 42%)'
  diff-added: 'hsl(145 62% 24%)'
  diff-added-bg: 'hsl(145 48% 88%)'
  diff-removed: 'hsl(355 68% 36%)'
  diff-removed-bg: 'hsl(355 62% 91%)'
typography:
  display:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(2.25rem, 5.5vw, 3.75rem)'
    fontWeight: 600
    lineHeight: 0.98
    letterSpacing: '-0.035em'
  headline:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: '-0.03em'
  title:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: '-0.025em'
  body:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: 'normal'
  code:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 'normal'
    fontFeature: "'tnum' 1"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: '0.625rem'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: '0.18em'
rounded:
  sm: '0px'
  md: '0px'
  lg: '0px'
spacing:
  field-x: '0.75rem'
  field-y: '0.5rem'
  gutter: '1.25rem'
  gutter-wide: '2rem'
  grid: '2rem'
  band: '3rem'
components:
  button-stamp:
    backgroundColor: '{colors.signal}'
    textColor: '{colors.signal-ink}'
    typography: '{typography.code}'
    rounded: '{rounded.sm}'
    padding: '0 1.5rem'
    height: '2.75rem'
  button-stamp-hover:
    backgroundColor: 'transparent'
    textColor: '{colors.signal}'
  button-solid:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.field}'
    rounded: '{rounded.sm}'
    padding: '0.5rem 1rem'
    height: '2.5rem'
  button-outline:
    backgroundColor: '{colors.sheet}'
    textColor: '{colors.ink}'
    rounded: '{rounded.sm}'
    padding: '0 1rem'
    height: '2.5rem'
  button-ghost-hover:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.ink}'
  field:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.sm}'
    padding: '{spacing.field-y} {spacing.field-x}'
  pane:
    backgroundColor: '{colors.field}'
    textColor: '{colors.ink}'
    typography: '{typography.code}'
    rounded: '{rounded.sm}'
    padding: '0.75rem'
  diff-row-added:
    backgroundColor: '{colors.diff-added-bg}'
    textColor: '{colors.ink}'
    typography: '{typography.code}'
    height: '21px'
  diff-row-removed:
    backgroundColor: '{colors.diff-removed-bg}'
    textColor: '{colors.ink}'
    typography: '{typography.code}'
    height: '21px'
  gap-row:
    backgroundColor: '{colors.muted}'
    textColor: '{colors.ink-muted}'
    typography: '{typography.label}'
    height: '21px'
  revision-gutter-active:
    backgroundColor: 'hsl(22 88% 45% / 0.1)'
    textColor: '{colors.signal}'
    typography: '{typography.label}'
    width: '1.5rem'
---

# Design System: diffit.tools

## Overview

**Creative North Star: "The Revision Sheet"**

The whole product is drawn as an engineering drawing on polyester drafting film.
Drafting is the one discipline that formalised marking exactly what changed — a
cloud around every altered region, a delta tag carrying the revision number, a
revision table, zone letters down the margin — and those conventions map onto
hunks, change navigation and history without inventing anything. The thesis is
literal: **a diff is a revision to a sheet.** Everything downstream follows from
taking that seriously rather than decoratively.

The material is film, not paper. The base is a cool blue-white
(`{colors.sheet}`), never cream; the ink is a graphite blue-black
(`{colors.ink}`); the drawing is executed in hairlines of one weight and one
colour. There are no shadows and no rounded corners anywhere — depth is produced
entirely by rules and by the 8mm grid showing through. Regions are bounded by
continuous 1px rules that reach the edges of their container, so the page reads
as one sheet subdivided rather than as a stack of floating cards. There is no
card component in this codebase; the title-block field is the only container it
has.

Colour is rationed to the point of being a grammar. Survey orange
(`{colors.signal}`) is not an accent — it is the revision mark, and it appears
only where something has changed or is being acted on. Red and green
(`{colors.diff-removed}` / `{colors.diff-added}`) are the diff's own two inks and
carry no other meaning anywhere in the product. Monospace is used the way a
drafter uses lettering: for annotation, measurement and instruction. It is never
worn as costume over prose. The confirmed anti-reference is the category default
this page used to be — a gradient hero over four icon-tile cards, with invented
metrics under it.

**Key Characteristics:**

- Hairline construction: one border weight (1px), one border colour, no shadows.
- Square corners everywhere; all three radius tokens are `0px`.
- An 8mm (2rem) drafting grid, drawn as a background gradient, staging the open areas.
- Graphite blue-black ink on cool blue-white film, in both light and dark.
- Survey orange reserved for revision marks; red and green reserved for the diff.
- Monospace for annotation, labels, values, code and actions; Inter for prose.
- Full-bleed rules and dividing lines instead of containers; no card exists.
- Live instrument on the landing page instead of a screenshot or a claim.

## Colors

A near-monochrome graphite-on-film palette with exactly two colour systems
layered over it, each with a single job and a hard boundary.

Every colour is authored as a bare HSL triplet on `:root` and `.dark` in
`src/styles/app.css`, consumed as `hsl(var(--token))`, and mapped into Tailwind
by the `@theme inline` block. Light and dark are a pure variable swap; no
component branches on theme.

### Primary

- **Survey Orange** (`{colors.signal}` light / `hsl(28 92% 58%)` dark): the
  revision mark. It draws the gutter rule beside a changed run, the delta tag on
  that run's first row, the active change block's tint and counter, the header's
  delta glyph and active-route underline, the "Open the sheet" stamp, the switch
  and slider handles, the drag-over border on a pane, and the focus ring
  (`--ring` is set to the same value in both themes). It is legible on film at
  small sizes and deliberately scarce; on a typical screen it occupies well under
  a tenth of the pixels.
- **Signal Ink** (`{colors.signal-ink}`): the film colour, used as type on top of
  a filled orange stamp. Its only job.

### Secondary

- **Added Green** (`{colors.diff-added}` light / `hsl(142 62% 70%)` dark) and
  **Added Wash** (`{colors.diff-added-bg}` light / `hsl(148 48% 14%)` dark): an
  inserted line's row background is the wash; the ink is used for the intra-line
  word tint (at 25% alpha) and for the `+N` figure in the measurement strip.
- **Removed Red** (`{colors.diff-removed}` light / `hsl(355 82% 76%)` dark) and
  **Removed Wash** (`{colors.diff-removed-bg}` light / `hsl(356 52% 16%)` dark):
  the same arrangement for deletions.

These are conventional on purpose. A diff people misread is worse than a plain
one, so red-means-removed and green-means-added are never reinterpreted, and
colour is never the only channel: the `+`/`-` marker, the line numbers and the
row pairing carry the same information.

### Neutral

- **Film** (`{colors.sheet}` light / `hsl(213 38% 9%)` dark): the sheet itself.
  The page background and the default surface. Cool and blue, not warm paper.
- **Field White** (`{colors.field}` light / `hsl(213 34% 12%)` dark): a half-step
  lighter than the film. Used inside text panes, the diff viewer body and the
  demo figure, so a data region reads as sitting _on_ the sheet without needing a
  shadow to say so.
- **Graphite** (`{colors.ink}` light / `hsl(200 22% 90%)` dark): all body and
  heading type, and the fill on the solid button. This is the ink the sheet is
  drawn in.
- **Pencil** (`{colors.ink-muted}` light / `hsl(205 15% 64%)` dark): secondary
  prose, field labels, line numbers, zone letters, inactive controls.
- **Hairline** (`{colors.rule}` light / `hsl(210 20% 27%)` dark): the one border
  colour. `--border` and `--input` are aliases of it, so every default Tailwind
  border in the codebase lands on the same value.
- **Hairline Strong** (`{colors.rule-strong}` light / `hsl(205 18% 48%)` dark):
  the emphasis weight — a hovered outline button's edge, the slider track, the
  scrollbar thumb on hover. It is the second and last stroke value.
- **Grid** (`{colors.grid}` light / `hsl(212 24% 16%)` dark): the 8mm drafting
  grid lines. Always the quietest visible mark on the sheet.
- **Wash** (`{colors.muted}` light / `hsl(212 26% 16%)` dark) and **Tint**
  (`{colors.accent}` light / `hsl(212 26% 20%)` dark): the collapsed-gap row, the
  toolbar band, the empty half of a split row, and ghost-button hover.

### Tertiary

- **Error Red** (`{colors.destructive}` light / `hsl(0 62% 52%)` dark): reserved
  for genuine failure — the destructive toast and the over-the-limit share
  message. It is a separate system from the diff's red and must never appear on
  the sheet body, only in transient overlays.

### Named Rules

**The Revision Mark Rule.** Survey orange means _something changed here, or you
are acting on it right now_. Revision clouds, delta tags, the active change
block, the change counter, the primary stamp, focus. It is never a generic
accent, never a brand colour on a heading, never a decorative highlight. If you
cannot name the revision it marks, use ink.

**The Two Inks Rule.** Red and green belong to the diff. Nothing else in the
product may use them, or they stop meaning removed and added. There is exactly
one exception in the codebase, and it proves the rule: the "Added / removed"
field in the measurement strip, which is describing precisely those two things.

**The Ink-on-Film Rule.** Everything that is not a revision mark and not the diff
is graphite on film. Before reaching for a colour, check whether the answer is a
hairline, a tracked label, or nothing at all.

## Typography

**Display Font:** Inter (variable, loaded via `next/font`, with
`ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Inter (same stack)
**Label/Mono Font:** the system monospace stack — `ui-monospace, SFMono-Regular,
'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`. No webfont is loaded
for it.

**Character:** a two-voice pairing borrowed straight from a drawing sheet. Inter,
set tight and heavy at large sizes, does the sheet's few statements. The
monospace does everything else a drafter would letter by hand: field labels,
measured values, sheet titles, counts, code and the actions themselves. Tabular
figures are on globally (`font-feature-settings: 'tnum' 1` on `body`) so numbers
never jitter as a diff updates.

### Hierarchy

- **Display** (600, `clamp(2.25rem, 5.5vw, 3.75rem)`, line-height 0.98, tracking
  −0.035em): the landing page's two-line statement, and nothing else. The second
  line drops to Pencil so the pair reads as statement-then-qualifier.
- **Headline** (600, 1.5rem, line-height 1.25, tracking −0.03em): the closing
  statement band. One per page at most.
- **Title** (mono, 400, 1.125rem, tracking −0.025em): the sheet's own name —
  "Comparison" on `/diff`, sitting under a tracked "Sheet" label. Section
  headings use the same face one step down (0.875rem).
- **Body** (400, 1rem, line-height 1.625): prose, held to 46–52ch by explicit
  `max-w-[46ch]` / `max-w-[52ch]`. Supporting notes drop to 0.875rem in Pencil.
- **Code** (mono, 400, 0.875rem, line-height 1.5 — exactly 21px, the virtualizer's
  row height): every diff row, both input textareas (leading 1.55), specification
  values, and button labels on the stamp.
- **Label** (mono, 400, 0.625rem, uppercase, tracking 0.18em, Pencil): the
  `.field-label` class. Every field caption in the product, without exception.

### Named Rules

**The Lettering Rule.** Monospace is annotation and measurement — labels, values,
counts, code, sheet titles, and the words on an action. It is never used for a
sentence someone has to read. Prose is Inter. Monospace as texture, atmosphere or
"technical vibe" over paragraph copy is costume, and this world does not wear it.

**The Field Label Rule.** Any caption above a value uses `.field-label` verbatim.
Do not invent a second small-caption style, do not vary its tracking, and do not
set it in the sans face. It is the single mark that makes an arbitrary box read
as a title-block field.

**The Measured Figure Rule.** Every number on either page is computed by the
engine at render time. This product previously shipped a hardcoded "1 of 5"
counter, a similarity field wired to a constant, and a density chart that was a
solid rectangle. A figure that cannot be measured does not get typeset.

## Layout

One container width across the whole product: `max-w-[112rem]` with
`px-4 sm:px-6`. Inside it, every band is bounded by a vertical hairline on both
sides (`border-x border-rule`) and separated from its neighbour by a horizontal
one, so scrolling the landing page reads as travelling down a single continuous
sheet rather than past a series of sections.

The landing page's first viewport is a sheet proper: a 2rem-wide left margin
strip ruled on both sides carrying the zone letters A–F (decorative, `aria-hidden`,
hidden below `sm`), and beside it a grid-staged region split
`lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]` — statement, stamp and prose on
the left, the live comparison filling the right two-thirds. Below `lg` the two
stack, statement first. The specification is a three-column definition list
(`sm:grid-cols-[10rem_12rem_minmax(0,1fr)]`) that collapses to stacked rows on
small screens; the notes band is two columns above `md`, one below; the footer
title block runs 2 / 3 / 6 columns across `base` / `sm` / `lg`.

`/diff` is the same container with a different rhythm: a ruled title block at the
top, two equal input panes (`lg:grid-cols-2`, stacked below `lg`, fixed
`h-64`), then the viewer as one bordered region containing toolbar, measurement
strip, filters and the virtualized diff.

Spacing is Tailwind's default scale used at a deliberately narrow set of steps.
Title-block fields are `{spacing.field-y} {spacing.field-x}`; bands are
`{spacing.gutter}` horizontal rising to `{spacing.gutter-wide}` at `sm`; vertical
band padding is 2rem–4rem. The drafting grid module is `{spacing.grid}` (32px ≈
8mm), which is also why 2rem recurs as a padding step — the layout lands on the
grid it draws.

Density is high and intentional. The diff viewer shrinks to fit short
comparisons (`min(maxHeight, rows × 21px)`) rather than reserving 600px of empty
sheet, and the measurement strip replaced three stacked statistic cards at a
third of the height.

### Named Rules

**The Continuous Rule.** Region boundaries are full-bleed hairlines that reach
their container's edges. Do not inset a border to imply a floating panel — on a
drawing, a line either divides the sheet or it does not exist.

**The Staging Rule.** `.sheet-grid` marks the sheet's open areas — the hero, the
closing band, the empty state. It never sits behind dense tabular content: the
specification rows, the diff body and the footer fields are on plain film, so
the grid reads as unused sheet rather than as texture under data.

## Elevation & Depth

**This system has no shadows.** There is no shadow scale, no elevation token, and
no `box-shadow` authored anywhere in the stylesheet. Depth is produced by three
devices only: the hairline (one weight, one colour), the half-step surface lift
from Film to Field White, and the 8mm grid showing through open areas. A region
sits "above" the sheet because it is ruled and its fill is a shade lighter, not
because it casts anything.

The only survivors of Tailwind's shadow utilities are three portal-layer
primitives inherited from the shadcn defaults — the dialog, the toast and the
command palette still carry `shadow-lg`. That is drift, not doctrine. It is
recorded here so it is not mistaken for a rule: new work must not add shadows,
and those three are the conversion backlog, not the pattern.

### Named Rules

**The No-Shadow Rule.** Nothing in this product casts a shadow. If a surface
needs to separate from what is behind it, rule it and lift its fill one step. A
drawing is a flat sheet; the moment something floats, the metaphor is gone. The
landing page passes `shadow-none` to the demo figure explicitly for this reason.

**The Two Strokes Rule.** There are exactly two stroke values: Hairline for every
border at rest, Hairline Strong for emphasis and hover. A third weight, a
gradient border, or a doubled rule is not available.

## Shapes

Corners are square everywhere. All three radius tokens (`--radius-sm`,
`--radius-md`, `--radius-lg`) are `0px` in the `@theme inline` block, so the
`rounded-sm` / `rounded-md` / `rounded-lg` utilities that remain scattered
through the inherited primitives resolve to nothing. A drawing has no
border-radius, and this is enforced at the token rather than component level so
it cannot drift back one file at a time.

The form language is rectangles subdivided by rules. There is no card: the
title-block field — a tracked `.field-label` above a monospace value, boxed in
hairlines and butted against its neighbours — is the sheet's one container, and
it composes into strips (the footer, the measurement bar) by sharing edges rather
than by gaining gaps. The Radix primitives were squared to match: the switch is a
rectangular track with a rectangular thumb, the slider is a 1px track with a
2×4 rectangular handle, the toggle group is a ruled box whose selected item is
filled rather than pill-shaped, and every button is a plain rectangle.

Round marks exist only where drafting itself is round: the delta glyph `△` that
serves as the revision symbol and the logo, and the radio dot inside the export
dialog. Those are marks, not containers, and the square-corner rule does not
reach them.

### Named Rules

**The Square Corner Rule.** Every container, control, surface and overlay has a
0px radius, set by the token, not by the component. If a new component needs a
radius, the answer is no. The exception is a mark that is inherently round — a
glyph, a radio dot — never a box.

**The No Card Rule.** There is no card component and none may be added. Group
related information by ruling it and butting it against its neighbours. When
something needs a container, it becomes a title-block field.

## Components

### Buttons

- **Shape:** hard rectangle (0px), no shadow, `transition-colors` only.
- **Stamp (primary):** the survey-orange call to action. Filled `{colors.signal}`
  with `{colors.signal-ink}` type, 2.75rem tall, `0 1.5rem` padding, monospace at
  0.875rem, prefixed by the `△` glyph. Used twice on the landing page and nowhere
  else — it is the one action that opens the sheet.
- **Hover / Focus:** the stamp inverts — the fill drops to transparent and the
  type and border become orange, which reads as the stamp being lifted off the
  sheet. Focus is a 2px orange ring with a 2px background-coloured offset
  (`--ring` is `--signal`), applied via `focus-visible` only.
- **Solid:** graphite fill, film type, 2.5rem tall. The default `Button` variant;
  the confirming action inside a dialog.
- **Outline:** transparent fill, Hairline border, 2.5rem tall; the border steps to
  Hairline Strong on hover. Used for Clear, Cancel, and the "Specification"
  jump link.
- **Ghost:** type only, gaining the Tint background on hover. Every icon control
  in the toolbars and the pane headers.

### Inputs / Fields

- **Comparison pane:** a `.field-label` header strip with the Browse and Copy
  ghost controls flush right, hairlined and butted directly onto the textarea
  below it (`border-b-0` on the header, so the two share one rule). The textarea
  is Field White, monospace 0.875rem at 1.55 line-height, `p-3`, spellcheck off,
  no resize handle.
- **Focus:** a 2px orange ring drawn _inside_ the pane (`ring-inset`), so the
  hairline geometry does not shift.
- **Drag-over:** the pane's border turns orange and a full-cover monospace "Drop
  to load" overlay appears at 85% background opacity. Dropping is just another
  way to fill the pane — there is no separate upload surface.
- **Title-block field:** `.field-label` above a monospace value, `0.5rem 0.75rem`
  padding, hairlines on the shared edges. This is the only container in the
  system. It composes into the footer strip (5 facts + a source link) and the
  measurement strip (Similar / Changes / Added-removed / Blocks, 2 columns rising
  to 4).

### Navigation

- **Header:** 3rem tall, sticky, one hairline along the bottom, `bg-background/95`
  with a light backdrop blur. The wordmark is the `△` glyph in orange beside
  "diffit.tools" in monospace — there is no logo tile.
- **Items:** monospace 0.75rem with wide tracking, Pencil at rest, Graphite on
  hover. The active route is marked the way a drafter marks the current sheet: a
  2px orange rule under it, not a colour change on the label.

### The Revision Gutter (signature)

The interaction the whole world exists to carry. On a drawing an altered region
is circled with a revision cloud and tagged with a delta carrying the revision
number; at 21px row height a literal scallop would read as noise, so it is drawn
as a 1.5rem-wide gutter on the left of every row with a 2px orange rule down the
entire changed run, and the delta tag (`△1`, `△2`, …) rendered on that run's
first row only. The run the user is currently on gets full-strength orange plus a
10% orange wash; the others sit at 45% and 60% opacity. Unchanged rows keep the
gutter's width with a transparent border, so nothing shifts horizontally as you
scroll.

The gutter is `aria-hidden`. The change is already carried by the `+`/`-` marker,
the line numbers and the row tint; announcing it a fourth time would be noise for
a screen reader.

Beneath the viewer, **ChangeNav** states position as `△3 of 12` in tabular
monospace with the current index in orange, and two chevron buttons that wrap
modulo the block count and scroll the virtualizer to centre. The count is always
the real number of change blocks.

### Diff Rows

- **Split:** gutter, then two equal halves separated by a 1px divider, each with
  a 3rem right-aligned line-number column in Pencil. A removed line takes the
  Removed Wash, an added line the Added Wash; the empty half opposite an
  insertion takes a 30% Wash tint so the gap reads as deliberate rather than as a
  line that failed to render.
- **Unified:** one row tinted by its own type, with both line-number columns and
  a 1rem `+`/`-`/space marker column.
- **Word level:** syntax colour and word-diff tint are independent channels over
  the same characters. They are flattened into one run list (`mergeSpans`) and
  never nested; the changed words carry the diff ink at 25% alpha on top of
  whatever colour the grammar assigned.
- **Collapsed gap:** a full-width button at exactly one row height, Wash
  background, monospace 0.6875rem in Pencil, a chevron and "N unchanged lines".
  It expands in place.

### Overlays

Dialogs, the command palette and toasts are square (the radius tokens zero the
inherited `rounded-*` classes), sit on an 80% black overlay, and use
`tw-animate-css` fade/zoom/slide at 200ms. They are the one place in the product
where an inherited `shadow-lg` still survives; see Elevation & Depth.

## Do's and Don'ts

### Do:

- **Do** bound every region with a full-bleed 1px `{colors.rule}` hairline, and
  step to `{colors.rule-strong}` for hover and emphasis. Those are the only two
  strokes.
- **Do** reserve `{colors.signal}` for revision marks: changed runs, delta tags,
  the active block, the primary stamp, and focus rings.
- **Do** keep `{colors.diff-added}` / `{colors.diff-removed}` inside the diff. The
  "Added / removed" field is the single sanctioned exception, because it is
  describing exactly those two things.
- **Do** caption every value with `.field-label` (mono, 0.625rem, uppercase,
  0.18em tracking) and set the value in monospace beneath it.
- **Do** set prose in Inter at 1rem/1.625, held to 46–52ch.
- **Do** convey depth with a rule plus a one-step fill lift from `{colors.sheet}`
  to `{colors.field}`.
- **Do** put `.sheet-grid` behind open staging areas — hero, closing band, empty
  state — and leave dense data regions on plain film.
- **Do** carry every change on at least two channels: colour plus the `+`/`-`
  marker plus line numbers. Dark mode is a first-class condition, not a filter.
- **Do** compute every displayed figure from the engine at render time.

### Don't:

- **Don't** add a `box-shadow`, an elevation token, or a glow. Nothing in this
  product floats.
- **Don't** add a border radius. All three radius tokens are `0px`; new components
  inherit square corners and must keep them. Only inherently round marks (the `△`
  glyph, a radio dot) are exempt.
- **Don't** introduce a card component, or reintroduce icon-tile feature cards.
  Group by ruling and butting; when something needs a container, make it a
  title-block field.
- **Don't** use survey orange as a decorative accent, a heading colour, or a
  brand wash. If you cannot name the revision it marks, it is the wrong colour.
- **Don't** use red or green anywhere outside the diff and its one measurement
  field — including for success states, warnings, or category tags.
- **Don't** set paragraph prose in monospace. Monospace is annotation and
  measurement, never atmosphere.
- **Don't** add a gradient, a hero background image, a decorative illustration, or
  a blurred colour blob. The material is flat film.
- **Don't** animate anything beyond `transition-colors` and the overlay
  enter/exit. No autoplay carousels — the landing demo's four-second autoplay was
  removed because it cycled faster than a diff can be read.
- **Don't** render a control that does nothing, a statistic that is not measured,
  or a claim the page cannot demonstrate. This product has shipped all three
  before.
- **Don't** reach into the live DOM for anything needing the whole diff. The
  viewer is virtualized; export and print go through `toStandaloneHtml`.
