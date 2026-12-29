import { useState, useEffect } from 'react';
import { Users, Clock, BookOpen, Tag, Share2, ExternalLink, UserPlus, LogOut } from 'lucide-react';

import GroupHeaderBar from './groups/GroupHeaderBar';
import LeaveGroupDialog from './groups/LeaveGroupDialog';
import EmptyState from './common/EmptyState';
import GroupNotFound from './groups/GroupNotFound';
import { copyLink } from '../utils/share';
import Toast from './common/Toast';
import { accentOf, joinGroup, recheckGroup, requestJoin } from '../data/groups';
import { getGroupMembers } from '../data/members';
import { sortMembers } from '../utils/sort';
import MemberRow, { useProfilePopover } from './groups/MemberRow';
import { isLeaderOrOwner, roleLabel } from '../utils/groupPermissions';
import useAsync from '../utils/useAsync';
import ErrorState from './common/ErrorState';
import { ListRowSkeleton } from './common/Skeleton';
import Avatar from './common/Avatar';

// Unknown id (a stale link, a deleted group): say so instead of showing the
// first group in the catalog as if it were the one asked for.
/**
 * The not-found page is decided here, before any hook: GroupDetailPage calls its hooks
 * unconditionally, so a group that disappears while the page is open (left,
 * deleted) cannot change the number of hooks and crash React (console sweep,
 * F-25).
 */
export default function GroupDetailView(props) {
  const { group, onBack } = props;
  if (!group) return <GroupNotFound onBack={onBack} />;
  return <GroupDetailPage {...props} />;
}

function GroupDetailPage({
  group,
  currentUser,
  onBack,
  onOpenWorkspace,
  onOpenSettings,
  onOpenGroupSettings,
  onGroupRemoved
}) {
  const [toastMessage, setToastMessage] = useState(null);
  const [leaveOpen, setLeaveOpen] = useState(false);

  // The store may hold an older copy (a list opened a while ago): the member
  // count, the waiting requests and your own role come fresh with every visit.
  useEffect(() => {
    recheckGroup(group.id);
  }, [group.id]);

  const isLeader = isLeaderOrOwner(group?.membership?.role);
  const isMember = group?.membership?.joined === true;
  const meId = currentUser?.id;
  const profilePopover = useProfilePopover(meId);

  // Members see the roster; everybody else the owner and the count.
  const rosterQuery = useAsync(() => getGroupMembers(group.id, group), [group.id, isMember]);
  const { leaders, members: others } = sortMembers(rosterQuery.data || []);
  const roster = [...leaders, ...others];
  const [rosterAtEnd, setRosterAtEnd] = useState(false);
  // The leadership card shows the owner (N-15); the roster is the source of
  // truth, the group's `leader` Person only fills in until it loads.
  const rosterOwner = roster.find((m) => m.role === 'OWNER') || roster.find((m) => m.role === 'LEADER');
  const leader = rosterOwner || (group?.leader ? { ...group.leader, role: 'OWNER' } : null);

  const isOpenGroup = group.membershipType === 'Open to Join';
  // One request at a time: a double click sent two (F-24).
  const [joining, setJoining] = useState(false);
  const handleJoin = async () => {
    if (joining) return;
    setJoining(true);
    try {
      if (isOpenGroup) {
        await joinGroup(group.id);
        setToastMessage({ text: `Joined "${group.name}"`, variant: 'success' });
      } else {
        await requestJoin(group.id);
        setToastMessage({ text: `Request sent to join "${group.name}"`, variant: 'neutral' });
      }
    } catch (err) {
      setToastMessage({ text: err.message || 'Could not join the group', variant: 'danger' });
    } finally {
      setJoining(false);
    }
  };

  // The public link. /groups/:id only resolves for members; /explore/:id works for anyone.
  const sharePath = `/explore/${group.id}`;
  const handleShareGroup = async () => {
    const ok = await copyLink(sharePath);
    setToastMessage(ok ? { text: 'Group link copied', variant: 'neutral' } : { text: 'Could not copy link', variant: 'danger' });
  };

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans transition-colors duration-200">
      {/* Toast Notification */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      {profilePopover.popover}
      <LeaveGroupDialog
        isOpen={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        group={group}
        currentUserId={meId}
        onLeft={onGroupRemoved}
        onError={setToastMessage}
      />

      {/* Sticky header — shared with the group settings page */}
      <GroupHeaderBar
        overlapCover
        onBack={onBack}
        onOpenSettings={onOpenSettings}
        onOpenGroupSettings={isLeader ? () => onOpenGroupSettings(group) : undefined}
        sharePath={sharePath}
        pendingCount={group.pendingRequests}
      />

      {/* ------------------------------------------------------------- */}
      {/* HERO COVER BANNER (Expanded to top) */}
      {/* ------------------------------------------------------------- */}
      <div className="relative w-full h-[320px] sm:h-[360px] lg:h-[380px] overflow-hidden bg-[var(--media-bg)]">
        <img
          src={group.cover}
          alt={group.name}
          className="w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.src = '/assets/banner-groups.webp';
          }}
        />
        {/* Soft top gradient for crisp top bar contrast */}
        <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-black/35 to-transparent pointer-events-none" />

        {/* Soft bottom gradient blending with page */}
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-page)] via-[rgb(var(--bg-page-rgb)/0.6)] to-transparent pointer-events-none" />

        {/* Banner Content Details */}
        <div className="absolute bottom-6 left-6 right-6 sm:left-10 sm:right-10 lg:left-12 lg:right-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4 z-10">
          <div className="flex items-end gap-4">
            {/* Initials Badge */}
            <div
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center font-extrabold text-xl sm:text-2xl shadow-xl border-2 border-white shrink-0"
              style={{ backgroundColor: accentOf(group).tint, color: accentOf(group).solid }}
            >
              {group.initials}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {group.course && (
                  <span className="glass-on-media on-scrim px-3 py-1 rounded-xl text-xs font-extrabold tracking-wider">
                    {group.course}
                  </span>
                )}
                <span className="glass-on-media on-scrim px-3 py-1 rounded-xl text-xs font-bold">
                  {group.category}
                </span>
                <span className="glass-on-media on-scrim px-3 py-1 rounded-xl text-xs font-bold">
                  {group.type}
                </span>
              </div>
              <h1 className="font-bricolage text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
                {group.name}
              </h1>
            </div>
          </div>

          {/* Primary Action Button */}
          <div className="shrink-0">
            {isMember ? (
              <button
                onClick={() => onOpenWorkspace && onOpenWorkspace(group)}
                className="px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold tracking-wide shadow-md hover:opacity-95 transition-all cursor-pointer flex items-center gap-2 hover:scale-102 active:scale-98"
              >
                <span>Open Workspace</span>
                <ExternalLink size={15} />
              </button>
            ) : group.pendingRequest ? (
              <div className="px-5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] text-xs font-bold flex items-center gap-2 shadow-xs">
                <Clock size={15} className="text-[var(--accent)]" />
                <span>Request Pending Leader Approval</span>
              </div>
            ) : (
              <button
                onClick={handleJoin}
                disabled={joining}
                className="px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold tracking-wide shadow-md hover:opacity-95 transition-all cursor-pointer flex items-center gap-2 hover:scale-102 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <UserPlus size={15} />
                <span>{isOpenGroup ? 'Join group' : 'Request to Join'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* MAIN TWO-COLUMN CONTENT AREA */}
      {/* ------------------------------------------------------------- */}
      <div className="w-full px-6 sm:px-10 lg:px-12 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* LEFT COLUMN: Full Bio and Tags (2 Columns on Large Screens) */}
          <div className="lg:col-span-2 space-y-6">
            {/* About / Full Bio Card */}
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 sm:p-7 shadow-xs">
              <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[var(--border)]">
                <BookOpen size={18} className="text-[var(--accent)]" />
                <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  About This Group
                </h2>
              </div>
              {group.description ? (
                <p className="text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                  {group.description}
                </p>
              ) : (
                <EmptyState
                  variant="compact"
                  icon={BookOpen}
                  title="No description yet"
                  description={
                    isLeader
                      ? 'Add a description so classmates browsing Explore know what this group studies.'
                      : 'The leader has not written a description for this group yet.'
                  }
                  actionLabel={isLeader ? 'Add description' : undefined}
                  actionTone="subtle"
                  onAction={isLeader ? () => onOpenGroupSettings(group) : undefined}
                />
              )}
            </div>

            {/* Tags Card */}
            {group.tags && group.tags.length > 0 && (
              <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 sm:p-7 shadow-xs">
                <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[var(--border)]">
                  <Tag size={18} className="text-[var(--accent)]" />
                  <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Tags & Technologies
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {group.tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Leader and Member Roster (1 Column) */}
          <div className="space-y-6">

            {/* Group Leader Card */}
            {leader && (
              <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-4 sm:p-6 shadow-xs">
                <h3 className="font-bricolage text-sm font-bold text-[var(--text-primary)] mb-4 pb-2 border-b border-[var(--border)]">
                  Group Leadership
                </h3>
                <div className="flex items-center gap-3.5">
                  <Avatar user={leader} size="md" />
                  <div>
                    <p className="font-bricolage text-sm font-bold text-[var(--text-primary)]">
                      {leader.name}{leader.id === meId ? ' (You)' : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Group {roleLabel(leader.role).toLowerCase()}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Member Roster Card */}
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-[var(--border)]">
                <h3 className="font-bricolage text-sm font-bold text-[var(--text-primary)]">
                  Members
                </h3>
                <span className="text-xs text-[var(--text-muted)] font-semibold">
                  {group.members} / {group.maxMembers} spots
                </span>
              </div>

              {/* Member List */}
              {rosterQuery.loading && !rosterQuery.data ? (
                <ListRowSkeleton count={4} />
              ) : rosterQuery.error ? (
                <ErrorState error={rosterQuery.error} onRetry={rosterQuery.retry} title="Members could not be loaded" variant="compact" />
              ) : roster.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={Users}
                  title="No members yet"
                  description={
                    isLeader
                      ? 'Share the group link to bring classmates in. Everyone who joins shows up here.'
                      : 'Be the first to join this group.'
                  }
                  actionLabel={isLeader ? 'Copy group link' : undefined}
                  actionIcon={Share2}
                  actionTone="subtle"
                  onAction={isLeader ? handleShareGroup : undefined}
                />
              ) : (
              // Capped height so a full group does not push the page down; the
              // bottom fade says there is more to scroll.
              <div className="relative">
              <div
                className="space-y-3 max-h-72 overflow-y-auto pr-1 overscroll-contain"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setRosterAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
                }}
              >
                {roster.map((m) => (
                  <MemberRow key={m.id || m.name} member={m} meId={meId} onOpenProfile={profilePopover.open} />
                ))}
              </div>
              {roster.length > 6 && !rosterAtEnd && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--bg-card)] to-transparent" />
              )}
              </div>
              )}

              {!isMember && group.members > 1 && (
                <p className="mt-4 text-xs text-[var(--text-muted)]">Only members can see everyone in this group.</p>
              )}

              {/* Every role can leave from here as well as the workspace (GSET-11). */}
              {isMember && (
                <button
                  type="button"
                  onClick={() => setLeaveOpen(true)}
                  className="mt-4 w-full h-10 rounded-xl bg-danger-tint hover:bg-danger/20 text-[var(--danger)] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <LogOut size={14} />
                  <span>Leave group</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
