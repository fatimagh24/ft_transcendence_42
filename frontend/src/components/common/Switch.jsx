
/**
 * Accessible Toggle Switch Component
 * High-contrast track and knob for both light and dark modes.
 */
export default function Switch({ checked, onChange, disabled = false, ariaLabel = '', className = '' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange && onChange(!checked)}
      className={`${className} relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
        disabled
          ? checked
            ? 'bg-[rgb(var(--accent-rgb)/0.5)]'
            : 'bg-[var(--border)] opacity-60'
          : checked
            ? 'bg-[var(--accent)]'
            : 'bg-[var(--border-strong)] hover:bg-text-muted/60'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-1 ring-black/10 transition duration-200 ease-in-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export { Switch };
