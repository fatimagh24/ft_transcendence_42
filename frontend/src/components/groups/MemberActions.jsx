import { useState } from 'react';
import { ArrowUp, ArrowDown, UserMinus, Crown } from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import { changeMemberRole, removeMember } from '../../data/members';
import { transferOwnership } from '../../data/groups';
import { canGroup } from '../../utils/groupPermissions';

/**
 * Controls on one member row (4.3, N-15), gated by the viewer's role through
 * `canGroup`: Promote / Demote and Transfer ownership are owner-only, Kick on
 * a leader is owner-only, Kick on a member is for owner and leaders. The
 * owner's own row gets nothing — nobody removes, demotes or kicks the owner.
 * Owns its busy state and the confirmations so both hosts — the workspace
 * Members panel and group settings — stay a one-liner.
 *
 * Props:
 * - groupId: string
 * - member: GroupMember
 * - viewerRole: 'OWNER' | 'LEADER' | 'MEMBER'   the viewer's group.membership.role
 * - onChanged: () => void          re-read the roster after a change
 * - onToast: ({ text, variant }) => void
 * - size: 'sm' | 'xs'              xs is the narrow workspace panel
 * - kickOnly: boolean              workspace panel: roles are managed in settings
 */
export default function MemberActions({ groupId, member, viewerRole, onChanged, onToast, size = 'sm', kickOnly = false }) {
  const [busy, setBusy] = useState(false);
  const [kickOpen, setKickOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const isLeader = member.role === 'LEADER';

  const showRole = !kickOnly && canGroup(viewerRole, isLeader ? 'demoteLeader' : 'promoteToLeader');
  const showTransfer = !kickOnly && isLeader && canGroup(viewerRole, 'transferOwnership');
  const showKick = canGroup(viewerRole, isLeader ? 'removeLeader' : 'removeMember');
  if (member.role === 'OWNER' || (!showRole && !showTransfer && !showKick)) return null;

  const run = async (action, doneText) => {
    setBusy(true);
    try {
      await action();
      onToast?.(doneText);
      onChanged?.();
    } catch (err) {
      onToast?.({ text: err.message || 'Something went wrong', variant: 'danger' });
    } finally {
      setBusy(false);
      setKickOpen(false);
      setTransferOpen(false);
    }
  };

  const handleRole = () =>
    run(
      () => changeMemberRole(groupId, member.id, isLeader ? 'MEMBER' : 'LEADER'),
      { text: isLeader ? `${member.name} is now a member` : `${member.name} is now a leader`, variant: 'success' }
    );

  const handleKick = () =>
    run(() => removeMember(groupId, member.id), { text: `Removed ${member.name} from the group`, variant: 'danger' });

  const handleTransfer = () =>
    run(() => transferOwnership(groupId, member.id), { text: `${member.name} is now the owner`, variant: 'success' });

  const pad = size === 'xs' ? 'h-7 px-2 text-[11px]' : 'h-8 px-3 text-xs';
  const icon = size === 'xs' ? 12 : 14;
  const neutral = `${pad} rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1`;

  return (
    <div className="flex flex-col items-end gap-1.5 shrink-0">
      <div className="flex items-center gap-1.5">
        {showRole && (
          <button
            type="button"
            disabled={busy}
            onClick={handleRole}
            aria-label={`${isLeader ? 'Demote' : 'Promote'} ${member.name}`}
            className={neutral}
          >
            {isLeader ? <ArrowDown size={icon} /> : <ArrowUp size={icon} />}
            <span>{isLeader ? 'Demote' : 'Promote'}</span>
          </button>
        )}
        {showKick && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setKickOpen(true)}
            aria-label={`Kick ${member.name}`}
            className={`${pad} rounded-lg bg-danger-tint hover:bg-danger/20 text-[var(--danger)] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1`}
          >
            <UserMinus size={icon} />
            <span>Kick</span>
          </button>
        )}
      </div>
      {/* Second line, as wide as the pair above it */}
      {showTransfer && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setTransferOpen(true)}
          aria-label={`Transfer ownership to ${member.name}`}
          className={`${neutral} w-full justify-center`}
        >
          <Crown size={icon} />
          <span>Transfer ownership</span>
        </button>
      )}

      <ConfirmDialog
        isOpen={kickOpen}
        onClose={() => setKickOpen(false)}
        title={`Kick ${member.name} from this group?`}
        body={`${member.name} loses access to the group's tasks and chat. They can request to join again.`}
        confirmLabel="Kick"
        destructive
        onConfirm={handleKick}
      />
      <ConfirmDialog
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={`Transfer ownership to ${member.name}?`}
        body={`${member.name} becomes the owner of this group and you stay a leader. Only the new owner can transfer it back.`}
        confirmLabel="Transfer ownership"
        onConfirm={handleTransfer}
      />
    </div>
  );
}
