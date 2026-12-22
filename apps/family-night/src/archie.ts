// Archie, the toddler who turns the wheel by hand. sprite.ts draws the pixels; this file is the motion: `wheelAt(t)` is how
// far the wheel has moved (degrees) and `archieAt(t)` is Archie's pose, both from seconds since the
// button was pushed. Archie's hands follow the peg they're holding, so the two always agree.

import { pixels, pixelSvg } from './sprite';

export interface Pt {
  x: number;
  y: number;
}
export type Mood = 'calm' | 'strain' | 'tired' | 'proud';
export interface Pose {
  hip: Pt;
  neck: Pt;
  handL: Pt;
  handR: Pt;
  footL: Pt;
  footR: Pt;
  /** 0 is rested, 1 is bright red. */
  effort: number;
  mood: Mood;
  says: string;
}

export const HUB: Pt = { x: 530, y: 440 };
export const RIM = 390;
export const PEG = 436;
export const PEGS = 15;
/** Where a peg sits when Archie grabs it, in degrees. Three pulls of one peg each make a turn. */
export const GRAB = 172;
export const TURN = 72;
const PULL = TURN / 3;
export const CRATE_TOP = 745;
export const DURATION = 13;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v: number) => ((v = clamp(v)), v * v * (3 - 2 * v));
/** 0 to 1 as t goes from a to b. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixPt = (a: Pt, b: Pt, k: number): Pt => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) });
/** Rises from 0, holds, and returns to 0. */
const bump = (t: number, a: number, b: number, soft = 0.25) => ease((t - a) / soft) * ease((b - t) / soft);

const H1 = [1.6, 4] as const;
const H2 = [5.8, 7.9] as const;
const H3 = [9.4, 11.7] as const;

export function wheelAt(t: number): number {
  // First pull: it budges, slides back, then finally goes.
  if (t < H1[0]) return 0;
  if (t < H1[1]) {
    const budge = 5 * bump(t, 1.8, 2.9, 0.45);
    return budge + PULL * ease(span(t, 2.9, 3.8));
  }
  // Second pull: hanging off the peg, it sinks in three jerks.
  if (t < H2[0]) return PULL;
  if (t < H2[1]) {
    const k = span(t, H2[0] + 0.3, H2[1] - 0.1) * 3;
    return PULL + (PULL / 3) * (Math.floor(k) + ease(((k % 1) - 0.25) / 0.6));
  }
  // Third pull: a painful creep, then it gives way and clunks into place.
  if (t < H3[0]) return PULL * 2;
  if (t < 10.8) return PULL * 2 + 8 * span(t, 9.7, 10.8);
  if (t < 11.25) return mix(PULL * 2 + 8, TURN, ease(span(t, 10.8, 11.25)));
  if (t < H3[1]) return TURN - 1.6 * Math.sin(((t - 11.25) / 0.45) * Math.PI * 2) * (1 - span(t, 11.25, 11.7));
  return TURN;
}

export function pegPoint(deg: number, r = PEG): Pt {
  const a = (deg * Math.PI) / 180;
  return { x: HUB.x + r * Math.cos(a), y: HUB.y + r * Math.sin(a) };
}

const STAND: Pose = {
  hip: { x: 50, y: CRATE_TOP - 56 },
  neck: { x: 50, y: CRATE_TOP - 112 },
  handL: { x: 4, y: CRATE_TOP - 50 },
  handR: { x: 98, y: CRATE_TOP - 50 },
  footL: { x: 26, y: CRATE_TOP },
  footR: { x: 72, y: CRATE_TOP },
  effort: 0,
  mood: 'calm',
  says: '',
};

export function resting(t: number): Pose {
  const breathe = Math.sin(t * 2) * 3;
  return { ...STAND, neck: { ...STAND.neck, y: STAND.neck.y + breathe }, handL: { ...STAND.handL, y: STAND.handL.y + breathe }, handR: { ...STAND.handR, y: STAND.handR.y + breathe } };
}

/** Flopped on the edge of the crate, feet swinging, clapping for a job well done. */
export function finished(t: number): Pose {
  const puff = Math.sin(t * 5) * 3;
  const clap = Math.abs(Math.sin(t * 7)) * 17;
  return {
    hip: { x: 82, y: CRATE_TOP - 12 },
    neck: { x: 74, y: CRATE_TOP - 74 + puff },
    handL: { x: 80 - clap, y: CRATE_TOP - 42 },
    handR: { x: 92 + clap, y: CRATE_TOP - 42 },
    footL: { x: 104, y: CRATE_TOP + 50 + Math.sin(t * 2.2) * 6 },
    footR: { x: 132, y: CRATE_TOP + 48 - Math.sin(t * 2.2) * 6 },
    effort: 0.3,
    mood: 'proud',
    says: 'Ta-da!',
  };
}

function rubHands(t: number): Pose {
  const rub = Math.sin(t * 22) * 9;
  return { ...STAND, handL: { x: 48, y: CRATE_TOP - 74 + rub }, handR: { x: 62, y: CRATE_TOP - 74 - rub }, says: t > 0.3 ? 'Okay…' : '' };
}

/** Pulling on a peg: tiptoe when it's high, deep squat and leaning back when it's low. */
function pull(t: number, start: number, from: number, effort: number, shake: number, says: string): Pose {
  const moved = wheelAt(t) - from;
  const k = clamp(moved / PULL);
  const p = pegPoint(GRAB - moved);
  const s = Math.sin(t * 55) * shake * ease((t - start) / 0.3);
  return {
    hip: { x: mix(52, 58, k) + s * 0.4, y: mix(CRATE_TOP - 60, CRATE_TOP - 38, k) },
    neck: { x: mix(46, 30, k) + s, y: mix(CRATE_TOP - 120, CRATE_TOP - 92, k) },
    handL: { x: p.x - 8, y: p.y + 8 },
    handR: { x: p.x + 6, y: p.y - 2 },
    footL: { x: 28, y: CRATE_TOP },
    footR: { x: 78, y: CRATE_TOP },
    effort,
    mood: 'strain',
    says,
  };
}

/** Hanging off the peg with both feet in the air. */
function hang(t: number): Pose {
  const base = pull(t, H2[0], PULL, 0.75, 1.5, t > 6.3 ? 'Come… ON!' : '');
  const k = clamp((wheelAt(t) - PULL) / PULL);
  const up = ease((t - H2[0]) / 0.3) * (1 - ease((k - 0.72) / 0.28));
  const kick = Math.sin((t - H2[0]) * 15) * 16;
  return {
    ...base,
    footL: { x: mix(base.footL.x, 34 + kick, up), y: mix(CRATE_TOP, CRATE_TOP - 14 - Math.abs(kick) * 0.6, up) },
    footR: { x: mix(base.footR.x, 70 + kick, up), y: mix(CRATE_TOP, CRATE_TOP - 20 + Math.abs(kick) * 0.4, up) },
  };
}

function wipeBrow(t: number): Pose {
  const w = Math.sin(t * 9) * 13;
  return { ...STAND, neck: { x: 46, y: CRATE_TOP - 108 }, handL: { x: 4, y: CRATE_TOP - 50 }, handR: { x: 62 + w, y: CRATE_TOP - 172 }, effort: 0.45, mood: 'tired', says: 'Phew.' };
}

function handsOnKnees(t: number): Pose {
  const puff = Math.sin(t * 11) * 5;
  return {
    ...STAND,
    hip: { x: 36, y: CRATE_TOP - 46 },
    neck: { x: 64, y: CRATE_TOP - 90 + puff },
    handL: { x: 36, y: CRATE_TOP - 24 },
    handR: { x: 80, y: CRATE_TOP - 26 },
    effort: 0.6,
    mood: 'tired',
    says: 'So… heavy…',
  };
}

const PHASES: { from: number; blend: number; pose: (t: number) => Pose }[] = [
  { from: -Infinity, blend: 0, pose: resting },
  { from: 0, blend: 0.3, pose: rubHands },
  { from: 1.2, blend: 0.4, pose: (t) => pull(t, H1[0], 0, mix(0.1, 0.6, span(t, 1.6, 3.4)), t > 1.8 && t < 3 ? 3 : 1, t > 1.9 ? 'Hnnngh!' : '') },
  { from: H1[1], blend: 0.4, pose: wipeBrow },
  { from: 5.4, blend: 0.4, pose: hang },
  { from: H2[1], blend: 0.45, pose: handsOnKnees },
  { from: 9, blend: 0.4, pose: (t) => pull(t, H3[0], PULL * 2, mix(0.7, 1, span(t, 9.4, 10.6)), t < 11.2 ? 3.5 : 0, t > 9.7 ? 'GRRRAAAH!' : '') },
  { from: H3[1], blend: 0.6, pose: finished },
];

export function archieAt(t: number): Pose {
  let i = PHASES.length - 1;
  while (PHASES[i].from > t) i--;
  const { from, blend, pose } = PHASES[i];
  const now = pose(t);
  const k = i ? ease((t - from) / blend) : 1;
  if (k >= 1) return now;
  const was = PHASES[i - 1].pose(from);
  const out = { ...now, effort: mix(was.effort, now.effort, k) };
  for (const key of ['hip', 'neck', 'handL', 'handR', 'footL', 'footR'] as const) out[key] = mixPt(was[key], now[key], k);
  return out;
}

/** The elbow or knee between `a` and `b`, for two bones of length `bone`, bending to one side. */
function joint(a: Pt, b: Pt, bone: number, side: number): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const h = Math.sqrt(Math.max(0, bone * bone - (d / 2) ** 2));
  return { x: a.x + dx / 2 - (dy / d) * h * side, y: a.y + dy / 2 + (dx / d) * h * side };
}

export const ARCHIE_SVG = `<g class="archie"><g class="pixels" shape-rendering="crispEdges"/><g class="sweat"/><text class="says" text-anchor="middle"/></g>`;

// Toddler arms and legs are short and round, so they only straighten out to full length for a big reach.
const arm = (a: Pt, b: Pt) => Math.min(72, Math.max(30, Math.hypot(a.x - b.x, a.y - b.y) * 0.56));
const leg = (a: Pt, b: Pt) => Math.max(10, Math.hypot(a.x - b.x, a.y - b.y) * 0.53);

/** Draws a pose into the elements made from ARCHIE_SVG. */
export function drawArchie(el: SVGGElement, p: Pose, t: number): void {
  const shoulderL = { x: p.neck.x - 20, y: p.neck.y + 14 };
  const shoulderR = { x: p.neck.x + 24, y: p.neck.y + 14 };
  const grid = pixels(
    p,
    [joint(shoulderL, p.handL, arm(shoulderL, p.handL), 1), joint(shoulderR, p.handR, arm(shoulderR, p.handR), p.mood === 'tired' && p.handR.y < shoulderR.y ? 1 : -1)],
    [joint(p.hip, p.footL, leg(p.hip, p.footL), -1), joint(p.hip, p.footR, leg(p.hip, p.footR), -1)],
    [shoulderL, shoulderR],
    t,
  );
  el.querySelector('.pixels')!.innerHTML = pixelSvg(grid, p.effort);
  // Square sweat drops, flying off while the work is hard.
  el.querySelector('.sweat')!.innerHTML =
    p.effort < 0.35
      ? ''
      : [0, 1, 2, 3]
          .map((i) => {
            const k = (t * 1.3 + i * 0.27) % 1;
            const dir = i % 2 ? 1 : -1;
            const x = Math.round((p.neck.x + dir * (62 + k * 24)) / 6) * 6;
            const y = Math.round((p.neck.y - 80 - Math.sin(k * Math.PI) * 24 + k * 54) / 6) * 6;
            return `<path d="M${x} ${y}h6v6h6v12h-12z" opacity="${((1 - k ** 4) * Math.min(1, p.effort * 1.8)).toFixed(2)}"/>`;
          })
          .join('');
  const says = el.querySelector('.says')!;
  if (says.textContent !== p.says) says.textContent = p.says;
  says.setAttribute('x', '30');
  says.setAttribute('y', String(p.mood === 'proud' ? 530 : 466));
}
