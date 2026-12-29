import { useState, useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';
import Avatar from '../common/Avatar';
import { getUserById } from '../../services/profile';
import ErrorState from '../common/ErrorState';
import ConnectButton from '../connections/ConnectButton';
import { PRESENCE_LABELS } from '../../data/presence';
import useMediaQuery, { BELOW_MD } from '../../utils/useMediaQuery';
import { listen } from '../../utils/listen';

/**
 * PublicProfilePopover Component
 * Anchored to clicked avatar, flips at viewport edges, becomes bottom sheet below md.
 * Displays: lg avatar with presence, name, tagline, 3-line truncated bio, skill chips capped at 5 with +N more,
 * and "View full profile" (or "View your profile" if self).
 * `presence` (optional) is the host roster's live value (F-20); it wins over the loaded profile's.
 */
export default function PublicProfilePopover({
  userId,
  presence: livePresence,
  currentUserId,
  anchorEl,
  onClose,
  onNavigateToProfile,
  onNavigateToPublicProfile,
}) {
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  // A failed load (GEN-16) shows ErrorState + Retry, not "not found".
  const [loadError, setLoadError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  // Below md the card is a bottom sheet instead of an anchored popover.
  const isMobile = useMediaQuery(BELOW_MD);
  const popoverRef = useRef(null);

  // Fetch public user data
  useEffect(() => {
    let isMounted = true;
    if (!userId) return;

    setIsLoading(true);
    setLoadError(null);
    getUserById(userId)
      .then((data) => {
        if (isMounted) {
          setProfile(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setLoadError(err);
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [userId, loadAttempt]);

  // Compute anchored coordinates with edge-flipping (desktop only)
  useEffect(() => {
    if (isMobile || !anchorEl) return;

    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const popoverWidth = 280;
      // Measure the rendered card; the fallback only covers the first frame.
      // A fixed 310 left the bottom of the card below the viewport.
      const popoverHeight = popoverRef.current?.offsetHeight || 400;
      const margin = 12;

      // The desktop rail is fixed on the left; the card never goes under it.
      const sidebarW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w')) || 0;
      const minLeft = sidebarW + margin;
      let left = rect.right + margin;
      let top = rect.top;

      if (left + popoverWidth > window.innerWidth - margin) {
        // No room on the right: flip left, or drop below the anchor when the
        // left side is the sidebar (a narrow md viewport).
        const flipped = rect.left - popoverWidth - margin;
        if (flipped >= minLeft) {
          left = flipped;
        } else {
          left = Math.max(minLeft, Math.min(rect.left, window.innerWidth - popoverWidth - margin));
          top = rect.bottom + margin;
        }
      }

      // Flip upwards if clipping bottom viewport edge
      if (top + popoverHeight > window.innerHeight - margin) {
        top = Math.max(margin, window.innerHeight - popoverHeight - margin);
      }

      setCoords({ top, left });
    };

    updatePosition();
    return listen([window, 'scroll', updatePosition, true], [window, 'resize', updatePosition]);
  }, [anchorEl, isMobile, isLoading]);

  // Handle Escape key, outside clicks, and route changes
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleClickOutside = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        (!anchorEl || !anchorEl.contains(e.target))
      ) {
        onClose();
      }
    };

    const handleRouteChange = () => {
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('popstate', handleRouteChange);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, [onClose, anchorEl]);

  if (!userId) return null;

  const isOwnProfile = profile?.id === currentUserId || userId === currentUserId;

  // --- Content inside Popover ---
  const innerContent = (
    <div className="space-y-3 text-left">
      {isLoading ? (
        /* Skeleton Loading State (DESIGN.md §7) */
        <div className="space-y-3 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[var(--bg-input)] shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-28 rounded bg-[var(--bg-input)]" />
              <div className="h-3 w-36 rounded bg-[var(--bg-input)]" />
            </div>
          </div>
          <div className="space-y-1 mt-3">
            <div className="h-3 w-full rounded bg-[var(--bg-input)]" />
            <div className="h-3 w-4/5 rounded bg-[var(--bg-input)]" />
          </div>
          <div className="h-8 rounded-lg bg-[var(--bg-input)] mt-3" />
        </div>
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={() => setLoadAttempt((n) => n + 1)} title="Profile could not be loaded" variant="compact" />
      ) : profile ? (
        <>
          {/* Header: lg Avatar (56px) + Name + Presence Status */}
          <div className="flex items-start gap-3">
            <Avatar user={profile} presence={livePresence} size="lg" showPresence />
            <div className="min-w-0 flex-1">
              <h4 className="text-[16px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                {profile.name}
              </h4>
              {profile.tagline ? (
                <p className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                  {profile.tagline}
                </p>
              ) : (
                <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                  {PRESENCE_LABELS[livePresence || profile.presence] || PRESENCE_LABELS.OFFLINE}
                </p>
              )}
            </div>
          </div>

          {/* Bio: Truncated to 3 lines */}
          {profile.bio && (
            <p className="text-xs text-[var(--text-muted)] line-clamp-3 leading-relaxed">
              {profile.bio}
            </p>
          )}

          {/* Skills Chips: Capped at 5 with +N more */}
          {profile.skills && profile.skills.length > 0 && (
            <div className="pt-2 border-t border-[var(--border)]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
                Skills
              </span>
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.slice(0, 5).map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border)]"
                  >
                    {skill}
                  </span>
                ))}
                {profile.skills.length > 5 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-input)] border border-[var(--border)]">
                    +{profile.skills.length - 5} more
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Action Link: "View your profile" (own) or "View full profile" (other) */}
          <div className="pt-2 border-t border-[var(--border)]">
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onNavigateToProfile) onNavigateToProfile();
                }}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)] transition-colors flex items-center justify-center gap-1.5"
              >
                <span>View your profile</span>
                <ExternalLink size={13} />
              </button>
            ) : (
              <div className="space-y-2">
                <ConnectButton
                  userId={profile.id}
                  connection={profile.connection}
                  person={{
                    name: profile.name,
                    initials: profile.initials,
                    tagline: profile.tagline
                  }}
                  size="sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onNavigateToPublicProfile) {
                      onNavigateToPublicProfile(profile.id);
                    }
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
                >
                  <span>View full profile</span>
                  <ExternalLink size={13} />
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Empty / Not Found State */
        <div className="py-4 text-center">
          <p className="text-xs text-[var(--text-muted)]">User profile not found.</p>
        </div>
      )}
    </div>
  );

  // --- Mobile Bottom Sheet (Below md) ---
  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--modal-backdrop)] backdrop-blur-xs animate-in fade-in duration-200">
        <div
          ref={popoverRef}
          className="w-full max-w-md bg-[var(--bg-card)] border-t border-[var(--border)] rounded-t-2xl p-6 shadow-[var(--shadow-popover)] animate-in slide-in-from-bottom duration-250 relative"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg"
            aria-label="Close profile"
          >
            <X size={18} />
          </button>
          {innerContent}
        </div>
      </div>
    );
  }

  // --- Desktop Anchored Popover ---
  return (
    <div
      ref={popoverRef}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: '280px',
      }}
      className="z-50 bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-4 shadow-[var(--shadow-popover)] reveal-down"
    >
      <div className="flex justify-end -mt-1 -mr-1 mb-1">
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg transition-colors"
          aria-label="Close popover"
        >
          <X size={14} />
        </button>
      </div>
      {innerContent}
    </div>
  );
}
