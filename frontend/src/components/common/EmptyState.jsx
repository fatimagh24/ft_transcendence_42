import React from 'react';

/**
 * EmptyState component
 *
 * The single empty-state primitive for the app. Do not hand-roll another one.
 *
 * Props:
 *   icon        - lucide component or a ready-made element
 *   title       - heading line
 *   description - supporting sentence
 *   actionLabel - optional button text
 *   actionIcon  - optional lucide component rendered before the button text
 *   onAction    - optional button handler (required for the button to render)
 *   actions     - optional node rendered INSTEAD of the single action button,
 *                 for empty states that offer two choices (e.g. GroupCtaButtons)
 *   variant     - 'card'    : standalone panel, own border + background.
 *                             Use when the empty state replaces a whole grid or list region.
 *                 'compact' : borderless, sits INSIDE an existing card or panel.
 *                             Icon renders in a small rounded tile.
 *   actionTone  - 'accent'  : filled accent button (default)
 *                 'subtle'  : bordered input-surface button, for low-emphasis slots
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionIcon: ActionIcon,
  onAction,
  actions,
  variant = 'card',
  actionTone = 'accent',
}) {
  const isCompact = variant === 'compact';

  const wrapperClass = isCompact
    ? 'py-8 text-center flex flex-col items-center justify-center'
    : 'bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-12 text-center my-6';

  const titleClass = isCompact
    ? 'font-bricolage text-sm font-bold text-[var(--text-primary)] mb-1'
    : 'font-bricolage text-lg font-bold text-[var(--text-primary)] mb-1';

  const descriptionClass = isCompact
    ? 'text-xs text-[var(--text-muted)] max-w-xs mb-3'
    : 'text-xs text-[var(--text-muted)] max-w-sm mx-auto mb-4';

  const actionClass =
    actionTone === 'subtle'
      ? 'inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer shadow-2xs'
      : isCompact
        ? 'inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-2xs'
        : 'inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity';

  const renderIcon = () => {
    if (!Icon) return null;

    if (React.isValidElement(Icon)) {
      return isCompact ? (
        <div className="w-11 h-11 rounded-2xl bg-[var(--bg-input)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] mb-3">
          {Icon}
        </div>
      ) : (
        Icon
      );
    }

    return isCompact ? (
      <div className="w-11 h-11 rounded-2xl bg-[var(--bg-input)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] mb-3">
        <Icon size={20} className="opacity-70" />
      </div>
    ) : (
      <Icon className="w-12 h-12 text-[var(--text-muted)] mx-auto mb-3 opacity-40" />
    );
  };

  return (
    <div className={wrapperClass}>
      {renderIcon()}
      {title && <h3 className={titleClass}>{title}</h3>}
      {description && <p className={descriptionClass}>{description}</p>}
      {actions
        ? <div className="flex items-center justify-center">{actions}</div>
        : actionLabel && onAction && (
          <button type="button" onClick={onAction} className={actionClass}>
            {ActionIcon && <ActionIcon size={14} />}
            <span>{actionLabel}</span>
          </button>
        )}
    </div>
  );
}

export { EmptyState };
