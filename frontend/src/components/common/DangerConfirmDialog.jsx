import { useEffect, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import Modal from './Modal';
import OtpInput from '../auth/OtpInput';

/**
 * Which proofs an account can offer for a guarded action, best first.
 *
 * An account that signed up through Google has no password, so asking for one
 * would lock it out of its own danger zone. The ladder is:
 *
 *   1. has a password        -> type the password
 *   2. 2FA is enabled        -> six-digit authenticator code
 *   3. always                -> a code sent to the account email
 *
 * Every rung the account has is offered; the dialog opens on the first and
 * links to the others ("Use your authenticator app instead").
 *
 * @param {{hasPassword?: boolean}} user
 * @param {{twoFactorEnabled?: boolean}} settings
 * @returns {Array<'password'|'totp'|'emailCode'>}
 */
export function availableDangerChallenges(user, settings) {
  const list = [];
  if (user?.hasPassword) list.push('password');
  if (settings?.twoFactorEnabled) list.push('totp');
  list.push('emailCode');
  return list;
}

const LABEL = {
  password: 'your password',
  totp: 'your authenticator app',
  emailCode: 'a code sent to your email'
};

/**
 * DangerConfirmDialog
 *
 * ConfirmDialog for guarded actions: the confirm button stays disabled until
 * the user proves who they are. Built once here so every danger zone asks
 * the same way, and the codes use the same six boxes as the auth screens.
 *
 * Props:
 * - isOpen, onClose
 * - title, body               - body is a string or a node
 * - confirmLabel              - defaults to "Delete"
 * - challenges                - from availableDangerChallenges(); the first
 *                               is the default, the rest are offered as links
 * - email                     - where the emailed code goes (shown, not typed)
 * - onRequestCode: () => Promise  - sends the emailed code ('emailCode' only)
 * - onConfirm: (payload) => void  - {password} | {totpCode} | {emailCode}
 * - isBusy                    - confirm in flight
 * - error                     - server-side failure to show under the input
 * - tone                      - 'danger' (default) | 'neutral': the export
 *                               asks the same proof but destroys nothing
 */
export default function DangerConfirmDialog({
  isOpen,
  onClose,
  title,
  body,
  confirmLabel = 'Delete',
  challenges = ['password'],
  email = '',
  onRequestCode,
  onConfirm,
  isBusy = false,
  error = null,
  tone = 'danger'
}) {
  const isDanger = tone === 'danger';
  const [method, setMethod] = useState(challenges[0]);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [codeError, setCodeError] = useState(null);
  // The parent's error belongs to the rung it was raised on; switching rungs
  // drops it without asking the parent to.
  const [shownError, setShownError] = useState(null);
  useEffect(() => setShownError(error), [error]);

  // Never carry a typed secret across openings; reopen on the best rung.
  useEffect(() => {
    if (!isOpen) return;
    setMethod(challenges[0]);
    setPassword('');
    setCode('');
    setCodeSent(false);
    setIsSendingCode(false);
    setCodeError(null);
    // Keyed on isOpen only: the parent rebuilds `challenges` every render.
  }, [isOpen]);

  const switchTo = (next) => {
    setMethod(next);
    setPassword('');
    setCode('');
    setCodeSent(false);
    setCodeError(null);
    setShownError(null);
  };

  const canConfirm = (() => {
    if (isBusy) return false;
    if (method === 'password') return password.length > 0;
    if (method === 'totp') return /^\d{6}$/.test(code);
    return codeSent && /^\d{6}$/.test(code);
  })();

  const handleSendCode = async () => {
    setIsSendingCode(true);
    setCodeError(null);
    try {
      await onRequestCode?.();
      setCodeSent(true);
    } catch (err) {
      setCodeError(err?.message || 'Could not send the code. Try again.');
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (method === 'password') onConfirm?.({ password });
    else if (method === 'totp') onConfirm?.({ totpCode: code });
    else onConfirm?.({ emailCode: code });
  };

  const inputClass =
    'w-full px-3.5 py-2 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]';
  const linkClass = 'text-[var(--accent)] font-medium hover:underline focus:outline-none focus:underline cursor-pointer';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="space-y-4">
        {typeof body === 'string' ? (
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{body}</p>
        ) : (
          body
        )}

        {method === 'password' && (
          <div>
            <label htmlFor="dangerPassword" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Enter your password to confirm
            </label>
            <input
              id="dangerPassword"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm();
              }}
              placeholder="Your password"
              className={inputClass}
            />
            {shownError && <p className="text-[11px] text-[var(--danger)] font-semibold mt-1.5">{shownError}</p>}
          </div>
        )}

        {method === 'totp' && (
          <div className="space-y-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Enter the 6-digit code from your authenticator app
            </p>
            <OtpInput key="totp" onChange={setCode} error={shownError} showResend={false} disabled={isBusy} />
          </div>
        )}

        {method === 'emailCode' && (
          <div className="space-y-3">
            {codeSent ? (
              <>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  We sent a 6-digit code to{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">{email}</strong>
                </p>
                <OtpInput key="email" onChange={setCode} onResend={handleSendCode} error={shownError} disabled={isBusy} />
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--text-muted)]">
                  We&apos;ll email a 6-digit code to{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">{email}</strong> to confirm it&apos;s you.
                </p>
                <button
                  type="button"
                  onClick={handleSendCode}
                  disabled={isSendingCode}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSendingCode ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                  <span>{isSendingCode ? 'Sending…' : 'Send code'}</span>
                </button>
              </>
            )}
            {codeError && <p className="text-[11px] text-[var(--danger)] font-semibold">{codeError}</p>}
          </div>
        )}

        {challenges.length > 1 && (
          <div className="text-xs text-[var(--text-muted)] space-y-1">
            {challenges
              .filter((c) => c !== method)
              .map((c) => (
                <div key={c}>
                  <button type="button" onClick={() => switchTo(c)} className={linkClass}>
                    Use {LABEL[c]} instead
                  </button>
                </div>
              ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              isDanger
                ? 'bg-[var(--danger)] hover:opacity-90 text-white'
                : 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:opacity-90'
            }`}
          >
            {isBusy && <Loader2 size={14} className="animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
