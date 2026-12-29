/**
 * Loading placeholders (GEN-16). Each variant matches the layout it stands in
 * for, so the page does not jump when the data lands. Every block is a token
 * surface with `animate-pulse`; nothing here has text.
 *
 * `Skeleton` is the single bar. The named variants compose it:
 *   <GroupCardSkeleton count={6} />  - the Groups / Explore card grid
 *   <GroupRowSkeleton count={6} />   - the same lists in list layout
 *   <PersonCardSkeleton count={6} /> - Connections
 *   <ListRowSkeleton count={4} />    - a panel list: tasks, files, members
 *   <MessageSkeleton count={4} />    - a chat thread
 * The profile, edit-profile and settings pages keep their own page-shaped
 * placeholders built from the base bar.
 */
export default function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`rounded-lg bg-[var(--bg-input)] animate-pulse ${className}`} />;
}

const times = (n, render) => Array.from({ length: n }, (_, i) => render(i));

const CARD = 'bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl';

export function GroupCardSkeleton({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading groups" className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
      {times(count, (i) => (
        <div key={i} className={`${CARD} overflow-hidden`}>
          <Skeleton className="h-32 sm:h-44 w-full rounded-none" />
          <div className="px-5 pt-3 pb-4">
            <div className="flex items-start gap-3.5">
              <Skeleton className="-mt-8 w-12 h-12 rounded-full ring-4 ring-[var(--bg-card)]" />
              <div className="flex-1 space-y-2 pt-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <Skeleton className="h-9 w-full mt-4 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function GroupRowSkeleton({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading groups" className="flex flex-col gap-3">
      {times(count, (i) => (
        <div key={i} className={`${CARD} p-3 sm:p-3.5 flex items-center gap-3.5`}>
          <Skeleton className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="hidden sm:block w-44 h-9 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export function PersonCardSkeleton({ count = 6, compact = false }) {
  return (
    <div
      role="status"
      aria-label="Loading people"
      className={compact ? 'flex flex-col gap-3' : 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4'}
    >
      {times(count, (i) => (
        <div key={i} className={`${CARD} ${compact ? 'p-3 sm:p-3.5 flex items-center gap-3' : 'p-5'}`}>
          <div className="flex items-center gap-3 flex-1">
            <Skeleton className="w-12 h-12 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-2.5 w-40" />
            </div>
          </div>
          <Skeleton className={compact ? 'w-40 sm:w-52 h-9 rounded-xl' : 'w-full h-9 rounded-xl mt-6'} />
        </div>
      ))}
    </div>
  );
}

export function ListRowSkeleton({ count = 4, className = '' }) {
  return (
    <div role="status" aria-label="Loading" className={`flex flex-col gap-2.5 ${className}`}>
      {times(count, (i) => (
        <div key={i} className={`${CARD} p-3.5 flex items-center gap-3`}>
          <Skeleton className="w-9 h-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-2.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageSkeleton({ count = 4 }) {
  return (
    <div role="status" aria-label="Loading messages" className="flex flex-col gap-5 p-4">
      {times(count, (i) => (
        <div key={i} className={`flex items-end gap-2.5 ${i % 2 ? 'flex-row-reverse' : ''}`}>
          <Skeleton className="w-8 h-8 rounded-full shrink-0" />
          <div className={`flex flex-col space-y-2 ${i % 2 ? 'items-end' : ''}`}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className={`h-10 rounded-2xl ${i % 3 === 0 ? 'w-64' : 'w-44'}`} />
          </div>
        </div>
      ))}
    </div>
  );
}
