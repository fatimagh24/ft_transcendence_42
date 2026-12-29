import { useEffect, useRef } from 'react';

/**
 * Calls `onClose` when Escape is pressed while `active` is true.
 *
 * One hook for every overlay — modals, lightboxes, popovers — so none of them
 * forgets the key. The callback is read through a ref, so callers can pass an
 * inline arrow without re-binding the listener every render.
 *
 * @param {boolean} active
 * @param {() => void} onClose
 */
export default function useEscape(active, onClose) {
  const ref = useRef(onClose);
  useEffect(() => {
    ref.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') ref.current?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
