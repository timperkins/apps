// Terrain, resources and trees. Generated from a seed; resources and trees change as they are mined.

/** World size in tiles. 896 × 896 is about 12 times the area of the original 256 × 256. */
export const WORLD = 896;
/** How much bigger (by area) than the original 256 × 256 world. */
const SCALE = (WORLD * WORLD) / (256 * 256);

export const enum Ground { Grass = 0, Dry = 1, Dirt = 2, Sand = 3, Water = 4 }
export const enum Res { None = 0, Owen = 1, Copper = 2, Coal = 3, Stone = 4, Oil = 5, Carbon = 6, Ice = 7, Debris = 8 }

export const RES_ITEM = ['', 'owen-ore', 'copper-ore', 'coal', 'stone', 'crude-oil', 'carbon', 'ice', 'debris'] as const;
export const RES_NAME = ['', 'Owen ore', 'Copper ore', 'Coal', 'Stone', 'Oil patch', 'Carbon', 'Ice', 'Thunder debris'];

/**
 * Owen's page: Sulvise is where you start, and a space platform with thrusters can fly to four new
 * planets. 0 Sulvise, 1 Magmora (lava), 2 Frostholm (ice), 3 Jellora (plants), 4 Voltaris (thunder).
 * On the lava planet the "water" tiles are lava; on Voltaris the only ore is thunder debris.
 */
export const enum Planet { Sulvise = 0, Lava = 1, Ice = 2, Plant = 3, Thunder = 4 }

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

export function fbm(x: number, y: number, seed: number, oct = 4): number {
  let v = 0, amp = 0.5, f = 1, total = 0;
  for (let i = 0; i < oct; i++) {
    v += valueNoise(x * f, y * f, seed + i * 101) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return v / total;
}

type Gen = { ground: Uint8Array; res: Uint8Array; amount: Uint32Array; tree: Uint8Array };
const GEN_CACHE = new Map<string, Gen>();
const genKey = (seed: number, advanced: boolean, planet: number) => `${seed}${advanced ? 'a' : ''}${planet ? 'p' + planet : ''}`;

export class World {
  seed: number;
  /** Advanced mode: everything you need starts close by, with oil and a pond. */
  advanced: boolean;
  ground = new Uint8Array(WORLD * WORLD);
  res = new Uint8Array(WORLD * WORLD);
  amount = new Uint32Array(WORLD * WORLD);
  tree = new Uint8Array(WORLD * WORLD); // 0 none, 1..4 variant
  /** Bumped when ground-cache chunks must redraw (a tile was depleted). */
  dirtyChunks = new Set<number>();
  /** Set by multiplayer hosts to learn which tiles were mined. */
  changed: Set<number> | null = null;
  /** Which planet this is (see Planet). */
  planet: number;

  constructor(seed: number, advanced = false, planet = 0) {
    this.seed = seed;
    this.advanced = advanced;
    this.planet = planet;
    const key = genKey(seed, advanced, planet);
    const hit = GEN_CACHE.get(key);
    if (hit) {
      this.ground.set(hit.ground);
      this.res.set(hit.res);
      this.amount.set(hit.amount);
      this.tree.set(hit.tree);
      return;
    }
    if (planet) this.generatePlanet();
    else this.generate();
    // the big world takes a moment to generate, so remember the last few (title scenes reuse theirs,
    // and saving compares each planet with a fresh copy of it)
    if (GEN_CACHE.size >= 7) GEN_CACHE.delete(GEN_CACHE.keys().next().value!);
    GEN_CACHE.set(key, { ground: this.ground.slice(), res: this.res.slice(), amount: this.amount.slice(), tree: this.tree.slice() });
  }

  idx(x: number, y: number) {
    return y * WORLD + x;
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < WORLD && y < WORLD;
  }

  rand(x: number, y: number, k = 0) {
    return hash(x, y, this.seed + 7919 * k);
  }

  private generate() {
    const s = this.seed;
    const c = WORLD / 2;
    for (let y = 0; y < WORLD; y++) {
      for (let x = 0; x < WORLD; x++) {
        const i = this.idx(x, y);
        const d = Math.hypot(x - c, y - c);
        const edge = Math.min(x, y, WORLD - 1 - x, WORLD - 1 - y);
        let w = fbm(x / 28, y / 28, s + 11);
        if (d < 22) w -= (22 - d) / 30; // keep the start dry
        if (edge < 3) w = 1;
        const m = fbm(x / 18, y / 18, s + 23);
        let g: Ground = Ground.Grass;
        if (w > 0.7) g = Ground.Water;
        else if (w > 0.66) g = Ground.Sand;
        else if (m > 0.62) g = Ground.Dirt;
        else if (m > 0.52) g = Ground.Dry;
        this.ground[i] = g;
        if (g !== Ground.Water) {
          const f = fbm(x / 14, y / 14, s + 37);
          const r = hash(x, y, s + 3);
          const forest = f > 0.6 ? 0.45 : f > 0.52 ? 0.08 : 0.006;
          if (d > 7 && r < forest) this.tree[i] = 1 + Math.floor(hash(x, y, s + 5) * 4);
        }
      }
    }
    // Starting patches, then more scattered further out.
    const start: [Res, number, number, number][] = this.advanced
      ? [[Res.Owen, 9, -5, 5.5], [Res.Copper, -9, -4, 5], [Res.Coal, 3, 9, 4.5], [Res.Stone, -7, 8, 4]]
      : [[Res.Owen, 14, -5, 7], [Res.Copper, -14, -3, 6], [Res.Coal, 3, 13, 5.5], [Res.Stone, -10, 12, 4.5]];
    for (const [r, dx, dy, rad] of start) this.patch(r, c + dx, c + dy, rad, this.advanced ? 1500 : 900);
    if (this.advanced) {
      // a pond for offshore pumps, and an oil field, both a short walk away
      this.pond(c - 20, c + 13, 4.2);
      this.oilField(c + 19, c + 12, 5);
    }
    const kinds = [Res.Owen, Res.Copper, Res.Coal, Res.Stone, Res.Owen, Res.Copper];
    let k = 0;
    const patches = Math.round(26 * SCALE);
    for (let tries = 0; tries < patches * 15 && k < patches; tries++) {
      const px = 10 + Math.floor(hash(tries, 1, s + 91) * (WORLD - 20));
      const py = 10 + Math.floor(hash(tries, 2, s + 91) * (WORLD - 20));
      const d = Math.hypot(px - c, py - c);
      if (d < 40) continue;
      if (this.ground[this.idx(px, py)] === Ground.Water) continue;
      const kind = kinds[k % kinds.length];
      this.patch(kind, px, py, 5 + hash(tries, 3, s + 91) * 6, 900 + d * 25);
      k++;
    }
    if (this.advanced) {
      // more oil out in the wilds
      const fields = Math.round(10 * SCALE);
      for (let tries = 0, made = 0; tries < fields * 15 && made < fields; tries++) {
        const px = 10 + Math.floor(hash(tries, 4, s + 93) * (WORLD - 20));
        const py = 10 + Math.floor(hash(tries, 5, s + 93) * (WORLD - 20));
        if (Math.hypot(px - c, py - c) < 50 || this.ground[this.idx(px, py)] === Ground.Water) continue;
        this.oilField(px, py, 3 + Math.floor(hash(tries, 6, s + 93) * 4));
        made++;
      }
    }
  }

  /** The four new planets: each has its own ground and its own ores, and Owen plates, copper, coal and stone on all of them. */
  private generatePlanet() {
    const p = this.planet;
    const s = this.seed + p * 1009;
    const c = WORLD / 2;
    // how much of each planet is lava/sea, and how thick the trees (or rocks, or crystals) are
    const sea = [0.7, 0.68, 0.72, 0.66, 0.74][p];
    const forest = [0, 0.04, 0.12, 0.55, 0.03][p];
    for (let y = 0; y < WORLD; y++) {
      for (let x = 0; x < WORLD; x++) {
        const i = this.idx(x, y);
        const d = Math.hypot(x - c, y - c);
        const edge = Math.min(x, y, WORLD - 1 - x, WORLD - 1 - y);
        let w = fbm(x / 26, y / 26, s + 11);
        if (d < 24) w -= (24 - d) / 30;
        if (edge < 3) w = 1;
        const m = fbm(x / 18, y / 18, s + 23);
        let g: Ground = Ground.Grass;
        if (w > sea) g = Ground.Water;
        else if (w > sea - 0.04) g = Ground.Sand;
        else if (m > 0.62) g = Ground.Dirt;
        else if (m > 0.52) g = Ground.Dry;
        this.ground[i] = g;
        if (g !== Ground.Water && forest > 0) {
          const f = fbm(x / 14, y / 14, s + 37);
          const r = hash(x, y, s + 3);
          const k = f > 0.6 ? forest : f > 0.5 ? forest * 0.25 : forest * 0.02;
          if (d > 7 && r < k) this.tree[i] = 1 + Math.floor(hash(x, y, s + 5) * 4);
        }
      }
    }
    const R = 1500;
    let start: [Res, number, number, number][];
    let kinds: Res[];
    if (p === Planet.Thunder) {
      // the only ore on the thunder planet: big patches of debris that a recycler turns into everything
      start = [[Res.Debris, 10, -4, 6.5], [Res.Debris, -10, 5, 6]];
      kinds = [Res.Debris];
    } else {
      const own: Res = p === Planet.Lava ? Res.Carbon : p === Planet.Ice ? Res.Ice : Res.Stone;
      start = [[Res.Owen, 10, -6, 4.5], [Res.Copper, -10, -4, 4.5], [Res.Coal, 3, 10, 4], [Res.Stone, -8, 9, 3.5]];
      if (own !== Res.Stone) start.push([own, 14, 7, 5.5]);
      kinds = own !== Res.Stone ? [own, Res.Owen, Res.Copper, own, Res.Coal, Res.Stone] : [Res.Owen, Res.Copper, Res.Coal, Res.Stone];
    }
    for (const [r, dx, dy, rad] of start) this.patch(r, c + dx, c + dy, rad, r === Res.Debris ? R * 3 : R);
    if (p === Planet.Lava) this.pond(c - 18, c + 14, 4.5); // a lava pool close by for offshore pumps
    if (p === Planet.Ice || p === Planet.Plant) this.pond(c - 18, c + 14, 4);
    let k = 0;
    const patches = Math.round(22 * SCALE);
    for (let tries = 0; tries < patches * 15 && k < patches; tries++) {
      const px = 10 + Math.floor(hash(tries, 1, s + 91) * (WORLD - 20));
      const py = 10 + Math.floor(hash(tries, 2, s + 91) * (WORLD - 20));
      const d = Math.hypot(px - c, py - c);
      if (d < 40 || this.ground[this.idx(px, py)] === Ground.Water) continue;
      const kind = kinds[k % kinds.length];
      this.patch(kind, px, py, 5 + hash(tries, 3, s + 91) * 6, (900 + d * 25) * (kind === Res.Debris ? 3 : 1));
      k++;
    }
  }

  private pond(cx: number, cy: number, rad: number) {
    for (let y = Math.floor(cy - rad - 2); y <= cy + rad + 2; y++)
      for (let x = Math.floor(cx - rad - 2); x <= cx + rad + 2; x++) {
        if (!this.inside(x, y)) continue;
        const i = this.idx(x, y);
        const d = Math.hypot(x - cx, (y - cy) * 1.3) + (fbm(x / 3, y / 3, this.seed + 61) - 0.5) * 2;
        if (d < rad) {
          this.ground[i] = Ground.Water;
          this.res[i] = Res.None;
          this.amount[i] = 0;
          this.tree[i] = 0;
        } else if (d < rad + 1.2) {
          this.ground[i] = Ground.Sand;
          this.tree[i] = 0;
        }
      }
  }

  /** A few oil spots, spaced out so pump jacks fit. The amount is how fast it pumps, in %. */
  private oilField(cx: number, cy: number, n: number) {
    let placed = 0;
    for (let k = 0; k < n * 8 && placed < n; k++) {
      const x = Math.round(cx + (hash(k, cx, this.seed + 71) - 0.5) * 12);
      const y = Math.round(cy + (hash(k, cy, this.seed + 73) - 0.5) * 10);
      if (!this.inside(x - 1, y - 1) || !this.inside(x + 2, y + 2)) continue;
      let ok = true;
      for (let j = -2; j <= 3 && ok; j++)
        for (let i = -2; i <= 3 && ok; i++) {
          const t = this.idx(x + i, y + j);
          if (this.res[t] === Res.Oil || this.ground[t] === Ground.Water) ok = false;
        }
      if (!ok) continue;
      const t = this.idx(x, y);
      this.res[t] = Res.Oil;
      this.amount[t] = 60 + Math.floor(hash(x, y, this.seed + 79) * 90);
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) this.tree[this.idx(x + i, y + j)] = 0;
      placed++;
    }
  }

  private patch(kind: Res, cx: number, cy: number, rad: number, rich: number) {
    const s = this.seed + kind * 13;
    for (let y = Math.floor(cy - rad * 1.6); y <= cy + rad * 1.6; y++) {
      for (let x = Math.floor(cx - rad * 1.6); x <= cx + rad * 1.6; x++) {
        if (!this.inside(x, y)) continue;
        const i = this.idx(x, y);
        if (this.ground[i] === Ground.Water) continue;
        const d = Math.hypot(x - cx, y - cy) / rad;
        const n = fbm(x / 4, y / 4, s) * 0.8;
        const v = 1 - d + (n - 0.4);
        if (v <= 0) continue;
        this.res[i] = kind;
        this.amount[i] = Math.max(50, Math.floor(rich * (0.4 + v * 1.6)));
        this.tree[i] = 0;
      }
    }
  }

  /** A meteor's crater: a small, rich patch of ore that everyone sees. */
  oreSplat(kind: Res, cx: number, cy: number, rad: number, rich: number) {
    const before = new Map<number, number>();
    const r = Math.ceil(rad * 1.6);
    for (let y = Math.floor(cy) - r; y <= cy + r; y++)
      for (let x = Math.floor(cx) - r; x <= cx + r; x++) if (this.inside(x, y)) before.set(this.idx(x, y), this.res[this.idx(x, y)] * 1e6 + this.amount[this.idx(x, y)] + this.tree[this.idx(x, y)] * 1e9);
    this.patch(kind, cx, cy, rad, rich);
    for (const [i, v] of before) {
      if (this.res[i] * 1e6 + this.amount[i] + this.tree[i] * 1e9 === v) continue;
      this.changed?.add(i);
      const x = i % WORLD, y = Math.floor(i / WORLD);
      this.dirtyChunks.add(((y >> 5) << 8) | (x >> 5));
    }
  }

  /** Removes one unit of resource; returns true if any was there. */
  mineRes(x: number, y: number): boolean {
    const i = this.idx(x, y);
    if (!this.res[i] || !this.amount[i] || this.res[i] === Res.Oil) return false;
    this.amount[i]--;
    this.changed?.add(i);
    if (this.amount[i] === 0) {
      this.res[i] = Res.None;
      this.dirtyChunks.add(((y >> 5) << 8) | (x >> 5));
    }
    return true;
  }

  walkable(x: number, y: number) {
    if (!this.inside(x, y)) return false;
    const i = this.idx(x, y);
    return this.ground[i] !== Ground.Water && !this.tree[i];
  }

  buildable(x: number, y: number) {
    return this.walkable(x, y);
  }

  /** Saves only the tiles that differ from a fresh world with the same seed (mined ore, cut trees). */
  serialize() {
    const base = baseline(this.seed, this.advanced, this.planet);
    const idx: number[] = [];
    for (let i = 0; i < WORLD * WORLD; i++) {
      if (this.res[i] !== base.res[i] || this.amount[i] !== base.amount[i] || this.tree[i] !== base.tree[i]) idx.push(i);
    }
    // 10 bytes per changed tile: index, amount, res, tree
    const buf = new DataView(new ArrayBuffer(idx.length * 10));
    idx.forEach((i, k) => {
      buf.setUint32(k * 10, i);
      buf.setUint32(k * 10 + 4, this.amount[i]);
      buf.setUint8(k * 10 + 8, this.res[i]);
      buf.setUint8(k * 10 + 9, this.tree[i]);
    });
    return { seed: this.seed, size: WORLD, diff: b64(new Uint8Array(buf.buffer)), adv: this.advanced, ...(this.planet ? { pl: this.planet } : {}) };
  }

  static load(data: { seed: number; size?: number; diff?: string; res?: string; amount?: string; tree?: string; adv?: boolean; pl?: number }): World {
    const w = new World(data.seed, !!data.adv, data.pl ?? 0);
    if (data.diff && data.size === WORLD) {
      const bytes = unb64(data.diff);
      const v = new DataView(bytes.buffer);
      for (let o = 0; o + 10 <= bytes.length; o += 10) {
        const i = v.getUint32(o);
        if (i >= WORLD * WORLD) continue;
        w.amount[i] = v.getUint32(o + 4);
        w.res[i] = v.getUint8(o + 8);
        w.tree[i] = v.getUint8(o + 9);
      }
    } else if (data.res && data.amount && data.tree) {
      // a save from the old, smaller world: lay it over the top-left corner where its buildings are
      const old = Math.round(Math.sqrt(unb64(data.res).length));
      const res = unb64(data.res), tree = unb64(data.tree), amount = new Uint32Array(unb64(data.amount).buffer);
      for (let y = 0; y < old && y < WORLD; y++) {
        for (let x = 0; x < old && x < WORLD; x++) {
          const j = y * old + x, i = y * WORLD + x;
          w.res[i] = res[j];
          w.amount[i] = amount[j];
          w.tree[i] = tree[j];
        }
      }
    }
    return w;
  }
}

export function b64(a: Uint8Array): string {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < a.length; i += CH) s += String.fromCharCode(...a.subarray(i, i + CH));
  return btoa(s);
}

export function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A fresh world for a seed and planet, from the cache, so saving doesn't have to regenerate it every time. */
function baseline(seed: number, advanced: boolean, planet: number): Gen {
  const hit = GEN_CACHE.get(genKey(seed, advanced, planet));
  if (hit) return hit;
  new World(seed, advanced, planet);
  return GEN_CACHE.get(genKey(seed, advanced, planet))!;
}
