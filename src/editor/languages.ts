import { StreamLanguage, type StreamParser } from '@codemirror/language';
import type { Extension } from '@codemirror/state';

interface Language {
  id: string;
  label: string;
  /** File extensions, and whole names for files that have none. */
  files: string[];
  load: () => Promise<Extension>;
}

const legacy = async (parser: Promise<StreamParser<unknown>>): Promise<Extension> =>
  StreamLanguage.define(await parser);

const javascript = (options: { jsx?: boolean; typescript?: boolean }) => () =>
  import('@codemirror/lang-javascript').then((m) => m.javascript(options));

/** Each `import()` is written out so the bundler can give it a file of its own. */
export const LANGUAGES: Language[] = [
  {
    id: 'c',
    label: 'C and C++',
    files: ['c', 'h', 'cc', 'cpp', 'cxx', 'hpp'],
    load: () => import('@codemirror/lang-cpp').then((m) => m.cpp()),
  },
  {
    id: 'csharp',
    label: 'C#',
    files: ['cs'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/clike').then((m) => m.csharp)),
  },
  {
    id: 'css',
    label: 'CSS',
    files: ['css', 'scss', 'less'],
    load: () => import('@codemirror/lang-css').then((m) => m.css()),
  },
  {
    id: 'dockerfile',
    label: 'Dockerfile',
    files: ['dockerfile'],
    load: () =>
      legacy(import('@codemirror/legacy-modes/mode/dockerfile').then((m) => m.dockerFile)),
  },
  {
    id: 'go',
    label: 'Go',
    files: ['go'],
    load: () => import('@codemirror/lang-go').then((m) => m.go()),
  },
  {
    id: 'html',
    label: 'HTML',
    files: ['html', 'htm', 'vue', 'svelte'],
    load: () => import('@codemirror/lang-html').then((m) => m.html()),
  },
  {
    id: 'java',
    label: 'Java',
    files: ['java'],
    load: () => import('@codemirror/lang-java').then((m) => m.java()),
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    files: ['js', 'mjs', 'cjs', 'jsx'],
    load: javascript({ jsx: true }),
  },
  {
    id: 'json',
    label: 'JSON',
    files: ['json', 'jsonc', 'webmanifest'],
    load: () => import('@codemirror/lang-json').then((m) => m.json()),
  },
  {
    id: 'kotlin',
    label: 'Kotlin',
    files: ['kt', 'kts'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/clike').then((m) => m.kotlin)),
  },
  {
    id: 'markdown',
    label: 'Markdown',
    files: ['md', 'markdown', 'mdx'],
    load: () => import('@codemirror/lang-markdown').then((m) => m.markdown()),
  },
  {
    id: 'php',
    label: 'PHP',
    files: ['php'],
    load: () => import('@codemirror/lang-php').then((m) => m.php()),
  },
  {
    id: 'python',
    label: 'Python',
    files: ['py', 'pyi'],
    load: () => import('@codemirror/lang-python').then((m) => m.python()),
  },
  {
    id: 'ruby',
    label: 'Ruby',
    files: ['rb', 'gemfile', 'rakefile'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/ruby').then((m) => m.ruby)),
  },
  {
    id: 'rust',
    label: 'Rust',
    files: ['rs'],
    load: () => import('@codemirror/lang-rust').then((m) => m.rust()),
  },
  {
    id: 'bash',
    label: 'Shell',
    files: ['sh', 'bash', 'zsh', 'env'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/shell').then((m) => m.shell)),
  },
  {
    id: 'sql',
    label: 'SQL',
    files: ['sql'],
    load: () => import('@codemirror/lang-sql').then((m) => m.sql()),
  },
  {
    id: 'swift',
    label: 'Swift',
    files: ['swift'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/swift').then((m) => m.swift)),
  },
  {
    id: 'toml',
    label: 'TOML',
    files: ['toml'],
    load: () => legacy(import('@codemirror/legacy-modes/mode/toml').then((m) => m.toml)),
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    files: ['ts', 'mts', 'cts'],
    load: javascript({ typescript: true }),
  },
  {
    id: 'tsx',
    label: 'TypeScript JSX',
    files: ['tsx'],
    load: javascript({ jsx: true, typescript: true }),
  },
  {
    id: 'xml',
    label: 'XML',
    files: ['xml', 'svg', 'plist', 'csproj'],
    load: () => import('@codemirror/lang-xml').then((m) => m.xml()),
  },
  {
    id: 'yaml',
    label: 'YAML',
    files: ['yaml', 'yml'],
    load: () => import('@codemirror/lang-yaml').then((m) => m.yaml()),
  },
];

export const findLanguage = (id: string) => LANGUAGES.find((language) => language.id === id);

export function languageOfFile(name: string): string | undefined {
  const key =
    name
      .toLowerCase()
      .split(/[\\/.]/)
      .pop() ?? '';
  return LANGUAGES.find((language) => language.files.includes(key))?.id;
}

/** Names that differ from ours: VS Code's clipboard ids and old share links. */
const ALIASES: Record<string, string> = {
  cpp: 'c',
  jsonc: 'json',
  javascriptreact: 'javascript',
  scss: 'css',
  less: 'css',
  shellscript: 'bash',
  typescriptreact: 'tsx',
};

export function languageOfId(id: string): string | undefined {
  return findLanguage(ALIASES[id] ?? id)?.id;
}
