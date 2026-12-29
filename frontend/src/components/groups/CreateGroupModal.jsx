import { useState } from 'react';
import {
  Users,
  BookOpen,
  Tag as TagIcon,
  GraduationCap,
  FileText,
  Lock,
  Globe,
  Info,
  Sparkles,
  Loader2,
  Minus,
  Plus
} from 'lucide-react';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';
import useUnsavedChanges from '../common/useUnsavedChanges';
import Select from '../common/Select';
import CharCount from '../common/CharCount';
import { LIMITS } from '../../data/limits';
import { GROUP_TYPES, EXPLORE_CATEGORIES, MEMBERSHIP_TYPES, DEFAULT_COVER, createGroup } from '../../data/groups';
import { CoverBanner, TagEditor } from './GroupFieldEditors';
import focusFirstError from '../common/focusFirstError';

const FILTERED_GROUP_TYPES = GROUP_TYPES.filter((t) => t !== 'All Types');
const FILTERED_CATEGORIES = EXPLORE_CATEGORIES.filter((c) => c !== 'All');
const FILTERED_MEMBERSHIP = MEMBERSHIP_TYPES.filter((m) => m !== 'All Access');
const openToJoinOption = FILTERED_MEMBERSHIP.find((m) => m === 'Open to Join') || FILTERED_MEMBERSHIP[1];
const requestToJoinOption = FILTERED_MEMBERSHIP.find((m) => m === 'Request to Join') || FILTERED_MEMBERSHIP[0];

const DESCRIPTION_LIMIT = LIMITS.DESCRIPTION_MAX;
const MIN_MEMBERS = LIMITS.MEMBERS_MIN;
const MAX_MEMBERS = LIMITS.MEMBERS_MAX;

function FieldLabel({ htmlFor, required, optional, children, className = '' }) {
  return (
    <label
      htmlFor={htmlFor}
      className={`block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] font-bricolage mb-2 ${className}`}
    >
      {children}
      {required && <span className="text-[var(--danger)] ml-1">*</span>}
      {optional && <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">(optional)</span>}
    </label>
  );
}

export default function CreateGroupModal({ isOpen, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [course, setCourse] = useState('');
  const [type, setType] = useState('Study Group');
  const [category, setCategory] = useState('Other');
  const [description, setDescription] = useState('');
  const [membershipType, setMembershipType] = useState(openToJoinOption);
  const [maxMembers, setMaxMembers] = useState(MIN_MEMBERS);
  const [selectedCover, setSelectedCover] = useState(DEFAULT_COVER);
  const [tags, setTags] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const membersNum = Number(maxMembers);
  const membersOutOfRange =
    maxMembers !== '' && (Number.isNaN(membersNum) || membersNum < MIN_MEMBERS || membersNum > MAX_MEMBERS);

  /** Steps the count, clamped to the allowed range. */
  const stepMembers = (delta) => {
    const current = Number.isNaN(membersNum) ? MIN_MEMBERS : membersNum;
    const next = Math.min(MAX_MEMBERS, Math.max(MIN_MEMBERS, current + delta));
    setMaxMembers(next);
    clearFieldError('maxMembers');
  };

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const resetForm = () => {
    setName('');
    setCourse('');
    setType('Study Group');
    setCategory('Other');
    setDescription('');
    setMembershipType(openToJoinOption);
    setMaxMembers(MIN_MEMBERS);
    setSelectedCover(DEFAULT_COVER);
    setTags([]);
    setErrorMessage('');
    setFieldErrors({});
    setIsSubmitting(false);
  };

  // Anything typed counts as work to lose. The untouched defaults (type,
  // category, membership, cap, first cover) do not, or opening and closing the
  // modal without typing would nag (ADD-01).
  const isDirty =
    name.trim() !== '' ||
    course.trim() !== '' ||
    description.trim() !== '' ||
    tags.length > 0 ||
    selectedCover !== DEFAULT_COVER;

  const { isPromptOpen, confirmNavigation, cancelNavigation, guardNavigation } =
    useUnsavedChanges(isOpen && isDirty);

  const discardAndClose = () => {
    resetForm();
    onClose();
  };

  const handleClose = () => {
    // Escape is a window listener, so it reaches this modal and the confirm on
    // top of it at once. While the confirm is up it owns the key: let it close
    // itself and leave this form where it is.
    if (isPromptOpen) return;
    guardNavigation(discardAndClose);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setFieldErrors({});

    const trimmedName = name.trim();
    const errors = {};
    if (!trimmedName) errors.name = 'Group name is required';
    else if (trimmedName.length < LIMITS.GROUP_NAME_MIN) {
      errors.name = `Group name must be at least ${LIMITS.GROUP_NAME_MIN} characters`;
    }
    if (membersOutOfRange || maxMembers === '') {
      errors.maxMembers = `Pick a number between ${MIN_MEMBERS} and ${MAX_MEMBERS}`;
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      focusFirstError(errors);
      return;
    }

    setIsSubmitting(true);

    try {
      // Optional fields are sent as the user left them — empty. Defaults are
      // the API's job, and an unfilled field must never become invented
      // content ("CS100", a description nobody wrote).
      const payload = {
        name: trimmedName,
        course: course.trim().toUpperCase(),
        type,
        category,
        description: description.trim(),
        membershipType,
        maxMembers: membersNum,
        cover: selectedCover,
        tags
      };

      const newGroup = await createGroup(payload);
      resetForm();
      if (onSuccess) onSuccess(newGroup);
    } catch (err) {
      if (err.field) {
        setFieldErrors({ [err.field]: err.message });
        focusFirstError({ [err.field]: err.message });
      } else {
        setErrorMessage(err.message || 'Failed to create group');
      }
      setIsSubmitting(false);
    }
  };

  const inputBase =
    'w-full pl-11 pr-3.5 py-3 rounded-xl bg-[var(--bg-input)] border text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors';
  const inputTone = (hasError) =>
    hasError
      ? 'border-[var(--danger)] focus:border-[var(--danger)]'
      : 'border-[var(--border)] focus:border-[var(--accent)]';

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="max-w-3xl"
      title={
        <span className="flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-xl bg-[rgb(var(--accent-rgb)/0.1)] border border-[rgb(var(--accent-rgb)/0.25)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Users size={21} strokeWidth={1.9} />
          </span>
          <span className="block">
            <span className="block font-bricolage text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Create New Group
            </span>
            <span className="block text-xs font-normal text-[var(--text-muted)] mt-0.5">
              Build a space for your interests, projects, or classes.
            </span>
          </span>
        </span>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-5">
          {/* Cover */}
          <CoverBanner value={selectedCover} onChange={setSelectedCover} />

          {/* Name & course code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="name" required>Group Name</FieldLabel>
                <CharCount value={name} max={LIMITS.GROUP_NAME_MAX} className="mb-2" />
              </div>
              <div className="relative">
                <Users size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                <input
                  id="name"
                  autoComplete="off"
                  type="text"
                  maxLength={LIMITS.GROUP_NAME_MAX}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  placeholder="Group name"
                  className={`${inputBase} ${inputTone(fieldErrors.name)}`}
                />
              </div>
              {fieldErrors.name && <p className="text-[11px] text-[var(--danger)] mt-1.5">{fieldErrors.name}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="course" optional>Course Code</FieldLabel>
                <CharCount value={course} max={LIMITS.COURSE_CODE_MAX} quiet className="mb-2" />
              </div>
              <div className="relative">
                <BookOpen size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                <input
                  id="course"
                  type="text"
                  maxLength={LIMITS.COURSE_CODE_MAX}
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Course code"
                  className={`${inputBase} ${inputTone(false)} font-mono uppercase`}
                />
              </div>
            </div>
          </div>

          {/* Type & discipline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Group Type</FieldLabel>
              <div className="relative">
                <TagIcon size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none z-10" />
                <Select
                  value={type}
                  onChange={setType}
                  options={FILTERED_GROUP_TYPES}
                  ariaLabel="Group type"
                  align="left"
                  className="[&>button]:pl-11 [&>button]:py-3 [&>button]:bg-[var(--bg-input)]"
                />
              </div>
            </div>

            <div>
              <FieldLabel required>Category</FieldLabel>
              <div className="relative">
                <GraduationCap size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none z-10" />
                <Select
                  value={category}
                  onChange={(val) => {
                    setCategory(val);
                    clearFieldError('category');
                  }}
                  options={FILTERED_CATEGORIES}
                  ariaLabel="Category"
                  align="left"
                  className="[&>button]:pl-11 [&>button]:py-3 [&>button]:bg-[var(--bg-input)]"
                />
              </div>
              {fieldErrors.category && (
                <p className="text-[11px] text-[var(--danger)] mt-1.5">{fieldErrors.category}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <FieldLabel htmlFor="description" optional>Group Description</FieldLabel>
            <div className="relative">
              <FileText size={17} className="absolute left-3.5 top-3.5 text-[var(--text-muted)] pointer-events-none" />
              <textarea
                id="description"
                rows={3}
                maxLength={DESCRIPTION_LIMIT}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
                className={`${inputBase} ${inputTone(false)} resize-none pb-7`}
              />
              <CharCount
                value={description}
                max={DESCRIPTION_LIMIT}
                className="absolute bottom-2.5 right-3.5 pointer-events-none"
              />
            </div>
          </div>

          {/* Membership & capacity */}
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border)] bg-[rgb(var(--bg-hover-rgb)/0.5)]">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:divide-x lg:divide-[var(--border)]">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-1.5 mb-2 h-5">
                  <FieldLabel required className="mb-0">Membership Type</FieldLabel>
                  <span
                    className="text-[var(--text-muted)] leading-none"
                    title="Open groups let anyone join instantly. Request groups put new members in the leader's approval inbox."
                  >
                    <Info size={14} />
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {[
                    {
                      value: openToJoinOption,
                      icon: Globe,
                      title: openToJoinOption,
                      hint: 'Anyone can join instantly'
                    },
                    {
                      value: requestToJoinOption,
                      icon: Lock,
                      title: requestToJoinOption,
                      hint: 'Leader approves new members'
                    }
                  ].map((option) => {
                    const Icon = option.icon;
                    const isSelected = membershipType === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setMembershipType(option.value)}
                        aria-pressed={isSelected}
                        className={`flex items-center gap-3 p-3.5 min-h-[72px] rounded-xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] ring-1 ring-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[rgb(var(--accent-rgb)/0.15)] text-[var(--accent)]'
                              : 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold font-bricolage text-[var(--text-primary)] leading-tight">
                            {option.title}
                          </span>
                          <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{option.hint}</span>
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:pl-5">
                <div className="flex items-center mb-2 h-5">
                  <FieldLabel htmlFor="maxMembers" required className="mb-0">Max Members</FieldLabel>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className={`flex items-center rounded-xl border bg-[var(--bg-input)] overflow-hidden h-[52px] ${
                      fieldErrors.maxMembers || membersOutOfRange
                        ? 'border-[var(--danger)]'
                        : 'border-[var(--border)] focus-within:border-[var(--accent)]'
                    }`}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Decrease max members"
                      onClick={() => stepMembers(-1)}
                      disabled={membersNum <= MIN_MEMBERS}
                      className="w-11 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Minus size={15} strokeWidth={2.5} />
                    </button>

                    <input
                      id="maxMembers"
                      type="number"
                      inputMode="numeric"
                      min={MIN_MEMBERS}
                      max={MAX_MEMBERS}
                      value={maxMembers}
                      onChange={(e) => {
                        setMaxMembers(e.target.value);
                        clearFieldError('maxMembers');
                      }}
                      className="no-spinner w-14 h-full bg-transparent border-x border-[var(--border)] text-center font-mono text-base text-[var(--text-primary)] outline-none"
                    />

                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Increase max members"
                      onClick={() => stepMembers(1)}
                      disabled={membersNum >= MAX_MEMBERS}
                      className="w-11 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Plus size={15} strokeWidth={2.5} />
                    </button>
                  </div>

                  <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">Peers</span>
                </div>
                <p
                  className={`text-[11px] mt-2 ${
                    fieldErrors.maxMembers || membersOutOfRange
                      ? 'text-[var(--danger)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {fieldErrors.maxMembers
                    || (membersOutOfRange
                      ? `Pick a number between ${MIN_MEMBERS} and ${MAX_MEMBERS}`
                      : `${MIN_MEMBERS}–${MAX_MEMBERS} peers. You can change this later.`)}
                </p>
              </div>
            </div>
          </div>

          {/* Tags */}
          <TagEditor value={tags} onChange={setTags} />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
          {errorMessage ? (
            <p className="text-xs text-[var(--danger)] font-semibold">{errorMessage}</p>
          ) : <div />}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-bold transition-colors shadow-sm flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              <span>Create group</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>

      <ConfirmDialog
        isOpen={isPromptOpen}
        onClose={cancelNavigation}
        title="Discard this group?"
        body="You have not created this group yet. If you close now, what you typed is lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmNavigation}
      />
    </>
  );
}
