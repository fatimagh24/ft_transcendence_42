import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Settings, X } from 'lucide-react';
import {
  useNotifications,
  markNotificationsRead,
  markAllNotificationsRead,
  deleteNotification,
  notificationHref
} from '../../data/notifications';
import { formatRelativeTime } from '../../utils/formatTime';
import { goTo } from '../../utils/navigate';
import { clickable, pressKeys } from '../../utils/clickable';
import { listen } from '../../utils/listen';

/**
 * Universal Notification Menu component.
 * Features:
 * - Glassmorphic button matching Group Details page
 * - Floating glassmorphic popover dropdown
 * - Unread notification indicator
 * - "Mark all read" action
 * - Settings link (opens /settings/notifications)
 * - One list for every bell (data/notifications.js), live from the server
 * - Accessible click-outside and Escape key dismissal
 *
 * WHY THE POPOVER IS PORTALLED TO document.body:
 * An ancestor carrying `backdrop-filter` (e.g. the `backdrop-blur-md` sticky
 * header in GroupDetailView) establishes a new BACKDROP ROOT. A descendant's
 * own backdrop-filter can then only sample what is painted inside that root,
 * so `.glass-panel`'s blur silently stops working and the panel looks flat and
 * see-through on that page while looking correctly frosted everywhere else.
 * Rendering the panel into document.body takes it out of any such root, so the
 * glass renders identically on every screen. Do NOT convert this back to an
 * absolutely-positioned child.
 *
 * @param {Object} props
 * @param {Function} [props.onOpenSettings] - Optional handler to route to notification settings
 * @param {Function} [props.onNotificationClick] - Optional callback when clicking a notification
 * @param {string} [props.className] - Extra wrapper classes
 * @param {string} [props.buttonClassName] - Replaces the trigger's classes entirely.
 *        The dark mobile sidebar bar needs `glass-control-dark`; the light pages
 *        need `glass-control`. The POPOVER is deliberately the same on both — it
 *        is portalled to document.body and is the app's one notification surface.
 * @param {number} [props.iconSize] - Bell size; 17 on the light pages, 18 in the mobile bar
 */
export default function NotificationMenu({
  onOpenSettings,
  onNotificationClick,
  className = '',
  buttonClassName = '',
  iconSize = 17
}) {
  const [open, setOpen] = useState(false);
  // Opens with the profile popover's fade + short slide and closes at once
  // (GENTOP-01). Not `reveal-down`: its clip-path makes Chromium draw the
  // glass backdrop-filter as a square behind the rounded corners.
  const closeMenu = useCallback(() => setOpen(false), []);
  const openMenu = useCallback(() => setOpen(true), []);
  const notifications = useNotifications();
  // null until measured: rendering at a guessed {0,0} first painted the panel
  // in the top-right corner of the viewport and let it jump under the bell on
  // the next frame, which read as a glitchy fly-in.
  const [position, setPosition] = useState(null);
  const containerRef = useRef(null);
  const panelRef = useRef(null);

  // Anchor the portalled panel under the bell button
  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setPosition({
      top: rect.bottom + 12,
      right: Math.max(8, window.innerWidth - rect.right)
    });
  }, []);

  // Measure before paint, not after, so the panel's first frame is already in
  // the right place.
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    updatePosition();
    // `true` so scrolling inside any nested container repositions the panel too
    return listen([window, 'scroll', updatePosition, true], [window, 'resize', updatePosition]);
  }, [open, updatePosition]);

  // Listen for outside clicks and Escape key to close popover
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e) {
      const inButton = containerRef.current && containerRef.current.contains(e.target);
      // The panel lives in a portal, so it is NOT inside containerRef — check it separately
      const inPanel = panelRef.current && panelRef.current.contains(e.target);
      if (!inButton && !inPanel) {
        closeMenu();
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        closeMenu();
      }
    }

    return listen([document, 'mousedown', handleClickOutside], [document, 'keydown', handleKeyDown]);
  }, [open]);

  const unreadCount = notifications.reduce((count, n) => count + (n.read ? 0 : 1), 0);
  const hasUnread = unreadCount > 0;

  const handleMarkAllRead = (e) => {
    e.stopPropagation();
    markAllNotificationsRead();
  };

  const handleOpenSettings = (e) => {
    e.stopPropagation();
    closeMenu();
    if (onOpenSettings) {
      onOpenSettings('notifications');
    } else {
      goTo('/settings/notifications');
    }
  };

  // The × on a row (contract §10.3 DELETE): the row goes, the menu stays open.
  const handleDelete = (e, notification) => {
    e.stopPropagation();
    deleteNotification(notification.id);
  };

  const handleItemClick = (notification) => {
    closeMenu();
    markNotificationsRead([notification.id]);
    if (onNotificationClick) {
      onNotificationClick(notification);
      return;
    }
    // Opening a notification takes you to what it is about (ADD-07): the
    // row's target, or its group when it has none.
    const href = notificationHref(notification);
    if (href) goTo(href);
  };

  const panel = position && (
    <div
      ref={panelRef}
      role="menu"
      aria-label="Notifications"
      style={{ top: `${position.top}px`, right: `${position.right}px` }}
      className="glass-panel fixed w-72 sm:w-80 rounded-[26px] p-4 z-[100] text-left animate-in fade-in slide-in-from-top-2 duration-200"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleOpenSettings}
            title="Notification settings"
            aria-label="Notification settings"
            className="p-1 -ml-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer flex items-center justify-center"
          >
            <Settings size={14} />
          </button>
          <span className="font-bricolage text-xs font-bold text-[var(--text-primary)]">
            Notifications
          </span>
          {unreadCount > 0 && (
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-[var(--accent)] text-white shrink-0">
              {unreadCount}
            </span>
          )}
        </div>
        {hasUnread && (
          <span
            {...clickable(handleMarkAllRead)}
            className="text-[11px] text-[var(--accent)] font-semibold cursor-pointer hover:underline select-none"
          >
            Mark all read
          </span>
        )}
      </div>

      {/* Notification List (No visible scrollbar, clean display) */}
      <div className="space-y-2 max-h-[340px] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {notifications.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)] font-bricolage">
            You're all caught up
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              role="menuitem"
              tabIndex={0}
              aria-label={`${n.read ? 'Read' : 'Unread'}: ${n.title}`}
              className={`group/row relative p-2 pl-3.5 pr-7 rounded-xl transition-colors text-left text-xs cursor-pointer select-none ${
                n.read
                  ? 'hover:bg-[var(--bg-hover)]'
                  : 'bg-[var(--accent-tint)] hover:bg-[var(--bg-hover)]'
              }`}
              onClick={() => handleItemClick(n)}
              onKeyDown={pressKeys(() => handleItemClick(n))}
            >
              {/* Tint alone is easy to miss in dark mode, and invisible to
                  anyone who cannot separate the two surfaces — the dot is the
                  part that actually reads as "unread". */}
              {!n.read && (
                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              )}
              <p
                className={`line-clamp-1 text-[var(--text-primary)] ${
                  n.read ? 'font-medium' : 'font-bold'
                }`}
              >
                {n.title}
              </p>
              <div className="flex items-center justify-between mt-1 text-[11px] text-[var(--text-muted)]">
                <span className="truncate pr-2">{n.groupName}</span>
                <span className="shrink-0">{formatRelativeTime(n.time)}</span>
              </div>
              {/* Always visible: a tap has no hover to reveal it. */}
              <button
                type="button"
                onClick={(e) => handleDelete(e, n)}
                onKeyDown={(e) => e.stopPropagation()}
                title="Delete notification"
                aria-label={`Delete notification: ${n.title}`}
                className="absolute right-1.5 top-1.5 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Notification Button with Glassmorphism */}
      <button
        type="button"
        onClick={() => (open ? closeMenu() : openMenu())}
        className={buttonClassName || 'glass-control p-3 rounded-[20px] text-[var(--text-primary)] cursor-pointer flex items-center justify-center hover:scale-105 active:scale-95 relative transition-all'}
        title="Notifications"
        aria-label="View notifications"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Bell size={iconSize} className={buttonClassName ? undefined : 'text-[var(--text-primary)]'} strokeWidth={2} />
        {hasUnread && (
          <span className={`absolute rounded-full bg-[var(--notification-dot)] ${buttonClassName ? 'top-1.5 right-1.5 w-2 h-2' : 'top-2 right-2 w-2.5 h-2.5'}`} />
        )}
      </button>

      {/* Notifications Popover Dropdown — portalled out of any backdrop root */}
      {open && panel && typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  );
}
