/**
 * Scrolls to and focuses the input behind the first field error (N-05).
 *
 * `errors` is the `{ field: message }` object a form keeps in state; each key
 * must equal the input's `id` (which is also what `aria-describedby` wants).
 * Call it right after `setErrors(errors)` on submit, and in the catch that maps
 * the server's `err.field`. A key with no matching element is a no-op.
 */
export default function focusFirstError(errors) {
  const id = Object.keys(errors || {}).find((k) => errors[k]);
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.focus({ preventScroll: true });
  revealAboveKeyboard(el);
}

/**
 * Keeps `el` visible above the phone keyboard (N-55, N-59).
 *
 * Focusing a field opens the keyboard a moment later; anything scrolled into
 * place before that lands under it, and the browser only nudges the focused
 * input itself, not the error or the rules under it. This measures against
 * the *visual* viewport (what is really on screen above the keyboard, whether
 * or not the layout viewport shrank) and scrolls the window by exactly the
 * overshoot: centred when the block fits, top-aligned under the phone top bar
 * when it does not. Scrolls the nearest scrolling ancestor (a Modal's body,
 * where the page itself is pinned) or else the window. Runs at the viewport
 * resize and again at 350 ms and
 * 700 ms — the keyboard animates, and a refocus with the keyboard already up
 * fires no resize at all. Each pass is a no-op once the block is visible.
 *
 * @param {Element|null} el
 */
const scrollParent = (node) => {
  for (let n = node.parentElement; n; n = n.parentElement) {
    const { overflowY } = getComputedStyle(n);
    if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
};

export function revealAboveKeyboard(el) {
  if (!el) return;
  const vv = window.visualViewport;
  const TOP = 84; // clear of the phone top bar
  const GAP = 8;
  const place = () => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    const top = vv ? vv.offsetTop : 0;
    const height = vv ? vv.height : window.innerHeight;
    if (r.top >= top + TOP && r.bottom <= top + height - GAP) return;
    const fits = r.height <= height - TOP - GAP;
    const delta = fits ? r.top + r.height / 2 - (top + height / 2) : r.top - (top + TOP);
    (scrollParent(el) || window).scrollBy({ top: delta, behavior: 'auto' });
  };
  const timers = [350, 700].map((ms) => setTimeout(place, ms));
  const onResize = () => place();
  vv?.addEventListener('resize', onResize);
  setTimeout(() => {
    vv?.removeEventListener('resize', onResize);
    timers.forEach(clearTimeout);
  }, 1200);
}
