import { useSyncExternalStore } from 'react';

/**
 * The signed-in person (contract §4.1), the one place it lives. `setSession` in
 * services/api.js fills it from every auth answer, `clearSession` empties it.
 * Memory only: a refresh asks the server again.
 */

let me = null;
const listeners = new Set();

/** The user the server sent, or null when nobody is signed in. */
export const getMe = () => me;

export function setMe(user) {
  me = user || null;
  listeners.forEach((fn) => fn());
}

export function subscribeMe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const useMe = () => useSyncExternalStore(subscribeMe, getMe, getMe);
