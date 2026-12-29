import { useRef, useEffect, useId } from 'react';
import { X } from 'lucide-react';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import useEscape from '../../utils/useEscape';

/**
 * Accessible Modal Wrapper
 */
export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }) {
  const titleId = useId();
  const modalRef = useRef(null);
  const previousActiveElement = useRef(null);

  useBodyScrollLock(isOpen);
  useEscape(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement;

      // Only focus modal wrapper if nothing inside it is currently focused
      if (modalRef.current && !modalRef.current.contains(document.activeElement)) {
        modalRef.current.focus();
      }

      return () => {
        if (previousActiveElement.current && previousActiveElement.current.focus) {
          previousActiveElement.current.focus();
        }
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className={`w-full ${maxWidth} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col bg-[var(--bg-card)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl shadow-[var(--shadow-popover)] overflow-hidden animate-in slide-in-from-bottom-3 sm:zoom-in-95 duration-200 focus:outline-none`}
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--border)] shrink-0">
          <h3 id={titleId} className="text-base font-bold text-[var(--text-primary)] font-bricolage">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-11 h-11 sm:w-8 sm:h-8 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

export { Modal };
