import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Home, Users, Compass, Link, Menu, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import NotificationMenu from './NotificationMenu';
import UserMenu, { UserMenuItems } from './UserMenu';
import Avatar from './Avatar';
import { isSidebarCollapsed, toggleSidebarCollapsed, subscribeSidebarCollapsed } from '../../utils/sidebar';

/**
 * Shared Persistent Sidebar Component
 * Stays mounted continuously across page transitions to ensure:
 * 1. Fluid sliding pill animation between navigation items
 * 2. Static, flicker-free shared layout unaffected by page view transitions
 */
export default function Sidebar({
  activeNav = 'Home',
  onNavigate,
  currentUser,
  onOpenProfile,
  onOpenSettings,
  onSignOut,
}) {
  // Phone only: the topbar opens dropdowns rather than a slide-in drawer.
  // Desktop only: the rail collapses to icons. The width itself is published
  // as --sidebar-w so every page's left margin follows without prop drilling.
  const [collapsed, setCollapsed] = useState(isSidebarCollapsed);
  useEffect(() => subscribeSidebarCollapsed(setCollapsed), []);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);

  // Sidebar navigation items
  const navItems = [
    { name: 'Home', icon: Home },
    { name: 'Groups', icon: Users },
    { name: 'Explore', icon: Compass },
    { name: 'Connections', icon: Link }
  ];

  const navRefs = useRef({});
  const [indicatorStyle, setIndicatorStyle] = useState({ top: 0, height: 44, opacity: 0 });

  // Update sliding indicator position on nav change
  useLayoutEffect(() => {
    const activeEl = navRefs.current[activeNav];
    if (activeEl) {
      setIndicatorStyle({
        top: activeEl.offsetTop,
        height: activeEl.offsetHeight,
        opacity: 1
      });
    } else {
      setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
    }
  }, [activeNav]);

  useEffect(() => {
    const updatePosition = () => {
      const activeEl = navRefs.current[activeNav];
      if (activeEl) {
        setIndicatorStyle({
          top: activeEl.offsetTop,
          height: activeEl.offsetHeight,
          opacity: 1
        });
      }
    };

    updatePosition();
    const rafId = requestAnimationFrame(updatePosition);
    const timer = setTimeout(updatePosition, 50);

    window.addEventListener('resize', updatePosition);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
    };
  }, [activeNav]);

  useEffect(() => {
    if (!mobileNavOpen && !mobileAccountOpen) return;

    const closeAll = () => {
      setMobileNavOpen(false);
      setMobileAccountOpen(false);
    };
    const handleClickOutside = (e) => {
      if (!e.target.closest('[data-popover]')) closeAll();
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeAll();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', closeAll);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', closeAll);
    };
  }, [mobileNavOpen, mobileAccountOpen]);

  // Handle nav item click
  const handleItemClick = (itemName) => {
    setMobileNavOpen(false);
    setMobileAccountOpen(false);
    if (onNavigate) {
      onNavigate(itemName);
    }
  };

  return (
    <>
      {/* ========================================================================= */}
      {/* MOBILE TOPBAR (PHONE VIEWPORT ONLY) */}
      {/* ========================================================================= */}
      <div
        className="md:hidden flex items-center justify-between px-5 py-3.5 bg-[var(--sidebar-bg)] border-b border-[var(--sidebar-border)] sticky top-0 z-40"
      >
        {/* Left: avatar (account menu) with the wordmark beside it (NAV-01) */}
        <div className="relative flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-popover
            onClick={() => {
              setMobileAccountOpen((v) => !v);
              setMobileNavOpen(false);
            }}
            aria-label="Account menu"
            aria-expanded={mobileAccountOpen}
            aria-haspopup="menu"
            className={`rounded-full transition-all cursor-pointer hover:scale-105 active:scale-95 flex items-center justify-center ${
              mobileAccountOpen ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--sidebar-bg)]' : ''
            }`}
          >
            <Avatar user={currentUser} size="md" showPresence={true} ringSurface="border-[var(--sidebar-bg)]" />
          </button>
          <span className="font-bricolage font-extrabold text-base tracking-tight text-[var(--sidebar-text)] truncate select-none">
            Halaqa
          </span>

          {/* Account dropdown anchored under the avatar on the left */}
          {mobileAccountOpen && (
            <div
              data-popover
              role="menu"
              aria-label="Account"
              className="glass-panel-dark absolute left-0 top-full mt-3 w-60 rounded-[26px] p-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-200"
            >
              <div className="flex items-center gap-3 px-2.5 py-2.5 mb-1 border-b border-white/15">
                <Avatar user={currentUser} size="sm" ringSurface="border-[var(--sidebar-bg)]" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--sidebar-text)] truncate">
                    {currentUser?.name || 'User'}
                  </p>
                  <p className="text-[11px] text-[var(--sidebar-text-muted)] truncate">
                    {currentUser?.email || ''}
                  </p>
                </div>
              </div>

              <UserMenuItems
                onOpenProfile={onOpenProfile}
                onOpenSettings={onOpenSettings}
                onSignOut={onSignOut}
                onSelect={() => setMobileAccountOpen(false)}
              />
            </div>
          )}
        </div>

        {/* Right: Notifications Button placed next to the Nav List Button */}
        <div className="relative flex items-center gap-2.5">
          {/* Notifications — the shared menu, same one every other screen mounts */}
          <NotificationMenu
            onOpenSettings={onOpenSettings}
            iconSize={18}
            buttonClassName="glass-control-dark relative p-2.5 rounded-2xl text-[var(--sidebar-text)] cursor-pointer hover:scale-105 active:scale-95 flex items-center justify-center"
          />

          {/* Nav list button */}
          <button
            data-popover
            onClick={() => {
              setMobileNavOpen((v) => !v);
              setMobileAccountOpen(false);
            }}
            className="glass-control-dark relative p-2.5 rounded-2xl text-[var(--sidebar-text)] cursor-pointer hover:scale-105 active:scale-95"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileNavOpen}
            aria-haspopup="menu"
          >
            {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          {/* ---------- Nav dropdown, anchored under the nav button ---------- */}
          {mobileNavOpen && (
            <div
              data-popover
              role="menu"
              aria-label="Navigation"
              className="glass-panel-dark absolute right-0 top-full mt-3 w-56 origin-top-right rounded-[26px] p-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.name;
                return (
                  <button
                    key={item.name}
                    role="menuitem"
                    onClick={() => handleItemClick(item.name)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'text-white/70 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.8} className="shrink-0" />
                    <span className="whitespace-nowrap">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* LEFT SIDEBAR - PERSISTENT DARK NAVY DESIGN */}
      {/* ========================================================================= */}
      <aside
        id="persistent-sidebar"
        className="hidden md:flex fixed inset-y-0 left-0 z-30 w-[var(--sidebar-w,16rem)] bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)] flex-col justify-between transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
      >
        {/* Sidebar Top: Logo + Navigation */}
        <div className={`min-h-0 overflow-y-auto ${collapsed ? 'px-3 py-6' : 'p-6'}`}>
          <div className={`flex items-center mb-8 ${collapsed ? 'justify-center' : 'gap-3'}`}>
            <img
              src="/assets/logo-white.webp"
              alt="Halaqa Logo"
              className="w-10 h-10 object-contain shrink-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.nextSibling.style.display = 'flex';
              }}
            />
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[var(--brand-logo-start)] to-[var(--brand-logo-end)] items-center justify-center text-[var(--media-text)] hidden text-sm font-bold shrink-0">
              H
            </div>
            {!collapsed && (
              <>
                <span className="font-bricolage font-extrabold text-xl tracking-tight text-[var(--sidebar-text)] whitespace-nowrap">
                  Halaqa
                </span>
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  aria-label="Collapse navigation"
                  title="Collapse navigation"
                  className="ml-auto p-1.5 rounded-lg text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] transition-colors cursor-pointer"
                >
                  <PanelLeftClose size={18} />
                </button>
              </>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Expand navigation"
              title="Expand navigation"
              className="w-full flex items-center justify-center p-2 mb-4 rounded-lg text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] transition-colors cursor-pointer"
            >
              <PanelLeftOpen size={18} />
            </button>
          )}

          {/* Navigation Items with Sliding Pill Indicator */}
          <nav className="relative space-y-1">
            {/* Sliding Pill Indicator */}
            <div
              className="absolute left-0 right-0 rounded-xl bg-[var(--sidebar-active)] pointer-events-none transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                top: 0,
                transform: `translateY(${indicatorStyle.top}px)`,
                height: `${indicatorStyle.height}px`,
                opacity: indicatorStyle.opacity
              }}
            />

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.name;
              return (
                <button
                  key={item.name}
                  ref={(el) => (navRefs.current[item.name] = el)}
                  onClick={() => handleItemClick(item.name)}
                  title={collapsed ? item.name : undefined}
                  className={`relative z-10 w-full flex items-center py-3 rounded-xl text-sm font-semibold tracking-wide transition-colors duration-200 select-none cursor-pointer ${
                    collapsed ? 'px-0 justify-center' : 'px-4'
                  } ${
                    isActive
                      ? 'text-[var(--sidebar-text)] font-bold'
                      : 'text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)]'
                  }`}
                >
                  <div className={`flex items-center ${collapsed ? '' : 'gap-3.5'}`}>
                    <Icon
                      size={19}
                      strokeWidth={1.8}
                      className={`transition-colors duration-200 ${
                        isActive ? 'text-[var(--sidebar-text)]' : 'text-[var(--sidebar-text-muted)]'
                      }`}
                    />
                    {!collapsed && <span className="whitespace-nowrap">{item.name}</span>}
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Bottom: User Profile Button */}
        <div className={`border-t border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] ${collapsed ? 'p-2' : 'p-4'}`}>
          <UserMenu
            currentUser={currentUser}
            hideEmail={true}
            compact={collapsed}
            onOpenProfile={onOpenProfile}
            onOpenSettings={onOpenSettings}
            onSignOut={onSignOut}
          />
        </div>
      </aside>

    </>
  );
}
