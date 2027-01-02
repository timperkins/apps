// H&S maps: the lobby courtyard and the village (made from a seed, so every player builds the same one).
// Positions are in tiles; a tile's centre is (x + 0.5, y + 0.5).

export const GRASS = 0, ROAD = 1, WATER = 2, WALL = 3, TREE = 4, FENCE = 5, PLAZA = 6, FLOWERS = 7, PAD = 8;
export const CRATE = 10, HAY = 11, BARREL = 12, STONE = 13, BUSH = 14, PUMPKIN = 15, LOG = 16;
/** The random blocks around the village (and what Moss Monster can turn into). */
export const BLOCKS = [CRATE, HAY, BARREL, STONE, BUSH, PUMPKIN, LOG];
export const BLOCK_NAMES: Record<number, string> = {
  [CRATE]: 'crate', [HAY]: 'hay bale', [BARREL]: 'barrel', [STONE]: 'stone', [BUSH]: 'bush', [PUMPKIN]: 'pumpkin', [LOG]: 'log',
};

export const isBlock = (t: number) => t >= CRATE && t <= LOG;
export const isSolid = (t: number) => t === WATER || t === WALL || t === TREE || t === FENCE || isBlock(t);
/** Things you can't see through. Fences, barrels, pumpkins and water are low, so you can see over them. */
export const isOpaque = (t: number) => t === WALL || t === TREE || t === CRATE || t === HAY || t === STONE || t === BUSH || t === LOG;

export interface House { x: number; y: number; w: number; h: number; roof: string; }
export interface Pad { x: number; y: number; ch: number; }

export interface GameMap {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** Which house a WALL tile belongs to (index + 1), 0 for none. */
  houseAt: Uint16Array;
  houses: House[];
  pads: Pad[];
  /** Where everyone starts a round (or waits in the lobby). */
  spawn: { x: number; y: number };
  /** Open tiles that can be reached from the spawn. */
  open: number[];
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

export const tileAt = (m: GameMap, x: number, y: number) => {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return WALL;
  return m.tiles[ty * m.w + tx];
};

function blank(w: number, h: number, fill: number): GameMap {
  return { w, h, tiles: new Uint8Array(w * h).fill(fill), houseAt: new Uint16Array(w * h), houses: [], pads: [], spawn: { x: w / 2, y: h / 2 }, open: [] };
}

function finish(m: GameMap) {
  // flood fill from the spawn; any open pocket you can't walk to becomes a bush, so nobody gets stuck or hides out of reach
  const seen = new Uint8Array(m.w * m.h);
  const start = Math.floor(m.spawn.y) * m.w + Math.floor(m.spawn.x);
  const q = [start];
  seen[start] = 1;
  while (q.length) {
    const i = q.pop()!;
    m.open.push(i);
    const x = i % m.w, y = (i / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const j = ny * m.w + nx;
      if (seen[j] || isSolid(m.tiles[j])) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  for (let i = 0; i < m.tiles.length; i++) if (!seen[i] && !isSolid(m.tiles[i])) m.tiles[i] = BUSH;
  return m;
}

/** The waiting courtyard: walk around, step on a pad to pick your character. */
export function makeLobby(): GameMap {
  const w = 37, h = 24, m = blank(w, h, PLAZA);
  for (let x = 0; x < w; x++) { m.tiles[x] = FENCE; m.tiles[(h - 1) * w + x] = FENCE; }
  for (let y = 0; y < h; y++) { m.tiles[y * w] = FENCE; m.tiles[y * w + w - 1] = FENCE; }
  // grass edges with flowers
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (x < 3 || x > w - 4 || y > h - 4) m.tiles[y * w + x] = (x * 7 + y * 3) % 5 === 0 ? FLOWERS : GRASS;
  }
  // four character pads along the top
  const padX = [7, 14, 21, 28];
  padX.forEach((x, ch) => { m.tiles[3 * w + x] = PAD; m.pads.push({ x, y: 3, ch }); });
  // something to play around while you wait
  const put = (x: number, y: number, t: number) => { m.tiles[y * w + x] = t; };
  put(2, 2, TREE); put(w - 3, 2, TREE); put(2, h - 3, TREE); put(w - 3, h - 3, TREE);
  put(8, 12, CRATE); put(9, 12, CRATE); put(8, 13, BARREL);
  put(27, 12, HAY); put(27, 13, HAY); put(28, 13, PUMPKIN);
  put(17, 17, BUSH); put(18, 17, STONE); put(6, 19, LOG); put(31, 18, PUMPKIN); put(12, 8, LOG); put(24, 8, BARREL);
  m.spawn = { x: 18.5, y: 11 };
  return finish(m);
}

const ROOFS = ['#c0533a', '#3f6fb0', '#7b4fa6', '#2f8a62', '#c98a2e', '#a33a5a', '#4b5563', '#b5652f'];

/** A village (72 x 72): roads, houses, farms, parks, a pond and lots of randomly placed blocks. */
export function makeVillage(seed: number): GameMap {
  const R = rng(seed);
  const ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
  const w = 72, h = 72, m = blank(w, h, GRASS);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : m.tiles[y * w + x]);
  const set = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < w && y < h) m.tiles[y * w + x] = t; };
  const fill = (x0: number, y0: number, x1: number, y1: number, t: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); };

  // a thick wood all around the edge
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (edge < 2 || (edge < 4 && R() < 0.55)) set(x, y, TREE);
  }
  // roads on a grid with gaps of 14 tiles (a smaller village than the first 92 x 92 one)
  const lines = [8, 22, 36, 50, 64];
  for (const L of lines) { fill(4, L, w - 5, L + 1, ROAD); fill(L, 4, L + 1, h - 5, ROAD); }
  // the plaza in the middle with a fountain
  const cx = 36, cy = 36;
  fill(cx - 6, cy - 6, cx + 7, cy + 7, PLAZA);
  fill(cx, cy - 4, cx + 1, cy - 3, WATER);
  m.spawn = { x: cx + 1, y: cy + 2 };

  // each square between roads becomes houses, a farm, a park or a pond
  for (let bi = 0; bi < lines.length - 1; bi++) for (let bj = 0; bj < lines.length - 1; bj++) {
    const x0 = lines[bi] + 2, y0 = lines[bj] + 2, x1 = lines[bi + 1] - 1, y1 = lines[bj + 1] - 1;
    if (x0 <= cx && cx <= x1 + 2 && y0 <= cy && cy <= y1 + 2) continue; // plaza blocks stay houses-light
    const kind = R();
    if (kind < 0.55) {
      // houses: 2 to 4 in a row along the top and bottom
      for (const top of [true, false]) {
        let x = x0 + 1;
        while (x < x1 - 4) {
          const hw = ri(4, 6), hh = ri(3, 5);
          if (x + hw > x1) break;
          const hy = top ? y0 + 1 : y1 - hh;
          if (R() < 0.85) addHouse(x, hy, hw, hh);
          x += hw + ri(1, 3);
        }
      }
    } else if (kind < 0.75) {
      // farm: fenced field of hay and pumpkins with a gap to get in
      const fx0 = x0 + 1, fy0 = y0 + 1, fx1 = x1 - 1, fy1 = y1 - 1;
      for (let x = fx0; x <= fx1; x++) { set(x, fy0, FENCE); set(x, fy1, FENCE); }
      for (let y = fy0; y <= fy1; y++) { set(fx0, y, FENCE); set(fx1, y, FENCE); }
      const gx = ri(fx0 + 2, fx1 - 2);
      set(gx, fy1, GRASS); set(gx + 1, fy1, GRASS); set(fx0, ri(fy0 + 2, fy1 - 2), GRASS);
      for (let y = fy0 + 2; y < fy1 - 1; y += 2) for (let x = fx0 + 2; x < fx1 - 1; x++) if (R() < 0.6) set(x, y, R() < 0.5 ? PUMPKIN : HAY);
    } else if (kind < 0.9) {
      // park: trees and flowers
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const r = R();
        if (r < 0.14) set(x, y, TREE); else if (r < 0.24) set(x, y, FLOWERS);
      }
    } else {
      // pond
      const pcx = (x0 + x1) / 2, pcy = (y0 + y1) / 2, rx = (x1 - x0) / 2 - 2, ry = (y1 - y0) / 2 - 2;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = ((x - pcx) / rx) ** 2 + ((y - pcy) / ry) ** 2;
        if (d < 1) set(x, y, WATER); else if (d < 1.4 && R() < 0.3) set(x, y, R() < 0.5 ? LOG : STONE);
      }
    }
  }
  // a few houses around the plaza too
  addHouse(cx - 5, cy - 11, 5, 4); addHouse(cx + 3, cy - 11, 5, 4);
  addHouse(cx - 12, cy - 4, 5, 4); addHouse(cx + 9, cy + 2, 5, 4);

  // lots of random blocks, in little clusters, on grass and at road edges
  let placed = 0;
  for (let tries = 0; placed < 550 && tries < 20000; tries++) {
    const x = ri(4, w - 5), y = ri(4, h - 5);
    if (at(x, y) !== GRASS && at(x, y) !== FLOWERS) continue;
    if (Math.abs(x - cx) < 9 && Math.abs(y - cy) < 9) continue;
    const t = BLOCKS[Math.floor(R() * BLOCKS.length)];
    const n = ri(1, 4);
    let px = x, py = y;
    for (let k = 0; k < n; k++) {
      if ((at(px, py) === GRASS || at(px, py) === FLOWERS) && !nextToDoor(px, py)) { set(px, py, R() < 0.8 ? t : BLOCKS[ri(0, BLOCKS.length - 1)]); placed++; }
      if (R() < 0.5) px += R() < 0.5 ? 1 : -1; else py += R() < 0.5 ? 1 : -1;
    }
  }
  // a sprinkling on the plaza and roads' edges so the middle isn't empty
  for (let k = 0; k < 40; k++) {
    const x = ri(cx - 6, cx + 7), y = ri(cy - 6, cy + 7);
    if (at(x, y) === PLAZA && (Math.abs(x - m.spawn.x) > 3 || Math.abs(y - m.spawn.y) > 3)) set(x, y, BLOCKS[ri(0, BLOCKS.length - 1)]);
  }
  return finish(m);

  function nextToDoor(x: number, y: number) {
    return m.houses.some((hs) => y === hs.y + hs.h && Math.abs(x - (hs.x + hs.w / 2 - 0.5)) <= 1.5);
  }
  function addHouse(x: number, y: number, hw: number, hh: number) {
    for (let yy = y - 1; yy <= y + hh; yy++) for (let xx = x - 1; xx <= x + hw; xx++) if (at(xx, yy) === WALL || at(xx, yy) === WATER) return;
    m.houses.push({ x, y, w: hw, h: hh, roof: ROOFS[Math.floor(R() * ROOFS.length)] });
    const id = m.houses.length;
    for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + hw; xx++) { set(xx, yy, WALL); m.houseAt[yy * w + xx] = id; }
    // keep the path in front of the door clear
    for (let k = 1; k <= 2; k++) { const dx = Math.floor(x + hw / 2); if (at(dx, y + hh - 1 + k) !== ROAD) set(dx, y + hh - 1 + k, GRASS); }
  }
}

export interface Circle { x: number; y: number; r: number; }

/** Moves a circle of radius r, sliding along walls. `others` are extra round things in the way (blocks that are really players). */
export function move(m: GameMap, x: number, y: number, dx: number, dy: number, r: number, others: Circle[] = []) {
  const hits = (px: number, py: number) => {
    for (let ty = Math.floor(py - r); ty <= Math.floor(py + r); ty++) for (let tx = Math.floor(px - r); tx <= Math.floor(px + r); tx++) {
      if (!isSolid(tileAt(m, tx, ty))) continue;
      const nx = Math.max(tx, Math.min(px, tx + 1)), ny = Math.max(ty, Math.min(py, ty + 1));
      if ((px - nx) ** 2 + (py - ny) ** 2 < r * r) return true;
    }
    for (const o of others) if ((px - o.x) ** 2 + (py - o.y) ** 2 < (r + o.r) ** 2 && (x - o.x) ** 2 + (y - o.y) ** 2 >= (r + o.r) ** 2 - 1e-3) return true;
    return false;
  };
  // small steps so fast movers can't skip through thin walls
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (!hits(x + sx, y)) x += sx;
    if (!hits(x, y + sy)) y += sy;
  }
  return { x, y };
}

/** Can someone at a see someone at b? Walls, trees and tall blocks block the view. */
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

/** How far you can see in each direction (for drawing the dark where you can't see). */
export function sightPolygon(m: GameMap, x: number, y: number, range: number, rays = 200) {
  const pts: number[] = [];
  const sx = Math.floor(x), sy = Math.floor(y);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let d = 0;
    for (; d < range; d += 0.15) {
      const px = x + c * d, py = y + s * d;
      if ((Math.floor(px) !== sx || Math.floor(py) !== sy) && isOpaque(tileAt(m, px, py))) { d += 0.35; break; }
    }
    d = Math.min(d, range);
    pts.push(x + c * d, y + s * d);
  }
  return pts;
}

/** Shortest walk between two tiles (for the bots). Returns tile centres, or null. */
export function path(m: GameMap, fx: number, fy: number, tx: number, ty: number, maxNodes = 9000): { x: number; y: number }[] | null {
  const W = m.w, start = Math.floor(fy) * W + Math.floor(fx), goal = Math.floor(ty) * W + Math.floor(tx);
  if (start === goal) return [];
  if (isSolid(m.tiles[goal])) return null;
  const prev = new Int32Array(W * m.h).fill(-1);
  prev[start] = start;
  const q = new Int32Array(W * m.h);
  let qh = 0, qt = 0;
  q[qt++] = start;
  while (qh < qt && qt < maxNodes) {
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
  return out.reverse();
}
