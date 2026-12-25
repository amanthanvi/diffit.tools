# diffit

Compare two texts in the browser: [diffit.tools](https://diffit.tools)

Paste the original, paste the changed version, and read the difference. Both
sides stay editable, and the difference updates as you type.

- Side by side or inline, with the changed words marked inside each line.
- Matching lines stay level, also when one side wraps or has more lines.
- Long unchanged stretches are hidden until you open them.
- Spaces and tabs become visible where they are the difference.
- Move single changes from one side to the other.
- Ignore whitespace or case.
- Export a patch that `git apply` accepts, an HTML file, or a PDF.
- Syntax colours for 23 languages, picked from the file name.
- Works offline after the first visit.

## Privacy

The comparison runs on your device. There is no server code, account or
analytics. The page's content security policy also forbids its scripts to make
requests, and the browser enforces that.

A shared link holds both texts after the `#`, which browsers do not send to the
server. Recent comparisons are stored in the browser's own database, and the
Recent menu can delete them or turn them off. Apart from that list, a tab remembers
what it shows, and what its Back button leads to, until it is closed.

## Development

You need Node.js 22.12 or later and pnpm.

```bash
pnpm install
pnpm dev
```

| Command          | What it does                                         |
| ---------------- | ---------------------------------------------------- |
| `pnpm build`     | Builds the site into `dist/`, for any static host    |
| `pnpm test`      | Runs the unit tests                                  |
| `pnpm e2e`       | Builds the site and tests it in Chromium             |
| `pnpm typecheck` | Checks the types                                     |
| `pnpm lint`      | Checks code and formatting. `pnpm format` fixes them |

Run `pnpm exec playwright install chromium` once before `pnpm e2e`.

## Layout

| Path          | Contents                                                      |
| ------------- | ------------------------------------------------------------- |
| `index.html`  | The page. All of its markup is here                           |
| `src/main.ts` | Connects the page to the editors, storage and exports         |
| `src/diff/`   | The comparison itself, and the patch and HTML writers. No DOM |
| `src/editor/` | Two CodeMirror editors that behave as one view                |
| `src/app/`    | Files, links, settings and recent comparisons                 |
| `e2e/`        | Browser tests                                                 |

## License

[MIT](LICENSE)
