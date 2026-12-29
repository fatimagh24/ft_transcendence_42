import { useState, useEffect, useRef } from 'react';
import { Loader2, Check } from 'lucide-react';
import { pad } from '../../utils/formatTime';

/**
 * OtpInput - 6-digit verification code input (email OTP and 2FA share it)
 *
 * Handles digit input, auto-advancing, arrow navigation, backspace navigation,
 * paste normalization, auto-submit, shake animation on error, loading state,
 * green verified success state, and an optional resend countdown timer.
 *
 * Phones deliver a code three ways: a paste event, an SMS/keyboard suggestion
 * that arrives as one multi-character `input` event, and iOS autofill that
 * drops the whole code into the focused box. All three route through `fill()`,
 * which writes from the box that received it onward.
 */
export default function OtpInput({
  onComplete,
  onChange,
  onResend,
  isLoading = false,
  isSuccess = false,
  error = null,
  disabled = false,
  initialCooldown = 60,
  length = 6,
  showResend = true,
  autoFocus = true,
}) {
  const [digits, setDigits] = useState(() => Array(length).fill(''));
  const [countdown, setCountdown] = useState(initialCooldown);
  const [isShaking, setIsShaking] = useState(false);
  const inputRefs = useRef([]);
  const prevErrorRef = useRef(null);

  // Keep digits array length in sync if length prop changes
  useEffect(() => {
    setDigits(Array(length).fill(''));
  }, [length]);

  // Autofocus the first box on mount only
  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  // Handle error state changes: shake, clear, and refocus box 1
  useEffect(() => {
    if (error && error !== prevErrorRef.current) {
      prevErrorRef.current = error;
      setIsShaking(true);
      const empty = Array(length).fill('');
      setDigits(empty);
      if (onChange) onChange('');
      inputRefs.current[0]?.focus();
      const timer = setTimeout(() => {
        setIsShaking(false);
        inputRefs.current[0]?.focus();
      }, 400);
      return () => clearTimeout(timer);
    }
    if (!error) {
      prevErrorRef.current = null;
    }
  }, [error, length, onChange]);

  // Live countdown timer for resend link
  useEffect(() => {
    if (!showResend || countdown <= 0) return;
    const interval = setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [countdown, showResend]);

  const handleResendClick = async () => {
    if (countdown > 0 || isLoading || disabled) return;
    setCountdown(60);
    const empty = Array(length).fill('');
    setDigits(empty);
    if (onChange) onChange('');
    inputRefs.current[0]?.focus();
    if (onResend) {
      await onResend();
    }
  };

  // Write `str` into the boxes starting at `from`; focus the box after the
  // last written digit and auto-submit when every box is filled.
  const fill = (from, str) => {
    const clean = str.replace(/\D/g, '').slice(0, length - from);
    if (!clean) return;
    const nextDigits = [...digits];
    for (let i = 0; i < clean.length; i++) nextDigits[from + i] = clean[i];
    setDigits(nextDigits);
    const codeStr = nextDigits.join('');
    if (onChange) onChange(codeStr);
    const complete = nextDigits.every((d) => d !== '');
    inputRefs.current[complete ? length - 1 : Math.min(length - 1, from + clean.length)]?.focus();
    if (complete && onComplete) onComplete(codeStr);
  };

  const handleChange = (index, e) => {
    if (isBoxDisabled) return;
    const val = e.target.value;
    let cleanAll = val.replace(/\D/g, '');
    // Typing over a filled box without a selection yields "old+new": keep new.
    if (cleanAll.length === 2 && cleanAll[0] === digits[index]) cleanAll = cleanAll.slice(1);
    if (cleanAll.length > 1) {
      fill(index, cleanAll);
      return;
    }
    const cleanDigit = cleanAll.slice(-1);

    const nextDigits = [...digits];
    nextDigits[index] = cleanDigit || '';
    setDigits(nextDigits);

    const codeStr = nextDigits.join('');
    if (onChange) onChange(codeStr);

    // Auto-advance to next box if not on the last box
    if (cleanDigit && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
      requestAnimationFrame(() => {
        inputRefs.current[index + 1]?.focus();
      });
    }

    // Auto-submit if all boxes are filled
    if (nextDigits.every((d) => d !== '')) {
      if (onComplete) {
        onComplete(codeStr);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (isBoxDisabled) {
      e.preventDefault();
      return;
    }

    // Block non-digit character inputs
    if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !/^\d$/.test(e.key)
    ) {
      e.preventDefault();
      return;
    }

    // Arrow Left: move focus to previous box
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }

    // Arrow Right: move focus to next box
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (index < length - 1) {
        inputRefs.current[index + 1]?.focus();
      }
      return;
    }

    // Backspace handling
    if (e.key === 'Backspace') {
      if (digits[index] !== '') {
        // Backspace on filled box clears it and stays put
        e.preventDefault();
        const nextDigits = [...digits];
        nextDigits[index] = '';
        setDigits(nextDigits);
        if (onChange) onChange(nextDigits.join(''));
      } else if (index > 0) {
        // Backspace on empty box moves back and clears the previous box
        e.preventDefault();
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        setDigits(nextDigits);
        if (onChange) onChange(nextDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  const handlePaste = (index, e) => {
    e.preventDefault();
    if (isBoxDisabled) return;
    const raw = e.clipboardData.getData('text') || '';
    // A full-length code pasted into a middle box is the whole code, not a
    // suffix: start it from box 1 so nothing falls off the end.
    const start = raw.replace(/\D/g, '').length >= length ? 0 : index;
    fill(start, raw);
  };

  const isBoxDisabled = disabled || isLoading || isSuccess;
  const hasError = Boolean(error);
  const hasSuccess = Boolean(isSuccess);

  const boxSizeClasses =
    length === 6
      ? 'w-10 h-12 sm:w-12 sm:h-14 font-mono font-bold text-xl sm:text-2xl rounded-xl'
      : 'w-14 h-14 font-sans font-bold text-2xl rounded-xl';

  const gapClasses = length === 6 ? 'gap-1.5 sm:gap-2.5' : 'gap-3 sm:gap-4';

  return (
    <div className="w-full space-y-4">
      {/* Code Boxes */}
      <div
        className={`flex items-center justify-center ${gapClasses} ${
          isShaking ? 'animate-shake' : ''
        }`}
      >
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => (inputRefs.current[idx] = el)}
            name={`otp-${idx + 1}`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={length}
            value={digit}
            autoComplete="one-time-code"
            disabled={isBoxDisabled}
            onChange={(e) => handleChange(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onFocus={(e) => e.target.select()}
            onPaste={(e) => handlePaste(idx, e)}
            aria-label={`Digit ${idx + 1}`}
            className={`${boxSizeClasses} text-center outline-none transition-all select-none ${
              hasSuccess
                ? 'border border-[var(--success)] bg-[var(--accent-tint)] text-[var(--accent-text)] scale-[1.03]'
                : hasError
                ? 'border border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)] focus:border-[var(--danger)]'
                : 'bg-[var(--bg-input)] border border-[var(--border)] text-[var(--text-primary)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] focus:bg-[var(--bg-card)]'
            } ${
              isBoxDisabled ? 'cursor-not-allowed' : 'cursor-text'
            }`}
          />
        ))}
      </div>

      {/* Inline Error Message */}
      {hasError && (
        <p className="font-sans text-xs text-[var(--danger)] text-center font-medium animate-in fade-in">
          {error}
        </p>
      )}

      {/* Action / Status Row */}
      {(showResend || hasSuccess || isLoading) && (
        <div className="text-center font-sans text-xs text-[var(--text-muted)] min-h-[22px] flex items-center justify-center">
          {hasSuccess ? (
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--success)] animate-in fade-in duration-200">
              <Check size={16} className="stroke-[3]" />
              <span>Code verified successfully!</span>
            </div>
          ) : isLoading ? (
            <div className="flex items-center justify-center gap-2 text-xs font-sans text-[var(--text-muted)] animate-in fade-in">
              <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
              <span>Verifying code...</span>
            </div>
          ) : showResend && onResend ? (
            <div>
              <span>Didn&apos;t get the code? </span>
              {countdown > 0 ? (
                <span className="text-[var(--text-muted)] select-none font-medium">
                  Resend in {Math.floor(countdown / 60)}:{pad(countdown % 60)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendClick}
                  disabled={isBoxDisabled}
                  className="text-[var(--accent)] font-medium hover:underline focus:outline-none focus:underline cursor-pointer"
                >
                  Resend
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
