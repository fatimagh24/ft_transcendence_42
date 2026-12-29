import { useState } from 'react';
import Avatar from '../common/Avatar';
import PublicProfilePopover from '../profile/PublicProfilePopover';
import { roleLabel } from '../../utils/groupPermissions';
import { formatDueDate } from '../../utils/formatTime';
import { goTo } from '../../utils/navigate';

/**
 * One member on any roster (N-17): workspace panel, group settings and the
 * group detail card. Avatar with presence, name, "(You)", role badge; the
 * avatar and name open the person's profile popover. `action` is the
 * right-side slot only group settings fills (MemberActions).
 *
 * Props:
 * - member       - roster row ({ id, name, initials, role, joined, presence })
 * - meId         - the viewer's id; "(You)" is m.id === meId, never a name
 * - onOpenProfile(user, anchorEl)
 * - badge        - 'all' (default) shows Owner / Leader; 'ownerOnly' when the
 *                  role is already the section heading (workspace, WS-29)
 * - size         - 'sm' (workspace, detail) | 'md' (settings)
 * - showJoined   - "Joined <date>" line under the name (settings)
 * - action       - node for the right edge
 */
export default function MemberRow({ member, meId, onOpenProfile, badge = 'all', size = 'sm', showJoined = false, action }) {
  const user = member;
  const label = roleLabel(member.role);
  const showBadge = label && (badge === 'all' || member.role === 'OWNER');
  const md = size === 'md';

  // Wraps instead of squeezing: the name keeps 10rem and the actions drop
  // under it, right-aligned, when the column is narrow.
  return (
    <div className={`flex flex-wrap items-center gap-2 ${md ? 'py-2 first:pt-0 last:pb-0 gap-3' : ''}`}>
      {/* The whole row (not just the name) is the click target (N-01) */}
      <button
        type="button"
        onClick={(e) => onOpenProfile?.(user, e.currentTarget)}
        className={`flex items-center text-left cursor-pointer min-w-0 flex-1 rounded-xl hover:bg-[var(--bg-hover)] transition-colors ${md ? 'gap-3.5 p-2 min-w-[14rem]' : 'gap-2.5 p-2'}`}
      >
        <Avatar user={user} size={md ? 'md' : 'sm'} showPresence />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <p title={member.name} className={`font-bricolage font-bold text-[var(--text-primary)] truncate ${md ? 'text-sm' : 'text-xs'}`}>
              {member.name}{member.id === meId ? ' (You)' : ''}
            </p>
            {showBadge && (
              <span className="shrink-0 inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--accent-tint)] text-[var(--accent)]">
                {label}
              </span>
            )}
          </div>
          {showJoined && member.joined && (
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">Joined {formatDueDate(member.joined)}</p>
          )}
        </div>
      </button>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

/**
 * Popover state for a roster host that has no navigation props of its own
 * (group settings, group detail): `open(user, anchorEl)` toggles it, and
 * `popover` is the element to render. Clicking the same person again closes
 * it (WS-09). The workspace keeps its own copy because it navigates through
 * App.jsx callbacks.
 */
export function useProfilePopover(currentUserId) {
  const [active, setActive] = useState(null);
  const open = (user, anchorEl) => {
    if (active && active.user?.id === user?.id) {
      setActive(null);
      return;
    }
    setActive({ user, anchorEl });
  };
  const popover = active ? (
    <PublicProfilePopover
      userId={active.user?.id}
      currentUserId={currentUserId}
      anchorEl={active.anchorEl}
      onClose={() => setActive(null)}
      onNavigateToProfile={() => {
        setActive(null);
        goTo('/profile');
      }}
      onNavigateToPublicProfile={(uid) => {
        setActive(null);
        goTo(`/user/${uid}`);
      }}
    />
  ) : null;
  return { open, popover };
}
