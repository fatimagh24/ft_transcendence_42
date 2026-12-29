/**
 * Adds event listeners and returns one function that removes them all: an effect's cleanup.
 * Each row is [target, type, handler, capture]; a falsy row is skipped.
 */
export function listen(...rows) {
  const live = rows.filter(Boolean);
  live.forEach(([target, type, fn, capture]) => target.addEventListener(type, fn, capture));
  return () => live.forEach(([target, type, fn, capture]) => target.removeEventListener(type, fn, capture));
}

/**
 * Closes a popup on a click outside its trigger and itself, on a resize, and on a page scroll
 * (not a scroll inside the popup; none on a phone, where the popup is a sheet).
 */
export function closeOnOutside(close, isNarrow, trigger, popup) {
  const inside = (e, ...refs) => refs.some((r) => r.current?.contains(e.target));
  return listen(
    !isNarrow && [window, 'scroll', (e) => inside(e, popup) || close(), true],
    [window, 'resize', close],
    [document, 'mousedown', (e) => inside(e, trigger, popup) || close()]
  );
}
