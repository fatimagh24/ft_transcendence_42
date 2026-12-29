import { useState, useEffect, useLayoutEffect, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
// One chunk per view (GEN-01): the login page no longer downloads the
// workspace, and a route's code arrives the first time it is opened.
const DashboardView = lazy(() => import('./components/DashboardView'));
const GroupWorkspaceView = lazy(() => import('./components/GroupWorkspaceView'));
const MyGroupsView = lazy(() => import('./components/MyGroupsView'));
const ExploreView = lazy(() => import('./components/ExploreView'));
const GroupDetailView = lazy(() => import('./components/GroupDetailView'));
const GroupSettingsView = lazy(() => import('./components/groups/GroupSettingsView'));
const ConnectionsView = lazy(() => import('./components/connections/ConnectionsView'));
const AuthView = lazy(() => import('./components/AuthView'));
const ProfileView = lazy(() => import('./components/profile/ProfileView'));
const SettingsView = lazy(() => import('./components/profile/SettingsView'));
const EditProfileView = lazy(() => import('./components/profile/EditProfileView'));
const PrivacyPolicyView = lazy(() => import('./components/legal/PrivacyPolicyView'));
const TermsView = lazy(() => import('./components/legal/TermsView'));
import Sidebar from './components/common/Sidebar';
import { fromApi } from './services/profile';
import { clearGroups, dropGroup, fetchMyGroups, useGroup } from './data/groups';
import FloatingTimer from './components/dashboard/FloatingTimer';
import { logout } from './services/auth';
import api, { onSessionLost, refresh } from './services/api';
import { connectSocket, disconnectSocket } from './services/socket';
import { getMe, subscribeMe } from './utils/session';
import { reset as resetFocusTimer } from './utils/focusTimer';
import { resolveTheme, subscribeTheme } from './utils/theme';
import { pushPath, goBack, goTo, runGuarded } from './utils/navigate';
import { isLeaderOrOwner } from './utils/groupPermissions';
import EmptyState from './components/common/EmptyState';
import ErrorState from './components/common/ErrorState';
import { GroupCardSkeleton } from './components/common/Skeleton';
import { Compass } from 'lucide-react';
import ErrorBoundary from './components/common/ErrorBoundary';

const isAuthRoute = (path) => {
  return [
    '/signin',
    '/login',
    '/signup',
    '/verify-email',
    '/forgot-password',
    '/forgot-password/verify',
    '/forgot-password/reset',
    '/auth/callback'
  ].some((p) => path === p || path.startsWith(p + '/'));
};

const parsePublicProfileUserId = (path) => {
  const match = path.match(/^\/user\/([^/?#]+)/);
  return match ? match[1] : null;
};

// /settings/ is /settings: a trailing slash is dropped in place before the
// path is read, so every compare downstream (routing, AuthView, Settings'
// canonical URL) sees one spelling.
const cleanPathname = () => {
  const { pathname, search, hash } = window.location;
  if (pathname.length > 1 && pathname.endsWith('/')) {
    window.history.replaceState(window.history.state, '', pathname.replace(/\/+$/, '') + search + hash);
  }
  return window.location.pathname;
};

const resolveRoute = (path, currentUserId, isAuthenticated) => {
  if (path === '/privacy') {
    return { view: 'privacy', userId: null, isOwn: false };
  }
  if (path === '/terms') {
    return { view: 'terms', userId: null, isOwn: false };
  }
  if (isAuthRoute(path)) {
    // Signed in already (Back after signing in, a second tab): Home, not the
    // form. /auth/callback stays: linking Google comes back there signed in.
    if (isAuthenticated && path !== '/auth/callback') {
      window.history.replaceState({ app: true }, '', '/');
      return { view: 'dashboard', userId: null, isOwn: false };
    }
    return { view: 'auth', userId: null, isOwn: false };
  }
  if (!isAuthenticated) {
    return { view: 'auth', userId: null, isOwn: false };
  }
  if (path === '/profile/edit') {
    return { view: 'profile-edit', userId: currentUserId, isOwn: true };
  }
  // Bare /settings is the section list on a phone (General on desktop, where
  // both columns show); a named section opens that section.
  if (path === '/settings' || path === '/profile/settings') {
    return { view: 'settings', section: null, userId: null, isOwn: false };
  }
  // Only the six real sections; /settings/anything-else is a 404 (D-19).
  const settingsMatch = path.match(/^\/settings\/(general|notifications|privacy|security|account|support)$/);
  if (settingsMatch) {
    return { view: 'settings', section: settingsMatch[1], userId: null, isOwn: false };
  }
  if (path === '/profile') {
    return { view: 'profile', userId: currentUserId, isOwn: true };
  }
  const publicUserId = parsePublicProfileUserId(path);
  if (publicUserId) {
    const isOwn = currentUserId ? currentUserId === publicUserId : false;
    return { view: 'public-profile', userId: publicUserId, isOwn };
  }
  if (path === '/groups') {
    return { view: 'groups', userId: null, isOwn: false };
  }
  const groupSettingsMatch = path.match(/^\/groups\/([^/?#]+)\/settings/);
  if (groupSettingsMatch) {
    return { view: 'group-settings', groupId: groupSettingsMatch[1], userId: null, isOwn: false };
  }
  if (path === '/explore') {
    return { view: 'explore', userId: null, isOwn: false };
  }
  if (path === '/connections') {
    return { view: 'connections', userId: null, isOwn: false };
  }
  // A group's page is reachable from two places and the URL says which, so
  // the sidebar stays on the section you were browsing and Back returns there.
  const exploreGroupMatch = path.match(/^\/explore\/([^/?#]+)/);
  if (exploreGroupMatch) {
    return { view: 'group-detail', groupId: exploreGroupMatch[1], origin: 'explore', userId: null, isOwn: false };
  }
  const groupDetailMatch = path.match(/^\/groups\/([^/?#]+)$/);
  if (groupDetailMatch) {
    return { view: 'group-detail', groupId: groupDetailMatch[1], origin: 'groups', userId: null, isOwn: false };
  }
  // The workspace is per group and the URL says which (WS-01), so a link can
  // be shared and two tabs stop fighting over one remembered id. The old
  // bare /workspace still opens the first group you are in.
  const workspaceMatch = path.match(/^\/groups\/([^/?#]+)\/workspace/);
  if (workspaceMatch || path === '/workspace') {
    return { view: 'workspace', groupId: workspaceMatch ? workspaceMatch[1] : null, userId: null, isOwn: false };
  }
  if (path === '/' || path === '') {
    return { view: 'dashboard', userId: null, isOwn: false };
  }
  // No pattern matched (a typo, a removed page): say so instead of showing
  // Home under a wrong URL (D-19). A known pattern with an unknown id keeps
  // its own "not found" message.
  return { view: 'not-found', userId: null, isOwn: false };
};

// Not the session, only a hint for the script in index.html: paint the first
// frame dark for a signed-in person with the dark theme.
const hintSignedIn = (signedIn) => {
  try {
    if (signedIn) sessionStorage.setItem('halaqa_auth', 'true');
    else sessionStorage.removeItem('halaqa_auth');
  } catch {
    // private window: the first frame is light
  }
};

/**
 * Asks the server who is signed in (the refresh cookie) before anything shows,
 * so a signed-in person never sees the sign-in page flash. <html> already
 * carries the page colour. No answer counts as signed out.
 */
export default function App() {
  const [boot, setBoot] = useState(null);
  useEffect(() => {
    refresh()
      .catch(() => null)
      .then((session) => {
        hintSignedIn(Boolean(session));
        setBoot({ user: session?.user ?? null });
      });
  }, []);
  return boot && <AppShell initialUser={boot.user} />;
}

function AppShell({ initialUser }) {
  // The preference is owned by utils/theme.js; this is the painted result.
  const [theme, setTheme] = useState(() => resolveTheme());
  useEffect(() => subscribeTheme((pref) => setTheme(resolveTheme(pref))), []);
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(initialUser));
  const [currentUser, setCurrentUser] = useState(() => (initialUser ? fromApi(initialUser) : {}));

  const [currentRoute, setCurrentRoute] = useState(() => {
    const isAuthed = Boolean(initialUser);
    const pathname = cleanPathname();
    if (!isAuthed && (pathname === '/' || pathname === '')) {
      window.history.replaceState({}, '', '/login');
    }
    return resolveRoute(window.location.pathname, initialUser?.id, isAuthed);
  });

  const [profileToast, setProfileToast] = useState(null);
  const [groupsToast, setGroupsToast] = useState(null);

  // A saved profile, picture or presence reaches the whole shell. Another id means
  // another tab of this browser signed in as someone else: the cookie is theirs
  // now, so this tab starts over as them.
  useEffect(
    () => subscribeMe(() => {
      const me = getMe();
      if (me && isAuthenticated && me.id !== currentUser.id) startSession(me);
      else if (me) setCurrentUser(fromApi(me));
    }),
    [isAuthenticated, currentUser.id]
  );

  // Quiet hours and deadline mails are counted in the person's own time zone.
  useEffect(() => {
    if (!isAuthenticated) return;
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    api.get('/api/me/settings')
      .then((settings) => settings.timeZone !== timeZone && api.patch('/api/me/settings', { timeZone }))
      .catch(() => {});
  }, [isAuthenticated, currentUser.id]);

  // One live connection for as long as somebody is signed in.
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    connectSocket();
    return disconnectSocket;
  }, [isAuthenticated, currentUser.id]);

  // Track active sidebar tab
  const [activeNav, setActiveNav] = useState(() => {
    if (currentRoute.view === 'connections') return 'Connections';
    if (currentRoute.view === 'groups' || currentRoute.view === 'group-settings') return 'Groups';
    if (currentRoute.view === 'group-detail') return currentRoute.origin === 'groups' ? 'Groups' : 'Explore';
    if (currentRoute.view === 'explore') return 'Explore';
    return 'Home';
  });

  // Clean normal route navigation without flash effect
  const navigateWithTransition = (updateRouteFn) => {
    updateRouteFn();
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  };

  // Sync activeNav with current route
  useEffect(() => {
    if (currentRoute.view === 'dashboard') {
      setActiveNav('Home');
    } else if (currentRoute.view === 'groups' || currentRoute.view === 'group-settings') {
      setActiveNav('Groups');
    } else if (currentRoute.view === 'explore') {
      setActiveNav('Explore');
    } else if (currentRoute.view === 'group-detail') {
      setActiveNav(currentRoute.origin === 'groups' ? 'Groups' : 'Explore');
    } else if (currentRoute.view === 'connections') {
      setActiveNav('Connections');
    }
  }, [currentRoute.view, currentRoute.origin]);

  // Keep view synchronized with browser navigation
  useEffect(() => {
    const handleLocationChange = () => {
      navigateWithTransition(() => {
        setCurrentRoute(resolveRoute(cleanPathname(), currentUser.id, isAuthenticated));
      });
    };

    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, [currentUser.id, isAuthenticated]);

  // The address decides which group is shown. The page waits for it (a refresh,
  // a shared link), then who you are in it decides: the workspace is for
  // members, the settings are for leaders (GSET-08, D-23). The others are sent
  // on in place, and the page they may not see never mounts.
  const { group: routeGroup, error: groupError, retry: retryGroup } = useGroup(currentRoute.groupId);
  const groupElsewhere =
    currentRoute.view === 'workspace' && routeGroup?.membership.joined === false
      ? `/explore/${routeGroup.id}`
      : currentRoute.view === 'group-settings' && routeGroup && !isLeaderOrOwner(routeGroup.membership.role)
        ? `/groups/${routeGroup.id}`
        : null;
  const needsGroup = ['group-detail', 'group-settings', 'workspace'].includes(currentRoute.view);
  const view = needsGroup && (!routeGroup || groupElsewhere) ? 'group-pending' : currentRoute.view;

  const replaceRoute = (path) => {
    window.history.replaceState({ app: true }, '', path);
    setCurrentRoute(resolveRoute(path, currentUser.id, isAuthenticated));
  };
  useEffect(() => {
    if (groupElsewhere) replaceRoute(groupElsewhere);
  }, [groupElsewhere]);

  // The old bare /workspace opens the first group you are in.
  const [workspaceError, setWorkspaceError] = useState(null);
  const bareWorkspace = currentRoute.view === 'workspace' && !currentRoute.groupId;
  useEffect(() => {
    if (!bareWorkspace || workspaceError) return undefined;
    let live = true;
    fetchMyGroups()
      .then(([first]) => live && replaceRoute(first ? `/groups/${first.id}/workspace` : '/groups'))
      .catch((err) => live && setWorkspaceError(err));
    return () => {
      live = false;
    };
  }, [bareWorkspace, workspaceError]);

  // Only apply dark theme to the app when authenticated AND inside the workspace.
  // The login/signup page and terms/privacy when unauthenticated MUST ALWAYS remain in white/light mode.
  const isDarkApplied = Boolean(isAuthenticated && theme === 'dark' && currentRoute.view !== 'auth');

  useEffect(() => {
    // Every colour must flip in the same frame (THEME-01): the per-element
    // `transition-colors` durations otherwise make parts of the page lag.
    // `.no-transitions` is on for exactly one frame; hover fades are untouched.
    const root = document.documentElement;
    root.classList.add('no-transitions');
    if (isDarkApplied) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    void root.offsetWidth; // flush the style change before transitions come back
    requestAnimationFrame(() => root.classList.remove('no-transitions'));
    // index.html painted a page-coloured frame before tokens.css loaded; from
    // here on the token owns the colour, so the theme toggle is not shadowed.
    document.documentElement.style.background = 'var(--bg-page)';
  }, [isDarkApplied]);

  const handleOpenProfile = (options = {}) => {
    const toast = typeof options === 'object' && options?.toast ? options.toast : null;
    setProfileToast(toast);
    pushPath('/profile');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'profile', userId: currentUser.id, isOwn: true });
    });
  };

  const handleOpenSettings = (initialSection = null) => {
    // No section = the list (phone) / General (desktop) at /settings; a named
    // section (the bell's "Notifications", the legal pages' return) opens it.
    pushPath(initialSection ? `/settings/${initialSection}` : '/settings');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'settings', section: initialSection, userId: null, isOwn: false });
    });
  };

  // `section` is an edit-profile section id ('skills', 'goals', …); it rides
  // along as the hash so EditProfileView can scroll to it (N-18).
  const handleOpenEditProfile = (section) => {
    pushPath(typeof section === 'string' ? `/profile/edit#${section}` : '/profile/edit');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'profile-edit', userId: currentUser.id, isOwn: true });
    });
  };

  const handleOpenPublicProfile = (userId) => {
    if (userId === currentUser.id) {
      handleOpenProfile();
      return;
    }
    pushPath(`/user/${userId}`);
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'public-profile', userId, isOwn: false });
    });
  };

  const handleOpenHome = () => {
    pushPath('/');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'dashboard', userId: null, isOwn: false });
    });
  };

  const handleOpenGroups = () => {
    pushPath('/groups');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'groups', userId: null, isOwn: false });
    });
  };

  const handleOpenExplore = () => {
    pushPath('/explore');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'explore', userId: null, isOwn: false });
    });
  };

  const handleOpenConnections = () => {
    pushPath('/connections');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'connections', userId: null, isOwn: false });
    });
  };

  const handleOpenPrivacy = () => {
    pushPath('/privacy');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'privacy', userId: null, isOwn: false });
    });
  };

  const handleOpenTerms = () => {
    pushPath('/terms');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'terms', userId: null, isOwn: false });
    });
  };

  const handleOpenGroupSettings = (group) => {
    if (!group) return;
    // Leaders only. The gear is already hidden for members; this stops the
    // action itself, which is not the same thing.
    if (!isLeaderOrOwner(group.membership?.role)) return;
    pushPath(`/groups/${group.id}/settings`);
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'group-settings', groupId: group.id, origin: currentRoute.origin, userId: null, isOwn: false });
    });
  };

  // Back goes to whatever page was open before (browser history). The
  // fallback only fires on a deep link, where settings was not opened from
  // anywhere — then the group's detail page is the sensible parent.
  const handleBackFromGroupSettings = () => {
    const base = currentRoute.origin === 'explore' ? '/explore' : '/groups';
    goBack(currentRoute.groupId ? `${base}/${currentRoute.groupId}` : '/groups');
  };

  // You left it or deleted it. The page goes first: while it is up, a group
  // that is missing from the store is asked from the server again.
  const handleGroupRemoved = (groupId, toast = null) => {
    flushSync(() => {
      setGroupsToast(toast);
      handleOpenGroups();
    });
    dropGroup(groupId);
  };

  const handleOpenGroupDetail = (group, origin = 'explore') => {
    const base = origin === 'groups' ? '/groups' : '/explore';
    pushPath(`${base}/${group.id}`);
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'group-detail', groupId: group.id, origin, userId: null, isOwn: false });
    });
  };

  const handleOpenWorkspace = (group) => {
    pushPath(`/groups/${group.id}/workspace`);
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'workspace', groupId: group.id, userId: null, isOwn: false });
    });
  };

  const handleWorkspaceBack = () => goBack('/');

  // Legal pages: signed out they always return to login (the one hardcoded
  // Back in the app); signed in they return to the previous page, or to the
  // Support section that links to them when opened directly.
  const handleLegalBack = () => {
    if (!isAuthenticated) {
      pushPath('/login');
      navigateWithTransition(() => {
        setCurrentRoute({ view: 'auth', userId: null, isOwn: false });
      });
      return;
    }
    goBack('/settings/support');
  };

  // A view with unsaved work registers a guard; these handlers navigate with
  // pushPath directly rather than goTo, so they have to consult it themselves
  // or the sidebar leaves a dirty form without asking (GSET-06).
  const handleSidebarNavigate = (itemName) => runGuarded(() => {
    if (itemName === 'Home') {
      if (currentRoute.view !== 'dashboard') {
        handleOpenHome();
      }
    } else if (itemName === 'Groups') {
      if (currentRoute.view !== 'groups') {
        handleOpenGroups();
      }
    } else if (itemName === 'Explore') {
      if (currentRoute.view !== 'explore') {
        handleOpenExplore();
      }
    } else if (itemName === 'Connections') {
      if (currentRoute.view !== 'connections') handleOpenConnections();
    } else {
      setActiveNav(itemName);
    }
  });

  // After the render that leaves the old page: an empty store while a group page
  // is still up would ask the server for that group again.
  useLayoutEffect(() => clearGroups, [currentUser.id]);

  // Nothing of one person stays for the next one in this tab.
  const forgetPerson = () => {
    resetFocusTimer();
    setProfileToast(null);
    setGroupsToast(null);
  };

  const startSession = (user) => {
    forgetPerson();
    hintSignedIn(true);
    setIsAuthenticated(true);
    setCurrentUser(fromApi(user));
    handleOpenHome();
  };

  // Signed out, or the server ended the session.
  const leaveSession = () => {
    forgetPerson();
    hintSignedIn(false);
    setIsAuthenticated(false);
    setCurrentUser({});
    pushPath('/login');
    navigateWithTransition(() => {
      setCurrentRoute({ view: 'auth', userId: null, isOwn: false });
    });
  };
  // Only setters and refs inside, so the first render's copy is good for life.
  useEffect(() => onSessionLost(leaveSession), []);

  const handleSignOut = () => {
    // Fire-and-forget: the UI signs out at once, the server clears its cookie.
    logout().catch(() => {});
    leaveSession();
  };

  return (
    <div
      data-theme={isDarkApplied ? 'dark' : 'light'}
      className={`min-h-screen font-sans selection:bg-[var(--accent)] selection:text-[var(--btn-primary-text)] bg-[var(--bg-page)] text-[var(--text-primary)] ${
        isDarkApplied ? 'dark' : 'light'
      }`}
    >
      {/* Running / paused focus timer follows you off Home (run 30) */}
      <FloatingTimer hidden={!isAuthenticated || ['dashboard', 'auth', 'privacy', 'terms'].includes(currentRoute.view)} />

      {/* Fallback is nothing on purpose: <html> already carries the page colour. */}
      <ErrorBoundary resetKey={`${currentRoute.view}:${currentRoute.groupId || ''}:${currentRoute.userId || ''}`}>
      <Suspense fallback={null}>
      {['dashboard', 'groups', 'explore', 'group-detail', 'group-settings', 'group-pending', 'connections', 'not-found'].includes(view) ? (
        <div className="min-h-screen font-sans bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col md:flex-row transition-colors duration-200">
          <Sidebar
            activeNav={activeNav}
            onNavigate={handleSidebarNavigate}
            currentUser={currentUser}
            /* The account menu leaves the page too, so it asks first as well. */
            onOpenProfile={() => runGuarded(handleOpenProfile)}
            onOpenSettings={() => runGuarded(handleOpenSettings)}
            onSignOut={() => runGuarded(handleSignOut)}
          />
          <main id="main-content-canvas" className="flex-1 min-w-0 min-h-screen md:ml-[var(--sidebar-w,16rem)] transition-[margin,background-color,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] bg-[var(--bg-page)]">
            {view === 'dashboard' ? (
              <DashboardView
                currentUser={currentUser}
                onViewAllGroups={handleOpenGroups}
                onOpenExplore={handleOpenExplore}
                onOpenSettings={handleOpenSettings}
                onOpenWorkspace={handleOpenWorkspace}
                onSelectGroup={(group) => handleOpenGroupDetail(group, 'groups')}
              />
            ) : view === 'groups' ? (
              <MyGroupsView
                initialToast={groupsToast}
                onOpenExplore={handleOpenExplore}
                onOpenSettings={handleOpenSettings}
                onOpenWorkspace={handleOpenWorkspace}
                onSelectGroup={(group) => handleOpenGroupDetail(group, 'groups')}
              />
            ) : view === 'explore' ? (
              <ExploreView
                onSelectGroup={handleOpenGroupDetail}
                onOpenWorkspace={handleOpenWorkspace}
                onOpenSettings={handleOpenSettings}
              />
            ) : view === 'group-settings' ? (
              <GroupSettingsView
                key={`group-settings-${currentRoute.groupId}`}
                group={routeGroup}
                currentUser={currentUser}
                onBack={handleBackFromGroupSettings}
                onGroupRemoved={handleGroupRemoved}
                onOpenSettings={handleOpenSettings}
              />
            ) : view === 'connections' ? (
              <ConnectionsView
                onOpenPublicProfile={handleOpenPublicProfile}
                onOpenSettings={handleOpenSettings}
              />
            ) : view === 'group-pending' && groupError?.status !== 404 ? (
              <div className="p-6 sm:p-10">
                {groupError || workspaceError ? (
                  <ErrorState
                    error={groupError || workspaceError}
                    onRetry={groupError ? retryGroup : () => setWorkspaceError(null)}
                    title="The group could not be loaded"
                  />
                ) : (
                  <GroupCardSkeleton count={1} />
                )}
              </div>
            ) : view === 'not-found' ? (
              <div className="min-h-[100dvh] flex items-center justify-center p-6">
                <div className="w-full max-w-md">
                  <EmptyState
                    icon={Compass}
                    title="Page not found"
                    description="There is nothing at this address. Check the link, or head back."
                    actions={
                      <div className="flex items-center justify-center gap-2.5">
                        <button type="button" onClick={() => goTo('/')} className="px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bricolage text-xs font-bold hover:opacity-90 transition-all cursor-pointer active:scale-95">Go home</button>
                        <button type="button" onClick={() => (window.history.length > 1 ? window.history.back() : goTo('/'))} className="px-4 py-2 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-primary)] font-bricolage text-xs font-semibold transition-all cursor-pointer active:scale-95">Go back</button>
                      </div>
                    }
                  />
                </div>
              </div>
            ) : (
              <GroupDetailView
                key={currentRoute.groupId}
                group={routeGroup}
                currentUser={currentUser}
                onBack={() => goBack(currentRoute.origin === 'groups' ? '/groups' : '/explore')}
                onOpenWorkspace={handleOpenWorkspace}
                onOpenSettings={handleOpenSettings}
                onOpenGroupSettings={handleOpenGroupSettings}
                onGroupRemoved={handleGroupRemoved}
              />
            )}
          </main>
        </div>
      ) : view === 'workspace' ? (
        <GroupWorkspaceView
          key={routeGroup.id}
          group={routeGroup}
          currentUser={currentUser}
          onBack={handleWorkspaceBack}
          onNavigate={handleSidebarNavigate}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onOpenGroupSettings={handleOpenGroupSettings}
          onOpenPublicProfile={handleOpenPublicProfile}
          onSignOut={handleSignOut}
          onGroupRemoved={handleGroupRemoved}
        />
      ) : view === 'profile' ? (
        <ProfileView
          key="profile"
          currentUser={currentUser}
          userId={currentUser.id}
          isOwn={true}
          initialToast={profileToast}
          onOpenHome={handleOpenHome}
          onOpenGroups={handleOpenGroups}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onOpenEditProfile={handleOpenEditProfile}
          onSignOut={handleSignOut}
          onBack={() => goBack('/')}
        />
      ) : view === 'public-profile' ? (
        <ProfileView
          key={`public-profile-${currentRoute.userId}`}
          currentUser={currentUser}
          userId={currentRoute.userId}
          isOwn={currentRoute.isOwn}
          onOpenHome={handleOpenHome}
          onOpenGroups={handleOpenGroups}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onOpenEditProfile={handleOpenEditProfile}
          onSignOut={handleSignOut}
          onBack={() => goBack('/')}
        />
      ) : view === 'settings' ? (
        <SettingsView
          key={`settings-${currentRoute.section || 'list'}`}
          currentUser={currentUser}
          initialSection={currentRoute.section}
          onOpenHome={handleOpenHome}
          onOpenGroups={handleOpenGroups}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onSignOut={handleSignOut}
        />
      ) : view === 'profile-edit' ? (
        <EditProfileView
          key="edit-profile"
          currentUser={currentUser}
          onOpenHome={handleOpenHome}
          onOpenGroups={handleOpenGroups}
          onOpenExplore={handleOpenExplore}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onSignOut={handleSignOut}
        />
      ) : view === 'privacy' ? (
        <div data-theme={isAuthenticated && isDarkApplied ? 'dark' : 'light'} className={isAuthenticated && isDarkApplied ? 'dark' : 'light'}>
          <PrivacyPolicyView
            onBack={handleLegalBack}
            onNavigateTerms={handleOpenTerms}
            isAuthenticated={isAuthenticated}
          />
        </div>
      ) : view === 'terms' ? (
        <div data-theme={isAuthenticated && isDarkApplied ? 'dark' : 'light'} className={isAuthenticated && isDarkApplied ? 'dark' : 'light'}>
          <TermsView
            onBack={handleLegalBack}
            onNavigatePrivacy={handleOpenPrivacy}
            isAuthenticated={isAuthenticated}
          />
        </div>
      ) : (
        <div data-theme="light" className="light">
          <AuthView
            isAuthenticated={isAuthenticated}
            onLoginSuccess={startSession}
          />
        </div>
      )}
      </Suspense>
      </ErrorBoundary>
    </div>
  );
}
