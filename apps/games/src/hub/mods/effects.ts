// Everything the mods and settings change about how a game looks and sounds: colors, light, glow, pixels, and the
// layer on top with confetti, weather, your buddy and the rest. The layer never takes clicks.
import { characterSvg, getCharacter } from '../character';
import { inMenu, modOn, settings, onMods, withOthers } from './state';
import { getSpeed, isPaused, onFrame, setSpeed } from './clock';
import { isTouch } from './tap';
import { onMove, onPress } from './input';

let root: HTMLElement | null = null;
let layer: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let frameDoc: () => Document | null = () => null;
let W = 0, H = 0, mx = 0, my = 0, warmTill = 0, started = 0, slowFrames = 0, tooSlow = false;
const WARM = 3000;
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
  const pretty = s.quality !== 'basic' && !modOn('smooth') && !tooSlow && (!isTouch() || s.quality === 'ultra'); // phones keep the game's plain picture: it runs smoother
  if (s.bright !== 100) f.push(`brightness(${s.bright / 100})`);
  const sat = (s.color / 100) * (pretty ? 1.12 : 1);
  if (Math.abs(sat - 1) > 0.01) f.push(`saturate(${sat.toFixed(2)})`);
  if (pretty) f.push('contrast(1.04)');
  if (modOn('movie')) f.push('sepia(.85) contrast(1.1)');
  if (modOn('mono')) f.push('grayscale(1) contrast(1.1)');
  if (modOn('neon')) f.push('saturate(2.6) contrast(1.25) brightness(1.1)');
  if (modOn('bright')) f.push('url(#mods-light)');
  if (modOn('colorhelp')) f.push('url(#mods-redgreen)');
  if (modOn('clear')) f.push('contrast(1.18) saturate(1.3)');
  if (modOn('easyeyes')) f.push('sepia(.22) brightness(.86)');
  if (modOn('sunset')) f.push('sepia(.35) saturate(1.5) hue-rotate(-12deg)');
  if (modOn('dream')) f.push('brightness(1.12) contrast(.86) saturate(1.2)');
  if (modOn('comic')) f.push('contrast(1.35) saturate(1.6)');
  root.style.filter = f.join(' ');
  root.classList.toggle('mods-rainbow', modOn('rainbow'));
  for (const c of ['crt', 'comic', 'movie', 'disco', 'crosshair']) layer.classList.toggle(`m-${c}`, modOn(c));
  layer.classList.toggle('m-vignette', pretty);
  layer.classList.toggle('m-sunset', modOn('sunset'));
  buddyEl.hidden = !modOn('buddy');
  if (!buddyEl.hidden && !buddyEl.innerHTML) buddyEl.innerHTML = characterSvg(getCharacter(), { bg: false });
  setVolume(s.volume / 100);
  slowFrames = 0;
  tuneSound();
}

function pickSpeed(t: number) {
  if (withOthers()) return 1; // the same speed for everyone
  const base = modOn('hyper') ? 2 : modOn('fast') ? 1.5 : modOn('slow') ? 0.6 : modOn('snail') ? 0.33 : 1;
  // the easy start: three steps up in 3 seconds (changing the speed restarts the games' timers, so not every frame)
  const ease = modOn('warmup') && t < warmTill ? [0.8, 0.55, 0.3][Math.min(2, Math.floor((warmTill - t) / (WARM / 3)))] : 1;
  return base * ease * boost * (boost < 1 ? 1 : rush);
}

// ---------- glow and pixels: a small copy of the game's picture laid over it ----------
let copy: HTMLCanvasElement | null = null, copyCtx: CanvasRenderingContext2D | null = null, n = 0;
function overlay() {
  const pixels = modOn('retro'), glow = !tooSlow && !modOn('smooth') && (settings().quality === 'ultra' || modOn('neon') || modOn('dream'));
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
  if (isPaused()) warmTill = t + WARM;
  else {
    fps += (1 / Math.max(real, 0.004) - fps) * 0.05;
    slowFrames = fps < 26 ? slowFrames + 1 : 0;
    if (slowFrames > 90) { tooSlow = true; look(); } // this device can't keep up: leave the glow out
    const sp = pickSpeed(t);
    if (Math.abs(sp - getSpeed()) > 0.01 || (sp === 1 && getSpeed() !== 1)) setSpeed(sp);
  }
  overlay();
  if (W !== innerWidth || H !== innerHeight) { W = cv.width = innerWidth; H = cv.height = innerHeight; }
  ctx.clearRect(0, 0, W, H);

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
  if (modOn('magnify') && !inMenu()) magnify();
  if (modOn('seesound')) drawSound();
  const lines: string[] = [];
  if (modOn('fps')) lines.push(`📈 ${Math.round(fps)}`);
  if (modOn('clock')) { const s = Math.floor((t - started) / 1000); lines.push(`⏱️ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
  if (modOn('time')) lines.push(`🕒 ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
  const text = lines.join('   ');
  if (info.textContent !== text) info.textContent = text;
}

// ---------- sound ----------
// Games talk straight to the speakers (ctx.destination); send that through a volume knob instead.
let vol = 1;
interface Knob { in: GainNode; vol: GainNode; squash: DynamicsCompressorNode; soft: BiquadFilterNode; ears: [AnalyserNode, AnalyserNode] | null }
const knobs = new Map<BaseAudioContext, Knob>();
const patched = new WeakSet<object>();
let link: ((a: AudioNode, b: AudioNode, out?: number) => void) | null = null;
function setVolume(v: number) { vol = v; for (const [c, k] of knobs) if (c.state === 'closed') knobs.delete(c); else k.vol.gain.value = v * (modOn('loud') ? 1.7 : 1); }
/** Puts the sound helpers between the game and the volume knob. */
function tune(k: Knob) {
  if (!link) return;
  for (const n of [k.in, k.squash, k.soft]) n.disconnect();
  const mid = modOn('loud') ? k.squash : modOn('soft') ? k.soft : null;
  if (mid) { link(k.in, mid); link(mid, k.vol); } else link(k.in, k.vol);
  k.ears = null;
  if (modOn('seesound')) {
    const c = k.in.context, split = c.createChannelSplitter(2), both = c.createGain(), l = c.createAnalyser(), r = c.createAnalyser();
    both.channelCount = 2; both.channelCountMode = 'explicit'; // a sound with one side counts for both
    l.fftSize = r.fftSize = 512;
    link(k.in, both); link(both, split); link(split, l, 0); link(split, r, 1);
    k.ears = [l, r];
  }
}
let tuned = '';
function tuneSound() {
  const now = ['loud', 'soft', 'seesound'].filter(modOn).join();
  if (now === tuned) return;
  tuned = now;
  for (const k of knobs.values()) tune(k);
}
const wave = new Uint8Array(512), heard = [0, 0];
/** See the sounds: the left or right edge glows as loud as that side is. */
function drawSound() {
  for (const side of [0, 1]) {
    let top = 0;
    for (const k of knobs.values()) if (k.ears) { k.ears[side].getByteTimeDomainData(wave); for (const v of wave) top = Math.max(top, Math.abs(v - 128) / 128); }
    heard[side] = Math.max(Math.min(1, top * 3), heard[side] * 0.9);
  }
  const loud = Math.max(heard[0], heard[1]);
  if (loud < 0.04) return;
  for (const side of [0, 1]) {
    const a = heard[side] * (heard[side] < loud * 0.75 ? 0.25 : 1), x = side ? W : 0, w = 34 + 40 * a;
    const g = ctx.createLinearGradient(x, 0, side ? W - w : w, 0);
    g.addColorStop(0, `rgba(255,214,60,${(0.85 * a).toFixed(2)})`); g.addColorStop(1, 'rgba(255,214,60,0)');
    ctx.fillStyle = g; ctx.fillRect(side ? W - w : 0, H * 0.18, w, H * 0.64);
  }
}
export function hookSound(w: Window & typeof globalThis) {
  const P = w.AudioNode?.prototype;
  if (!P || patched.has(P)) return;
  patched.add(P);
  const real = P.connect as (this: AudioNode, ...a: unknown[]) => unknown;
  link ??= (a, b, out) => { if (out === undefined) real.call(a, b); else real.call(a, b, out); };
  P.connect = function (this: AudioNode, to: unknown, ...rest: unknown[]) {
    const c = this.context;
    if (to === c.destination && root && !('startRendering' in c)) {
      let k = knobs.get(c);
      if (!k) {
        k = { in: c.createGain(), vol: c.createGain(), squash: c.createDynamicsCompressor(), soft: c.createBiquadFilter(), ears: null };
        k.squash.threshold.value = -38; k.squash.ratio.value = 6;
        k.soft.type = 'lowpass'; k.soft.frequency.value = 2600;
        real.call(k.vol, c.destination);
        knobs.set(c, k);
        tune(k);
        setVolume(vol);
      }
      real.call(this, k.in, ...rest);
      return to;
    }
    return real.call(this, to, ...rest);
  } as typeof P.connect;
}
// ---------- start and stop ----------
const buddyEl = document.createElement('div'), info = document.createElement('div');
buddyEl.className = 'mods-buddy'; info.className = 'mods-info';

/** Turns pointer spots inside a frame into page spots. */
const place = (p: { x: number; y: number; w: Window }) => {
  const f = p.w !== window ? p.w.frameElement?.getBoundingClientRect() : null;
  return { x: p.x + (f?.left ?? 0), y: p.y + (f?.top ?? 0) };
};

// ---------- light in the dark, and red and green ----------
// Filters the browser runs. The first lifts the dark parts and leaves the bright ones; the second moves what red and
// green share into light and blue, so people who mix them up can tell them apart.
const filters = document.createElement('div');
filters.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
filters.innerHTML = `<svg width="0" height="0"><filter id="mods-light" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map((c) => `<feFunc${c} type="gamma" amplitude="1" exponent=".55"/>`).join('')}</feComponentTransfer></filter>
  <filter id="mods-redgreen" color-interpolation-filters="sRGB"><feColorMatrix values="1 0 0 0 0  -.4375 1.4375 0 0 0  .2625 -.5625 1.3 0 0  0 0 0 1 0"/></filter></svg>`;

/** The magnifier: next to your pointer, or by the crosshair when the mouse is locked. */
function magnify() {
  const doc = frameDoc() ?? document, src = bigCanvas(doc);
  if (!src) return;
  const f = frame0(), r = src.getBoundingClientRect(), locked = !!doc.pointerLockElement;
  const px = locked ? f.x + r.left + r.width / 2 : mx, py = locked ? f.y + r.top + r.height / 2 : my, R = Math.min(78, W * 0.17);
  const u = (px - f.x - r.left) / r.width, v = (py - f.y - r.top) / r.height;
  if (u < 0 || v < 0 || u > 1 || v > 1) return;
  const cx = px + R * 1.7 > W ? px - R * 1.5 : px + R * 1.5, cy = Math.max(R + 6, py - R * 1.5);
  const kx = src.width / r.width, ky = src.height / r.height, half = R / 2;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = '#123'; ctx.fill(); ctx.clip();
  try { ctx.drawImage(src, u * src.width - half * kx, v * src.height - half * ky, R * kx, R * ky, cx - R, cy - R, R * 2, R * 2); } catch { /* a picture we may not read */ }
  ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
}
/** Where the game's own frame sits on the page. */
function frame0() {
  const r = frameDoc()?.defaultView?.frameElement?.getBoundingClientRect();
  return { x: r?.left ?? 0, y: r?.top ?? 0 };
}

/** Run smoother: games ask how sharp the screen is when they start, so this is decided before they do and stays put. */
const sharp = new WeakSet<Window>();
let simple = false;
export const pickSharp = () => { simple = modOn('smooth'); };
export function hookSharp(w: Window & typeof globalThis) {
  if (sharp.has(w)) return;
  sharp.add(w);
  const real = Object.getOwnPropertyDescriptor(w, 'devicePixelRatio')?.get;
  if (real) Object.defineProperty(w, 'devicePixelRatio', { configurable: true, get: () => (simple ? Math.min(1, real.call(w) as number) : (real.call(w) as number)) });
}

export function startEffects() {
  onMods(look);
  onFrame(draw);
  onPress((p) => { const q = place(p); mx = q.x; my = q.y; if (modOn('confetti')) burst(mx, my); });
  onMove((p) => {
    const q = place(p); mx = q.x; my = q.y;
    if (modOn('trail')) bit({ x: mx, y: my, vx: (Math.random() - 0.5) * 50, vy: 20, life: 0.7, max: 0.7, size: 5 + Math.random() * 6, color: pick(COLORS), kind: 'spark' });
  });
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
  layer.append(cv, buddyEl, info, filters);
  document.body.appendChild(layer);
  mx = innerWidth / 2; my = innerHeight / 2;
  buddyEl.innerHTML = '';
  started = performance.now(); prev = 0; warmTill = 0; tooSlow = false; fps = 60; boost = rush = 1; bits = [];
  look();
}
export function endEffects() {
  layer?.remove(); copy?.remove();
  layer = root = copy = null;
  boost = rush = 1;
  simple = false;
  setSpeed(1);
  setVolume(1);
}
