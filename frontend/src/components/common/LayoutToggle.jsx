import { LayoutGrid, List } from 'lucide-react';
import { useListPrefs } from '../../utils/listPrefs';

const OPTIONS = [
  { value: 'grid', label: 'Grid', Icon: LayoutGrid },
  { value: 'list', label: 'List', Icon: List }
];

/**
 * Grid-or-list switch for the Groups, Explore and Connections results bars.
 * Reads and writes the app-wide list preference itself, so a page only has
 * to read `useListPrefs().layout` to know which markup to render.
 */
export default function LayoutToggle() {
  const { layout, setLayout } = useListPrefs();
  return (
    <div role="group" aria-label="Layout" className="inline-flex items-center p-0.5 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] shadow-xs">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={`${label} layout`}
          aria-pressed={layout === value}
          title={label}
          onClick={() => setLayout(value)}
          className={`inline-flex items-center justify-center w-10 h-10 sm:w-7 sm:h-7 rounded-[10px] transition-colors cursor-pointer ${
            layout === value
              ? 'bg-[var(--accent)] text-white'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}
