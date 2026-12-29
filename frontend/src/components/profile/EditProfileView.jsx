import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Camera, X, Plus, ArrowLeft, User, GraduationCap, Code2, Heart, Target, Link2, ExternalLink, Pencil, Trash2, Github, Linkedin, Globe } from 'lucide-react';
import Avatar from '../common/Avatar';
import ChipAdder from './ChipAdder';
import Sidebar from '../common/Sidebar';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import SaveBar from '../common/SaveBar';
import useUnsavedChanges from '../common/useUnsavedChanges';
import ConfirmDialog from '../common/ConfirmDialog';
import focusFirstError from '../common/focusFirstError';
import useEscape from '../../utils/useEscape';
import Toast from '../common/Toast';
import Select from '../common/Select';
import ImageCropModal from '../common/ImageCropModal';
import { IMAGE_ACCEPT, IMAGE_HINT, prepareImage } from '../common/ImageUpload';
import CharCount from '../common/CharCount';
import { LIMITS } from '../../data/limits';
import { getCurrentUser, updateProfile, uploadAvatar, removeAvatar } from '../../services/profile';
import { goTo } from '../../utils/navigate';
import ErrorState from '../common/ErrorState';
import GroupHeaderBar from '../groups/GroupHeaderBar';
import { DEFAULT_BANNER, YEAR_OPTIONS, SUGGESTED_SKILLS, SUGGESTED_INTERESTS } from '../../data/profileOptions';
import { initialsOf } from '../../utils/initials';

// Academic years offered on the profile. '' is "not set", which is what a
// fresh account has.

const INTEREST_BADGES = [
  'bg-[var(--badge-green-bg)] text-[var(--badge-green-text)]',
  'bg-[var(--badge-blue-bg)] text-[var(--badge-blue-text)]',
  'bg-[var(--badge-purple-bg)] text-[var(--badge-purple-text)]',
];



export default function EditProfileView({
  currentUser,
  onOpenHome,
  onOpenGroups,
  onOpenExplore,
  onOpenProfile,
  onOpenSettings,
  onSignOut,
}) {
  const [toastMessage, setToastMessage] = useState(null);

  // Form Fields
  const [name, setName] = useState(() => currentUser?.name || '');
  const [tagline, setTagline] = useState(() => currentUser?.tagline || '');
  const [bio, setBio] = useState(() => currentUser?.bio || '');
  const [github, setGithub] = useState(() => currentUser?.links?.github || '');
  const [linkedin, setLinkedin] = useState(() => currentUser?.links?.linkedin || '');
  const [portfolio, setPortfolio] = useState(() => currentUser?.links?.portfolio || '');
  const [skills, setSkills] = useState(() => (currentUser?.skills ? [...currentUser.skills] : []));
  const [interests, setInterests] = useState(() => (currentUser?.interests ? [...currentUser.interests] : []));
  const [goals, setGoals] = useState(() => (currentUser?.goals ? [...currentUser.goals] : []));
  // One chip editor open at a time (N-29): 'skills' | 'interests' | 'goals' |
  // null. Opening another closes it; a ChipAdder drops its unsent text when
  // it closes, like Escape.
  const [openEditor, setOpenEditor] = useState(null);
  // Tapping outside the editor closes it too. Not on a window blur (alt-tab,
  // the picker): the text stays.
  const closeEditorOnBlur = () => {
    if (document.hasFocus()) setOpenEditor(null);
  };
  const [university, setUniversity] = useState(() => currentUser?.academic?.university || '');
  const [major, setMajor] = useState(() => currentUser?.academic?.major || '');
  const [year, setYear] = useState(() => currentUser?.academic?.year || '');
  // A stored year the list does not know about (an old or a future value)
  // stays selectable, so opening the form cannot silently erase it.
  const yearOptions = useMemo(
    () => (year && !YEAR_OPTIONS.some((o) => o.value === year)
      ? [...YEAR_OPTIONS, { value: year, label: year }]
      : YEAR_OPTIONS),
    [year]
  );
  // Saved by its own modal, not by the form, so it never counts as an edit.
  const avatarUrl = currentUser?.avatarUrl || null;

  // Initial loaded baseline for dirty checking
  const [initialValues, setInitialValues] = useState(() => (currentUser ? {
    name: currentUser.name || '',
    tagline: currentUser.tagline || '',
    bio: currentUser.bio || '',
    github: currentUser.links?.github || '',
    linkedin: currentUser.links?.linkedin || '',
    portfolio: currentUser.links?.portfolio || '',
    skills: currentUser.skills ? [...currentUser.skills] : [],
    interests: currentUser.interests ? [...currentUser.interests] : [],
    goals: currentUser.goals ? [...currentUser.goals] : [],
    university: currentUser.academic?.university || '',
    major: currentUser.academic?.major || '',
    year: currentUser.academic?.year || '',
  } : null));
  const [isLoadingUser, setIsLoadingUser] = useState(() => !currentUser);
  // A failed load (GEN-16): ErrorState + Retry instead of an empty form.
  const [loadError, setLoadError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Validation Errors
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  // Avatar Upload / Remove State
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  // Set while the Delete button's confirm is open (PROF-13): 'avatar' | null.
  const [confirmRemove, setConfirmRemove] = useState(null);
  const fileInputRef = useRef(null);

  // LinkedIn-style Profile Photo Modal State
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoModalMode, setPhotoModalMode] = useState('view'); // 'view' | 'edit'
  const [cropImageSrc, setCropImageSrc] = useState(null);
  const [isSavingCrop, setIsSavingCrop] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);




  // These overlays are hand-rolled rather than <Modal>, so they need the
  // page freeze wired up explicitly. Without it the page scrolls behind them and
  // a drag-to-reposition fights the page scroll.
  useBodyScrollLock(photoModalOpen);
  useEscape(photoModalOpen, () => setPhotoModalOpen(false));

  // `/profile/edit#skills` from a profile empty state (N-18): once the form is
  // on screen, centre that section and put the cursor where typing starts —
  // the bio box for About, the chip input (opened here, it autofocuses) for
  // skills, interests and goals, the first control elsewhere.
  useEffect(() => {
    if (isLoadingUser) return;
    const section = window.location.hash.slice(1);
    if (!section) return;
    const card = document.getElementById(`${section}-section-heading`)?.closest('section');
    if (!card) return;
    card.scrollIntoView({ block: 'center' });
    if (section === 'profile') document.getElementById('bio')?.focus({ preventScroll: true });
    else if (section === 'skills' || section === 'interests' || section === 'goals') setOpenEditor(section);
    else card.querySelector('input, textarea, button')?.focus({ preventScroll: true });
  }, [isLoadingUser]);

  // Load user data on mount
  useEffect(() => {
    let isMounted = true;
    setIsLoadingUser(true);
    setLoadError(null);
    getCurrentUser().then((user) => {
      if (!isMounted) return;
      setName(user.name || '');
      setTagline(user.tagline || '');
      setBio(user.bio || '');
      setGithub(user.links?.github || '');
      setLinkedin(user.links?.linkedin || '');
      setPortfolio(user.links?.portfolio || '');
      setSkills(user.skills ? [...user.skills] : []);
      setInterests(user.interests ? [...user.interests] : []);
      setGoals(user.goals ? [...user.goals] : []);
      setUniversity(user.academic?.university || '');
      setMajor(user.academic?.major || '');
      setYear(user.academic?.year || '');

      setInitialValues({
        name: user.name || '',
        tagline: user.tagline || '',
        bio: user.bio || '',
        github: user.links?.github || '',
        linkedin: user.links?.linkedin || '',
        portfolio: user.links?.portfolio || '',
        skills: user.skills ? [...user.skills] : [],
        interests: user.interests ? [...user.interests] : [],
        goals: user.goals ? [...user.goals] : [],
        university: user.academic?.university || '',
        major: user.academic?.major || '',
        year: user.academic?.year || '',
      });
      setIsLoadingUser(false);
    }).catch((err) => {
      if (!isMounted) return;
      setLoadError(err);
      setIsLoadingUser(false);
    });

    return () => {
      isMounted = false;
    };
  }, [loadAttempt]);

  // Single source of truth for dirty state
  const isDirty = useMemo(() => {
    if (!initialValues) return false;
    return (
      name !== initialValues.name ||
      tagline !== initialValues.tagline ||
      bio !== initialValues.bio ||
      github !== initialValues.github ||
      linkedin !== initialValues.linkedin ||
      portfolio !== initialValues.portfolio ||
      university !== initialValues.university ||
      major !== initialValues.major ||
      year !== initialValues.year ||
      JSON.stringify(skills) !== JSON.stringify(initialValues.skills) ||
      JSON.stringify(interests) !== JSON.stringify(initialValues.interests) ||
      JSON.stringify(goals) !== JSON.stringify(initialValues.goals)
    );
  }, [
    name,
    tagline,
    bio,
    github,
    linkedin,
    portfolio,
    university,
    major,
    year,
    skills,
    interests,
    goals,
    initialValues,
  ]);

  // beforeunload for a refresh, ConfirmDialog for every in-app exit (ADD-01).
  const { isPromptOpen, confirmNavigation, cancelNavigation, guardNavigation } =
    useUnsavedChanges(isDirty);

  // Profile Photo Modal Handlers (LinkedIn style)
  const handleOpenPhotoModal = () => {
    setPhotoModalMode('view');
    setPhotoModalOpen(true);
  };

  // Re-crop needs a picture of ours; without one the Edit button is hidden below.
  const handleStartEditPhoto = () => {
    setCropImageSrc(avatarUrl);
    setPhotoModalMode('edit');
  };

  // Both croppers open at once with a skeleton stage while the file decodes (N-20).
  const [cropLoading, setCropLoading] = useState(false);

  const handleFileSelected = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setCropImageSrc(null);
    setPhotoModalMode('edit');
    setPhotoModalOpen(true);
    setCropLoading(true);
    const prepared = await prepareImage(file);
    setCropLoading(false);
    // Cleared only once the file has been read: on Android, clearing it first
    // can revoke the File before its object URL resolves.
    input.value = '';
    if (prepared.error) {
      setPhotoModalOpen(false);
      setToastMessage({ text: prepared.error, variant: 'danger' });
      return;
    }
    setCropImageSrc(prepared.url);
  };

  const handleDeletePhotoFromModal = async () => {
    setIsRemovingAvatar(true);
    try {
      await removeAvatar();
      setToastMessage({ text: 'Profile photo removed', variant: 'danger' });
      setPhotoModalOpen(false);
    } catch (err) {
      setToastMessage({ text: err.message, variant: 'danger' });
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  // A refused upload throws; the cropper stays open and shows the reason.
  const handleSaveCropChanges = async (blob) => {
    setUploadPercent(0);
    setIsSavingCrop(true);
    try {
      await uploadAvatar(blob, setUploadPercent);
      setPhotoModalOpen(false);
      setToastMessage('Profile photo updated');
    } finally {
      setIsSavingCrop(false);
    }
  };

  const handleRemoveSkill = (skillToRemove) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };
  const handleRemoveInterest = (interestToRemove) => {
    setInterests(interests.filter((i) => i !== interestToRemove));
  };
  const handleRemoveGoal = (goalToRemove) => {
    setGoals(goals.filter((g) => g !== goalToRemove));
  };

  // URL Validator Helper
  const isValidUrl = (str) => {
    if (!str || !str.trim()) return true;
    return /^https?:\/\/\S+$/i.test(str.trim()); // the server's rule
  };

  // Submit Handler
  // Cancel: discard edits and stay on the page, restoring the last saved values.
  const handleRevertChanges = () => {
    if (!initialValues) return;
    setName(initialValues.name);
    setTagline(initialValues.tagline);
    setBio(initialValues.bio);
    setGithub(initialValues.github);
    setLinkedin(initialValues.linkedin);
    setPortfolio(initialValues.portfolio);
    setSkills([...(initialValues.skills || [])]);
    setInterests([...(initialValues.interests || [])]);
    setGoals([...(initialValues.goals || [])]);
    setUniversity(initialValues.university || '');
    setMajor(initialValues.major || '');
    setYear(initialValues.year || '');
    setFieldErrors({});
    setToastMessage({ text: 'Changes discarded', variant: 'neutral' });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    const errors = {};
    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = 'Full name is required.';
    } else if (trimmedName.length < LIMITS.NAME_MIN) {
      errors.name = `Full name must be at least ${LIMITS.NAME_MIN} characters.`;
    } else if (trimmedName.length > LIMITS.NAME_MAX) {
      errors.name = `Full name cannot exceed ${LIMITS.NAME_MAX} characters.`;
    }

    if (tagline && tagline.trim().length > LIMITS.TAGLINE_MAX) {
      errors.tagline = `Tagline cannot exceed ${LIMITS.TAGLINE_MAX} characters.`;
    }

    if (bio && bio.length > LIMITS.BIO_MAX) {
      errors.bio = `Bio cannot exceed ${LIMITS.BIO_MAX} characters.`;
    }

    if (github && !isValidUrl(github)) {
      errors.github = 'Please enter a valid URL starting with http:// or https://';
    }
    if (linkedin && !isValidUrl(linkedin)) {
      errors.linkedin = 'Please enter a valid URL starting with http:// or https://';
    }
    if (portfolio && !isValidUrl(portfolio)) {
      errors.portfolio = 'Please enter a valid URL starting with http:// or https://';
    }

    setFieldErrors(errors);
    focusFirstError(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);

    try {
      await updateProfile({
        name: trimmedName,
        tagline: tagline.trim(),
        bio: bio.trim(),
        links: {
          github: github.trim(),
          linkedin: linkedin.trim(),
          portfolio: portfolio.trim(),
        },
        skills,
        interests,
        goals,
        academic: {
          university: university.trim(),
          major: major.trim(),
          year: year.trim(),
        },
      });

      setIsSaving(false);
      // Saved: back to the profile page, which shows the confirmation (PROF-01).
      // Nothing is dirty any more, so no guard is needed on the way out.
      onOpenProfile?.({ toast: { text: 'Profile updated', variant: 'success' } });
    } catch (err) {
      setIsSaving(false);
      if (err.field) {
        setFieldErrors((prev) => ({ ...prev, [err.field]: err.message }));
        // The server names the list, not which of the three links.
        focusFirstError({ [err.field === 'links' ? 'github' : err.field]: err.message });
      } else {
        setToastMessage({ text: err.message || 'Failed to update profile.', variant: 'danger' });
      }
    }
  };

  const handleSidebarNavigate = (itemName) => {
    guardNavigation(() => {
      if (itemName === 'Home') onOpenHome?.();
      else if (itemName === 'Groups') onOpenGroups?.();
      else if (itemName === 'Explore') {
        if (onOpenExplore) onOpenExplore();
        else goTo('/explore');
      } else if (itemName === 'Connections') {
        goTo('/connections');
      }
    });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
      {/* Hidden File Input for Avatar */}
      <input
        ref={fileInputRef}
        name="avatar"
        type="file"
        accept={IMAGE_ACCEPT}
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Shared Persistent Sidebar (Home, Groups, Explore) */}
      <Sidebar
        activeNav=""
        onNavigate={handleSidebarNavigate}
        currentUser={currentUser}
        onOpenProfile={() => guardNavigation(onOpenProfile)}
        onOpenSettings={() => guardNavigation(onOpenSettings)}
        onSignOut={() => guardNavigation(onSignOut)}
      />

      {/* ========================================================================= */}
      {/* MAIN CONTENT AREA */}
      {/* ========================================================================= */}
      <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-h-screen bg-[var(--bg-page)] transition-colors duration-200 flex flex-col">

        {/* ========================================================================= */}
        {/* 1. HERO BANNER */}
        {/* ========================================================================= */}
        <GroupHeaderBar overlapCover onOpenSettings={() => guardNavigation(onOpenSettings)} />
        <div
          className="relative w-full bg-cover bg-center h-[240px] sm:h-[250px] md:h-[256px] border-0 outline-none select-none"
          style={{ backgroundImage: `url('${DEFAULT_BANNER}')` }}
        >
          {/* Subtle gradient scrim for text readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/30 pointer-events-none" />

          {/* Back button & Page title (header row positioned in banner) */}
          <div className="absolute bottom-10 sm:bottom-12 lg:bottom-14 left-5 sm:left-8 lg:left-10 z-20 flex items-center gap-3.5 sm:gap-5">
            <button
              type="button"
              onClick={() => guardNavigation(onOpenProfile)}
              aria-label="Back to profile"
              title="Cancel and return to Profile"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/90 hover:bg-white text-[var(--media-bg)] backdrop-blur-md border border-white/40 shadow-md transition-all cursor-pointer flex items-center justify-center hover:scale-105 active:scale-95 shrink-0"
            >
              <ArrowLeft size={18} strokeWidth={2.2} />
            </button>

            <h1 className="font-bricolage text-2xl sm:text-4xl lg:text-[44px] font-extrabold text-white tracking-tight drop-shadow-lg select-none">
              Edit Profile
            </h1>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. FORM COLUMN */}
        {/* ========================================================================= */}
        <div className="w-full px-4 sm:px-8 lg:px-10 py-8 flex-1 pb-32">
          {isLoadingUser ? (
            <div className="space-y-6 animate-pulse" role="status" aria-label="Loading profile">
              <div className="h-64 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
              <div className="h-48 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
              <div className="h-48 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
            </div>
          ) : loadError ? (
            <ErrorState error={loadError} onRetry={() => setLoadAttempt((n) => n + 1)} title="Your profile could not be loaded" />
          ) : (
            <form noValidate onSubmit={handleSaveProfile} className="space-y-6 text-left pb-24 sm:pb-20">
              {/* SECTION 1: PROFILE */}
              <section
                aria-labelledby="profile-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <User size={16} />
                  </div>
                  <h2 id="profile-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Profile
                  </h2>
                </div>

                <div className="flex flex-col sm:flex-row items-start gap-6 sm:gap-8">
                  {/* Avatar circle with edit button overlapping bottom-right */}
                  <div className="relative shrink-0 self-center sm:self-start">
                    <Avatar
                      user={{ id: currentUser?.id, name: name || 'User', avatarUrl }}
                      size="xl"
                      showPresence={false}
                      className="w-24 h-24 sm:w-28 sm:h-28 text-3xl sm:text-4xl shadow-md ring-4 ring-[var(--bg-card)] cursor-pointer"
                      onClick={handleOpenPhotoModal}
                      style={{
                        width: '112px',
                        height: '112px',
                        fontSize: '2rem',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleOpenPhotoModal}
                      aria-label="Edit profile photo"
                      title="Edit profile photo"
                      className="absolute bottom-0 right-0 p-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] shadow-md text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer hover:scale-105 active:scale-95 flex items-center justify-center"
                    >
                      <Pencil size={15} />
                    </button>
                  </div>

                  {/* Right Fields */}
                  <div className="flex-1 w-full space-y-4">
                    {/* Full Name & Tagline */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="name" className="text-xs font-semibold text-[var(--text-primary)] block">
                            Full name <span className="text-[var(--danger)]">*</span>
                          </label>
                          <CharCount value={name} max={LIMITS.NAME_MAX} quiet />
                        </div>
                        <input
                          id="name"
                          autoComplete="off"
                          type="text"
                          required
                          maxLength={LIMITS.NAME_MAX}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                          }}
                          placeholder="Your full name"
                          className={`w-full h-11 px-3.5 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all ${
                            fieldErrors.name
                              ? 'border-[var(--danger)] bg-[rgb(var(--danger-tint-rgb)/0.4)]'
                              : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                          }`}
                        />
                        {fieldErrors.name && (
                          <p className="text-xs text-[var(--danger)] font-medium">{fieldErrors.name}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="tagline" className="text-xs font-semibold text-[var(--text-primary)] block">
                            Tagline
                          </label>
                          <CharCount value={tagline} max={LIMITS.TAGLINE_MAX} />
                        </div>
                        <input
                          id="tagline"
                          type="text"
                          maxLength={LIMITS.TAGLINE_MAX}
                          value={tagline}
                          onChange={(e) => {
                            setTagline(e.target.value);
                            if (fieldErrors.tagline) setFieldErrors((prev) => ({ ...prev, tagline: '' }));
                          }}
                          placeholder="A short line about you"
                          className={`w-full h-11 px-3.5 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all ${
                            fieldErrors.tagline
                              ? 'border-[var(--danger)]'
                              : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                          }`}
                        />
                        {fieldErrors.tagline && (
                          <p className="text-xs text-[var(--danger)] font-medium">{fieldErrors.tagline}</p>
                        )}
                      </div>
                    </div>

                    {/* About me */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="bio" className="text-xs font-semibold text-[var(--text-primary)] block">
                          About me
                        </label>
                        <CharCount value={bio} max={LIMITS.BIO_MAX} />
                      </div>
                      <textarea
                        id="bio"
                        rows={3}
                        maxLength={LIMITS.BIO_MAX}
                        value={bio}
                        onChange={(e) => {
                          setBio(e.target.value);
                          if (fieldErrors.bio) setFieldErrors((prev) => ({ ...prev, bio: '' }));
                        }}
                        placeholder="Tell others about yourself"
                        className={`w-full p-3.5 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all resize-none ${
                          fieldErrors.bio
                            ? 'border-[var(--danger)]'
                            : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                        }`}
                      />
                      {fieldErrors.bio && (
                        <p className="text-xs text-[var(--danger)] font-medium">{fieldErrors.bio}</p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 2: ACADEMIC INFO */}
              <section
                aria-labelledby="academic-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <GraduationCap size={16} />
                  </div>
                  <h2 id="academic-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Academic Info
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="universityInput" className="text-xs font-semibold text-[var(--text-primary)] block">
                        University
                      </label>
                      <CharCount value={university} max={LIMITS.UNIVERSITY_MAX} quiet />
                    </div>
                    <input
                      id="universityInput"
                      type="text"
                      maxLength={LIMITS.UNIVERSITY_MAX}
                      value={university}
                      onChange={(e) => setUniversity(e.target.value)}
                      placeholder="University name"
                      className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)] text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="majorInput" className="text-xs font-semibold text-[var(--text-primary)] block">
                        Major
                      </label>
                      <CharCount value={major} max={LIMITS.MAJOR_MAX} quiet />
                    </div>
                    <input
                      id="majorInput"
                      type="text"
                      maxLength={LIMITS.MAJOR_MAX}
                      value={major}
                      onChange={(e) => setMajor(e.target.value)}
                      placeholder="Field of study"
                      className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)] text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="yearInput" className="text-xs font-semibold text-[var(--text-primary)] block">
                      Year
                    </label>
                    <Select
                      id="yearInput"
                      value={year}
                      onChange={setYear}
                      options={yearOptions}
                      ariaLabel="Academic year"
                      align="left"
                      className="[&>button]:h-11 [&>button]:px-3.5 [&>button]:bg-[var(--bg-input)] [&>button]:font-normal"
                    />
                  </div>

                </div>
              </section>

              {/* SECTION 3: SKILLS */}
              <section
                aria-labelledby="skills-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <Code2 size={16} />
                  </div>
                  <h2 id="skills-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Skills
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border)] flex items-center gap-2 group transition-colors"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        title={`Remove ${skill}`}
                        aria-label={`Remove ${skill}`}
                        className="text-[var(--text-muted)] hover:text-[var(--danger)] rounded-full transition-colors cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                  <ChipAdder
                    noun="skill"
                    items={skills}
                    onAdd={(value) => setSkills((prev) => [...prev, value])}
                    max={LIMITS.SKILLS_MAX}
                    itemMax={LIMITS.SKILL_MAX}
                    open={openEditor === 'skills'}
                    onOpen={() => setOpenEditor('skills')}
                    onClose={() => setOpenEditor(null)}
                    onBlur={closeEditorOnBlur}
                  />
                </div>

                {/* Suggested skills */}
                {SUGGESTED_SKILLS.filter((s) => !skills.includes(s)).length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-[var(--border)] mt-4 text-xs">
                    <span className="text-[var(--text-muted)] font-medium">Suggested:</span>
                    {SUGGESTED_SKILLS.filter((s) => !skills.includes(s))
                      .slice(0, 8)
                      .map((suggestedSkill) => (
                        <button
                          key={suggestedSkill}
                          type="button"
                          onClick={() => {
                            if (skills.length < LIMITS.SKILLS_MAX && !skills.includes(suggestedSkill)) {
                              setSkills((prev) => [...prev, suggestedSkill]);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-[var(--border)] transition-colors cursor-pointer"
                        >
                          <Plus size={11} className="text-[var(--accent)]" />
                          <span>{suggestedSkill}</span>
                        </button>
                      ))}
                  </div>
                )}
              </section>

              {/* SECTION 4: INTERESTS */}
              <section
                aria-labelledby="interests-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <Heart size={16} />
                  </div>
                  <h2 id="interests-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Interests
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {interests.map((interest, idx) => {
                    const badgeClass = INTEREST_BADGES[idx % INTEREST_BADGES.length];
                    return (
                      <span
                        key={interest}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors ${badgeClass}`}
                      >
                        <span>{interest}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveInterest(interest)}
                          title={`Remove ${interest}`}
                          aria-label={`Remove ${interest}`}
                          className="hover:opacity-75 rounded-full transition-opacity cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    );
                  })}
                  <ChipAdder
                    noun="interest"
                    items={interests}
                    onAdd={(value) => setInterests((prev) => [...prev, value])}
                    max={LIMITS.INTERESTS_MAX}
                    itemMax={LIMITS.INTEREST_MAX}
                    open={openEditor === 'interests'}
                    onOpen={() => setOpenEditor('interests')}
                    onClose={() => setOpenEditor(null)}
                    onBlur={closeEditorOnBlur}
                  />
                </div>

                {/* Suggested interests */}
                {SUGGESTED_INTERESTS.filter((i) => !interests.includes(i)).length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-[var(--border)] mt-4 text-xs">
                    <span className="text-[var(--text-muted)] font-medium">Suggested:</span>
                    {SUGGESTED_INTERESTS.filter((i) => !interests.includes(i))
                      .slice(0, 8)
                      .map((suggestedInterest) => (
                        <button
                          key={suggestedInterest}
                          type="button"
                          onClick={() => {
                            if (interests.length < LIMITS.INTERESTS_MAX && !interests.includes(suggestedInterest)) {
                              setInterests((prev) => [...prev, suggestedInterest]);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-[var(--border)] transition-colors cursor-pointer"
                        >
                          <Plus size={11} className="text-[var(--accent)]" />
                          <span>{suggestedInterest}</span>
                        </button>
                      ))}
                  </div>
                )}
              </section>

              {/* SECTION 4b: GOALS (PROF-02) — the interests chip input, no suggestions */}
              <section
                aria-labelledby="goals-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <Target size={16} />
                  </div>
                  <h2 id="goals-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Goals
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {goals.map((goal) => (
                    <span
                      key={goal}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors bg-[var(--accent-tint)] text-[var(--accent)] border border-[rgb(var(--accent-rgb)/0.2)]"
                    >
                      <span>{goal}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveGoal(goal)}
                        title={`Remove ${goal}`}
                        aria-label={`Remove ${goal}`}
                        className="hover:opacity-75 rounded-full transition-opacity cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}

                  <ChipAdder
                    noun="goal"
                    items={goals}
                    onAdd={(value) => setGoals((prev) => [...prev, value])}
                    max={LIMITS.GOALS_MAX}
                    itemMax={LIMITS.GOAL_MAX}
                    open={openEditor === 'goals'}
                    onOpen={() => setOpenEditor('goals')}
                    onClose={() => setOpenEditor(null)}
                    onBlur={closeEditorOnBlur}
                  />
                </div>

                {fieldErrors.goals && (
                  <p className="text-[11px] text-[var(--danger)] font-medium mt-2 animate-in fade-in">{fieldErrors.goals}</p>
                )}
              </section>

              {/* SECTION 5: LINKS */}
              <section
                aria-labelledby="links-section-heading"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-6 shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                    <Link2 size={16} />
                  </div>
                  <h2 id="links-section-heading" className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Links
                  </h2>
                </div>

                <div className="space-y-4">
                  {/* GitHub URL */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <label htmlFor="github" className="w-32 sm:w-36 text-xs font-semibold text-[var(--text-primary)] shrink-0 flex items-center justify-between gap-2">
                      <span>GitHub URL</span>
                      <CharCount value={github} max={LIMITS.LINK_MAX} quiet />
                    </label>
                    <div className="relative flex-1">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-primary)] pointer-events-none">
                        <Github size={16} />
                      </div>
                      <input
                        id="github"
                        type="url"
                        maxLength={LIMITS.LINK_MAX}
                        value={github}
                        onChange={(e) => {
                          setGithub(e.target.value);
                          if (fieldErrors.github) setFieldErrors((prev) => ({ ...prev, github: '' }));
                        }}
                        placeholder="https://github.com/username"
                        className={`w-full h-11 pl-10 pr-9 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all ${
                          fieldErrors.github
                            ? 'border-[var(--danger)]'
                            : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                        }`}
                      />
                      {github && isValidUrl(github) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = /^https?:\/\//i.test(github.trim()) ? github.trim() : `https://${github.trim()}`;
                            window.open(target, '_blank', 'noopener,noreferrer');
                          }}
                          title="Open link"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Portfolio URL */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <label htmlFor="portfolio" className="w-32 sm:w-36 text-xs font-semibold text-[var(--text-primary)] shrink-0 flex items-center justify-between gap-2">
                      <span>Portfolio URL</span>
                      <CharCount value={portfolio} max={LIMITS.LINK_MAX} quiet />
                    </label>
                    <div className="relative flex-1">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-primary)] pointer-events-none">
                        <Globe size={16} />
                      </div>
                      <input
                        id="portfolio"
                        type="url"
                        maxLength={LIMITS.LINK_MAX}
                        value={portfolio}
                        onChange={(e) => {
                          setPortfolio(e.target.value);
                          if (fieldErrors.portfolio) setFieldErrors((prev) => ({ ...prev, portfolio: '' }));
                        }}
                        placeholder="https://yoursite.com"
                        className={`w-full h-11 pl-10 pr-9 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all ${
                          fieldErrors.portfolio
                            ? 'border-[var(--danger)]'
                            : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                        }`}
                      />
                      {portfolio && isValidUrl(portfolio) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = /^https?:\/\//i.test(portfolio.trim()) ? portfolio.trim() : `https://${portfolio.trim()}`;
                            window.open(target, '_blank', 'noopener,noreferrer');
                          }}
                          title="Open link"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* LinkedIn URL (placed under portfolio) */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <label htmlFor="linkedin" className="w-32 sm:w-36 text-xs font-semibold text-[var(--text-primary)] shrink-0 flex items-center justify-between gap-2">
                      <span>LinkedIn URL</span>
                      <CharCount value={linkedin} max={LIMITS.LINK_MAX} quiet />
                    </label>
                    <div className="relative flex-1">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-primary)] pointer-events-none">
                        <Linkedin size={16} />
                      </div>
                      <input
                        id="linkedin"
                        type="url"
                        maxLength={LIMITS.LINK_MAX}
                        value={linkedin}
                        onChange={(e) => {
                          setLinkedin(e.target.value);
                          if (fieldErrors.linkedin) setFieldErrors((prev) => ({ ...prev, linkedin: '' }));
                        }}
                        placeholder="https://linkedin.com/in/username"
                        className={`w-full h-11 pl-10 pr-9 rounded-xl bg-[var(--bg-input)] border text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-all ${
                          fieldErrors.linkedin
                            ? 'border-[var(--danger)]'
                            : 'border-[var(--border)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.3)] focus:bg-[var(--bg-card)]'
                        }`}
                      />
                      {linkedin && isValidUrl(linkedin) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = /^https?:\/\//i.test(linkedin.trim()) ? linkedin.trim() : `https://${linkedin.trim()}`;
                            window.open(target, '_blank', 'noopener,noreferrer');
                          }}
                          title="Open link"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {(fieldErrors.links || fieldErrors.github || fieldErrors.portfolio || fieldErrors.linkedin) && (
                  <p className="text-xs text-[var(--danger)] font-medium mt-3">
                    {fieldErrors.links || fieldErrors.github || fieldErrors.portfolio || fieldErrors.linkedin}
                  </p>
                )}
              </section>

              {/* SAVE / CANCEL — shared with Settings and group settings */}
              <SaveBar
                isDirty={isDirty}
                isSaving={isSaving}
                onCancel={handleRevertChanges}
                type="submit"
              />
            </form>
          )}
        </div>
      </main>

      {/* ========================================================================= */}
      {/* LINKEDIN-STYLE PROFILE PHOTO MODAL & CROP EDITOR */}
      {/* ========================================================================= */}
      {photoModalOpen && photoModalMode === 'view' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--modal-backdrop)] sm:backdrop-blur-xs animate-in fade-in duration-200">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="photo-modal-view-title"
              className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 relative text-left"
            >
              {/* Top Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
                <h3 id="photo-modal-view-title" className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight">
                  Profile photo
                </h3>
                <button
                  type="button"
                  onClick={() => setPhotoModalOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Center Stage: Circular photo preview */}
              <div className="py-12 px-6 flex items-center justify-center bg-[rgb(var(--bg-input-rgb)/0.3)]">
                <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-full overflow-hidden border-2 border-[var(--border)] bg-[var(--bg-input)] flex items-center justify-center shadow-inner">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={name || 'Profile photo'}
                      className="w-full h-full object-cover select-none"
                    />
                  ) : (
                    <span className="text-5xl font-bold text-[var(--text-muted)] select-none">
                      {initialsOf(name || 'User')}
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom Action Bar: Edit, Update, Delete */}
              <div className="px-6 py-3 border-t border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between">
                <div className="flex items-center gap-3 sm:gap-4">
                  {/* Edit button: opens crop/zoom editor; nothing to crop without a photo */}
                  {avatarUrl?.startsWith('/') && (
                    <button
                      type="button"
                      onClick={handleStartEditPhoto}
                      className="flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <Pencil size={18} />
                      <span className="text-xs font-medium">Edit</span>
                    </button>
                  )}

                  {/* Update button: opens file picker */}
                  <button
                    type="button"
                    onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                        fileInputRef.current.click();
                      }
                    }}
                    className="flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <Camera size={18} />
                    <span className="text-xs font-medium">Update</span>
                  </button>
                </div>

                {/* Delete button: removes avatar */}
                <button
                  type="button"
                  disabled={!avatarUrl || isRemovingAvatar}
                  onClick={() => setConfirmRemove('avatar')}
                  className="flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:hover:text-[var(--text-muted)] disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Trash2 size={18} />
                  <span className="text-xs font-medium">Delete</span>
                </button>
              </div>
              <p className="px-6 pb-4 -mt-1 text-[11px] text-[var(--text-muted)]">{IMAGE_HINT}</p>
            </div>
        </div>
      )}

      <ImageCropModal
        isOpen={photoModalOpen && photoModalMode === 'edit'}
        isLoading={cropLoading}
        imageSrc={cropImageSrc}
        title="Edit image"
        onBack={() => setPhotoModalMode('view')}
        onClose={() => setPhotoModalOpen(false)}
        onSave={handleSaveCropChanges}
        isSaving={isSavingCrop}
        progress={uploadPercent}
      />

      {/* ========================================================================= */}
      {/* IN-APP UNSAVED CHANGES CONFIRMATION MODAL (DESIGN.md §6 Modal) */}
      {/* ========================================================================= */}
      {/* In-app exits only. A browser refresh gets the native prompt, which
          cannot be restyled. */}
      <ConfirmDialog
        isOpen={isPromptOpen}
        onClose={cancelNavigation}
        title="Discard your changes?"
        body="You have unsaved changes. If you leave this page, your edits will be discarded."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmNavigation}
      />

      <ConfirmDialog
        isOpen={confirmRemove !== null}
        onClose={() => setConfirmRemove(null)}
        title="Remove profile photo?"
        body="Your photo is replaced by your initials. This cannot be undone."
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          setConfirmRemove(null);
          handleDeletePhotoFromModal();
        }}
      />

      {/* Singleton Toast Notification */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
