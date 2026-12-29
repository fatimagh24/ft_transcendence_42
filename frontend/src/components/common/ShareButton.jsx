import { useEffect, useState } from 'react';
import { Check, Share2, X } from 'lucide-react';
import { copyLink } from '../../utils/share';

/**
 * Copies an app link and confirms right under the button ("Copied" with a
 * green tick), where the eye already is — a bottom-corner toast is easy to
 * miss for a click this small. The caller styles the button; only the
 * behaviour and the badge are shared.
 *
 * Props:
 * - path       app path to copy, e.g. '/explore/<groupId>' or '/user/<userId>'
 * - className  button classes (each page has its own pill style)
 * - size       icon size
 * - title      accessible label
 */
export default function ShareButton({ path, className, size = 17, title = 'Share' }) {
  const [state, setState] = useState(null); // null | 'ok' | 'fail'

  useEffect(() => {
    if (!state) return undefined;
    const t = setTimeout(() => setState(null), 1500);
    return () => clearTimeout(t);
  }, [state]);

  const handleClick = async () => {
    const ok = await copyLink(path);
    setState(ok ? 'ok' : 'fail');
  };

  return (
    <div className="relative">
      <button type="button" onClick={handleClick} className={className} title={title} aria-label={title}>
        <Share2 size={size} />
      </button>
      {state && (
        <span
          role="status"
          className={`absolute right-0 top-full mt-2 z-50 whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border shadow-[var(--shadow-popover)] animate-in fade-in slide-in-from-top-1 duration-150 pointer-events-none ${
            state === 'ok'
              ? 'bg-[var(--success-tint)] text-[var(--success)] border-[var(--success)]'
              : 'bg-[var(--danger-tint)] text-[var(--danger)] border-[var(--danger)]'
          }`}
        >
          {state === 'ok' ? <Check size={12} className="stroke-[3]" /> : <X size={12} className="stroke-[3]" />}
          {state === 'ok' ? 'Copied' : 'Could not copy'}
        </span>
      )}
    </div>
  );
}
