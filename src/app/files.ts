/** Reading files the way a comparison needs them. Nothing here uses the network. */

export const LINE_ENDINGS = ['LF', 'CRLF', 'mixed'] as const;
export type LineEnding = (typeof LINE_ENDINGS)[number];

export const ENCODINGS = [
  'UTF-8',
  'UTF-8 with BOM',
  'UTF-16 LE',
  'UTF-16 BE',
  'Windows-1252',
] as const;
export type Encoding = (typeof ENCODINGS)[number];

/** What is known about a text besides its characters. Nothing, if it was pasted. */
export interface Source {
  name?: string;
  lineEnding?: LineEnding;
  encoding?: Encoding;
}

export interface TextFile {
  /** Always separated by "\n". `source` says what the file used. */
  text: string;
  source: Required<Source>;
}

export const LARGEST_FILE = 50 * 1024 * 1024;

export class UnreadableFile extends Error {}

export async function readTextFile(file: File): Promise<TextFile> {
  if (file.size > LARGEST_FILE)
    throw new UnreadableFile(`${file.name} is larger than 50 MB. Try comparing part of it.`);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    // Browsers report a dropped folder as a file that fails to read.
    throw new UnreadableFile(`${file.name} could not be read. Folders can't be compared.`);
  }
  const decoded = decodeText(bytes);
  if (!decoded) throw new UnreadableFile(`${file.name} is not a text file.`);
  const { text, lineEnding } = normalizeLineEndings(decoded.text);
  return { text, source: { name: file.name, lineEnding, encoding: decoded.encoding } };
}

/** Returns null for data that is not text. */
export function decodeText(bytes: Uint8Array): { text: string; encoding: Encoding } | null {
  // TextDecoder drops the byte order mark (BOM) that some files start with.
  const decode = (label: string, encoding: Encoding) => ({
    text: new TextDecoder(label, { fatal: label === 'utf-8' }).decode(bytes),
    encoding,
  });
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le', 'UTF-16 LE');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be', 'UTF-16 BE');
  if (bytes.subarray(0, 8000).includes(0)) return null;
  // A short PDF can go without the zero bytes that give other binary files away.
  if (String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-') return null;
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try {
    return decode('utf-8', hasBom ? 'UTF-8 with BOM' : 'UTF-8');
  } catch {
    return decode('windows-1252', 'Windows-1252');
  }
}

export function normalizeLineEndings(raw: string): { text: string; lineEnding: LineEnding } {
  const text = raw.replace(/\r\n?/g, '\n');
  const crlf = raw.length - raw.replaceAll('\r\n', '\n').length;
  if (crlf === 0) return { text, lineEnding: raw.includes('\r') ? 'mixed' : 'LF' };
  const newlines = text.length - text.replaceAll('\n', '').length;
  return { text, lineEnding: crlf === newlines ? 'CRLF' : 'mixed' };
}

/** How two files differ apart from their text, in words. */
export function sourceDifferences(a: Source, b: Source): string[] {
  const differs = (key: 'encoding' | 'lineEnding') =>
    a[key] !== undefined && b[key] !== undefined && a[key] !== b[key];
  return [
    ...(differs('encoding') ? ['the encoding'] : []),
    ...(differs('lineEnding') ? ['the line endings'] : []),
  ];
}

/**
 * The exact contents of two files, as far as a patch needs them. A side that was
 * pasted is taken to be like the other. Throws if git could not use the result.
 */
export function rawTexts(
  texts: Record<'a' | 'b', string>,
  sources: Record<'a' | 'b', Source>,
): Record<'a' | 'b', string> {
  for (const { name, lineEnding, encoding } of [sources.a, sources.b]) {
    if (lineEnding === 'mixed')
      throw new UnreadableFile(`${name} mixes line endings, so git would reject a patch for it.`);
    if (encoding && !encoding.startsWith('UTF-8'))
      throw new UnreadableFile(`${name} is not UTF-8, so git would reject a patch for it.`);
  }
  const raw = (own: 'a' | 'b', other: 'a' | 'b') => {
    const { lineEnding, encoding } = { ...sources[other], ...withoutGaps(sources[own]) };
    const text = lineEnding === 'CRLF' ? texts[own].replaceAll('\n', '\r\n') : texts[own];
    if (text === '') return '';
    return encoding === 'UTF-8 with BOM' ? `\uFEFF${text}` : text;
  };
  return { a: raw('a', 'b'), b: raw('b', 'a') };
}

const withoutGaps = (source: Source): Source =>
  Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined));

export function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Print an HTML document without leaving the page or opening a window. */
export function print(html: string): void {
  const frame = document.createElement('iframe');
  frame.className = 'print-frame';
  frame.ariaHidden = 'true';
  frame.addEventListener('load', () => {
    const page = frame.contentWindow!;
    // Removing the frame while the dialog is open would close the dialog.
    page.addEventListener('afterprint', () => setTimeout(() => frame.remove()));
    page.focus();
    page.print();
  });
  frame.srcdoc = html;
  document.body.append(frame);
}
