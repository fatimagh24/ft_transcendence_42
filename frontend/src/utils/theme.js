/**
 * The one place the interface theme preference lives.
 *
 * Same shape as the 12h/24h format in formatTime.js: a module value restored
 * from localStorage before the first render, previewable without persisting
 * (Settings' unsaved draft), and persisted by `updateSettings` on save.
 */

const STORAGE_KEY = 'halaqa_theme_pref';
const PREFERENCES = ['light', 'dark', 'system'];

/** 'light' | 'dark' | 'system' — what is applied right now. */
let preference = 'light';
/** What a refresh would restore; diverges from `preference` during a preview. */
let persistedPreference = 'light';
const listeners = new Set();

if (typeof window !== 'undefined') {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (PREFERENCES.includes(stored)) {
      preference = stored;
      persistedPreference = stored;
    }
  } catch {
    // private windows can refuse storage
  }
}

export function getPersistedThemePreference() {
  return persistedPreference;
}

/** The theme a preference paints: 'system' follows the OS. */
export function resolveTheme(pref = preference) {
  if (pref === 'system') {
    const prefersDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }
  return pref === 'dark' ? 'dark' : 'light';
}

/**
 * @param {'light'|'dark'|'system'} next
 * @param {{persist?: boolean}} [options] - `persist: false` previews without writing.
 */
export function setThemePreference(next, { persist = true } = {}) {
  preference = PREFERENCES.includes(next) ? next : 'light';
  if (persist) {
    persistedPreference = preference;
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // ignore
    }
  }
  listeners.forEach((fn) => {
    try {
      fn(preference);
    } catch {
      // one bad listener must not stop the others
    }
  });
  return preference;
}

export function subscribeTheme(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
