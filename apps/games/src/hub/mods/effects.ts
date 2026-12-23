// Everything the mods and settings change about how a game looks and sounds: colors, light, glow, pixels, and the
// layer on top with confetti, weather, your buddy and the rest. The layer never takes clicks.
import { characterSvg, getCharacter } from '../character';
import { modOn, settings, onMods, withOthers } from './state';
import { getSpeed, isPaused, onFrame, setSpeed } from './clock';
import { isTouch } from './tap';
import { onKey, onMove, onPress } from './input';

let root: HTMLElement | null = null;
let layer: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let frameDoc: () => Document | null = () => null;
let W = 0, H = 0, mx = 0, my = 0, shake = 0, combo = 0, comboAt = 0, started = 0, slowFrames = 0, tooSlow = false;
let boost = 1, rush = 1; // almost nothing while you pick a card, a bit more in a speed rush
export const setBoost = (v: number) => { boost = v; };
export const setRush = (v: number) => { rush = v; };

/** The biggest picture the game draws on. */
export function bigCanvas(d: Document): HTMLCanvasElement | null {
  let best: HTMLCanvasElement | null = null, a = 0;
  for (const c of Array.from(d.querySelectorAll('canvas'))) {
    if (c.dataset.mods) continue;
    const s = c.clientWidth * c.clientHeight;
    if (s >= a && s > 20000) { a = s; best = c; }
  }
  return best;
}

// ---------- colors and light ----------
function look() {
  if (!root || !layer) return;
  const s = settings(), f: string[] = [];
  const pretty = s.quality !== 'basic' && !tooSlow && (!isTouch() || s.quality === 'ultra'); // phones keep the game's plain picture: it runs smoother
  if (s.bright !== 100) f.push(`brightness(${s.bright / 100})`);
  const sat = (s.color / 100) * (pretty ? 1.12 : 1);
  if (Math.abs(sat - 1) > 0.01) f.push(`saturate(${sat.toFixed(2)})`);
  if (pretty) f.push('contrast(1.04)');
  if (modOn('movie')) f.push('sepia(.85) contrast(1.1)');
  if (modOn('mono')) f.push('grayscale(1) contrast(1.1)');
  if (modOn('neon')) f.push('saturate(2.6) contrast(1.25) brightness(1.1)');
  if (modOn('night')) f.push('grayscale(1) brightness(1.3) sepia(1) hue-rotate(70deg) saturate(4)');
  if (modOn('negative')) f.push('invert(1)');
  if (modOn('sunset')) f.push('sepia(.35) saturate(1.5) hue-rotate(-12deg)');
  if (modOn('dream')) f.push('brightness(1.12) contrast(.86) saturate(1.2)');
  if (modOn('comic')) f.push('contrast(1.35) saturate(1.6)');
  root.style.filter = f.join(' ');
  root.classList.toggle('mods-rainbow', modOn('rainbow'));
  for (const c of ['crt', 'comic', 'movie', 'disco', 'flashlight', 'blink', 'crosshair']) layer.classList.toggle(`m-${c}`, modOn(c));
  layer.classList.toggle('m-vignette', pretty);
  layer.classList.toggle('m-sunset', modOn('sunset'));
  buddyEl.hidden = !modOn('buddy');
  if (!buddyEl.hidden && !buddyEl.innerHTML) buddyEl.innerHTML = characterSvg(getCharacter(), { bg: false });
  setVolume(s.volume / 100);
  slowFrames = 0;
  if (!modOn('combo')) combo = 0;
}

function pickSpeed(t: number) {
  if (withOthers()) return 1; // the same speed for everyone
  const base = modOn('hyper') ? 2 : modOn('fast') ? 1.5 : modOn('slow') ? 0.6 : modOn('pulse') ? 1.15 + Math.sin(t / 1800) * 0.5 : 1;
  return base * boost * (boost < 1 ? 1 : rush);
}

// ---------- glow and pixels: a small copy of the game's picture laid over it ----------
let copy: HTMLCanvasElement | null = null, copyCtx: CanvasRenderingContext2D | null = null, n = 0;
function overlay() {
  const pixels = modOn('retro'), glow = !tooSlow && (settings().quality === 'ultra' || modOn('neon') || modOn('dream'));
  const doc = frameDoc() ?? document;
  const src = pixels || glow ? bigCanvas(frameDoc() ?? document) : null;
  if (!src || !src.parentElement) { copy?.remove(); copy = null; return; }
  if (!copy || copy.ownerDocument !== doc) {
    copy?.remove();
    copy = doc.createElement('canvas');
    copy.dataset.mods = '1';
    copyCtx = copy.getContext('2d');
  }
  if (copy.previousElementSibling !== src) src.after(copy);
  if (!pixels && n++ % 2) return;
  const w = pixels ? 200 : 96, h = Math.max(1, Math.round((w * src.clientHeight) / Math.max(1, src.clientWidth)));
  if (copy.width !== w || copy.height !== h) { copy.width = w; copy.height = h; }
  copy.style.cssText = `position:absolute;left:${src.offsetLeft}px;top:${src.offsetTop}px;width:${src.clientWidth}px;height:${src.clientHeight}px;margin:0;border:0;padding:0;pointer-events:none;z-index:${getComputedStyle(src).zIndex};` +
    (pixels ? 'image-rendering:pixelated;background:none' : 'mix-blend-mode:screen;opacity:.42;filter:contrast(1.9) brightness(.72) blur(9px);background:none');
  try { copyCtx!.clearRect(0, 0, w, h); copyCtx!.drawImage(src, 0, 0, w, h); } catch { /* a picture we may not read */ }
}

// ---------- the layer on top ----------
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 'paper' | 'spark' | 'snow' | 'rain' | 'petal'; a: number }
let bits: Bit[] = [];
const COLORS = ['#ff5d5d', '#ffb03a', '#ffe14d', '#5ddb6e', '#4dc3ff', '#a77bff', '#ff7ec8'];
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const bit = (b: Partial<Bit>) => { if (bits.length < 420) bits.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 6, color: '#fff', kind: 'spark', a: Math.random() * 6, ...b }); };

/** Confetti or sparks at a spot on the page. */
export function burst(x: number, y: number, count = 18, kind: 'paper' | 'spark' = 'paper') {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 260;
    bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.9, max: 0.9, size: 4 + Math.random() * 6, color: pick(COLORS), kind });
  }
}

let prev = 0, bx = 100, by = 100, rocket = 0, fps = 60;
function draw(t: number) {
  if (!layer || !root) return;
  const real = Math.min(0.1, (t - prev) / 1000);
  if (prev && real < 0.004) return; // several games' frames in one screen frame
  prev = t;
  if (!isPaused()) {
    fps += (1 / Math.max(real, 0.004) - fps) * 0.05;
    slowFrames = fps < 26 ? slowFrames + 1 : 0;
    if (slowFrames > 90) { tooSlow = true; look(); } // this device can't keep up: leave the glow out
    const sp = pickSpeed(t);
    if (Math.abs(sp - getSpeed()) > 0.01 || (sp === 1 && getSpeed() !== 1)) setSpeed(sp);
  }
  overlay();
  if (W !== innerWidth || H !== innerHeight) { W = cv.width = innerWidth; H = cv.height = innerHeight; }
  ctx.clearRect(0, 0, W, H);

  // flips, rocking and shaking
  let tr = '';
  if (modOn('mirror')) tr += 'scaleX(-1) ';
  if (modOn('upside')) tr += 'rotate(180deg) ';
  if (modOn('wobble')) tr += `rotate(${(Math.sin(t / 900) * 1.6).toFixed(2)}deg) scale(1.03) `;
  if (shake > 0.3) { tr += `translate(${((Math.random() - 0.5) * shake).toFixed(1)}px,${((Math.random() - 0.5) * shake).toFixed(1)}px)`; shake *= 0.86; } else shake = 0;
  if (root.style.transform !== tr.trim()) root.style.transform = tr.trim();

  // weather and fireworks
  if (modOn('snow') && Math.random() < real * 40) bit({ x: Math.random() * W, y: -10, vx: -12 + Math.random() * 24, vy: 50 + Math.random() * 70, life: 14, max: 14, size: 2 + Math.random() * 4, kind: 'snow', color: '#fff' });
  if (modOn('petals') && Math.random() < real * 14) bit({ x: Math.random() * W, y: -10, vx: 20 + Math.random() * 40, vy: 40 + Math.random() * 40, life: 16, max: 16, size: 6 + Math.random() * 5, kind: 'petal', color: pick(['#ffb7d5', '#ff9ec4', '#ffd9e8']) });
  if (modOn('rain')) for (let i = 0; i < 3; i++) bit({ x: Math.random() * W * 1.1, y: -20, vx: -80, vy: 900, life: 1.4, max: 1.4, size: 16, kind: 'rain', color: 'rgba(170,210,255,.55)' });
  if (modOn('fireworks') && (rocket -= real) < 0) { rocket = 0.6 + Math.random(); burst(Math.random() * W, Math.random() * H * 0.45, 34, 'spark'); }

  const keep: Bit[] = [];
  for (const b of bits) {
    b.life -= real;
    if (b.life <= 0 || b.y > H + 30) continue;
    keep.push(b);
    if (b.kind === 'paper' || b.kind === 'spark') { b.vy += (b.kind === 'paper' ? 520 : 160) * real; b.vx *= 0.985; }
    b.x += (b.vx + (b.kind === 'snow' || b.kind === 'petal' ? Math.sin(t / 700 + b.a) * 20 : 0)) * real;
    b.y += b.vy * real;
    ctx.globalAlpha = Math.min(1, (b.life / b.max) * 2.5) * (b.kind === 'snow' ? 0.85 : 1);
    ctx.fillStyle = ctx.strokeStyle = b.color;
    if (b.kind === 'rain') { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 1.5, b.y + b.size); ctx.stroke(); }
    else if (b.kind === 'paper' || b.kind === 'petal') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a + t / 300); ctx.scale(1, Math.sin(t / 160 + b.a) * 0.7 + 0.3);
      if (b.kind === 'paper') ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size * 0.7); else { ctx.beginPath(); ctx.ellipse(0, 0, b.size, b.size * 0.55, 0, 0, 7); ctx.fill(); }
      ctx.restore();
    } else { ctx.beginPath(); ctx.arc(b.x, b.y, b.kind === 'spark' ? (b.size / 2) * (b.life / b.max) : b.size, 0, 7); ctx.fill(); }
  }
  bits = keep;
  ctx.globalAlpha = 1;

  layer.style.setProperty('--x', `${mx}px`);
  layer.style.setProperty('--y', `${my}px`);
  if (modOn('buddy')) {
    const dx = mx - 46 - bx, dy = my + 34 - by, far = Math.hypot(dx, dy);
    bx += dx * Math.min(1, real * 5); by += dy * Math.min(1, real * 5);
    const hop = far > 8 ? Math.abs(Math.sin(t / 90)) * 8 : 0;
    buddyEl.style.transform = `translate(${bx - 22}px,${by - 28 - hop}px) scaleX(${dx < -2 ? -1 : 1}) rotate(${far > 8 ? Math.sin(t / 90) * 7 : 0}deg)`;
  }
  const lines: string[] = [];
  if (modOn('fps')) lines.push(`📈 ${Math.round(fps)}`);
  if (modOn('clock')) { const s = Math.floor((t - started) / 1000); lines.push(`⏱️ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
  if (combo > 1 && t - comboAt < 1600) lines.push(`🔥 x${combo}`); else if (t - comboAt >= 1600) combo = 0;
  const text = lines.join('   ');
  if (info.textContent !== text) info.textContent = text;
}

// ---------- sound ----------
// Games talk straight to the speakers (ctx.destination); send that through a volume knob instead.
let vol = 1;
const knobs = new Map<BaseAudioContext, GainNode>();
const patched = new WeakSet<object>();
function setVolume(v: number) { vol = v; for (const [c, g] of knobs) if (c.state === 'closed') knobs.delete(c); else g.gain.value = v; }
export function hookSound(w: Window & typeof globalThis) {
  const P = w.AudioNode?.prototype;
  if (!P || patched.has(P)) return;
  patched.add(P);
  const real = P.connect as (this: AudioNode, ...a: unknown[]) => unknown;
  P.connect = function (this: AudioNode, to: unknown, ...rest: unknown[]) {
    const c = this.context;
    if (to === c.destination && root && !('startRendering' in c)) {
      let k = knobs.get(c);
      if (!k) { k = c.createGain(); k.gain.value = vol; real.call(k, c.destination); knobs.set(c, k); }
      if (k !== this) { real.call(this, k, ...rest); return to; }
    }
    return real.call(this, to, ...rest);
  } as typeof P.connect;
}
let ac: AudioContext | null = null;
function boop() {
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, f = 200 + Math.random() * 500;
    o.type = pick(['sine', 'triangle', 'square']);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 2.2 : 0.45), t + 0.14);
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2);
  } catch { /* no sound here */ }
}

// ---------- start and stop ----------
const buddyEl = document.createElement('div'), info = document.createElement('div');
buddyEl.className = 'mods-buddy'; info.className = 'mods-info';

/** Turns pointer spots inside a frame into page spots. */
const place = (p: { x: number; y: number; w: Window }) => {
  const f = p.w !== window ? p.w.frameElement?.getBoundingClientRect() : null;
  return { x: p.x + (f?.left ?? 0), y: p.y + (f?.top ?? 0) };
};
function act() { if (modOn('combo')) { combo++; comboAt = prev; } if (modOn('boop')) boop(); if (modOn('shake')) shake = Math.min(22, shake + 10); }

export function startEffects() {
  onMods(look);
  onFrame(draw);
  onPress((p) => { const q = place(p); mx = q.x; my = q.y; if (modOn('confetti')) burst(mx, my); act(); });
  onMove((p) => {
    const q = place(p); mx = q.x; my = q.y;
    if (modOn('trail')) bit({ x: mx, y: my, vx: (Math.random() - 0.5) * 50, vy: 20, life: 0.7, max: 0.7, size: 5 + Math.random() * 6, color: pick(COLORS), kind: 'spark' });
  });
  onKey(act);
}

export function effectsFor(el: HTMLElement, frame: () => Document | null) {
  root = el;
  frameDoc = frame;
  layer = document.createElement('div');
  layer.className = 'mods-layer';
  layer.setAttribute('aria-hidden', 'true');
  cv = document.createElement('canvas');
  cv.dataset.mods = '1';
  ctx = cv.getContext('2d')!;
  W = H = 0;
  layer.append(cv, buddyEl, info);
  document.body.appendChild(layer);
  mx = innerWidth / 2; my = innerHeight / 2;
  buddyEl.innerHTML = '';
  started = performance.now(); prev = 0; tooSlow = false; fps = 60; boost = rush = 1; bits = [];
  look();
}
export function endEffects() {
  layer?.remove(); copy?.remove();
  layer = root = copy = null;
  boost = rush = 1;
  setSpeed(1);
  setVolume(1);
}
