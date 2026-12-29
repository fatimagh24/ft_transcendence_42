import React, { useState } from 'react';
import {
  Check,
  Plus,
  X,
  Tag,
  Image as ImageIcon
} from 'lucide-react';
import CharCount from '../common/CharCount';
import { LIMITS } from '../../data/limits';
import { COVER_OPTIONS, DEFAULT_COVER } from '../../data/groups';

export const SUGGESTED_TAGS = [
  'Python',
  'Algorithms',
  'Figma',
  'React',
  'System Design',
  'Exam Prep',
  'Data Structures',
  'Machine Learning',
  'Full Stack',
  'LeetCode'
];

export function TagEditor({ value = [], onChange }) {
  const [tagInput, setTagInput] = useState('');
  const tags = value || [];

  const isFull = tags.length >= LIMITS.TAGS_MAX;

  const handleAddTag = (tagToAdd) => {
    const clean = (tagToAdd || tagInput).trim().replace(/^#/, '').slice(0, LIMITS.TAG_MAX);
    if (!clean || isFull) return;
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTagInput('');
      return;
    }
    onChange?.([...tags, clean]);
    setTagInput('');
  };

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddTag();
    }
  };

  const handleRemoveTag = (indexToRemove) => {
    onChange?.(tags.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="pt-3 border-t border-[var(--border)]">
      <div className="flex items-center justify-between mb-2.5">
        <label htmlFor="tags" className="flex items-center gap-2 text-sm sm:text-base font-bold text-[var(--text-primary)] font-bricolage">
          <Tag size={16} className="text-[var(--accent)]" />
          <span>Tags & Keywords</span>
          <span className="text-xs font-normal text-[var(--text-muted)]">(Optional)</span>
        </label>
        <span
          className={`text-[11px] font-mono tabular-nums ${
            isFull ? 'text-[var(--danger)] font-bold' : 'text-[var(--text-muted)]'
          }`}
        >
          {tags.length} / {LIMITS.TAGS_MAX} tags
        </span>
      </div>

      {/* Input row */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 relative">
          <input
            id="tags"
            type="text"
            value={tagInput}
            maxLength={LIMITS.TAG_MAX}
            disabled={isFull}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagKeyDown}
            placeholder={isFull ? `Tag limit reached (${LIMITS.TAGS_MAX})` : 'Add a tag'}
            className="w-full pl-4 pr-16 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] focus:border-[var(--accent)] text-sm sm:text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition-colors disabled:opacity-50"
          />
          <CharCount
            value={tagInput}
            max={LIMITS.TAG_MAX}
            showFrom={1}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        </div>
        <button
          type="button"
          onClick={() => handleAddTag()}
          disabled={!tagInput.trim() || isFull}
          className="px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-sm font-bold text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-xs"
        >
          <Plus size={15} />
          <span>Add</span>
        </button>
      </div>

      {/* Added Tags Pills */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {tags.map((tag, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)] border border-[rgb(var(--accent-rgb)/0.3)] animate-in fade-in"
            >
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => handleRemoveTag(idx)}
                className="p-0.5 hover:bg-[rgb(var(--accent-rgb)/0.2)] rounded-full transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Suggested quick tags */}
      <div className="flex items-center gap-2 flex-wrap text-xs sm:text-sm">
        <span className="text-[var(--text-muted)] font-medium">Suggested:</span>
        {SUGGESTED_TAGS.filter((s) => !tags.includes(s)).slice(0, 5).map((s) => (
          <button
            key={s}
            type="button"
            disabled={isFull}
            onClick={() => handleAddTag(s)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-[var(--border)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            +{s}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * CoverBanner
 *
 * The create-group cover chooser: the selected image fills a banner strip with
 * the six stock thumbnails on top of it, so you see the cover at the size it
 * will actually be used instead of picking from a grid of small tiles. Group
 * settings uses the same component, so a cover is chosen the same way wherever
 * it is chosen. There is no upload: only stock covers (contract v3.1).
 *
 * Props:
 * - value    - cover path, one of COVER_OPTIONS
 * - onChange(path)
 */
export function CoverBanner({ value, onChange }) {
  const selected = value || DEFAULT_COVER;

  return (
    <div>
      <div
        className="relative rounded-2xl border border-[var(--border)] overflow-hidden bg-cover bg-center min-h-[150px] sm:min-h-[176px] flex"
        style={{ backgroundImage: `url('${selected}')` }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/35 pointer-events-none" />

        {/* Always stacked: this picker sits in a ~450 px column at lg (group
            settings, the create modal), so a viewport breakpoint put the title
            over the thumbnails (N-41). */}
        <div className="relative w-full flex flex-col gap-4 sm:gap-5 p-4 sm:p-6 min-w-0">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center text-white shrink-0">
              <ImageIcon size={26} strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="font-bricolage text-base sm:text-xl font-bold text-white drop-shadow-md">
                Choose a cover image
              </p>
              <p className="text-xs sm:text-sm text-white/85 drop-shadow-sm mt-0.5">
                Make your group stand out
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:gap-3 w-full max-w-full min-w-0 shrink-0">
            <div className="flex items-center gap-2 sm:gap-2.5 w-full max-w-full overflow-x-auto scrollbar-none py-1 px-0.5 max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-40px),transparent)]">
              {COVER_OPTIONS.map((option) => {
                const isSelected = selected === option.path;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onChange?.(option.path)}
                    title={option.label}
                    aria-label={`Use the ${option.label} cover`}
                    aria-pressed={isSelected}
                    className={`relative w-16 h-11 sm:w-[76px] sm:h-[52px] lg:w-[82px] lg:h-[56px] rounded-xl overflow-hidden bg-cover bg-center shrink-0 transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-black/40 scale-[1.03]'
                        : 'opacity-75 hover:opacity-100 hover:scale-[1.03] border border-white/35'
                    }`}
                    style={{ backgroundImage: `url('${option.path}')` }}
                  >
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-sm">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
