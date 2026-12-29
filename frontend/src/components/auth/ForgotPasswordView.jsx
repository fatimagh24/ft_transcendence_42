import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { requestPasswordReset } from '../../services/auth';
import { LIMITS, EMAIL_RE } from '../../data/limits';
import TextField from './TextField';

/**
 * ForgotPasswordView - Step 5a: /forgot-password
 */
export default function ForgotPasswordView({ onNavigate }) {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [formError, setFormError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate email format
    const trimmedEmail = email.trim();
    const isEmailValid = EMAIL_RE.test(trimmedEmail);

    if (!isEmailValid) {
      setEmailError('Please enter a valid email address.');
      return;
    }

    setEmailError('');
    setFormError('');
    setIsLoading(true);

    try {
      await requestPasswordReset(trimmedEmail);
      setIsLoading(false);
      onNavigate('/forgot-password/verify', {
        state: { email: trimmedEmail },
      });
    } catch (err) {
      setIsLoading(false);
      // Too many tries, no connection: not about the address, so under the button.
      (err.field === 'email' ? setEmailError : setFormError)(err.message);
    }
  };

  const innerForm = (
    <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs font-sans">
      <TextField
        id="forgotEmail"
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={LIMITS.EMAIL_MAX}
        placeholder="you@example.com"
        value={email}
        disabled={isLoading}
        error={emailError}
        onChange={(e) => {
          setEmail(e.target.value);
          if (emailError) setEmailError('');
        }}
      />

      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-3 rounded-xl bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:bg-[var(--btn-disabled-bg)] disabled:text-[var(--btn-disabled-text)] disabled:border-[var(--btn-disabled-bg)] disabled:cursor-not-allowed text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] text-xs sm:text-sm font-semibold tracking-wide transition-all transform hover:-translate-y-0.5 active:translate-y-0 mt-2 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        {isLoading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Sending Code...</span>
          </>
        ) : (
          <span>Send Code</span>
        )}
      </button>
      {formError && (
        <p role="alert" className="text-xs text-[var(--danger)] text-center font-medium animate-in fade-in">
          {formError}
        </p>
      )}
    </form>
  );

  return innerForm;
}
