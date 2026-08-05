import type { SyntaxToken } from './spans';

/**
 * The languages offered in the picker.
 *
 * Hand-picked rather than taken from Shiki's `bundledLanguages`, which is a map
 * of ~200 lazy imports — every one becomes its own chunk at build time, for
 * grammars nobody will pick.
 */
export const LANGUAGES = [
  { id: 'text', label: 'Plain text' },
  { id: 'bash', label: 'Shell' },
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++' },
  { id: 'csharp', label: 'C#' },
  { id: 'css', label: 'CSS' },
  { id: 'go', label: 'Go' },
  { id: 'html', label: 'HTML' },
  { id: 'java', label: 'Java' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'json', label: 'JSON' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'php', label: 'PHP' },
  { id: 'python', label: 'Python' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'rust', label: 'Rust' },
  { id: 'sql', label: 'SQL' },
  { id: 'tsx', label: 'TSX / JSX' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'xml', label: 'XML' },
  { id: 'yaml', label: 'YAML' },
] as const;

export type LanguageId = (typeof LANGUAGES)[number]['id'];

/**
 * Static specifiers, so the bundler can see each grammar and split it into its
 * own chunk. A computed `import(\`@shikijs/langs/${id}\`)` would defeat that.
 */
const GRAMMARS: Record<Exclude<LanguageId, 'text'>, () => Promise<unknown>> = {
  bash: () => import('@shikijs/langs/bash'),
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  csharp: () => import('@shikijs/langs/csharp'),
  css: () => import('@shikijs/langs/css'),
  go: () => import('@shikijs/langs/go'),
  html: () => import('@shikijs/langs/html'),
  java: () => import('@shikijs/langs/java'),
  javascript: () => import('@shikijs/langs/javascript'),
  json: () => import('@shikijs/langs/json'),
  markdown: () => import('@shikijs/langs/markdown'),
  php: () => import('@shikijs/langs/php'),
  python: () => import('@shikijs/langs/python'),
  ruby: () => import('@shikijs/langs/ruby'),
  rust: () => import('@shikijs/langs/rust'),
  sql: () => import('@shikijs/langs/sql'),
  tsx: () => import('@shikijs/langs/tsx'),
  typescript: () => import('@shikijs/langs/typescript'),
  xml: () => import('@shikijs/langs/xml'),
  yaml: () => import('@shikijs/langs/yaml'),
};

/*
 * Gruvbox rather than GitHub. The visual world is warm charcoal and parchment;
 * GitHub's themes are a cool blue-black, and syntax colour that disagrees with
 * the surface it sits on reads as a bug rather than as highlighting.
 */
const THEMES = {
  light: () => import('@shikijs/themes/gruvbox-light-soft'),
  dark: () => import('@shikijs/themes/gruvbox-dark-soft'),
};

export type ThemeName = keyof typeof THEMES;

/** Documents past this size are left unhighlighted rather than freezing the tab. */
export const MAX_HIGHLIGHT_BYTES = 200_000;

export function isHighlightable(language: string, ...documents: string[]): boolean {
  if (language === 'text' || !(language in GRAMMARS)) return false;
  return documents.every((doc) => doc.length <= MAX_HIGHLIGHT_BYTES);
}

type Core = Awaited<ReturnType<typeof createCore>>;

async function createCore() {
  // Imported here, not at module scope, so nothing Shiki-related is in the
  // initial bundle for the many users who never pick a language.
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
  ]);

  return createHighlighterCore({
    themes: [],
    langs: [],
    // The JavaScript engine uses native RegExp. The Oniguruma alternative
    // would inline ~600 KB of base64 WASM.
    engine: createJavaScriptRegexEngine(),
  });
}

let corePromise: Promise<Core> | null = null;
const loading = new Map<string, Promise<void>>();

function once(key: string, load: () => Promise<void>): Promise<void> {
  let pending = loading.get(key);
  if (!pending) {
    pending = load();
    loading.set(key, pending);
  }
  return pending;
}

/**
 * Tokenise a whole document, returning one token array per line.
 *
 * Whole-document tokenisation is the point: block comments, template literals
 * and heredocs span lines, and highlighting line by line gets all of them
 * wrong. The diff is then attached to these tokens by line number rather than
 * the other way round.
 */
export async function highlightDocument(
  code: string,
  language: string,
  theme: ThemeName
): Promise<SyntaxToken[][]> {
  if (!isHighlightable(language, code)) return [];

  corePromise ??= createCore();
  const core = await corePromise;

  const lang = language as Exclude<LanguageId, 'text'>;
  await Promise.all([
    once(`lang:${lang}`, async () => {
      await core.loadLanguage((await GRAMMARS[lang]()) as never);
    }),
    once(`theme:${theme}`, async () => {
      await core.loadTheme((await THEMES[theme]()) as never);
    }),
  ]);

  const themeName = theme === 'dark' ? 'gruvbox-dark-soft' : 'gruvbox-light-soft';
  const { tokens } = core.codeToTokens(code, { lang, theme: themeName });

  return tokens.map((line) =>
    line.map((token) => ({ content: token.content, color: token.color }))
  );
}
