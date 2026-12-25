import { deflateRawSync } from 'node:zlib';
import lz from 'lz-string';
import { describe, expect, it } from 'vitest';
import { decodeOldShare, decodeShare, encodeShare } from './share.ts';

describe('share links', () => {
  it('bring back exactly what went in', async () => {
    const shared = {
      a: 'café ☕ 日本語\n\ttab\n',
      b: '🎉 <b>&amp;</b>',
      sources: { a: { name: 'a.txt' }, b: { name: 'b.txt' } },
      language: 'html',
    };
    expect(await decodeShare(await encodeShare(shared))).toEqual(shared);
  });

  it('keep the comparison out of what the server receives', async () => {
    const url = new URL(await encodeShare({ a: 'secret', b: 'text' }), 'https://diffit.tools/');
    expect(url.search).toBe('');
    expect(url.pathname).toBe('/');
    expect(url.hash.length).toBeGreaterThan(10);
    expect(url.hash).toMatch(/^#d=[\w-]+$/);
  });

  it('compress repetitive text', async () => {
    const a = Array.from({ length: 500 }, (_, i) => `const value${i} = ${i};`).join('\n');
    expect((await encodeShare({ a, b: a })).length).toBeLessThan(a.length / 3);
  });

  it('ignore other fragments and reject damaged ones', async () => {
    expect(await decodeShare('')).toBeNull();
    expect(await decodeShare('#section')).toBeNull();
    await expect(decodeShare('#d=AAAA')).rejects.toThrow();
    const cut = (await encodeShare({ a: 'one two three', b: 'four five six' })).slice(0, -8);
    await expect(decodeShare(cut)).rejects.toThrow();
  });
});

describe('links from someone else', () => {
  it('can bring details of the files along, but nothing made up', async () => {
    const a = { name: 'a', lineEnding: 'CRLF', encoding: 'UTF-8 with BOM' } as const;
    const shared = { a: 'x', b: 'y', sources: { a, b: {} } };
    expect(await decodeShare(await encodeShare(shared))).toEqual(shared);
    for (const sources of [7, 'x', { a: 7 }, { a: { name: 7, lineEnding: '<b>', encoding: [] } }]) {
      const odd = { a: 'x', b: 'y', sources } as never;
      expect(await decodeShare(await encodeShare(odd))).toEqual({
        a: 'x',
        b: 'y',
        sources: { a: {}, b: {} },
      });
    }
  });

  it('are refused when they unpack to far more than anyone would share', async () => {
    const packed = deflateRawSync(Buffer.alloc(60_000_000, 'a'), { level: 1 });
    await expect(decodeShare(`#d=${packed.toString('base64url')}`)).rejects.toThrow('Too large');
    // The packing of version 2 can't be stopped halfway, so its length counts.
    const old = lz.compressToEncodedURIComponent(
      JSON.stringify({ left: Array.from({ length: 4000 }, (_, i) => i * i).join(), right: '' }),
    );
    expect(old.length).toBeGreaterThan(8000);
    await expect(decodeOldShare(`?data=${old}`)).rejects.toThrow();
    // Unpacking this much can be slow on a busy machine.
  }, 30_000);
});

describe('links from before version 3', () => {
  const old = { left: 'café ñ', right: 'naïve ~~ résumé', syntax: 'text', mode: 'split' };
  const expected = { a: old.left, b: old.right, language: 'text' };
  const open = (data: string) => decodeOldShare(`?data=${data}`);

  it('open when compressed with lz-string', async () => {
    const data = lz.compressToEncodedURIComponent(JSON.stringify(old)).replaceAll('+', '.');
    expect(await open(data)).toEqual(expected);
  });

  it('open when encoded as UTF-8 base64url', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ ...old, left: '世界 🎉' }));
    const data = btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
    expect(await open(data)).toEqual({ ...expected, a: '世界 🎉' });
  });

  it('open when encoded as Latin-1 base64 with a plus sign', async () => {
    let data = '';
    let left = old.left;
    while (!data.includes('+')) {
      left += '~';
      data = btoa(JSON.stringify({ ...old, left }));
    }
    expect(await open(data)).toEqual({ ...expected, a: left });
  });
});
