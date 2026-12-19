// The worlds' maps: the arcade, Blockdeep Caverns (made from a seed so every device builds the same one),
// the Pixel Meadow for the Glitch Tide, and the Neon Rail track. No DOM here.
import { TILE, type EnemyKind } from './data';

export const T = { floor: 0, stone: 1, wall: 2, ore: 3, glitch: 4, barricade: 5, gate: 6, solid: 7 } as const;

export type Theme = 'hub' | 'cave' | 'meadow';

export interface TileMap {
  w: number;
  h: number;
  t: Uint8Array;
  theme: Theme;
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

/** A steady little number per tile, for picking tile looks. */
export const hash2 = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const tileAt = (m: TileMap, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? T.wall : m.t[ty * m.w + tx]);
export const isSolid = (v: number) => v !== T.floor;
export const breakable = (v: number) => v === T.stone || v === T.ore || v === T.glitch || v === T.barricade;
export const solidPx = (m: TileMap, x: number, y: number) => isSolid(tileAt(m, Math.floor(x / TILE), Math.floor(y / TILE)));

function hitsTile(m: TileMap, x: number, y: number, r: number) {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolid(tileAt(m, tx, ty))) continue;
      // circle against the tile's box
      const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
      const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
      if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) return true;
    }
  }
  return false;
}

/** Moves a circle, sliding along walls. */
export function moveCircle(m: TileMap, x: number, y: number, dx: number, dy: number, r: number): [number, number] {
  // big moves in small steps so nothing goes through a wall
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (r * 0.8)));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (!hitsTile(m, x + sx, y, r)) x += sx;
    if (!hitsTile(m, x, y + sy, r)) y += sy;
  }
  return [x, y];
}

/** Can a straight line from a to b see through (no solid tiles)? */
export function lineClear(m: TileMap, ax: number, ay: number, bx: number, by: number) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / (TILE / 3));
  for (let i = 1; i < n; i++) {
    const f = i / n;
    if (solidPx(m, ax + (bx - ax) * f, ay + (by - ay) * f)) return false;
  }
  return true;
}

// ---------- the arcade ----------

export type HubThing = { kind: 'cab'; world: 'blockdeep' | 'rail' | 'tide' | 'soon'; x: number; y: number } | { kind: 'shop' | 'bench' | 'tokens'; x: number; y: number };

export const HUB_W = 34;
export const HUB_H = 22;
export const HUB_THINGS: HubThing[] = [
  { kind: 'cab', world: 'blockdeep', x: 7 * TILE, y: 3 * TILE },
  { kind: 'cab', world: 'rail', x: 13 * TILE, y: 3 * TILE },
  { kind: 'cab', world: 'tide', x: 21 * TILE, y: 3 * TILE },
  { kind: 'cab', world: 'soon', x: 27 * TILE, y: 3 * TILE },
  { kind: 'tokens', x: 17 * TILE, y: 7 * TILE },
  { kind: 'shop', x: 3.5 * TILE, y: 11 * TILE },
  { kind: 'bench', x: 30.5 * TILE, y: 11 * TILE },
];
export const HUB_START = { x: 17 * TILE, y: 16 * TILE };
export const TOKENS_R = 30;

export function hubMap(): TileMap {
  const w = HUB_W, h = HUB_H;
  const t = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y <= 1 || x === w - 1 || y === h - 1) t[y * w + x] = T.wall;
  // cabinets: 2 tiles wide along the top wall
  for (const th of HUB_THINGS) {
    if (th.kind === 'cab') {
      const cx = Math.floor(th.x / TILE);
      for (const dx of [-1, 0]) t[2 * w + cx + dx] = T.solid;
    }
  }
  // old forgotten cabinets along the side walls
  for (let y = 14; y <= 19; y += 2) { t[y * w + 1] = T.solid; t[y * w + w - 2] = T.solid; }
  // the prize counter and the workbench
  for (let y = 10; y <= 12; y++) {
    t[y * w + 2] = T.solid; t[y * w + 3] = T.solid; t[y * w + 4] = T.solid;
    t[y * w + 29] = T.solid; t[y * w + 30] = T.solid; t[y * w + 31] = T.solid;
  }
  return { w, h, t, theme: 'hub' };
}

/** Where each prize goes in the arcade (pixels). */
export const PRIZE_SPOTS: Record<string, { x: number; y: number }> = {
  plants: { x: 17 * TILE, y: 20 * TILE },
  sign: { x: 3.5 * TILE, y: 8.6 * TILE },
  lamps: { x: 10 * TILE, y: 18.5 * TILE },
  rug: { x: 17 * TILE, y: 14 * TILE },
  claw: { x: 3 * TILE, y: 17 * TILE },
  fountain: { x: 17 * TILE, y: 11 * TILE },
  jukebox: { x: 31 * TILE, y: 17 * TILE },
  disco: { x: 25 * TILE, y: 15 * TILE },
  trophy: { x: 31 * TILE, y: 5.5 * TILE },
  stars: { x: 17 * TILE, y: 3 * TILE },
};

// ---------- Blockdeep Caverns ----------

export interface Cave {
  map: TileMap;
  start: { x: number; y: number };
  boss: { x: number; y: number };
  keys: { x: number; y: number }[];
  spawns: { x: number; y: number; kind: EnemyKind }[];
  chests: { x: number; y: number }[];
  bossRoom: { x0: number; y0: number; x1: number; y1: number };
}

interface Room { x: number; y: number; w: number; h: number; cx: number; cy: number }

export function caveMap(seed: number): Cave {
  const r = rng(seed);
  const w = 76, h = 56;
  const t = new Uint8Array(w * h).fill(T.stone);
  const set = (x: number, y: number, v: number) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) t[y * w + x] = v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) t[y * w + x] = T.wall;

  const rooms: Room[] = [];
  // start on the left, the Warden's hall on the right
  const startRoom: Room = { x: 3, y: 24, w: 9, h: 8, cx: 7, cy: 28 };
  const bossRoom: Room = { x: 58, y: 20, w: 15, h: 15, cx: 65, cy: 27 };
  rooms.push(startRoom);
  for (let tries = 0; tries < 400 && rooms.length < 16; tries++) {
    const rw = 6 + Math.floor(r() * 6), rh = 5 + Math.floor(r() * 5);
    const rx = 3 + Math.floor(r() * (54 - rw)), ry = 3 + Math.floor(r() * (h - rh - 6));
    const room: Room = { x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1) };
    if (rooms.some((o) => rx < o.x + o.w + 2 && rx + rw + 2 > o.x && ry < o.y + o.h + 2 && ry + rh + 2 > o.y)) continue;
    rooms.push(room);
  }
  // carve rooms with wobbly edges
  for (const rm of rooms) {
    for (let y = rm.y; y < rm.y + rm.h; y++) {
      for (let x = rm.x; x < rm.x + rm.w; x++) {
        const edge = x === rm.x || y === rm.y || x === rm.x + rm.w - 1 || y === rm.y + rm.h - 1;
        if (!edge || r() < 0.55) set(x, y, T.floor);
      }
    }
  }
  const tunnel = (a: Room, b: Room) => {
    let x = a.cx, y = a.cy;
    const wide = r() < 0.5 ? 2 : 1;
    const horizFirst = r() < 0.5;
    const dig = () => { for (let dy = 0; dy < wide; dy++) for (let dx = 0; dx < wide; dx++) set(x + dx, y + dy, T.floor); };
    // every step digs, wobbles included, so the tunnel is always joined side to side (never only corner to corner)
    const goX = (wobble: boolean) => { while (x !== b.cx) { x += Math.sign(b.cx - x); dig(); if (wobble && r() < 0.08) { y = Math.max(2, Math.min(h - 4, y + (r() < 0.5 ? 1 : -1))); dig(); } } };
    const goY = (wobble: boolean) => { while (y !== b.cy) { y += Math.sign(b.cy - y); dig(); if (wobble && r() < 0.08) { x = Math.max(2, Math.min(w - 4, x + (r() < 0.5 ? 1 : -1))); dig(); } } };
    if (horizFirst) { goX(true); goY(true); } else { goY(true); goX(true); }
    goX(false); goY(false);
  };
  // connect every room to its nearest already-connected room (a tree), plus a couple of loops
  const linked = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    let bi = 0, bj = 0, bd = Infinity;
    for (let i = 0; i < rest.length; i++) for (let j = 0; j < linked.length; j++) {
      const d = Math.abs(rest[i].cx - linked[j].cx) + Math.abs(rest[i].cy - linked[j].cy);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    tunnel(linked[bj], rest[bi]);
    linked.push(rest.splice(bi, 1)[0]);
  }
  for (let k = 0; k < 3; k++) tunnel(rooms[Math.floor(r() * rooms.length)], rooms[Math.floor(r() * rooms.length)]);

  // the boss hall: bedrock ring with one gate, joined to the room closest to it
  const nearBoss = rooms.slice(1).reduce((best, rm) => (Math.abs(rm.cx - bossRoom.cx) + Math.abs(rm.cy - bossRoom.cy) < Math.abs(best.cx - bossRoom.cx) + Math.abs(best.cy - bossRoom.cy) ? rm : best), rooms[1] ?? rooms[0]);
  for (let y = bossRoom.y - 1; y <= bossRoom.y + bossRoom.h; y++) {
    for (let x = bossRoom.x - 1; x <= bossRoom.x + bossRoom.w; x++) {
      const ring = x === bossRoom.x - 1 || y === bossRoom.y - 1 || x === bossRoom.x + bossRoom.w || y === bossRoom.y + bossRoom.h;
      set(x, y, ring ? T.wall : T.floor);
    }
  }
  // pillars inside the hall to dodge around
  for (const [px, py] of [[bossRoom.x + 3, bossRoom.y + 3], [bossRoom.x + bossRoom.w - 4, bossRoom.y + 3], [bossRoom.x + 3, bossRoom.y + bossRoom.h - 4], [bossRoom.x + bossRoom.w - 4, bossRoom.y + bossRoom.h - 4]]) set(px, py, T.wall);
  // a corridor from the nearest room to the hall's left wall, with the gate in the wall
  const gy = bossRoom.cy;
  let x = nearBoss.cx, y = nearBoss.cy;
  while (y !== gy) { y += Math.sign(gy - y); set(x, y, T.floor); set(x + 1, y, T.floor); }
  while (x < bossRoom.x - 1) { x++; set(x, y, T.floor); set(x, y + 1, T.floor); }
  set(bossRoom.x - 1, gy, T.gate);
  set(bossRoom.x - 1, gy + 1, T.gate);

  // ore and glitch blocks in the stone next to open floor
  const open = (x: number, y: number) => t[y * w + x] === T.floor;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (t[y * w + x] !== T.stone) continue;
      const nearOpen = open(x + 1, y) || open(x - 1, y) || open(x, y + 1) || open(x, y - 1);
      if (!nearOpen) continue;
      const v = r();
      if (v < 0.07) t[y * w + x] = T.ore;
      else if (v < 0.1) t[y * w + x] = T.glitch;
    }
  }

  // how far each room is from the start (by walking)
  const dist = new Int32Array(w * h).fill(-1);
  const q = [startRoom.cy * w + startRoom.cx];
  dist[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % w, cy = (c / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (cy + dy) * w + cx + dx;
      if (dist[n] < 0 && t[n] === T.floor) { dist[n] = dist[c] + 1; q.push(n); }
    }
  }
  const far = rooms.slice(1).map((rm) => ({ rm, d: dist[rm.cy * w + rm.cx] })).filter((o) => o.d > 0).sort((a, b) => b.d - a.d);
  const keyRooms = far.slice(0, 3).map((o) => o.rm);
  const px = (rm: Room) => ({ x: (rm.cx + 0.5) * TILE, y: (rm.cy + 0.5) * TILE });
  // make sure the middle of each key room is open
  for (const rm of keyRooms) set(rm.cx, rm.cy, T.floor);

  const spawns: Cave['spawns'] = [];
  const chests: Cave['chests'] = [];
  const kinds: EnemyKind[] = ['glitchling', 'glitchling', 'bat', 'wisp', 'golem'];
  for (const rm of rooms.slice(1)) {
    const d = dist[rm.cy * w + rm.cx];
    const n = 2 + Math.floor(r() * 3) + (d > 40 ? 1 : 0) + (keyRooms.includes(rm) ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const sx = rm.x + 1 + Math.floor(r() * Math.max(1, rm.w - 2)), sy = rm.y + 1 + Math.floor(r() * Math.max(1, rm.h - 2));
      if (!open(sx, sy)) continue;
      const kind = d < 25 ? (r() < 0.7 ? 'glitchling' : 'bat') : kinds[Math.floor(r() * kinds.length)];
      spawns.push({ x: (sx + 0.5) * TILE, y: (sy + 0.5) * TILE, kind });
    }
    if (r() < 0.45) {
      const cx = rm.x + 1 + Math.floor(r() * Math.max(1, rm.w - 2)), cy = rm.y + 1;
      if (open(cx, cy)) chests.push({ x: (cx + 0.5) * TILE, y: (cy + 0.5) * TILE });
    }
  }
  return {
    map: { w, h, t, theme: 'cave' },
    start: px(startRoom),
    boss: { x: (bossRoom.cx + 0.5) * TILE, y: (bossRoom.cy + 0.5) * TILE },
    keys: keyRooms.map(px),
    spawns,
    chests,
    bossRoom: { x0: bossRoom.x * TILE, y0: bossRoom.y * TILE, x1: (bossRoom.x + bossRoom.w) * TILE, y1: (bossRoom.y + bossRoom.h) * TILE },
  };
}

// ---------- the Pixel Meadow (Glitch Tide) ----------

export const MEADOW_W = 50;
export const MEADOW_H = 26;
export const BEACON = { x: 5 * TILE, y: 13 * TILE, r: 34 };

export function meadowMap(): TileMap {
  const w = MEADOW_W, h = MEADOW_H;
  const t = new Uint8Array(w * h);
  const r = rng(77);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y <= 1 || y >= h - 2 || x === 0) t[y * w + x] = T.wall;
      // rocky edges that wobble
      else if ((y === 2 || y === h - 3) && r() < 0.4) t[y * w + x] = T.wall;
    }
  }
  // a few boulders to fight around (not near the beacon or the spawn side)
  for (const [bx, by] of [[14, 6], [15, 6], [22, 19], [23, 19], [28, 8], [19, 12], [33, 16], [34, 16], [38, 7], [26, 14]]) t[by * w + bx] = T.wall;
  return { w, h, t, theme: 'meadow' };
}

// ---------- the Neon Rail track ----------

export interface Track {
  xs: Float32Array;
  ys: Float32Array;
  /** Distance along the track at each point. */
  ds: Float32Array;
  len: number;
  n: number;
  half: number;
  pads: number[];
  minX: number; minY: number; maxX: number; maxY: number;
}

const TRACK_POINTS: [number, number][] = [
  [600, 1800], [600, 1100], [760, 640], [1200, 440], [1650, 560], [1950, 850], [2350, 640], [2900, 620], [3250, 980], [3080, 1460],
  [2550, 1600], [2250, 1980], [2620, 2420], [2380, 2860], [1600, 2950], [1080, 2600], [1300, 2160], [900, 2140],
];

export function buildTrack(): Track {
  const per = 26;
  const P = TRACK_POINTS;
  const m = P.length;
  const n = m * per;
  const xs = new Float32Array(n), ys = new Float32Array(n), ds = new Float32Array(n);
  for (let i = 0; i < m; i++) {
    const p0 = P[(i - 1 + m) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
    for (let k = 0; k < per; k++) {
      const s = k / per, s2 = s * s, s3 = s2 * s;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
      xs[i * per + k] = f(p0[0], p1[0], p2[0], p3[0]);
      ys[i * per + k] = f(p0[1], p1[1], p2[1], p3[1]);
    }
  }
  let len = 0;
  for (let i = 0; i < n; i++) {
    ds[i] = len;
    const j = (i + 1) % n;
    len += Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) { minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i]); minY = Math.min(minY, ys[i]); maxY = Math.max(maxY, ys[i]); }
  const pads = [Math.round(n * 0.12), Math.round(n * 0.3), Math.round(n * 0.47), Math.round(n * 0.62), Math.round(n * 0.8), Math.round(n * 0.93)];
  return { xs, ys, ds, len, n, half: 120, pads, minX, minY, maxX, maxY };
}

/** The closest track point to (x, y), searching near `hint` first. */
export function nearestOnTrack(tr: Track, x: number, y: number, hint: number): number {
  let best = hint, bd = Infinity;
  const look = (i: number) => {
    const j = ((i % tr.n) + tr.n) % tr.n;
    const d = (tr.xs[j] - x) ** 2 + (tr.ys[j] - y) ** 2;
    if (d < bd) { bd = d; best = j; }
  };
  for (let k = -40; k <= 40; k++) look(hint + k);
  // way off (just spawned or warped): check everything
  if (bd > (tr.half * 3) ** 2) for (let i = 0; i < tr.n; i++) look(i);
  return best;
}

export const trackDir = (tr: Track, i: number) => {
  const a = ((i % tr.n) + tr.n) % tr.n, b = (a + 1) % tr.n;
  return Math.atan2(tr.ys[b] - tr.ys[a], tr.xs[b] - tr.xs[a]);
};
