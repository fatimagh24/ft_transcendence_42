import { useState } from 'react';
import { Compass, Search } from 'lucide-react';
import GroupCtaButtons from './common/GroupCtaButtons';
import {
  EXPLORE_CATEGORIES,
  GROUP_TYPES,
  MEMBERSHIP_TYPES,
  searchGroups,
  useGroups,
  useJoin
} from '../data/groups';
import { useListPrefs } from '../utils/listPrefs';
import useAsync from '../utils/useAsync';
import EmptyState from './common/EmptyState';
import Toast from './common/Toast';
import SearchInput from './common/SearchInput';
import FilterBar from './common/FilterBar';
import Select from './common/Select';
import SortControl from './common/SortControl';
import PageBanner from './common/PageBanner';
import Pagination, { PageSizePicker, usePageParam } from './common/Pagination';
import LayoutToggle from './common/LayoutToggle';
import CreateGroupModal from './groups/CreateGroupModal';
import GroupGrid from './groups/GroupGrid';
import ErrorState from './common/ErrorState';
import { GroupCardSkeleton, GroupRowSkeleton } from './common/Skeleton';

export default function ExploreView({
  onSelectGroup,
  onOpenWorkspace,
  onOpenSettings,
}) {
  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState('All Types');
  const [selectedAccess, setSelectedAccess] = useState('All Access');
  const [sortBy, setSortBy] = useState('relevant');
  const [sortDirection, setSortDirection] = useState('asc');

  // Popover states
  const [toastMessage, setToastMessage] = useState(null);

  // Create Group Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // The server filters, sorts and pages (contract §5.3); this holds one page
  // envelope. The rows are read from the store, so a join shows at once.
  const [page, setPage] = usePageParam();
  const { pageSize, layout } = useListPrefs();
  const { data: result, loading, error, retry: reloadGroups } = useAsync(
    () =>
      searchGroups({
        search: searchQuery,
        category: selectedCategory,
        type: selectedType,
        access: selectedAccess,
        sort: sortBy,
        dir: sortDirection,
        page: page - 1,
        size: pageSize
      }),
    [searchQuery, selectedCategory, selectedType, selectedAccess, sortBy, sortDirection, page, pageSize]
  );

  const store = useGroups();
  const groups = (result?.items || []).map((g) => store.get(g.id) || g);
  const total = result?.total || 0;
  const currentPage = result ? result.page + 1 : page;

  // Open groups join in place; request groups queue a request (4.4).


  const showToast = (msg, variant = 'success') => {
    setToastMessage({ text: msg, variant });
  };
  const handleJoin = useJoin(showToast);

  // Chips are filters; sort is its own control like the layout toggle (N-52),
  // and the search box has its own X (GROUPS-01).
  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedType !== 'All Types' ||
    selectedAccess !== 'All Access';

  const clearAllFilters = () => {
    setSelectedCategory('All');
    setSelectedType('All Types');
    setSelectedAccess('All Access');
    if (page !== 1) setPage(1);
  };

  const changeFilter = (setter) => (value) => {
    setter(value);
    if (page !== 1) setPage(1);
  };

  // Direction is its own control: picking a key never flips the arrow.
  const handleSortChange = (key) => setSortBy(key);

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
        image="/assets/banner-explore.webp"
        title="Discover Groups"
        subtitle="Find study groups, project teams, and communities that match your interests."
        onOpenSettings={onOpenSettings}
        actions={
          total > 0 && (
            <GroupCtaButtons
              variant="banner"
              className="sm:mr-6 lg:mr-8"
              onCreate={() => setCreateModalOpen(true)}
            />
          )
        }
      />

      {/* ------------------------------------------------------------- */}
      {/* EXPLORE CONTENT BODY */}
      {/* ------------------------------------------------------------- */}
      <div className="w-full px-4 sm:px-10 lg:px-12 py-5 sm:py-8">
        {/* 1. SEARCH & FILTERS BAR */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-4">
          <SearchInput
            id="explore-search-input"
            value={searchQuery}
            onChange={changeFilter(setSearchQuery)}
            ariaLabel="Search groups"
            placeholder="Search groups"
          />

          <FilterBar
            title="Explore Filters"
            isActive={hasActiveFilters}
            onReset={clearAllFilters}
            groups={[
              {
                key: 'type',
                label: 'Group Type',
                options: GROUP_TYPES,
                value: selectedType,
                onChange: changeFilter(setSelectedType)
              },
              {
                key: 'access',
                label: 'Membership Access',
                options: MEMBERSHIP_TYPES,
                value: selectedAccess,
                onChange: changeFilter(setSelectedAccess)
              }
            ]}
          />
        </div>

        {/* 2. CATEGORY — a dropdown, not a horizontally scrolling pill rail.
            Eight categories never fit on a phone, and a rail that scrolls
            sideways hides options with no affordance that they exist. */}
        <div className="flex items-center gap-2.5 mb-6 max-w-full sm:max-w-xs">
          <span className="text-xs font-semibold text-[var(--text-muted)] whitespace-nowrap shrink-0">
            Category
          </span>
          <div className="flex-1 min-w-0">
            <Select
              value={selectedCategory}
              onChange={changeFilter(setSelectedCategory)}
              options={EXPLORE_CATEGORIES}
              ariaLabel="Filter by category"
              align="left"
            />
          </div>
        </div>

        {/* 3. RESULTS BAR: COUNT & SORT BY (NO LAYOUT BUTTONS) */}
        <div className="flex items-center justify-between gap-3 mb-6 px-1">
          <p className="text-xs sm:text-sm text-[var(--text-muted)] font-medium">
            Showing <span className="font-bold text-[var(--text-primary)]">{groups.length}</span> of {total} groups
          </p>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
          <PageSizePicker total={total} onPageChange={setPage} />
          <LayoutToggle />
          <SortControl
            variant="inline"
            options={[
              { key: 'relevant', label: 'Relevance' },
              { key: 'active', label: 'Last activity' },
              { key: 'name', label: 'Name' },
              { key: 'members', label: 'Members' },
              { key: 'newest', label: 'Created' }
            ]}
            value={sortBy}
            onChange={handleSortChange}
            direction={sortDirection}
            onToggleDirection={sortBy === 'relevant' ? undefined : () => setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
          />
          </div>
        </div>

        {/* 4. DISCOVERABLE GROUPS GRID */}
        {loading && !result ? (
          layout === 'list' ? <GroupRowSkeleton count={6} /> : <GroupCardSkeleton count={6} />
        ) : error ? (
          <ErrorState error={error} onRetry={reloadGroups} title="Groups could not be loaded" />
        ) : total === 0 && !searchQuery.trim() && !hasActiveFilters ? (
          <EmptyState
            icon={Compass}
            title="No discoverable study groups on campus yet"
            description="Be the first to start an academic study group for your courses this semester and invite classmates to collaborate."
            actionLabel="Create study group"
            onAction={() => setCreateModalOpen(true)}
          />
        ) : total === 0 ? (
          /* No results (ADD-02): distinct from "nothing to discover" above. Each
             button clears only its own narrowing so the other survives. */
          <EmptyState
            icon={Search}
            title="No groups match"
            description={
              searchQuery.trim()
                ? `Nothing matches "${searchQuery.trim()}".`
                : 'No groups match the selected category and filters.'
            }
            actions={
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => changeFilter(setSearchQuery)('')}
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
        ) : (
          <GroupGrid
            groups={groups}
            layout={layout}
            details
            onSelect={onSelectGroup}
            onJoin={handleJoin}
            onOpenWorkspace={onOpenWorkspace}
            onPinBlocked={(text) => showToast(text, 'neutral')}
          />
        )}

        <Pagination page={currentPage} total={total} onChange={setPage} className="mt-8" />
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
