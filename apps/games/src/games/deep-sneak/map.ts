// Deep Sneak's submarine, "The Barnacle": rooms, furniture, task stations, hatches and the movement and
// line-of-sight helpers. Positions are in tiles; a tile's centre is (x + 0.5, y + 0.5). The stern (engine) is
// on the left and the bow (bridge) on the right.

export const OUT = 0, FLOOR = 1, WALL = 2, FURN = 3, MACH = 4, TANK = 5;

/** Solid things you walk around. */
export const isSolid = (t: number) => t !== FLOOR;
/** Things you can't see past. Tables, bunks and the fish tank's glass are low or clear, so you see over them. */
export const isOpaque = (t: number) => t === WALL || t === MACH || t === OUT;

export interface Room {
  name: string;
  floor: string;
  /** Middle of the room, as distance from the hub's centre and angle (radians, 0 = east, clockwise). */
  r: number;
  a: number;
  /** Where the name is painted on the floor. */
  lx: number;
  ly: number;
}

// Tim: "make the map like a donut where you can't see the whole map. Really big, but not too big."
// The sub is a ring: an inner ring of 4 rooms and an outer ring of 6, with one long hallway looping between
// them, all around a hole of open ocean in the middle. Walking all the way round the hallway takes about 30 s.
export const SIZE = 64;
export const C = SIZE / 2;
const IN0 = 10, IN1 = 15.6, HALL0 = 17.2, HALL1 = 20.4, OUT0 = 22, OUT1 = 29.6;
const deg = (d: number) => (d * Math.PI) / 180;

function room(name: string, floor: string, r: number, aDeg: number): Room {
  const a = deg(aDeg);
  return { name, floor, r, a, lx: C + Math.cos(a) * r, ly: C + Math.sin(a) * r };
}

/** Outer rooms are 60° wedges, inner rooms 90° wedges. */
export const ROOMS: Room[] = [
  room('Bridge', '#4a5a73', 25.5, 0),
  room('Quarters', '#5e566e', 25.5, 60),
  room('Ballast', '#4c5d6e', 25.5, 120),
  room('Boiler', '#66524a', 25.5, 180),
  room('Engine Room', '#4d5868', 25.5, 240),
  room('Torpedo Bay', '#55606a', 25.5, 300),
  room('Aquarium', '#3d6470', 13, 45),
  room('Galley', '#6b5d4f', 13, 135),
  room('Med Bay', '#5d7378', 13, 225),
  room('Sonar', '#3f5a66', 13, 315),
  { name: 'Hallway', floor: '#596270', r: 18.8, a: 0, lx: C, ly: C },
];
export const HALLWAY = 10;
const OUTER = [0, 1, 2, 3, 4, 5], INNER = [6, 7, 8, 9];
const BRIDGE = 0, QUARTERS = 1, BALLAST = 2, BOILER = 3, ENGINE = 4, TORPEDO = 5, AQUARIUM = 6, GALLEY = 7, MEDBAY = 8, SONAR = 9;

export type TaskKind = 'wires' | 'hold' | 'tap' | 'order' | 'code' | 'timing';
export interface TaskDef { id: number; name: string; kind: TaskKind; x: number; y: number; icon: string; }
export interface Hatch { x: number; y: number; group: number; }

export interface GameMap {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** Room index for each tile, -1 outside. */
  room: Int8Array;
  /** Open tiles (for bots to wander to). */
  open: number[];
}

/** Angle difference, -π to π. */
const angDiff = (a: number, b: number) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

function build(): GameMap {
  const w = SIZE, h = SIZE;
  const tiles = new Uint8Array(w * h);
  const roomOf = new Int8Array(w * h).fill(-1);
  const polar = (x: number, y: number) => ({ r: Math.hypot(x + 0.5 - C, y + 0.5 - C), a: Math.atan2(y + 0.5 - C, x + 0.5 - C) });
  // rooms and the hallway; a wall is left wherever two wedges meet
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const { r, a } = polar(x, y);
    let id = -1;
    if (r >= HALL0 && r < HALL1) id = HALLWAY;
    else if (r >= IN0 && r < IN1) {
      for (const i of INNER) if (Math.abs(angDiff(a, ROOMS[i].a)) * r < (Math.PI / 4) * r - 0.9) id = i;
    } else if (r >= OUT0 && r < OUT1) {
      for (const i of OUTER) if (Math.abs(angDiff(a, ROOMS[i].a)) * r < (Math.PI / 6) * r - 0.9) id = i;
    }
    if (id >= 0) { tiles[y * w + x] = FLOOR; roomOf[y * w + x] = id; }
  }
  // doors: a gap through the wall between each room and the hallway, and some shortcuts between rooms
  const carve = (aDeg: number, r0: number, r1: number, half: number, id: number) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const { r, a } = polar(x, y);
      if (r < r0 || r >= r1 || Math.abs(angDiff(a, deg(aDeg))) * r > half) continue;
      if (tiles[y * w + x] !== FLOOR) { tiles[y * w + x] = FLOOR; roomOf[y * w + x] = id; }
    }
  };
  for (const i of OUTER) carve((ROOMS[i].a * 180) / Math.PI, HALL1 - 0.5, OUT0 + 0.5, 1.1, HALLWAY);
  for (const i of INNER) carve((ROOMS[i].a * 180) / Math.PI, IN1 - 0.5, HALL0 + 0.5, 1.1, HALLWAY);
  // shortcuts through the side walls: Bridge-Quarters, Ballast-Boiler, Engine-Torpedo, Galley-Med Bay
  for (const [aDeg, rr, id] of [[30, 25.5, QUARTERS], [150, 25.5, BOILER], [270, 25.5, TORPEDO], [180, 13, GALLEY]] as const) carve(aDeg, rr - 1.1, rr + 1.1, 1.2, id);
  // walls: anything touching a floor tile
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (tiles[y * w + x] !== OUT) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && tiles[yy * w + xx] === FLOOR) { near = true; break; }
    }
    if (near) tiles[y * w + x] = WALL;
  }
  return { w, h, tiles, room: roomOf, open: [] };
}

const SUB = build();

/** A point in a room: `dr` tiles further out from the middle, `da` tiles clockwise along the ring. */
function at(i: number, dr = 0, da = 0) {
  const R = ROOMS[i], r = R.r + dr, a = R.a + da / r;
  return { x: C + Math.cos(a) * r, y: C + Math.sin(a) * r };
}
function hall(aDeg: number) {
  return { x: C + Math.cos(deg(aDeg)) * ROOMS[HALLWAY].r, y: C + Math.sin(deg(aDeg)) * ROOMS[HALLWAY].r };
}

// furniture, by the room's middle: [room, dr, da, w, h, kind]
const FURNITURE: [number, number, number, number, number, number][] = [
  [BRIDGE, 0, 0, 3, 3, FURN], [BRIDGE, 3.5, -4.5, 2, 1, FURN],
  [QUARTERS, -2, -4, 2, 2, FURN], [QUARTERS, -2, 4, 2, 2, FURN], [QUARTERS, 2.5, -4, 2, 2, FURN], [QUARTERS, 2.5, 4, 2, 2, FURN],
  [BALLAST, 0, -4.5, 2, 3, MACH], [BALLAST, 0, 4.5, 2, 3, MACH],
  [BOILER, 0, 0, 3, 3, MACH],
  [ENGINE, 0, 0, 5, 3, MACH], [ENGINE, 2.5, 5, 2, 2, MACH],
  [TORPEDO, -1.5, -3.5, 3, 1, FURN], [TORPEDO, -1.5, 3.5, 3, 1, FURN],
  [AQUARIUM, 0, 0, 4, 3, TANK],
  [GALLEY, 0, 0, 4, 2, FURN],
  [MEDBAY, 0, -3, 1, 2, FURN], [MEDBAY, 0, 3, 1, 2, FURN],
  [SONAR, 1.8, 0, 3, 1, FURN],
];
for (const [i, dr, da, fw, fh, kind] of FURNITURE) {
  const p = at(i, dr, da), x0 = Math.round(p.x - fw / 2), y0 = Math.round(p.y - fh / 2);
  for (let y = y0; y < y0 + fh; y++) for (let x = x0; x < x0 + fw; x++) if (SUB.tiles[y * SUB.w + x] === FLOOR && SUB.room[y * SUB.w + x] === i) SUB.tiles[y * SUB.w + x] = kind;
}
for (let i = 0; i < SUB.w * SUB.h; i++) if (SUB.tiles[i] === FLOOR) SUB.open.push(i);

/** The nearest open floor tile's centre to a point, away from anything already placed there. */
const taken = new Set<number>();
function snap(p: { x: number; y: number }) {
  let best = -1, bd = 1e9;
  for (const i of SUB.open) {
    if (taken.has(i)) continue;
    const x = i % SUB.w, y = (i / SUB.w) | 0;
    const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (d < bd) { bd = d; best = i; }
  }
  taken.add(best);
  return { x: (best % SUB.w) + 0.5, y: ((best / SUB.w) | 0) + 0.5 };
}

const task = (id: number, name: string, kind: TaskKind, icon: string, p: { x: number; y: number }): TaskDef => ({ id, name, kind, icon, ...snap(p) });

export const TASKS: TaskDef[] = [
  task(0, 'Fix the propeller fuses', 'wires', '🔌', at(ENGINE, 3.5, -4)),
  task(1, 'Oil the engine gears', 'hold', '⚙️', at(ENGINE, -2.5, 3)),
  task(2, 'Sort the torpedo shells', 'order', '🐚', at(TORPEDO, 2.5, 0)),
  task(3, 'Chop the kelp', 'tap', '🥬', at(GALLEY, 2, -3)),
  task(4, 'Unlock the medicine cabinet', 'code', '💊', at(MEDBAY, 2.2, 0)),
  task(5, 'Calibrate the sonar', 'timing', '📡', at(SONAR, 0.5, 0)),
  task(6, 'Turn the steam valves', 'timing', '♨️', at(BOILER, 3, 3)),
  task(7, 'Pump the ballast', 'hold', '🫧', at(BALLAST, 0, 0)),
  task(8, 'Feed the fish', 'tap', '🐟', at(AQUARIUM, 2.3, 0)),
  task(9, 'Make the bunks', 'tap', '🛏️', at(QUARTERS, 0, 0)),
  task(10, 'Chart the course', 'order', '🧭', at(BRIDGE, 2.4, -4.5)),
  task(11, 'Scrub the porthole', 'tap', '🧽', hall(200)),
  task(12, 'Fix the fridge wires', 'wires', '🧊', at(GALLEY, -2, 3.5)),
  task(13, 'Enter the depth code', 'code', '🔢', at(BRIDGE, -3, 4)),
];

/** Where the lights get switched back on. */
export const LIGHTS = snap(hall(252));
/** The two flood valves, on opposite sides of the ring: both must be shut. */
export const VALVES = [snap(at(TORPEDO, 2.5, 4.5)), snap(at(BALLAST, 3, 0))];
/** The big bell on the bridge table. */
export const BELL = at(BRIDGE, 0, 0);
taken.add(Math.floor(BELL.y) * SUB.w + Math.floor(BELL.x));

/** Sneaks' secret hatches. Each hatch leads to the others in its group, some right across the middle. */
export const HATCHES: Hatch[] = ([
  [at(ENGINE, -2.5, -4), 0], [at(BRIDGE, -2.5, -5), 0],
  [at(TORPEDO, 3, -4.5), 1], [at(BALLAST, -2.5, 3.5), 1], [at(AQUARIUM, -1.8, -3), 1],
  [at(BOILER, -2.5, -4), 2], [at(QUARTERS, 3, 0), 2], [at(SONAR, -1.5, -3), 2],
  [at(GALLEY, -1.5, -3.5), 3], [at(MEDBAY, -1.5, 3.5), 3],
  [hall(30), 4], [hall(210), 4],
] as [{ x: number; y: number }, number][]).map(([p, group]) => ({ ...snap(p), group }));
export const hatchLinks = (i: number) => HATCHES.map((_, j) => j).filter((j) => j !== i && HATCHES[j].group === HATCHES[i].group);

export function makeSub(): GameMap {
  return SUB;
}

export const tileAt = (m: GameMap, x: number, y: number) => {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return OUT;
  return m.tiles[ty * m.w + tx];
};

export function roomAt(m: GameMap, x: number, y: number): string {
  // standing in a doorway or by furniture: the nearest tile that belongs to a room
  let best = HALLWAY, bd = 99;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) continue;
    const r = m.room[ty * m.w + tx], d = Math.hypot(dx, dy);
    if (r >= 0 && d < bd) { bd = d; best = r; }
  }
  return ROOMS[best].name;
}

/** Moves a circle of radius r, sliding along walls. */
export function move(m: GameMap, x: number, y: number, dx: number, dy: number, r: number) {
  const hits = (px: number, py: number) => {
    for (let ty = Math.floor(py - r); ty <= Math.floor(py + r); ty++) for (let tx = Math.floor(px - r); tx <= Math.floor(px + r); tx++) {
      if (!isSolid(tileAt(m, tx, ty))) continue;
      const nx = Math.max(tx, Math.min(px, tx + 1)), ny = Math.max(ty, Math.min(py, ty + 1));
      if ((px - nx) ** 2 + (py - ny) ** 2 < r * r) return true;
    }
    return false;
  };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (!hits(x + sx, y)) x += sx;
    if (!hits(x, y + sy)) y += sy;
  }
  return { x, y };
}

/** Ghosts float through walls but stay inside the picture. */
export function floatMove(m: GameMap, x: number, y: number, dx: number, dy: number) {
  return { x: Math.max(0.5, Math.min(m.w - 0.5, x + dx)), y: Math.max(0.5, Math.min(m.h - 0.5, y + dy)) };
}

/** Can someone at a see b? Walls and big machines block the view. */
export function canSee(m: GameMap, ax: number, ay: number, bx: number, by: number, range: number) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d > range) return false;
  const n = Math.ceil(d / 0.2);
  const sx = Math.floor(ax), sy = Math.floor(ay), ex = Math.floor(bx), ey = Math.floor(by);
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    const tx = Math.floor(x), ty = Math.floor(y);
    if ((tx === sx && ty === sy) || (tx === ex && ty === ey)) continue;
    if (isOpaque(tileAt(m, x, y))) return false;
  }
  return true;
}

/** How far you can see in each direction (for drawing the dark). */
export function sightPolygon(m: GameMap, x: number, y: number, range: number, rays = 180) {
  const pts: number[] = [];
  const sx = Math.floor(x), sy = Math.floor(y);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let d = 0;
    for (; d < range; d += 0.15) {
      const px = x + c * d, py = y + s * d;
      if ((Math.floor(px) !== sx || Math.floor(py) !== sy) && isOpaque(tileAt(m, px, py))) { d += 0.3; break; }
    }
    d = Math.min(d, range);
    pts.push(x + c * d, y + s * d);
  }
  return pts;
}

/** Shortest walk between two tiles (for the bots). Returns tile centres, or null. */
export function path(m: GameMap, fx: number, fy: number, tx: number, ty: number): { x: number; y: number }[] | null {
  const W = m.w, start = Math.floor(fy) * W + Math.floor(fx);
  let goal = Math.floor(ty) * W + Math.floor(tx);
  if (isSolid(m.tiles[goal])) {
    // aiming at something on a table: walk to the nearest floor next to it
    let best = -1, bd = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = goal + dy * W + dx;
      if (j >= 0 && j < m.tiles.length && m.tiles[j] === FLOOR && Math.hypot(dx, dy) < bd) { bd = Math.hypot(dx, dy); best = j; }
    }
    if (best < 0) return null;
    goal = best;
  }
  if (start === goal) return [];
  const prev = new Int32Array(W * m.h).fill(-1);
  prev[start] = start;
  const q = new Int32Array(W * m.h);
  let qh = 0, qt = 0;
  q[qt++] = start;
  while (qh < qt) {
    const i = q[qh++];
    if (i === goal) break;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= m.h) continue;
      const j = ny * W + nx;
      if (prev[j] !== -1 || isSolid(m.tiles[j])) continue;
      prev[j] = i;
      q[qt++] = j;
    }
  }
  if (prev[goal] === -1) return null;
  const out: { x: number; y: number }[] = [];
  for (let i = goal; i !== start; i = prev[i]) out.push({ x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5 });
  out.reverse();
  // cut corners: skip points you can walk straight to
  const smooth: { x: number; y: number }[] = [];
  let cx = fx, cy = fy, k = 0;
  while (k < out.length) {
    let j = k;
    while (j + 1 < out.length && clearLine(m, cx, cy, out[j + 1].x, out[j + 1].y)) j++;
    smooth.push(out[j]);
    cx = out[j].x; cy = out[j].y;
    k = j + 1;
  }
  return smooth;
}

function clearLine(m: GameMap, ax: number, ay: number, bx: number, by: number) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.15);
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    for (const [ox, oy] of [[0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]]) if (isSolid(tileAt(m, x + ox, y + oy))) return false;
  }
  return true;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
