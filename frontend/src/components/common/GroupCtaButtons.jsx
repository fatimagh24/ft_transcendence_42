import { Plus, ArrowRight } from 'lucide-react';

/**
 * GroupCtaButtons
 *
 * "Create group" + "Explore groups", the pair that appears on the Home banner,
 * the Groups banner and both empty states. It used to be copy-pasted four times
 * with different labels, casing and radii ("CREATE GROUP" vs "Create group") —
 * this is the only place that pair is written now.
 *
 * Props:
 * - onCreate, onExplore - omit one to render only the other
 * - variant   - 'banner' : stacked pills over the dark cover image
 *               'inline' : accent + surface buttons, for empty states and rows
 * - className - wrapper overrides, e.g. justify-center
 */
export default function GroupCtaButtons({ onCreate, onExplore, variant = 'inline', className = '' }) {
  const isBanner = variant === 'banner';

  const wrapper = isBanner
    ? `shrink-0 flex flex-row sm:flex-col items-stretch sm:items-end gap-2 ${className}`
    : `flex items-center gap-2.5 ${className}`;

  const createClass = isBanner
    ? 'group flex-1 sm:flex-none sm:w-[136px] px-4 py-2 rounded-full bg-[var(--accent)] hover:opacity-95 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all duration-200 shadow-md cursor-pointer hover:scale-105 active:scale-95 whitespace-nowrap'
    : 'px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bricolage text-xs font-bold hover:opacity-90 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap active:scale-95';

  const exploreClass = isBanner
    ? 'group flex-1 sm:flex-none sm:w-[136px] px-4 py-2 rounded-full bg-white/90 hover:bg-white text-[var(--media-bg)] border border-white/40 text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 shadow-md whitespace-nowrap'
    : 'px-4 py-2 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-primary)] font-bricolage text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap active:scale-95';

  return (
    <div className={wrapper}>
      {onCreate && (
        <button type="button" onClick={onCreate} className={createClass}>
          <span className="whitespace-nowrap">Create group</span>
          <Plus size={14} className="stroke-[2.5] shrink-0" />
        </button>
      )}

      {onExplore && (
        <button type="button" onClick={onExplore} className={exploreClass}>
          <span className="whitespace-nowrap">Explore groups</span>
          <ArrowRight
            size={isBanner ? 15 : 14}
            strokeWidth={2.2}
            className="transition-transform duration-200 group-hover:translate-x-1 shrink-0"
          />
        </button>
      )}
    </div>
  );
}
