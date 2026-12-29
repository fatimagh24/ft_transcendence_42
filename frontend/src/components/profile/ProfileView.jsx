import { useState, useEffect } from 'react';
import {
  ExternalLink,
  Pencil,
  Link as LinkIcon,
  GraduationCap,
  BookOpen,
  Calendar,
  Target,
  Code2,
  Users,
  Compass,
  BarChart2,
  Award,
  Plus,
  Mail,
  Github,
  Linkedin,
  Globe
} from 'lucide-react';
import Sidebar from '../common/Sidebar';
import Avatar from '../common/Avatar';
import Toast from '../common/Toast';
import GroupHeaderBar from '../groups/GroupHeaderBar';
import EmptyState from '../common/EmptyState';
import ConnectButton from '../connections/ConnectButton';
import { getCurrentUser, getUserById } from '../../services/profile';
import ErrorState from '../common/ErrorState';
import { goTo } from '../../utils/navigate';
import ShareButton from '../common/ShareButton';
import { sortNames } from '../../utils/sort';
import { DEFAULT_BANNER } from '../../data/profileOptions';

// SVG Icons for Links

const GOAL_ICONS = [Target, Code2, Users, BarChart2, Compass, Award];

/**
 * Unified Profile View Component
 * Serves both `/profile` (own profile, isOwn=true) and `/user/:userId` (public profile, isOwn=false).
 */
export default function ProfileView({
  currentUser,
  userId,
  isOwn = true,
  onOpenHome,
  onOpenGroups,
  onOpenProfile,
  onOpenSettings,
  onOpenEditProfile,
  onSignOut,
  onBack,
  initialToast = null,
}) {
  const [profile, setProfile] = useState(() => (isOwn && currentUser ? currentUser : null));
  const [isLoading, setIsLoading] = useState(() => !(isOwn && currentUser));
  const [isNotFound, setIsNotFound] = useState(false);
  // A failed load (GEN-16) is not "not found": it gets ErrorState + Retry,
  // and `loadAttempt` re-runs the fetch.
  const [loadError, setLoadError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState('skills'); // 'skills' | 'interests'
  const [toastMessage, setToastMessage] = useState(initialToast);

  // Sync initialToast changes
  useEffect(() => {
    if (initialToast) {
      setToastMessage(initialToast);
    }
  }, [initialToast]);

  // Fetch target profile on mount or when userId/isOwn changes
  useEffect(() => {
    let isMounted = true;
    if (!profile || (!isOwn && profile.id !== userId)) {
      setIsLoading(true);
    }
    setIsNotFound(false);
    setLoadError(null);

    if (isOwn) {
      getCurrentUser()
        .then((user) => {
          if (isMounted) {
            setProfile(user);
            setIsLoading(false);
          }
        })
        .catch((err) => {
          if (isMounted) {
            setIsLoading(false);
            setLoadError(err);
          }
        });
    } else if (userId) {
      getUserById(userId)
        .then((user) => {
          if (isMounted) {
            if (!user) {
              setIsNotFound(true);
            } else {
              setProfile(user);
            }
            setIsLoading(false);
          }
        })
        .catch((err) => {
          if (isMounted) {
            setIsLoading(false);
            setLoadError(err);
          }
        });
    }

    return () => {
      isMounted = false;
    };
  }, [userId, isOwn, loadAttempt]);

  // Keep profile synchronized with incoming currentUser changes
  useEffect(() => {
    if (isOwn && currentUser) {
      setProfile(currentUser);
    }
  }, [isOwn, currentUser]);

  // Sidebar navigation handler
  const handleSidebarNavigate = (nav) => {
    if (nav === 'Home' && onOpenHome) {
      onOpenHome();
    } else if (nav === 'Groups' && onOpenGroups) {
      onOpenGroups();
    } else if (nav === 'Explore') {
      goTo('/explore');
    } else if (nav === 'Connections') {
      goTo('/connections');
    }
  };


  // Loading skeleton state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
        <Sidebar
          activeNav=""
          onNavigate={handleSidebarNavigate}
          currentUser={currentUser}
          onOpenProfile={onOpenProfile}
          onOpenSettings={onOpenSettings}
          onSignOut={onSignOut}
        />
        <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-h-screen bg-[var(--bg-page)] transition-colors duration-200 flex flex-col">
          <div className="w-full h-[180px] sm:h-[210px] bg-[var(--bg-card)] animate-pulse rounded-b-2xl sm:rounded-b-3xl" />
          <div className="w-full px-4 sm:px-8 lg:px-10 pb-12 -mt-14 sm:-mt-16 space-y-6 animate-pulse">
            <div className="h-32 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
            <div className="flex flex-col lg:flex-row gap-6 mt-6">
              <div className="w-full lg:w-[62%] space-y-6">
                <div className="h-36 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
                <div className="h-48 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
              </div>
              <div className="w-full lg:w-[38%] space-y-6">
                <div className="h-44 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
                <div className="h-44 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)]" />
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // A load that failed with nothing to show (GEN-16). A profile already on
  // screen stays; the failure was a refresh.
  if (loadError && !profile) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
        <Sidebar
          activeNav=""
          onNavigate={handleSidebarNavigate}
          currentUser={currentUser}
          onOpenProfile={onOpenProfile}
          onOpenSettings={onOpenSettings}
          onSignOut={onSignOut}
        />
        <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-h-screen bg-[var(--bg-page)] transition-colors duration-200 flex flex-col items-center justify-center p-6">
          <div className="max-w-md w-full">
            <ErrorState error={loadError} onRetry={() => setLoadAttempt((n) => n + 1)} title="Profile could not be loaded" />
          </div>
        </main>
      </div>
    );
  }

  // Not found treatment
  if (isNotFound || !profile) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
        <Sidebar
          activeNav=""
          onNavigate={handleSidebarNavigate}
          currentUser={currentUser}
          onOpenProfile={onOpenProfile}
          onOpenSettings={onOpenSettings}
          onSignOut={onSignOut}
        />
        <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] h-[100dvh] md:min-h-[100dvh] overflow-hidden bg-[var(--bg-page)] transition-colors duration-200 flex flex-col items-center justify-center p-6">
          <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-8 text-center space-y-4 max-w-md w-full shadow-xs">
            <div className="w-12 h-12 rounded-full bg-[var(--danger-tint)] text-[var(--danger)] flex items-center justify-center mx-auto">
              <Users size={22} />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-primary)] font-bricolage">
              Student Profile Not Found
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-sm mx-auto">
              The requested student profile either does not exist or has been removed.
            </p>
            <button
              type="button"
              onClick={onBack || onOpenHome}
              className="px-5 py-2.5 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-all cursor-pointer"
            >
              Go back
            </button>
          </section>
        </main>
      </div>
    );
  }

  const hasSkills = profile.skills && profile.skills.length > 0;
  const hasInterests = profile.interests && profile.interests.length > 0;
  // Alphabetical for scanning (PROF-08). Sorted here, not in the data layer:
  // the profile keeps the order the user typed them in.
  const sortedSkills = sortNames(profile.skills || []);
  const sortedInterests = sortNames(profile.interests || []);
  const sortedGoals = sortNames(profile.goals || []);

  const availableLinks = [];
  if (profile.links?.github) {
    availableLinks.push({
      key: 'github',
      url: profile.links.github,
      icon: Github,
      label: profile.links.github.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    });
  }
  if (profile.links?.portfolio) {
    availableLinks.push({
      key: 'portfolio',
      url: profile.links.portfolio,
      icon: Globe,
      label: profile.links.portfolio.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    });
  }
  if (profile.links?.linkedin) {
    availableLinks.push({
      key: 'linkedin',
      url: profile.links.linkedin,
      icon: Linkedin,
      label: profile.links.linkedin.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    });
  }

  // `email` is in the payload only when the viewer may see it (SET-08).
  const academicRows = [
    { key: 'email', icon: Mail, text: profile.email },
    { key: 'university', icon: GraduationCap, text: profile.academic?.university },
    { key: 'major', icon: BookOpen, text: profile.academic?.major },
    { key: 'year', icon: Calendar, text: profile.academic?.year },
  ].filter((r) => r.text && r.text.trim().length > 0);

  const hasAcademic = academicRows.length > 0;
  const hasGoals = profile.goals && profile.goals.length > 0;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
      {/* Shared Persistent Sidebar */}
      <Sidebar
        activeNav=""
        onNavigate={handleSidebarNavigate}
        currentUser={currentUser}
        onOpenProfile={onOpenProfile}
        onOpenSettings={onOpenSettings}
        onSignOut={onSignOut}
      />

      {/* Main Content Region */}
      <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-h-screen bg-[var(--bg-page)] transition-colors duration-200 flex flex-col">
        {/* ========================================================================= */}
        {/* 1. HERO BANNER */}
        {/* ========================================================================= */}
        <GroupHeaderBar overlapCover onBack={isOwn ? undefined : onBack || onOpenHome} onOpenSettings={onOpenSettings} />
        <div
          className="relative w-full bg-cover bg-center h-[240px] sm:h-[250px] md:h-[256px] border-0 outline-none select-none"
          style={{ backgroundImage: `url('${DEFAULT_BANNER}')` }}
        >
          {/* Subtle gradient scrim for text readability */}
          <div className="absolute inset-0 bg-black/25 bg-gradient-to-l from-black/55 via-black/30 to-black/15 pointer-events-none" />

        </div>

        {/* ========================================================================= */}
        {/* 2. IDENTITY HEADER & TWO-COLUMN CARD GRID */}
        {/* ========================================================================= */}
        <div className="w-full px-4 sm:px-8 lg:px-10 pb-12">
          {/* Identity Header Card */}
          <section
            aria-label="User Identity"
            className="relative -mt-14 sm:-mt-16 lg:-mt-[30px] z-10"
          >
            {/* DESKTOP STEPPED CARD BACKGROUND (md and above) */}
            <div className="hidden lg:block absolute inset-0 pointer-events-none select-none">
              {/* Composite container with unified subtle drop shadow */}
              <div className="relative w-full h-full drop-shadow-xs">
                {/* 1. Base Card: covers full width from top-[30px] to bottom with clean left, bottom, and top-right borders */}
                <div className="absolute inset-x-0 bottom-0 top-[30px] bg-[var(--bg-card)] border-l border-b border-[var(--border)] rounded-b-2xl sm:rounded-b-3xl rounded-tr-none" />

                {/* 2. Lower Right Section: owns BOTH border-t and border-r with rounded-tr-none matching the base card */}
                <div className="absolute top-[30px] right-0 w-[310px] bottom-0 border-t border-r border-[var(--border)] rounded-tr-none rounded-br-2xl sm:rounded-br-3xl" />

                {/* 3. Raised Tab on the left: from left: 0 to right: 366px (310px + 56px), height 31px */}
                <div className="absolute top-0 left-0 right-[366px] h-[31px] bg-[var(--bg-card)] border-t border-l border-[var(--border)] rounded-tl-2xl sm:rounded-tl-3xl" />

                {/* 4. The S-Curve Transition Connector (moved further left to right-[310px], width 56px) */}
                <div className="absolute top-0 right-[310px] w-[56px] h-[31px]">
                  <svg
                    width="56"
                    height="31"
                    viewBox="0 0 56 31"
                    fill="none"
                    className="w-full h-full block"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M 0,0 C 28,0 28,30 56,30 L 56,31 L 0,31 Z"
                      fill="var(--bg-card)"
                    />
                    <path
                      d="M 0,0 C 28,0 28,30 56,30"
                      stroke="var(--border)"
                      strokeWidth="1"
                      fill="none"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* MOBILE REGULAR CARD BACKGROUND (< md) */}
            <div className="lg:hidden absolute inset-0 bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl shadow-xs pointer-events-none" />

            {/* CARD CONTENT */}
            <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 min-w-0 pr-4">
                {/* Large Avatar moved up so it starts with the white line */}
                <div className="relative -mt-16 sm:-mt-22 lg:-mt-24 shrink-0 self-start">
                  <Avatar
                    user={profile}
                    size="xl"
                    showPresence={true}
                    ringSurface="border-[var(--bg-card)]"
                    className="w-24 h-24 sm:w-[130px] sm:h-[130px] text-3xl sm:text-4xl shadow-md ring-4 sm:ring-[6px] ring-[var(--bg-card)]"
                    style={{
                      width: 'clamp(96px, 14vw, 130px)',
                      height: 'clamp(96px, 14vw, 130px)',
                      fontSize: 'clamp(1.75rem, 3vw, 2.5rem)',
                    }}
                  />
                </div>

                {/* Name & Tagline */}
                <div className="min-w-0 pt-1 sm:pt-0">
                  <h1 className="font-bricolage text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                    {profile.name}
                  </h1>
                  {profile.tagline && (
                    <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 font-medium leading-normal">
                      {profile.tagline}
                    </p>
                  )}
                </div>
              </div>

              {/* Right side: Connect (public only) or Edit profile (own only), then Share (everyone) */}
              <div className="flex items-center justify-end gap-3 self-start lg:self-center shrink-0 w-full lg:w-[310px] mt-2 lg:mt-0 lg:pt-4">
                  {!isOwn && profile && (
                    <ConnectButton
                      userId={profile.id || userId}
                      connection={profile.connection}
                      person={{
                        name: profile.name,
                        initials: profile.initials,
                        tagline: profile.tagline
                      }}
                      size="md"
                    />
                  )}
                  {isOwn && onOpenEditProfile && (
                    <button
                      type="button"
                      onClick={onOpenEditProfile}
                      className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl sm:rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-sm font-semibold text-[var(--text-primary)] transition-all cursor-pointer shadow-xs hover:shadow-sm active:scale-95"
                    >
                      <Pencil size={16} className="text-[var(--text-muted)]" />
                      <span>Edit profile</span>
                    </button>
                  )}
                  {/* Own profile lives at /profile, which is private; the shareable form is /user/:id. */}
                  <ShareButton
                    path={`/user/${profile.id || userId}`}
                    size={18}
                    title="Share profile"
                    className="w-[42px] h-[42px] rounded-xl sm:rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all cursor-pointer shadow-xs hover:shadow-sm active:scale-95 flex items-center justify-center"
                  />
              </div>
            </div>
          </section>

          {/* ========================================================================= */}
          {/* 3. TWO-COLUMN CARD GRID */}
          {/* ========================================================================= */}
          <div className="flex flex-col lg:flex-row gap-6 mt-6">
            {/* LEFT COLUMN (~62%). `contents` below lg: its cards become
                siblings of the right column so Links can go last (PROF-10). */}
            <div className="contents lg:block lg:w-[62%] lg:space-y-6">
              {/* Card a) About me */}
              <section
                aria-label="About me"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs text-left"
              >
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    About me
                  </h2>
                </div>

                {profile.bio ? (
                  <p className="text-xs sm:text-sm text-[rgb(var(--text-primary-rgb)/0.9)] leading-relaxed whitespace-pre-line">
                    {profile.bio}
                  </p>
                ) : (
                  <EmptyState
                    variant="compact"
                    title="No bio provided yet"
                    actionLabel={isOwn && onOpenEditProfile ? 'Add bio' : undefined}
                    actionIcon={Plus}
                    onAction={isOwn ? () => onOpenEditProfile('profile') : undefined}
                  />
                )}
              </section>

              {/* Card b) Tabbed Card: Skills | Interests */}
              <section
                aria-label="Skills and Interests"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs text-left"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] mb-4 select-none">
                  <div className="flex items-center gap-6 text-sm">
                    {['skills', 'interests'].map((tab) => {
                      const label = tab.charAt(0).toUpperCase() + tab.slice(1);
                      const isActive = activeTab === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setActiveTab(tab)}
                          className={`pb-3 relative font-medium transition-colors cursor-pointer ${
                            isActive
                              ? 'text-[var(--accent)] font-semibold border-b-2 border-[var(--accent)] -mb-[1px]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Skills Tab Panel */}
                {activeTab === 'skills' && (
                  <div>
                    {hasSkills ? (
                      <div className="flex flex-wrap gap-2">
                        {sortedSkills.map((skill) => (
                          <span
                            key={skill}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border)] transition-colors"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        variant="compact"
                        icon={Code2}
                        title="No skills listed yet"
                        description="Highlight your technical proficiencies, frameworks, and programming languages."
                        actionLabel={isOwn && onOpenEditProfile ? 'Add skills' : undefined}
                        actionIcon={Plus}
                        onAction={isOwn ? () => onOpenEditProfile('skills') : undefined}
                      />
                    )}
                  </div>
                )}

                {/* Interests Tab Panel */}
                {activeTab === 'interests' && (
                  <div>
                    {hasInterests ? (
                      <div className="flex flex-wrap gap-2">
                        {sortedInterests.map((interest) => (
                          <span
                            key={interest}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border)] transition-colors"
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        variant="compact"
                        icon={Compass}
                        title="No interests added yet"
                        description="Share the academic subjects, study goals, or research areas you are passionate about."
                        actionLabel={isOwn && onOpenEditProfile ? 'Add interests' : undefined}
                        actionIcon={Plus}
                        onAction={isOwn ? () => onOpenEditProfile('interests') : undefined}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* Card c) Links — last on phone (PROF-10) */}
              <section
                aria-label="Links"
                className="order-last lg:order-none bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs text-left"
              >
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Links
                  </h2>
                </div>

                {availableLinks.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5">
                    {availableLinks.map((link) => {
                      const Icon = link.icon;
                      return (
                        <a
                          key={link.key}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between px-3.5 py-3 rounded-xl border border-[var(--border)] bg-[rgb(var(--bg-input-rgb)/0.4)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 pr-2">
                            <div className="shrink-0 text-[var(--text-primary)]">
                              <Icon size={18} />
                            </div>
                            <span className="text-xs font-semibold truncate">
                              {link.label}
                            </span>
                          </div>
                          <ExternalLink
                            size={14}
                            className="text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0 transition-colors"
                          />
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    variant="compact"
                    icon={LinkIcon}
                    title="No links connected yet"
                    description="Connect your GitHub, LinkedIn, or portfolio website to share with classmates."
                    actionLabel={isOwn && onOpenEditProfile ? 'Connect links' : undefined}
                    actionIcon={Plus}
                    onAction={isOwn ? () => onOpenEditProfile('links') : undefined}
                  />
                )}
              </section>
            </div>

            {/* RIGHT COLUMN (~38%) */}
            <div className="w-full lg:w-[38%] space-y-6">
              {/* Card d) Academic Info */}
              <section
                aria-label="Academic Info"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs text-left"
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Academic Info
                  </h2>
                </div>

                {hasAcademic ? (
                  <div className="space-y-3.5">
                    {academicRows.map((row) => {
                      const Icon = row.icon;
                      return (
                        <div key={row.key} className="flex items-center gap-3">
                          <Icon size={17} className="text-[var(--text-muted)] shrink-0" />
                          <span className="text-xs sm:text-sm text-[var(--text-primary)] font-medium leading-tight">
                            {row.text}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    variant="compact"
                    icon={GraduationCap}
                    title="No academic info provided yet"
                    description="Add your university, major and academic year."
                    actionLabel={isOwn && onOpenEditProfile ? 'Add academic details' : undefined}
                    actionIcon={Plus}
                    onAction={isOwn ? () => onOpenEditProfile('academic') : undefined}
                  />
                )}
              </section>

              {/* Card e) Goals */}
              <section
                aria-label="Goals"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs text-left"
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bricolage text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Goals
                  </h2>
                </div>

                {hasGoals ? (
                  <div className="space-y-3.5">
                    {sortedGoals.map((goal, idx) => {
                      const Icon = GOAL_ICONS[idx % GOAL_ICONS.length];
                      return (
                        <div key={goal} className="flex items-center gap-3">
                          <Icon size={17} className="text-[var(--text-muted)] shrink-0" />
                          <span className="text-xs sm:text-sm text-[var(--text-primary)] font-medium leading-tight">
                            {goal}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    variant="compact"
                    icon={Target}
                    title="No goals listed yet"
                    description="Set learning goals to keep yourself motivated and find peers with similar targets."
                    actionLabel={isOwn && onOpenEditProfile ? 'Add goals' : undefined}
                    actionIcon={Plus}
                    onAction={isOwn ? () => onOpenEditProfile('goals') : undefined}
                  />
                )}
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Singleton Toast Notification */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
