/**
 * The one writer of document.title: "Halaqa", "(2) Halaqa", "(2) 24:59 · Halaqa". The focus timer
 * reports its clock, the notification store its unread count; either alone
 * writing the title would erase the other.
 */

const BASE_TITLE = 'Halaqa';
let clock = '';
let unread = 0;

function apply() {
  if (typeof document === 'undefined') return;
  const badge = unread > 0 ? `(${unread}) ` : '';
  document.title = clock ? `${badge}${clock} · Halaqa` : `${badge}${BASE_TITLE}`;
}

/** @param {string} text - the remaining time, '' when no session runs */
export function setTitleClock(text) {
  clock = text || '';
  apply();
}

/** @param {number} count */
export function setTitleUnread(count) {
  unread = Number(count) || 0;
  apply();
}
