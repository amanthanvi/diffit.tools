'use client';

import { useEffect, useRef } from 'react';

import { isApplePlatform, isTypingTarget, matchesCombo } from '@/lib/hotkeys';

export type Hotkey = [combo: string, handler: (event: KeyboardEvent) => void];

/**
 * Bind global keyboard shortcuts.
 *
 * Combos use `mod` for the platform's primary modifier (Cmd on Apple, Ctrl
 * elsewhere). Matching is exact — a combo that does not name Shift will not
 * fire when Shift is held.
 *
 * The handler list is held in a ref so the window listener is registered once.
 * Previously the effect depended on the array itself, which callers build
 * inline, so the listener was removed and re-added on every render.
 */
export function useHotkeys(hotkeys: Hotkey[]) {
  const ref = useRef(hotkeys);

  // Deliberately no dependency array: this runs after every render so the ref
  // tracks the latest handlers, while the listener below is registered once.
  useEffect(() => {
    ref.current = hotkeys;
  });

  useEffect(() => {
    const isApple = isApplePlatform();

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;

      for (const [combo, handler] of ref.current) {
        if (matchesCombo(combo, event, isApple)) {
          event.preventDefault();
          handler(event);
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
