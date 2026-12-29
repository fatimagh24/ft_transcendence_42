import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import useMediaQuery, { NARROW } from '../../utils/useMediaQuery';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import { closeOnOutside } from '../../utils/listen';

const MENU_MAX_HEIGHT = 240;
const GAP = 6;

/**
 * Select
 *
 * The app's own dropdown. A native <select> renders the operating system's
 * menu, which ignores every token in the design system and looks like a
 * different application on Windows — so nothing user-facing uses one.
 *
 * The menu is portalled to <body> and positioned with fixed coordinates for
 * two reasons: a scrolling or transformed ancestor used to clip it, and the
 * floating "Save changes" bar in Settings (z-40, fixed) painted over it. It
 * also flips above the trigger when there is not enough room below, so a
 * control near the bottom of the page still shows its whole list.
 *
 * Keyboard (native <select> parity, so replacing one loses nothing):
 * Enter/Space/ArrowDown open, ArrowUp/ArrowDown move, Home/End jump,
 * typing letters jumps to the matching option, Enter picks, Escape closes
 * and returns focus to the trigger, Tab closes and moves on.
 *
 * Props:
 * - value
 * - onChange(value)
 * - options   - [{ value, label }] or plain strings
 * - ariaLabel
 * - id        - put on the trigger so a <label htmlFor> points at it
 * - disabled
 * - size      - 'sm' (inline rows) | 'md' (default)
 * - align     - 'left' | 'right' (which edge the menu lines up with)
 * - className - wrapper overrides, e.g. a fixed width
 */
const TYPEAHEAD_RESET_MS = 600;

export default function Select({
  value,
  onChange,
  options = [],
  ariaLabel = 'Select an option',
  id,
  disabled = false,
  size = 'md',
  align = 'right',
  className = ''
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const isNarrow = useMediaQuery(NARROW);
  const typeahead = useRef({ query: '', at: 0 });

  // The phone sheet covers the screen; the page behind it must not scroll.
  useBodyScrollLock(open && isNarrow);

  const items = useMemo(
    () => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
    [options]
  );
  const selected = items.find((o) => o.value === value);

  const position = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    // Phone: the menu is a sheet pinned to the viewport, not to the
    // trigger. There is nothing to recompute while scrolling, which is
    // exactly what used to make it lag behind.
    if (isNarrow) {
      setMenuStyle({
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        minWidth: 'var(--page-min-w)',
        maxHeight: '60dvh',
        transformOrigin: 'bottom'
      });
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    const above = rect.top;
    // Flip up when the list would not fit below but does fit above.
    const openUp = below < Math.min(MENU_MAX_HEIGHT, 160) && above > below;
    const maxHeight = Math.min(MENU_MAX_HEIGHT, (openUp ? above : below) - GAP * 2);

    setMenuStyle({
      position: 'fixed',
      minWidth: `${rect.width}px`,
      maxWidth: 'calc(100vw - 16px)',
      maxHeight: `${Math.max(120, maxHeight)}px`,
      ...(openUp
        ? { bottom: `${window.innerHeight - rect.top + GAP}px` }
        : { top: `${rect.bottom + GAP}px` }),
      ...(align === 'left' ? { left: `${rect.left}px` } : { right: `${window.innerWidth - rect.right}px` }),
      transformOrigin: openUp ? 'bottom' : 'top'
    });
  }, [align, isNarrow]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    position();
    setActiveIndex(Math.max(0, items.findIndex((o) => o.value === value)));

    // The menu is fixed-positioned, so any scroll or resize behind it leaves
    // it hanging in mid-air until the next reposition — it visibly floated
    // and snapped back. Closing is what a native <select> popup does and
    // needs no chase. Resizing closes for the same reason, and because a
    // resize reflow fires scroll events of its own: repositioning through
    // one and closing through the other made it close only sometimes.
    // Scrolling the menu's own list is not a page scroll and must not close it.
    return closeOnOutside(() => setOpen(false), isNarrow, triggerRef, menuRef);
  }, [open, items, value, position, isNarrow]);

  // Keep the highlighted option visible, as a native menu does on a long list.
  useEffect(() => {
    if (!open || !menuRef.current) return;
    const active = menuRef.current.querySelector('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  // The menu is w-max, so its width is not known until it is in the DOM.
  // Pull it back inside the viewport once it is.
  //
  // This nudges the node directly instead of setting state. React counts
  // updates scheduled from a layout effect and does not reset that count
  // between events, so a state write here survived one resize but threw
  // "Maximum update depth exceeded" part way through a slow drag of the
  // window edge, where the effect runs on every resize event. React owns
  // the same property again on the next `menuStyle`, and this effect runs
  // again with it, so the correction is never lost.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (isNarrow || !open || !menuStyle || !menu) return;
    const rect = menu.getBoundingClientRect();
    const GUTTER = 8;
    // One clamp, not two: pulling the right edge in and then pushing the
    // left edge back out let the two fight over the last pixel. The left
    // gutter wins when the menu is too wide to fit.
    const maxLeft = window.innerWidth - GUTTER - rect.width;
    const shift = Math.max(GUTTER, Math.min(rect.left, maxLeft)) - rect.left;
    if (Math.abs(shift) < 1) return;
    if (menuStyle.left !== undefined) {
      menu.style.left = `${parseFloat(menuStyle.left) + shift}px`;
    } else {
      menu.style.right = `${parseFloat(menuStyle.right) - shift}px`;
    }
  }, [open, menuStyle, isNarrow]);

  const choose = (option) => {
    onChange?.(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  /**
   * Type-ahead: a native <select> jumps to the option starting with what you
   * type, and keeps extending the search while you keep typing.
   */
  const handleTypeahead = (char) => {
    const now = Date.now();
    const state = typeahead.current;
    state.query = now - state.at > TYPEAHEAD_RESET_MS ? char : state.query + char;
    state.at = now;

    const query = state.query.toLowerCase();
    const from = state.query.length === 1 ? activeIndex + 1 : activeIndex;
    // Start after the current option so repeating one letter cycles matches.
    for (let step = 0; step < items.length; step += 1) {
      const index = (from + step) % items.length;
      if (String(items[index].label).toLowerCase().startsWith(query)) {
        setActiveIndex(index);
        return;
      }
    }
  };

  const isPrintable = (e) => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      } else if (isPrintable(e) && e.key !== ' ') {
        e.preventDefault();
        setOpen(true);
        handleTypeahead(e.key);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(items.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const option = items[activeIndex];
      if (option) choose(option);
    } else if (isPrintable(e)) {
      e.preventDefault();
      handleTypeahead(e.key);
    }
  };

  const triggerClass =
    size === 'sm' ? 'px-3 py-1.5 text-xs rounded-xl' : 'px-3.5 py-2 text-xs sm:text-sm rounded-xl';

  const menu = menuStyle && (
    <>
      {isNarrow && (
        <div
          className="fixed inset-0 z-[119] bg-black/40 animate-in fade-in duration-150"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      <ul
        ref={menuRef}
        role="listbox"
        aria-label={ariaLabel}
        style={menuStyle}
        onKeyDown={handleKeyDown}
        className={`z-[120] overflow-y-auto overscroll-contain p-1 bg-[var(--bg-card)] border border-[var(--border)] shadow-[var(--shadow-popover)] animate-in fade-in duration-150 ${
          isNarrow
            ? 'w-full rounded-t-2xl border-x-0 border-b-0 slide-in-from-bottom-3'
            : 'w-max rounded-xl reveal-down'
        }`}
      >
        {items.map((option, index) => {
          const isSelected = option.value === value;
          return (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                data-active={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-3 sm:py-2 min-h-[44px] sm:min-h-0 rounded-lg text-sm sm:text-xs text-left transition-colors cursor-pointer ${
                  index === activeIndex
                    ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <span className={isSelected ? 'font-bold text-[var(--text-primary)]' : 'font-medium'}>
                  {option.label}
                </span>
                {isSelected && <Check size={13} className="shrink-0 text-[var(--accent)]" />}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  return (
    <div className={`relative ${className}`} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`${triggerClass} w-full flex items-center justify-between gap-2 bg-[var(--bg-card)] border border-[var(--border)] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] focus:outline-none focus:border-[var(--accent)] transition-colors shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <span className="truncate">{selected?.label ?? ''}</span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && menu && typeof document !== 'undefined' && createPortal(menu, document.body)}
    </div>
  );
}
