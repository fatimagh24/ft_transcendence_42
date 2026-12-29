import { useState, useEffect } from 'react';
import {
  UserPlus,
  Clock,
  Check,
  X,
  Loader2,
  Inbox
} from 'lucide-react';
import InlineAlert from '../common/InlineAlert';
import Avatar from '../common/Avatar';
import ErrorState from '../common/ErrorState';
import { ListRowSkeleton } from '../common/Skeleton';
import ConfirmDialog from '../common/ConfirmDialog';
import { formatRelativeTime } from '../../utils/formatTime';
import {
  getJoinRequests,
  approveRequest,
  rejectRequest
} from '../../data/joinRequests';

/**
 * JoinRequestsPanel
 *
 * Props:
 * - groupId: string
 * - onApproved?: () => void    somebody new is in the group
 */
export default function JoinRequestsPanel({ groupId, onApproved, onToast }) {
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [inlineError, setInlineError] = useState('');
  // The load's own failure (GEN-16); action failures stay inline.
  const [loadError, setLoadError] = useState(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [requestToReject, setRequestToReject] = useState(null);
  const [busyRequestId, setBusyRequestId] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const loadRequests = async () => {
      setIsLoading(true);
      setInlineError('');
      setLoadError(null);
      try {
        const data = await getJoinRequests(groupId);
        if (isMounted) {
          setRequests(data);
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
      loadRequests();
    }

    return () => {
      isMounted = false;
    };
  }, [groupId, loadVersion]);

  const removeRow = (id) => setRequests((rows) => rows.filter((r) => r.id !== id));

  const handleApprove = async (request) => {
    setBusyRequestId(request.id);
    setInlineError('');
    try {
      await approveRequest(groupId, request.id);
      removeRow(request.id);
      onApproved?.();
    } catch (err) {
      // 404: another leader already answered it.
      if (err.status === 404) removeRow(request.id);
      setInlineError(err.message || 'Failed to approve request');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!requestToReject) return;
    const targetId = requestToReject.id;
    setBusyRequestId(targetId);
    setInlineError('');
    try {
      await rejectRequest(groupId, targetId);
      removeRow(targetId);
      setRequestToReject(null);
      if (onToast) onToast({ text: `Rejected ${requestToReject.user.name}'s request`, variant: 'danger' });
    } catch (err) {
      if (err.status === 404) removeRow(targetId);
      setInlineError(err.message || 'Failed to reject request');
      setRequestToReject(null);
    } finally {
      setBusyRequestId(null);
    }
  };

  return (
    <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-8 shadow-sm transition-colors space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between pb-6 border-b border-[var(--border)] gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
            <UserPlus size={22} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
              Join requests
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Review and act on student requests to join this group.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--accent-tint)] text-[var(--accent)] border border-[rgb(var(--accent-rgb)/0.2)] whitespace-nowrap shrink-0">
          {requests.length} {requests.length === 1 ? 'request' : 'requests'}
        </span>
      </div>

      {/* Inline error */}
      <InlineAlert message={inlineError} onDismiss={() => setInlineError('')} />

      {/* Content */}
      {isLoading ? (
        <ListRowSkeleton count={3} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={() => setLoadVersion((v) => v + 1)} title="Join requests could not be loaded" variant="compact" />
      ) : requests.length === 0 ? (
        <div className="py-8 flex flex-col items-center justify-center text-center px-4 rounded-xl border border-dashed border-[var(--border)] bg-[rgb(var(--bg-input-rgb)/0.3)]">
          <div className="w-10 h-10 rounded-xl bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-muted)] mb-2.5">
            <Inbox size={20} />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] font-bricolage">
            No pending requests
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1 max-w-xs leading-relaxed">
            There are currently no pending requests to join this group.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] max-h-[300px] overflow-y-auto pr-2">
          {requests.map((req) => {
            const timeAgo = req.requestedAt ? formatRelativeTime(req.requestedAt) : '';

            return (
              <div
                key={req.id}
                className="py-4 flex flex-wrap items-center gap-3 first:pt-0 last:pb-0"
              >
                {/* Requester Info */}
                <div className="flex items-center gap-3.5 min-w-0 flex-1 min-w-[10rem]">
                  <Avatar user={req.user} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                        {req.user.name}
                      </span>
                    </div>
                    {req.tagline && (
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">
                        {req.tagline}
                      </p>
                    )}
                    {timeAgo && (
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[var(--text-muted)]">
                        <Clock size={12} className="shrink-0" />
                        <span>Requested {timeAgo}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                  <button
                    type="button"
                    disabled={Boolean(busyRequestId)}
                    onClick={() => handleApprove(req)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                    aria-label={`Approve ${req.user.name}`}
                  >
                    {busyRequestId === req.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Check size={14} />
                    )}
                    <span>Approve</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(busyRequestId)}
                    onClick={() => setRequestToReject(req)}
                    className="px-3 py-1.5 rounded-xl bg-danger-tint hover:bg-danger/20 text-[var(--danger)] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    aria-label={`Reject ${req.user.name}`}
                  >
                    <X size={14} />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(requestToReject)}
        onClose={() => setRequestToReject(null)}
        title="Reject this request?"
        body={
          requestToReject
            ? `Are you sure you want to reject the join request from ${requestToReject.user.name}? They will not be added to the group.`
            : ''
        }
        confirmLabel="Reject"
        destructive={true}
        onConfirm={handleConfirmReject}
      />
    </section>
  );
}
