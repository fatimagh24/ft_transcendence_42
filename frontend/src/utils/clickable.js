/**
 * onKeyDown for an element that acts as a button: Enter or Space runs `fn`.
 * A key pressed on a real control inside it (a pin, a delete X) is left to that control.
 */
export const pressKeys = (fn) => (e) => {
  if (e.target !== e.currentTarget) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn(e);
  }
};

/** Props that make a card or a row work like a button: focusable, clickable, Enter and Space. */
export const clickable = (fn, label) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': label,
  onClick: fn,
  onKeyDown: pressKeys(fn),
});
