import { Check, X } from 'lucide-react';
import { LIMITS } from '../../data/limits';

/**
 * Calculates password strength metrics matching AuthView and ForgotPasswordResetView.
 * Checks the 4 standard criteria shown in the password checklist reference.
 */
export function calculatePasswordStrength(password = '') {
  const hasLowercase = /[a-z]/.test(password);
  const hasMinLength = password.length >= LIMITS.PASSWORD_MIN;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password);
  // Bytes, not characters (contract §3.4): 40 Arabic letters are 80 bytes.
  const fitsMaxBytes = new TextEncoder().encode(password).length <= LIMITS.PASSWORD_MAX;

  const criteriaCount = [hasLowercase, hasMinLength, hasUppercase, hasNumber, hasSymbol].filter(Boolean).length;
  const isValid = hasLowercase && hasMinLength && hasUppercase && hasNumber && hasSymbol && fitsMaxBytes;

  const getStrengthMeta = () => {
    if (!password) return { label: '', color: 'bg-[var(--border)]', width: 'w-0', textColor: 'text-[var(--text-muted)]' };
    if (criteriaCount <= 2) return { label: 'Weak', color: 'bg-[var(--danger)]', width: 'w-1/4', textColor: 'text-[var(--danger)]' };
    if (criteriaCount === 3) return { label: 'Fair', color: 'bg-[var(--warning)]', width: 'w-2/4', textColor: 'text-[var(--warning)]' };
    if (criteriaCount === 4) return { label: 'Good', color: 'bg-[var(--accent)]', width: 'w-3/4', textColor: 'text-[var(--accent)]' };
    return { label: 'Strong', color: 'bg-[var(--accent-hover)]', width: 'w-full', textColor: 'text-[var(--accent-hover)]' };
  };

  const strengthMeta = getStrengthMeta();

  return {
    hasLowercase,
    hasMinLength,
    hasUppercase,
    hasNumber,
    hasSymbol,
    fitsMaxBytes,
    strengthScore: criteriaCount,
    strengthMeta,
    isValid,
  };
}

/**
 * Reusable Password Strength Checklist component.
 * Statically placed on the left side, matching reference style:
 * - Green checkmark + green text for met rules
 * - Muted grey cross + light grey text for unmet rules
 */
export default function PasswordStrengthMeter({ password = '' }) {
  const { hasLowercase, hasMinLength, hasUppercase, hasNumber, hasSymbol, fitsMaxBytes } = calculatePasswordStrength(password);

  const rules = [
    { id: 'lowercase', label: 'At least one lowercase letter', met: hasLowercase },
    { id: 'min_length', label: 'Minimum 8 characters', met: hasMinLength },
    { id: 'uppercase', label: 'At least one uppercase letter', met: hasUppercase },
    { id: 'number', label: 'At least one number', met: hasNumber },
    { id: 'symbol', label: 'At least one symbol', met: hasSymbol },
    // Only shown once it is broken: a 72-character field is rarely too long.
    ...(fitsMaxBytes
      ? []
      : [{ id: 'max_bytes', label: 'Too long: shorten it (accents and emojis count more)', met: false, danger: true }]),
  ];

  return (
    <div className="pt-2 text-left space-y-1.5 font-sans">
      {rules.map((rule) => (
        <div
          key={rule.id}
          className={`flex items-center gap-2 text-xs transition-colors duration-150 ${
            rule.met
              ? 'text-[var(--checklist-pass)] font-normal'
              : rule.danger
                ? 'text-[var(--danger)] font-normal'
                : 'text-[var(--checklist-fail)] font-normal'
          }`}
        >
          {rule.met ? (
            <Check size={14} className="shrink-0 stroke-[2.5]" />
          ) : (
            <X size={14} className="shrink-0 stroke-[2]" />
          )}
          <span>{rule.label}</span>
        </div>
      ))}
    </div>
  );
}
