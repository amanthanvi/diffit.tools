import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

/**
 * Encoding for share links.
 *
 * There is no backend, so the whole comparison travels in the URL. Payloads
 * are compressed with lz-string, whose `EncodedURIComponent` variant emits a
 * URL-safe alphabet directly — no base64 step, no escaping.
 *
 * History, in case it looks over-built:
 *  - The original encoder was `btoa(JSON.stringify(...))`, which throws
 *    `InvalidCharacterError` on anything outside Latin-1 (emoji, accents, CJK)
 *    and emits `+` and `/`, which a query string mangles.
 *  - It was replaced with UTF-8 base64url, which fixed correctness but not
 *    size: source code compresses roughly 5–10×, and a URL has a practical
 *    ceiling.
 *
 * Both older formats still decode — see `decodeSharePayload`.
 */

/**
 * Practical ceiling for a shareable URL.
 *
 * Browsers accept far more, but links get pasted into chat clients, issue
 * trackers and email, which truncate well below that. Past this the UI refuses
 * to produce a link rather than handing out one that silently fails.
 */
export const MAX_SHARE_PAYLOAD = 8000;

/**
 * lz-string's "URI-safe" alphabet is `A-Za-z0-9+-$`, and that `+` is a trap:
 * it survives `encodeURIComponent`, but a query-string parser — including
 * `URLSearchParams`, which is what `useSearchParams` uses — decodes `+` as a
 * space. A link would silently lose data on the way back in, which is the
 * exact failure the original `btoa` encoder had.
 *
 * `.` is outside lz-string's alphabet and needs no escaping, so the swap is
 * unambiguous and reversible.
 */
const encodeUrlSafe = (s: string) => s.replace(/\+/g, '.');
const decodeUrlSafe = (s: string) => s.replace(/\./g, '+');

export function encodeSharePayload(data: unknown): string {
  return encodeUrlSafe(compressToEncodedURIComponent(JSON.stringify(data)));
}

export function decodeSharePayload<T>(encoded: string): T {
  // Current format.
  const decompressed = decompressFromEncodedURIComponent(decodeUrlSafe(encoded));
  if (decompressed) {
    try {
      return JSON.parse(decompressed) as T;
    } catch {
      // Not lz-string after all — fall through to the legacy decoders, since
      // decompress returns garbage rather than throwing on foreign input.
    }
  }

  // Legacy: UTF-8 base64url, and before that plain base64.
  //
  // The space restore is for the oldest format. `btoa` emits `+`, and a query
  // string decodes `+` as a space, so a link from that era arrives here with
  // spaces where its padding characters were. A space is not in either base64
  // alphabet, so putting `+` back is unambiguous — and without it `atob`
  // throws on exactly the links this branch exists to rescue.
  const base64 = encoded.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');

  // `atob` returns one character per byte, so this string *is* the payload
  // under a Latin-1 reading, and these are the same bytes under a UTF-8 one.
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

  let text: string;
  try {
    // The middle format encoded UTF-8 bytes.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // The oldest format did not. `btoa` accepts anything up to U+00FF, so a
    // link containing "café" carries a bare 0xE9 — which is not valid UTF-8.
    // A lenient decoder turns it into U+FFFD and JSON.parse then *succeeds*,
    // handing back silently corrupted panes; `fatal` is what makes the two
    // formats tellable apart. Latin-1 maps each byte to the same code point,
    // so `atob`'s output is already the original text.
    text = binary;
  }

  return JSON.parse(text) as T;
}
