# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

diffit.tools is a client-side text/code diff comparison tool built with Next.js 14 in a Turborepo monorepo. All processing happens in the browser — no backend, no database, no authentication. Uses the `diff` npm package (Myers algorithm) for accurate text comparison.

**Live at:** https://diffit.tools

## Development Commands

```bash
pnpm install          # Install dependencies
pnpm dev              # Start dev server (localhost:3000)
pnpm build            # Build all packages + web app
pnpm build --filter=web  # Build web app only
pnpm lint             # ESLint
pnpm typecheck        # TypeScript strict check
```

## Architecture

### Monorepo (Turborepo + pnpm workspaces)

```
apps/web              # Next.js 14 App Router — the only app
packages/ui           # Radix UI + Tailwind component library (tsup)
packages/types        # Shared Zod schemas + TypeScript types (tsup)
packages/diff-engine  # JS diff stub (Rust WASM planned)
packages/config       # Shared ESLint/TS configs
```

**Not in workspace** (preserved for future backend):
- `packages/api` — tRPC router (excluded from pnpm-workspace.yaml)
- `packages/db` — Prisma schema (excluded; postinstall needs DATABASE_URL)

### Key Patterns

- **No SSR for pages with framer-motion**: Page files (`app/page.tsx`, `app/diff/page.tsx`) are thin server components that use `next/dynamic({ ssr: false })` to load client content. framer-motion accesses `document` at module init — must never run server-side.
- **UI package barrel exports**: `packages/ui/src/index.ts` exports everything. Use `import type` (not `import`) for type-only imports from framer-motion or browser APIs to avoid poisoning the server bundle.
- **`output: "standalone"`**: Next.js builds a standalone Node.js server. The `postbuild` script copies `public/` and `.next/static/` into the standalone directory.
- **Diff algorithm**: `apps/web/src/hooks/use-diff-engine.ts` uses `diffLines()` from the `diff` package (Myers LCS). Case-insensitive mode pre-processes inputs and maps back to original content.

### Data Storage

All client-side via localStorage + Zustand:
- `diffit:recentDiffs` — recent diff history
- `diffit:preferences` — theme, view mode
- `diffit:diffStore` — current diff state

## Deployment (Railway)

Deployed on Railway via GitHub integration (auto-deploys on push to `main`).

**Config:** `railway.toml` at project root
**DNS:** Cloudflare DNS-only (gray cloud) → Railway

```bash
railway status        # Check deployment
railway logs          # View runtime logs
railway logs --build  # View build logs
railway variables     # List env vars
```

**Environment variables (Railway):**
- `NODE_ENV=production`
- `PORT=3000`
- `HOSTNAME=0.0.0.0` (required — Next.js standalone must bind all interfaces)

**No other env vars needed.** No database, no API keys, no secrets.

## SSR Safety Rules

These cause `document is not defined` crashes during build or at runtime:

1. **Never** `import { X } from 'framer-motion'` in a file that could be server-rendered. Use `import type` for types, or ensure the file is only loaded via `ssr: false` dynamic import.
2. **Never** instantiate classes that access `document` at module scope. Guard with `typeof document !== 'undefined'` in constructors.
3. **Never** add `export const dynamic = 'force-dynamic'` to the root layout — it prevents static prerendering of all pages. Use `ssr: false` dynamic imports on individual pages instead.

## Build Notes

- `typescript.ignoreBuildErrors: false` — all type errors are real blockers
- `eslint.ignoreDuringBuilds: true` — pre-existing import ordering issues (TODO: fix)
- `@types/minimatch@6.0.0` is a stub package that breaks DTS builds. Explicit `"types"` arrays in tsconfig.json files prevent auto-discovery: `["node"]` for types/ui packages, `["node", "react", "react-dom"]` for web app.
- UI package uses tsup (CJS + ESM + DTS). The `onSuccess` hook copies `globals.css` to dist.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `document is not defined` at build | Check SSR Safety Rules above |
| UI build fails `Could not resolve "react-window"` | A component imports the old `enhanced-diff-viewer.tsx` instead of `enhanced-diff-viewer-simple.tsx` |
| Type errors from `@types/minimatch` | Add explicit `"types"` array to the package's tsconfig.json |
| Railway deploy fails | Check `railway logs --build` for the failing package |
| Pages show blank | Expected — content loads client-side via `ssr: false` dynamic imports |
