import { useState, useEffect } from 'react';
import { Users, UserCheck, UserPlus, Clock, Check, X, Trash2, ArrowUpRight } from 'lucide-react';
import InlineAlert from '../common/InlineAlert';
import {
  getConnections,
  getConnectionRequests,
  acceptConnectionRequest,
  declineConnectionRequest,
  cancelConnectionRequest,
  removeConnection
} from '../../data/connections';
import { useListPrefs } from '../../utils/listPrefs';
import { formatRelativeTime, formatDueDate } from '../../utils/formatTime';
import { byName } from '../../utils/sort';
import { clickable } from '../../utils/clickable';
import EmptyState from '../common/EmptyState';
import Toast from '../common/Toast';
import Avatar from '../common/Avatar';
import ConfirmDialog from '../common/ConfirmDialog';
import PageBanner from '../common/PageBanner';
import Pagination, { PageSizePicker, usePageParam, paginate } from '../common/Pagination';
import SearchInput from '../common/SearchInput';
import LayoutToggle from '../common/LayoutToggle';
import ErrorState from '../common/ErrorState';
import { PersonCardSkeleton } from '../common/Skeleton';

/**
 * One row for all three tabs (CONN-03): the whole card is the "open profile"
 * target with a hover state and a trailing arrow; the footer holds the
 * tab-specific buttons and swallows clicks so they never open the profile.
 */
function PersonCard({ person, onOpen, meta, footer, compact = false }) {
  return (
    <div
      {...clickable(onOpen, `Open ${person.user.name}'s profile`)}
      className={`group relative bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl hover:border-[rgb(var(--accent-rgb)/0.4)] hover:shadow-md transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] ${
        compact ? 'p-3 sm:p-3.5 flex flex-wrap sm:flex-nowrap items-center gap-3' : 'p-5 flex flex-col justify-between hover:-translate-y-0.5'
      }`}
    >
      <div className={compact ? 'min-w-0 flex-1' : ''}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 text-left min-w-0 flex-1">
            {/* Presence rides on the row (contract §7); the id keys the avatar tint. */}
            <Avatar user={{ ...person.user, presence: person.presence }} size="lg" showPresence={true} />
            <div className="min-w-0">
              <div className="font-bricolage font-bold text-sm text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors flex items-center gap-1.5 truncate">
                <span className="truncate">{person.user.name}</span>
                <ArrowUpRight size={13} className="shrink-0 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">{person.tagline || 'Student at Halaqa'}</p>
              {compact && meta && <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{meta}</p>}
            </div>
          </div>
        </div>

        {!compact && meta && (
          <div className="mt-3.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Clock size={12} />
            <span>{meta}</span>
          </div>
        )}
      </div>

      {/* Buttons keep their own hover; clicks stop here. */}
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className={`flex items-center gap-2 cursor-default ${
          compact ? 'w-full sm:w-52 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-[var(--border)]' : 'mt-4 pt-3.5 border-t border-[var(--border)]'
        }`}
      >
        {footer}
      </div>
    </div>
  );
}

export default function ConnectionsView({
  onOpenPublicProfile,
  onOpenSettings
}) {
  const [activeTab, setActiveTab] = useState('connections'); // 'connections' | 'incoming' | 'outgoing'
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  // The initial load's failure (GEN-16); action failures stay inline below.
  const [loadError, setLoadError] = useState(null);
  const [connections, setConnections] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [actionInProgress, setActionInProgress] = useState({});
  const [toast, setToast] = useState(null);
  const [inlineError, setInlineError] = useState('');
  // The connection queued for removal. ConfirmDialog reads it; null means closed.
  const [removeTarget, setRemoveTarget] = useState(null);

  const showToast = (text, variant = 'success') => setToast({ text, variant });

  // `quiet`: after a refused action, the lists follow the server without a skeleton.
  const loadData = async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setLoading(true);
      setLoadError(null);
      const [connList, reqs] = await Promise.all([
        getConnections(),
        getConnectionRequests()
      ]);
      setConnections(connList || []);
      setIncomingRequests(reqs?.incoming || []);
      setOutgoingRequests(reqs?.outgoing || []);
    } catch (err) {
      if (!quiet) setLoadError(err);
    } finally {
      setLoading(false);
    }
  };

  // Refused because the other person acted meanwhile (cancelled, removed,
  // accepted): show the server's text and what is true now.
  const refused = (err, fallback) => {
    setInlineError(err.message || fallback);
    if ([403, 404, 409].includes(err.status)) loadData({ quiet: true });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAccept = async (requestId, name) => {
    setInlineError('');
    setActionInProgress((prev) => ({ ...prev, [requestId]: true }));
    try {
      const newConn = await acceptConnectionRequest(requestId);
      setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
      setConnections((prev) => [newConn, ...prev]);
      showToast(`Connected with ${name}`);
    } catch (err) {
      refused(err, 'Failed to accept request');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const handleDecline = async (requestId, name) => {
    setInlineError('');
    setActionInProgress((prev) => ({ ...prev, [requestId]: true }));
    try {
      await declineConnectionRequest(requestId);
      setIncomingRequests((prev) => prev.filter((r) => r.id !== requestId));
      showToast(`Declined request from ${name}`, 'danger');
    } catch (err) {
      refused(err, 'Failed to decline request');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const handleCancel = async (requestId, name) => {
    setInlineError('');
    setActionInProgress((prev) => ({ ...prev, [requestId]: true }));
    try {
      await cancelConnectionRequest(requestId);
      setOutgoingRequests((prev) => prev.filter((r) => r.id !== requestId));
      showToast(`Withdrew request to ${name}`, 'neutral');
    } catch (err) {
      refused(err, 'Failed to cancel request');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    const { userId, name } = removeTarget;
    setInlineError('');
    setRemoveTarget(null);
    setActionInProgress((prev) => ({ ...prev, [userId]: true }));
    try {
      await removeConnection(userId);
      setConnections((prev) => prev.filter((c) => c.user.id !== userId));
      showToast(`Removed ${name} from connections`, 'danger');
    } catch (err) {
      refused(err, 'Failed to remove connection');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [userId]: false }));
    }
  };

  // Search filters the rows already on the page by name (CONN-02). The rows
  // carry no email (contract v3.1).
  const q = searchQuery.toLowerCase().trim();
  const matchesPerson = (p) => !q || p.user.name.toLowerCase().includes(q);
  // Alphabetical inside each tab (N-03).
  const byPersonName = (rows) => [...rows].sort((a, b) => byName(a.user.name, b.user.name));
  const filteredConnections = byPersonName(connections.filter(matchesPerson));
  const filteredIncoming = byPersonName(incomingRequests.filter(matchesPerson));
  const filteredOutgoing = byPersonName(outgoingRequests.filter(matchesPerson));

  // Every connections list is a bare array (contract §1.7), so the active
  // tab's rows are cut into pages here. The three tabs share one ?page=.
  const [page, setPage] = usePageParam();
  const { pageSize, layout } = useListPrefs();
  const compact = layout === 'list';
  const gridClass = compact ? 'flex flex-col gap-3' : 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4';
  const pagedConnections = paginate(filteredConnections, page, pageSize);
  const pagedIncoming = paginate(filteredIncoming, page, pageSize);
  const pagedOutgoing = paginate(filteredOutgoing, page, pageSize);
  const [pagedActive, activeTotal] =
    activeTab === 'connections'
      ? [pagedConnections, filteredConnections.length]
      : activeTab === 'incoming'
        ? [pagedIncoming, filteredIncoming.length]
        : [pagedOutgoing, filteredOutgoing.length];

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans transition-colors duration-200">
      <Toast message={toast} onClose={() => setToast(null)} />

      {/* Same banner as Home, Groups and Explore (CONN-04) */}
      <PageBanner
        image="/assets/banner-connections.webp"
        title="Connections"
        subtitle="Grow and manage your network of classmates, peers, and collaborators."
        onOpenSettings={onOpenSettings}
      />

      <div className="w-full px-4 sm:px-10 lg:px-12 py-5 sm:py-8">
      {/* Search: same control, place and size as Explore (run 30) */}
      <div className="mb-4">
        <SearchInput
          id="connections-search-input"
          value={searchQuery}
          onChange={setSearchQuery}
          ariaLabel="Search connections"
          placeholder="Search by name"
        />
      </div>

      {/* Tabs, with the counts pinned right above them (run 30) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {/* Counts sit in the tab bar itself, one cell above each tab, same
            column width, no gap (author's note, run 30). */}
        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-x-1.5 gap-y-2 p-1.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl text-center">
          <span className="text-[11px] font-semibold text-[var(--accent)] leading-none pt-2 px-2 tabular-nums">{connections.length} Connected</span>
          <span className={`text-[11px] font-semibold leading-none pt-2 px-2 tabular-nums ${incomingRequests.length > 0 ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`}>{incomingRequests.length} Pending</span>
          <span className="text-[11px] font-semibold text-[var(--text-muted)] leading-none pt-2 px-2 tabular-nums">{outgoingRequests.length} Sent</span>
          <button
            type="button"
            onClick={() => setActiveTab('connections')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-w-0 overflow-hidden ${
              activeTab === 'connections'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <UserCheck size={15} className="hidden sm:block shrink-0" />
            <span>Connections</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('incoming')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-w-0 overflow-hidden ${
              activeTab === 'incoming'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <UserPlus size={15} className="hidden sm:block shrink-0" />
            <span>Incoming</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('outgoing')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-w-0 overflow-hidden ${
              activeTab === 'outgoing'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Clock size={15} className="hidden sm:block shrink-0" />
            <span><span className="sm:hidden">Sent</span><span className="hidden sm:inline">Sent Requests</span></span>
          </button>
        </div>

        </div>

        <div className="flex items-center gap-2 sm:gap-3">
        {!loading && !loadError && <PageSizePicker total={activeTotal} onPageChange={setPage} />}
        <LayoutToggle />
        </div>
      </div>

      <InlineAlert message={inlineError} onDismiss={() => setInlineError('')} className="mt-4" />

      {/* Main Content Area */}
      {loading ? (
        <PersonCardSkeleton count={6} compact={compact} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={() => loadData()} title="Connections could not be loaded" />
      ) : activeTab === 'connections' ? (
        /* TAB 1: CONNECTIONS */
        filteredConnections.length === 0 ? (
          <EmptyState
            icon={Users}
            title={searchQuery ? 'No matching connections' : 'No connections yet'}
            description={
              searchQuery
                ? `No people matched "${searchQuery}". Try a different search.`
                : 'Connect with peers in your study groups or through explore to collaborate and share notes.'
            }
          />
        ) : (
          <div className={gridClass}>
            {pagedConnections.items.map((person) => (
              <PersonCard
                compact={compact}
                key={person.user.id}
                person={person}
                onOpen={() => onOpenPublicProfile?.(person.user.id)}
                meta={person.connectedAt ? `Connected ${formatDueDate(person.connectedAt)}` : null}
                footer={
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenPublicProfile?.(person.user.id)}
                      className="flex-1 min-w-0 h-11 sm:h-9 px-3 rounded-xl bg-[rgb(var(--accent-rgb)/0.1)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      title="Remove connection"
                      disabled={actionInProgress[person.user.id]}
                      onClick={() => setRemoveTarget({ userId: person.user.id, name: person.user.name })}
                      className="shrink-0 w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-tint)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )
      ) : activeTab === 'incoming' ? (
        /* TAB 2: INCOMING REQUESTS */
        filteredIncoming.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title={searchQuery ? 'No matching incoming requests' : 'No incoming requests'}
            description="When someone sends you a connection request, you can review and accept it here."
          />
        ) : (
          <div className={gridClass}>
            {pagedIncoming.items.map((req) => (
              <PersonCard
                compact={compact}
                key={req.id}
                person={{ ...req, tagline: req.tagline || 'Wants to connect with you' }}
                onOpen={() => onOpenPublicProfile?.(req.user.id)}
                meta={req.requestedAt ? `Requested ${formatRelativeTime(req.requestedAt)}` : null}
                footer={
                  <>
                    <button
                      type="button"
                      disabled={actionInProgress[req.id]}
                      onClick={() => handleAccept(req.id, req.user.name)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 sm:py-2 px-3 rounded-xl bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Check size={14} />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionInProgress[req.id]}
                      onClick={() => handleDecline(req.id, req.user.name)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 sm:py-2 px-3 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <X size={14} />
                      <span>Ignore</span>
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )
      ) : (
        /* TAB 3: OUTGOING REQUESTS */
        filteredOutgoing.length === 0 ? (
          <EmptyState
            icon={Clock}
            title={searchQuery ? 'No matching sent requests' : 'No pending sent requests'}
            description="Requests you send to other users will appear here until they accept or decline."
          />
        ) : (
          <div className={gridClass}>
            {pagedOutgoing.items.map((req) => (
              <PersonCard
                compact={compact}
                key={req.id}
                person={{ ...req, tagline: req.tagline || 'Halaqa member' }}
                onOpen={() => onOpenPublicProfile?.(req.user.id)}
                meta={req.requestedAt ? `Sent ${formatRelativeTime(req.requestedAt)}` : null}
                footer={
                  <>
                    <span className="text-[11px] font-semibold text-[var(--warning)] bg-[var(--warning-tint)] px-2.5 py-1 rounded-lg">
                      Pending
                    </span>
                    <button
                      type="button"
                      disabled={actionInProgress[req.id]}
                      onClick={() => handleCancel(req.id, req.user.name)}
                      className="ml-auto py-1.5 px-3 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] text-[var(--text-muted)] text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      Withdraw
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )
      )}

      {!loading && !loadError && (
        <Pagination page={pagedActive.page} total={activeTotal} onChange={setPage} className="mt-8" />
      )}

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove connection?"
        body={`${removeTarget?.name || 'This person'} will be removed from your connections. You can send a new request later.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleRemove}
      />
      </div>
    </div>
  );
}
