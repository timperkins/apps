// Emberwake's world: the ground's height everywhere, the solid things (houses, the Last Wall, ruined towers) you
// can stand on and climb, where everything is (Ember Lamps and Gloom Hearts too), and how a Lightbearer moves (walk, sprint, climb, glide, swim).
// No DOM, so the host's sim and the headless check use the same shapes as the picture.

import { PLAIN, type Moves } from './skills';

export const SIZE = 250; // the world goes from -SIZE to SIZE on x and z
export const WATER = -1.6;

// ---------- noise ----------
function hash(x: number, z: number) {
  let h = (x * 374761393 + z * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number) {
  return vnoise(x / 60, z / 60) * 0.55 + vnoise(x / 26 + 7, z / 26 + 3) * 0.3 + vnoise(x / 9 + 1, z / 9 + 9) * 0.15;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- the places ----------
export const VILLAGE = { x: 0, z: 150, r: 52, y: 4 };
export const HEARTH = { x: 0, z: 150 };
export const WALL = { z0: 76, z1: 81, x: 104, gate: 5, top: 13, base: 4 };
export const SHRINES = [
  { x: -152, z: -18 }, // Dawn: on top of a ruined tower in the west
  { x: 152, z: -64 }, // Embers: on the eastern mesa
  { x: 0, z: -118 }, // the Hollow: down in a basin, guarded
];
export const SPIRE = { x: 96, z: -6, r: 4.5, top: 52 };
export const MESA = { x: 152, z: -64, r: 22, top: 40 };
export const HOLLOW = { x: 0, z: -118, r: 30, floor: 0.5 };
export const CRATER = { x: 0, z: -212, rim: 40, floor: 7, inner: 28, rimTop: 27 };
export const DAWN_TOWER = { x: -152, z: -18, r: 6.5, top: 34 };
export const LAKE = { x: -92, z: 30, r: 34 };

export const NPCS = [
  { id: 'maren', name: 'Elder Maren', x: 4.5, z: 145, look: 0 },
  { id: 'pip', name: 'Pip', x: 13.5, z: 160, look: 1 },
  { id: 'tula', name: 'Tula', x: 27, z: 143, look: 2 },
  { id: 'bram', name: 'Old Bram', x: 12, z: 87, look: 3 },
];
/** Where the three caught beasts sleep (the same order as BEASTS). */
export const LAIRS = [{ x: -48, z: -40 }, { x: -138, z: -182 }, { x: 180, z: -140 }];
/** Warm air: glide over one and it lifts you up. */
export const UPDRAFTS = [
  { x: 88, z: 0, r: 5, top: 64 },
  { x: 40, z: 112, r: 4.5, top: 30 },
  { x: -120, z: -4, r: 5, top: 48 },
  { x: 0, z: -96, r: 5, top: 30 },
  { x: 120, z: -40, r: 5, top: 50 },
];
// ---------- solids ----------
export interface Solid { kind: 'box' | 'cyl' | 'ramp'; x0: number; x1: number; z0: number; z1: number; top: number; /** ramps: height at z0 and z1 */ y0?: number; y1?: number; r?: number; cx?: number; cz?: number; tag?: string }
export const SOLIDS: Solid[] = [];
const box = (x0: number, x1: number, z0: number, z1: number, top: number, tag?: string) => SOLIDS.push({ kind: 'box', x0, x1, z0, z1, top, tag });
const cyl = (x: number, z: number, r: number, top: number, tag?: string) => SOLIDS.push({ kind: 'cyl', x0: x - r, x1: x + r, z0: z - r, z1: z + r, top, r, cx: x, cz: z, tag });
const ramp = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, tag?: string) => SOLIDS.push({ kind: 'ramp', x0, x1, z0, z1, top: Math.max(y0, y1), y0, y1, tag });

// Emberhollow's houses: [x, z, width, depth, height]
export const HOUSES: [number, number, number, number, number][] = [
  [-26, 134, 8, 7, 5.5], [-38, 152, 7, 8, 5], [24, 166, 8, 7, 5.5], [34, 150, 7, 7, 5], [-14, 184, 9, 7, 6], [16, 188, 7, 7, 5],
  [-36, 182, 7, 7, 5], [38, 178, 7, 6, 4.5], [-22, 118, 7, 6, 5], [26, 120, 7, 6, 5],
];
for (const [x, z, w, d, h] of HOUSES) box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, VILLAGE.y + h, 'house');
// the Last Wall, with a gate in the middle and towers
box(-WALL.x, -WALL.gate, WALL.z0, WALL.z1, WALL.top, 'wall');
box(WALL.gate, WALL.x, WALL.z0, WALL.z1, WALL.top, 'wall');
for (const x of [-WALL.x, -64, -36, 36, 64, WALL.x]) box(x - 3, x + 3, WALL.z0 - 1, WALL.z1 + 1, WALL.top + 3, 'tower');
box(-WALL.gate - 3, -WALL.gate, WALL.z0 - 1.5, WALL.z1 + 1.5, WALL.top + 5, 'gatetower');
box(WALL.gate, WALL.gate + 3, WALL.z0 - 1.5, WALL.z1 + 1.5, WALL.top + 5, 'gatetower');
// stairs up the inside of the wall
ramp(-92, -86, WALL.z1, WALL.z1 + 16, WALL.top, WALL.base, 'stairs');
ramp(86, 92, WALL.z1, WALL.z1 + 16, WALL.top, WALL.base, 'stairs');
ramp(-18, -12, WALL.z1, WALL.z1 + 16, WALL.top, WALL.base, 'stairs');
ramp(12, 18, WALL.z1, WALL.z1 + 16, WALL.top, WALL.base, 'stairs');
// the Hearth's stone ring and the shrines' towers
cyl(HEARTH.x, HEARTH.z, 2.2, VILLAGE.y + 0.8, 'hearth');
cyl(DAWN_TOWER.x, DAWN_TOWER.z, DAWN_TOWER.r, DAWN_TOWER.top, 'ruin');
cyl(SPIRE.x, SPIRE.z, SPIRE.r, SPIRE.top, 'spire');
// ruined castles in the old kingdoms: [x, z, w, d, height above ground] boxes and [x, z, r, height] towers
export const RUIN_WALLS: [number, number, number, number, number][] = [
  [-60, 20, 18, 2.5, 7], [-70, 6, 2.5, 16, 9], [-48, 2, 2.5, 12, 5], [60, 30, 14, 2.5, 6], [72, 18, 2.5, 18, 8],
  [-130, -60, 20, 3, 10], [-110, -80, 3, 18, 7], [130, 20, 16, 3, 6], [40, -60, 3, 20, 8], [-40, -70, 16, 3, 9],
  [-30, -160, 18, 3, 8], [34, -150, 3, 16, 9], [-175, 40, 14, 3, 6], [180, -20, 3, 14, 7], [-90, -130, 12, 3, 11],
  [100, -120, 14, 3, 10],
];
export const RUIN_TOWERS: [number, number, number, number][] = [
  [-64, 22, 3.5, 16], [70, 32, 3.2, 14], [-130, -78, 4, 20], [42, -74, 3.8, 22], [-44, -68, 3.5, 15], [-38, -158, 4, 24],
  [36, -164, 3.6, 18], [130, 22, 3.4, 12], [-178, 38, 3.2, 13], [-90, -128, 3.8, 26], [102, -118, 3.8, 21], [-100, 60, 3, 12],
];

// ---------- the terrain ----------
/** The bare ground's height (no houses or walls). */
export function terrain(x: number, z: number): number {
  let h = (fbm(x, z) - 0.45) * 16;
  // big hills in the north, gentle meadows in the south
  h += smooth(60, -120, z) * vnoise(x / 70 + 20, z / 70) * 18;
  // the valley the Last Wall closes: steep ridges on both sides
  const inValley = smooth(-10, 30, z) * smooth(200, 120, z);
  h = lerp(h, h + smooth(96, 140, Math.abs(x)) * 34 + 3, inValley);
  if (z > 30 && z < 200) h = lerp(h, 4 + (fbm(x, z) - 0.5) * 3, inValley * smooth(110, 70, Math.abs(x)));
  // mountains around the edge of the world
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(200, 248, edge) * 60;
  // Emberhollow: flat
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  h = lerp(h, VILLAGE.y, smooth(VILLAGE.r + 22, VILLAGE.r, dv));
  // flat ground at the Wall
  const dw = Math.abs(z - (WALL.z0 + WALL.z1) / 2);
  if (Math.abs(x) < WALL.x + 6) h = lerp(h, WALL.base, smooth(24, 8, dw));
  // the lake
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  h = lerp(h, -6, smooth(LAKE.r, LAKE.r * 0.35, dl));
  // the eastern mesa: a tall table of rock with cliff sides
  const dm = Math.hypot(x - MESA.x, z - MESA.z);
  h = Math.max(h, lerp(h, MESA.top + (vnoise(x / 6, z / 6) - 0.5) * 1.2, smooth(MESA.r + 3, MESA.r - 1, dm)));
  // a chasm between the spire and the mesa (glide across!)
  const chasm = Math.abs((x - 124) * 0.8 + (z + 34) * 0.6);
  if (dm > MESA.r + 2 && Math.hypot(x - 124, z + 34) < 46) h = lerp(h, -4, smooth(16, 5, chasm));
  // the Hollow: a round basin
  const dh = Math.hypot(x - HOLLOW.x, z - HOLLOW.z);
  h = lerp(h, HOLLOW.floor, smooth(HOLLOW.r + 14, HOLLOW.r - 4, dh));
  // Solenne's crater: a ring of rock with a notch in the south side
  const dc = Math.hypot(x - CRATER.x, z - CRATER.z);
  const ang = Math.atan2(x - CRATER.x, z - CRATER.z); // 0 = toward the village (south)
  const notch = smooth(0.32, 0.18, Math.abs(ang));
  const rim = Math.exp(-(((dc - CRATER.rim) / 9) ** 2)) * (CRATER.rimTop - 8) * (1 - notch * 0.85);
  h = lerp(h, CRATER.floor + 8, smooth(CRATER.rim + 26, CRATER.rim + 6, dc)) + rim;
  h = lerp(h, CRATER.floor, smooth(CRATER.inner + 6, CRATER.inner - 6, dc));
  // the lands south of the village end in hills
  return h;
}

// ---------- a coarse grid of solids, so looking up the ground is quick ----------
const CELL = 16;
const grid = new Map<number, number[]>();
const ck = (cx: number, cz: number) => (cx + 64) * 512 + (cz + 64);
SOLIDS.forEach((s, i) => {
  for (let cx = Math.floor(s.x0 / CELL); cx <= Math.floor(s.x1 / CELL); cx++)
    for (let cz = Math.floor(s.z0 / CELL); cz <= Math.floor(s.z1 / CELL); cz++) {
      const k = ck(cx, cz);
      const l = grid.get(k) ?? [];
      l.push(i);
      grid.set(k, l);
    }
});

/** Ruins sit on the ground, so they're added once the terrain function exists. */
function addRuins() {
  for (const [x, z, w, d, h] of RUIN_WALLS) {
    const g = Math.min(terrain(x - w / 2, z - d / 2), terrain(x + w / 2, z + d / 2), terrain(x, z));
    const s: Solid = { kind: 'box', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: g + h, tag: 'ruin' };
    pushSolid(s);
  }
  for (const [x, z, r, h] of RUIN_TOWERS) {
    const g = terrain(x, z);
    pushSolid({ kind: 'cyl', x0: x - r, x1: x + r, z0: z - r, z1: z + r, top: g + h, r, cx: x, cz: z, tag: 'ruin' });
  }
  // the Hollow's broken arches
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, x = HOLLOW.x + Math.sin(a) * 22, z = HOLLOW.z + Math.cos(a) * 22;
    pushSolid({ kind: 'cyl', x0: x - 1.6, x1: x + 1.6, z0: z - 1.6, z1: z + 1.6, top: terrain(x, z) + 9 + (i % 2) * 4, r: 1.6, cx: x, cz: z, tag: 'pillar' });
  }
  // the Moon Chains' stones around the crater's middle
  for (const p of CHAIN_SPOTS) pushSolid({ kind: 'cyl', x0: p.x - 1.8, x1: p.x + 1.8, z0: p.z - 1.8, z1: p.z + 1.8, top: CRATER.floor + 1.2, r: 1.8, cx: p.x, cz: p.z, tag: 'chainstone' });
}
function pushSolid(s: Solid) {
  const i = SOLIDS.push(s) - 1;
  for (let cx = Math.floor(s.x0 / CELL); cx <= Math.floor(s.x1 / CELL); cx++)
    for (let cz = Math.floor(s.z0 / CELL); cz <= Math.floor(s.z1 / CELL); cz++) {
      const k = ck(cx, cz);
      const l = grid.get(k) ?? [];
      l.push(i);
      grid.set(k, l);
    }
}
export const CHAIN_SPOTS = [0, 1, 2, 3].map((i) => {
  const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
  return { x: CRATER.x + Math.sin(a) * 17, z: CRATER.z + Math.cos(a) * 17 };
});
addRuins();

function solidTop(s: Solid, x: number, z: number): number | null {
  if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return null;
  if (s.kind === 'cyl') return Math.hypot(x - s.cx!, z - s.cz!) <= s.r! ? s.top : null;
  if (s.kind === 'ramp') return lerp(s.y0!, s.y1!, (z - s.z0) / (s.z1 - s.z0));
  return s.top;
}

/** The height you'd stand at: the terrain, or the top of a house, wall or tower. */
export function groundAt(x: number, z: number): number {
  let h = terrain(x, z);
  const l = grid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (l) for (const i of l) { const t = solidTop(SOLIDS[i], x, z); if (t !== null && t > h) h = t; }
  return h;
}

/** Is this spot inside the crater (where the dark mist stops you until the shrines are lit)? */
export const inCrater = (x: number, z: number) => Math.hypot(x - CRATER.x, z - CRATER.z) < CRATER.rim + 4;

// ---------- moving a Lightbearer ----------
export const GRAV = 24, JUMP = 8.6, WALK = 6.2, SPRINT = 9.6, SWIM = 3.4, CLIMB = 3.6, GLIDE_SPEED = 11, GLIDE_FALL = 2.3;
export const STAMINA = 100;

export type Mode = 0 | 1 | 2 | 3; // walk/fall, climb, glide, swim
export const M = { walk: 0, climb: 1, glide: 2, swim: 3 } as const;

export interface Body { x: number; y: number; z: number; vy: number; ground: boolean; mode: Mode; stamina: number; rest: number; cdx: number; cdz: number }

export const newBody = (x: number, z: number): Body => ({ x, y: groundAt(x, z), z, vy: 0, ground: true, mode: 0, stamina: STAMINA, rest: 0, cdx: 0, cdz: 1 });

export interface Input { mx: number; mz: number; /** jump pressed this frame */ jump: boolean; /** glide toggle pressed this frame */ glide: boolean; sprint: boolean; yaw: number }

const updraftAt = (x: number, z: number) => UPDRAFTS.find((u) => Math.hypot(x - u.x, z - u.z) < u.r);

/** Moves a body one frame. Returns what happened ('land', 'jump', 'climb', 'glide', 'splash') for sounds. */
export function move(b: Body, inp: Input, dt: number, slow = 1, pk: Moves = PLAIN): string {
  let ev = '';
  const ml = Math.hypot(inp.mx, inp.mz);
  const g0 = groundAt(b.x, b.z);
  const tired = b.stamina <= 0;
  const drain = (n: number) => { b.stamina = Math.max(0, b.stamina - n); b.rest = 0.8; };

  if (b.mode === M.climb) {
    // hang on the wall; push toward it to go up
    const pushing = ml > 0.3 && (inp.mx * b.cdx + inp.mz * b.cdz) > 0.2;
    if (inp.jump && b.stamina > 12) { b.y += 1.7; drain(14); ev = 'jump'; }
    if (pushing) { b.y += CLIMB * pk.climb * dt; drain(8 * pk.climbDrain * dt); } else drain(2.5 * pk.climbDrain * dt);
    const ahead = groundAt(b.x + b.cdx * 0.7, b.z + b.cdz * 0.7);
    if (ahead <= b.y + 0.25) {
      // over the top
      b.x += b.cdx * 0.7; b.z += b.cdz * 0.7; b.y = Math.max(b.y, ahead); b.mode = M.walk; b.ground = true; b.vy = 0; ev = 'land';
    } else if (b.stamina <= 0 || (ml > 0.3 && (inp.mx * b.cdx + inp.mz * b.cdz) < -0.5)) {
      b.mode = M.walk; b.ground = false; b.vy = 0; b.x -= b.cdx * 0.3; b.z -= b.cdz * 0.3;
    }
    if (b.y < g0) b.y = g0;
    return ev;
  }

  const swimming = g0 < WATER - 1.1 && b.y <= WATER - 0.85;
  let speed = (swimming ? SWIM : inp.sprint && ml > 0.3 && !tired && b.ground ? SPRINT * pk.sprint : WALK) * (swimming ? 1 : pk.run) * slow;
  if (inp.sprint && ml > 0.3 && b.ground && !swimming && !tired && pk.sprintDrain) drain(11 * pk.sprintDrain * dt);
  if (swimming) { if (b.mode !== M.swim) ev = 'splash'; b.mode = M.swim; drain(1.5 * dt); }
  else if (b.mode === M.swim) b.mode = M.walk;

  // gliding: slow fall, fast forward
  if (b.mode === M.glide) {
    // the owl's gift: flap (pull back and press jump to fold the glider instead)
    const back = inp.mx * Math.sin(inp.yaw) + inp.mz * Math.cos(inp.yaw) < -0.4;
    const flap = inp.glide && pk.flap && !back && b.stamina > 20;
    if (b.ground || (inp.glide && !flap) || tired) { b.mode = M.walk; }
    else {
      if (flap) { b.vy = 13; drain(20); ev = 'flap'; }
      drain(3.2 * pk.glideDrain * dt);
      const up = updraftAt(b.x, b.z);
      if (up && b.y < up.top) b.vy = Math.min(9, b.vy + 26 * dt);
      else b.vy = Math.max(b.vy - GRAV * dt, -GLIDE_FALL);
      b.y += b.vy * dt;
      const fx = Math.sin(inp.yaw), fz = Math.cos(inp.yaw);
      const gs = GLIDE_SPEED * pk.glide, gx = fx * gs * 0.7 + inp.mx * gs * 0.45, gz = fz * gs * 0.7 + inp.mz * gs * 0.45;
      return horizontal(b, gx * dt * slow, gz * dt * slow, dt, inp, ml, pk) || ev;
    }
  } else if (!b.ground && inp.glide && !tired && b.mode !== M.swim && b.y - g0 > 0.9) {
    b.mode = M.glide; b.vy = Math.max(b.vy, -1); return 'glide';
  }

  if (inp.jump && (b.ground || b.mode === M.swim) && !tired) {
    b.vy = b.mode === M.swim ? 6 : JUMP * pk.jump; b.ground = false; ev = 'jump';
    if (b.mode === M.swim) b.mode = M.walk;
  }
  if (b.mode === M.swim) { b.y = WATER - 0.85; b.vy = 0; }
  else {
    b.vy -= GRAV * dt;
    b.y += b.vy * dt;
  }
  const r = horizontal(b, inp.mx * speed * dt, inp.mz * speed * dt, dt, inp, ml, pk);
  return r || ev;
}

function horizontal(b: Body, dx: number, dz: number, dt: number, inp: Input, ml: number, pk: Moves): string {
  let ev = '';
  const dist = Math.hypot(dx, dz);
  if (dist > 0) {
    const nx = Math.max(-SIZE + 2, Math.min(SIZE - 2, b.x + dx)), nz = Math.max(-SIZE + 2, Math.min(SIZE - 2, b.z + dz));
    const gN = groundAt(nx, nz), rise = gN - b.y;
    if (rise <= 0.55 || rise / dist < 1.25) {
      b.x = nx; b.z = nz;
    } else {
      // try sliding along each axis
      const gx = groundAt(nx, b.z), gz = groundAt(b.x, nz);
      let moved = false;
      if (gx - b.y <= 0.55) { b.x = nx; moved = true; } else if (gz - b.y <= 0.55) { b.z = nz; moved = true; }
      // a wall: climb it
      if (!moved && ml > 0.3 && b.stamina > 4 && b.mode !== M.swim) {
        b.mode = M.climb; b.vy = 0; b.ground = false; b.cdx = dx / dist; b.cdz = dz / dist; ev = 'climb';
      } else if (!moved && b.mode === M.glide && b.stamina > 4) {
        b.mode = M.climb; b.vy = 0; b.ground = false; b.cdx = dx / dist; b.cdz = dz / dist; ev = 'climb';
      }
    }
  }
  const g = groundAt(b.x, b.z);
  if (b.mode === M.swim) return ev;
  if (b.y <= g) {
    if (!b.ground && b.vy < -6) ev = ev || 'land';
    b.y = g; b.vy = 0; b.ground = true;
    if (b.mode === M.glide) b.mode = M.walk;
  } else if (b.ground && b.y - g < 0.7 && b.vy <= 0) {
    b.y = g; b.vy = 0; // walking down a slope
  } else b.ground = false;
  if (b.ground && b.mode === M.walk) {
    b.rest -= dt;
    if (b.rest <= 0) b.stamina = Math.min(pk.stamina, b.stamina + 26 * dt);
  }
  void inp;
  return ev;
}

/** Enemies: walk toward a point, climbing up walls slowly (like the Legion's ladders). */
export function walkToward(p: { x: number; y: number; z: number }, tx: number, tz: number, speed: number, dt: number) {
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return;
  const s = Math.min(d, speed * dt);
  const nx = p.x + (dx / d) * s, nz = p.z + (dz / d) * s;
  const g = groundAt(nx, nz);
  if (g - p.y > 1.2) { p.y += Math.min(g - p.y, 2.2 * dt); return; } // climbing up
  p.x = Math.max(-SIZE + 2, Math.min(SIZE - 2, nx)); p.z = Math.max(-SIZE + 2, Math.min(SIZE - 2, nz));
  p.y = Math.max(groundAt(p.x, p.z), p.y - 9 * dt);
  if (p.y < WATER - 0.9) p.y = Math.max(p.y, WATER - 0.9);
}

/** A spot for a camp or wanderer: [x, z]. Deterministic from n. */
export function wanderSpot(n: number): [number, number] {
  for (let k = 0; k < 20; k++) {
    const x = (hash(n, k) - 0.5) * 2 * (SIZE - 40), z = -SIZE + 40 + hash(k, n + 99) * (SIZE + 40 - 40);
    const g = terrain(x, z);
    if (g > WATER + 0.5 && !inCrater(x, z) && z < 50) return [x, z];
  }
  return [0, 0];
}

// ---------- Ember Lamps and Gloom Hearts ----------
/** Gloom Hearts: big dark crystals that keep the color out around them. The first three guard the shrines. */
export const HEARTS = [
  { x: SHRINES[0].x + 12, z: SHRINES[0].z + 10 },
  { x: SHRINES[1].x - 9, z: SHRINES[1].z + 7 },
  { x: SHRINES[2].x, z: SHRINES[2].z + 9 },
  { x: -58, z: 12 }, { x: 66, z: 24 }, { x: -118, z: -70 }, { x: 104, z: -112 }, { x: -36, z: -150 }, { x: 160, z: 60 },
];
export const SMOTHER_R = 30;

/** Ember Lamps: light one and the color comes back all around it. On a loose grid over the land, plus a few up high. */
export const LAMPS: { x: number; z: number; y: number }[] = (() => {
  const out: { x: number; z: number; y: number }[] = [];
  const ok = (x: number, z: number) => {
    const g = groundAt(x, z), t = terrain(x, z);
    if (g < WATER + 0.6 || g !== t) return false;
    if (Math.abs(terrain(x + 1.5, z) - t) + Math.abs(terrain(x, z + 1.5) - t) > 1.6) return false;
    if (inCrater(x, z) || Math.hypot(x - CRATER.x, z - CRATER.z) < CRATER.rim + 14) return false;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 40) return false;
    if (z > WALL.z0 - 8 && z < WALL.z1 + 8 && Math.abs(x) < WALL.x + 6) return false;
    if (SHRINES.some((s) => Math.hypot(x - s.x, z - s.z) < 16)) return false;
    return !out.some((l) => Math.hypot(l.x - x, l.z - z) < 30);
  };
  for (let gx = -SIZE + 30; gx <= SIZE - 30; gx += 48) for (let gz = -SIZE + 30; gz <= SIZE - 30; gz += 48) {
    for (let k = 0; k < 6; k++) {
      const x = gx + (hash(gx * 3 + k, gz) - 0.5) * 22, z = gz + (hash(gz * 7 + k, gx) - 0.5) * 22;
      if (ok(x, z)) { out.push({ x, z, y: groundAt(x, z) }); break; }
    }
  }
  // a few up high, for climbers and gliders
  out.push({ x: SPIRE.x + 2.6, z: SPIRE.z, y: SPIRE.top });
  for (const [x, z] of [[-90, -128], [-38, -158], [42, -74]] as [number, number][]) out.push({ x, z, y: groundAt(x, z) });
  return out;
})();

// ---------- wind rings ----------
export const RING_R = 3.6;
/** High places a trail of wind rings can start from. */
const PERCHES = [
  { x: SPIRE.x, z: SPIRE.z, y: SPIRE.top }, { x: DAWN_TOWER.x, z: DAWN_TOWER.z, y: DAWN_TOWER.top }, { x: MESA.x - 14, z: MESA.z + 8, y: MESA.top },
  ...RUIN_TOWERS.map(([x, z]) => ({ x, z, y: groundAt(x, z) })),
];
/** A gentle downhill curve of rings you can glide through: [x, y, z, ...]. Empty when no good one is found. */
export function ringTrail(rand: () => number, fromX: number, fromZ: number): number[] {
  const near = [...PERCHES].filter((p) => !inCrater(p.x, p.z)).sort((a, b) => Math.hypot(a.x - fromX, a.z - fromZ) - Math.hypot(b.x - fromX, b.z - fromZ)).slice(0, 7);
  for (let k = 0; k < 40; k++) {
    const p = near[Math.floor(rand() * near.length)];
    let a = rand() * Math.PI * 2, x = p.x, z = p.z, y = p.y + 1.6;
    const bend = (rand() - 0.5) * 0.36, out: number[] = [];
    for (let i = 0; i < 9; i++) {
      const step = i ? 12 : 13;
      x += Math.sin(a) * step; z += Math.cos(a) * step; a += bend;
      y -= i ? 2.5 : 0.8;
      if (Math.abs(x) > SIZE - 20 || Math.abs(z) > SIZE - 20 || inCrater(x, z)) break;
      // room under the ring, and nothing in the way on the way there
      let clear = y - groundAt(x, z) > 2.2;
      for (let s = 1; s < 4 && clear; s++) { const bx = x - Math.sin(a - bend) * step * (s / 4), bz = z - Math.cos(a - bend) * step * (s / 4); if ((i || s < 3) && groundAt(bx, bz) > y + 1) clear = false; }
      if (!clear) break;
      out.push(x, y, z);
    }
    if (out.length >= 15) return out;
  }
  return [];
}
