// Archie, the stick figure who turns the wheel by hand. This file is pure motion: `wheelAt(t)` is how
// far the wheel has moved (degrees) and `archieAt(t)` is Archie's pose, both from seconds since the
// button was pushed. Archie's hands follow the peg they're holding, so the two always agree.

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
export const CRATE_TOP = 805;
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
  hip: { x: 68, y: CRATE_TOP - 97 },
  neck: { x: 68, y: CRATE_TOP - 183 },
  handL: { x: 38, y: CRATE_TOP - 70 },
  handR: { x: 98, y: CRATE_TOP - 70 },
  footL: { x: 46, y: CRATE_TOP },
  footR: { x: 90, y: CRATE_TOP },
  effort: 0,
  mood: 'calm',
  says: '',
};

export function resting(t: number): Pose {
  const breathe = Math.sin(t * 2) * 2;
  return { ...STAND, neck: { x: 68, y: STAND.neck.y + breathe }, handL: { x: 38, y: STAND.handL.y + breathe }, handR: { x: 98, y: STAND.handR.y + breathe } };
}

/** Flopped on the edge of the crate, one arm up in weak triumph. */
export function finished(t: number): Pose {
  const puff = Math.sin(t * 5) * 4;
  return {
    hip: { x: 112, y: CRATE_TOP - 6 },
    neck: { x: 98, y: CRATE_TOP - 88 + puff },
    handL: { x: 26, y: CRATE_TOP - 136 + puff / 2 },
    handR: { x: 126, y: CRATE_TOP - 6 },
    footL: { x: 146, y: CRATE_TOP + 78 + Math.sin(t * 2.2) * 5 },
    footR: { x: 160, y: CRATE_TOP + 74 - Math.sin(t * 2.2) * 5 },
    effort: 0.55,
    mood: 'proud',
    says: 'Ta-da…',
  };
}

function rubHands(t: number): Pose {
  const rub = Math.sin(t * 22) * 9;
  return { ...STAND, handL: { x: 84, y: 690 + rub }, handR: { x: 94, y: 690 - rub }, says: t > 0.3 ? 'Okay…' : '' };
}

/** Pulling on a peg: tiptoe when it's high, deep squat and leaning back when it's low. */
function pull(t: number, start: number, from: number, effort: number, shake: number, says: string): Pose {
  const moved = wheelAt(t) - from;
  const k = clamp(moved / PULL);
  const p = pegPoint(GRAB - moved);
  const s = Math.sin(t * 55) * shake * ease((t - start) / 0.3);
  return {
    hip: { x: mix(78, 86, k) + s * 0.4, y: mix(CRATE_TOP - 93, CRATE_TOP - 50, k) },
    neck: { x: mix(84, 58, k) + s, y: mix(CRATE_TOP - 180, CRATE_TOP - 128, k) },
    handL: { x: p.x - 5, y: p.y + 6 },
    handR: { x: p.x + 7, y: p.y - 4 },
    footL: { x: 46, y: CRATE_TOP },
    footR: { x: 104, y: CRATE_TOP },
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
    footL: { x: mix(base.footL.x, 52 + kick, up), y: mix(CRATE_TOP, CRATE_TOP - 22 - Math.abs(kick) * 0.6, up) },
    footR: { x: mix(base.footR.x, 98 + kick, up), y: mix(CRATE_TOP, CRATE_TOP - 26 + Math.abs(kick) * 0.4, up) },
  };
}

function wipeBrow(t: number): Pose {
  const w = Math.sin(t * 9) * 13;
  return { ...STAND, neck: { x: 64, y: 636 }, handL: { x: 34, y: 742 }, handR: { x: 72 + w, y: 566 }, effort: 0.45, mood: 'tired', says: 'Phew.' };
}

function handsOnKnees(t: number): Pose {
  const puff = Math.sin(t * 11) * 6;
  return {
    ...STAND,
    hip: { x: 54, y: CRATE_TOP - 84 },
    neck: { x: 96, y: CRATE_TOP - 146 + puff },
    handL: { x: 62, y: CRATE_TOP - 48 },
    handR: { x: 104, y: CRATE_TOP - 48 },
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

const MOUTH: Record<Mood, string> = {
  calm: 'M-8 12q9 8 18 0',
  strain: 'M-9 10h20v9h-20zM-2 10v9M5 10v9',
  tired: 'M-4 13a6 7 0 1 0 12 0a6 7 0 1 0-12 0',
  proud: 'M-10 9q11 15 22 0z',
};

export const ARCHIE_SVG = `<g class="archie">
  <path class="limbs"/>
  <g class="head">
    <circle r="33" class="skin"/>
    <path class="band" d="M-31-13q31-13 62 0l1 9q-32-12-64 0z"/>
    <path class="hair" d="M-10-32q-4-10-14-12M0-33q0-11-5-17M10-32q3-9 11-12"/>
    <g class="eyes"></g><path class="mouth"/>
  </g>
  <g class="sweat"></g>
  <text class="says" text-anchor="middle"/>
</g>`;

/** Draws a pose into the elements made from ARCHIE_SVG. */
export function drawArchie(el: SVGGElement, p: Pose, t: number): void {
  const at = (q: Pt) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  const limb = (a: Pt, b: Pt, bone: number, side: number) => `M${at(a)}L${at(joint(a, b, bone, side))}L${at(b)}`;
  const shoulder = { x: mix(p.neck.x, p.hip.x, 0.14), y: mix(p.neck.y, p.hip.y, 0.14) };
  const toe = (f: Pt) => `M${at(f)}l13 0`;
  el.querySelector('.limbs')!.setAttribute(
    'd',
    `M${at(p.neck)}L${at(p.hip)}` +
      limb(shoulder, p.handL, 70, p.mood === 'proud' ? -1 : 1) +
      limb(shoulder, p.handR, 70, -1) +
      limb(p.hip, p.footL, 50, -1) + toe(p.footL) +
      limb(p.hip, p.footR, 50, -1) + toe(p.footR),
  );
  const tilt = clamp((p.neck.x - p.hip.x) * 0.5, -22, 22);
  const head = el.querySelector<SVGGElement>('.head')!;
  head.setAttribute('transform', `translate(${(p.neck.x + tilt * 0.5).toFixed(1)} ${(p.neck.y - 31).toFixed(1)}) rotate(${tilt.toFixed(1)})`);
  const e = p.effort;
  head.querySelector('.skin')!.setAttribute('fill', `rgb(255 ${Math.round(255 - 135 * e)} ${Math.round(255 - 150 * e)})`);
  if (el.dataset.mood !== p.mood) {
    el.dataset.mood = p.mood;
    head.querySelector('.mouth')!.setAttribute('d', MOUTH[p.mood]);
    head.querySelector('.eyes')!.innerHTML =
      p.mood === 'strain'
        ? '<path d="M-16-3l10 5-10 5M20-3L10 2l10 5"/>'
        : p.mood === 'tired'
          ? '<path d="M-16 3h11M9 3h11"/>'
          : '<circle cx="-9" cy="2" r="3.6"/><circle cx="13" cy="2" r="3.6"/>';
  }
  const sweat = el.querySelector('.sweat')!;
  sweat.innerHTML =
    e < 0.35
      ? ''
      : [0, 1, 2, 3]
          .map((i) => {
            const k = (t * 1.3 + i * 0.27) % 1;
            const dir = i % 2 ? 1 : -1;
            const x = p.neck.x + dir * (32 + k * 26);
            const y = p.neck.y - 52 - Math.sin(k * Math.PI) * 24 + k * 44;
            return `<path d="M${x} ${y - 9}q8 11 0 14q-8-3 0-14z" opacity="${((1 - k) * Math.min(1, e * 1.4)).toFixed(2)}"/>`;
          })
          .join('');
  const says = el.querySelector('.says')!;
  if (says.textContent !== p.says) says.textContent = p.says;
  says.setAttribute('x', '34');
  says.setAttribute('y', String(p.mood === 'proud' ? p.neck.y - 96 : 470));
}
