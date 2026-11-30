// Steal! world: a 300 × 300 × 300 block world with hills, mountains, lakes, lava lakes, caves, ores,
// trees, sugar cane and villages. Nobody builds the whole thing up front: each 16 × 16 column of the
// world is made the first time something looks at it, from the seed, so every computer makes the same
// world. The host sends only the blocks that changed.

export const W = 300, H = 300, D = 300; // x, y, z in blocks
export const CH = 16; // chunk size (x and z)
export const NCX = Math.ceil(W / CH), NCZ = Math.ceil(D / CH);
export const SEA = 62; // water fills up to here
export const CX = W / 2, CZ = D / 2;

export enum B {
  AIR = 0, BEDROCK, GRASS, DIRT, STONE, SAND, GRAVEL, LOG, LEAVES, PLANKS, WATER, LAVA,
  COAL_ORE, IRON_ORE, GOLD_ORE, DIAMOND_ORE, SNOW, CANE, GLASS, TABLE, FURNACE, CHEST, BRICK, WOOL, OBSIDIAN,
}
export const BLOCK_COUNT = 25;

/** Blocks you walk through. */
export const passable = (b: number) => b === B.AIR || b === B.WATER || b === B.LAVA || b === B.CANE;
export const liquid = (b: number) => b === B.WATER || b === B.LAVA;
/** Blocks you can see past (so faces behind them are drawn). */
export const seeThrough = (b: number) => b === B.AIR || b === B.WATER || b === B.LAVA || b === B.CANE || b === B.GLASS || b === B.LEAVES;

// ---------- noise ----------
function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rngOf = mulberry;

class Noise {
  private p = new Uint8Array(512);
  constructor(seed: number) {
    const r = mulberry(seed);
    const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
  }
  private static fade(t: number) { return t * t * t * (t * (t * 6 - 15) + 10); }
  private static g2(h: number, x: number, y: number) { const u = h & 1 ? x : -x, v = h & 2 ? y : -y; return (h & 4 ? u + v : u * 0.6 + v * 1.4) * 0.7; }
  private static g3(h: number, x: number, y: number, z: number) {
    const k = h & 15, u = k < 8 ? x : y, v = k < 4 ? y : k === 12 || k === 14 ? x : z;
    return (k & 1 ? -u : u) + (k & 2 ? -v : v);
  }
  n2(x: number, y: number) {
    const X = Math.floor(x), Y = Math.floor(y);
    x -= X; y -= Y;
    const xi = X & 255, yi = Y & 255, p = this.p;
    const u = Noise.fade(x), v = Noise.fade(y);
    const aa = p[p[xi] + yi], ab = p[p[xi] + yi + 1], ba = p[p[xi + 1] + yi], bb = p[p[xi + 1] + yi + 1];
    const l1 = Noise.g2(aa, x, y) + u * (Noise.g2(ba, x - 1, y) - Noise.g2(aa, x, y));
    const l2 = Noise.g2(ab, x, y - 1) + u * (Noise.g2(bb, x - 1, y - 1) - Noise.g2(ab, x, y - 1));
    return l1 + v * (l2 - l1);
  }
  n3(x: number, y: number, z: number) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255, p = this.p;
    const u = Noise.fade(x), v = Noise.fade(y), w = Noise.fade(z);
    const A = p[xi] + yi, AA = p[A] + zi, AB = p[A + 1] + zi, Bq = p[xi + 1] + yi, BA = p[Bq] + zi, BB = p[Bq + 1] + zi;
    const g = Noise.g3, lerp = (t: number, a: number, b: number) => a + t * (b - a);
    return lerp(w,
      lerp(v, lerp(u, g(p[AA], x, y, z), g(p[BA], x - 1, y, z)), lerp(u, g(p[AB], x, y - 1, z), g(p[BB], x - 1, y - 1, z))),
      lerp(v, lerp(u, g(p[AA + 1], x, y, z - 1), g(p[BA + 1], x - 1, y, z - 1)), lerp(u, g(p[AB + 1], x, y - 1, z - 1), g(p[BB + 1], x - 1, y - 1, z - 1))));
  }
  fbm2(x: number, y: number, oct: number) {
    let s = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < oct; i++) { s += this.n2(x * f, y * f) * a; m += a; a *= 0.5; f *= 2; }
    return s / m;
  }
}

/** A number 0–1 that only depends on the spot (and the seed). */
function hash3(seed: number, x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface House { x: number; z: number; y: number; w: number; d: number; door: 0 | 1 | 2 | 3; kind: 'house' | 'well' | 'smith' }
export interface Village { x: number; z: number; houses: House[] }

export class World {
  data = new Uint8Array(W * H * D);
  /** Highest block you can't see through in each column (for daylight and shade). */
  top = new Int16Array(W * D);
  gen = new Uint8Array(NCX * NCZ);
  villages: Village[] = [];
  spawns: { x: number; y: number; z: number }[] = [];
  /** Called with each changed block (for the renderer). */
  onChange: ((x: number, y: number, z: number) => void) | null = null;
  /** Called when a chunk column is first made (for the renderer). */
  onGen: ((cx: number, cz: number) => void) | null = null;
  private n: Noise; private n2: Noise; private n3: Noise; private n4: Noise;
  private hcache = new Float32Array(W * D).fill(NaN);

  constructor(public seed: number) {
    this.n = new Noise(seed); this.n2 = new Noise(seed + 101); this.n3 = new Noise(seed + 202); this.n4 = new Noise(seed + 303);
    this.planVillages();
    this.planSpawns();
  }

  idx(x: number, y: number, z: number) { return (y * D + z) * W + x; }
  in(x: number, y: number, z: number) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D; }
  /** Outside the world sideways (and the very bottom) is solid, so nobody falls off. */
  get(x: number, y: number, z: number): number {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y >= H) return B.AIR;
    if (x < 0 || z < 0 || x >= W || z >= D || y < 0) return B.BEDROCK;
    const ci = (z >> 4) * NCX + (x >> 4);
    if (!this.gen[ci]) this.genChunk(x >> 4, z >> 4);
    return this.data[this.idx(x, y, z)];
  }
  /** Like get, but never makes new chunks (for the renderer's edges). */
  peek(x: number, y: number, z: number): number {
    if (!this.in(x, y, z)) return B.AIR;
    return this.data[this.idx(x, y, z)];
  }
  ready(cx: number, cz: number) { return cx < 0 || cz < 0 || cx >= NCX || cz >= NCZ || this.gen[cz * NCX + cx] === 1; }
  ensure(cx: number, cz: number) { if (cx >= 0 && cz >= 0 && cx < NCX && cz < NCZ && !this.gen[cz * NCX + cx]) this.genChunk(cx, cz); }
  set(x: number, y: number, z: number, b: number) {
    if (!this.in(x, y, z)) return;
    this.get(x, y, z); // make sure the chunk exists first
    const i = this.idx(x, y, z);
    if (this.data[i] === b) return;
    this.data[i] = b;
    const ti = z * W + x;
    if (!seeThrough(b)) { if (y > this.top[ti]) this.top[ti] = y; }
    else if (y === this.top[ti]) { let yy = y - 1; while (yy > 0 && seeThrough(this.data[this.idx(x, yy, z)])) yy--; this.top[ti] = yy; }
    this.onChange?.(x, y, z);
  }
  solid(x: number, y: number, z: number) { return !passable(this.get(x, y, z)); }
  /** Can the sky see this spot? */
  sky(x: number, y: number, z: number) { return !this.in(x, 0, z) || y > this.top[z * W + x]; }
  /** The y of the highest solid block (or water) in a column. */
  surface(x: number, z: number) {
    x = Math.max(0, Math.min(W - 1, Math.floor(x))); z = Math.max(0, Math.min(D - 1, Math.floor(z)));
    this.get(x, 0, z);
    for (let y = H - 1; y > 0; y--) { const b = this.data[this.idx(x, y, z)]; if (b !== B.AIR && b !== B.CANE) return y; }
    return 0;
  }

  // ---------- the shape of the land ----------
  /** How high the ground is (before caves and lakes are filled). */
  height(x: number, z: number): number {
    const xi = Math.max(0, Math.min(W - 1, Math.floor(x))), zi = Math.max(0, Math.min(D - 1, Math.floor(z)));
    const ci = zi * W + xi;
    const c = this.hcache[ci];
    if (c === c) return c;
    const cont = this.n.fbm2(x / 150, z / 150, 3);
    const hills = this.n2.fbm2(x / 45, z / 45, 3);
    const mMask = smooth(0.08, 0.38, this.n3.fbm2(x / 130 + 40, z / 130 - 70, 2));
    const ridge = 1 - Math.abs(this.n.fbm2(x / 60 + 300, z / 60 + 300, 4));
    let h = SEA + 5 + cont * 14 + hills * 7 + mMask * (ridge * ridge * 95 + 10);
    // lakes and lava lakes: round dips below the water line
    const dip = Math.max(this.waterDip(x, z), this.lavaDip(x, z));
    if (dip > 0) h -= dip * (1 - mMask * 0.7);
    // the edge of the world slopes down to the sea so it doesn't look cut off
    const edge = Math.min(x, z, W - 1 - x, D - 1 - z);
    if (edge < 12) h = SEA - 6 + (h - SEA + 6) * smooth(0, 12, edge);
    h = Math.max(6, Math.min(H - 20, h));
    this.hcache[ci] = h;
    return h;
  }
  private waterDip(x: number, z: number) { const lk = this.n4.fbm2(x / 55, z / 55, 2); return lk > 0.24 ? (lk - 0.24) * 110 : 0; }
  private lavaDip(x: number, z: number) { const lv = this.n2.fbm2(x / 38 + 500, z / 38 - 200, 2); return lv > 0.3 ? (lv - 0.3) * 120 : 0; }
  /** Is this low spot a lava lake (not a water lake)? Never at the edge of the world. */
  hot(x: number, z: number) {
    if (Math.min(x, z, W - 1 - x, D - 1 - z) < 16) return false;
    const l = this.lavaDip(x, z);
    return l > 0 && l >= this.waterDip(x, z);
  }
  /** How thick the trees are (0 none, 1 forest). */
  forest(x: number, z: number) { return smooth(-0.05, 0.35, this.n3.fbm2(x / 70 - 90, z / 70 + 50, 2)); }

  private genChunk(cx: number, cz: number) {
    this.gen[cz * NCX + cx] = 1;
    const x0 = cx * CH, z0 = cz * CH, x1 = Math.min(W, x0 + CH), z1 = Math.min(D, z0 + CH);
    const d = this.data, s = this.seed, n3 = this.n3, n4 = this.n4;
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const h = Math.floor(this.height(x, z));
      const lake = h < SEA;
      // caves only open up to the sky here and there
      const entrance = this.n.n2(x / 30 + 77, z / 30 - 13) > 0.38;
      const hot = lake && this.hot(x, z);
      const fluid = hot ? B.LAVA : B.WATER;
      const wet = (a: number, b: number) => this.height(a, b) < SEA && !this.hot(a, b);
      const nearWater = !lake && h <= SEA + 1 && (wet(x + 2, z) || wet(x - 2, z) || wet(x, z + 2) || wet(x, z - 2));
      const topB = lake ? (hot ? B.STONE : (h < SEA - 4 ? B.GRAVEL : B.SAND)) : h > 150 ? B.SNOW : h > 118 ? B.STONE : nearWater || h <= SEA + 1 ? B.SAND : B.GRASS;
      const under = topB === B.GRASS ? B.DIRT : topB === B.SAND ? B.SAND : topB === B.SNOW ? B.STONE : topB;
      d[this.idx(x, 0, z)] = B.BEDROCK;
      for (let y = 1; y <= h; y++) {
        let b: number = y === h ? topB : y >= h - 3 ? under : B.STONE;
        if (y < 4 && hash3(s, x, y, z) < 0.5) b = B.BEDROCK;
        // caves: long tunnels and a few big caverns, kept away from the lake beds
        if (b !== B.BEDROCK && y > 4 && y < h + 1 - (lake ? 8 : nearWater || !entrance ? 4 : 0)) {
          const a = n3.n3(x / 26, y / 15, z / 26), c = n4.n3(x / 26 + 70, y / 15, z / 26 - 30);
          let cave = a * a + c * c < 0.006;
          if (!cave && y < 50) cave = this.n.n3(x / 38, y / 20, z / 38) > 0.42;
          if (cave) b = y < 11 ? B.LAVA : B.AIR;
        }
        // ores in stone, in little clumps
        if (b === B.STONE) {
          const r = hash3(s + 7, x >> 1, y >> 1, z >> 1);
          if (hash3(s + 9, x, y, z) < 0.62) {
            if (y < 16 && r < 0.006) b = B.DIAMOND_ORE;
            else if (y < 34 && r < 0.016) b = B.GOLD_ORE;
            else if (y < 72 && r < 0.045) b = B.IRON_ORE;
            else if (y < 140 && r > 0.94) b = B.COAL_ORE;
          }
          if (b === B.STONE && y < 60 && hash3(s + 11, x >> 2, y >> 2, z >> 2) < 0.02) b = B.GRAVEL;
        }
        d[this.idx(x, y, z)] = b;
      }
      for (let y = h + 1; y <= SEA && lake; y++) d[this.idx(x, y, z)] = fluid;
      // obsidian where lava meets the air at the edge of lava lakes
      if (hot && h >= SEA - 1) d[this.idx(x, SEA, z)] = B.OBSIDIAN;
      // sugar cane by the water
      if (nearWater && topB !== B.SNOW && hash3(s + 3, x, 0, z) < 0.18) {
        const t = 1 + Math.floor(hash3(s + 4, x, 1, z) * 3);
        for (let y = h + 1; y <= h + t; y++) d[this.idx(x, y, z)] = B.CANE;
      }
    }
    // trees, kept inside the chunk so they never get cut in half
    for (let z = z0 + 2; z < z1 - 2; z++) for (let x = x0 + 2; x < x1 - 2; x++) {
      const h = Math.floor(this.height(x, z));
      if (d[this.idx(x, h, z)] !== B.GRASS) continue;
      const f = this.forest(x, z);
      if (hash3(s + 5, x, 2, z) > 0.004 + f * 0.05) continue;
      if (this.inVillage(x, z, 4)) continue;
      const th = 4 + Math.floor(hash3(s + 6, x, 3, z) * 3);
      for (let y = h + 1; y <= h + th; y++) d[this.idx(x, y, z)] = B.LOG;
      d[this.idx(x, h, z)] = B.DIRT;
      for (let dy = th - 2; dy <= th + 1; dy++) {
        const r = dy >= th ? 1 : 2;
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
          if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && hash3(s, x + dx, h + dy, z + dz) < 0.6) continue;
          const i = this.idx(x + dx, h + 1 + dy - 1, z + dz);
          if (d[i] === B.AIR) d[i] = B.LEAVES;
        }
      }
    }
    // villages
    for (const v of this.villages) for (const hs of v.houses) {
      if (hs.x + hs.w + 1 < x0 || hs.x - 1 >= x1 || hs.z + hs.d + 1 < z0 || hs.z - 1 >= z1) continue;
      this.buildHouse(hs, (x, y, z, b) => { if (x >= x0 && x < x1 && z >= z0 && z < z1 && y > 0 && y < H) d[this.idx(x, y, z)] = b; });
    }
    // the shade map
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      let y = H - 1;
      while (y > 0 && seeThrough(d[this.idx(x, y, z)])) y--;
      this.top[z * W + x] = y;
    }
    this.onGen?.(cx, cz);
  }

  // ---------- villages ----------
  inVillage(x: number, z: number, pad = 0) {
    for (const v of this.villages) for (const h of v.houses) if (x >= h.x - pad && x < h.x + h.w + pad && z >= h.z - pad && z < h.z + h.d + pad) return true;
    return false;
  }
  private planVillages() {
    const r = mulberry(this.seed + 999);
    for (let tries = 0; tries < 400 && this.villages.length < 4; tries++) {
      const x = 30 + Math.floor(r() * (W - 60)), z = 30 + Math.floor(r() * (D - 60));
      const h0 = this.height(x, z);
      if (h0 < SEA + 2 || h0 > SEA + 30) continue;
      let flat = true;
      for (let a = 0; a < 8 && flat; a++) { const hh = this.height(x + Math.cos(a) * 14, z + Math.sin(a) * 14); if (Math.abs(hh - h0) > 5 || hh < SEA + 1) flat = false; }
      if (!flat || this.villages.some((v) => Math.hypot(v.x - x, v.z - z) < 70)) continue;
      const houses: House[] = [{ x: x - 1, z: z - 1, y: Math.floor(h0) + 1, w: 3, d: 3, door: 0, kind: 'well' }];
      const n = 4 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.4, dist = 9 + r() * 4;
        const w = 5 + Math.floor(r() * 2), dd = 5 + Math.floor(r() * 2);
        const hx = Math.round(x + Math.cos(a) * dist - w / 2), hz = Math.round(z + Math.sin(a) * dist - dd / 2);
        // the door faces the well
        const dx = x - (hx + w / 2), dz = z - (hz + dd / 2);
        const door = (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0)) as House['door'];
        houses.push({ x: hx, z: hz, y: Math.floor(this.height(hx + w / 2, hz + dd / 2)) + 1, w, d: dd, door, kind: i === 0 ? 'smith' : 'house' });
      }
      this.villages.push({ x, z, houses });
    }
  }
  /** Builds a house (or the well) through `put`, which may skip blocks outside the chunk. */
  private buildHouse(h: House, put: (x: number, y: number, z: number, b: number) => void) {
    const { x, z, y, w, d } = h;
    if (h.kind === 'well') {
      for (let dx = -1; dx <= w; dx++) for (let dz = -1; dz <= d; dz++) {
        for (let yy = y - 6; yy < y; yy++) put(x + dx, yy, z + dz, B.STONE);
        for (let yy = y; yy < y + 5; yy++) put(x + dx, yy, z + dz, B.AIR);
        put(x + dx, y - 1, z + dz, B.GRAVEL);
      }
      for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < d; dz++) {
        const edge = dx === 0 || dz === 0 || dx === w - 1 || dz === d - 1;
        if (edge) put(x + dx, y, z + dz, B.BRICK);
        else for (let yy = y - 4; yy <= y; yy++) put(x + dx, yy, z + dz, yy === y ? B.AIR : B.WATER);
      }
      for (const [dx, dz] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]]) { put(x + dx, y + 1, z + dz, B.LOG); put(x + dx, y + 2, z + dz, B.LOG); }
      for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < d; dz++) put(x + dx, y + 3, z + dz, B.PLANKS);
      return;
    }
    // foundation down to the ground and air above it
    for (let dx = -1; dx <= w; dx++) for (let dz = -1; dz <= d; dz++) {
      for (let yy = y - 8; yy < y; yy++) put(x + dx, yy, z + dz, dx < 0 || dz < 0 || dx === w || dz === d ? (yy === y - 1 ? B.GRASS : B.DIRT) : B.BRICK);
      for (let yy = y; yy < y + 7; yy++) put(x + dx, yy, z + dz, B.AIR);
    }
    const doorAt = (dx: number, dz: number) => {
      const mx = Math.floor(w / 2), mz = Math.floor(d / 2);
      return (h.door === 0 && dz === 0 && dx === mx) || (h.door === 2 && dz === d - 1 && dx === mx) || (h.door === 3 && dx === 0 && dz === mz) || (h.door === 1 && dx === w - 1 && dz === mz);
    };
    for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < d; dz++) {
      const edgeX = dx === 0 || dx === w - 1, edgeZ = dz === 0 || dz === d - 1;
      put(x + dx, y - 1, z + dz, B.PLANKS);
      if (edgeX || edgeZ) {
        const corner = edgeX && edgeZ;
        for (let yy = 0; yy < 3; yy++) {
          let b: number = corner ? B.LOG : h.kind === 'smith' ? B.BRICK : B.PLANKS;
          if (!corner && yy === 1 && (dx + dz) % 2 === 0) b = B.GLASS;
          if (doorAt(dx, dz) && yy < 2) b = B.AIR;
          put(x + dx, y + yy, z + dz, b);
        }
      }
      // a little pointed roof
      put(x + dx, y + 3, z + dz, B.LOG);
      if (dx > 0 && dx < w - 1 && dz > 0 && dz < d - 1) put(x + dx, y + 4, z + dz, B.PLANKS);
    }
    // inside: a chest of goodies, and a crafting table and furnace in the smithy
    put(x + 1, y, z + 1, B.CHEST);
    if (h.kind === 'smith') { put(x + w - 2, y, z + 1, B.FURNACE); put(x + w - 2, y, z + d - 2, B.TABLE); }
    else put(x + w - 2, y, z + d - 2, B.TABLE);
  }

  private planSpawns() {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 3;
      let best = { x: CX, z: CZ }, found = false;
      for (let r = 100; r > 20 && !found; r -= 6) for (let da = 0; da < 0.5 && !found; da += 0.1) {
        for (const s of [1, -1]) {
          const x = Math.round(CX + Math.cos(a + da * s) * r), z = Math.round(CZ + Math.sin(a + da * s) * r);
          const h = this.height(x, z);
          if (h > SEA + 1.5 && h < 110 && !this.inVillage(x, z, 2)) { best = { x, z }; found = true; break; }
        }
      }
      this.spawns.push({ x: best.x + 0.5, y: 0, z: best.z + 0.5 });
    }
  }
  /** Where a player appears: on the ground near their spot. */
  spawnPoint(i: number) {
    const s = this.spawns[i % this.spawns.length];
    return { x: s.x, y: this.surface(s.x, s.z) + 1, z: s.z };
  }

  /** Steps along a ray, block by block. Returns the first block you can hit, and the face it hit. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
    let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
    let ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
    let tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    while (t <= max) {
      const b = this.get(x, y, z);
      if (b !== B.AIR && !liquid(b) && this.in(x, y, z)) return { x, y, z, nx, ny, nz, t, b };
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }

  /** The colour of the top of a column, for the map. */
  mapColor(x: number, z: number): string {
    const h = this.height(x, z);
    if (h < SEA) return this.hot(x, z) ? '#e0641c' : h < SEA - 5 ? '#2e5fae' : '#3f78c8';
    if (this.inVillage(x, z)) return '#a0763e';
    if (h > 150) return '#f2f4f8';
    if (h > 118) return '#8d8f94';
    if (h <= SEA + 1) return '#dccf8c';
    const f = this.forest(x, z);
    const g = Math.round(150 + (h - SEA) * 1.2 - f * 50);
    return `rgb(${Math.round(70 - f * 30)},${Math.min(200, g)},${Math.round(50 - f * 20)})`;
  }
}

// ---------- walking and swimming ----------
export const PW = 0.3; // half width
export const PH = 1.8;
export const EYE = 1.6;
export const SPEED = 4.4;
const GRAV = 30, JUMP = 9.2;

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean; kx: number; kz: number; water: boolean; lava: boolean; topY: number; landed: number; w: number; h: number }
export const body = (x: number, y: number, z: number, w = PW, h = PH): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: false, kx: 0, kz: 0, water: false, lava: false, topY: y, landed: 0, w, h });

function hits(wd: World, b: Body, x: number, y: number, z: number) {
  const pw = b.w, ph = b.h;
  for (let bx = Math.floor(x - pw); bx <= Math.floor(x + pw - 1e-6); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + ph - 1e-6); by++)
      for (let bz = Math.floor(z - pw); bz <= Math.floor(z + pw - 1e-6); bz++)
        if (wd.solid(bx, by, bz)) return true;
  return false;
}

export interface StepOpts {
  /** 'bot': don't walk off big drops; 'crouch': don't walk off any edge (and go slower). */
  guard?: 'bot' | 'crouch';
  /** Speed multiplier. */
  slow?: number;
  /** Fly through everything (players who are out). */
  ghost?: boolean;
  /** Ghosts: up or down. */
  fly?: number;
}

/** Moves a body one step. `fwd`/`side` are -1…1, `yaw` is the way it faces. Sets b.landed to the fall height when it lands. */
export function step(w: World, b: Body, dt: number, fwd: number, side: number, yaw: number, jump: boolean, o: StepOpts = {}) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  let mx = -sin * fwd + cos * side, mz = -cos * fwd - sin * side;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  if (o.ghost) {
    const sp = 14;
    b.x = Math.max(0, Math.min(W, b.x + mx * sp * dt)); b.z = Math.max(0, Math.min(D, b.z + mz * sp * dt));
    b.y = Math.max(1, Math.min(H + 20, b.y + (o.fly ?? 0) * sp * dt));
    b.vx = b.vy = b.vz = 0; b.landed = 0;
    return;
  }
  const feet = w.get(b.x, b.y + 0.2, b.z), mid = w.get(b.x, b.y + 0.9, b.z);
  b.water = feet === B.WATER || mid === B.WATER;
  b.lava = feet === B.LAVA || mid === B.LAVA;
  const wet = b.water || b.lava;
  let speed = SPEED * (o.slow ?? 1) * (o.guard === 'crouch' ? 0.35 : 1);
  if (wet) speed *= b.lava ? 0.35 : 0.55;
  const accel = b.ground || wet ? 14 : 4;
  b.vx += (mx * speed - b.vx) * Math.min(1, accel * dt);
  b.vz += (mz * speed - b.vz) * Math.min(1, accel * dt);
  b.kx *= Math.pow(0.02, dt); b.kz *= Math.pow(0.02, dt);
  if (wet) {
    // swim up when jumping, sink slowly otherwise
    b.vy = jump ? Math.min(b.vy + 30 * dt, 3.2) : Math.max(b.vy - 12 * dt, -2.2);
    // at the top with your head out: a jump big enough to climb out onto the shore
    if (jump && !liquid(mid) && b.vy >= 0) {
      const fy = Math.floor(b.y + 0.1), r = b.w + 0.25;
      const shore = [[r, 0], [-r, 0], [0, r], [0, -r]].some(([ox, oz]) => !passable(w.get(b.x + ox, fy, b.z + oz)) && passable(w.get(b.x + ox, fy + 1, b.z + oz)));
      if (shore) b.vy = Math.max(b.vy, 7.5);
    }
    b.topY = b.y;
  } else {
    if (jump && b.ground) { b.vy = JUMP; b.ground = false; }
    b.vy = Math.max(-50, b.vy - GRAV * dt);
  }
  const dx = (b.vx + b.kx) * dt, dy = b.vy * dt, dz = (b.vz + b.kz) * dt;
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.25) || 1;
  const wasGround = b.ground;
  b.ground = false;
  b.landed = 0;
  for (let i = 0; i < n; i++) {
    const nx = b.x + dx / n;
    if (!hits(w, b, nx, b.y, b.z) && !(o.guard && wouldFall(w, b, nx, b.z, o.guard, wasGround))) b.x = nx; else { b.vx = 0; b.kx = 0; }
    const nz = b.z + dz / n;
    if (!hits(w, b, b.x, b.y, nz) && !(o.guard && wouldFall(w, b, b.x, nz, o.guard, wasGround))) b.z = nz; else { b.vz = 0; b.kz = 0; }
    const ny = b.y + dy / n;
    if (!hits(w, b, b.x, ny, b.z)) b.y = ny;
    else {
      if (dy < 0) { b.ground = true; b.y = Math.floor(ny) + 1; }
      else b.y = Math.ceil(ny + b.h) - b.h - 0.001;
      b.vy = 0;
      break;
    }
  }
  if (!b.ground && b.vy <= 0 && hits(w, b, b.x, b.y - 0.05, b.z)) b.ground = true;
  if (b.ground) {
    if (!wasGround && !wet) b.landed = Math.max(0, b.topY - b.y);
    b.topY = b.y;
  } else if (b.y > b.topY) b.topY = b.y;
}

function wouldFall(w: World, b: Body, x: number, z: number, guard: 'bot' | 'crouch', ground: boolean) {
  if (guard === 'crouch' && !ground) return false;
  if (b.water || b.lava) return false;
  const depth = guard === 'crouch' ? 1 : 4;
  for (const ox of [-b.w, b.w]) for (const oz of [-b.w, b.w]) for (let d = 1; d <= depth; d++) {
    const k = w.get(Math.floor(x + ox), Math.floor(b.y - d + 0.5), Math.floor(z + oz));
    if (k === B.LAVA) return true;
    if (!passable(k) || k === B.WATER) return false;
  }
  return true;
}

/** Does a block cell overlap a body standing at x, y, z? */
export function overlaps(cx: number, cy: number, cz: number, x: number, y: number, z: number, pw = PW, ph = PH) {
  return cx + 1 > x - pw && cx < x + pw && cy + 1 > y && cy < y + ph && cz + 1 > z - pw && cz < z + pw;
}

/** Where a ray first meets a standing body; -1 if it misses. */
export function rayBody(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number, pad = 0.1, pw = PW, ph = PH) {
  const min = [x - pw - pad, y - pad, z - pw - pad], max = [x + pw + pad, y + ph + pad, z + pw + pad];
  const o = [ox, oy, oz], d = [dx, dy, dz];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return -1; continue; }
    let a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

export const dirOf = (yaw: number, pitch: number) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
