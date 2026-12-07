// Deep Sneak's submarine, "The Barnacle": rooms, furniture, task stations, hatches and the movement and
// line-of-sight helpers. Positions are in tiles; a tile's centre is (x + 0.5, y + 0.5). The stern (engine) is
// on the left and the bow (bridge) on the right.

export const OUT = 0, FLOOR = 1, WALL = 2, FURN = 3, MACH = 4, TANK = 5;

/** Solid things you walk around. */
export const isSolid = (t: number) => t !== FLOOR;
/** Things you can't see past. Tables, bunks and the fish tank's glass are low or clear, so you see over them. */
export const isOpaque = (t: number) => t === WALL || t === MACH || t === OUT;

export interface Room { name: string; x: number; y: number; w: number; h: number; floor: string; }

export const ROOMS: Room[] = [
  { name: 'Engine Room', x: 2, y: 8, w: 9, h: 14, floor: '#4d5868' },
  { name: 'Torpedo Bay', x: 14, y: 3, w: 9, h: 9, floor: '#55606a' },
  { name: 'Galley', x: 25, y: 3, w: 10, h: 9, floor: '#6b5d4f' },
  { name: 'Med Bay', x: 37, y: 3, w: 8, h: 9, floor: '#5d7378' },
  { name: 'Sonar', x: 47, y: 3, w: 8, h: 9, floor: '#3f5a66' },
  { name: 'Boiler', x: 14, y: 18, w: 9, h: 9, floor: '#66524a' },
  { name: 'Ballast', x: 25, y: 18, w: 10, h: 9, floor: '#4c5d6e' },
  { name: 'Aquarium', x: 37, y: 18, w: 8, h: 9, floor: '#3d6470' },
  { name: 'Quarters', x: 47, y: 18, w: 8, h: 9, floor: '#5e566e' },
  { name: 'Bridge', x: 57, y: 8, w: 9, h: 14, floor: '#4a5a73' },
  { name: 'Hallway', x: 12, y: 13, w: 44, h: 4, floor: '#596270' },
];
export const HALLWAY = 10;

export type TaskKind = 'wires' | 'hold' | 'tap' | 'order' | 'code' | 'timing';
export interface TaskDef { id: number; name: string; kind: TaskKind; x: number; y: number; icon: string; }

export const TASKS: TaskDef[] = [
  { id: 0, name: 'Fix the propeller fuses', kind: 'wires', x: 3.5, y: 9.5, icon: '🔌' },
  { id: 1, name: 'Oil the engine gears', kind: 'hold', x: 8.5, y: 19.5, icon: '⚙️' },
  { id: 2, name: 'Sort the torpedo shells', kind: 'order', x: 18.5, y: 8.5, icon: '🐚' },
  { id: 3, name: 'Chop the kelp', kind: 'tap', x: 26.5, y: 4.5, icon: '🥬' },
  { id: 4, name: 'Unlock the medicine cabinet', kind: 'code', x: 40.5, y: 3.5, icon: '💊' },
  { id: 5, name: 'Calibrate the sonar', kind: 'timing', x: 50.5, y: 5.5, icon: '📡' },
  { id: 6, name: 'Turn the steam valves', kind: 'timing', x: 15.5, y: 25.5, icon: '♨️' },
  { id: 7, name: 'Pump the ballast', kind: 'hold', x: 29.5, y: 24.5, icon: '🫧' },
  { id: 8, name: 'Feed the fish', kind: 'tap', x: 40.5, y: 25.5, icon: '🐟' },
  { id: 9, name: 'Make the bunks', kind: 'tap', x: 50.5, y: 22.5, icon: '🛏️' },
  { id: 10, name: 'Chart the course', kind: 'order', x: 64.5, y: 10.5, icon: '🧭' },
  { id: 11, name: 'Scrub the porthole', kind: 'tap', x: 33.5, y: 13.5, icon: '🧽' },
  { id: 12, name: 'Fix the fridge wires', kind: 'wires', x: 33.5, y: 10.5, icon: '🧊' },
  { id: 13, name: 'Enter the depth code', kind: 'code', x: 58.5, y: 20.5, icon: '🔢' },
];

/** Where the lights get switched back on. */
export const LIGHTS = { x: 13.5, y: 16.5 };
/** The two flood valves: both must be shut. */
export const VALVES = [{ x: 22.5, y: 4.5 }, { x: 54.5, y: 25.5 }];
/** The big bell on the bridge table. */
export const BELL = { x: 61.5, y: 15 };

export interface Hatch { x: number; y: number; group: number; }
/** Sneaks' secret hatches. Each hatch leads to the others in its group. */
export const HATCHES: Hatch[] = [
  { x: 3.5, y: 20.5, group: 0 }, { x: 21.5, y: 19.5, group: 0 }, { x: 14.5, y: 3.5, group: 0 },
  { x: 34.5, y: 3.5, group: 1 }, { x: 44.5, y: 10.5, group: 1 }, { x: 42.5, y: 15.5, group: 1 },
  { x: 54.5, y: 3.5, group: 2 }, { x: 65.5, y: 8.5, group: 2 }, { x: 47.5, y: 26.5, group: 2 },
  { x: 25.5, y: 18.5, group: 3 }, { x: 44.5, y: 18.5, group: 3 },
];
export const hatchLinks = (i: number) => HATCHES.map((_, j) => j).filter((j) => j !== i && HATCHES[j].group === HATCHES[i].group);

export interface GameMap {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** Room index for each tile, -1 outside. */
  room: Int8Array;
  /** Open tiles (for bots to wander to). */
  open: number[];
}

export function makeSub(): GameMap {
  const w = 68, h = 30;
  const tiles = new Uint8Array(w * h);
  const room = new Int8Array(w * h).fill(-1);
  const set = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = t; };
  const rect = (x: number, y: number, rw: number, rh: number, t: number) => { for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) set(xx, yy, t); };
  ROOMS.forEach((r, i) => {
    rect(r.x, r.y, r.w, r.h, FLOOR);
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) room[yy * w + xx] = i;
  });
  // doors and shortcuts
  const doors: [number, number, number, number][] = [
    [11, 14, 1, 2], [56, 14, 1, 2], // engine and bridge into the hallway
    [17, 12, 2, 1], [29, 12, 2, 1], [40, 12, 2, 1], [50, 12, 2, 1], // top rooms
    [17, 17, 2, 1], [29, 17, 2, 1], [40, 17, 2, 1], [50, 17, 2, 1], // bottom rooms
    [35, 7, 2, 1], [35, 22, 2, 1], // galley to med bay, ballast to aquarium
    [11, 9, 3, 2], [11, 19, 3, 2], // engine to torpedo bay and boiler
    [55, 9, 2, 2], [55, 19, 2, 2], // bridge to sonar and quarters
  ];
  for (const [x, y, dw, dh] of doors) {
    rect(x, y, dw, dh, FLOOR);
    for (let yy = y; yy < y + dh; yy++) for (let xx = x; xx < x + dw; xx++) if (room[yy * w + xx] < 0) room[yy * w + xx] = HALLWAY;
  }
  // furniture
  rect(28, 6, 4, 2, FURN); // galley table
  rect(38, 5, 1, 2, FURN); rect(43, 5, 1, 2, FURN); // med bay beds
  rect(60, 13, 3, 4, FURN); // bridge table with the bell
  rect(5, 12, 3, 6, MACH); // engine block
  rect(15, 5, 3, 1, FURN); rect(19, 5, 3, 1, FURN); // torpedo racks
  rect(17, 21, 3, 3, MACH); // boiler
  rect(26, 22, 2, 3, MACH); rect(32, 22, 2, 3, MACH); // ballast tanks
  rect(39, 21, 4, 3, TANK); // aquarium
  rect(48, 19, 2, 2, FURN); rect(52, 19, 2, 2, FURN); rect(48, 24, 2, 2, FURN); rect(52, 24, 2, 2, FURN); // bunks
  rect(49, 4, 4, 1, FURN); // sonar console
  rect(63, 9, 2, 1, FURN); // chart table
  for (const x of [24, 36, 46]) { set(x, 13, MACH); set(x, 16, MACH); } // hallway pillars
  // walls: anything touching a floor tile that isn't floor already
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (tiles[y * w + x] !== OUT) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && tiles[yy * w + xx] !== OUT && tiles[yy * w + xx] !== WALL) { near = true; break; }
    }
    if (near) tiles[y * w + x] = WALL;
  }
  const open: number[] = [];
  for (let i = 0; i < w * h; i++) if (tiles[i] === FLOOR) open.push(i);
  return { w, h, tiles, room, open };
}

export const tileAt = (m: GameMap, x: number, y: number) => {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return OUT;
  return m.tiles[ty * m.w + tx];
};

export function roomAt(m: GameMap, x: number, y: number): string {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return 'Hallway';
  const r = m.room[ty * m.w + tx];
  if (r >= 0) return ROOMS[r].name;
  // standing in a doorway or by furniture: the nearest room
  let best = HALLWAY, bd = 99;
  ROOMS.forEach((rm, i) => {
    const d = Math.hypot(Math.max(rm.x - x, 0, x - rm.x - rm.w), Math.max(rm.y - y, 0, y - rm.y - rm.h));
    if (d < bd) { bd = d; best = i; }
  });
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
