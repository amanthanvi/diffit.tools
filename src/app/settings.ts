export interface Settings {
  view: 'split' | 'inline';
  wrap: boolean;
  hideUnchanged: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Whether to keep recent comparisons on this device. */
  keep: boolean;
}

const KEY = 'diffit:settings';
const DEFAULTS: Settings = {
  view: 'split',
  wrap: true,
  hideUnchanged: true,
  theme: 'system',
  keep: true,
};

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    // Storage can be blocked. The defaults work without it.
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
}
