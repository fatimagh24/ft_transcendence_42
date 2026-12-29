import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from './Modal';

/**
 * Accessible Confirmation Dialog
 * Built on Modal
 *
 * Props:
 * - title: string
 * - body: React.ReactNode | string
 * - confirmLabel: string
 * - destructive: boolean
 * - onConfirm: () => void | Promise - when it returns a promise, both buttons
 *   stay off until it settles, so a double click confirms once (F-24)
 * - isOpen?: boolean
 * - onClose?: () => void
 * - cancelLabel?: string
 * - confirmDisabled?: boolean - the body is not ready to be confirmed yet
 * - maxWidth?: string
 */
export default function ConfirmDialog({
  isOpen = true,
  onClose,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  confirmDisabled = false,
  onConfirm,
  maxWidth = 'max-w-md',
}) {
  // The ref answers a second click in the same frame, before React re-renders.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const handleConfirm = async () => {
    if (busyRef.current) return;
    const result = onConfirm?.();
    if (!result || typeof result.then !== 'function') return;
    busyRef.current = true;
    setBusy(true);
    try {
      await result;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose || (() => {})}
      title={title}
      maxWidth={maxWidth}
    >
      <div className="space-y-4">
        {typeof body === 'string' ? (
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            {body}
          </p>
        ) : (
          body
        )}
        <div className="flex items-center justify-end gap-3 pt-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || confirmDisabled}
            className={`px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
              destructive
                ? 'bg-[var(--danger)] hover:brightness-90'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export { ConfirmDialog };
