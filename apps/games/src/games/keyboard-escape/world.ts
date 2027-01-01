// Keyboard Escape's course: an endless row of stages made of giant keyboard keys over lava. Every 10 stages are one
// keyboard, and a keyboard ends in a boulder chase to its ESC key. A stage is always the same for everybody, so
// friends can run next to each other without sending the course. No DOM in here.
// `d` is how far along the course something is, `x` is left and right, `y` is up. The tops of the keys are at y = 0.

/** The same numbers on every device (like seeded() in net/together.ts, which needs a browser). */
export function seeded(seed: number, extra = 0) {
  let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(extra + 1, 0xc2b2ae35)) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const HALF = 6, LAVA = -2, PAD = 7, PER = 10;
export type Kind = 'hop' | 'zig' | 'run' | 'stop' | 'crush' | 'spin' | 'sink' | 'slide' | 'spike' | 'bounce';
export type BlockKind = 'space' | 'key' | 'floor' | 'sink' | 'slide' | 'esc' | 'lobby' | 'tramp';
export interface Block { k: BlockKind; x: number; d: number; w: number; l: number; y: number; /** When it was stepped on (sink, tramp). */ hit?: number; amp?: number; per?: number; at?: number }
/** Comes down on the whole width of the floor. */
export interface Crusher { d: number; l: number; per: number; at: number }
export interface Spinner { d: number; r: number; v: number; at: number }
/** Half a row of spikes: side -1 is left, 1 is right. */
export interface Spikes { d: number; l: number; side: -1 | 1; per: number; at: number }
export interface Cap { x: number; y: number; d: number; got?: boolean }
export interface Word { text: string; x: number; d: number; w: number }
export interface Stage {
  n: number; kind: Kind; d0: number; len: number; blocks: Block[]; crush: Crusher[]; spin: Spinner[]; spikes: Spikes[]; caps: Cap[]; words: Word[];
  /** The chase: where it starts and ends. */
  chase?: { from: number; to: number };
}

export const keyboardOf = (n: number) => Math.floor((n - 1) / PER) + 1;
const MIX: Kind[] = ['hop', 'stop', 'zig', 'crush', 'sink', 'spin', 'slide', 'spike', 'bounce'];
const FIRST: Kind[] = ['hop', 'stop', 'run', 'bounce', 'crush', 'run', 'sink', 'spin', 'slide', 'run'];
/** Stages 3, 6 and 10 of every keyboard are chases. The others never come twice in a row. */
export function kindOf(n: number): Kind {
  if (n <= FIRST.length) return FIRST[n - 1];
  const i = ((n - 1) % PER) + 1; if (i === 3 || i === 6 || i === 10) return 'run';
  const kb = keyboardOf(n), rnd = seeded(7001, kb), bag = [...MIX];
  for (let k = bag.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [bag[k], bag[j]] = [bag[j], bag[k]]; }
  return bag[[0, 1, -1, 2, 3, -1, 4, 5, 6][i - 1]];
}

/** Farther away, the boulder is faster (Tim's page). Meters a second. */
export const boulderSpeed = (n: number) => 7 + n * 0.35;
export const HEAD_START = 14;
export const chaseLength = (n: number) => (n % PER === 0 ? 80 : 60);

export function makeStage(n: number, d0: number): Stage {
  const kind = kindOf(n), rnd = seeded(4242, n), k = Math.min(1, n / 60), s: Stage = { n, kind, d0, len: 0, blocks: [], crush: [], spin: [], spikes: [], caps: [], words: [] };
  const say = (text: string, d: number, w = 7, x = 0) => s.words.push({ text, x, d, w }), cap = (x: number, d: number, y = 0) => s.caps.push({ x, d, y: y + 1 });
  s.blocks.push({ k: 'space', x: 0, d: d0 + PAD / 2, w: HALF * 2, l: PAD, y: 0 });
  let d = d0 + PAD;
  const floor = (l: number) => { s.blocks.push({ k: 'floor', x: 0, d: d + l / 2, w: HALF * 2, l, y: 0 }); d += l; };
  if (kind === 'hop' || kind === 'zig') {
    say('JUMP!', d0 + 4.6); const gap = (kind === 'hop' ? 1.9 : 1.6) + k * 0.9; let side = rnd() < 0.5 ? -1 : 1, y = 0;
    for (let i = 0, c = kind === 'hop' ? 5 : 6; i < c; i++) {
      d += gap; const w = kind === 'hop' ? 5.4 - k : 4.4 - k * 0.6, x = kind === 'hop' ? (rnd() - 0.5) * 2 : side * 2; side = -side;
      y = kind === 'hop' ? Math.max(0, Math.min(1, y + (rnd() - 0.4) * 0.8)) : 0;
      s.blocks.push({ k: 'key', x, d: d + 1.8, w, l: 3.6, y }); if (i % 2) cap(x, d + 1.8, y); d += 3.6;
    }
    d += gap;
  } else if (kind === 'run') {
    const from = d, l = chaseLength(n); s.chase = { from, to: d + l };
    for (let r = 0; r < l / 20 - 0.5; r++) for (const x of [-4, 0, 4]) say('RUN', d + 8 + r * 20, 3.4, x);
    for (let i = 0; i < 4; i++) cap((Math.floor(rnd() * 3) - 1) * 4, d + 12 + i * 12);
    floor(l); d += 2;
    if (n % PER === 0) { s.blocks.push({ k: 'esc', x: 0, d: d + 5, w: 11, l: 10, y: 0 }); d += 12; }
  } else if (kind === 'stop') {
    // the drawing on Tim's page: lava, a thin safe key with you on it, lava
    say('STOP!', d0 + 4.6);
    for (let i = 0; i < 5; i++) { d += 2.6 + k * 0.5; const l = 2.3 - k * 0.4; s.blocks.push({ k: 'key', x: 0, d: d + l / 2, w: HALF * 2, l, y: 0 }); if (i % 2) cap((rnd() - 0.5) * 7, d + l / 2); d += l; }
    d += 2.6 + k * 0.5;
  } else if (kind === 'crush') {
    say('WAIT!', d0 + 4.6); const a = d;
    for (let i = 0; i < 3; i++) { s.crush.push({ d: a + 5.5 + i * 8, l: 3.8, per: 3 - k * 0.7, at: rnd() }); cap((rnd() - 0.5) * 7, a + 9.5 + i * 8); }
    floor(28);
  } else if (kind === 'spin') {
    say('JUMP!', d0 + 4.6);
    for (let i = 0; i < 2; i++) { d += 1.5; s.spin.push({ d: d + 6, r: 5.7, v: (rnd() < 0.5 ? -1 : 1) * (1 + k * 0.7), at: rnd() * 6 }); cap(rnd() < 0.5 ? -4 : 4, d + 6); floor(12); }
    d += 1.5;
  } else if (kind === 'sink') {
    say('GO GO GO!', d0 + 4.6, 9); let x = 0;
    for (let i = 0; i < 8; i++) { d += 0.7; x = Math.max(-3, Math.min(3, x + (rnd() - 0.5) * 4)); s.blocks.push({ k: 'sink', x, d: d + 1.7, w: 4.8 - k * 0.6, l: 3.4, y: 0 }); if (i % 3 === 1) cap(x, d + 1.7); d += 3.4; }
    d += 0.7;
  } else if (kind === 'bounce') {
    // trampolines: the keys after them are too high for a normal jump, and the second one starts up there
    say('BOUNCE!', d0 + 4.6, 8); const up = 3.1 + k * 0.5, x = (rnd() - 0.5) * 3, put = (kd: BlockKind, at: number, y: number, l: number, gap: number, w = 5.6) => { d += gap; s.blocks.push({ k: kd, x: at, d: d + l / 2, w, l, y }); d += l; };
    put('tramp', 0, 0, 3.8, 0.4); cap(x / 2, d + 0.4, up + 0.8); put('key', x, up, 4, 1.3); put('tramp', x, up, 3.8, 0.4); cap(0, d + 0.4, up * 2 + 0.8); put('key', 0, up * 2, 4.4, 1.3); cap(0, d - 2.2, up * 2); put('key', 0, up, 4, 1.6); d += 1.8;
  } else if (kind === 'slide') {
    say('WAIT!', d0 + 4.6);
    for (let i = 0; i < 4; i++) { d += 1.6; s.blocks.push({ k: 'slide', x: 0, d: d + 1.9, w: 4.6 - k * 0.6, l: 3.8, y: 0, amp: 3, per: 5 - k * 1.5, at: rnd() }); if (i % 2) cap(0, d + 1.9); d += 3.8; }
    d += 1.6;
  } else {
    say('LOOK!', d0 + 4.6); const a = d;
    for (let i = 0; i < 4; i++) { const at = rnd(), per = 3 - k * 0.6; for (const side of [-1, 1] as const) s.spikes.push({ d: a + 4.5 + i * 6, l: 2.6, side, per, at: at + (side > 0 ? 0.5 : 0) }); cap(rnd() < 0.5 ? -3 : 3, a + 7.5 + i * 6); }
    floor(27);
  }
  s.len = d - d0; return s;
}

/** Where stages start, worked out as far as somebody gets. */
const starts = [0, 0];
export function startOf(n: number) { for (let i = starts.length; i <= n; i++) starts.push(starts[i - 1] + makeStage(i - 1, starts[i - 1]).len); return starts[n]; }

const frac = (v: number) => v - Math.floor(v);
export const slideX = (b: Block, t: number) => b.x + (b.amp ? Math.sin((t / b.per! + b.at!) * Math.PI * 2) * b.amp : 0);
/** How high the bottom of a crusher is: up, a little shake, SLAM, and slowly up again. */
export function crushY(c: Crusher, t: number) { const p = frac(t / c.per + c.at); return p < 0.55 ? 5 : p < 0.6 ? 5 * (1 - (p - 0.55) / 0.05) : p < 0.75 ? 0 : 5 * ((p - 0.75) / 0.25); }
export const crushWarn = (c: Crusher, t: number) => { const p = frac(t / c.per + c.at); return p > 0.38 && p < 0.55; };
export const spinAngle = (s: Spinner, t: number) => s.at + s.v * t;
/** 0 is flat, 1 is all the way up. They peek out a little before they come. */
export function spikeUp(s: Spikes, t: number) { const p = frac(t / s.per + s.at); return p < 0.4 ? 0 : p < 0.52 ? 0.15 : p < 0.56 ? 0.15 + (p - 0.52) * 21 : p < 0.94 ? 1 : (1 - p) / 0.06; }
export const SINK = 0.85;
/** How far a sinking key has gone down. */
export const sinkY = (b: Block, t: number) => (b.hit === undefined || t < b.hit ? 0 : t - b.hit < SINK ? -0.12 * ((t - b.hit) / SINK) : -(((t - b.hit - SINK) * 4) ** 2) - 0.12);
