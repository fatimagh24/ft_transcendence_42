import { useState } from 'react';
import { CheckSquare, ArrowRight, X, ChevronRight, Star } from 'lucide-react';
import { fetchMyGroups, fetchPinnedGroups, useGroups, useJoin, useMyGroups } from '../data/groups';
import { usePins, PINS_MAX } from '../utils/pins';
import { goTo } from '../utils/navigate';
import { sortTasks } from '../utils/sort';
import GroupCard from './groups/GroupCard';
import { fetchMyTasks, isTaskDone } from '../data/tasks';
import useAsync from '../utils/useAsync';
import { dayKey, formatDueDate, isDueToday } from '../utils/formatTime';
import { clickable } from '../utils/clickable';
import CreateGroupModal from './groups/CreateGroupModal';
import GroupCtaButtons from './common/GroupCtaButtons';
import EmptyState from './common/EmptyState';
import Toast from './common/Toast';

import PageBanner from './common/PageBanner';
import { GroupAction } from './common/CardActionButton';
import AllTasksModal from './dashboard/AllTasksModal';
import FocusTimer from './dashboard/FocusTimer';
import MiniCalendar from './dashboard/MiniCalendar';
import ErrorState from './common/ErrorState';
import { GroupCardSkeleton, ListRowSkeleton } from './common/Skeleton';

// Banner greeting by local hour: morning until noon, afternoon until 18:00.
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function DashboardView({
  onOpenWorkspace,
  onSelectGroup,
  onViewAllGroups,
  onOpenExplore,
  onOpenSettings,
  currentUser
}) {
  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [allTasksOpen, setAllTasksOpen] = useState(false);
  // Calendar day the Tasks column is filtered to (YYYY-MM-DD), or null.
  const [selectedDay, setSelectedDay] = useState(null);
  const [tasksAtEnd, setTasksAtEnd] = useState(false);

  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg, variant = 'success') => {
    setToastMessage({ text: msg, variant });
  };

  // Both loads fill the store; the cards come from there.
  useAsync(fetchMyGroups, [currentUser.id]);
  const groups = useMyGroups();

  // A pinned group may be one you are not in: its card has Join / Request.
  const pins = usePins();
  const pinsQuery = useAsync(() => fetchPinnedGroups(pins), [currentUser.id]);
  const store = useGroups();
  const pinnedGroups = pins.map((id) => store.get(id)).filter(Boolean);
  const handleJoin = useJoin(showToast);

  const tasksQuery = useAsync(fetchMyTasks, [currentUser.id]);
  const tasks = tasksQuery.data || [];
  const openCount = tasks.filter((t) => !isTaskDone(t)).length;
  // Mine by deadline, then Everyone by deadline (N-36, `sortTasks`); done
  // rows sink to the bottom on top of that (WS-24). A calendar day narrows
  // the list to that local day.
  const visibleTasks = sortTasks(
    tasks.filter((t) => !selectedDay || (t.dueAt && dayKey(new Date(t.dueAt)) === selectedDay)),
    currentUser
  ).sort((a, b) => Number(isTaskDone(a)) - Number(isTaskDone(b)));
  const selectedDayLabel = selectedDay
    ? new Date(...selectedDay.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n)))).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
    : '';

  const openTaskWorkspace = (task) => onOpenWorkspace?.({ id: task.groupId });

  // The new group opens at once: this page is gone before any toast could show.
  const handleGroupCreated = (newGroup) => {
    setCreateModalOpen(false);
    onSelectGroup?.(newGroup);
  };

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] transition-colors duration-200">
        <PageBanner
          image="/assets/banner-home.webp"
          title={`${greeting()}, ${currentUser.name.split(' ')[0]}`}
          subtitle="Small steps today. A strong tomorrow."
          onOpenSettings={onOpenSettings}
          actions={
            /* With no groups the only call to action is the empty state below */
            groups.length > 0 && (
              <GroupCtaButtons
                variant="banner"
                className="sm:mr-6 lg:mr-8"
                onCreate={() => setCreateModalOpen(true)}
                onExplore={() => {
                  if (onOpenExplore) onOpenExplore();
                  else if (onViewAllGroups) onViewAllGroups();
                }}
              />
            )
          }
        />

        {/* Focus timer (HOME-TIMER): a full-width strip under the banner, no
            gutter on either side (author's note, run 30). */}
        <FocusTimer
          onDone={() => showToast('Focus session done', 'neutral')}
          className="rounded-none border-x-0 border-t-0 px-4 sm:px-10 lg:px-12"
        />

        {/* ------------------------------------------------------------- */}
        {/* DASHBOARD CONTENT BODY */}
        {/* ------------------------------------------------------------- */}
        <div className="w-full px-4 sm:px-10 lg:px-12 py-5 sm:py-8">

          {/* ------------------------------------------------------------- */}
          {/* PINNED GROUPS (N-25): bookmarks, joined or not, cap 2 */}
          {/* ------------------------------------------------------------- */}
          <section className="mb-6 sm:mb-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bricolage text-xl font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2.5">
                Pinned groups
                <span className="text-xs font-semibold text-[var(--text-muted)] bg-[var(--bg-input)] border border-[var(--border)] rounded-full px-2 py-0.5 tabular-nums" title={`Up to ${PINS_MAX} pinned groups`}>
                  {pinnedGroups.length} / {PINS_MAX}
                </span>
              </h2>
              <button
                onClick={onOpenExplore}
                className="text-xs font-semibold text-[var(--accent)] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>View all groups</span>
                <ArrowRight size={14} />
              </button>
            </div>

            {pinsQuery.loading && pinnedGroups.length < pins.length ? (
              <GroupCardSkeleton count={pins.length} />
            ) : pinsQuery.error && pinnedGroups.length < pins.length ? (
              <ErrorState error={pinsQuery.error} onRetry={pinsQuery.retry} title="Your pinned groups could not be loaded" />
            ) : pinnedGroups.length === 0 ? (
              <EmptyState
                icon={Star}
                title="No pinned groups yet"
                description="Star a group to keep it here."
                actions={
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={onOpenExplore}
                      className="px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bricolage text-xs font-bold hover:opacity-90 transition-all cursor-pointer active:scale-95"
                    >
                      Explore groups
                    </button>
                    <button
                      type="button"
                      onClick={onViewAllGroups}
                      className="px-4 py-2 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-primary)] font-bricolage text-xs font-semibold transition-all cursor-pointer active:scale-95"
                    >
                      View my groups
                    </button>
                  </div>
                }
              />
            ) : (
              <div className={`grid grid-cols-1 gap-6 ${pinnedGroups.length > 1 ? 'lg:grid-cols-2' : ''}`}>
                {pinnedGroups.map((group) => {
                  const joined = group.membership?.joined === true;
                  return (
                    <GroupCard
                      key={group.id}
                      group={group}
                      onOpen={() => (joined ? onSelectGroup?.(group) : goTo(`/explore/${group.id}`))}
                      onPinBlocked={(text) => showToast(text, 'neutral')}
                      action={<GroupAction group={group} onJoin={handleJoin} onOpenWorkspace={onOpenWorkspace} />}
                    />
                  );
                })}
              </div>
            )}
          </section>

          {/* ------------------------------------------------------------- */}
          {/* BOTTOM TWO COLUMNS: TASKS & CALENDAR */}
          {/* ------------------------------------------------------------- */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">

            {/* Left Column: Tasks */}
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-bricolage text-base font-bold text-[var(--text-primary)]">
                    Tasks
                  </h3>
                  {/* Open-task count (the old "Tasks due" card); hidden at 0 and while loading */}
                  {!tasksQuery.loading && openCount > 0 && (
                    <span
                      aria-label={`${openCount} open ${openCount === 1 ? 'task' : 'tasks'}`}
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-tint)] text-[var(--accent)]"
                    >
                      {openCount}
                    </span>
                  )}
                  {selectedDay && (
                    <button
                      type="button"
                      onClick={() => setSelectedDay(null)}
                      aria-label={`Clear day filter ${selectedDayLabel}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-input)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <span>{selectedDayLabel}</span>
                      <X size={11} />
                    </button>
                  )}
                </div>
                {tasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAllTasksOpen(true)}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <span>View all</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>

              {tasksQuery.loading && !tasksQuery.data ? (
                <ListRowSkeleton count={3} />
              ) : tasksQuery.error ? (
                <ErrorState error={tasksQuery.error} onRetry={tasksQuery.retry} title="Tasks could not be loaded" variant="compact" />
              ) : visibleTasks.length === 0 ? (
                <div className="py-8 text-center">
                  <div className="w-10 h-10 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] flex items-center justify-center mx-auto mb-2.5 text-[var(--text-muted)]">
                    <CheckSquare size={18} strokeWidth={1.75} />
                  </div>
                  <p className="font-bricolage text-xs font-bold text-[var(--text-primary)]">
                    {selectedDay ? `Nothing due on ${selectedDayLabel}` : 'No tasks yet'}
                  </p>
                  <p className="font-bricolage text-[11px] text-[var(--text-muted)] mt-0.5">
                    {selectedDay ? 'Pick another day or clear the filter.' : 'All caught up! New group assignments will appear here.'}
                  </p>
                </div>
              ) : (
                // About five rows tall; the rest scrolls inside the panel
                // behind a fade (N-23), never the page.
                <div className="relative">
                <div
                  className="space-y-3.5 max-h-[15.5rem] overflow-y-auto pr-1 overscroll-contain"
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    setTasksAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
                  }}
                >
                  {visibleTasks.map((task) => (
                    <div
                      key={task.id}
                      {...clickable(() => openTaskWorkspace(task), `Open ${task.groupName} workspace`)}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer group/item"
                    >
                      {/* Finishing lives in the workspace only (N-22); the row opens it */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`text-xs sm:text-sm font-medium transition-colors truncate ${
                            isTaskDone(task)
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </span>

                        {/* Group badge pill */}
                        <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] truncate">
                          {task.groupName}
                        </span>
                      </div>

                      <span
                        className={`text-xs font-semibold shrink-0 ml-auto pl-2 ${
                          isDueToday(task.dueAt) && !isTaskDone(task)
                            ? 'text-[var(--accent)] font-bold'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {formatDueDate(task.dueAt)}
                      </span>
                      <ChevronRight
                        size={15}
                        className="shrink-0 ml-1 text-[var(--text-muted)] group-hover/item:translate-x-0.5 group-hover/item:text-[var(--accent)] transition-all"
                      />
                    </div>
                  ))}
                </div>
                {visibleTasks.length > 5 && !tasksAtEnd && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--bg-card)] to-transparent"
                  />
                )}
                </div>
              )}
            </div>

            {/* Right Column: Calendar (N-26) */}
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="mb-4">
                <h3 className="font-bricolage text-base font-bold text-[var(--text-primary)]">
                  Calendar
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Your deadlines. Pick a day to filter the tasks.
                </p>
              </div>
              {tasksQuery.loading && !tasksQuery.data ? (
                <ListRowSkeleton count={4} />
              ) : (
                <MiniCalendar tasks={tasks} selectedDay={selectedDay} onSelectDay={setSelectedDay} />
              )}
            </div>

          </div>

        </div>


      {/* ========================================================================= */}
      {/* MODAL: CREATE GROUP */}
      {/* ========================================================================= */}
      <CreateGroupModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleGroupCreated}
      />

      {/* ========================================================================= */}
      {/* MODAL: VIEW ALL TASKS */}
      {/* ========================================================================= */}
      <AllTasksModal
        isOpen={allTasksOpen}
        onClose={() => setAllTasksOpen(false)}
        tasks={tasks}
        onOpenTask={openTaskWorkspace}
      />

      {/* ========================================================================= */}
      {/* FLOATING TOAST NOTIFICATION */}
      {/* ========================================================================= */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

    </div>
  );
}
