import { useMemo, useState } from 'react';
import { isTaskDone } from '../../data/tasks';
import { dayKey, pad } from '../../utils/formatTime';
import MonthNav from '../common/MonthNav';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Month grid for the Home right column (N-26). Week starts Sunday, always
 * 42 cells so the card never changes height. A dot marks a day with a task
 * due (accent while any is open, muted when all are done). Clicking a day
 * filters the Tasks column beside it; clicking it again clears.
 *
 * @param {import('../../data/tasks').Task[]} tasks
 * @param {string|null} selectedDay  YYYY-MM-DD
 * @param {(key: string|null) => void} onSelectDay
 */
export default function MiniCalendar({ tasks = [], selectedDay, onSelectDay }) {
  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  // YYYY-MM-DD -> { open, done }, from local date parts.
  const counts = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      if (!t.dueAt) continue;
      const d = new Date(t.dueAt);
      if (isNaN(d.getTime())) continue;
      const key = dayKey(d);
      map[key] = map[key] || { open: 0, done: 0 };
      map[key][isTaskDone(t) ? 'done' : 'open'] += 1;
    }
    return map;
  }, [tasks]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const cells = Array.from({ length: 42 }, (_, i) => new Date(year, month, i + 1 - firstWeekday));
  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthPrefix = `${year}-${pad(month + 1)}-`;
  const monthHasTasks = Object.keys(counts).some((k) => k.startsWith(monthPrefix));
  const todayKey = dayKey(today);

  return (
    <div>
      <MonthNav cursor={cursor} onChange={setCursor} label={monthLabel} className="mb-3" buttonSize="w-8 h-8" />

      <div aria-hidden="true" className="grid grid-cols-7 mb-1">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {w}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((d) => {
          const key = dayKey(d);
          const inMonth = d.getMonth() === month;
          const c = counts[key];
          const due = c ? c.open + c.done : 0;
          const isToday = key === todayKey;
          const selected = key === selectedDay;
          const label = `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'long' })}${
            due ? `, ${due} ${due === 1 ? 'task' : 'tasks'} due` : ''
          }`;
          return (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={selected}
              onClick={() => onSelectDay?.(selected ? null : key)}
              className={`relative h-9 rounded-lg flex flex-col items-center justify-center text-xs font-medium transition-colors cursor-pointer ${
                selected
                  ? 'bg-[var(--accent)] text-white'
                  : inMonth
                    ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    : 'text-[var(--text-muted)] opacity-50 hover:bg-[var(--bg-hover)]'
              } ${isToday && !selected ? 'ring-1 ring-inset ring-[var(--accent)]' : ''}`}
            >
              <span className="leading-none">{d.getDate()}</span>
              {c && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 w-1 h-1 rounded-full ${
                    selected ? 'bg-white' : c.open > 0 ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {!monthHasTasks && (
        <p className="mt-3 text-center text-[11px] text-[var(--text-muted)]">No deadlines this month</p>
      )}
    </div>
  );
}
