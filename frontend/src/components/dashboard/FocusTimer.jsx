import { Timer, Play, Pause, RotateCcw } from 'lucide-react';
import Select from '../common/Select';
import {
  PRESETS,
  CUSTOM_MIN,
  CUSTOM_MAX,
  setCustomMinutes,
  useFocusTimer,
  remainingMs,
  formatRemaining,
  setPreset,
  start,
  pause,
  reset
} from '../../utils/focusTimer';

/**
 * Home focus timer card (HOME-TIMER). State lives in `utils/focusTimer.js`;
 * this only renders it and forwards the buttons. `onDone` fires when a
 * session ends while this card is mounted (the page shows the toast).
 */
export default function FocusTimer({ onDone, className = '' }) {
  const state = useFocusTimer(onDone);

  const left = remainingMs(state);
  // Same app dropdown as the quiet-hours picker, 1–60 minutes.
  const customOptions = Array.from({ length: CUSTOM_MAX - CUSTOM_MIN + 1 }, (_, i) => ({
    value: String(CUSTOM_MIN + i),
    label: `${CUSTOM_MIN + i} min`
  }));

  const iconBtn =
    'w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <section
      aria-label="Focus timer"
      className={`bg-[var(--bg-card)] border border-[var(--border)] p-5 shadow-xs flex flex-wrap items-center gap-4 sm:gap-6 ${className || 'rounded-2xl'}`}
    >
      {/* Running: the presets fold away and the clock grows into the middle
          of the strip; the same 450 ms curve as the floating pill. */}
      <div
        className={`flex items-center gap-4 shrink-0 min-w-0 transition-[flex-grow] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          state.running ? 'flex-1 justify-center' : ''
        }`}
      >
        <div className="w-12 h-12 rounded-xl bg-[var(--badge-blue-bg)] text-[var(--badge-blue-text)] flex items-center justify-center shrink-0">
          <Timer size={22} strokeWidth={2.2} />
        </div>
        <div>
          <span className="text-xs text-[var(--text-muted)] font-medium block">Focus timer</span>
          <div
            role="timer"
            aria-live="off"
            className={`font-mono font-extrabold text-[var(--text-primary)] mt-0.5 tabular-nums leading-none transition-[font-size] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              state.running ? 'text-5xl sm:text-6xl' : 'text-3xl'
            }`}
          >
            {formatRemaining(left)}
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label="Preset"
        aria-hidden={state.running}
        className={`flex items-center gap-1.5 overflow-hidden transition-[max-width,opacity] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          state.running ? 'flex-nowrap max-w-0 opacity-0 pointer-events-none' : 'flex-wrap max-w-[1200px] opacity-100'
        }`}
      >
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={state.preset === p.key}
            disabled={state.running}
            onClick={() => setPreset(p.key)}
            className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bricolage transition-all cursor-pointer disabled:cursor-not-allowed ${
              state.preset === p.key
                ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                : 'bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text-primary)] disabled:opacity-60'
            }`}
          >
            {p.minutes ? `${p.label} · ${p.minutes}` : p.label}
          </button>
        ))}
        {state.preset === 'custom' && (
          <Select
            value={String(state.customMinutes)}
            onChange={(v) => setCustomMinutes(v)}
            options={customOptions}
            size="sm"
            align="left"
            disabled={state.running}
            ariaLabel="Custom minutes"
            className="w-[92px]"
          />
        )}
      </div>

      <div className="flex items-center gap-2 ml-auto">
        {state.running ? (
          <button type="button" onClick={pause} aria-label="Pause" title="Pause" className={`${iconBtn} bg-[var(--accent)] text-white hover:opacity-90`}>
            <Pause size={18} />
          </button>
        ) : (
          <button type="button" onClick={start} aria-label="Start" title="Start" className={`${iconBtn} bg-[var(--accent)] text-white hover:opacity-90`}>
            <Play size={18} />
          </button>
        )}
        <button
          type="button"
          onClick={reset}
          aria-label="Reset"
          title="Reset"
          disabled={!state.running && state.pausedRemaining == null}
          className={`${iconBtn} border border-[var(--border)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
        >
          <RotateCcw size={16} />
        </button>
      </div>
    </section>
  );
}
