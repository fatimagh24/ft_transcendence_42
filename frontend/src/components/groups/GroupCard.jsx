import { Star } from 'lucide-react';
import { togglePin, usePins } from '../../utils/pins';
import { roleLabel } from '../../utils/groupPermissions';
import { accentOf, DEFAULT_COVER } from '../../data/groups';
import { clickable } from '../../utils/clickable';

/**
 * The pin star (N-25), shared by the card and the list row. Glass pill over
 * the cover; filled when pinned.
 * Click is swallowed so the card / row underneath never opens.
 */
export function PinStar({ group, onPinBlocked }) {
  const pinned = usePins().includes(group.id);

  const handlePin = (e) => {
    e.stopPropagation();
    togglePin(group.id).catch((err) => onPinBlocked?.(err.message));
  };

  return (
    <button
      type="button"
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${group.name}` : `Pin ${group.name}`}
      title={pinned ? 'Unpin' : 'Pin to Home'}
      onClick={handlePin}
      onKeyDown={(e) => e.stopPropagation()}
      className={`group/pin glass-control-dark w-8 h-8 rounded-full ring-1 ring-white/80 flex items-center justify-center transition-all cursor-pointer hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        pinned ? 'text-[var(--accent)]' : 'text-white hover:text-[var(--accent)]'
      }`}
    >
      {/* Fill follows the pin state only. A hover-driven flip made a phone's
          emulated hover show the wrong state and eat the first tap. */}
      <Star size={15} stroke="white" strokeWidth={2.2} className={pinned ? 'fill-current' : 'fill-transparent'} />
    </button>
  );
}

/**
 * One group as a card — the grid layout of Home, Groups and Explore (N-10).
 * The card opens the detail page (or whatever `onOpen` does); the footer
 * `action` keeps its own click. `GroupListRow` is the list-layout twin.
 *
 * Props:
 * - group, onOpen, action
 *   (cover, initials and accent come from the group; the Owner / Leader pill
 *   from group.membership.role)
 * - details      - true on Explore: adds the short bio, category and type
 * - onPinBlocked(text) - a third pin, or the server said no (page shows the toast)
 */
export default function GroupCard({ group, onOpen, action, details = false, onPinBlocked }) {
  const role = roleLabel(group.membership?.role);
  const accent = accentOf(group);
  return (
    <div
      data-group-id={group.id}
      {...clickable(onOpen, `View ${group.name} details`)}
      className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[var(--border-strong)] hover:shadow-lg transition-all duration-300 shadow-xs group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
    >
      <div>
        <div className="relative h-32 sm:h-44 w-full overflow-hidden bg-[var(--bg-input)]">
          <img
            src={group.cover || DEFAULT_COVER}
            alt={group.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => {
              e.currentTarget.src = DEFAULT_COVER;
            }}
          />
          <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
            {role && (
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--accent)] text-white shadow-xs font-bricolage">
                {role}
              </span>
            )}
            <PinStar group={group} onPinBlocked={onPinBlocked} />
          </div>
        </div>

        <div className="px-5 pt-3 pb-3">
          <div className="flex items-start gap-3.5">
            <div
              style={{ backgroundColor: accent.tint, color: accent.solid }}
              className="-mt-8 w-12 h-12 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ring-4 ring-[var(--bg-card)] shadow-xs z-10"
            >
              {group.initials}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <h3 className="font-bricolage text-base font-bold text-[var(--text-primary)] leading-tight truncate group-hover:text-[var(--accent)] transition-colors">
                {group.name}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{group.course}</p>
            </div>
          </div>

          {details && (
            <div className="mt-3">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2 min-h-[36px]">
                {group.description}
              </p>
              <div className="flex items-center gap-2 mt-2">
                {group.category && (
                  <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)]">
                    {group.category}
                  </span>
                )}
                {group.type && (
                  <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-medium text-[var(--text-muted)]">
                    {group.type}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-5 pb-4 pt-1">{action}</div>
    </div>
  );
}
