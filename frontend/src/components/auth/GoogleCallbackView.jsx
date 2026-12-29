import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { refresh } from '../../services/api';
import { googleErrorMessage } from '../../utils/googleErrors';

/**
 * /auth/callback — where the backend sends the browser back after Google
 * (contract §3.2). The address says what happened; this page only routes on it
 * and never stays: every exit replaces the history entry, so Back does not
 * land here again.
 *
 * - ?error=CODE            -> sign-in page, Amer's sentence for CODE
 * - ?intent=link[&error=]  -> /settings/account, "linked" or the error (Settings
 *                             shows `history.state.toast` from F-12); signed
 *                             out or NOT_SIGNED_IN goes to sign-in instead
 * - ?challengeId=...       -> the 2FA code screen
 * - nothing                -> refresh() for the session, then Home
 */
export default function GoogleCallbackView({ onNavigate, onLoginSuccess, isAuthenticated }) {
  // React runs an effect twice in development; one decision is enough.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    const challengeId = params.get('challengeId');
    const failed = (code) => ({ text: googleErrorMessage(code), variant: 'danger' });

    if (params.get('intent') === 'link') {
      // Signed out (the session ended while linking): Settings cannot open,
      // so it is the sign-in page with the NOT_SIGNED_IN sentence.
      if (!isAuthenticated || error === 'NOT_SIGNED_IN') {
        onNavigate('/login', { replace: true, state: { toast: failed('NOT_SIGNED_IN') } });
        return;
      }
      const toast = error ? failed(error) : { text: 'Google account linked', variant: 'success' };
      const state = { app: true, toast };
      window.history.replaceState(state, '', '/settings/account');
      // After this render: React runs a child's effect before its parents', so
      // App's popstate listener may not exist yet and the event would be lost
      // (the page stayed on "Signing you in").
      setTimeout(() => window.dispatchEvent(new PopStateEvent('popstate', { state })), 0);
      return;
    }
    if (error) {
      onNavigate('/login', { replace: true, state: { toast: failed(error) } });
      return;
    }
    if (challengeId) {
      onNavigate('/login/2fa', { replace: true, state: { challengeId } });
      return;
    }
    refresh()
      .then((session) => {
        if (!session) throw new Error('No session after Google');
        window.history.replaceState({ app: true }, '', '/');
        onLoginSuccess?.(session.user);
      })
      .catch(() => onNavigate('/login', { replace: true, state: { toast: failed() } }));
  }, [onNavigate, onLoginSuccess, isAuthenticated]);

  return (
    <div className="flex justify-center py-6" role="status" aria-live="polite">
      <Loader2 size={28} className="animate-spin text-[var(--accent)]" aria-hidden="true" />
      <span className="sr-only">Signing you in with Google</span>
    </div>
  );
}
