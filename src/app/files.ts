/** Reading files the way a comparison needs them. Nothing here uses the network. */

export const LINE_ENDINGS = ['LF', 'CRLF', 'mixed'] as const;
export type LineEnding = (typeof LINE_ENDINGS)[number];

export interface TextFile {
  name: string;
  /** Always separated by "\n". `lineEnding` says what the file used. */
  text: string;
  lineEnding: LineEnding;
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
  const text = decodeText(bytes);
  if (text === null) throw new UnreadableFile(`${file.name} is not a text file.`);
  return { name: file.name, ...normalizeLineEndings(text) };
}

/** Returns null for data that is not text. */
export function decodeText(bytes: Uint8Array): string | null {
  // TextDecoder drops the byte order mark that these encodings start with.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.subarray(0, 8000).includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function normalizeLineEndings(raw: string): { text: string; lineEnding: LineEnding } {
  const text = raw.replace(/\r\n?/g, '\n');
  const crlf = raw.length - raw.replaceAll('\r\n', '\n').length;
  if (crlf === 0) return { text, lineEnding: raw.includes('\r') ? 'mixed' : 'LF' };
  const newlines = text.length - text.replaceAll('\n', '').length;
  return { text, lineEnding: crlf === newlines ? 'CRLF' : 'mixed' };
}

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
