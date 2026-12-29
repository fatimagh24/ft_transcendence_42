import { useEffect } from 'react';

/**
 * Freezes the page behind an open overlay.
 *
 * `overflow: hidden` on body is not enough on iOS/Android — the page keeps
 * scrolling under the overlay and a drag inside it (repositioning a cover
 * photo, say) fights the page scroll, which is what makes it feel laggy.
 * Pinning body with `position: fixed` at the current offset actually stops it,
 * and the scroll position is restored on close.
 *
 * Counted, not saved-and-restored per caller (N-58): a phone Select sheet
 * inside a Modal is two locks, and when both unmount in one commit React runs
 * the parent's cleanup first — so the child put `position: fixed` back last
 * and the page stayed pinned until a refresh. The first lock pins, the last
 * unlock releases; nothing in between touches body.
 *
 * @param {boolean} locked
 */
let holders = 0;
let pinned = null;

function pin() {
  const { body } = document;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  pinned = {
    scrollY,
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    overscrollBehavior: body.style.overscrollBehavior,
  };
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overscrollBehavior = 'none';
}

function release() {
  const { body } = document;
  const prev = pinned;
  pinned = null;
  if (!prev) return;
  body.style.position = prev.position;
  body.style.top = prev.top;
  body.style.left = prev.left;
  body.style.right = prev.right;
  body.style.width = prev.width;
  body.style.overscrollBehavior = prev.overscrollBehavior;
  window.scrollTo(0, prev.scrollY);
}

export default function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    holders += 1;
    if (holders === 1) pin();
    return () => {
      holders -= 1;
      if (holders === 0) release();
    };
  }, [locked]);
}
