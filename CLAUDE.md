# CLAUDE.md

Guidance for Claude Code (claude.ai/code) working in this repository.

## Project overview

diffit.tools is a client-side text diff tool. A single Next.js 16 app, statically
exported, deployed on Vercel. No backend, no database, no authentication, no
environment variables. Everything happens in the browser.

Uses the `diff` npm package (Myers) for line and word comparison.

**Live at:** https://diffit.tools

## Commands

```bash
pnpm install
pnpm dev            # localhost:3000
pnpm build          # static export to out/
pnpm preview        # serve the built out/
pnpm test           # vitest
pnpm typecheck      # tsc --noEmit
pnpm lint           # eslint
pnpm format:check   # prettier --check (CI runs this, not `format`)
```

The full gate, which is what CI runs:

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

## Architecture

A single app at the repo root. No monorepo, no workspaces, no `packages/`.

```
src/app          App Router: / and /diff, plus robots.txt and sitemap.xml
src/components   diff/ (the tool), ui/ (Radix + Tailwind), layout/, marketing/
src/hooks
src/lib          Pure logic — where the tests mostly live
src/stores       Zustand + persist
src/styles
```

### Where the logic lives

`src/lib` is pure and framework-free by design, so it can be unit-tested without
a DOM. Put computation there, not in components.

- `diff-engine.ts` — `computeDiff()` returns the complete line list, hunks that
  index into it, EOF-newline state, and insights.
- `diff-rows.ts` — turns a `DiffResult` into rendered rows. Collapses the gaps
  between hunks; `pairSides` zips deletions with their replacements for the
  split view.
- `diff-export.ts` — unified patch and standalone HTML.
- `spans.ts` — merges syntax tokens with word-diff segments.
- `highlighter.ts` — Shiki, loaded on demand.
- `share-encoding.ts`, `hotkeys.ts`, `read-file.ts`, `print-html.ts`.

### Key invariants

**The diff is computed once, in `diff-content.tsx`, and passed down.** Do not
recompute it in a child. Export, share and the viewer must agree about what the
diff is; they did not, once, and every export format serialised the raw inputs
instead of the diff.

**The textareas bind directly to `diff-store`.** There is no local mirror. A
local mirror previously broke persistence, undo, and the history cap all at
once.

**The diff viewer is virtualized.** Only the rows near the viewport exist in the
DOM. Anything that needs the whole diff — printing above all — must go through
`toStandaloneHtml`, not the live DOM.

**Syntax colour and word-diff tint compose, they do not nest.** They describe
overlapping spans of the same line. `mergeSpans` flattens them into one run
list; do not try to nest elements.

### Storage

- `diff-storage` — current comparison, language, view mode, current history id
- `recent-diffs-storage` — recent comparisons, capped at 50

Undo history is deliberately _not_ persisted; `onRehydrateStorage` reseeds it
from the restored content, or the first undo after a reload jumps to blank.

## SSR safety

The app is statically exported, so every page is prerendered on the server.

1. Never read `document`, `window` or `localStorage` during render or at module
   scope.
2. Anything driven by `localStorage` must wait for `useHydrated()` before
   rendering, or the first client paint disagrees with the server HTML.
3. Never add `export const dynamic = 'force-dynamic'` to the root layout — it
   disables prerendering everywhere. Both pages previously used
   `next/dynamic({ ssr: false })`, which shipped 6,917 bytes of empty HTML to
   crawlers. Do not reintroduce it.

## Build notes

- `typescript.ignoreBuildErrors: false` and `eslint.ignoreDuringBuilds: false` —
  type and lint errors are real blockers. Keep them that way.
- React 19's compiler lint rules are on. `set-state-in-effect` in particular
  catches real bugs; prefer `useSyncExternalStore` or an event handler over
  reaching for a suppression.
- Watch for deprecated `@types/*` stub packages (`@types/lz-string`,
  `@types/minimatch`). They break builds, and the real package ships its own
  types.
- Shiki grammars use static import specifiers in `highlighter.ts` so the bundler
  can split them. A computed `import()` defeats that, and importing
  `shiki/langs` pulls a map of ~200 lazy imports.

## Deployment

Vercel, from GitHub, on push to `main`. Static output in `out/`. Config is
`vercel.json` (headers only). Nothing else to configure — no env vars, no
secrets, no database.
