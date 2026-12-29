import { PinStar } from './GroupCard';
import { roleLabel } from '../../utils/groupPermissions';
import { accentOf, DEFAULT_COVER } from '../../data/groups';
import { clickable } from '../../utils/clickable';

/**
 * One group as a compact row — the "list" layout of the Groups and Explore
 * pages (GEN-12). Same click target and action slot as the card so the two
 * layouts stay interchangeable; only the shape changes.
 *
 * Props:
 * - group      - cover, initials and accent are read off it
 * - onOpen     - row click / Enter / Space
 * - action     - node for the right edge (a CardActionButton)
 * - onPinBlocked(text) - the pin was refused (page shows the toast)
 */

export default function GroupListRow({ group, onOpen, action, onPinBlocked }) {
  const role = roleLabel(group.membership?.role);
  const accent = accentOf(group);
  return (
    <div
      {...clickable(onOpen, `View ${group.name} details`)}
      className="group bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-3 sm:p-3.5 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-3.5 hover:shadow-md hover:border-[var(--border-strong)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
    >
      <div className="relative shrink-0">
        <img
          src={group.cover || DEFAULT_COVER}
          alt=""
          className="w-20 h-14 sm:w-24 sm:h-16 object-cover rounded-xl bg-[var(--bg-input)]"
          onError={(e) => {
            e.currentTarget.src = DEFAULT_COVER;
          }}
        />
        <div
          className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full flex items-center justify-center font-bold text-[10px] ring-2 ring-[var(--bg-card)] shadow-xs"
          style={{ backgroundColor: accent.tint, color: accent.solid }}
        >
          {group.initials}
        </div>
        {/* Star over the thumbnail, the only photo on the row (N-25) */}
        <div className="absolute -top-2 -left-2">
          <PinStar group={group} onPinBlocked={onPinBlocked} />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-bricolage text-sm sm:text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate">
            {group.name}
          </h3>
          {role && (
            <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--accent)] text-white font-bricolage">
              {role}
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
          {group.course}
          {group.category ? ` · ${group.category}` : ''}
          {group.type ? ` · ${group.type}` : ''}
        </p>
      </div>

      {/* Buttons keep their own click; the row must not open underneath. */}
      <div className="w-full sm:w-44 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-[var(--border)]" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {action}
      </div>
    </div>
  );
}
