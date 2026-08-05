import { describe, expect, it } from 'vitest';

import { matchesCombo, parseCombo } from './hotkeys';

const ev = (over: Partial<Parameters<typeof matchesCombo>[1]> = {}) => ({
  key: 'k',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...over,
});

describe('parseCombo', () => {
  it('treats mod, cmd and meta as the same modifier', () => {
    for (const s of ['mod+k', 'cmd+k', 'meta+k']) {
      expect(parseCombo(s)).toMatchObject({ mod: true, key: 'k' });
    }
  });

  it('parses multiple modifiers', () => {
    expect(parseCombo('mod+shift+alt+s')).toEqual({
      mod: true,
      ctrl: false,
      alt: true,
      shift: true,
      key: 's',
    });
  });
});

describe('matchesCombo', () => {
  it('matches an exact combo', () => {
    expect(matchesCombo('mod+k', ev({ metaKey: true }), true)).toBe(true);
  });

  // The previous matcher only checked that named modifiers were held, so
  // cmd+s also fired on Cmd+Shift+S and Cmd+Alt+S.
  it('rejects extra modifiers that the combo did not ask for', () => {
    expect(matchesCombo('mod+k', ev({ metaKey: true, shiftKey: true }), true)).toBe(false);
    expect(matchesCombo('mod+k', ev({ metaKey: true, altKey: true }), true)).toBe(false);
    expect(matchesCombo('mod+k', ev({ metaKey: true, ctrlKey: true }), true)).toBe(false);
  });

  it('requires the modifier to actually be held', () => {
    expect(matchesCombo('mod+k', ev(), true)).toBe(false);
  });

  // Every shortcut was previously bound to metaKey only, so none of them
  // worked on Windows or Linux.
  it('maps mod to Ctrl off Apple platforms and Cmd on them', () => {
    expect(matchesCombo('mod+k', ev({ ctrlKey: true }), false)).toBe(true);
    expect(matchesCombo('mod+k', ev({ metaKey: true }), false)).toBe(false);
    expect(matchesCombo('mod+k', ev({ ctrlKey: true }), true)).toBe(false);
  });

  it('distinguishes combos that differ only by shift', () => {
    expect(matchesCombo('mod+shift+s', ev({ key: 's', metaKey: true, shiftKey: true }), true)).toBe(
      true
    );
    expect(matchesCombo('mod+s', ev({ key: 's', metaKey: true, shiftKey: true }), true)).toBe(
      false
    );
  });

  it('is case-insensitive on the key', () => {
    expect(matchesCombo('mod+k', ev({ key: 'K', metaKey: true }), true)).toBe(true);
  });

  it('does not match a different key', () => {
    expect(matchesCombo('mod+k', ev({ key: 'j', metaKey: true }), true)).toBe(false);
  });
});
