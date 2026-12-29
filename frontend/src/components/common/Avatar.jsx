import PresenceDot from './PresenceDot';
import { PRESENCE } from '../../data/presence';
import { initialsOf } from '../../utils/initials';
import { useMe } from '../../utils/session';

/**
 * Categorical tint palettes for deterministic avatar initials backgrounds
 * (Option A: Category tint with --text-primary initials ensuring > 10:1 contrast in both light & dark mode)
 */
const CATEGORY_TINTS = [
  'bg-[var(--category-1-tint)]',
  'bg-[var(--category-2-tint)]',
  'bg-[var(--category-3-tint)]',
  'bg-[var(--category-4-tint)]',
];

/**
 * Deterministically map a user ID or name to one of the 4 categorical tints.
 */
export function getDeterministicCategoryTint(identifier = '') {
  let hash = 0;
  const str = String(identifier || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % CATEGORY_TINTS.length;
  }
  return CATEGORY_TINTS[hash];
}

/**
 * Avatar size definitions per DESIGN.md §6
 * xs (24px), sm (32px), md (40px), lg (56px), xl (96px)
 * The presence dot's size per entry lives in PresenceDot (N-37).
 */
const SIZE_CONFIGS = {
  xs: { container: 'w-6 h-6 text-[10px]' },
  sm: { container: 'w-8 h-8 text-xs' },
  md: { container: 'w-10 h-10 text-sm' },
  lg: { container: 'w-14 h-14 text-base font-semibold' },
  xl: { container: 'w-24 h-24 text-3xl font-semibold' },
};

/**
 * Unified Avatar component for Halaqa
 *
 * Props:
 * - user: { id, name, avatarUrl, presence }   presence is a PRESENCE value (data/presence.js)
 * - size: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
 * - showPresence: boolean
 * - presence: optional override if user.presence is unset
 * - ringSurface: class for presence ring border (default 'border-[var(--bg-card)]')
 * - onClick: (e, user) => void
 * - className: additional wrapper classes
 */
export default function Avatar({
  user,
  size = 'md',
  showPresence = false,
  presence: presenceProp,
  ringSurface = 'border-[var(--bg-card)]',
  onClick,
  className = '',
  ...rest
}) {
  const sizeConfig = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const presence = presenceProp || user?.presence || PRESENCE.OFFLINE;
  const name = user?.name || 'User';
  const id = user?.id || user?.name || 'u';
  // The signed-in user's picture comes from one live source, whatever row
  // this avatar was built from (a roster copy, a message author, the shell).
  const me = useMe();
  const avatarUrl = id === me?.id ? me.avatarUrl : user?.avatarUrl;

  const bgTint = getDeterministicCategoryTint(id);
  const initials = initialsOf(name);

  const innerContent = (
    <>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="w-full h-full object-cover rounded-full select-none"
        />
      ) : (
        <span className="font-semibold text-[var(--text-primary)] select-none leading-none tracking-tight">
          {initials}
        </span>
      )}

      {showPresence && (
        <PresenceDot
          status={presence}
          size={SIZE_CONFIGS[size] ? size : 'md'}
          ringSurface={ringSurface}
          className="absolute bottom-0 right-0 pointer-events-none"
        />
      )}
    </>
  );

  // Contract §2.1: a soft-deleted account keeps its badge, dimmed.
  const wrapperClasses = `relative inline-flex items-center justify-center shrink-0 rounded-full overflow-visible ${sizeConfig.container} ${
    avatarUrl ? 'bg-[var(--bg-card)]' : bgTint
  } ${user?.deleted ? 'opacity-60' : ''} ${
    onClick
      ? 'cursor-pointer hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-[var(--bg-card)] transition-transform active:scale-95'
      : ''
  } ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => onClick(e, user)}
        className={wrapperClasses}
        aria-label={`${name}'s profile`}
        {...rest}
      >
        {innerContent}
      </button>
    );
  }

  return (
    <div className={wrapperClasses} {...rest}>
      {innerContent}
    </div>
  );
}
