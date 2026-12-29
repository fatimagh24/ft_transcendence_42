import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import useMediaQuery, { NARROW } from '../../utils/useMediaQuery';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import { listen } from '../../utils/listen';

/**
 * FilterBar
 *
 * The Filters button and its popover, shared by Groups and Explore. The two
 * pages filter on different things, so the popover is driven by a config array
 * instead of hardcoded sections: same behaviour and look everywhere, different
 * contents per page.
 *
 * Below `sm` the popover is a bottom sheet portalled to <body>, for the same
 * reason the Select menu is: an absolutely positioned panel lives inside the
 * scrolling page, so it drifts up over the sticky topbar as you scroll and gets
 * clipped by the viewport. A sheet is anchored to the viewport and cannot.
 *
 * Props:
 * - title       - popover heading (e.g. "Filters", "Explore Filters")
 * - groups      - [{ key, label, options: string[], value, onChange }]
 *                 each renders as a labelled row of single-select chips
 * - isActive    - true when any filter is off its default; lights the button
 *                 and shows "Reset all"
 * - onReset     - clears every filter
 */
export default function FilterBar({ title = 'Filters', groups = [], isActive = false, onReset }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const panelRef = useRef(null);
  const isNarrow = useMediaQuery(NARROW);

  useBodyScrollLock(open && isNarrow);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      // The panel is portalled on phone, so it is NOT inside containerRef —
      // both have to be checked or tapping a chip would close the sheet.
      const inTrigger = containerRef.current && containerRef.current.contains(e.target);
      const inPanel = panelRef.current && panelRef.current.contains(e.target);
      if (!inTrigger && !inPanel) setOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    return listen([document, 'mousedown', handleClickOutside], [document, 'keydown', handleKeyDown]);
  }, [open]);

  const body = (
    <>
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--border)] px-1">
        <span className="font-bricolage text-xs font-bold text-[var(--text-primary)]">{title}</span>
        <div className="flex items-center gap-3">
          {isActive && (
            <button
              type="button"
              onClick={onReset}
              className="text-[11px] text-[var(--accent)] font-semibold cursor-pointer hover:underline"
            >
              Reset all
            </button>
          )}
          {isNarrow && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close filters"
              className="w-9 h-9 -mr-1 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {groups.map((group, idx) => (
        <div
          key={group.key}
          className={`space-y-2 px-1 ${idx === 0 ? 'mb-3' : 'pt-2.5 mb-3 border-t border-[var(--border)]'}`}
        >
          <span className="font-bricolage text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
            {group.label}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {group.options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => group.onChange?.(option)}
                aria-pressed={group.value === option}
                className={`inline-flex items-center px-3 py-1 min-h-[44px] sm:min-h-0 rounded-full text-xs font-bricolage transition-all cursor-pointer ${
                  group.value === option
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : 'bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text-primary)]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Filter groups"
        title="Filter groups"
        className={`px-5 py-3 rounded-2xl border text-xs font-bold font-bricolage tracking-wider flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer ${
          open || isActive
            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
            : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <SlidersHorizontal size={15} />
        <span>Filters</span>
        {isActive && <span className="w-2 h-2 rounded-full bg-white" />}
      </button>

      {open && !isNarrow && (
        <div
          ref={panelRef}
          className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-popover)] p-4 z-50 reveal-down"
        >
          {body}
        </div>
      )}

      {open && isNarrow && typeof document !== 'undefined'
        && createPortal(
          <>
            <div
              className="fixed inset-0 z-[119] bg-black/40 animate-in fade-in duration-150"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-label={title}
              className="fixed inset-x-0 bottom-0 z-[120] max-h-[75dvh] overflow-y-auto overscroll-contain bg-[var(--bg-card)] border-t border-[var(--border)] rounded-t-2xl shadow-[var(--shadow-popover)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in fade-in slide-in-from-bottom-3 duration-150"
            >
              {body}
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
