import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays } from 'lucide-react';
import MonthNav from './MonthNav';
import useMediaQuery, { NARROW } from '../../utils/useMediaQuery';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import { closeOnOutside } from '../../utils/listen';
import useEscape from '../../utils/useEscape';
import { dayKey } from '../../utils/formatTime';

const GAP = 6;
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** "YYYY-MM-DD" in local time. Never `toISOString`, which would shift the day near midnight. */

const parse = (value) => {
  if (!value) return null;
  const [y, m, d] = String(value).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return isNaN(date.getTime()) ? null : date;
};

const MONTH_LABEL = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const DAY_LABEL = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/**
 * DateField
 *
 * The app's own date picker: a trigger styled like `Select` that opens a month
 * grid. The native `<input type="date">` renders the operating system's
 * picker, which looks like another application (D-16 reversed by the author).
 *
 * Same popover rules as Select: portalled to <body>, fixed position, flips
 * above the trigger when there is no room below, a bottom sheet on a phone,
 * closes on Escape, outside click, scroll or resize.
 *
 * Props:
 * - value       - "YYYY-MM-DD" or "" (no date)
 * - onChange("YYYY-MM-DD")
 * - min         - "YYYY-MM-DD"; earlier days are shown but cannot be picked
 * - id, ariaLabel, placeholder, className
 */
export default function DateField({
  value = '',
  onChange,
  min,
  id,
  ariaLabel = 'Date',
  placeholder = 'Pick a date',
  className = ''
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState(null);
  const selected = parse(value);
  const minDate = parse(min);
  const [cursor, setCursor] = useState(() => selected || minDate || new Date());
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const isNarrow = useMediaQuery(NARROW);

  useBodyScrollLock(open && isNarrow);
  useEscape(open, () => {
    setOpen(false);
    triggerRef.current?.focus();
  });

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    setCursor(selected || minDate || new Date());

    const trigger = triggerRef.current;
    if (isNarrow || !trigger) {
      setStyle({ position: 'fixed', left: 0, right: 0, bottom: 0, minWidth: 'var(--page-min-w)' });
    } else {
      const rect = trigger.getBoundingClientRect();
      const PANEL_H = 320;
      const openUp = window.innerHeight - rect.bottom < PANEL_H && rect.top > PANEL_H;
      setStyle({
        position: 'fixed',
        left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 8 - 288))}px`,
        ...(openUp
          ? { bottom: `${window.innerHeight - rect.top + GAP}px` }
          : { top: `${rect.bottom + GAP}px` })
      });
    }

    return closeOnOutside(() => setOpen(false), isNarrow, triggerRef, panelRef);
    // `selected` and `minDate` are fresh objects every render; the strings are the identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isNarrow, value, min]);

  // Focus the picked (or first pickable) day so arrow keys work at once.
  useEffect(() => {
    if (!open || !panelRef.current) return;
    const target =
      panelRef.current.querySelector('[aria-selected="true"]') ||
      panelRef.current.querySelector('button[data-day]:not(:disabled)');
    target?.focus();
  }, [open, cursor]);

  const pick = (d) => {
    onChange?.(dayKey(d));
    setOpen(false);
    triggerRef.current?.focus();
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = dayKey(new Date());
  const isBeforeMin = (d) => Boolean(minDate) && dayKey(d) < min;
  const cells = [];
  for (let i = 0; i < firstOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));

  // Arrow keys move between days; the grid re-renders when the month changes.
  const handleGridKey = (e, d) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = new Date(year, month, d.getDate() + step);
    if (next.getMonth() !== month) setCursor(next);
    requestAnimationFrame(() => {
      panelRef.current?.querySelector(`[data-day="${dayKey(next)}"]`)?.focus();
    });
  };

  const panel = style && (
    <>
      {isNarrow && (
        <div
          className="fixed inset-0 z-[119] bg-black/40 animate-in fade-in duration-150"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        ref={panelRef}
        role="dialog"
        aria-label={ariaLabel}
        style={style}
        className={`z-[120] p-3 bg-[var(--bg-card)] border border-[var(--border)] shadow-[var(--shadow-popover)] animate-in fade-in duration-150 ${
          isNarrow ? 'w-full rounded-t-2xl border-x-0 border-b-0 slide-in-from-bottom-3' : 'w-[288px] rounded-xl reveal-down'
        }`}
      >
        <MonthNav cursor={cursor} onChange={setCursor} label={MONTH_LABEL.format(cursor)} />

        <div className="grid grid-cols-7 gap-0.5 text-center" role="grid">
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {w}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`pad-${i}`} />;
            const v = dayKey(d);
            const isSelected = v === value;
            const disabled = isBeforeMin(d);
            return (
              <button
                key={v}
                type="button"
                data-day={v}
                disabled={disabled}
                aria-selected={isSelected}
                aria-label={DAY_LABEL.format(d)}
                onClick={() => pick(d)}
                onKeyDown={(e) => handleGridKey(e, d)}
                className={`h-10 sm:h-9 rounded-lg text-sm sm:text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-30 ${
                  isSelected
                    ? 'bg-[var(--accent)] text-white'
                    : v === today
                      ? 'text-[var(--accent)] bg-[var(--accent-tint)] hover:bg-[var(--bg-hover)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--bg-card)] border border-[var(--border)] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] focus:outline-none focus:border-[var(--accent)] transition-colors shadow-xs cursor-pointer"
      >
        <span className={`truncate ${selected ? '' : 'font-medium text-[var(--text-muted)]'}`}>
          {selected ? DAY_LABEL.format(selected) : placeholder}
        </span>
        <CalendarDays size={14} className="shrink-0 text-[var(--text-muted)]" />
      </button>

      {open && panel && typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  );
}
