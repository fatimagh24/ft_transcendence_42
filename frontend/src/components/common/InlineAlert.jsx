import { AlertCircle } from 'lucide-react';

/**
 * The inline error strip a panel shows above its list when an action was
 * refused (a kick, an approve, a connection request): icon, message, Dismiss.
 * Renders nothing without a message.
 */
export default function InlineAlert({ message, onDismiss, className = '' }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`p-3.5 rounded-xl bg-danger-tint border border-danger/20 text-xs text-danger font-medium flex items-center justify-between gap-3 animate-in fade-in duration-200 ${className}`}
    >
      <div className="flex items-center gap-2">
        <AlertCircle size={16} className="shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
