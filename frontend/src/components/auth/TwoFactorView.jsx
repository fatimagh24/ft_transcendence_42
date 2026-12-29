import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import OtpInput from './OtpInput';
import { loginTwoFactor } from '../../services/auth';
import { LIMITS } from '../../data/limits';

/**
 * TwoFactorView - the second sign-in step at /login/2fa.
 *
 * Shown when login() answers { twoFactorRequired, challengeId }: the password
 * was right, the session waits on the authenticator code. "Use a recovery
 * code" swaps the six boxes for one text field that takes an 8-character
 * code from the list handed out at enable time (single use).
 *
 * Embedded in AuthView like the other steps; the parent owns the layout and
 * the toast. Built from the verify-email step so the two read as one family.
 */
export default function TwoFactorView({ challengeId, onNavigate, onLoginSuccess }) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState(null);

  // A refresh or a pasted link has no challenge: start over at sign-in.
  useEffect(() => {
    if (!challengeId) onNavigate('/login', { replace: true });
  }, [challengeId, onNavigate]);

  if (!challengeId) return null;

  const submit = async (code) => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const { user } = await loginTwoFactor(challengeId, code);
      setIsLoading(false);
      setIsSuccess(true);
      // The verify-email step shows its green state for a beat before moving on.
      setTimeout(() => onLoginSuccess(user), 600);
    } catch (err) {
      setIsLoading(false);
      setIsSuccess(false);
      if (err.code === 'EXPIRED_CHALLENGE') {
        onNavigate('/login', { replace: true, state: { toast: { text: err.message, variant: 'danger' } } });
        return;
      }
      setError(err.message || "That code isn't right. Try again.");
    }
  };

  const switchMode = () => {
    setUseRecovery((v) => !v);
    setRecoveryCode('');
    setError(null);
  };

  return (
    <div className="space-y-4 pt-1">
      {useRecovery ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(recoveryCode);
          }}
          className="space-y-3"
        >
          <div className="space-y-1">
            <label htmlFor="recoveryCode" className="font-medium text-[var(--text-primary)] text-[11px] sm:text-xs">
              Recovery code
            </label>
            <input
              id="recoveryCode"
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
              value={recoveryCode}
              onChange={(e) => {
                setRecoveryCode(e.target.value);
                if (error) setError(null);
              }}
              placeholder="K7M2-XQ4B"
              maxLength={9}
              className={`w-full px-3.5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-mono tracking-widest uppercase border bg-[var(--bg-input)] text-[var(--text-primary)] placeholder-[var(--text-placeholder)] outline-none transition-all focus:bg-[var(--bg-card)] ${
                error ? 'border-[var(--danger)] bg-[var(--danger-tint)]' : 'border-[var(--border)] focus:border-[var(--accent)]'
              }`}
            />
            {error && <p className="text-[11px] text-[var(--danger)] font-semibold">{error}</p>}
          </div>
          <button
            type="submit"
            disabled={isLoading || recoveryCode.replace(/[\s-]/g, '').length < LIMITS.RECOVERY_CODE_LENGTH}
            className="w-full py-2.5 sm:py-3 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs sm:text-sm font-semibold hover:opacity-90 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            <span>{isLoading ? 'Checking…' : 'Sign in'}</span>
          </button>
        </form>
      ) : (
        <OtpInput
          onComplete={submit}
          isLoading={isLoading}
          isSuccess={isSuccess}
          error={error}
          showResend={false}
        />
      )}

      <div className="text-center font-sans text-xs pt-1 space-y-1.5">
        <div>
          <button
            type="button"
            onClick={switchMode}
            className="text-[var(--accent)] font-medium hover:underline focus:outline-none focus:underline cursor-pointer"
          >
            {useRecovery ? 'Use your authenticator app instead' : 'Use a recovery code'}
          </button>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">Not you? </span>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="text-[var(--accent)] font-medium hover:underline focus:outline-none focus:underline cursor-pointer"
          >
            Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
}
