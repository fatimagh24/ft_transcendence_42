import { Search, X } from 'lucide-react';
import { LIMITS } from '../../data/limits';

/**
 * SearchInput
 *
 * The one search field in the app. Groups and Explore used to hand-roll their
 * own with different surfaces, paddings and icon sizes — build new search UIs
 * from this, not from a copy.
 *
 * Props:
 * - value, onChange(nextValue)
 * - placeholder
 * - id            - optional, for a label or a focus shortcut
 * - ariaLabel     - defaults to "Search"
 */
export default function SearchInput({
  value = '',
  onChange,
  placeholder = 'Search...',
  id,
  ariaLabel = 'Search'
}) {
  return (
    <div className="relative flex-1">
      <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-[var(--text-muted)]">
        <Search size={18} />
      </div>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={LIMITS.SEARCH_MAX}
        aria-label={ariaLabel}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-11 pr-10 py-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] font-bricolage text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all shadow-xs"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange?.('')}
          aria-label="Clear search"
          className="absolute inset-y-0 right-3 flex items-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
