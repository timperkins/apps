// The mods that change what the mouse and keys do. Events are changed on their way to the game (at the window, before
// anything else sees them), so no game has to know. Events made here go through the same path as real ones.
import { modOn } from './state';
import { closest, hasAim } from './aim';
import { hookFingers } from './fingers';
import { onFrame, isPaused } from './clock';
import { bigCanvas } from './effects';

type W = Window & typeof globalThis;
const hooked = new WeakSet<Window>();
let live = false;
/** True while a game is open and no hub menu is over it. */
let busy = () => false;
export function inputLive(v: boolean, menuOpen?: () => boolean) { live = v; if (menuOpen) busy = menuOpen; if (!v) reset(); }

export type Press = { x: number; y: number; w: Window };
const pressFns = new Set<(p: Press) => void>(), moveFns = new Set<(p: Press) => void>(), keyFns = new Set<(code: string) => void>();
export const onPress = (f: (p: Press) => void) => { pressFns.add(f); };
export const onMove = (f: (p: Press) => void) => { moveFns.add(f); };
export const onKey = (f: (code: string) => void) => { keyFns.add(f); };

/** Where the real pointer is, in its own window. */
let last: { x: number; y: number; w: W; target: EventTarget; id: number; type: string } | null = null;
let heldBtn = false, heldAt = 0, nextShot = 0, heldKey: { code: string; key: string; target: EventTarget; w: W; at: number } | null = null;
let spot: { x: number; y: number; w: W; target: EventTarget; id: number; type: string } | null = null, nextClick = 0;
let making = false;
const walking = new Map<string, { w: W; target: EventTarget; key: string; keyCode: number }>();

function reset() { last = spot = heldKey = null; heldBtn = false; walking.clear(); }

const set = (o: object, k: string, v: unknown) => { try { Object.defineProperty(o, k, { value: v, configurable: true }); } catch { /* read only: leave it */ } };
const inGame = (t: EventTarget | null) => {
  const el = t as Element | null;
  return !!el && !(el.closest?.('.rules-dim, .mods-tab, .hub-dim'));
};
const isControl = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('button, a, input, select, textarea, label');

/** Bends a point the way the mods say. Returns null when nothing changes. */
function bend(x: number, y: number, w: W, target: EventTarget | null) {
  let nx = x, ny = y;
  if (modOn('mirror') || modOn('upside')) {
    // a flipped page still says where its picture is, so flip inside the picture the game draws on
    const el = (target as Element).tagName === 'CANVAS' ? (target as Element) : bigCanvas(w.document) ?? w.document.documentElement;
    const r = el.getBoundingClientRect();
    if (modOn('mirror')) nx = r.left + r.right - nx;
    if (modOn('upside')) { nx = r.left + r.right - nx; ny = r.top + r.bottom - ny; }
  }
  let ax = 0, ay = 0;
  if (modOn('aim') && hasAim() && !isControl(target) && !w.document.pointerLockElement) {
    const p = closest(nx, ny, Math.min(130, w.innerWidth * 0.16));
    if (p) { ax = (p.x - nx) * 0.85; ay = (p.y - ny) * 0.85; }
  }
  return nx === x && ny === y && !ax && !ay ? null : { x: nx + ax, y: ny + ay, ax, ay };
}

function onPointer(e: MouseEvent) {
  if (!live || busy() || !inGame(e.target)) return;
  const w = (e.view ?? window) as W;
  const down = e.type === 'pointerdown', up = e.type === 'pointerup' || e.type === 'pointercancel';
  const p = { x: e.clientX, y: e.clientY, w };
  const pe = e as PointerEvent;
  if (e.type.startsWith('pointer') && !making) {
    last = { ...p, target: e.target!, id: pe.pointerId, type: pe.pointerType };
    if (down) {
      heldBtn = pe.button === 0; heldAt = performance.now();
      spot = !isControl(e.target) || (e.target as Element).closest('button') ? last : null;
      nextClick = heldAt + 400;
      for (const f of pressFns) f(p);
    } else if (up) heldBtn = false;
    else {
      if (spot && !w.document.pointerLockElement && Math.hypot(p.x - spot.x, p.y - spot.y) > 70) spot = null;
      for (const f of moveFns) f(p);
    }
  }
  if (w.document.pointerLockElement) {
    if (!making) {
      if (modOn('mirror')) set(e, 'movementX', -e.movementX);
      if (modOn('upside')) { set(e, 'movementX', -e.movementX); set(e, 'movementY', -e.movementY); }
    }
    return;
  }
  const b = bend(p.x, p.y, w, e.target);
  if (!b) return;
  // offsetX already follows a flipped page, so only the aim pull is added to it
  const ox = e.offsetX, oy = e.offsetY;
  for (const [k, v] of [['clientX', b.x], ['clientY', b.y], ['x', b.x], ['y', b.y], ['pageX', b.x + w.scrollX], ['pageY', b.y + w.scrollY]] as const) set(e, k, v);
  if (b.ax || b.ay) { set(e, 'offsetX', ox + b.ax); set(e, 'offsetY', oy + b.ay); }
}

function onTouch(e: TouchEvent) {
  if (!live || busy() || !inGame(e.target)) return;
  const w = (e.view ?? window) as W, seen = new Set<Touch>();
  for (const list of [e.touches, e.changedTouches, e.targetTouches]) for (const t of Array.from(list)) {
    if (seen.has(t)) continue;
    seen.add(t);
    const b = bend(t.clientX, t.clientY, w, t.target);
    if (b) for (const [k, v] of [['clientX', b.x], ['clientY', b.y], ['pageX', b.x + w.scrollX], ['pageY', b.y + w.scrollY]] as const) set(t, k, v);
  }
}

/** In games with no aiming, "aim assist" helps with taps: a tap that just misses a button still presses it. */
function onClick(e: MouseEvent) {
  if (!live || busy() || making || !e.isTrusted || !modOn('aim') || hasAim() || !inGame(e.target)) return;
  const t = e.target as Element;
  if (isControl(t) || t.tagName === 'CANVAS') return;
  const w = (e.view ?? window) as W;
  let best: HTMLElement | null = null, bd = 34;
  for (const b of Array.from(w.document.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'))) {
    if (!inGame(b) || !b.offsetParent) continue;
    const r = b.getBoundingClientRect();
    const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
    if (d < bd) { bd = d; best = b; }
  }
  best?.click();
}

const KEYS: Record<string, [string, number]> = {
  KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68],
  ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
};
const BACK: Record<string, string> = { KeyW: 'KeyS', KeyS: 'KeyW', KeyA: 'KeyD', KeyD: 'KeyA', ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp', ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };
const TO_WASD: Record<string, string> = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
const FIRE = new Set(['Space', 'KeyF', 'KeyJ', 'KeyX', 'KeyZ']);

const typing = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]');

function onKeyEvent(e: KeyboardEvent) {
  if (!live || busy() || typing(e.target)) return;
  const w = (e.view ?? window) as W, down = e.type === 'keydown';
  if (making) return;
  let code = e.code;
  if (modOn('arrows') && TO_WASD[code]) code = TO_WASD[code];
  if (modOn('reverse') && BACK[code]) code = BACK[code];
  if (code !== e.code) {
    const [key, n] = KEYS[code];
    for (const [k, v] of [['code', code], ['key', key], ['keyCode', n], ['which', n]] as const) set(e, k, v);
  }
  if (down && !e.repeat) for (const f of keyFns) f(code);
  if (FIRE.has(code)) {
    if (down) { if (!e.repeat) heldKey = { code, key: e.key, target: e.target!, w, at: performance.now() }; } else heldKey = null;
  }
  if (KEYS[code] && modOn('autowalk')) {
    if (!down) { if (walking.has(code)) e.stopImmediatePropagation(); return; }
    if (e.repeat) return;
    if (walking.has(code)) { walking.delete(code); return; } // pressed again: this key works normally and stops when let go
    const opp = walking.get(BACK[code]);
    if (opp) { key(opp.w, opp.target, 'keyup', BACK[code], opp.key, opp.keyCode); walking.delete(BACK[code]); }
    walking.set(code, { w, target: e.target!, key: e.key, keyCode: e.keyCode });
  }
}

function make(f: () => void) { making = true; try { f(); } finally { making = false; } }
function key(w: W, target: EventTarget, type: string, code: string, k: string, keyCode = 0) {
  make(() => target.dispatchEvent(new w.KeyboardEvent(type, { code, key: k, keyCode, which: keyCode, bubbles: true, cancelable: true } as KeyboardEventInit)));
}
type At = { x: number; y: number; w: W; target: EventTarget; id: number; type: string };
function mouse(a: At, kinds: string[], extra: MouseEventInit = {}) {
  make(() => {
    for (const k of kinds) {
      const init = { clientX: a.x, clientY: a.y, bubbles: true, cancelable: true, composed: true, view: a.w, button: k.endsWith('move') ? -1 : 0, buttons: k.endsWith('down') || (heldBtn && k.endsWith('move')) ? 1 : 0, ...extra };
      a.target.dispatchEvent(k.startsWith('pointer')
        ? new a.w.PointerEvent(k, { ...init, pointerId: a.id, pointerType: a.type, isPrimary: true })
        : new a.w.MouseEvent(k, { ...init, button: Math.max(0, init.button) }));
    }
  });
}
const alive = (t: EventTarget) => (t as Element).isConnected !== false;

function frame() {
  if (!live || busy() || isPaused()) return;
  const now = performance.now();
  if (modOn('aim') && hasAim() && last && alive(last.target)) {
    const w = last.w;
    if (w.document.pointerLockElement) {
      const cx = w.innerWidth / 2, cy = w.innerHeight / 2, p = closest(cx, cy, Math.min(w.innerWidth, w.innerHeight) * 0.24);
      if (p) {
        const k = (v: number) => Math.max(-14, Math.min(14, v * 0.12));
        const mx = k(p.x - cx), my = k(p.y - cy);
        if (Math.abs(mx) + Math.abs(my) > 0.2) mouse({ ...last, target: w.document.pointerLockElement }, ['pointermove', 'mousemove'], { movementX: mx, movementY: my });
      }
    } else if (last.type === 'mouse' && !isControl(last.target)) mouse(last, ['pointermove', 'mousemove']);
  }
  if (modOn('rapid') && now > nextShot) {
    nextShot = now + 90;
    if (heldBtn && last && now - heldAt > 180 && alive(last.target)) mouse(last, ['pointerup', 'mouseup', 'click', 'pointerdown', 'mousedown']);
    if (heldKey && now - heldKey.at > 180 && alive(heldKey.target)) {
      const h = heldKey;
      key(h.w, h.target, 'keyup', h.code, h.key); key(h.w, h.target, 'keydown', h.code, h.key);
    }
  }
  if (modOn('autoclick') && spot && !heldBtn && now > nextClick) {
    nextClick = now + 110;
    if (alive(spot.target)) mouse(spot, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']); else spot = null;
  }
  if (walking.size && !modOn('autowalk')) stopWalking();
}
function stopWalking() {
  for (const [code, a] of walking) if (alive(a.target)) key(a.w, a.target, 'keyup', code, a.key, a.keyCode);
  walking.clear();
}

/** Starts changing events in this window. Must run before the game adds its own listeners at the window. */
export function hookInput(w: W) {
  if (hooked.has(w)) return;
  hooked.add(w);
  hookFingers(w, () => live && !busy());
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu'] as const) w.addEventListener(t, onPointer as EventListener, true);
  for (const t of ['touchstart', 'touchmove', 'touchend'] as const) w.addEventListener(t, onTouch as EventListener, { capture: true, passive: true });
  w.addEventListener('click', onClick, true);
  w.addEventListener('keydown', onKeyEvent, true);
  w.addEventListener('keyup', onKeyEvent, true);
  w.addEventListener('blur', () => { heldBtn = false; heldKey = null; });
  // Clicks made here use a finger that may be gone, and capturing that throws: don't let it stop the game's handler.
  const P = w.Element.prototype;
  for (const k of ['setPointerCapture', 'releasePointerCapture'] as const) {
    const real = P[k];
    P[k] = function (this: Element, id: number) { try { real.call(this, id); } catch { if (!making) console.debug('[mods] pointer gone'); } };
  }
}
export function startInput() { hookInput(window); onFrame(frame); }
