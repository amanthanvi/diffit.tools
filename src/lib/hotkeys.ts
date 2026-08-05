/** The modifiers a combo can require. `mod` is Cmd on Apple, Ctrl elsewhere. */
interface Combo {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

/** Keyboard state, narrowed to what matching needs (so tests need no DOM). */
export interface KeyEventLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function parseCombo(combo: string): Combo {
  const parsed: Combo = { mod: false, ctrl: false, alt: false, shift: false, key: '' };

  for (const raw of combo.split('+')) {
    const part = raw.trim().toLowerCase();
    if (part === 'mod' || part === 'cmd' || part === 'meta') parsed.mod = true;
    else if (part === 'ctrl' || part === 'control') parsed.ctrl = true;
    else if (part === 'alt' || part === 'option') parsed.alt = true;
    else if (part === 'shift') parsed.shift = true;
    else parsed.key = part;
  }

  return parsed;
}

/**
 * Does this event match the combo *exactly*?
 *
 * The previous implementation only checked that the named modifiers were held,
 * never that unnamed ones were absent, so `cmd+s` also fired on Cmd+Shift+S
 * and Cmd+Alt+S.
 */
export function matchesCombo(
  combo: string | Combo,
  event: KeyEventLike,
  isApple: boolean
): boolean {
  const want = typeof combo === 'string' ? parseCombo(combo) : combo;

  const wantsMeta = isApple ? want.mod : false;
  const wantsCtrl = want.ctrl || (!isApple && want.mod);

  if (event.metaKey !== wantsMeta) return false;
  if (event.ctrlKey !== wantsCtrl) return false;
  if (event.altKey !== want.alt) return false;
  if (event.shiftKey !== want.shift) return false;

  return event.key.toLowerCase() === want.key;
}

/** Shortcuts must not fire while the user is typing. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}
