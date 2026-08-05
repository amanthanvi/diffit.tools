# diffit.tools

A browser-based text diff. Paste, type, or drop two files to compare them.

[Open diffit.tools](https://diffit.tools)

Diffit runs as a static app. Your text stays in the browser instead of being
sent to a server. The app has no account system, analytics, or advertising.

## What it does

- Updates the comparison as you type, with split and unified views.
- Highlights edits within a line, down to a single character.
- Collapses unchanged sections and lets you move between change blocks.
- Highlights 20 languages with Shiki. Language support loads only after you
  select one.
- Virtualizes diff rows so large comparisons do not create a matching number of
  DOM nodes.
- Exports unified patches, standalone HTML, and PDF. Tests cover `git apply` and
  files with missing final newlines.
- Stores shared comparisons in the URL itself. Links larger than 8 kB are
  rejected instead of being uploaded.
- Keeps up to 50 recent comparisons in local storage. You can restore or delete
  them from the history panel.
- Follows your system theme and includes a manual light or dark mode switch.

The app does not impose a paste limit. Browser memory is the practical limit.

## Getting started

Use Node.js 22.23.2 and pnpm 9.15.0. Both versions are pinned in the repository.

```bash
git clone https://github.com/amanthanvi/diffit.tools.git
cd diffit.tools
pnpm install
pnpm dev
```

The development server starts at `http://localhost:3000`. No environment
variables are required.

## Scripts

| Script              | Purpose                                 |
| ------------------- | --------------------------------------- |
| `pnpm dev`          | Start the development server            |
| `pnpm build`        | Build the static site in `out/`         |
| `pnpm preview`      | Serve the contents of `out/`            |
| `pnpm test`         | Run the Vitest suite                    |
| `pnpm test:watch`   | Run Vitest in watch mode                |
| `pnpm typecheck`    | Run TypeScript without emitting files   |
| `pnpm lint`         | Run ESLint                              |
| `pnpm format`       | Format files with Prettier              |
| `pnpm format:check` | Check formatting without changing files |

## Build and hosting

`pnpm build` writes a static site to `out/`. Serve that directory from any
static host. The build does not need a database, API keys, or runtime services.

```bash
pnpm build
pnpm preview
```

The public site is deployed on Vercel from the `main` branch.

## Project layout

```text
src/
  app/          Routes, metadata, robots.txt, and sitemap.xml
  components/
    diff/       Editor panes, viewer, toolbar, dialogs, and history
    ui/         Radix and Tailwind primitives
    layout/     Shared page chrome
  hooks/        Browser and interaction hooks
  lib/          Diff, export, sharing, and syntax logic
  stores/       Zustand stores persisted to local storage
  styles/       Global styles and design tokens
```

The main logic is in `src/lib`:

| Module              | Responsibility                                        |
| ------------------- | ----------------------------------------------------- |
| `diff-engine.ts`    | Line diffs, hunks, inline segments, and insights      |
| `diff-rows.ts`      | Rendered rows, collapsed gaps, and split-view pairing |
| `diff-export.ts`    | Unified patches and standalone HTML                   |
| `spans.ts`          | Syntax tokens combined with inline diff segments      |
| `highlighter.ts`    | Shiki languages and themes loaded on demand           |
| `share-encoding.ts` | URL compression and size limits                       |
| `hotkeys.ts`        | Keyboard shortcut matching                            |

## Tech stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Radix UI, Zustand, Shiki,
TanStack Virtual, and Vitest.

## Browser storage

Diffit writes two local storage keys:

- `diff-storage` contains the current comparison, language, and view mode.
- `recent-diffs-storage` contains up to 50 recent comparisons.

Clearing site data removes both. The history panel's `Clear all` action removes
the recent comparisons.

## Contributing

Run the same checks as CI before opening a pull request:

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

## License

Released under the [MIT License](LICENSE).
