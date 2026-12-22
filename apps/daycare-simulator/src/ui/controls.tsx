import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface InputState {
  mx: number;
  my: number;
  use: boolean;
}

const MOVE_KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};
const GRAB_KEYS = ['KeyE', 'KeyJ', 'Enter'];
const USE_KEYS = ['Space', 'KeyK'];

// Keyboard: WASD or arrows to move, E to grab or drop, hold Space to use.
// onUsePress fires the moment Use goes down, so quick taps are never missed between polls.
export function useKeyboard(
  input: React.MutableRefObject<InputState>,
  enabled: boolean,
  onGrab: () => void,
  onUsePress: () => void,
) {
  const grabRef = useRef(onGrab);
  grabRef.current = onGrab;
  const useRef_ = useRef(onUsePress);
  useRef_.current = onUsePress;
  useEffect(() => {
    if (!enabled) {
      input.current = { mx: 0, my: 0, use: false };
      return;
    }
    const down = new Set<string>();
    const update = () => {
      let mx = 0;
      let my = 0;
      for (const k of down) {
        const v = MOVE_KEYS[k];
        if (v) {
          mx += v[0];
          my += v[1];
        }
      }
      input.current.mx = touchMove.active ? touchMove.mx : mx;
      input.current.my = touchMove.active ? touchMove.my : my;
      const use = touchUse.held || USE_KEYS.some((k) => down.has(k));
      const pressed = use && !input.current.use;
      input.current.use = use;
      if (pressed) useRef_.current();
    };
    const onDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (MOVE_KEYS[e.code] || USE_KEYS.includes(e.code) || GRAB_KEYS.includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (GRAB_KEYS.includes(e.code)) grabRef.current();
      down.add(e.code);
      update();
    };
    const onUp = (e: KeyboardEvent) => {
      down.delete(e.code);
      update();
    };
    const onBlur = () => {
      down.clear();
      update();
    };
    touchListeners.add(update);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      touchListeners.delete(update);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      input.current = { mx: 0, my: 0, use: false };
    };
  }, [enabled, input]);
}

// Touch state shared with the keyboard hook so both can drive the same input.
const touchMove = { active: false, mx: 0, my: 0 };
const touchUse = { held: false };
const touchListeners = new Set<() => void>();
const notify = () => touchListeners.forEach((f) => f());

export function TouchControls({ grabLabel, useLabel, onGrab }: { grabLabel: string; useLabel: string; onGrab: () => void }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const knob = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);

  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stick.current) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (base.current) {
      base.current.style.display = 'block';
      base.current.style.left = `${e.clientX}px`;
      base.current.style.top = `${e.clientY}px`;
    }
    move(e);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const len = Math.hypot(dx, dy);
    const max = 45;
    const k = len > max ? max / len : 1;
    touchMove.active = true;
    touchMove.mx = len < 6 ? 0 : (dx * k) / max;
    touchMove.my = len < 6 ? 0 : (dy * k) / max;
    if (knob.current) knob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    notify();
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    touchMove.active = false;
    touchMove.mx = 0;
    touchMove.my = 0;
    if (base.current) base.current.style.display = 'none';
    if (knob.current) knob.current.style.transform = '';
    notify();
  };
  const useDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    touchUse.held = true;
    notify();
  };
  const useUp = () => {
    touchUse.held = false;
    notify();
  };

  return (
    <div className="touch">
      <div className="stick-zone" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div className="stick-base" ref={base}>
          <div className="stick-knob" ref={knob} />
        </div>
      </div>
      <div className="touch-buttons">
        <button
          className="tbtn grab"
          onPointerDown={(e) => {
            e.preventDefault();
            onGrab();
          }}
        >
          <span>GRAB</span>
          <small>{grabLabel || '—'}</small>
        </button>
        <button
          className="tbtn use"
          onPointerDown={useDown}
          onPointerUp={useUp}
          onPointerCancel={useUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span>USE</span>
          <small>{useLabel || '—'}</small>
        </button>
      </div>
    </div>
  );
}

export const isTouch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
