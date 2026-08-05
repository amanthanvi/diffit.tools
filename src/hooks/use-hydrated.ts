import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * `false` while server-rendering and on the very first client render, `true`
 * afterwards.
 *
 * Anything read from localStorage — persisted stores in particular — must not
 * render until this is true, or the first client paint disagrees with the
 * server HTML and React discards it. This is the `useSyncExternalStore` form
 * rather than `useState` + `useEffect`, which React 19 flags as a cascading
 * render.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
