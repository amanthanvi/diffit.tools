# diffit.tools

Compare two pieces of text and see exactly what changed.

Everything runs in your browser. There is no backend, no database, and no
account — the text you paste never leaves your machine.

**Live at [diffit.tools](https://diffit.tools)**

## Features

- **Live comparison** — the diff updates as you type; there is no compare step
- **Word-level highlighting** — a one-character edit tints one character, not
  the whole line
- **Split and unified views** — split pairs each deletion with its replacement
- **Syntax highlighting** — 20 languages via [Shiki](https://shiki.style),
  loaded on demand
- **Collapsed context** — unchanged regions collapse to `N unchanged lines` and
  expand in place
- **Handles large diffs** — rows are virtualized, so a 5,000-line comparison
  keeps a constant number of DOM nodes
- **Change navigation** — step through change blocks
- **Export** — unified `.patch` that `git apply` accepts, standalone HTML, or
  PDF
- **Share** — the whole comparison is compressed into the link; nothing is
  uploaded
- **History** — recent comparisons are kept in this browser, and can be
  restored, deleted individually, or cleared
- **Dark mode** — follows the system theme
- **No account, no analytics, no ads** — nothing is gated and nothing is tracked

## Getting started

Requires Node.js 22 (see `.nvmrc`) and pnpm 9.

```bash
git clone https://github.com/amanthanvi/diffit.tools.git
cd diffit.tools
pnpm install
pnpm dev            # http://localhost:3000
```

There are no environment variables to set. There is nothing to configure.

## Scripts

| Script              | What it does                                   |
| ------------------- | ---------------------------------------------- |
| `pnpm dev`          | Development server on port 3000                |
| `pnpm build`        | Static export to `out/`                        |
| `pnpm preview`      | Serve the built `out/` directory               |
| `pnpm test`         | Vitest unit tests over the logic layer         |
| `pnpm test:watch`   | The same, in watch mode                        |
| `pnpm typecheck`    | `tsc --noEmit`                                 |
| `pnpm lint`         | ESLint                                         |
| `pnpm format`       | Prettier, writing in place                     |
| `pnpm format:check` | Prettier, checking only — this is what CI runs |

## Self-hosting

The build is a folder of static files with no services behind it, so it runs on
any static host — GitHub Pages, Netlify, S3, nginx, a USB stick.

```bash
pnpm build       # emits out/
pnpm preview     # serve it locally to check
```

There is nothing to configure: no environment variables, no database, no API
keys. Copy `out/` wherever you want it.

## Layout

A single Next.js app. No monorepo, no workspaces, no packages.

```
src/
  app/          App Router: / and /diff, plus robots.txt and sitemap.xml
  components/
    diff/       The tool: panes, viewer, toolbar, dialogs, history
    ui/         Radix + Tailwind primitives
    layout/     Header and footer
    marketing/  Landing-page pieces
  hooks/
  lib/          Pure logic — this is where the tests point
  stores/       Zustand stores, persisted to localStorage
  styles/
```

The interesting code is in `src/lib`, and all of it is pure:

| Module              | Responsibility                                          |
| ------------------- | ------------------------------------------------------- |
| `diff-engine.ts`    | Line diff, hunk grouping, word-level segments, insights |
| `diff-rows.ts`      | Diff → rendered rows, gap collapsing, side pairing      |
| `diff-export.ts`    | Unified patch and standalone HTML                       |
| `spans.ts`          | Merges syntax tokens with word-diff segments            |
| `highlighter.ts`    | Shiki, loaded on demand                                 |
| `share-encoding.ts` | Compresses a comparison into a URL                      |
| `hotkeys.ts`        | Keyboard shortcut matching                              |

## Tech stack

Next.js 16 (App Router, `output: "export"`) · React 19 · TypeScript ·
Tailwind CSS 4 · Radix UI · Zustand · Shiki · TanStack Virtual · Vitest

Deployed as a static site on Vercel.

## Storage

Two `localStorage` keys, both written only by this site:

- `diff-storage` — the current comparison, language and view mode
- `recent-diffs-storage` — recent comparisons, capped at 50

Clearing site data removes both. The history panel's **Clear all** removes the
second.

## Contributing

Pull requests are welcome. Run the gate before opening one:

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

That is exactly what CI runs. If it passes locally, it passes there.

## License

MIT — the most permissive common licence, chosen on purpose. Read it, fork it,
host it, sell a service around it. No attribution beyond the licence text is
required.
