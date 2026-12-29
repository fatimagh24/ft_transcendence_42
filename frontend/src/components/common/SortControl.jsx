import { ArrowDown, ArrowUp } from 'lucide-react';
import Select from './Select';

/**
 * The app's sort control: a set of sort keys plus one direction toggle.
 *
 * Used by the dashboard "view all" dialogs (variant "bar", a full row above a
 * list) and by the Groups and Explore results bars (variant "inline", a
 * dropdown next to the count). Built once so they cannot drift apart.
 *
 * @param {{key: string, label: string}[]} options
 * @param {string} value            - active sort key
 * @param {(key: string) => void} onChange
 * @param {'asc'|'desc'} direction
 * @param {() => void} onToggleDirection
 * @param {'bar'|'inline'} variant
 */
export default function SortControl({
  options,
  value,
  onChange,
  direction,
  onToggleDirection,
  variant = 'bar'
}) {
  // No toggle when the key has no direction (Explore's relevance order).
  const directionButton = onToggleDirection && (
    <button
      type="button"
      onClick={onToggleDirection}
      aria-label={direction === 'asc' ? 'Sort ascending — switch to descending' : 'Sort descending — switch to ascending'}
      title={direction === 'asc' ? 'Ascending' : 'Descending'}
      className="inline-flex items-center justify-center shrink-0 w-11 h-11 sm:w-8 sm:h-8 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shadow-xs"
    >
      {direction === 'asc' ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
    </button>
  );

  if (variant === 'inline') {
    return (
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs text-[var(--text-muted)] whitespace-nowrap shrink-0">Sort by</span>
        <Select
          value={value}
          onChange={onChange}
          options={options.map((o) => ({ value: o.key, label: o.label }))}
          size="sm"
          ariaLabel="Sort by"
        />
        {directionButton}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap pb-3 mb-1 border-b border-[var(--border)]">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-0.5 whitespace-nowrap shrink-0">Sort by</span>
        {options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            aria-pressed={value === opt.key}
            className={`inline-flex items-center px-3 py-1.5 min-h-[44px] sm:min-h-0 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
              value === opt.key
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                : 'bg-[var(--bg-input)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {directionButton}
    </div>
  );
}
