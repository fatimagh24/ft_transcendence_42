import { useState, useMemo } from 'react';
import { Users, Search } from 'lucide-react';
import { fetchMyGroups, useMyGroups } from '../data/groups';
import useAsync from '../utils/useAsync';
import { useListPrefs } from '../utils/listPrefs';
import CreateGroupModal from './groups/CreateGroupModal';
import GroupCtaButtons from './common/GroupCtaButtons';
import EmptyState from './common/EmptyState';
import Toast from './common/Toast';
import SearchInput from './common/SearchInput';
import FilterBar from './common/FilterBar';
import SortControl from './common/SortControl';

import PageBanner from './common/PageBanner';
import Pagination, { PageSizePicker, usePageParam, paginate } from './common/Pagination';
import LayoutToggle from './common/LayoutToggle';
import GroupGrid from './groups/GroupGrid';
import { isLeaderOrOwner } from '../utils/groupPermissions';
import ErrorState from './common/ErrorState';
import { GroupCardSkeleton, GroupRowSkeleton } from './common/Skeleton';

export default function MyGroupsView({
  onOpenWorkspace,
  onSelectGroup,
  onOpenExplore,
  onOpenSettings,
  initialToast = null
}) {
  // Search, filter, and sorting states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('recent');
  // Each key has a natural direction: newest-first, A-Z, biggest-first.
  const [sortDirection, setSortDirection] = useState('asc');

  // Create Group Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(initialToast);

  const showToast = (msg, variant = 'success') => {
    setToastMessage({ text: msg, variant });
  };

  // The load fills the store; the rows come from there. Explore may have put
  // some of them in already, so the list shows only after the first answer.
  const { data: loaded, loading, error, retry } = useAsync(fetchMyGroups, []);
  const myGroups = useMyGroups();
  const groups = useMemo(() => (loaded ? myGroups : []), [loaded, myGroups]);

  // Extract distinct categories
  const categories = useMemo(() => {
    const set = new Set(groups.map((g) => g.category || 'General'));
    return ['All', ...Array.from(set)];
  }, [groups]);

  // Filter and search logic
  const filteredGroups = useMemo(() => {
    let list = groups.filter((g) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        g.name.toLowerCase().includes(query) ||
        g.course.toLowerCase().includes(query) ||
        (g.category && g.category.toLowerCase().includes(query));

      let matchesRole = true;
      if (selectedRole === 'Lead by you') {
        matchesRole = isLeaderOrOwner(g.membership?.role); // owner counts as leader here
      } else if (selectedRole === 'Member') {
        matchesRole = g.membership?.role === 'MEMBER';
      }

      let matchesCategory = true;
      if (selectedCategory !== 'All') {
        matchesCategory = g.category === selectedCategory;
      }

      return matchesSearch && matchesRole && matchesCategory;
    });

    // Compare ascending, then flip once for direction, so every key obeys the
    // same toggle instead of each one hardcoding an order.
    const compare = (a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'members') return (a.members || 0) - (b.members || 0);
      return (a.lastActiveAt || '').localeCompare(b.lastActiveAt || ''); // 'recent'
    };

    list = [...list].sort((a, b) => (sortDirection === 'asc' ? compare(a, b) : -compare(a, b)));

    return list;
  }, [groups, searchQuery, selectedRole, selectedCategory, sortBy, sortDirection]);

  // GET /me/groups is a bare array (contract §1.7), so the page is cut here.
  const [page, setPage] = usePageParam();
  const { pageSize, layout } = useListPrefs();
  const paged = paginate(filteredGroups, page, pageSize);

  // Direction is its own control: picking a key never flips the arrow.
  const handleSortChange = (key) => setSortBy(key);

  // Chips are filters; sort is its own control like the layout toggle (N-52),
  // and the search box has its own X (GROUPS-01).
  const hasActiveFilters = selectedRole !== 'All' || selectedCategory !== 'All';

  const clearAllFilters = () => {
    setSelectedRole('All');
    setSelectedCategory('All');
  };

  // The new group opens at once: this page is gone before any toast could show.
  const handleGroupCreated = (newGroup) => {
    setCreateModalOpen(false);
    onSelectGroup?.(newGroup);
  };

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans transition-colors duration-200">
      {/* Toast Notification */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
        <PageBanner
          image="/assets/banner-groups.webp"
          title="My Groups"
          subtitle="Manage, explore, and access all your collaborative spaces."
          onOpenSettings={onOpenSettings}
          actions={
            /* With no groups the only call to action is the empty state below */
            groups.length > 0 && (
              <GroupCtaButtons
                variant="banner"
                className="sm:mr-6 lg:mr-8"
                onCreate={() => setCreateModalOpen(true)}
                onExplore={onOpenExplore}
              />
            )
          }
        />

        {/* ------------------------------------------------------------- */}
        {/* GROUPS CONTENT BODY */}
        {/* ------------------------------------------------------------- */}
        <div className="w-full px-4 sm:px-10 lg:px-12 py-5 sm:py-8">
          
          {/* ------------------------------------------------------------- */}
          {/* 1. SEARCH BAR & FILTERS BUTTON */}
          {/* ------------------------------------------------------------- */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-6">
            <SearchInput
              id="groups-search-input"
              value={searchQuery}
              onChange={setSearchQuery}
              ariaLabel="Search groups"
              placeholder="Search groups"
            />

            <FilterBar
              title="Filters"
              isActive={hasActiveFilters}
              onReset={clearAllFilters}
              groups={[
                {
                  key: 'role',
                  label: 'Role',
                  options: ['All', 'Lead by you', 'Member'],
                  value: selectedRole,
                  onChange: setSelectedRole
                },
                {
                  key: 'category',
                  label: 'Category',
                  options: categories,
                  value: selectedCategory,
                  onChange: setSelectedCategory
                }
              ]}
            />
          </div>

          {/* ------------------------------------------------------------- */}
          {/* 2. RESULTS BAR: COUNT & SORT BY */}
          {/* ------------------------------------------------------------- */}
          <div className="flex items-center justify-between gap-3 mb-6 px-1">
            <span className="text-xs font-bricolage text-[var(--text-muted)]">
              Showing <strong className="text-[var(--text-primary)] font-bold">{paged.items.length}</strong> of {filteredGroups.length} groups
            </span>

            <div className="ml-auto flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
              <PageSizePicker total={filteredGroups.length} onPageChange={setPage} />
              <LayoutToggle />
              <SortControl
                variant="inline"
                options={[
                  { key: 'recent', label: 'Last activity' },
                  { key: 'name', label: 'Name' },
                  { key: 'members', label: 'Members' }
                ]}
                value={sortBy}
                onChange={handleSortChange}
                direction={sortDirection}
                onToggleDirection={() => setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
              />
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* 3. GROUP CARDS (MATCHING HOME PAGE DESIGN) */}
          {/* ------------------------------------------------------------- */}
          {loading && !loaded ? (
            layout === 'list' ? <GroupRowSkeleton count={6} /> : <GroupCardSkeleton count={6} />
          ) : error ? (
            <ErrorState error={error} onRetry={retry} title="Your groups could not be loaded" />
          ) : filteredGroups.length > 0 ? (
            <GroupGrid
              groups={paged.items}
              layout={layout}
              onSelect={onSelectGroup}
              onOpenWorkspace={onOpenWorkspace}
              onPinBlocked={(text) => showToast(text, 'neutral')}
            />
          ) : groups.length === 0 ? (
            /* No groups yet: the empty state */
            <EmptyState
              icon={Users}
              title="You haven't joined any groups yet"
              description="Explore available academic study groups on campus or create a dedicated group for your semester courses."
              actions={
                <GroupCtaButtons
                  onCreate={() => setCreateModalOpen(true)}
                  onExplore={onOpenExplore}
                />
              }
            />
          ) : (
            /* No results (ADD-02): distinct from "no groups yet" above. Each
               button clears only its own narrowing so the other survives. */
            <EmptyState
              icon={Search}
              title="No groups match"
              description={
                searchQuery.trim()
                  ? `Nothing in your groups matches "${searchQuery.trim()}".`
                  : 'None of your groups match the selected filters.'
              }
              actions={
                <div className="flex items-center justify-center gap-2.5 flex-wrap">
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bricolage text-xs font-bold hover:opacity-90 transition-all cursor-pointer active:scale-95"
                    >
                      Clear search
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-4 py-2 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-primary)] font-bricolage text-xs font-semibold transition-all cursor-pointer active:scale-95"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              }
            />
          )}

          <Pagination page={paged.page} total={filteredGroups.length} onChange={setPage} className="mt-8 mb-12" />
        </div>


      {/* ========================================================================= */}
      {/* MODAL: CREATE GROUP */}
      {/* ========================================================================= */}
      <CreateGroupModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleGroupCreated}
      />
    </div>
  );
}
