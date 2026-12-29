import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { goTo } from '../../utils/navigate';
import { LIMITS } from '../../data/limits';
import { PAGE_SIZE_OPTIONS, useListPrefs } from '../../utils/listPrefs';
import Select from './Select';

const readPage = () => {
  const n = parseInt(new URLSearchParams(window.location.search).get('page'), 10);
  return n > 1 ? n : 1;
};

/**
 * The current list page, one-based, read from `?page=` so a refresh, a shared
 * link and the Back button all land on the same page. Setting it navigates
 * through `goTo`, which re-routes and scrolls to the top like any page change;
 * page 1 drops the query so the plain path stays canonical.
 *
 * @returns {[number, (page: number) => void]}
 */
export function usePageParam() {
  const [page, setPage] = useState(readPage);

  useEffect(() => {
    const sync = () => setPage(readPage());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const go = (next) => {
    const query = new URLSearchParams(window.location.search);
    if (next > 1) query.set('page', String(next));
    else query.delete('page');
    const search = query.toString();
    goTo(window.location.pathname + (search ? `?${search}` : ''));
  };

  return [page, go];
}

/**
 * Slices a list to one page. Used by the lists the contract returns as bare
 * arrays (§1.7); the URL page may point past the end after a filter narrows
 * the list, so it is clamped rather than shown empty.
 *
 * @template T
 * @param {T[]} list
 * @param {number} page   - one-based
 * @param {number} size
 * @returns {{items: T[], page: number, totalPages: number}}
 */
export function paginate(list, page, size) {
  const totalPages = Math.max(1, Math.ceil(list.length / size));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return { items: list.slice((safePage - 1) * size, safePage * size), page: safePage, totalPages };
}

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * Which page numbers to show — the MUI `usePagination` window with
 * `siblingCount` 1 and `boundaryCount` 1: page 1, the last page, the current
 * page and one each side, with '…' for any gap. Near an edge the window slides
 * so seven slots are always filled and the pager never changes width:
 *   1 2 3 4 5 … 20   ·   1 … 8 9 10 … 20   ·   1 … 16 17 18 19 20
 */
function pageItems(page, totalPages) {
  const siblings = 1;
  const boundary = 1;
  const slots = boundary * 2 + siblings * 2 + 3; // ends, siblings, current, two gaps
  if (totalPages <= slots) return range(1, totalPages);

  const start = Math.max(Math.min(page - siblings, totalPages - boundary - siblings * 2 - 1), boundary + 2);
  const end = Math.min(Math.max(page + siblings, boundary + siblings * 2 + 2), totalPages - boundary - 1);

  return [
    ...range(1, boundary),
    start > boundary + 2 ? '…' : boundary + 1,
    ...range(start, end),
    end < totalPages - boundary - 1 ? '…' : totalPages - boundary,
    ...range(totalPages - boundary + 1, totalPages)
  ];
}

const buttonBase =
  'inline-flex items-center justify-center min-w-11 h-11 sm:min-w-9 sm:h-9 px-2 rounded-xl border text-xs font-bold font-bricolage transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const buttonIdle =
  'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]';
const buttonActive = 'border-[var(--accent)] bg-[var(--accent)] text-white';

/**
 * The app-wide "per page" picker, shown in a list's results bar next to the
 * layout toggle. Hidden with the pager while the list has no more items than
 * the smallest page size.
 *
 * @param {number} total
 * @param {(page: number) => void} onPageChange - a new size re-cuts the list,
 *        so the current page number means nothing any more; page 1 is the only
 *        one guaranteed to exist.
 */
export function PageSizePicker({ total, onPageChange }) {
  const { pageSize, setPageSize } = useListPrefs();
  if (total <= LIMITS.PAGE_SIZE_MIN) return null;

  const changeSize = (value) => {
    setPageSize(Number(value));
    if (readPage() !== 1) onPageChange(1);
  };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">Per page</span>
      <Select
        value={String(pageSize)}
        onChange={changeSize}
        options={PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
        size="sm"
        ariaLabel="Items per page"
        align="right"
      />
    </div>
  );
}

/**
 * Numbered pager for the Groups, Explore and Connections lists. Hidden while
 * the list has no more items than the smallest page size or fits one page.
 *
 * @param {number} page        - one-based current page
 * @param {number} total       - items across all pages
 * @param {(page: number) => void} onChange
 */
export default function Pagination({ page, total, onChange, className = '' }) {
  const { pageSize } = useListPrefs();
  if (total <= LIMITS.PAGE_SIZE_MIN) return null;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;
  const current = Math.min(Math.max(1, page), totalPages);

  return (
    <nav aria-label="Pagination" className={`flex items-center justify-center gap-1.5 flex-wrap ${className}`}>
      <button
        type="button"
        aria-label="Previous page"
        disabled={current <= 1}
        onClick={() => onChange(current - 1)}
        className={`${buttonBase} ${buttonIdle}`}
      >
        <ChevronLeft size={16} />
      </button>

      {pageItems(current, totalPages).map((item, i) =>
        item === '…' ? (
          <span key={`gap-${i}`} className="min-w-6 text-center text-xs text-[var(--text-muted)]" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            aria-label={`Page ${item}`}
            aria-current={item === current ? 'page' : undefined}
            onClick={() => item !== current && onChange(item)}
            className={`${buttonBase} ${item === current ? buttonActive : buttonIdle}`}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        aria-label="Next page"
        disabled={current >= totalPages}
        onClick={() => onChange(current + 1)}
        className={`${buttonBase} ${buttonIdle}`}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
