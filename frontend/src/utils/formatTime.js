/**
 * Time formatting, and the one place the app's 12h/24h preference lives.
 *
 * The preference is a module value rather than a prop because timestamps are
 * rendered in a dozen unrelated components; Settings writes it, everything
 * that formats a time reads it, and it is restored from localStorage before
 * the first render so nothing flashes in the wrong format.
 */

const STORAGE_KEY = 'halaqa_time_format';

/** '12h' | '24h' — what every timestamp on screen is rendering in right now. */
let timeFormat = '12h';
/** What a refresh would restore. Diverges from `timeFormat` while Settings is
 *  previewing an unsaved change. */
let persistedTimeFormat = '12h';

if (typeof window !== 'undefined') {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === '12h' || stored === '24h') {
      timeFormat = stored;
      persistedTimeFormat = stored;
    }
  } catch {
    // private windows can refuse storage
  }
}

export function getTimeFormat() {
  return timeFormat;
}

/**
 * The saved format, which is what Settings compares its draft against.
 * Reading `getTimeFormat()` there would compare the draft with itself, so an
 * unsaved change looked clean and got kept on refresh (SET-02).
 */
export function getPersistedTimeFormat() {
  return persistedTimeFormat;
}

/**
 * @param {'12h'|'24h'} next
 * @param {{persist?: boolean}} [options] - `persist: false` previews the format
 *        without writing it, for Settings' unsaved draft. Saving calls this
 *        again through `updateSettings`, which persists.
 */
export function setTimeFormat(next, { persist = true } = {}) {
  timeFormat = next === '24h' ? '24h' : '12h';
  if (persist) {
    persistedTimeFormat = timeFormat;
    try {
      localStorage.setItem(STORAGE_KEY, timeFormat);
    } catch {
      // ignore
    }
  }
  return timeFormat;
}

/** Two digits: 5 -> "05". */
export const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day "YYYY-MM-DD". Never `iso.slice(0, 10)`: that is the UTC day. */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Formats hours and minutes in the user's chosen format.
 * 12h -> "6:05 PM" (or "6 PM" when the minutes are zero and omitZeroMinutes)
 * 24h -> "18:05"
 */
export function formatHoursMinutes(hours, minutes, { omitZeroMinutes = false } = {}) {
  if (timeFormat === '24h') return `${pad(hours)}:${pad(minutes)}`;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h = hours % 12 || 12;
  if (omitZeroMinutes && minutes === 0) return `${h} ${ampm}`;
  return `${h}:${pad(minutes)} ${ampm}`;
}

/**
 * Formats an "HH:MM" string (quiet hours, durations) for display.
 */
export function formatClockString(value = '00:00') {
  const [h, m] = String(value).split(':');
  return formatHoursMinutes(Number(h) || 0, Number(m) || 0);
}

/**
 * Formats an ISO 8601 timestamp into a relative time string.
 * Examples: '12m ago', '2h ago', '1d ago', 'Just now'.
 *
 * @param {string} [iso] - ISO 8601 timestamp
 * @returns {string} Relative time string, or '' if null/undefined/invalid
 */
export function formatRelativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';

  const diffMs = Date.now() - d.getTime();
  if (diffMs < 0) return 'Just now';

  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

/**
 * Formats an ISO 8601 timestamp into a clock time string.
 * Example: '10:14 AM' in 12h, '10:14' in 24h.
 *
 * @param {string} [iso] - ISO 8601 timestamp
 * @returns {string} Clock time string, or '' if null/undefined/invalid
 */
export function formatClockTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return formatHoursMinutes(d.getHours(), d.getMinutes());
}

/**
 * The day line between messages: 'Today', 'Yesterday', 'Dec 9', 'Dec 9, 2025'.
 *
 * @param {string} iso
 * @returns {string}
 */
export function formatDay(iso) {
  const day = new Date(iso);
  const now = new Date();
  if (day.toDateString() === now.toDateString()) return 'Today';
  if (day.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString()) return 'Yesterday';
  const year = day.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year });
}

/**
 * True when the timestamp falls on the local calendar day. Derived here rather
 * than sent by the API (contract §1.3: no `isDueToday` in a payload).
 *
 * @param {string} [iso]
 * @returns {boolean}
 */
export function isDueToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  return !isNaN(d.getTime()) && d.toDateString() === new Date().toDateString();
}

/**
 * Formats an ISO 8601 timestamp into a human due date label.
 * Examples: 'Today', 'Tomorrow, 6 PM', 'Yesterday', 'Sep 12, 6 PM'. The time
 * is appended whenever it is not midnight, on every day, so a deadline with a
 * time set (WS-15) never loses it.
 *
 * @param {string} [iso] - ISO 8601 timestamp
 * @returns {string} Due date label, or '' if null/undefined/invalid
 */
/**
 * 'March 2026' — for "member since" style labels.
 * @param {string} [iso]
 * @returns {string} '' if null/undefined/invalid
 */
export function formatMonthYear(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatDueDate(iso) {
  if (!iso) return '';
  const target = new Date(iso);
  if (isNaN(target.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));

  const hours = target.getHours();
  const minutes = target.getMinutes();
  const time = hours !== 0 || minutes !== 0
    ? `, ${formatHoursMinutes(hours, minutes, { omitZeroMinutes: true })}`
    : '';

  if (diffDays === 0) return `Today${time}`;
  if (diffDays === 1) return `Tomorrow${time}`;
  if (diffDays === -1) return `Yesterday${time}`;

  return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + time;
}
