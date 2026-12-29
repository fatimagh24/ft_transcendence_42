/**
 * Client-side navigation for views that are not App.jsx.
 *
 * The app routes on `popstate`, so pushing a URL is only half of a navigation —
 * the event has to be dispatched too. That pair was copy-pasted into every
 * sidebar handler and the ones that forgot it silently did nothing.
 */

// Every entry the app pushes is tagged so `goBack` can tell "there is an app
// page behind me" from "the user deep-linked here and Back would leave the site".
const APP_STATE = { app: true };

/**
 * A view with unsaved work registers here so it can stop a navigation before it
 * happens. Exactly one slot: only one dirty form is ever on screen, and a
 * second registration replacing the first is the right behaviour when one
 * dirty view routes to another.
 *
 * The guard receives the navigation it is blocking and returns false to stop
 * it; it replays that callback itself once the user confirms.
 *
 * @param {(proceed: () => void) => boolean} fn
 * @returns {() => void} unregister
 */
let navigationGuard = null;

export function registerNavigationGuard(fn) {
  navigationGuard = fn;
  return () => {
    if (navigationGuard === fn) navigationGuard = null;
  };
}

/**
 * Runs `proceed` unless a registered guard blocks it.
 *
 * Exported because App.jsx's own handlers navigate with `pushPath` +
 * `setCurrentRoute` instead of `goTo`, so they do not pass through here on
 * their own — the sidebar walked straight out of a dirty form.
 *
 * @param {() => void} proceed
 */
export function runGuarded(proceed) {
  if (navigationGuard && navigationGuard(proceed) === false) return;
  proceed();
}

const withGuard = runGuarded;

/** Push a URL without routing. App.jsx uses this and sets the route itself. */
export function pushPath(path) {
  if (typeof window === 'undefined') return;
  window.history.pushState(APP_STATE, '', path);
}

/**
 * @param {string} path e.g. '/connections'
 */
export function goTo(path) {
  if (typeof window === 'undefined') return;
  withGuard(() => {
    pushPath(path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

/**
 * Go to the page the user was on before this one. Falls back to `fallback`
 * when this page was opened directly (fresh tab, pasted link) and there is no
 * app page behind it.
 *
 * @param {string} fallback e.g. '/groups'
 */
export function goBack(fallback = '/') {
  if (typeof window === 'undefined') return;
  withGuard(() => {
    if (window.history.state?.app) {
      window.history.back();
    } else {
      // goTo, not withGuard again — the guard has already had its say.
      pushPath(fallback);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  });
}
