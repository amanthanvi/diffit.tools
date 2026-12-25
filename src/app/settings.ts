export interface Settings {
  view: 'split' | 'inline';
  wrap: boolean;
  hideUnchanged: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Whether to keep recent comparisons on this device. */
  keep: boolean;
}

export const SETTINGS_KEY = 'diffit:settings';
const DEFAULTS: Settings = {
  view: 'split',
  wrap: true,
  hideUnchanged: true,
  theme: 'system',
  keep: true,
};

/** Storage can be blocked. Then `current` is all there is. */
export function loadSettings(current = DEFAULTS): Settings {
  try {
    return { ...current, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { ...current };
  }
}

/** Saves this one only. Another tab may have changed the others since. */
export function saveSetting<K extends keyof Settings>(
  settings: Settings,
  name: K,
  value: Settings[K],
): void {
  settings[name] = value;
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...loadSettings(settings), [name]: value }),
    );
  } catch {}
}
