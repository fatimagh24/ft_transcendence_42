import { useState, useEffect } from 'react';
import OtpInput from './OtpInput';

/**
 * The emailed-code step of sign-up (/verify-email) and of forgot password (/forgot-password/verify):
 * six boxes and Resend. A right code shows the green state for a moment, then `onVerified(answer)`
 * gets what `verify(email, code)` answered. Without an email (a direct visit, F5) it goes back to
 * `backPath`. `children` sit under the boxes.
 */
export default function EmailCodeStep({ email, verify, resend, onVerified, backPath, onNavigate, onToast, children }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!email) onNavigate(backPath, { replace: true });
  }, [email, backPath, onNavigate]);

  if (!email) return null;

  const handleComplete = async (code) => {
    setIsLoading(true);
    setError(null);
    try {
      const answer = await verify(email, code);
      setIsLoading(false);
      setIsSuccess(true);
      setTimeout(() => onVerified(answer), 750);
    } catch (err) {
      setIsLoading(false);
      setIsSuccess(false);
      setError(err.message || "That code isn't right. Try again.");
    }
  };

  const handleResend = async () => {
    setError(null);
    setIsSuccess(false);
    try {
      await resend(email);
      if (onToast) onToast({ text: `New code sent to ${email}`, variant: 'neutral' });
    } catch (err) {
      setError(err.message || 'Unable to resend code.');
    }
  };

  return (
    <div className="space-y-4 pt-1">
      <OtpInput
        onComplete={handleComplete}
        onResend={handleResend}
        isLoading={isLoading}
        isSuccess={isSuccess}
        error={error}
      />
      {children}
    </div>
  );
}
