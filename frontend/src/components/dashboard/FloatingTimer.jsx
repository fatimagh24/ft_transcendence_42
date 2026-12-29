import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Timer } from 'lucide-react';
import { useFocusTimer, remainingMs, formatRemaining, start, pause, reset } from '../../utils/focusTimer';

const POS_KEY = 'halaqa_focus_bubble';
const MARGIN = 12;
const TAP_PX = 6;

// Where the bubble rests: an edge and how far along it (0–1). Restored before
// the first render so it does not jump on a page change.
function loadPos() {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (raw && ['left', 'right', 'top', 'bottom'].includes(raw.edge)) {
      return { edge: raw.edge, along: Math.min(1, Math.max(0, Number(raw.along) || 0)) };
    }
  } catch {
    // ignore
  }
  return { edge: 'right', along: 0.5 };
}

/**
 * Focus timer bubble (author's note, run 30): while a session is running or
 * paused and the Home card is off screen, a small pill shows the clock on
 * every page. Drag it anywhere; on release it snaps to the nearest screen
 * edge. Hover (or tap on a phone) grows it to show Pause / Start and Reset,
 * like the Samsung clock pop-up.
 */
export default function FloatingTimer({ hidden = false }) {
  const state = useFocusTimer();
  const [pos, setPos] = useState(loadPos);
  const [drag, setDrag] = useState(null); // { x, y } pointer-following while dragging
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const gesture = useRef(null);
  // Own size and the viewport, for the resting position. `100%` inside a
  // fixed element's `top` means the viewport, not the pill, so it is measured.
  const [box, setBox] = useState({ w: 0, h: 0, vw: 0, vh: 0 });
  useEffect(() => {
    const measure = () => {
      const el = ref.current;
      setBox({ w: el?.offsetWidth || 0, h: el?.offsetHeight || 0, vw: window.innerWidth, vh: window.innerHeight });
    };
    measure();
    window.addEventListener('resize', measure);
    let ro;
    if (ref.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(ref.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [hidden, state.running, state.pausedRemaining]);

  const active = state.running || state.pausedRemaining != null;
  if (hidden || !active) return null;

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = ref.current.getBoundingClientRect();
    gesture.current = { startX: e.clientX, startY: e.clientY, dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const g = gesture.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < TAP_PX) return;
    g.moved = true;
    setDrag({ x: e.clientX - g.dx, y: e.clientY - g.dy });
  };
  const onPointerUp = (e) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (!g.moved) {
      // A tap on a phone toggles the controls; on desktop hover does it.
      if (e.pointerType === 'touch') setOpen((o) => !o);
      return;
    }
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dist = { left: cx, right: W - cx, top: cy, bottom: H - cy };
    const edge = Object.keys(dist).sort((a, b) => dist[a] - dist[b])[0];
    const along =
      edge === 'left' || edge === 'right'
        ? (rect.top - MARGIN) / Math.max(1, H - rect.height - 2 * MARGIN)
        : (rect.left - MARGIN) / Math.max(1, W - rect.width - 2 * MARGIN);
    const next = { edge, along: Math.min(1, Math.max(0, along)) };
    setPos(next);
    setDrag(null);
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Resting position: pinned to one edge, `along` decides where on it.
  // Always expressed as left/top in px — the same two properties the drag
  // sets — so the glide to any edge animates; a switch to `right` / `bottom`
  // (from `auto`) cannot and jumped.
  const alongY = MARGIN + pos.along * Math.max(0, box.vh - box.h - 2 * MARGIN);
  const alongX = MARGIN + pos.along * Math.max(0, box.vw - box.w - 2 * MARGIN);
  const rest = {
    left: { left: MARGIN, top: alongY },
    right: { left: Math.max(MARGIN, box.vw - box.w - MARGIN), top: alongY },
    top: { left: alongX, top: MARGIN },
    bottom: { left: alongX, top: Math.max(MARGIN, box.vh - box.h - MARGIN) }
  }[pos.edge];
  const style = drag ? { left: drag.x, top: drag.y } : rest;

  const expanded = open || Boolean(drag);
  const left = remainingMs(state);
  const btn = 'w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0';

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Focus timer"
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gesture.current = null;
        setDrag(null);
      }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      className={`glass-panel fixed z-[70] select-none touch-none flex items-center gap-2.5 rounded-full pl-4 pr-2.5 py-2.5 text-[var(--text-primary)] ${
        drag ? 'cursor-grabbing' : 'cursor-grab'
      } ${
        // One easing for both moves: the glide back to an edge and the grow
        // on hover. Off while dragging so the pill follows the finger.
        drag ? '' : 'transition-[left,top] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
      }`}
    >
      <Timer size={17} className="text-[var(--accent)] shrink-0" />
      <span role="timer" aria-live="off" className="font-mono text-base font-bold tabular-nums leading-none">
        {formatRemaining(left)}
      </span>
      {/* Controls stay mounted and slide open, so the grow is one smooth move. */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        aria-hidden={!expanded}
        className={`flex items-center gap-1.5 overflow-hidden transition-[max-width,opacity,margin] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded ? 'max-w-[96px] opacity-100 ml-1' : 'max-w-0 opacity-0 -ml-1.5 pointer-events-none'
        }`}
      >
        {state.running ? (
          <button type="button" tabIndex={expanded ? 0 : -1} onClick={pause} aria-label="Pause" title="Pause" className={`${btn} bg-[var(--accent)] text-white hover:opacity-90`}>
            <Pause size={15} />
          </button>
        ) : (
          <button type="button" tabIndex={expanded ? 0 : -1} onClick={start} aria-label="Start" title="Start" className={`${btn} bg-[var(--accent)] text-white hover:opacity-90`}>
            <Play size={15} />
          </button>
        )}
        <button
          type="button"
          tabIndex={expanded ? 0 : -1}
          onClick={reset}
          aria-label="Reset"
          title="Reset"
          className={`${btn} bg-[var(--bg-input)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}
