import { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import Select from '../common/Select';
import { leaveGroup, transferOwnership } from '../../data/groups';
import { getGroupMembers } from '../../data/members';
import { sortMembers } from '../../utils/sort';
import useAsync from '../../utils/useAsync';
import ErrorState from '../common/ErrorState';
import { roleLabel } from '../../utils/groupPermissions';

/**
 * The one Leave confirmation for every role and every page (WS-35, GSET-11).
 * The owner picks a successor first (N-15): ownership transfers, then they
 * leave. Alone in the group, they are warned that it goes with them. For
 * anybody else nothing changes in the group, the owner remains.
 *
 * Props:
 * - isOpen, onClose
 * - group: Group
 * - currentUserId: string
 * - onLeft: (groupId, toast) => void   the host drops the group and navigates
 * - onError: (toast) => void          the leave failed; the host shows the toast
 */
export default function LeaveGroupDialog({ isOpen, onClose, group, currentUserId, onLeft, onError }) {
  const isOwner = isOpen && group.membership.role === 'OWNER';
  // Only the owner needs the roster, read when the dialog opens.
  const rosterQuery = useAsync(() => (isOwner ? getGroupMembers(group.id, group) : null), [isOpen, group.id]);
  const roster = rosterQuery.loading ? null : rosterQuery.data;
  // The roster outlives the transfer, so the text does not change while leaving.
  const ownerLeaving = isOwner || Boolean(roster);
  const remaining = (roster || []).filter((m) => m.id !== currentUserId);
  const lastMember = Boolean(roster) && remaining.length === 0;

  // Owner's pick; null means the default: the earliest leader, else the earliest member.
  const [pick, setPick] = useState(null);
  const sorted = sortMembers(remaining);
  const heirs = sorted.leaders.length ? sorted.leaders : sorted.members;
  const [earliest] = [...heirs].sort((a, b) => new Date(a.joined) - new Date(b.joined));
  const chosenId = pick || earliest?.id;
  const successorOptions = [...sorted.leaders, ...sorted.members].map((m) => ({
    value: m.id,
    label: roleLabel(m.role) ? `${m.name} (${roleLabel(m.role)})` : m.name
  }));

  const body = lastMember ? (
    `You are the only member of "${group.name}". Leaving deletes the group, its tasks and its chat.`
  ) : ownerLeaving && rosterQuery.error ? (
    <ErrorState error={rosterQuery.error} onRetry={rosterQuery.retry} title="Members could not be loaded" variant="compact" />
  ) : ownerLeaving && !roster ? (
    'Loading the members…'
  ) : ownerLeaving ? (
    <div className="space-y-3">
      <p>You own "{group.name}". Pick who becomes the owner before you leave. You lose access to its tasks and chat and must rejoin.</p>
      <div className="block">
        <span className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5 font-bricolage">New owner</span>
        <Select value={chosenId} onChange={setPick} options={successorOptions} ariaLabel="New owner" align="left" />
      </div>
    </div>
  ) : (
    `You lose access to "${group.name}" and its tasks and chat, and must rejoin.`
  );

  const close = () => {
    setPick(null);
    onClose();
  };

  const handleConfirm = async () => {
    try {
      if (chosenId) await transferOwnership(group.id, chosenId);
      await leaveGroup(group.id);
      close();
      onLeft?.(group.id, { text: `Left "${group.name}"`, variant: 'danger' });
    } catch (err) {
      close();
      onError?.({ text: err.message || 'Could not leave the group', variant: 'danger' });
    }
  };

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={close}
      title={lastMember ? 'Leave and delete this group?' : 'Leave this group?'}
      body={body}
      confirmLabel="Leave group"
      destructive
      confirmDisabled={ownerLeaving && !roster}
      onConfirm={handleConfirm}
    />
  );
}
