import { useMemo, useState } from 'react';
import { ChevronRight, CheckSquare } from 'lucide-react';
import Modal from '../common/Modal';
import SortControl from '../common/SortControl';
import { isTaskDone } from '../../data/tasks';
import { formatDueDate, isDueToday } from '../../utils/formatTime';
import { clickable } from '../../utils/clickable';

const SORT_OPTIONS = [
  { key: 'date', label: 'Date' },
  { key: 'group', label: 'Group' }
];

/**
 * "All tasks" dialog behind View all on the dashboard's Today's Tasks panel.
 *
 * Defaults to nearest deadline first. Clicking a row opens that task's group
 * workspace, where finishing lives (N-22); the chevron advertises it.
 *
 * @param {boolean} isOpen
 * @param {() => void} onClose
 * @param {import('../../data/tasks').Task[]} tasks
 * @param {(task: object) => void} onOpenTask
 */
export default function AllTasksModal({
  isOpen,
  onClose,
  tasks = [],
  onOpenTask
}) {
  const [sortBy, setSortBy] = useState('date');
  const [direction, setDirection] = useState('asc');

  // Direction is its own control: picking a key never flips the arrow.
  const handleSortChange = (key) => setSortBy(key);

  // Done rows sink to the bottom whatever the sort (WS-24).
  const sorted = useMemo(() => {
    const copy = [...tasks];
    copy.sort((a, b) => {
      const doneCmp = Number(isTaskDone(a)) - Number(isTaskDone(b));
      if (doneCmp !== 0) return doneCmp;
      let cmp;
      if (sortBy === 'group') {
        cmp = (a.groupName || '').localeCompare(b.groupName || '');
        // Inside a group, nearest deadline stays first.
        if (cmp === 0) cmp = new Date(a.dueAt || 0) - new Date(b.dueAt || 0);
      } else {
        cmp = new Date(a.dueAt || 0) - new Date(b.dueAt || 0);
      }
      return direction === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [tasks, sortBy, direction]);

  const openWorkspace = (task) => {
    onOpenTask?.(task);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="All tasks" maxWidth="max-w-2xl">
      <div className="space-y-3">
        <SortControl
          options={SORT_OPTIONS}
          value={sortBy}
          onChange={handleSortChange}
          direction={direction}
          onToggleDirection={() => setDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
        />

        {sorted.length === 0 ? (
          <div className="py-10 text-center">
            <div className="w-10 h-10 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] flex items-center justify-center mx-auto mb-2.5 text-[var(--text-muted)]">
              <CheckSquare size={18} strokeWidth={1.75} />
            </div>
            <p className="font-bricolage text-xs font-bold text-[var(--text-primary)]">
              No tasks assigned to you
            </p>
            <p className="font-bricolage text-[11px] text-[var(--text-muted)] mt-0.5">
              Tasks your group leaders assign will show up here.
            </p>
          </div>
        ) : (
          <div className="-mx-1 px-1 space-y-1.5">
            {sorted.map((task) => (
              <div
                key={task.id}
                {...clickable(() => openWorkspace(task))}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer group/row"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <p
                      className={`text-xs sm:text-sm font-medium truncate transition-colors ${
                        isTaskDone(task) ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] max-w-full truncate">
                      {task.groupName}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-xs font-semibold ${
                      isDueToday(task.dueAt) && !isTaskDone(task) ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {formatDueDate(task.dueAt)}
                  </span>
                  <ChevronRight
                    size={15}
                    className="text-[var(--text-muted)] group-hover/row:translate-x-0.5 group-hover/row:text-[var(--accent)] transition-all"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
