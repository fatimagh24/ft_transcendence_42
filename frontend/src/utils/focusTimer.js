/**
 * Focus timer state, shared app-wide (HOME-TIMER).
 *
 * A singleton like `sidebar.js`: `get` / `set` / `subscribe`, persisted to
 * `localStorage halaqa_focus_timer`, so the timer keeps running while the user
 * is in a workspace and survives a refresh. Time is `endsAt - Date.now()`,
 * never a decremented counter (that drifts). The one tick lives here too, so
 * the tab title keeps counting on every page and is restored when it stops.
 */

const STORAGE_KEY = 'halaqa_focus_timer';
import { useEffect, useState } from 'react';
import { setTitleClock } from './documentTitle';
import { pad } from './formatTime';

export const PRESETS = [
  { key: 'focus', label: 'Focus', minutes: 25 },
  { key: 'long', label: 'Long break', minutes: 15 },
  { key: 'short', label: 'Short break', minutes: 5 },
  { key: 'custom', label: 'Custom' }
];
export const CUSTOM_MIN = 1;
export const CUSTOM_MAX = 60;

const presetMs = (key, s = state) =>
  (key === 'custom' ? s.customMinutes : PRESETS.find((p) => p.key === key)?.minutes || 25) * 60 * 1000;

/** @type {{ preset: string, customMinutes: number, endsAt: number|null, pausedRemaining: number|null, running: boolean }} */
let state = { preset: 'focus', customMinutes: 10, endsAt: null, pausedRemaining: null, running: false };
const listeners = new Set();
let ticker = null;
let audio = null; // created on the first Start click in this tab (autoplay rule)

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // A private window can refuse storage; the timer still works this session.
  }
}

function emit(event) {
  listeners.forEach((fn) => {
    try {
      fn(state, event);
    } catch {
      // one bad listener must not stop the others
    }
  });
}

/** Milliseconds left right now. */
export function remainingMs(s = state) {
  if (s.running && s.endsAt) return Math.max(0, s.endsAt - Date.now());
  if (s.pausedRemaining != null) return s.pausedRemaining;
  return presetMs(s.preset, s);
}

export function formatRemaining(ms) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${pad(m)}:${pad(s)}`;
}

// A kitchen-timer alarm: three bursts of three short high beeps.
function beep() {
  if (!audio) return;
  try {
    if (audio.state === 'suspended') audio.resume();
    const t0 = audio.currentTime;
    for (let burst = 0; burst < 3; burst += 1) {
      for (let i = 0; i < 3; i += 1) {
        const at = t0 + burst * 0.7 + i * 0.16;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'square';
        osc.frequency.value = 1760;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
        osc.connect(gain).connect(audio.destination);
        osc.start(at);
        osc.stop(at + 0.12);
      }
    }
  } catch {
    // no sound is fine
  }
}

function tick() {
  if (!state.running) return;
  const left = remainingMs();
  setTitleClock(formatRemaining(left));
  if (left > 0) return;
  // Done: back to the selected preset, count the session, tell the page.
  state = { ...state, running: false, endsAt: null, pausedRemaining: null };
  stopTicker();
  beep();
  save();
  emit('done');
}

function startTicker() {
  if (ticker) return;
  tick();
  ticker = setInterval(tick, 1000);
}

function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
  setTitleClock('');
}

// Restore before first render.
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && PRESETS.some((p) => p.key === saved.preset)) state = { ...state, ...saved };
  } catch {
    // ignore
  }
  if (state.running) startTicker();
}

export function getFocusTimer() {
  return state;
}

export function subscribeFocusTimer(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The timer for a component: its state, drawn again every second while it runs. `onDone` runs when a session ends. */
export function useFocusTimer(onDone) {
  const [state, setState] = useState(getFocusTimer);
  const [, setNow] = useState(0);
  useEffect(
    () =>
      subscribeFocusTimer((next, event) => {
        setState(next);
        if (event === 'done') onDone?.();
      }),
    [onDone]
  );
  useEffect(() => {
    if (!state.running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.running]);
  return state;
}

export function setPreset(key) {
  if (state.running) return;
  state = { ...state, preset: key, pausedRemaining: null };
  save();
  emit('change');
}

/** Custom length, 1–60 minutes, clamped. */
export function setCustomMinutes(minutes) {
  if (state.running) return;
  const n = Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, Math.round(Number(minutes) || CUSTOM_MIN)));
  state = { ...state, customMinutes: n, pausedRemaining: null };
  save();
  emit('change');
}

export function start() {
  if (state.running) return;
  if (!audio && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audio = null;
    }
  }
  state = { ...state, running: true, endsAt: Date.now() + remainingMs(), pausedRemaining: null };
  save();
  startTicker();
  emit('change');
}

export function pause() {
  if (!state.running) return;
  state = { ...state, running: false, pausedRemaining: remainingMs(), endsAt: null };
  stopTicker();
  save();
  emit('change');
}

export function reset() {
  state = { ...state, running: false, pausedRemaining: null, endsAt: null };
  stopTicker();
  save();
  emit('change');
}
