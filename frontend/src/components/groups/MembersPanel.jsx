import { useState, useEffect } from 'react';
import { Users } from 'lucide-react';
import MemberActions from './MemberActions';
import MemberRow, { useProfilePopover } from './MemberRow';
import { getGroupMembers } from '../../data/members';
import { onGroupPresence } from '../../services/socket';
import { sortMembers } from '../../utils/sort';
import { isLeaderOrOwner } from '../../utils/groupPermissions';
import ErrorState from '../common/ErrorState';
import { ListRowSkeleton } from '../common/Skeleton';

/**
 * MembersPanel
 *
 * Props:
 * - groupId: string
 * - role: the viewer's group.membership.role; gates every action via canGroup
 * - currentUser: Object
 */
export default function MembersPanel({ groupId, role, currentUser, group, onToast }) {
  const isLeader = isLeaderOrOwner(role);
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  // The load's own failure (GEN-16); action failures stay inline.
  const [loadError, setLoadError] = useState(null);
  const [version, setVersion] = useState(0);
  // Leaders first, then presence tier, then name (N-03).
  const sorted = sortMembers(members);
  const sortedMembers = [...sorted.leaders, ...sorted.members];

  useEffect(() => {
    let isMounted = true;

    const loadMembers = async () => {
      // Re-reads after a role change or kick keep the list up; only the
      // first load shows the spinner.
      if (version === 0 || loadError) setIsLoading(true);
      setLoadError(null);
      try {
        const data = await getGroupMembers(groupId, group);
        if (isMounted) {
          setMembers(data);
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(err);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    if (groupId) {
      loadMembers();
    }

    return () => {
      isMounted = false;
    };
  }, [groupId, version]);

  // A presence frame (contract §8.3) patches that person's row.
  useEffect(() => {
    if (!groupId || !group?.membership?.joined) return undefined;
    return onGroupPresence(groupId, ({ userId, presence }) =>
      setMembers((list) => list.map((m) => (m.id === userId ? { ...m, presence } : m)))
    );
  }, [groupId, group?.membership?.joined]);

  const meId = currentUser?.id;
  const profilePopover = useProfilePopover(meId);

  return (
    <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-8 shadow-sm transition-colors space-y-6">
      {profilePopover.popover}
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between pb-6 border-b border-[var(--border)] gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
            <Users size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
              Group members
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              {isLeader
                ? 'Manage member roles and group permissions.'
                : 'People currently in this group.'}
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-muted)] whitespace-nowrap shrink-0">
          {members.length} {members.length === 1 ? 'member' : 'members'}
        </span>
      </div>

      {/* Guard UI: Inline Error Banner */}

      {/* Content */}
      {isLoading ? (
        <ListRowSkeleton count={4} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={() => setVersion((v) => v + 1)} title="Members could not be loaded" variant="compact" />
      ) : members.length === 0 ? (
        <div className="py-8 flex flex-col items-center justify-center text-center px-4 rounded-xl border border-dashed border-[var(--border)] bg-[rgb(var(--bg-input-rgb)/0.3)]">
          <div className="w-10 h-10 rounded-xl bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-muted)] mb-2.5">
            <Users size={20} />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] font-bricolage">
            No members yet
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1 max-w-xs leading-relaxed">
            This group does not have any members enrolled.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] max-h-[380px] overflow-y-auto pr-2">
          {sortedMembers.map((m) => (
            <MemberRow
              key={m.id || m.name}
              member={m}
              meId={meId}
              size="md"
              showJoined
              onOpenProfile={profilePopover.open}
              action={
                m.id !== meId && (
                  <MemberActions
                    groupId={groupId}
                    member={m}
                    viewerRole={role}
                    onChanged={() => setVersion((v) => v + 1)}
                    onToast={onToast}
                  />
                )
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
