import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Settings } from 'lucide-react';
import ShareButton from '../common/ShareButton';
import NotificationMenu from '../common/NotificationMenu';

// Over a cover photo the controls sit on an unknown image, so they get a solid
// dark scrim and white icons regardless of theme — a light "glass" fill
// disappears against a bright building. Off the cover (group settings) there is
// no photo, so they use the ordinary card tokens and flip with the theme.
// One pill treatment on both group pages — the detail page and the settings
// page must not drift. A solid dark scrim with white icons reads on any cover
// photo and on either theme, so it does not need a light/dark variant.
const PILL =
  'bg-black/55 hover:bg-black/70 text-white border border-white/25 backdrop-blur-sm transition-colors';
const btn = () =>
  `p-2.5 sm:p-3 rounded-2xl cursor-pointer hover:scale-105 active:scale-95 flex items-center justify-center ${PILL}`;

/** The app's Back control — the group pages' bar and the legal pages share it (N-57). */
export function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back"
      className={`inline-flex items-center gap-2.5 px-4 py-2 sm:px-5 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer group hover:scale-102 active:scale-98 shrink-0 ${PILL}`}
    >
      <ArrowLeft size={17} className="transition-transform group-hover:-translate-x-0.5" />
      <span>Back</span>
    </button>
  );
}

/**
 * GroupHeaderBar
 *
 * The sticky bar at the top of a group's pages: Back on the left, the
 * notification bell on the right, and — where they apply — the group settings
 * and share buttons. Written once so the detail page and the settings page
 * cannot drift apart.
 *
 * Props:
 * - onBack                    - omit to hide Back (list pages: bell only, run 30)
 * - onOpenSettings            - app settings, for the bell's menu
 * - onOpenGroupSettings       - omit to hide the gear
 * - sharePath                 - app path to copy; omit to hide the share button
 * - pendingCount              - badge on the gear, leaders only
 * - overlapCover              - true on the detail page, where the bar sits on
 *                               top of the hero image rather than above it
 */
export default function GroupHeaderBar({
  onBack,
  onOpenSettings,
  onOpenGroupSettings,
  sharePath,
  pendingCount = 0,
  overlapCover = false
}) {
  // The bar floats over the cover using a negative bottom margin. That margin
  // was a hardcoded 56px; the moment the buttons changed size it stopped
  // matching the bar's real height and the page background showed through as a
  // pale strip above the cover. Measure instead of guessing.
  const barRef = useRef(null);
  const [barHeight, setBarHeight] = useState(0);

  const measure = useCallback(() => {
    if (barRef.current) setBarHeight(barRef.current.offsetHeight);
  }, []);

  useLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined' || !barRef.current) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={barRef}
      style={overlapCover && barHeight ? { marginBottom: -barHeight } : undefined}
      className="sticky top-[69px] md:top-0 z-30 bg-transparent px-4 sm:px-10 lg:px-12 py-2 sm:py-2.5 flex items-center justify-between gap-2"
    >
      {onBack ? <BackButton onClick={onBack} /> : <span />}

      <div className="flex items-center gap-2">
        {/* Below md the Sidebar's phone topbar already shows the bell on every
            route, this one included — two bells, stacked. One bell per screen,
            always in the same place: the topbar owns it on a phone. */}
        <div className="hidden md:flex">
          <NotificationMenu
            onOpenSettings={onOpenSettings}
            buttonClassName={`${btn()} rounded-[20px] relative`}
          />
        </div>

        {onOpenGroupSettings && (
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={onOpenGroupSettings}
              className={btn()}
              title="Group settings"
              aria-label="Group settings"
            >
              <Settings size={17} />
            </button>
            {pendingCount > 0 && (
              <span
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[var(--accent)] text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-md border-2 border-[var(--bg-card)] pointer-events-none"
                aria-label={`${pendingCount} pending join requests`}
              >
                {pendingCount}
              </span>
            )}
          </div>
        )}

        {sharePath && <ShareButton path={sharePath} className={btn()} title="Share group" />}
      </div>
    </div>
  );
}
