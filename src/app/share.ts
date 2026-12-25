import { ENCODINGS, LINE_ENDINGS, type Source } from './files.ts';

/**
 * Links that contain the whole comparison.
 *
 * The data goes after the `#`. Browsers never send that part of an address to
 * the server, so opening a link does not disclose what is in it.
 */
export interface SharedComparison {
  a: string;
  b: string;
  sources?: { a: Source; b: Source };
  language?: string;
}

/** Some chat and mail programs cut off links longer than this. */
export const LONG_LINK = 8000;
export const LONGEST_LINK = 200_000;

/** A small link can unpack to something that would freeze the page. */
const LARGEST_TEXT = 50 * 1024 * 1024;
/** Version 2 made no compressed links longer than this. */
const LONGEST_OLD_LINK = 8000;

/** The code for reading a link could not be loaded. The link itself may be fine. */
export class Unavailable extends Error {}

export async function encodeShare(shared: SharedComparison): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(shared));
  const packed = await collect(stream(bytes).pipeThrough(new CompressionStream('deflate-raw')));
  let binary = '';
  for (let i = 0; i < packed.length; i += 8192)
    binary += String.fromCharCode(...packed.subarray(i, i + 8192));
  return `#d=${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
}

/** Returns null when the address holds no comparison, and throws when it is damaged. */
export async function decodeShare(hash: string): Promise<SharedComparison | null> {
  if (!hash.startsWith('#d=')) return null;
  const binary = atob(hash.slice(3).replaceAll('-', '+').replaceAll('_', '/'));
  const packed = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const bytes = await collect(stream(packed).pipeThrough(new DecompressionStream('deflate-raw')));
  return check(JSON.parse(new TextDecoder().decode(bytes)));
}

/**
 * Links made before version 3 kept the comparison in `?data=`. There are three
 * generations of those, all still readable.
 */
export async function decodeOldShare(query: string): Promise<SharedComparison | null> {
  const data = new URLSearchParams(query).get('data');
  if (!data) return null;
  const old = (await unpackOld(data)) as Record<string, unknown>;
  return check({ a: old.left ?? '', b: old.right ?? '', language: old.syntax });
}

async function unpackOld(data: string): Promise<unknown> {
  if (data.length <= LONGEST_OLD_LINK) {
    const { default: lz } = await import('lz-string').catch(() => {
      throw new Unavailable();
    });
    const text = lz.decompressFromEncodedURIComponent(data.replaceAll('.', '+'));
    try {
      // Text that lz-string did not write comes out as garbage or nothing.
      if (text) return JSON.parse(text);
    } catch {}
  }
  // The query string turned every "+" of the oldest links into a space.
  const binary = atob(data.replace(/[ -]/g, '+').replaceAll('_', '/'));
  try {
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return JSON.parse(binary);
  }
}

function check(value: unknown): SharedComparison {
  const { a, b, sources, language } = (value ?? {}) as Record<string, unknown>;
  if (typeof a !== 'string' || typeof b !== 'string') throw new Error('Not a comparison');
  const text = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
  const source = (side: string): Source => {
    const from = (sources as Record<string, Record<string, unknown>> | undefined)?.[side];
    return {
      name: text(from?.name),
      lineEnding: LINE_ENDINGS.find((x) => x === from?.lineEnding),
      encoding: ENCODINGS.find((x) => x === from?.encoding),
    };
  };
  return {
    a,
    b,
    sources: sources ? { a: source('a'), b: source('b') } : undefined,
    language: text(language),
  };
}

const stream = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes]).stream();

async function collect(source: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (const reader = source.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LARGEST_TEXT) {
      await reader.cancel();
      throw new Error('Too large');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}
