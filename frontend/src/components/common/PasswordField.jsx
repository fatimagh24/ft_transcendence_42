import { useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import PasswordStrengthMeter, { calculatePasswordStrength } from './PasswordStrengthMeter';
import { LIMITS } from '../../data/limits';
import { revealAboveKeyboard } from './focusFirstError';

/**
 * PasswordField
 *
 * Every password input in the app: sign-up, password reset and Settings. One
 * implementation means one set of rules, one strength bar and one behaviour —
 * they used to be three copies that validated differently.
 *
 * The strength bar and the rules checklist appear when the field is focused
 * (or already has something in it) and reveal downward, so the form stays
 * short until the moment the rules matter.
 *
 * The eye button is a real tab stop (AUTH-04): keyboard users need to reach it
 * to check what they typed. Tab order is password, eye, next field.
 *
 * Props:
 * - id, label, value, onChange(value), placeholder, autoComplete, onBlur
 * - showStrength  - strength bar
 * - showRules     - the five-rule checklist
 * - hasError      - paint the field as invalid (danger border + tint)
 * - isMatch       - paint the field as confirmed (accent border + tint)
 * - headerRight   - node shown opposite the label, e.g. "Passwords match"
 * - error         - message under the field
 * - size          - 'md' (Settings) | 'auth' (the auth screens' tighter rhythm)
 */
export default function PasswordField({
  id,
  label,
  value = '',
  onChange,
  onBlur,
  placeholder = '••••••••',
  autoComplete = 'current-password',
  showStrength = false,
  showRules = false,
  hasError = false,
  isMatch = false,
  headerRight = null,
  error = null,
  size = 'md'
}) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const rootRef = useRef(null);
  const { strengthMeta } = calculatePasswordStrength(value);

  // Focus is what opens the panel; a filled field keeps it open so the user can
  // still see which rule is failing after they tab away.
  const showFeedback = (showStrength || showRules) && (focused || value.length > 0);

  const base =
    size === 'auth'
      ? 'w-full px-3.5 py-2.5 sm:py-3 pr-11 rounded-xl text-xs sm:text-sm'
      : 'w-full px-4 py-2.5 pr-10 rounded-xl text-sm';

  const tone = hasError
    ? 'border border-[var(--danger)] bg-[var(--danger-tint)] focus:border-[var(--danger)]'
    : isMatch
      ? 'border border-[var(--accent)] bg-[var(--accent-tint)] focus:border-[var(--accent)]'
      : size === 'auth'
        ? 'border border-[var(--border)] bg-[var(--bg-input)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]'
        : 'border border-[var(--border)] bg-[var(--bg-hover)] focus:border-[var(--accent)]';

  return (
    <div ref={rootRef} className={size === 'auth' ? 'space-y-1' : undefined}>
      {(label || headerRight) && (
        <div className="flex justify-between items-center mb-1.5">
          {label && (
            <label
              htmlFor={id}
              className={
                size === 'auth'
                  ? 'font-medium text-[var(--text-primary)] text-[11px] sm:text-xs'
                  : 'block text-xs font-medium text-[var(--text-secondary)]'
              }
            >
              {label}
            </label>
          )}
          {headerRight}
        </div>
      )}

      <div className="relative flex items-center">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          maxLength={LIMITS.PASSWORD_MAX}
          value={value}
          autoComplete={autoComplete}
          placeholder={placeholder}
          onFocus={() => {
            setFocused(true);
            // The rules open under the field; keep field and rules above the keyboard (N-59).
            if (showStrength || showRules) revealAboveKeyboard(rootRef.current);
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          onChange={(e) => onChange?.(e.target.value)}
          className={`${base} ${tone} text-[var(--text-primary)] placeholder-[var(--text-placeholder)] outline-none transition-all`}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute right-3.5 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {visible ? <EyeOff size={size === 'auth' ? 18 : 16} /> : <Eye size={size === 'auth' ? 18 : 16} />}
        </button>
      </div>

      {error && <p className="text-[11px] text-[var(--danger)] mt-1.5">{error}</p>}

      {showFeedback && (
        <div className="reveal-down origin-top">
          {showStrength && (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)]">Strength:</span>
                <span className={strengthMeta.textColor}>{strengthMeta.label || '—'}</span>
              </div>
              <div className="h-1.5 w-full bg-[var(--border)] rounded-full overflow-hidden">
                <div className={`h-full ${strengthMeta.color} ${strengthMeta.width} transition-all duration-300`} />
              </div>
            </div>
          )}
          {showRules && <PasswordStrengthMeter password={value} />}
        </div>
      )}
    </div>
  );
}

/** Label and match hint of a "Confirm password" field: `{...confirmLabels(hasError, matches)}`. */
export function confirmLabels(hasError, matches) {
  return {
    label: (
      <>
        Confirm Password {hasError && <span className="text-[var(--danger)] ml-0.5 font-bold select-none">*</span>}
      </>
    ),
    headerRight: hasError ? (
      <span className="text-[10px] text-[var(--danger)] font-medium animate-in fade-in">Passwords do not match</span>
    ) : matches ? (
      <span className="text-[10px] text-[var(--accent)] font-medium animate-in fade-in">Passwords match</span>
    ) : null,
  };
}
