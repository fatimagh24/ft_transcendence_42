import { useState, useEffect } from 'react';

/**
 * Subscribes to a CSS media query.
 *
 * Exists because a `placeholder` is a DOM attribute, not a style — Tailwind
 * cannot shorten one at a breakpoint, so the long search placeholders were
 * clipping to "Search groups by name, course code, o…" on a phone. Build any
 * further viewport-dependent CONTENT on this hook; anything that is purely
 * visual still belongs in a Tailwind breakpoint class.
 *
 * @param {string} query - e.g. '(max-width: 639px)'
 * @returns {boolean}
 */
export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const list = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** True below Tailwind's `sm` breakpoint (640px). */
export const NARROW = '(max-width: 639px)';
/** True below Tailwind's `md` breakpoint (768px) — the phone layouts. */
export const BELOW_MD = '(max-width: 767px)';
