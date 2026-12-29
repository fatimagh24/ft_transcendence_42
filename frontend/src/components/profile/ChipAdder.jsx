import { useState } from 'react';
import { Plus } from 'lucide-react';
import CharCount from '../common/CharCount';

/**
 * The "Add a skill / interest / goal" chip editor on Edit profile: a dashed
 * "Add X" button that turns into an inline input with Add / Cancel. Owns its
 * own text and duplicate error; the host owns the list and which editor is
 * open (one at a time, N-29 — blur closes, Add / Cancel keep focus on
 * mousedown so the click survives).
 *
 * Props:
 * - noun      - 'skill' | 'interest' | 'goal' (button label, placeholder, error copy)
 * - items     - the current chips
 * - onAdd     - (value) => void
 * - max       - list cap; the button hides at the cap
 * - itemMax   - per-chip character cap
 * - open, onOpen, onClose, onBlur
 */
export default function ChipAdder({ noun, items, onAdd, max, itemMax, open, onOpen, onClose, onBlur }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const close = () => {
    setText('');
    setError('');
    onClose();
  };

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || items.length >= max) return;
    if (items.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setError(`"${trimmed}" is already in your ${noun}s.`);
      return;
    }
    onAdd(trimmed);
    close();
  };

  if (!open) {
    if (items.length >= max) return null;
    return (
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-dashed border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
      >
        <Plus size={13} />
        <span>Add {noun}</span>
      </button>
    );
  }

  return (
    <>
      <div className="inline-flex items-center gap-2">
        <input
          id={`add-${noun}`}
          name={`add-${noun}`}
          type="text"
          autoFocus
          onBlur={onBlur}
          maxLength={itemMax}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            } else if (e.key === 'Escape') {
              close();
            }
          }}
          placeholder={`Add a ${noun}`}
          aria-invalid={Boolean(error)}
          className={`h-8 px-3 rounded-full bg-[var(--bg-input)] border text-xs text-[var(--text-primary)] outline-none ${
            error ? 'border-[var(--danger)] bg-[var(--danger-tint)]' : 'border-[var(--accent)]'
          }`}
        />
        <CharCount value={text} max={itemMax} quiet />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={submit}
          className="px-3 py-1 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold cursor-pointer"
        >
          Add
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={close}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          Cancel
        </button>
      </div>
      {error && (
        <p className="basis-full text-[11px] text-[var(--danger)] font-medium animate-in fade-in">{error}</p>
      )}
    </>
  );
}
