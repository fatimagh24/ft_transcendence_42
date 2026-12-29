import { useState, useEffect, useRef } from 'react';
import { User, Settings, LogOut, ChevronUp } from 'lucide-react';
import Avatar from './Avatar';

/**
 * The three account entries — Profile, Settings, Log out — shared by the
 * desktop rail popover below and the phone top-bar dropdown in Sidebar.
 * `onSelect` runs before the entry's own handler so the host can close.
 */
export function UserMenuItems({ onOpenProfile, onOpenSettings, onSignOut, onSelect }) {
  const pick = (action) => () => {
    if (onSelect) onSelect();
    if (action) action();
  };
  const itemClass = 'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left cursor-pointer text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)]';
  return (
    <>
      <button type="button" role="menuitem" onClick={pick(onOpenProfile)} className={itemClass}>
        <User size={15} className="shrink-0 text-[var(--sidebar-text-muted)]" />
        <span>Profile</span>
      </button>
      <button type="button" role="menuitem" onClick={pick(onOpenSettings)} className={itemClass}>
        <Settings size={15} className="shrink-0 text-[var(--sidebar-text-muted)]" />
        <span>Settings</span>
      </button>
      <div className="my-1 border-t border-[var(--sidebar-divider)]" />
      <button
        type="button"
        role="menuitem"
        onClick={pick(onSignOut)}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--danger)] transition-all text-left cursor-pointer hover:bg-[var(--sidebar-hover)]"
      >
        <LogOut size={15} className="text-[var(--danger)] shrink-0" />
        <span>Log out</span>
      </button>
    </>
  );
}

/**
 * Reusable User Menu Component for Sidebar Bottom
 * Renders the user card and opens an upward popover menu with Profile, Settings, and Log out.
 */
export default function UserMenu({
  currentUser,
  onOpenProfile,
  onOpenSettings,
  onSignOut,
  className = '',
  hideEmail = false,
  // Collapsed sidebar: avatar only, no name, no email, no chevron.
  compact = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  // Close on outside click, Escape, and route change
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleRouteChange = () => {
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handleRouteChange);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      {/* Upward Popover Menu */}
      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="User account menu"
          className={`absolute bottom-full mb-2 z-50 rounded-2xl p-1.5 shadow-[var(--shadow-popover)] animate-in fade-in slide-in-from-bottom-2 duration-150 ${
            compact ? 'left-0 w-52' : 'left-0 right-0'
          } bg-[var(--sidebar-bg)] border border-[var(--sidebar-border)] text-[var(--sidebar-text)]`}
        >
          <UserMenuItems
            onOpenProfile={onOpenProfile}
            onOpenSettings={onOpenSettings}
            onSignOut={onSignOut}
            onSelect={() => setIsOpen(false)}
          />
        </div>
      )}

      {/* User Card Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title="Open user menu"
        className={`w-full flex items-center p-2 rounded-2xl transition-colors text-left group cursor-pointer ${
          compact ? 'justify-center' : 'justify-between'
        } ${
          isOpen
            ? 'bg-[var(--sidebar-active)] ring-1 ring-[var(--sidebar-border)]'
            : 'hover:bg-[var(--sidebar-hover)]'
        }`}
      >
        <div className={`flex items-center overflow-hidden min-w-0 ${compact ? 'justify-center w-full' : 'gap-3.5 pl-1.5'}`}>
          <Avatar user={currentUser} size={compact ? 'sm' : 'md'} showPresence ringSurface="border-[var(--sidebar-bg)]" />
          <div className={`text-left overflow-hidden min-w-0 ${compact ? 'hidden' : ''}`}>
            <p
              className="font-bricolage text-[13px] font-bold truncate transition-colors text-[var(--sidebar-text)] group-hover:text-[var(--accent-text)]"
            >
              {currentUser?.name || 'User'}
            </p>
            {!hideEmail && (
              <p
                className="font-bricolage text-[12px] truncate text-[var(--sidebar-text-muted)]"
              >
                {currentUser?.email || ''}
              </p>
            )}
          </div>
        </div>

        <ChevronUp
          size={15}
          className={`transition-transform duration-200 shrink-0 ml-1.5 text-[var(--sidebar-text-muted)] group-hover:text-[var(--sidebar-text)] ${compact ? 'hidden' : ''} ${isOpen ? 'rotate-180 text-[var(--accent)]' : ''}`}
        />
      </button>
    </div>
  );
}
