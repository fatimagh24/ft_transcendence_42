import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, Info, X } from 'lucide-react';

/**
 * Toast notification component per DESIGN.md §6
 *
 * Fixed bottom-right on desktop, bottom of the screen on a phone (above the
 * keyboard when one is open — the viewport resizes with it), --bg-card, 1px --border,
 * popover shadow. Auto-dismisses after 1.5 s, dismissible by click. One toast at a
 * time.
 *
 * `prominent` (the sign-in pages only): left side of the window, just under the
 * logo row of AuthLayout (logo 40/44 px + its 20/24 px padding), larger, stays
 * `duration` (4 s there) with a line along the bottom that counts the time down. The line's
 * CSS animation is the timer: hovering or focusing the toast pauses it, and its
 * end closes the toast. An X closes it at once; it shows on hover, and always on
 * a touch screen, where there is no hover. It is portalled to <body>: the auth
 * form animates in with a transform, and a transformed ancestor turns `fixed`
 * into "fixed to that box", which put the toast over the form.
 *
 * `message` is a string, or `{ text, variant }` so callers that already keep a
 * single toast state can pick a variant without a second state value.
 *
 * Variants — the app-wide convention:
 *   success  green check   — something was saved, created, connected
 *   danger   red cross     — something was removed, declined, failed, or cancelled
 *   neutral  grey info     — informational (link copied, code sent, withdrawn)
 */
const VARIANTS = {
  success: { Icon: Check, cls: 'bg-[var(--success-tint)] text-[var(--success)] border-[var(--success)]', bar: 'bg-[var(--success)]' },
  danger: { Icon: X, cls: 'bg-[var(--danger-tint)] text-[var(--danger)] border-[var(--danger)]', bar: 'bg-[var(--danger)]' },
  neutral: { Icon: Info, cls: 'bg-[var(--bg-hover)] text-[var(--text-muted)] border-[var(--border-strong)]', bar: 'bg-[var(--text-muted)]' }
};

export default function Toast({ message, variant, onClose, duration = 1500, prominent = false }) {
  const text = typeof message === 'object' && message !== null ? message.text : message;
  const key = (typeof message === 'object' && message?.variant) || variant || 'success';
  const { Icon, cls, bar } = VARIANTS[key] || VARIANTS.success;

  useEffect(() => {
    // The prominent toast is timed by its countdown line, which can pause.
    if (!text || prominent) return;
    const timer = setTimeout(() => {
      if (onClose) onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [text, duration, onClose, prominent]);

  if (!text) return null;

  if (prominent) {
    return createPortal(
      <div
        role={key === 'danger' ? 'alert' : 'status'}
        aria-live={key === 'danger' ? 'assertive' : 'polite'}
        className="group fixed top-[4.5rem] sm:top-20 left-4 sm:left-6 z-[60] w-[min(24rem,calc(100vw-2rem))] overflow-hidden bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-popover)] animate-in fade-in slide-in-from-top-2 duration-200"
      >
        <div className="flex items-start gap-2.5 pl-3.5 pr-10 py-3">
          <div className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${cls}`}>
            <Icon size={13} className="stroke-[3]" />
          </div>
          {/* Never clipped: the text wraps inside the card. */}
          <span className="min-w-0 break-words text-sm font-semibold leading-snug pt-0.5">{text}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close message"
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <X size={14} />
        </button>
        {/* The timer: a line that shrinks to nothing; key restarts it for a new text. */}
        <div
          key={text}
          aria-hidden="true"
          onAnimationEnd={onClose}
          style={{ animationDuration: `${duration}ms` }}
          className={`toast-countdown absolute bottom-0 left-0 h-1 w-full origin-left ${bar} group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]`}
        />
      </div>,
      document.body
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onClose}
      className={`${
        // Bottom of the screen below md (N-54), clear of the gesture bar; desktop bottom-right.
        'fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 md:left-auto md:bottom-6 md:right-6 md:w-max md:max-w-[calc(100vw-3rem)] z-[60]'
      } bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border)] px-4 py-3 rounded-xl text-xs sm:text-sm font-medium shadow-[var(--shadow-popover)] flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200 cursor-pointer select-none hover:border-[var(--border-strong)] transition-all`}
    >
      <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${cls}`}>
        <Icon size={12} className="stroke-[3]" />
      </div>
      {/* Never clipped: the toast grows to its text and wraps only at the viewport. */}
      <span className="min-w-0 break-words">{text}</span>
    </div>
  );
}
