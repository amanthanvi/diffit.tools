'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import { decodeSharePayload } from '@/lib/share-encoding';

export interface SharedDiffPayload {
  left?: string;
  right?: string;
  syntax?: string;
  mode?: string;
}

/**
 * Reads a shared diff out of the `?data=` query parameter.
 *
 * This is isolated into its own component on purpose. `useSearchParams` opts
 * its entire subtree out of prerendering, so calling it from the page body
 * meant the static export shipped only the Suspense fallback — no text at all.
 * Confined here, the rest of /diff prerenders normally and only this (empty)
 * node is client-only.
 */
export function SharedDiffLoader({ onLoad }: { onLoad: (payload: SharedDiffPayload) => void }) {
  const searchParams = useSearchParams();

  useEffect(() => {
    const dataParam = searchParams?.get('data');
    if (!dataParam) return;
    try {
      onLoad(decodeSharePayload<SharedDiffPayload>(dataParam));
    } catch (error) {
      console.error('Failed to parse shared diff data:', error);
    }
    // onLoad is intentionally omitted: callers pass an inline closure, and
    // re-running on every render would clobber user edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return null;
}
