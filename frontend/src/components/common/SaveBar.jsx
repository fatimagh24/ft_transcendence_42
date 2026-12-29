import { Loader2 } from 'lucide-react';

/**
 * The floating Cancel / Save changes bar that slides up from the bottom while
 * a form has unsaved changes.
 *
 * Settings and Edit profile had a byte-identical copy of this each, and group
 * settings had a plain submit button instead (GSET-03). One component now, so
 * the three cannot drift apart again.
 *
 * It stays mounted and animates out rather than unmounting, so the exit
 * transition has something to play on. The hidden state uses `inert`, not
 * `aria-hidden`: clicking Cancel leaves focus on the Cancel button, and
 * `aria-hidden` over a focused element is the one thing the attribute must
 * never do — Chrome logs it and assistive tech is left pointing at a control
 * it cannot describe. `inert` hides it from the accessibility tree AND drops
 * the focus, which is what was wanted here all along.
 *
 * Written as a spread because React 18 has no `inert` prop; it forwards the
 * empty string straight to the attribute. React 19 takes `inert` as a boolean.
 *
 * Props:
 * - isDirty: boolean - drives visibility
 * - isSaving: boolean - swaps the label for a spinner and disables the button
 * - onCancel: () => void
 * - onSave: () => void - omit inside a <form>, and pass type="submit" instead
 * - type: 'button' | 'submit'
 * - saveLabel, cancelLabel: string
 */
export default function SaveBar({
  isDirty,
  isSaving = false,
  onCancel,
  onSave,
  type = 'button',
  saveLabel = 'Save Changes',
  cancelLabel = 'Cancel'
}) {
  // A pill around the two buttons on every size: a full-width strip on the
  // phone hid the field being edited once the keyboard was up.
  return (
    <div
      className={`fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-4 sm:bottom-6 sm:right-10 z-40 bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl shadow-xl p-2 sm:p-2.5 flex items-center justify-end gap-2.5 sm:gap-3 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isDirty
          ? 'translate-y-0 opacity-100 scale-100 pointer-events-auto shadow-2xl'
          : 'translate-y-16 opacity-0 scale-90 pointer-events-none'
      }`}
      {...(isDirty ? {} : { inert: '' })}
    >
      <button
        type="button"
        onClick={onCancel}
        className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--border)] transition-colors cursor-pointer"
      >
        {cancelLabel}
      </button>

      <button
        type={type}
        onClick={onSave}
        disabled={!isDirty || isSaving}
        className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] disabled:bg-[var(--btn-disabled-bg)] disabled:text-[var(--btn-disabled-text)] disabled:cursor-not-allowed text-xs sm:text-sm font-semibold hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-95"
      >
        {isSaving ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            <span>Saving...</span>
          </>
        ) : (
          <span>{saveLabel}</span>
        )}
      </button>
    </div>
  );
}
