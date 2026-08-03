/**
 * URL-safe, Unicode-safe encoding for share links.
 *
 * Plain `btoa(JSON.stringify(...))` fails two ways in a query string:
 * it throws `InvalidCharacterError` on any character outside Latin-1
 * (emoji, accents, CJK, smart quotes), and it emits `+` and `/`, which a
 * query string mangles on the way back out. Encoding UTF-8 bytes into the
 * base64url alphabet avoids both.
 *
 * Links produced by the previous plain-base64 encoder still decode, since
 * base64url is a superset of what those ASCII-only payloads could contain.
 */

export function encodeSharePayload(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodeSharePayload<T>(encoded: string): T {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
