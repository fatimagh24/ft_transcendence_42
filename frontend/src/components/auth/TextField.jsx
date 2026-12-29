/**
 * The auth screens' plain text input — email, name — with the same rhythm,
 * tones and label row as `PasswordField size="auth"`.
 *
 * Props:
 * - id, label      - label is optional; `headerRight` sits on the label row
 *                    (a CharCount, or the sign-up form's inline error)
 * - error          - message rendered under the field; also paints the field
 * - invalid        - paint the field without a message (sign-up shows its
 *                    message on the label row instead)
 * - success        - accent tint (a valid email while typing)
 * - ...input       - everything else goes to the <input>
 */
export default function TextField({ id, label, headerRight, error, invalid = false, success = false, ...input }) {
  const hasError = Boolean(error) || invalid;
  const tone = hasError
    ? 'border border-[var(--danger)] bg-[var(--danger-tint)] focus:border-[var(--danger)]'
    : success
      ? 'border border-[var(--accent)] bg-[var(--accent-tint)] focus:border-[var(--accent)]'
      : 'border border-[var(--border)] bg-[var(--bg-input)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)]';

  return (
    <div className="space-y-1 text-left">
      {(label || headerRight) && (
        <div className="flex justify-between items-center">
          {label && (
            <label htmlFor={id} className="font-medium text-[var(--text-primary)] text-[11px] sm:text-xs">
              {label}
            </label>
          )}
          {headerRight}
        </div>
      )}
      <input
        id={id}
        name={id}
        aria-invalid={hasError || undefined}
        className={`w-full px-3.5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] outline-none transition-all ${tone}`}
        {...input}
      />
      {error && (
        <p className="text-[11px] text-[var(--danger)] font-medium pt-0.5 animate-in fade-in">{error}</p>
      )}
    </div>
  );
}
