import { useState, useEffect, useRef, useCallback } from 'react';
import { registerNavigationGuard } from '../../utils/navigate';

/**
 * Stops a view with unsaved work from being left by accident.
 *
 * Two escape routes, and they need different treatment:
 *
 *  - The browser leaving the page (refresh, tab close, typing a URL). Only
 *    `beforeunload` can catch that, and browsers show their own wording — a
 *    custom dialog is not possible there and never has been.
 *  - Navigation inside the app. That one is ours to catch, so it gets the
 *    app's own `ConfirmDialog`. Every in-app exit routes through `goTo` /
 *    `goBack` or through `guardNavigation` below, so registering once here
 *    covers the sidebar, the header Back button and any link in between.
 *
 * The hook owns the "should I ask?" state and nothing else; the view renders
 * the dialog, so each screen keeps its own wording ("Discard your changes?"
 * on a form).
 *
 * @param {boolean} isDirty - true while there is something to lose
 * @param {{onDiscard?: () => void}} [options] - `onDiscard` runs just before a
 *        confirmed navigation, to reset the draft the user chose to drop
 * @returns {{
 *   isPromptOpen: boolean,
 *   confirmNavigation: () => void,
 *   cancelNavigation: () => void,
 *   guardNavigation: (action?: () => void) => void
 * }}
 */
export default function useUnsavedChanges(isDirty, { onDiscard } = {}) {
  // The pending navigation, held as a thunk. Wrapped in an object because
  // useState treats a bare function as a lazy initialiser and would call it.
  const [pending, setPending] = useState(null);

  // Read through refs so the guard registered below stays stable for the life
  // of the view instead of re-registering on every keystroke.
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const discardRef = useRef(onDiscard);
  discardRef.current = onDiscard;

  // True only while replaying a navigation the user has already confirmed.
  // Without it the replay hits the guard again — `isDirty` has not had time to
  // become false — and the dialog reopens forever.
  const bypassRef = useRef(false);

  useEffect(() => {
    if (!isDirty || typeof window === 'undefined') return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(
    () =>
      registerNavigationGuard((proceed) => {
        if (bypassRef.current || !dirtyRef.current) return true;
        setPending({ run: proceed });
        return false;
      }),
    []
  );

  /**
   * For exits that do not go through `goTo`, such as a handler App.jsx passed
   * down. Runs `action` straight away when there is nothing to lose.
   */
  const guardNavigation = useCallback((action) => {
    if (!dirtyRef.current) {
      action?.();
      return;
    }
    setPending({ run: action });
  }, []);

  const confirmNavigation = useCallback(() => {
    const action = pending?.run;
    setPending(null);
    discardRef.current?.();
    if (!action) return;
    bypassRef.current = true;
    try {
      action();
    } finally {
      bypassRef.current = false;
    }
  }, [pending]);

  const cancelNavigation = useCallback(() => setPending(null), []);

  return {
    isPromptOpen: pending !== null,
    confirmNavigation,
    cancelNavigation,
    guardNavigation
  };
}
