import { useState, useEffect } from 'react';
import { UserPlus, Clock, Check, UserMinus, Loader2 } from 'lucide-react';
import {
  sendConnectionRequest,
  acceptConnectionRequest,
  removeConnection
} from '../../data/connections';
import ConfirmDialog from '../common/ConfirmDialog';
import { getMe } from '../../utils/session';
import { getUserById } from '../../services/profile';

/**
 * ConnectButton — the single Connect control, LinkedIn-style.
 *
 * One component so the profile page and the profile popover can never drift
 * apart. It owns the four-state machine and nothing else:
 *
 *   NONE        -> "Connect"            sends a request
 *   PENDING_OUT -> "Pending"            disabled; you already asked
 *   PENDING_IN  -> "Accept"             they asked you first; accept instead of
 *                                       sending a duplicate (the server answers 409)
 *   CONNECTED   -> "Remove connection"  confirms first
 *
 * Renders nothing for your own profile. The state comes from the profile
 * payload's `connection` (contract §2.2), never from a second read: the
 * request id it carries is what Accept addresses. When the server refuses
 * because things changed meanwhile (409: they asked you at the same moment;
 * 404 / 403: the request is gone), the person is loaded again and the button
 * shows what is true now, with the server's text under it.
 *
 * @param {Object}   props
 * @param {string}   props.userId          - the person being viewed
 * @param {{status: string, requestId: string|null}} [props.connection] - from the profile payload
 * @param {Object}   [props.person]        - { name } for the labels and the Remove dialog
 * @param {'md'|'sm'} [props.size]         - md on the profile page, sm inside the popover
 * @param {Function} [props.onChanged]     - called with the new status after any successful action
 * @param {string}   [props.className]
 */
export default function ConnectButton({
  userId,
  connection,
  person = {},
  size = 'md',
  onChanged,
  className = ''
}) {
  const [status, setStatus] = useState(connection?.status || 'NONE');
  const [requestId, setRequestId] = useState(connection?.requestId || null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Follow the payload when the viewed person changes (the popover reuses one instance).
  useEffect(() => {
    setStatus(connection?.status || 'NONE');
    setRequestId(connection?.requestId || null);
    setError('');
  }, [userId, connection]);

  if (!userId || userId === getMe()?.id) return null;

  const apply = (next) => {
    setStatus(next);
    if (onChanged) onChanged(next);
  };

  const run = async (fn, next) => {
    setError('');
    setIsBusy(true);
    try {
      await fn();
      setRequestId(null);
      apply(next);
    } catch (err) {
      setError(err?.message || 'Something went wrong');
      if ([403, 404, 409].includes(err?.status)) {
        const fresh = await getUserById(userId).catch(() => null);
        if (fresh?.connection) {
          setRequestId(fresh.connection.requestId || null);
          apply(fresh.connection.status);
        }
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnect = () => run(() => sendConnectionRequest(userId), 'PENDING_OUT');

  const handleAccept = () => {
    if (!requestId) {
      setError('That request is no longer available');
      return;
    }
    return run(() => acceptConnectionRequest(requestId), 'CONNECTED');
  };

  const handleRemove = () => {
    setConfirmOpen(false);
    return run(() => removeConnection(userId), 'NONE');
  };

  const pad = size === 'sm' ? 'py-2 px-3 text-xs' : 'py-2.5 px-5 text-sm';
  const radius = size === 'sm' ? 'rounded-lg' : 'rounded-xl sm:rounded-2xl';
  const base = `inline-flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer active:scale-95 disabled:cursor-not-allowed disabled:active:scale-100 ${pad} ${radius}`;
  const icon = size === 'sm' ? 14 : 16;

  const variants = {
    NONE: {
      label: 'Connect',
      Icon: UserPlus,
      className: `${base} bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:opacity-90 shadow-xs`,
      onClick: handleConnect,
      disabled: false
    },
    PENDING_OUT: {
      label: 'Pending',
      Icon: Clock,
      className: `${base} border border-[var(--border)] bg-[var(--bg-input)] text-[var(--text-muted)] opacity-80`,
      onClick: undefined,
      disabled: true
    },
    PENDING_IN: {
      label: 'Accept',
      Icon: Check,
      className: `${base} bg-[var(--accent)] text-white hover:opacity-90 shadow-xs`,
      onClick: handleAccept,
      disabled: false
    },
    CONNECTED: {
      label: 'Remove connection',
      Icon: UserMinus,
      className: `${base} border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] shadow-xs`,
      onClick: () => setConfirmOpen(true),
      disabled: false
    }
  };

  const variant = variants[status] || variants.NONE;
  const { Icon } = variant;
  const label = size === 'sm' && status === 'CONNECTED' ? 'Remove' : variant.label;

  return (
    <div className={`flex flex-col items-stretch gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={variant.onClick}
        disabled={variant.disabled || isBusy}
        aria-label={`${variant.label} — ${person.name || 'this person'}`}
        title={variant.label}
        className={variant.className}
      >
        {isBusy ? (
          <Loader2 size={icon} className="animate-spin" />
        ) : (
          <Icon size={icon} />
        )}
        <span>{label}</span>
      </button>

      {error && (
        <p className="text-[11px] text-[var(--danger)] font-medium leading-snug">{error}</p>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Remove connection?"
        body={`${person.name || 'This person'} will be removed from your connections. You can send a new request later.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleRemove}
      />
    </div>
  );
}
