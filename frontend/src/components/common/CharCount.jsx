/**
 * CharCount
 *
 * The "12 / 80" under a limited field. One component so every counter in the
 * app counts the same way and turns the same red at the limit — About me and
 * the tagline used to disagree about both.
 *
 * It is a plain <span>: the parent decides where it sits (opposite the label,
 * or absolutely placed inside a textarea).
 *
 * Props:
 * - value      - the field's current string
 * - max        - the limit from `data/limits.js`
 * - quiet      - stay hidden until the field is 75% full. For a limit nobody
 *                normally approaches (an email, a URL, a course code) a
 *                permanent counter is noise, but hitting the cap with no
 *                warning at all is worse.
 * - showFrom   - an explicit threshold instead of `quiet`'s 75%.
 * - className  - extra positioning classes
 */
const QUIET_RATIO = 0.75;

export default function CharCount({ value = '', max, quiet = false, showFrom = 0, className = '' }) {
  const length = String(value).length;
  const threshold = quiet ? Math.ceil(max * QUIET_RATIO) : showFrom;
  if (length < threshold) return null;

  const atLimit = length >= max;
  return (
    <span
      // Announced only when it starts to matter, so a screen reader does not
      // read a number after every keystroke.
      aria-live={atLimit ? 'polite' : 'off'}
      className={`text-[11px] font-mono tabular-nums ${
        atLimit ? 'text-[var(--danger)] font-bold' : 'text-[var(--text-muted)]'
      } ${className}`}
    >
      {length} / {max}
    </span>
  );
}
