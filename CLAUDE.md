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

- **Alignment.** Both editors sit in one scrolling element, and spacers
  (`align.ts`) make up for lines the other side lacks. Anything that changes the
  width of the text after it was measured puts wrapped lines out of step. That is
  why the change map and the line numbers reserve their space.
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
- **Line endings.** Editors hold `\n` only. What a file used is kept in
  `sources` in `main.ts` and put back when a patch is written.

## Deployment

Vercel builds `main` and serves `dist/`. `vercel.json` holds the headers. The
project's Bot Filter answers `curl` with a 429 challenge, so check the live site
in a browser.
