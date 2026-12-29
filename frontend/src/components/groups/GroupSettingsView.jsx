import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertTriangle,
  Settings,
  Minus,
  Plus
} from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';
import GroupNotFound from './GroupNotFound';
import SaveBar from '../common/SaveBar';
import useUnsavedChanges from '../common/useUnsavedChanges';
import Select from '../common/Select';
import CharCount from '../common/CharCount';
import { LIMITS } from '../../data/limits';
import Toast from '../common/Toast';
import focusFirstError from '../common/focusFirstError';
import GroupHeaderBar from './GroupHeaderBar';
import MembersPanel from './MembersPanel';
import JoinRequestsPanel from './JoinRequestsPanel';
import LeaveGroupDialog from './LeaveGroupDialog';
import {
  EXPLORE_CATEGORIES,
  GROUP_TYPES,
  MEMBERSHIP_TYPES,
  DEFAULT_COVER,
  updateGroup,
  deleteGroup
} from '../../data/groups';
import { canGroup, isLeaderOrOwner } from '../../utils/groupPermissions';
import { CoverBanner, TagEditor } from './GroupFieldEditors';

/**
 * GroupSettingsView
 *
 * Props:
 * - group: MyGroup | ExploreGroup
 * - currentUser: Object
 * - onBack: () => void
 * - onGroupRemoved: (groupId: string, toast?: { text, variant }) => void
 * - onOpenSettings: (section?: string) => void
 */
/**
 * The not-found page is decided here, before any hook: GroupSettingsPage calls its hooks
 * unconditionally, so a group that disappears while the page is open (left,
 * deleted) cannot change the number of hooks and crash React (console sweep,
 * F-25).
 */
export default function GroupSettingsView(props) {
  const { group, onBack } = props;
  if (!group) return <GroupNotFound onBack={onBack} />;
  return <GroupSettingsPage {...props} />;
}

function GroupSettingsPage({
  group,
  currentUser,
  onBack,
  onGroupRemoved,
  onOpenSettings
}) {
  // Role comes from ONE place: group?.membership?.role (N-15: OWNER or LEADER edit)
  const role = group?.membership?.role;
  const isLeader = isLeaderOrOwner(role);
  const canChangeType = canGroup(role, 'changeMembershipType');
  const canDelete = canGroup(role, 'deleteGroup');

  // Category, Type, and Membership options
  const categoryOptions = EXPLORE_CATEGORIES.filter((c) => c !== 'All');
  const groupTypeOptions = GROUP_TYPES.filter((t) => t !== 'All Types');
  const membershipTypeOptions = MEMBERSHIP_TYPES.filter((m) => m !== 'All Access');

  // Form State (for leader)
  const [name, setName] = useState(group.name || '');
  const [category, setCategory] = useState(group.category || categoryOptions[0]);
  const [description, setDescription] = useState(group.description || '');
  const [membershipType, setMembershipType] = useState(group.membershipType || membershipTypeOptions[0]);
  const [maxMembers, setMaxMembers] = useState(group.maxMembers || 8);
  const [course, setCourse] = useState(group.course || '');
  const [type, setType] = useState(group.type || groupTypeOptions[0]);
  const [tags, setTags] = useState(group.tags || []);
  const [cover, setCover] = useState(group.cover || DEFAULT_COVER);

  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [toast, setToast] = useState(null);

  // ConfirmDialog states
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [membersVersion, setMembersVersion] = useState(0);
  // Bumped on save only: a save can admit the queue (GSET-10). Not tied to
  // membersVersion, which an approval in the requests panel bumps.
  const [requestsVersion, setRequestsVersion] = useState(0);

  // The values a Cancel or a discard returns to: the last saved group, not the
  // values this component mounted with.
  const baseline = useMemo(
    () => ({
      name: group?.name || '',
      category: group?.category || categoryOptions[0],
      description: group?.description || '',
      membershipType: group?.membershipType || membershipTypeOptions[0],
      maxMembers: group?.maxMembers || 8,
      course: group?.course || '',
      type: group?.type || groupTypeOptions[0],
      tags: group?.tags || [],
      cover: group?.cover || DEFAULT_COVER
    }),
    [group]
  );

  const isDirty =
    name !== baseline.name ||
    category !== baseline.category ||
    description !== baseline.description ||
    membershipType !== baseline.membershipType ||
    Number(maxMembers) !== Number(baseline.maxMembers) ||
    course !== baseline.course ||
    type !== baseline.type ||
    cover !== baseline.cover ||
    tags.length !== baseline.tags.length ||
    tags.some((t, i) => t !== baseline.tags[i]);

  const revertDraft = useCallback(() => {
    setName(baseline.name);
    setCategory(baseline.category);
    setDescription(baseline.description);
    setMembershipType(baseline.membershipType);
    setMaxMembers(baseline.maxMembers);
    setCourse(baseline.course);
    setType(baseline.type);
    setTags(baseline.tags);
    setCover(baseline.cover);
    setFieldErrors({});
    setGeneralError('');
  }, [baseline]);

  const handleCancelChanges = () => {
    revertDraft();
    setToast({ text: 'Changes discarded', variant: 'neutral' });
  };

  // Refresh gets the browser's own prompt; an in-app exit gets the dialog
  // below (GSET-06). Members see a read-only page, so nothing is ever dirty.
  const { isPromptOpen, confirmNavigation, cancelNavigation, guardNavigation } =
    useUnsavedChanges(isDirty, { onDiscard: revertDraft });

  // The form follows the saved values, not the group object: an approval or a
  // new owner replaces that object and must not wipe what is being typed.
  const savedValues = JSON.stringify(baseline);
  useEffect(revertDraft, [savedValues]);

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setGeneralError('');
    setFieldErrors({});
    setIsSaving(true);

    try {
      const draft = {
        name: name.trim(),
        category,
        description: description.trim(),
        membershipType,
        maxMembers: Number(maxMembers),
        course: course.trim().toUpperCase(),
        type,
        tags,
        cover
      };
      // Only what changed is sent (contract §5.3).
      const patch = Object.fromEntries(
        Object.entries(draft).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(baseline[key]))
      );

      const updated = await updateGroup(group.id, patch);

      let msg = 'Group settings updated successfully.';
      if (updated.admitted && updated.admitted.length > 0) {
        const admittedCount = updated.admitted.length;
        const admittedWord = admittedCount === 1 ? 'member' : 'members';
        const pendingCount = updated.stillPending || 0;
        if (pendingCount > 0) {
          const requestWord = pendingCount === 1 ? 'request' : 'requests';
          msg = `Group opened — ${admittedCount} pending ${admittedWord} joined. ${pendingCount} ${requestWord} still waiting for a spot.`;
        } else {
          msg = `Group opened — ${admittedCount} pending ${admittedWord} joined.`;
        }
      }
      setName(draft.name);
      setDescription(draft.description);
      setCourse(draft.course);
      setToast({ text: msg, variant: 'success' });
      setMembersVersion((v) => v + 1);
      setRequestsVersion((v) => v + 1);
    } catch (err) {
      if (['name', 'membershipType', 'maxMembers'].includes(err?.field)) {
        setFieldErrors({ [err.field]: err.message });
        focusFirstError({ [err.field]: err.message });
      } else {
        setGeneralError(err.message || 'Failed to update group');
      }
    } finally {
      setIsSaving(false);
    }
  };

  /** Steps the member cap, clamped to the 2-50 the API accepts. */
  const stepMaxMembers = (delta) => {
    const current = Number(maxMembers);
    const base = Number.isNaN(current) ? 2 : current;
    setMaxMembers(Math.min(50, Math.max(2, base + delta)));
    setFieldErrors((prev) => {
      if (!prev.maxMembers) return prev;
      const next = { ...prev };
      delete next.maxMembers;
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    try {
      await deleteGroup(group.id);
      setDeleteDialogOpen(false);
      if (onGroupRemoved) {
        onGroupRemoved(group.id, { text: `Deleted "${group.name}"`, variant: 'danger' });
      }
    } catch (err) {
      // The dialog is on top of the form, so an inline form error would be
      // invisible; close it and toast, like a failed kick or reject.
      setDeleteDialogOpen(false);
      setToast({ text: err.message || 'Could not delete the group', variant: 'danger' });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col transition-colors duration-200">
      <Toast message={toast} onClose={() => setToast(null)} />
      {/* Sticky header — the detail page's bar, without share or the gear that
          would point back at this very page */}
      <GroupHeaderBar overlapCover onBack={() => guardNavigation(onBack)} onOpenSettings={onOpenSettings} />

      {/* Hero: the app banner every list page uses, not the group's cover —
          that stays a picker inside the details card (N-39). */}
      <div
        className="relative w-full bg-cover bg-center h-[240px] sm:h-[250px] md:h-[256px] select-none"
        style={{ backgroundImage: "url('/assets/banner-settings.webp')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/30 pointer-events-none" />
        <div className="absolute bottom-8 sm:bottom-10 left-5 sm:left-10 lg:left-12 right-5 z-10 min-w-0">
          <h1 className="font-bricolage text-2xl sm:text-4xl lg:text-[44px] leading-[1.25] pb-1.5 -mb-1.5 font-extrabold text-white tracking-tight drop-shadow-lg truncate">
            Group settings
          </h1>
          <p className="text-white/90 text-sm sm:text-lg font-medium drop-shadow-sm mt-1 truncate">{group.name}</p>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-8 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Group Details (Bigger with more width) */}
          <div className="col-span-12 lg:col-span-7 xl:col-span-8">
            {/* Section 1: Group Details Card */}
            <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 sm:p-8 shadow-sm transition-colors space-y-6">
              <div className="flex items-center pb-6 border-b border-[var(--border)]">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <Settings size={24} />
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                      Group details
                    </h2>
                    <p className="text-sm sm:text-base text-[var(--text-muted)] mt-1">
                      Update group information, category, and access preferences.
                    </p>
                  </div>
                </div>
              </div>

                <form onSubmit={handleSave} className="space-y-6">
                  {/* Name */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="name" className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                        Group Name <span className="text-[var(--danger)]">*</span>
                      </label>
                      <CharCount value={name} max={LIMITS.GROUP_NAME_MAX} className="mb-2" />
                    </div>
                    <input
                      id="name"
                      autoComplete="off"
                      type="text"
                      maxLength={LIMITS.GROUP_NAME_MAX}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.name;
                            return next;
                          });
                        }
                      }}
                      placeholder="Group name"
                      className={`w-full px-4 py-3 rounded-xl bg-[var(--bg-input)] border ${
                        fieldErrors.name
                          ? 'border-danger/60 focus:border-[var(--danger)]'
                          : 'border-[var(--border)] focus:border-[var(--accent)]'
                      } text-sm sm:text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors`}
                    />
                    {fieldErrors.name && (
                      <p className="text-xs sm:text-sm text-[var(--danger)] mt-1.5">{fieldErrors.name}</p>
                    )}
                  </div>

                  {/* Category & Membership Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <span className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                        Category
                      </span>
                      <Select
                        value={category}
                        onChange={setCategory}
                        options={categoryOptions}
                        ariaLabel="Category"
                        align="left"
                        className="[&>button]:px-4 [&>button]:py-3 [&>button]:text-sm sm:[&>button]:text-base [&>button]:bg-[var(--bg-input)]"
                      />
                    </div>

                    <div>
                      <span className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                        Membership Type
                      </span>
                      <Select
                        value={membershipType}
                        onChange={setMembershipType}
                        options={membershipTypeOptions}
                        ariaLabel="Membership type"
                        align="left"
                        disabled={!canChangeType}
                        className="[&>button]:px-4 [&>button]:py-3 [&>button]:text-sm sm:[&>button]:text-base [&>button]:bg-[var(--bg-input)]"
                      />
                      {fieldErrors.membershipType ? (
                        <p className="text-xs sm:text-sm text-[var(--danger)] mt-1.5">{fieldErrors.membershipType}</p>
                      ) : !canChangeType && (
                        <p className="mt-1.5 text-xs text-[var(--text-muted)]">Only the owner can change how people join.</p>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="description" className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                        Description
                      </label>
                      <CharCount value={description} max={LIMITS.DESCRIPTION_MAX} className="mb-2" />
                    </div>
                    <textarea
                      id="description"
                      rows={3}
                      maxLength={LIMITS.DESCRIPTION_MAX}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What is this group about?"
                      className="w-full px-4 py-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] text-sm sm:text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors resize-y leading-relaxed"
                    />
                  </div>

                  {/* Course code & Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="course" className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                          Course Code
                        </label>
                        <CharCount value={course} max={LIMITS.COURSE_CODE_MAX} quiet className="mb-2" />
                      </div>
                      <input
                        id="course"
                        type="text"
                        maxLength={LIMITS.COURSE_CODE_MAX}
                        value={course}
                        onChange={(e) => setCourse(e.target.value)}
                        placeholder="Course code"
                        className="w-full px-4 py-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] text-sm sm:text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors uppercase"
                      />
                    </div>

                    <div>
                      <span className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                        Type
                      </span>
                      <Select
                        value={type}
                        onChange={setType}
                        options={groupTypeOptions}
                        ariaLabel="Group type"
                        align="left"
                        className="[&>button]:px-4 [&>button]:py-3 [&>button]:text-sm sm:[&>button]:text-base [&>button]:bg-[var(--bg-input)]"
                      />
                    </div>
                  </div>

                  {/* Max Members */}
                  <div>
                    <label htmlFor="maxMembers" className="block text-sm sm:text-base font-bold text-[var(--text-primary)] mb-2 font-bricolage">
                      Max Members
                    </label>
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`flex items-center rounded-xl border bg-[var(--bg-input)] overflow-hidden h-[52px] ${
                          fieldErrors.maxMembers
                            ? 'border-danger/60'
                            : 'border-[var(--border)] focus-within:border-[var(--accent)]'
                        }`}
                      >
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label="Decrease max members"
                          onClick={() => stepMaxMembers(-1)}
                          disabled={Number(maxMembers) <= 2}
                          className="w-11 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Minus size={15} strokeWidth={2.5} />
                        </button>

                        <input
                          id="maxMembers"
                          type="number"
                          inputMode="numeric"
                          min={2}
                          max={50}
                          value={maxMembers}
                          onChange={(e) => {
                            setMaxMembers(e.target.value);
                            if (fieldErrors.maxMembers) {
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.maxMembers;
                                return next;
                              });
                            }
                          }}
                          className="no-spinner w-14 h-full bg-transparent border-x border-[var(--border)] text-center font-mono text-base text-[var(--text-primary)] outline-none"
                        />

                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label="Increase max members"
                          onClick={() => stepMaxMembers(1)}
                          disabled={Number(maxMembers) >= 50}
                          className="w-11 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Plus size={15} strokeWidth={2.5} />
                        </button>
                      </div>

                      <span className="text-xs sm:text-sm text-[var(--text-muted)]">2–50 peers</span>
                    </div>
                    {fieldErrors.maxMembers && (
                      <p className="text-xs sm:text-sm text-[var(--danger)] mt-1.5">{fieldErrors.maxMembers}</p>
                    )}
                  </div>

                  {/* Tags */}
                  <TagEditor value={tags} onChange={setTags} />

                  {/* Cover — the same banner picker the create dialog uses */}
                  <CoverBanner value={cover} onChange={setCover} />

                  {generalError && (
                    <div className="p-3.5 rounded-xl bg-[var(--danger-tint)] border border-danger/20 text-xs sm:text-sm text-[var(--danger)] ">
                      {generalError}
                    </div>
                  )}

                  {/* Save / Cancel — the same floating bar as Settings and
                      Edit profile, instead of a button buried at the bottom
                      of the form (GSET-03). */}
                  <SaveBar
                    isDirty={isDirty}
                    isSaving={isSaving}
                    onCancel={handleCancelChanges}
                    type="submit"
                    saveLabel="Save changes"
                  />
                </form>
        </section>
      </div>

      {/* RIGHT COLUMN: Members Management, Join Requests & Destructive Zone */}
      <div className="col-span-12 lg:col-span-5 xl:col-span-4 space-y-6">
        {/* Members Management Panel */}
        <MembersPanel
          key={`members-${group.id}-${membersVersion}`}
          groupId={group.id}
          role={role}
          currentUser={currentUser}
          group={group}
          onToast={setToast}
        />

        {/* Join Requests Panel (Leader Only, placed under members) */}
        {isLeader && (
          <JoinRequestsPanel
            key={`requests-${group.id}-${requestsVersion}`}
            groupId={group.id}
            onApproved={() => setMembersVersion((v) => v + 1)}
            onToast={setToast}
          />
        )}

        {/* Destructive Action Zone: Delete for the owner, Leave for everyone else (N-15) */}
        {canDelete ? (
          /* LEADER: Danger Zone */
          <section className="bg-[var(--danger-tint)] border border-danger/40 rounded-2xl p-5 sm:p-7 shadow-sm transition-colors space-y-4">
            <div className="flex items-center gap-3 pb-3.5 border-b border-danger/20">
              <div className="w-10 h-10 rounded-xl bg-[var(--danger-tint)] border border-danger/20 flex items-center justify-center text-[var(--danger)] shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--danger)] font-bricolage tracking-tight">
                  Danger zone
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Irreversible actions and permanent deletion of this group.
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <p className="text-sm font-semibold text-[var(--danger)] ">Delete this group</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  Permanently removes all group tasks, messages, and member access. This cannot be undone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[var(--danger)] hover:brightness-90 text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm cursor-pointer text-center"
              >
                Delete group
              </button>
            </div>
          </section>
        ) : (
          /* MEMBER: Leave Group Action */
          <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-7 shadow-sm space-y-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)] font-bricolage">
                Leave group
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                You will lose access to group tasks and chat channels. You can rejoin at any time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLeaveDialogOpen(true)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-danger-tint hover:bg-danger/20 text-[var(--danger)] text-xs sm:text-sm font-semibold transition-colors cursor-pointer text-center"
            >
              Leave group
            </button>
          </section>
        )}
      </div>
    </div>
  </div>

      {/* Delete Group Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete this group?"
        body={`Are you sure you want to delete "${group.name}"? All tasks, messages and members are removed and it cannot be undone.`}
        confirmLabel="Delete group"
        destructive={true}
        onConfirm={handleConfirmDelete}
      />

      <LeaveGroupDialog
        isOpen={leaveDialogOpen}
        onClose={() => setLeaveDialogOpen(false)}
        group={group}
        currentUserId={currentUser?.id}
        onLeft={onGroupRemoved}
        onError={setToast}
      />

      {/* In-app exits only; a refresh gets the browser's own prompt (GSET-06). */}
      <ConfirmDialog
        isOpen={isPromptOpen}
        onClose={cancelNavigation}
        title="Discard your changes?"
        body="You have unsaved changes to this group. If you leave now, they will be discarded."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmNavigation}
      />
    </div>
  );
}
