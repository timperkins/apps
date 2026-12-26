// The games' clock. Every game draws with requestAnimationFrame and most read performance.now() too, so both are
// replaced here with one clock that can run slower or faster (the speed mods) without a jump. While the Esc menu is
// open, frames are held back and the time they see skips the pause; performance.now() keeps going, because online
// hosts keep playing for everyone else. Games in a same-site frame (Football...) get the same clock from hookClock().

interface Frame { real: number; cb: FrameRequestCallback }
interface Tick { real: number; ms: number; fn: () => void }
interface Hooked {
  raf: typeof requestAnimationFrame;
  now: () => number;
  /** The clock said `shown` when the device's clock said `base`. */
  base: number; shown: number;
  /** How much of it was spent in a menu. */
  skipped: number; pausedAt: number;
  frames: Map<number, Frame>;
  ticks: Map<number, Tick>;
  setInt: (f: () => void, ms: number) => number;
  clear: (id: number) => void;
}

const mainNow = performance.now.bind(performance);
/** The device's own clock, for things that must not speed up. */
export const realNow = mainNow;

const mainRaf = window.requestAnimationFrame.bind(window);

let paused = false, speed = 1, nextId = 1;
const hooks = new Map<Window, Hooked>();
const after = new Set<(t: number) => void>();
let queued = false;

const read = (h: Hooked) => h.shown + (h.now() - h.base) * speed;

export function setPaused(v: boolean) {
  if (v === paused) return;
  paused = v;
  for (const h of hooks.values()) {
    if (v) h.pausedAt = read(h);
    else {
      h.skipped += read(h) - h.pausedAt;
      for (const [id, f] of h.frames) if (!f.real) ask(h, id, f);
    }
  }
}
export const isPaused = () => paused;
export const getSpeed = () => speed;
export function setSpeed(v: number) {
  if (v === speed) return;
  // Move each clock's starting point to now, so the new speed only counts from here.
  for (const h of hooks.values()) { h.shown = read(h); h.base = h.now(); }
  speed = v;
  for (const h of hooks.values()) for (const t of h.ticks.values()) { h.clear(t.real); t.real = h.setInt(t.fn, t.ms / speed); }
}

/** Calls f once a frame, right after the game drew (the picture can still be read then). */
export function onFrame(f: (t: number) => void) { after.add(f); return () => { after.delete(f); }; }

function ask(h: Hooked, id: number, f: Frame) {
  f.real = h.raf(() => {
    if (paused) { f.real = 0; return; } // a menu opened after this frame was asked for: keep it for later
    h.frames.delete(id);
    try { f.cb(read(h) - h.skipped); } finally { drew(); }
  });
}
function drew() {
  if (queued || !after.size) return;
  queued = true;
  // A microtask runs before the browser throws away a WebGL picture.
  queueMicrotask(() => { queued = false; const t = lastDrew = mainNow(); for (const f of after) f(t); });
}

// Some games only draw when something changes: keep the mods' own things moving then too.
let lastDrew = 0;
const tick = () => {
  if (after.size && mainNow() - lastDrew > 40) drew();
  mainRaf(tick);
};

export function hookClock(w: Window & typeof globalThis) {
  if (hooks.has(w)) return;
  const cancel = w.cancelAnimationFrame.bind(w), si = w.setInterval.bind(w), ci = w.clearInterval.bind(w), ct = w.clearTimeout.bind(w);
  const now = w === window ? mainNow : w.performance.now.bind(w.performance);
  const t0 = now();
  const h: Hooked = {
    raf: w.requestAnimationFrame.bind(w), now, base: t0, shown: t0, skipped: 0, pausedAt: t0,
    frames: new Map(), ticks: new Map(), setInt: (f, ms) => si(f, ms) as unknown as number, clear: (id) => ci(id),
  };
  hooks.set(w, h);
  w.requestAnimationFrame = (cb) => {
    const id = nextId++, f: Frame = { real: 0, cb };
    h.frames.set(id, f);
    if (!paused) ask(h, id, f);
    return id;
  };
  w.cancelAnimationFrame = (id) => {
    const f = h.frames.get(id);
    if (f?.real) cancel(f.real);
    h.frames.delete(id);
  };
  w.performance.now = () => read(h);

  // Short setInterval timers are game ticks (some games run their rules on one), so the speed mods change them too.
  w.setInterval = ((fn: TimerHandler, ms = 0, ...args: unknown[]) => {
    if (typeof fn !== 'function' || ms > 250) return si(fn as () => void, ms, ...args);
    const f = () => (fn as (...a: unknown[]) => void)(...args);
    const real = h.setInt(f, ms / speed);
    h.ticks.set(real, { real, ms, fn: f });
    return real;
  }) as typeof setInterval;
  const stop = (real: (id?: number) => void) => (id?: number) => {
    const t = id == null ? undefined : h.ticks.get(id);
    if (t) { ci(t.real); h.ticks.delete(id!); } else real(id);
  };
  w.clearInterval = stop(ci) as typeof clearInterval;
  w.clearTimeout = stop(ct) as typeof clearTimeout;
}

/** A frame went away: forget its clock. */
export function dropClock(w: Window) { if (w !== window) hooks.delete(w); }

hookClock(window);
mainRaf(tick);
