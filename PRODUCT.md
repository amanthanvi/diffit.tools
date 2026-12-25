# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers first, and never only developers. The others are writers comparing
drafts, people checking a contract revision and staff comparing exported
settings. Nobody should have to know what a hunk or a patch is to read the
result. Those words appear only where someone went looking for them.

## Product Purpose

Show exactly what differs between two texts, at once, without an account and
without the text leaving the browser.

Someone arrives in the middle of other work, usually with a text on the
clipboard. Success is pasting twice, reading the answer and leaving.

## Positioning

It is fast, private and well made, and it shows this instead of saying it. There
is no landing page, feature list or comparison with other tools. The one line
about privacy is there because people need to know it before they paste.

## Operating Context

Often a work computer where installing something is not an option. Often one of
several tabs, so each tab has its own comparison. Light and dark are both in
real use.

## Capabilities and Constraints

- The input and the result are the same thing: two editors that show their
  differences. There is no compare button and no separate output.
- Pasting twice needs no clicks. The first paste moves on to the other side, and
  the second shows the first change.
- Syntax colours turn on only when the file name, VS Code or the text itself
  makes the language certain. Plain text is not a lesser case.
- Ignore options start off on every visit, and the page says when they hide
  something.
- One static page with no server code, environment variables or outgoing
  connections.
- Files up to 50 MB. Comparisons with 120,000 lines on each side stay usable.

## Brand Commitments

The site is diffit.tools and the page calls itself diffit. The mark is a plus
above a minus. The licence is MIT.

Undecided: the repository is private, so the site does not call itself open
source or link to the code.

## Evidence on Hand

None beyond the product: no customers, testimonials or usage figures. An earlier
version invented some. Do not add any.

## Product Principles

1. The answer before the app. Space for controls is space taken from the text.
2. Never hide a difference without saying so.
3. Never change the text without being asked, not even its number formats.
4. Prefer what the browser and the editor already do well.
5. Every visible control does something.

## Accessibility & Inclusion

Colour is never the only sign of a change: lines carry `+` and `−`, and changed
text has insertion and deletion semantics. Everything works from the keyboard.
Text meets WCAG AA contrast in both themes, which the browser tests check.
