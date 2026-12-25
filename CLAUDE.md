# CLAUDE.md

diffit is a text comparison tool at https://diffit.tools. It is one static page:
real HTML in `index.html`, plain TypeScript, and CodeMirror 6. There is no
framework, server or environment variable. `README.md` has the commands and the
folder layout, `PRODUCT.md` the intent, `DESIGN.md` the look.

## Before you finish

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm e2e
```

`pnpm e2e` reuses a preview server on port 4173 if one is running, and that
server shows the last `pnpm build`. Rebuild first, or stop it.

## How it works

1. `src/diff/compare.ts` turns two texts into `Block`s of changed lines. It has
   no DOM, so it also runs in a worker.
2. `DiffView` (`src/editor/diff-view.ts`) owns both editors and the current
   comparison. Every edit goes through its `dispatch`.
3. Short texts are compared inside the keystroke, and the edit and its new
   highlights reach the screen as one update. Longer ones go to a worker
   (`comparer.ts`), and the old highlights move along until the answer is in.
4. `src/main.ts` connects everything else.

## Things that break quietly

After changing anything in `src/editor`, `e2e/random.spec.ts` is the test to
trust. It edits at random and checks the page after every step. For anything that
keeps, saves or deletes the user's text, it is `e2e/random-history.spec.ts`, which
does the same with links, Back, reloads and a second tab. Try other seeds:
`SEEDS=5,6,7 pnpm e2e random`.

- **Alignment.** Both editors sit in one scrolling element, and spacers
  (`align.ts`) make up for lines the other side lacks. Anything that changes the
  width of the text after it was measured puts wrapped lines out of step. That is
  why the change map and the line numbers reserve their space. CodeMirror only
  measures lines that are in the page and estimates the rest, so `align.ts`
  settles the rest first and never trusts an estimate for a line on screen.
- **Old comparisons.** While a long text is being compared, the last comparison is
  still on screen and its line numbers fit the old text. `Shown` carries the texts
  it was made from. Look lines up there, never in the editor.
- **Layout cost.** `.scroller` has `contain: strict` and the change map is out of
  flow. Without either, every scroll frame lays out both editors several times.
- **Large pastes.** Both panes must stretch to the height of the taller one. If
  one is out of view when text arrives, CodeMirror renders the whole document.
- **Patches compare again.** `toPatch` does not use the comparison on screen. A
  patch must contain what the view ignores, and git counts lines differently
  from an editor.
- **No network.** The content security policy in `vite.config.ts` allows no
  connections. A feature that needs `fetch` breaks the promise the product makes.
- **Links.** Shared text goes after the `#`, never in the query. Old `?data=`
  links must keep opening.
- **Line endings.** Editors hold `\n` only. What a file used is kept with its name
  in the editor's state (`source.ts`), so that undo restores it, and is put back
  when a patch is written.
- **What a tab remembers.** `tab.ts` keeps the text through reloads, Back and
  Forward, apart from the list of recent comparisons, which the user can empty or
  turn off. A duplicated tab starts with the same session, so nothing may be saved
  before `claimed` says that no other tab is working on the same comparison. Any
  write can be cut off by the page closing. That is why `isWaiting` stays on until
  a save is done, and why what is older than `emptiedAt` never counts as saved. A
  save names the versions it came from (`cameFrom`). If the list has another one,
  the text becomes a comparison of its own, so nothing unseen is ever replaced.
- **Links and later versions.** An address with a link shows the text of the link,
  even if that comparison has changed since. Then the two are separate.
- **WebKit's history.** After an old `?data=` link, a second click on Back stays
  where it is in WebKit. A page without any of this code does the same.
- **Undo.** Each editor has its own. Anything that changes both texts at once goes
  through one call of `DiffView.replace`, which ties the two halves together.

## Deployment

Vercel builds `main` and serves `dist/`. `vercel.json` holds the headers. The
project's Bot Filter answers `curl` with a 429 challenge, so check the live site
in a browser.
