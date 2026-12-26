// Puttpocalypse physics: a ball rolling on a top-down course made of walls, bumpers,
// portals, moving blocks, spinners, boost pads, gravity wells and hazards.
// No DOM in here, so a bot can play every hole in Node to check it can be beaten.

export const R = 7; // ball radius
export const CUP_R = 11;
export const SINK_SPEED = 430; // faster than this and the ball lips out
export const MAX_SHOT = 1100;
export const MIN_SHOT = 50;
export const W = 360; // every hole is drawn in a 360 x 640 world
export const H = 640;

/** What mods and power cards change. The game sets these; everything else leaves them alone. */
export const TUNE = { cup: 1, pull: 0, power: 1, sink: 1, ghost: false };

export type Pt = [number, number];
export type Zone = { x: number; y: number; w: number; h: number } | { cx: number; cy: number; r: number };

export interface Boost { x: number; y: number; w: number; h: number; dir: number } // dir in degrees, 0 = right, 90 = down
export interface Portal { a: Pt; b: Pt }
export interface Mover { x: number; y: number; w: number; h: number; dx: number; dy: number; period: number; phase?: number }
export interface Spinner { x: number; y: number; len: number; speed: number; arms: number }
export interface Well { x: number; y: number; r: number; strength: number } // negative strength pushes away
export interface Bumper { x: number; y: number; r: number }

export interface HoleDef {
  name: string;
  par: number;
  tee: Pt;
  cup: Pt;
  cupMove?: { dx: number; dy: number; period: number };
  bounds: Pt[]; // the course outline (a wall all the way round)
  walls?: Pt[][]; // solid blocks inside the course
  bumpers?: Bumper[];
  sand?: Zone[];
  ice?: Zone[];
  hazard?: Zone[]; // water, lava or space void, depending on the world
  boosts?: Boost[];
  portals?: Portal[];
  movers?: Mover[];
  spinners?: Spinner[];
  wells?: Well[];
}

export type EvType = 'wall' | 'bumper' | 'portal' | 'hazard' | 'sink' | 'lip' | 'boost' | 'out' | 'spin';
export interface Ev { type: EvType; x: number; y: number; power: number; i: number }

export interface Sim {
  def: HoleDef;
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rest: boolean;
  sunk: boolean;
  lastX: number; // where the last shot was hit from (hazards put you back here)
  lastY: number;
  portalLock: number; // portal end the ball just came out of, -1 if none
  boostLock: number;
  segs: number[]; // static wall segments, 4 numbers each
  events: Ev[];
}

export const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export function inZone(z: Zone, x: number, y: number): boolean {
  if ('r' in z) return (x - z.cx) ** 2 + (y - z.cy) ** 2 < z.r * z.r;
  return x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
}

export function inPoly(p: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Where a moving block is at time t, and how fast it is going. */
export function moverAt(m: Mover, t: number) {
  const w = (Math.PI * 2) / m.period;
  const a = w * t + (m.phase ?? 0) * Math.PI * 2;
  const f = 0.5 - 0.5 * Math.cos(a);
  const df = 0.5 * Math.sin(a) * w;
  return { x: m.x + m.dx * f, y: m.y + m.dy * f, vx: m.dx * df, vy: m.dy * df };
}

export function spinAngle(s: Spinner, t: number) {
  return s.speed * t;
}

export function cupAt(def: HoleDef, t: number): Pt {
  const m = def.cupMove;
  if (!m) return def.cup;
  const f = 0.5 - 0.5 * Math.cos((Math.PI * 2 * t) / m.period);
  return [def.cup[0] + m.dx * f, def.cup[1] + m.dy * f];
}

export function portalEnds(def: HoleDef): Pt[] {
  const out: Pt[] = [];
  for (const p of def.portals ?? []) out.push(p.a, p.b);
  return out;
}
export const PORTAL_R = 13;

export function createSim(def: HoleDef): Sim {
  const segs: number[] = [];
  const addPoly = (p: Pt[]) => {
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      segs.push(a[0], a[1], b[0], b[1]);
    }
  };
  addPoly(def.bounds);
  for (const w of def.walls ?? []) addPoly(w);
  return {
    def,
    t: 0,
    x: def.tee[0],
    y: def.tee[1],
    vx: 0,
    vy: 0,
    rest: true,
    sunk: false,
    lastX: def.tee[0],
    lastY: def.tee[1],
    portalLock: -1,
    boostLock: -1,
    segs,
    events: [],
  };
}

/** Hit the ball. angle in radians, power 0..1. */
export function shoot(s: Sim, angle: number, power: number) {
  const sp = MIN_SHOT + (MAX_SHOT - MIN_SHOT) * Math.max(0, Math.min(1, power)) * TUNE.power;
  s.lastX = s.x;
  s.lastY = s.y;
  s.vx = Math.cos(angle) * sp;
  s.vy = Math.sin(angle) * sp;
  s.rest = false;
}

function surface(s: Sim): { c: number; k: number } {
  for (const z of s.def.sand ?? []) if (inZone(z, s.x, s.y)) return { c: 330, k: 2.6 };
  for (const z of s.def.ice ?? []) if (inZone(z, s.x, s.y)) return { c: 14, k: 0.12 };
  return { c: 110, k: 0.6 };
}

/** Pushes the ball out of segment a-b. (svx, svy) is how fast the wall itself moves there. */
function hitSeg(
  s: Sim,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bounce: number,
  svx = 0,
  svy = 0,
): number {
  const ex = bx - ax;
  const ey = by - ay;
  const len2 = ex * ex + ey * ey;
  let u = len2 ? ((s.x - ax) * ex + (s.y - ay) * ey) / len2 : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  const qx = ax + ex * u;
  const qy = ay + ey * u;
  let dx = s.x - qx;
  let dy = s.y - qy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= R * R) return -1;
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    // right on the line: push out along the wall's normal
    const l = Math.sqrt(len2) || 1;
    dx = -ey / l;
    dy = ex / l;
    d = 1;
  } else {
    dx /= d;
    dy /= d;
  }
  s.x = qx + dx * R;
  s.y = qy + dy * R;
  const rvx = s.vx - svx;
  const rvy = s.vy - svy;
  const vn = rvx * dx + rvy * dy;
  if (vn < 0) {
    s.vx -= (1 + bounce) * vn * dx;
    s.vy -= (1 + bounce) * vn * dy;
    return -vn;
  }
  // a moving wall caught up with a ball rolling the same way: give it a nudge
  const wn = svx * dx + svy * dy;
  if (wn > 0 && vn < wn) {
    s.vx += (wn - vn) * dx;
    s.vy += (wn - vn) * dy;
  }
  return 0;
}

function emit(s: Sim, type: EvType, power: number, i = -1) {
  s.events.push({ type, x: s.x, y: s.y, power, i });
}

function collide(s: Sim) {
  const g = s.segs;
  let best = 0;
  for (let i = 0; i < g.length; i += 4) {
    const hit = hitSeg(s, g[i], g[i + 1], g[i + 2], g[i + 3], 0.62);
    if (hit > best) best = hit;
  }
  const def = s.def;
  if (!TUNE.ghost) (def.movers ?? []).forEach((m) => {
    const p = moverAt(m, s.t);
    const x0 = p.x;
    const y0 = p.y;
    const x1 = p.x + m.w;
    const y1 = p.y + m.h;
    for (const [ax, ay, bx, by] of [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0],
    ]) {
      const hit = hitSeg(s, ax, ay, bx, by, 0.7, p.vx, p.vy);
      if (hit > best) best = hit;
    }
  });
  if (!TUNE.ghost) (def.spinners ?? []).forEach((sp, si) => {
    const a0 = spinAngle(sp, s.t);
    for (let k = 0; k < sp.arms; k++) {
      const a = a0 + (k * Math.PI * 2) / sp.arms;
      const bx = sp.x + Math.cos(a) * sp.len;
      const by = sp.y + Math.sin(a) * sp.len;
      // speed of the arm where the ball touches it
      const rx = s.x - sp.x;
      const ry = s.y - sp.y;
      const hit = hitSeg(s, sp.x, sp.y, bx, by, 0.6, -sp.speed * ry, sp.speed * rx);
      if (hit > 60) emit(s, 'spin', hit, si);
    }
  });
  if (best > 40) emit(s, 'wall', best);
  (def.bumpers ?? []).forEach((b, i) => {
    const dx = s.x - b.x;
    const dy = s.y - b.y;
    const rr = b.r + R;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2) || 1;
    const nx = dx / d;
    const ny = dy / d;
    s.x = b.x + nx * rr;
    s.y = b.y + ny * rr;
    const vn = s.vx * nx + s.vy * ny;
    if (vn < 0) {
      // bumpers kick: the ball leaves faster than it came in
      const out = Math.min(900, -vn * 1.15 + 140);
      s.vx += (-vn + out) * nx;
      s.vy += (-vn + out) * ny;
      emit(s, 'bumper', out, i);
    }
  });
}

/** Extra push from boost pads and gravity wells. */
function forces(s: Sim): [number, number, boolean] {
  let ax = 0;
  let ay = 0;
  let boosting = false;
  (s.def.boosts ?? []).forEach((b, i) => {
    if (s.x > b.x && s.x < b.x + b.w && s.y > b.y && s.y < b.y + b.h) {
      const r = (b.dir * Math.PI) / 180;
      ax += Math.cos(r) * 2600;
      ay += Math.sin(r) * 2600;
      boosting = true;
      if (s.boostLock !== i) {
        s.boostLock = i;
        emit(s, 'boost', 1, i);
      }
    }
  });
  if (!boosting) s.boostLock = -1;
  for (const w of s.def.wells ?? []) {
    const dx = w.x - s.x;
    const dy = w.y - s.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < w.r && d > 0.5) {
      const f = (w.strength * (1 - d / w.r) * Math.min(1, d / 10)) / d;
      ax += dx * f;
      ay += dy * f;
    }
  }
  return [ax, ay, boosting];
}

/** Advance the hole by dt seconds (call with small steps, e.g. 1/120). */
export function step(s: Sim, dt: number) {
  s.t += dt;
  if (s.sunk) return;
  const def = s.def;
  const [ax, ay, boosting] = forces(s);
  const { c, k } = surface(s);
  const aMag = Math.hypot(ax, ay);

  if (s.rest && aMag > c) s.rest = false;
  if (!s.rest) {
    s.vx += ax * dt;
    s.vy += ay * dt;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > 0) {
      const drop = (c + k * sp) * dt;
      const ns = Math.max(0, sp - drop);
      s.vx *= ns / sp;
      s.vy *= ns / sp;
    }
  }

  // move in small pieces so fast balls can't jump through thin walls
  const sp = Math.hypot(s.vx, s.vy);
  const n = Math.max(1, Math.ceil((sp * dt) / (R * 0.45)));
  const sub = dt / n;
  for (let i = 0; i < n; i++) {
    s.x += s.vx * sub;
    s.y += s.vy * sub;
    collide(s);
  }
  if (s.rest && (s.vx || s.vy)) s.rest = false; // something bumped it

  // portals
  const ends = portalEnds(def);
  if (s.portalLock >= 0) {
    const e = ends[s.portalLock];
    if (Math.hypot(s.x - e[0], s.y - e[1]) > PORTAL_R + R + 2) s.portalLock = -1;
  } else {
    for (let i = 0; i < ends.length; i++) {
      const e = ends[i];
      if (Math.hypot(s.x - e[0], s.y - e[1]) < PORTAL_R) {
        const j = i ^ 1;
        emit(s, 'portal', 1, i);
        s.x = ends[j][0];
        s.y = ends[j][1];
        s.portalLock = j;
        emit(s, 'portal', 0, j); // power 0 = coming out
        break;
      }
    }
  }

  // the cup
  const [cx, cy] = cupAt(def, s.t);
  const dx = cx - s.x;
  const dy = cy - s.y;
  const d = Math.hypot(dx, dy);
  const speed = Math.hypot(s.vx, s.vy);
  if (TUNE.pull && !s.rest && d < TUNE.pull && d > 1) {
    // the magnet cup
    s.vx += (dx / d) * 900 * dt;
    s.vy += (dy / d) * 900 * dt;
  }
  if (d < CUP_R * TUNE.cup) {
    if (speed < SINK_SPEED * TUNE.sink) {
      s.sunk = true;
      s.x = cx;
      s.y = cy;
      s.vx = s.vy = 0;
      s.rest = true;
      emit(s, 'sink', speed);
      return;
    }
    // too fast: the cup grabs at it and bends it round
    s.vx += (dx / (d || 1)) * 2600 * dt;
    s.vy += (dy / (d || 1)) * 2600 * dt;
    if (d < 3) emit(s, 'lip', speed);
  }

  // hazards
  for (const z of def.hazard ?? []) {
    if (inZone(z, s.x, s.y)) {
      emit(s, 'hazard', 1);
      putBack(s);
      return;
    }
  }
  // escaped the course somehow (squeezed through a wall): put it back for free
  if (!inPoly(def.bounds, s.x, s.y) || (def.walls ?? []).some((w) => inPoly(w, s.x, s.y))) {
    emit(s, 'out', 1);
    putBack(s);
    return;
  }

  if (!s.rest && Math.hypot(s.vx, s.vy) < 5 && aMag <= c && !boosting) {
    s.vx = s.vy = 0;
    s.rest = true;
  }
}

function putBack(s: Sim) {
  s.x = s.lastX;
  s.y = s.lastY;
  s.vx = s.vy = 0;
  s.rest = true;
  s.portalLock = -1;
}
