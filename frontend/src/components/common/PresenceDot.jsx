import { PRESENCE, PRESENCE_LABELS } from '../../data/presence';

/**
 * PresenceDot
 *
 * The one presence indicator (4.2). Discord's language, in the app's tokens:
 *   ONLINE     green
 *   IDLE       orange
 *   DND        red with a line through it
 *   INVISIBLE  grey ring, darker grey centre
 *   OFFLINE    same as INVISIBLE — what others see
 *
 * Rendered by `Avatar` when `showPresence` is set; render it directly only for
 * a preview with no avatar (the Settings picker).
 *
 * The dot owns its size table (N-37): one entry per Avatar size, a 2 px ring
 * everywhere, so every host draws the same dot and only says how big the
 * avatar is and what surface it sits on.
 *
 * Props:
 * - status      - a PRESENCE value; anything else draws OFFLINE
 * - size        - the Avatar size it sits on: xs | sm | md | lg | xl
 * - ringSurface - border colour class matching the surface behind the avatar
 * - className   - positioning; `relative` alone when it stands on its own, the
 *                 caller passes `absolute …` to pin it on an avatar (a fixed
 *                 `relative` here would win over that and drop the dot inline)
 */
export const PRESENCE_DOT_SIZES = {
  xs: 'w-2 h-2 border-2',
  sm: 'w-2.5 h-2.5 border-2',
  md: 'w-3 h-3 border-2',
  lg: 'w-4 h-4 border-2',
  xl: 'w-6 h-6 border-2'
};

// The grey dot's ring, as an inset shadow in whole pixels. It used to be an
// inner span at inset 28%, which lands on a fraction of a pixel and rounds
// differently from card to card — two "same" dots side by side looked
// different sizes.
const GREY_RING = {
  xs: 'shadow-[inset_0_0_0_1px_var(--border-strong)]',
  sm: 'shadow-[inset_0_0_0_1px_var(--border-strong)]',
  md: 'shadow-[inset_0_0_0_2px_var(--border-strong)]',
  lg: 'shadow-[inset_0_0_0_3px_var(--border-strong)]',
  xl: 'shadow-[inset_0_0_0_4px_var(--border-strong)]'
};

export default function PresenceDot({
  status,
  size = 'md',
  ringSurface = 'border-[var(--bg-card)]',
  className = 'relative'
}) {
  const sizeClass = PRESENCE_DOT_SIZES[size] || PRESENCE_DOT_SIZES.md;
  const s = PRESENCE_LABELS[status] ? status : PRESENCE.OFFLINE;
  const fill =
    s === PRESENCE.ONLINE
      ? 'bg-[var(--success)]'
      : s === PRESENCE.IDLE
        ? 'bg-[var(--warning)]'
        : s === PRESENCE.DND
          ? 'bg-[var(--danger)]'
          : `bg-[var(--text-muted)] ${GREY_RING[size] || GREY_RING.md}`; // dark centre, grey ring

  return (
    <span
      role="img"
      aria-label={PRESENCE_LABELS[s]}
      title={PRESENCE_LABELS[s]}
      className={`inline-block rounded-full shrink-0 transition-colors ${sizeClass} ${fill} ${ringSurface} ${className}`}
    >
      {s === PRESENCE.DND && (
        <span className="absolute left-[18%] right-[18%] top-1/2 -translate-y-1/2 h-[22%] min-h-px rounded-full bg-white" />
      )}
    </span>
  );
}
