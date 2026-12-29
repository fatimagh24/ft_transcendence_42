import { ArrowRight, Clock, UserPlus } from 'lucide-react';

/**
 * CardActionButton
 *
 * The centred text button at the foot of a group card ("Open workspace",
 * "Request to Join") on Home, Groups and Explore. Stops the click so the card
 * underneath does not also open. `pending` swaps it for the same "request
 * pending" pill the group detail page shows after a request is sent.
 *
 * Props:
 * - label, onClick, ariaLabel
 * - icon     - lucide component after the label (default ArrowRight, slides on hover)
 * - pending  - render the non-interactive pending pill instead
 */
export default function CardActionButton({ label, onClick, ariaLabel, icon: Icon = ArrowRight, pending = false }) {
  if (pending) {
    return (
      <div className="w-full py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--text-muted)] bg-[var(--bg-card)] border border-[var(--border)] shadow-xs">
        <Clock size={14} className="text-[var(--accent)]" />
        <span>Request pending</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      aria-label={ariaLabel}
      className="group/ws w-full py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:text-[var(--btn-primary-text)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      <span>{label}</span>
      <Icon size={14} className="transition-transform duration-200 group-hover/ws:translate-x-1.5" />
    </button>
  );
}

/**
 * A group card's button: Open workspace for a member; otherwise Join group (open group) or
 * Request to Join, and "Request pending" once asked.
 */
export function GroupAction({ group, onJoin, onOpenWorkspace }) {
  if (group.membership?.joined === true) {
    return (
      <CardActionButton
        label="Open workspace"
        ariaLabel={`Open ${group.name} workspace`}
        onClick={() => onOpenWorkspace?.(group)}
      />
    );
  }
  return (
    <CardActionButton
      label={group.membershipType === 'Open to Join' ? 'Join group' : 'Request to Join'}
      icon={UserPlus}
      ariaLabel={`Join ${group.name}`}
      pending={group.pendingRequest}
      onClick={() => onJoin(group)}
    />
  );
}
