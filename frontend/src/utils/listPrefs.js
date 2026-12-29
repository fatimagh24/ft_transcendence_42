/**
 * How the Groups, Explore and Connections lists are shown: items per page and
 * card grid versus compact rows.
 *
 * One app-wide preference rather than per-page state, so a size picked on
 * Explore holds on Groups and survives a refresh. Same module-singleton shape
 * as `formatTime.js`: restored from localStorage before the first render,
 * `get`/`set`/`subscribe`, plus a hook for components.
 */

import { useSyncExternalStore } from 'react';
import { LIMITS } from '../data/limits';

const STORAGE_KEY = 'halaqa_list_prefs';

/** Every size the picker offers: 5, 10, 15, 20, 25, 30. */
export const PAGE_SIZE_OPTIONS = [];
for (let n = LIMITS.PAGE_SIZE_MIN; n <= LIMITS.PAGE_SIZE_MAX; n += LIMITS.PAGE_SIZE_MIN) PAGE_SIZE_OPTIONS.push(n);

/** @typedef {{pageSize: number, layout: 'grid'|'list'}} ListPrefs */

/** @type {ListPrefs} */
let prefs = { pageSize: LIMITS.PAGE_SIZE_DEFAULT, layout: 'grid' };
const listeners = new Set();

if (typeof window !== 'undefined') {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (PAGE_SIZE_OPTIONS.includes(stored.pageSize)) prefs.pageSize = stored.pageSize;
    if (stored.layout === 'list') prefs.layout = 'list';
  } catch {
    // private windows can refuse storage, or hold junk
  }
}

export function getListPrefs() {
  return prefs;
}

/**
 * @param {Partial<ListPrefs>} patch
 */
export function setListPrefs(patch) {
  const next = { ...prefs, ...patch };
  if (!PAGE_SIZE_OPTIONS.includes(next.pageSize)) next.pageSize = prefs.pageSize;
  if (next.layout !== 'grid' && next.layout !== 'list') next.layout = prefs.layout;
  prefs = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  listeners.forEach((fn) => {
    try {
      fn(prefs);
    } catch {
      // one bad listener must not stop the others
    }
  });
  return prefs;
}

export function subscribeListPrefs(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * @returns {ListPrefs & {setPageSize: (n: number) => void, setLayout: (l: 'grid'|'list') => void}}
 */
export function useListPrefs() {
  const current = useSyncExternalStore(subscribeListPrefs, getListPrefs, getListPrefs);
  return {
    ...current,
    setPageSize: (pageSize) => setListPrefs({ pageSize }),
    setLayout: (layout) => setListPrefs({ layout })
  };
}
