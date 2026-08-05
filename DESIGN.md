---
name: diffit.tools
description: A client-side text diff tool drawn on a warm, quiet board where colour is carried by ink and never by the row behind it.
colors:
  ground: 'hsl(44 24% 94%)'
  ground-night: 'hsl(210 10% 9%)'
  ink: 'hsl(220 8% 15%)'
  ink-night: 'hsl(44 20% 82%)'
  surface: 'hsl(45 30% 97%)'
  surface-night: 'hsl(208 12% 12%)'
  dim: 'hsl(70 3% 42%)'
  dim-night: 'hsl(200 7% 59%)'
  rule: 'hsl(42 17% 78%)'
  rule-night: 'hsl(210 14% 25%)'
  rule-strong: 'hsl(45 10% 52%)'
  rule-strong-night: 'hsl(205 10% 48%)'
  chrome: 'hsl(174 41% 31%)'
  chrome-night: 'hsl(172 24% 55%)'
  tag: 'hsl(39 79% 34%)'
  tag-night: 'hsl(38 62% 59%)'
  added: 'hsl(104 42% 29%)'
  added-night: 'hsl(92 38% 60%)'
  removed: 'hsl(6 53% 40%)'
  removed-night: 'hsl(6 49% 66%)'
  fail: 'hsl(6 53% 40%)'
  fail-night: 'hsl(6 47% 65%)'
  wash: 'hsl(44 16% 90%)'
  wash-night: 'hsl(209 12% 15%)'
  band: 'hsl(44 18% 89%)'
  band-night: 'hsl(209 12% 16%)'
  hover-fill: 'hsl(44 18% 86%)'
  hover-fill-night: 'hsl(209 12% 20%)'
typography:
  display:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(1.5rem, 3vw, 2.1rem)'
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: '-0.03em'
  title:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: '1.75rem'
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
    lineHeight: '1.25rem'
    letterSpacing: 'normal'
    fontFeature: "'tnum' 1"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: '0.625rem'
    fontWeight: 400
    letterSpacing: '0.18em'
rounded:
  sm: '0px'
  md: '0px'
  lg: '0px'
spacing:
  field-x: '0.75rem'
  field-y: '0.5rem'
  band-x: '1.25rem'
  band-x-wide: '2rem'
  page-x: '1rem'
  page-x-wide: '1.5rem'
  gutter: '1.5rem'
  line-number: '3rem'
  row: '21px'
  container: '112rem'
components:
  button-solid:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.ground}'
    rounded: '{rounded.sm}'
    padding: '0.5rem 1rem'
    height: '2.5rem'
  button-outline:
    backgroundColor: '{colors.ground}'
    textColor: '{colors.ink}'
    rounded: '{rounded.sm}'
    padding: '0.5rem 1rem'
    height: '2.5rem'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.sm}'
    padding: '0.5rem 1rem'
    height: '2.5rem'
  button-ghost-hover:
    backgroundColor: '{colors.hover-fill}'
    textColor: '{colors.ink}'
  field:
    backgroundColor: 'transparent'
    textColor: '{colors.dim}'
    typography: '{typography.label}'
    rounded: '{rounded.sm}'
    padding: '0.5rem 0.75rem'
  field-prose:
    backgroundColor: 'transparent'
    textColor: '{colors.dim}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '1.5rem 1.25rem'
  toggle-item:
    backgroundColor: 'transparent'
    textColor: '{colors.dim}'
    rounded: '{rounded.sm}'
    padding: '0.375rem 0.75rem'
    height: '2.25rem'
  toggle-item-selected:
    backgroundColor: '{colors.ground}'
    textColor: '{colors.ink}'
  pane:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink}'
    typography: '{typography.code}'
    rounded: '{rounded.sm}'
    padding: '0.75rem'
  diff-line-added:
    backgroundColor: 'transparent'
    textColor: '{colors.added}'
    typography: '{typography.code}'
    height: '21px'
  diff-line-removed:
    backgroundColor: 'transparent'
    textColor: '{colors.removed}'
    typography: '{typography.code}'
    height: '21px'
  diff-word-added:
    backgroundColor: 'hsl(104 42% 29% / 0.22)'
    textColor: '{colors.added}'
  diff-word-removed:
    backgroundColor: 'hsl(6 53% 40% / 0.22)'
    textColor: '{colors.removed}'
  gap-row:
    backgroundColor: 'hsl(44 16% 90% / 0.5)'
    textColor: '{colors.dim}'
    height: '21px'
  delta-tag:
    backgroundColor: 'transparent'
    textColor: '{colors.tag}'
    typography: '{typography.label}'
  revision-gutter-active:
    backgroundColor: 'hsl(39 79% 34% / 0.1)'
    textColor: '{colors.tag}'
    width: '1.5rem'
  toolbar:
    backgroundColor: 'hsl(44 18% 89% / 0.4)'
    textColor: '{colors.ink}'
    padding: '0.5rem 0.75rem'
  header:
    backgroundColor: '{colors.ground}'
    textColor: '{colors.ink}'
    height: '3rem'
    padding: '0 1rem'
---

# Design System: diffit.tools

## Overview

**Creative North Star: "Nightboard"**

A drafting sheet's discipline — hairlines, field labels, delta tags, everything
landing on a monospace cell grid — carried on the warmth and character-grid
construction of a dial-up board. Both parent worlds gave up their loudest parts
to get here. The board loses its sixteen vibrating ANSI colours and its pure
black. The sheet loses its drafting grid, because nothing decorative sits behind
working text.

The ground is warm and stays warm: parchment by day, charcoal at night, never
pure black on pure white. The single largest decision in the system is that
**colour is carried by text, never by the row behind it**. A changed line is
coloured ink on exactly the same ground as every unchanged line, so nothing in
the diff is ever read through a tint. Word-level marks are the only fill inside
the working area, and they are a 22% wash of the row's own ink over the handful
of characters that actually changed.

Everything else is rationed to match. Five inks and no more — ground, dim,
chrome, added, removed — plus amber, which marks a revision and marks nothing
else. Corners are square at the token level (`--radius-sm/md/lg` are all `0px`),
depth comes from hairlines rather than shadow, and there is no card component in
the codebase. The confirmed visual rejections are the category's gradient hero
over four icon-tile cards, the tinted diff rows the category also ships, and any
surface treatment that competes with the answer for attention.

**Key Characteristics:**

- Warm ground in both themes; deliberately never `#000` on `#fff`.
- No row fills anywhere in the diff — colour lands on the glyphs.
- Five inks plus amber; a sixth means the design has not finished editing itself.
- Amber tags a revision only; chrome (a muted teal) owns frames, keys and focus.
- Square corners everywhere, enforced by the radius tokens rather than per component.
- One hairline weight and one hairline colour; no shadow in the working surface.
- Monospace for annotation, measurement, values and code; Inter for prose.
- Gruvbox soft syntax themes, picked to agree with the warm ground.
- Box-drawn chrome spent exactly once, and outside the working area.

## Colors

Two warm near-monochrome grounds with a very short list of coloured inks laid on
top, each with one job and a hard boundary.

Every colour is authored as a bare HSL triplet on `:root` and `.dark` in
`src/styles/app.css`, consumed as `hsl(var(--token))`, and mapped into Tailwind
by the `@theme inline` block. Light and dark are a pure variable swap; no
component branches on theme. Frontmatter keys ending `-night` are the `.dark`
values of the same variable.

### Primary

- **Chrome** (`{colors.chrome}` / `{colors.chrome-night}`, `--signal`): a muted
  teal, and the only structural accent. It draws the focus ring (`--ring` is set
  to the same value in both themes), the checked switch and its thumb, the
  slider handle, the drag-over border on a pane, the delta glyph in the wordmark,
  the underline on the source link's hover, the current row's tag in the revision
  table, and the box-drawn rule. It is desaturated on purpose: chrome is meant to
  be found, not noticed. A paired `--signal-ink` (Surface by day, Ground at
  night) is declared for type set on a chrome fill; nothing uses it yet, because
  nothing in the product fills with chrome.

### Secondary

- **Revision Amber** (`{colors.tag}` / `{colors.tag-night}`, `--tag`): the
  revision mark. It rules the gutter beside a changed run, fills the active
  block's gutter at 10%, and numbers the change in the navigator. It is scarce by
  construction — on a screen full of diff it is a few vertical hairlines and one
  counter.

### Tertiary

- **Added** (`{colors.added}` / `{colors.added-night}`, `--diff-added`) and
  **Removed** (`{colors.removed}` / `{colors.removed-night}`, `--diff-removed`):
  the diff's two inks. They colour the line's text, and at 22% alpha they mark
  the changed words inside it. They are conventional on purpose — green added,
  red removed — and they are never reinterpreted.
- **Failure** (`{colors.fail}` / `{colors.fail-night}`, `--destructive`): the
  destructive toast and the over-the-ceiling share message. It is deliberately
  the same red as Removed (identical by day, within two points of lightness at
  night), so the palette does not grow a sixth ink to say "this went wrong".

### Neutral

- **Ground** (`{colors.ground}` / `{colors.ground-night}`, `--background`): the
  board. Warm parchment by day, warm charcoal at night.
- **Ink** (`{colors.ink}` / `{colors.ink-night}`, `--foreground`): all body and
  heading type. `--primary` carries the identical value and `--primary-foreground`
  the ground, so the solid button is literally the page inverted.
- **Surface** (`{colors.surface}` / `{colors.surface-night}`, `--card` and
  `--popover`, which are the same value): a half-step off the ground. It fills
  the textareas and the diff viewer body so a data region reads as sitting on the
  board without needing a shadow to say so.
- **Dim** (`{colors.dim}` / `{colors.dim-night}`, `--muted-foreground`): field
  labels, line numbers, secondary prose, inactive controls, the gap row.
- **Hairline** (`{colors.rule}` / `{colors.rule-night}`, `--rule`): the one
  border colour. `--border` and `--input` alias it, so every default Tailwind
  border in the codebase lands on the same value.
- **Hairline Strong** (`{colors.rule-strong}` / `{colors.rule-strong-night}`,
  `--rule-strong`): the second and last stroke value — the unchecked switch
  thumb, the slider track, the scrollbar thumb on hover.
- **Quiet fills** — **Wash** (`{colors.wash}`, `--muted`), **Band**
  (`{colors.band}`, `--secondary`) and **Hover Fill** (`{colors.hover-fill}`,
  `--accent`) are one family at three lightness steps, always used at partial
  alpha: the collapsed-gap row and the empty half of a split row (Wash), the
  toolbar band (Band), ghost-button hover and the selected command-palette item
  (Hover Fill). They are surfaces, not inks, and they do not count against the
  five.

### Named Rules

**The Ink-Not-Row Rule.** Colour is carried by the text and never by the row
behind it. A changed line is coloured glyphs on the ordinary ground. The only
fill permitted inside a diff row is the 22% word-level mark on the characters
that actually changed, and one exception that marks absence rather than change:
the empty half opposite an insertion takes Wash at 40%, and it contains no text.
Audit test: if you can see where a change is with the text hidden, the rule is
broken.

**The Never-Only-Colour Rule.** Colour is never the sole carrier of meaning.
With syntax highlighting on, Shiki's inline colour wins on the text and the diff
side is still carried by three other channels: the word mark, the `+`/`-` glyph,
and the line numbers. Any new state must survive being rendered in one colour.

**The Amber Rule.** Amber means _a revision happened here_. Delta tags, the
gutter rule down a changed run, the active block. It is never a generic accent,
never a heading colour, never a highlight. If you cannot name the revision it
marks, it is the wrong colour.

One boundary case exists and it is the only one: the `△` in the wordmark is set
in Chrome (`--signal`), not amber, because there the glyph is the product's name
rather than a mark against a change. A `△` that tags something takes amber; a
`△` that names something takes chrome.

**The Chrome Rule.** Chrome belongs to frames, keys and focus — the parts of the
interface you operate rather than read. It is never used to mean "changed", and
it is never used to make something look important.

**The Five Inks Rule.** Ground, dim, chrome, added, removed, plus amber. That is
the whole list. A design that needs a sixth ink has not finished editing itself;
the answer is a hairline, a label, a weight change, or nothing.

**The Warm Ground Rule.** The ground is warm in both themes and is never pure
black or pure white. Pure black on pure white halates, and it is the reason
terminal screenshots are tiring to read. New surfaces derive from Ground or
Surface; they do not introduce a neutral of their own.

## Typography

**Display Font:** Inter (variable, loaded via `next/font`, with
`ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Inter (same stack)
**Label/Mono Font:** the system monospace stack — `ui-monospace, SFMono-Regular,
'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`. No webfont is loaded
for it.

**Character:** two voices with a clean division of labour. Monospace does
everything the board would letter by hand — field labels, measured values,
titles, counts, code — and Inter does the sentences. Tabular figures are on
globally (`font-feature-settings: 'tnum' 1` on `body`) so numbers never jitter as
a diff recomputes on every keystroke.

### Hierarchy

- **Display** (Inter 600, `clamp(1.5rem, 3vw, 2.1rem)`, line-height 1.05,
  tracking −0.03em, balanced): the one statement below the tool, held to 24ch,
  with its second line dropped to Dim so the pair reads as statement then
  qualifier. One per page.
- **Title** (mono 400, 1.125rem, tracking −0.025em): the working surface's own
  name, above the panes. Section headings use the same face a step or two down
  (0.875rem for "Specification", 0.75rem for "Revision history").
- **Body** (Inter 400, 1rem, line-height 1.625): prose, held to 62ch, generally
  in Dim. Supporting notes drop to 0.875rem.
- **Code** (mono 400, 0.875rem): every diff row, both textareas (line-height
  1.55), specification values, history entries, and every measured figure.
  Diff rows sit on a fixed 21px pitch set by the virtualizer, not by the
  line-height.
- **Label** (mono 400, 0.625rem, uppercase, tracking 0.18em, Dim): the
  `.field-label` class. Every field caption in the product, without exception.
  A non-uppercase mono variant at 0.625rem with wide tracking carries the footer
  colophon and the change counter.

### Named Rules

**The Lettering Rule.** Monospace is annotation and measurement — labels, values,
counts, code, titles, and the words on a control. It is never used for a sentence
someone has to read. Monospace worn over paragraph copy as "technical
atmosphere" is costume, and this world does not wear it.

**The Field Label Rule.** Any caption above a value uses `.field-label`
verbatim. Do not invent a second small-caption style, do not vary its tracking,
and do not set it in the sans face. It is the single mark that makes an arbitrary
box read as a field on the board.

**The Measured Figure Rule.** Every number displayed is computed at render time.
This product previously shipped a hardcoded change counter, a similarity field
wired to a constant, and a chart that was a solid rectangle. A figure that cannot
be measured does not get typeset.

## Layout

One container across the whole product: `max-w-[112rem]` with
`{spacing.page-x}` rising to `{spacing.page-x-wide}` at `sm`. The working
surface is at the top of the page and everything else is stacked beneath it in
full-width bands; each band is bounded left and right by a vertical hairline
(`border-x`) and separated from its neighbour by a horizontal one, so scrolling
reads as travelling down one continuous board rather than past a stack of
sections.

The working surface itself is: a 3rem sticky header with a single hairline along
its bottom; a ruled title row carrying the page's name, its one-line assurance
and the icon controls; two equal panes (`lg:grid-cols-2`, stacked below `lg`,
fixed `h-64`); and then one bordered region containing the toolbar, the
measurement strip, the filters and the virtualized diff. The revision table
appears below that only once there is history to show. Bands below carry the
statement, the specification (`sm:grid-cols-[9rem_11rem_minmax(0,1fr)]`,
collapsing to stacked rows), the three-up terms block (`md:grid-cols-3`, stacked
below `md`) and the six-field footer strip (2 / 3 / 6 columns at `base` / `sm` /
`lg`).

Inside the diff, the rhythm is fixed by the monospace cell: a `{spacing.gutter}`
revision gutter on the left of every row, `{spacing.line-number}` right-aligned
line-number columns (one per side in split, two in unified), a 1rem `+`/`-`
marker column in unified, and a 21px row pitch. Content width is computed in
`ch` from the longest line so long lines can be scrolled to rather than
clipped.

Spacing is Tailwind's default scale at a deliberately narrow set of steps: field
padding `{spacing.field-y} {spacing.field-x}`, band padding `{spacing.band-x}`
rising to `{spacing.band-x-wide}` at `sm`, vertical band padding 1.5rem–2.5rem.
Density is high and intentional — the viewer shrinks to fit short comparisons
(`min(600px, rows × 21px)`) instead of reserving empty board.

Three breakpoints are in use, and one of them decides behaviour rather than
wrapping. `sm` (40rem) steps page and band padding up; `md` (48rem) is where the
terms block opens from stacked to three columns **and** where the split view
becomes available; `lg` (64rem) is where the two comparison panes stop being
stacked. 48rem is the load-bearing one: below it a split view would be two
~150px columns, which is not a split view. That decision is made exactly once, in
`diff-content.tsx`, via `useMediaQuery('(min-width: 48rem)')`, and the resulting
mode is passed as a prop to both the toolbar and the viewer — neither reads the
stored mode itself. The stored preference is left intact; the narrow viewport
overrides what renders, never what the visitor chose.

### Named Rules

**The Continuous Rule.** Region boundaries are full-bleed hairlines that reach
their container's edges, and adjacent rows are separated with `divide-y` rather
than gaps. Do not inset a border to imply a floating panel: a line either divides
the board or it does not exist.

**The Nothing-Behind-Text Rule.** No grid, texture, gradient or wash sits behind
anything a person is reading. Open areas are plain ground. This is why the
predecessor world's drafting grid does not exist here in any form.

## Elevation & Depth

**The working surface has no shadows.** There is no shadow scale and no
elevation token. Depth is produced by exactly two devices: the hairline (one
weight, one colour, with Hairline Strong as the emphasis step) and the half-step
fill lift from Ground to Surface. A region sits "above" the board because it is
ruled and its fill is a shade lighter, not because it casts anything.

Recorded as drift, not doctrine: three inherited portal-layer primitives still
carry `shadow-lg` — the dialog content, the toast, and the command palette's
dialog wrapper. They are the conversion backlog. New work must not add shadows,
and these three should lose theirs.

### Named Rules

**The Hairline Depth Rule.** Nothing in the working surface casts a shadow. If a
surface needs to separate from what is behind it, rule it and lift its fill one
step. The moment something floats, the world is gone.

**The Two Strokes Rule.** There are exactly two stroke values: Hairline for every
border at rest, Hairline Strong for emphasis and hover. A third weight, a
gradient border, or a doubled rule is not available.

## Shapes

Corners are square everywhere. All three radius tokens are `0px` in the
`@theme inline` block, so the `rounded-sm` / `rounded-md` / `rounded-lg`
utilities still scattered through the inherited Radix primitives resolve to
nothing. This is enforced at the token rather than the component level so it
cannot drift back one file at a time — but the literal classes are drift all the
same, and a component that needs to be square should not be relying on a token to
neutralise a radius it asked for.

The form language is rectangles subdivided by rules. There is no card component
and no `--radius` above zero to build one with. Grouping is done by ruling a
region and butting its neighbours against it: the footer strip, the measurement
strip and the revision table are all the same move. The Radix primitives were
squared to match — the switch is a rectangular track with a rectangular thumb,
the slider is a 1px track with a 2×4 rectangular handle, the toggle group is a
ruled box whose selected item is filled rather than pill-shaped.

Round marks exist only where the mark itself is inherently round: the delta glyph
`△` that serves as both revision symbol and wordmark, and the radio dot in the
export dialog (`rounded-full`, the one radius in the codebase that is real).
Those are marks, not containers.

Box-drawing characters are the board's one structural flourish: a rule made of
the content's own material rather than of a border. There is currently exactly
one `.box-rule` in the product, at the top of the first band below the tool.

### Named Rules

**The Square Corner Rule.** Every container, control, surface and overlay has a
0px radius, set by the token and not by the component. If a new component wants a
radius, the answer is no. The only exception is a mark that is inherently round —
a glyph, a radio dot — never a box.

**The No Card Rule.** There is no card component and none may be added. Group
related information by ruling it and butting it against its neighbours. When
something needs a container, it becomes a labelled field.

**The Box-Drawing Rule.** Box-drawn chrome is spent sparingly and never inside
the working area. One usage exists. A second needs a reason better than "it
looked good", and a box-drawn frame around the diff itself is specifically
refused: the working area is for the answer.

## Components

### Buttons

- **Shape:** hard rectangle (0px), no shadow, `transition-colors` only, 2.5rem
  tall at the default size and `h-8`/`h-9` for the small and icon variants used
  in toolbars.
- **Solid (default):** Ink fill, Ground type, hovering to 90% opacity. The
  confirming action inside a dialog and the copy control beside the share link.
- **Outline:** Ground fill with a Hairline border, taking Hover Fill on hover.
  Clear, Cancel, Close.
- **Ghost:** type only, gaining Hover Fill on hover. Every icon control in the
  header, the pane headers, the toolbar and the revision table — which is most
  of the buttons in the product.
- **Focus:** a 2px Chrome ring with a 2px ground-coloured offset, on
  `focus-visible` only.

There is no filled-accent primary button anywhere in the product. The tool needs
no call to action, because it is already the first thing on the page.

### Inputs / Fields

- **Comparison pane:** a `.field-label` header strip with the Browse and Copy
  ghost controls flush right, hairlined and butted directly onto the textarea
  below it (`border-b-0` on the header, so the two share one rule). The textarea
  is Surface, monospace 0.875rem at 1.55 line-height, `0.75rem` padding,
  spellcheck off, no resize handle.
- **Focus:** a 2px Chrome ring drawn _inside_ the pane (`ring-inset`), so the
  hairline geometry does not shift.
- **Drag-over:** the pane's border turns Chrome and a full-cover monospace "Drop
  to load" overlay appears over the ground at 85%. Dropping is just another way
  to fill a pane; there is no separate upload surface.
- **Labelled field:** `.field-label` above a monospace value, `0.5rem 0.75rem`
  padding, hairlines on the shared edges. This is the only container in the
  system. It composes into the footer strip and the measurement strip by sharing
  edges rather than by gaining gaps.
- **Labelled field, prose variant:** the same `.field-label` caption over a sans
  body paragraph in Dim (0.875rem, relaxed leading, held to 42ch) instead of over
  a monospace value, with `1.5rem 1.25rem` padding rising to `2rem` at `sm`. This
  is the same pattern, not a second one — the caption is identical and the
  container is still made of shared edges. Only the value's voice changes,
  because these values are sentences rather than measurements.
- **Three-up field block:** three of the prose variant in a `md:grid-cols-3`
  grid, ruled `border-b` while stacked and `border-r` once side by side, so the
  run of rules always follows the reading direction and the last cell never
  carries a trailing rule. It appears once, as the terms band below the
  specification. Reach for it when three short checkable facts read faster as a
  row of fields than as a sentence containing the same facts; it is not a card
  grid and it must not grow a fill, a shadow or an icon.
- **Select:** the language picker is a native `<select>`, `h-8`, Hairline border,
  monospace 0.75rem, ground fill.
- **Toggle group:** a ruled box on Ground whose selected item is filled with
  Ground and set in Ink against the toolbar's Band; unselected items are Dim.
  There is no pill, no sliding indicator and no radius. Beyond selected and
  hover it has exactly one state: **disabled**, at 50% opacity with pointer
  events off. The view toggle uses it — Split is `disabled` below 48rem with a
  `title` of "Needs a wider window".
- **Switch / Slider:** a 2.25rem × 1.25rem ruled track whose thumb is a 0.875rem
  square, going Chrome when checked over a 15% Chrome track; a 1px track with a
  2×4 Chrome handle.

### Navigation

There is none, because there is one surface. The header is 3rem, sticky, ground
at 95% with a light backdrop blur and one hairline along the bottom. The
wordmark is the Chrome `△` glyph beside "diffit.tools" in monospace at 0.875rem
— no logo tile, and set in chrome rather than in the amber that tags revisions,
because here the glyph is a name and not a mark against a change (see the Amber
Rule). Only the theme toggle and a source link sit opposite it.

### The Revision Gutter (signature)

The mark the world exists to carry. Every row gets a `{spacing.gutter}` gutter on
its left; rows inside a change block carry a 2px amber rule down the entire run,
full strength on the block you are currently on (plus a 10% amber fill) and 45%
elsewhere. Unchanged rows keep the gutter's width with a transparent border, so
nothing shifts horizontally as you scroll. The delta tag (`△1`, `△2`, …) is
rendered on the run's first row only.

The gutter is `aria-hidden`: the change is already carried by the `+`/`-` marker,
the line numbers and the coloured text, and announcing it a fourth time would be
noise.

Beneath the viewer, **ChangeNav** states position as `△3 of 12` in tabular
monospace with the current index in amber, and two chevron buttons that wrap
modulo the block count and scroll the virtualizer to centre.

Recorded as drift: the delta tag inside the gutter is painted Chrome
(`text-signal` on the active block, `text-signal/60` elsewhere), which overrides
the amber that `.delta-tag` sets, while the gutter rule beside it and the counter
below it are amber. The same mark is therefore two colours in two places. This is
not the wordmark's documented boundary case — the gutter tag marks a change, so
it should be amber in both.

### Diff Rows

- **Split:** gutter, then two equal halves separated by a 1px divider, each with
  a right-aligned line-number column in Dim. A removed line's text is Removed, an
  added line's text is Added, and the row behind both is ordinary ground. The
  empty half opposite an insertion takes Wash at 40% — the only row-level fill in
  the system, and it marks absence, not change.
- **Unified:** one row, its text coloured by its own type, with both line-number
  columns and a 1rem `+`/`-`/space marker column.
- **Word level:** syntax colour and the word-diff mark are independent channels
  over the same characters. `mergeSpans` flattens them into one run list; they are
  never nested. Changed words take a 22% wash of the row's own ink on top of
  whatever colour the grammar assigned.
- **Collapsed gap:** a full-width button at exactly one row height, Wash at 50%,
  monospace 0.6875rem in Dim, a chevron and "N unchanged lines". It expands in
  place.
- **Syntax:** Shiki's `gruvbox-light-soft` and `gruvbox-dark-soft`, chosen
  because they are warm. A cool blue-black syntax theme on this ground reads as a
  bug rather than as highlighting. Documents past 200 kB are left unhighlighted.

### Overlays

Dialogs, the command palette and toasts sit on an 80% black overlay and animate
with `tw-animate-css` fade/zoom/slide at 200ms. Their radii resolve to zero
through the tokens. Two things in this layer are drift: the `shadow-lg` noted
under Elevation & Depth, and the destructive toast's close button, which is
styled with literal Tailwind reds (`text-red-300`, `hover:text-red-50`,
`focus:ring-red-400`, `ring-offset-red-600`) instead of the destructive tokens.
Those reds are cool and outside the palette entirely.

### Motion

`transition-colors` is the default and covers almost everything. The switch
animates transform and background colour together; the theme toggle crossfades
its two icons with a rotate and scale; overlays use the 200ms enter/exit above.
There is nothing else, and nothing autoplays.

### Named Rules

**The Unavailable-Not-Overridden Rule.** When the app will not honour a control,
disable the control and say why in a `title`. Do not leave it enabled and
quietly render something else. The view toggle below 48rem is the worked
example: Split is disabled and titled, not shown as selected while unified
renders. A control that displays one state and produces another is worse than one
that is plainly unavailable, and a disabled option sitting next to a selected one
explains itself without any explanatory copy.

**The One Decision Rule.** A responsive decision that changes what renders is
made once, at the page, and passed down as a prop. Components below it do not
re-read the store or re-run the media query to reach their own conclusion — that
is how the toolbar and the viewer came to disagree about the mode in the first
place. It is the same discipline as computing the diff once.

## Do's and Don'ts

### Do:

- **Do** colour changed lines by setting the text colour, and leave the row
  behind them on the ordinary ground.
- **Do** mark changed words with a 22% wash of that line's own ink, and nothing
  wider.
- **Do** carry every change on at least two channels: coloured text plus the
  `+`/`-` glyph plus the line numbers. Dark is a first-class condition, not a
  filter over the light one.
- **Do** reserve amber for revision marks — delta tags, the gutter rule, the
  active block.
- **Do** use chrome for frames, keys and focus, and desaturate rather than
  brighten when it needs to recede.
- **Do** bound every region with a full-bleed 1px Hairline, stepping to Hairline
  Strong only for hover and emphasis.
- **Do** convey depth with a rule plus a one-step fill lift from Ground to
  Surface.
- **Do** caption every value with `.field-label` and set the value in monospace
  beneath it — or in sans body, held to 42ch, when the value is a sentence
  rather than a measurement.
- **Do** disable a control the app will not honour, and name the reason in a
  `title`, rather than leaving it enabled and rendering something else.
- **Do** make a responsive decision that changes what renders once, at the page,
  and pass it down as a prop.
- **Do** keep the ground warm in both themes, and derive new surfaces from Ground
  or Surface.
- **Do** compute every displayed figure at render time.

### Don't:

- **Don't** fill a diff row with a colour wash. Nothing in this product is read
  through a tint.
- **Don't** add a sixth ink. Reach for a hairline, a label, a weight, or nothing.
- **Don't** use amber for anything that is not a revision, or chrome for anything
  that is not chrome.
- **Don't** use red or green outside the diff and the one measurement field that
  describes exactly those two quantities.
- **Don't** use pure black or pure white for a ground, a border, or type.
- **Don't** add a `box-shadow`, an elevation token, or a glow.
- **Don't** add a border radius. All three radius tokens are `0px`; only an
  inherently round mark (the `△` glyph, a radio dot) is exempt.
- **Don't** introduce a card component, or icon-tile feature cards. Group by
  ruling and butting; when something needs a container, make it a labelled field.
- **Don't** put box-drawn chrome inside the working area, or spend a second one
  without a reason. There is exactly one in the product.
- **Don't** put a grid, texture, gradient, illustration or blurred colour blob
  behind anything a person is reading.
- **Don't** set paragraph prose in monospace, or reach for it as atmosphere.
- **Don't** animate beyond `transition-colors` and the 200ms overlay enter/exit.
- **Don't** render a control that does nothing, a statistic that is not measured,
  or a claim the page cannot demonstrate.
- **Don't** let a control show one state while the app produces another. Below
  48rem the split toggle is disabled, not silently overridden.
- **Don't** reach into the live DOM for anything needing the whole diff. The
  viewer is virtualized; export and print go through `toStandaloneHtml`.
