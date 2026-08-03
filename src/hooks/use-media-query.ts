'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

/**
 * Track a CSS media query.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect`: the server has
 * no `matchMedia`, so the server snapshot is a fixed `false` and the first
 * client render agrees with the HTML before switching. React 19 also flags the
 * effect form as a cascading render.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query]
  );

  const getSnapshot = useMemo(() => () => window.matchMedia(query).matches, [query]);

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
