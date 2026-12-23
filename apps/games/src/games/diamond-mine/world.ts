// Diamond Mine: the mine's map (made from a fixed seed, so the secret spot is always in the same place) and finding
// a way through a grid. No DOM, so it runs headless.

export const T = 48; // a tile, in world pixels
export const W = 64, H = 40;

export const FLOOR = 0, ROCK = 1, HARD = 2, COAL = 3, COPPER = 4, IRON = 5, GOLD = 6, CRYSTAL = 7, DOOR = 8;
export type Tile = number;
export const TILE_HP: Record<number, number> = { [ROCK]: 3, [COAL]: 3, [COPPER]: 4, [IRON]: 6, [GOLD]: 9, [CRYSTAL]: 3 };
export const isOre = (t: Tile) => t >= COAL && t <= GOLD;

export const at = (c: number, r: number) => r * W + c;
export const mid = (c: number) => (c + 0.5) * T;

/** The hall in the middle, where the ore counter, the tool shop and the lift are. */
export const HALL = { c0: 26, r0: 17, c1: 37, r1: 23 };
export const COUNTER = { x: mid(28), y: 17 * T + 30 };
export const LIFT = { x: 32 * T, y: 17 * T + 26 };
export const SHOP = { x: mid(35), y: 17 * T + 30 };
/** The loose rock only you know about, the narrow tunnel in front of it and the cave behind it. */
export const SECRET = { c: 53, r: 8 };
export const TUNNEL = { c0: 45, c1: 52, r: 8 };
export const CAVE = { c: 57, r: 8 };
export const CRYSTALS: [number, number][] = [[55, 5], [57, 4], [59, 5], [61, 7], [61, 9], [59, 11], [57, 12], [55, 11]];
export const LAMPS: [number, number][] = [[28, 23], [36, 23], [31, 20], [16, 20], [8, 20], [10, 9], [10, 31], [22, 11], [43, 20], [50, 20], [58, 20], [52, 30], [42, 31], [31, 33], [44, 14]];

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function makeMine(): Uint8Array {
  const rand = rng(7719), g = new Uint8Array(W * H).fill(ROCK);
  const dig = (c0: number, r0: number, c1: number, r1: number) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[at(c, r)] = FLOOR; };
  const room = (cx: number, cy: number, rx: number, ry: number) => {
    for (let r = Math.floor(cy - ry); r <= cy + ry; r++) for (let c = Math.floor(cx - rx); c <= cx + rx; c++)
      if (((c - cx) / rx) ** 2 + ((r - cy) / ry) ** 2 <= 1 + rand() * 0.25) g[at(c, r)] = FLOOR;
  };
  dig(HALL.c0, HALL.r0, HALL.c1, HALL.r1);
  dig(5, 20, 26, 21); dig(37, 20, 59, 21); // west and east tunnels
  dig(10, 7, 11, 33); dig(21, 9, 22, 20); dig(31, 23, 32, 35); dig(42, 21, 43, 33); dig(52, 21, 53, 32);
  dig(44, 8, 45, 20);
  room(10, 8, 4, 3); room(10, 32, 4.5, 3); room(22, 10, 4, 3); room(31, 34, 5, 3); room(42, 32, 3.5, 3); room(53, 31, 4.5, 3.5); room(59, 20.5, 3, 3); room(5, 20.5, 2.5, 3);
  // ore, better further from the hall
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
    if (g[at(c, r)] !== ROCK) continue;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g[at(c + a, r + b)] === FLOOR);
    if (rand() < (edge ? 0.24 : 0.09)) g[at(c, r)] = oreFor(c, r, rand());
  }
  for (let r = HALL.r0 - 1; r <= HALL.r1 + 1; r++) for (let c = HALL.c0 - 1; c <= HALL.c1 + 1; c++) if (g[at(c, r)] !== FLOOR) g[at(c, r)] = HARD;
  // the secret cave: rock nobody can dig through all around it, and one narrow way in
  for (let r = 2; r <= 14; r++) for (let c = SECRET.c; c < W; c++) g[at(c, r)] = HARD;
  for (let c = TUNNEL.c0 + 1; c <= TUNNEL.c1; c++) { g[at(c, 6)] = g[at(c, 7)] = HARD; g[at(c, 8)] = FLOOR; g[at(c, 9)] = g[at(c, 10)] = HARD; }
  for (let r = 5; r <= 11; r++) for (let c = 54; c <= 60; c++) if (((c - 57) / 3.7) ** 2 + ((r - 8) / 3.4) ** 2 <= 1.02) g[at(c, r)] = FLOOR;
  for (const [c, r] of CRYSTALS) {
    g[at(c, r)] = CRYSTAL;
    // make sure every crystal can be reached from the cave
    const dc = Math.sign(57 - c), dr = Math.sign(8 - r);
    if (dr) g[at(c, r + dr)] = FLOOR; else g[at(c + dc, r)] = FLOOR;
    if (dc && dr) g[at(c + dc, r + dr)] = FLOOR;
  }
  for (const r of [7, 9]) g[at(60, r)] = FLOOR;
  g[at(SECRET.c, SECRET.r)] = DOOR;
  for (let c = 0; c < W; c++) g[at(c, 0)] = g[at(c, H - 1)] = HARD;
  for (let r = 0; r < H; r++) g[at(0, r)] = g[at(W - 1, r)] = HARD;
  return g;
}

export function oreFor(c: number, r: number, v: number): Tile {
  const d = Math.hypot(c - 31.5, r - 20);
  return d < 13 ? (v < 0.65 ? COAL : COPPER) : d < 22 ? (v < 0.3 ? COAL : v < 0.65 ? COPPER : v < 0.95 ? IRON : GOLD) : v < 0.25 ? COPPER : v < 0.7 ? IRON : GOLD;
}

/** The cheapest way from one cell to another on a w × h grid (4 directions), without the first cell. `cost` gives what
 *  stepping onto a cell costs, or 0 when nobody can. Null when there's no way. */
export function findPath(w: number, h: number, from: number, to: number, cost: (i: number) => number): number[] | null {
  if (from === to) return [];
  const n = w * h, dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [[0, from]];
  dist[from] = 0;
  while (heap.length) {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[k][0] >= last[0]) break;
        heap[i] = heap[k]; i = k;
      }
      heap[i] = last;
    }
    const [d, cur] = top;
    if (d > dist[cur]) continue;
    if (cur === to) break;
    const c = cur % w;
    for (const nx of [c > 0 ? cur - 1 : -1, c < w - 1 ? cur + 1 : -1, cur - w, cur + w]) {
      if (nx < 0 || nx >= n) continue;
      const k = cost(nx);
      if (!k || d + k >= dist[nx]) continue;
      dist[nx] = d + k; prev[nx] = cur;
      let i = heap.length;
      heap.push([d + k, nx]);
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    }
  }
  if (dist[to] === Infinity) return null;
  const out: number[] = [];
  for (let i = to; i !== from; i = prev[i]) out.push(i);
  return out.reverse();
}
