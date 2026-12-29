import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Previous and next month around the month's name: the date picker and Home's calendar. */
export default function MonthNav({ cursor, onChange, label, className = 'mb-2', buttonSize = 'w-9 h-9' }) {
  const step = (n) => onChange(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));
  const button = `${buttonSize} flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer`;
  return (
    <div className={`flex items-center justify-between ${className}`}>
      <button type="button" onClick={() => step(-1)} aria-label="Previous month" className={button}>
        <ChevronLeft size={16} />
      </button>
      <span className="font-bricolage text-sm font-bold text-[var(--text-primary)]" aria-live="polite">
        {label}
      </span>
      <button type="button" onClick={() => step(1)} aria-label="Next month" className={button}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
