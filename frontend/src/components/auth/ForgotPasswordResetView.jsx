import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { calculatePasswordStrength } from '../common/PasswordStrengthMeter';
import PasswordField, { confirmLabels } from '../common/PasswordField';
import { resetPassword } from '../../services/auth';

/**
 * ForgotPasswordResetView - Step 5c: /forgot-password/reset
 */
export default function ForgotPasswordResetView({
  resetToken,
  email,
  onNavigate,
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');

  // Guard: if resetToken is missing, redirect to /forgot-password
  useEffect(() => {
    if (!resetToken) {
      onNavigate('/forgot-password', { replace: true });
    }
  }, [resetToken, onNavigate]);

  if (!resetToken) {
    return null;
  }

  // Password Strength Criteria
  const { isValid: isPasswordValid } = calculatePasswordStrength(newPassword);

  const doPasswordsMatch = confirmPassword.length > 0 && confirmPassword === newPassword;
  const isFormValid = isPasswordValid && doPasswordsMatch;

  // Errors show only after Reset Password is pressed (AUTH-05), like login.
  const newPasswordHasError = hasAttemptedSubmit && !isPasswordValid;
  const confirmPasswordHasError = hasAttemptedSubmit && !doPasswordsMatch;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    if (!isFormValid || isLoading) return;

    setIsLoading(true);
    setPasswordError('');
    setFormError('');

    try {
      await resetPassword(resetToken, newPassword);
      // The login screen shows the confirmation; the form has nothing left to say.
      onNavigate('/login', {
        state: { email, toast: { text: 'Password updated. Sign in with your new password.', variant: 'success' } }
      });
    } catch (err) {
      setIsLoading(false);
      (err.field === 'newPassword' ? setPasswordError : setFormError)(err.message);
    }
  };

  const innerContent = (
    <form onSubmit={handleSubmit} className="space-y-3.5 text-xs text-left font-sans">
      {/* New Password */}
      <PasswordField
        id="resetNewPassword"
        size="auth"
        label={
          <>
            New Password {newPasswordHasError && <span className="text-[var(--danger)] ml-0.5 font-bold select-none">*</span>}
          </>
        }
        headerRight={
          newPasswordHasError ? (
            <span className="text-[10px] text-[var(--danger)] font-medium animate-in fade-in">
              Password requirements not met
            </span>
          ) : null
        }
        value={newPassword}
        onChange={(val) => {
          setNewPassword(val);
          if (passwordError) setPasswordError('');
        }}
        placeholder="At least 8 characters"
        autoComplete="new-password"
        hasError={newPasswordHasError || Boolean(passwordError)}
        error={passwordError}
        showStrength
        showRules
      />

      {/* Confirm Password */}
      <PasswordField
        id="resetConfirmPassword"
        size="auth"
        {...confirmLabels(confirmPasswordHasError, doPasswordsMatch)}
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Re-enter your new password"
        autoComplete="new-password"
        hasError={confirmPasswordHasError}
        isMatch={doPasswordsMatch}
      />

      {/* Reset Password Button - Enabled at all times */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-3 rounded-xl text-xs sm:text-sm font-semibold tracking-wide transition-all mt-2 flex items-center justify-center gap-2 cursor-pointer shadow-sm bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] transform hover:-translate-y-0.5 active:translate-y-0"
      >
        {isLoading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Resetting Password...</span>
          </>
        ) : (
          <span>Reset Password</span>
        )}
      </button>
      {formError && (
        <p role="alert" className="text-xs text-[var(--danger)] text-center font-medium animate-in fade-in">
          {formError}
        </p>
      )}
    </form>
  );

  return innerContent;
}
