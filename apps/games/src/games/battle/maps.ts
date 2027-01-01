// Battle's 20 maps, from Tim's handwritten page ("you have 20 maps"). No DOM here: the host's game and every
// screen build the same map from its number, so only the number goes over the network.
//
// A map is a list of boxes (walls, crates, rocks, tree trunks, rooftops, stairs...) you can't walk through but can
// stand on, plus chest spots, loot spots and spawn points. Units are meters; y is up.

export type Kind = 'crate' | 'wall' | 'rock' | 'trunk' | 'slab' | 'stair' | 'glow' | 'hay' | 'car' | 'ice' | 'candy' | 'stone' | 'bones';
export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; k: Kind; c?: string }
/** Lava hurts, water slows you down. */
export interface Zone { x: number; z: number; r: number; kind: 'lava' | 'water' }
export type TreeStyle = 'round' | 'pine' | 'palm' | 'cactus' | 'mush' | 'candy' | 'dead' | 'jungle' | 'coral';

export interface Theme {
  ground: string; ground2: string; wall: string; accent: string; rock: string;
  skyTop: string; skyBottom: string; fog: string; fogDensity: number;
  sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number;
  tree: TreeStyle; night?: boolean;
}

export interface MapDef {
  name: string; icon: string; about: string; half: number; theme: Theme;
  /** Moon: floaty jumps. */
  gravity?: number;
  /** Sky Islands: no ground, fall off and you're out. */
  void?: boolean;
  build(b: Builder, rnd: () => number): void;
}

export const PLAYER_R = 0.35, PLAYER_H = 1.75, STEP_UP = 0.55;

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Builder {
  boxes: Box[] = [];
  zones: Zone[] = [];
  chests: [number, number, number][] = [];
  spots: [number, number, number][] = [];
  trees: [number, number, number][] = [];
  constructor(public half: number, public isVoid = false, private rnd: () => number = Math.random) {}

  box(x: number, z: number, w: number, d: number, h: number, k: Kind, y0 = 0, c?: string) {
    const b: Box = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, k, c };
    this.boxes.push(b);
    return b;
  }
  crate(x: number, z: number, s = 1.3, stack = 1) { for (let i = 0; i < stack; i++) this.box(x, z, s, s, s, 'crate', i * s); }
  rock(x: number, z: number, r: number, h = r * 1.2) { this.box(x, z, r * 2, r * 1.7, h, 'rock'); }
  tree(x: number, z: number, h = 3.2, y = 0) { this.box(x, z, 0.6, 0.6, h, 'trunk', y); this.trees.push([x, y + h, z]); }
  hay(x: number, z: number) { this.box(x, z, 1.6, 1.2, 1.1, 'hay'); }
  car(x: number, z: number, along: boolean) { this.box(x, z, along ? 4.2 : 1.9, along ? 1.9 : 4.2, 1.5, 'car'); }
  chest(x: number, z: number, y = 0) { this.chests.push([x, y, z]); }
  spot(x: number, z: number, y = 0) { this.spots.push([x, y, z]); }
  water(x: number, z: number, r: number) { this.zones.push({ x, z, r, kind: 'water' }); }
  lava(x: number, z: number, r: number) { this.zones.push({ x, z, r, kind: 'lava' }); }

  /** A straight wall from (x0, z0) to (x1, z1), along x or z. */
  wall(x0: number, z0: number, x1: number, z1: number, h = 3, k: Kind = 'wall', t = 0.5) {
    if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) this.box((x0 + x1) / 2, z0, Math.abs(x1 - x0), t, h, k);
    else this.box(x0, (z0 + z1) / 2, t, Math.abs(z1 - z0), h, k);
  }

  /** Steps going up toward dir from (x, z): n steps of 0.5 m. Returns where the top step ends. */
  stairs(x: number, z: number, dir: 'n' | 's' | 'e' | 'w', n: number, w = 1.6, k: Kind = 'stair', y0 = 0) {
    const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0, dz = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
    const d = 0.75;
    for (let i = 0; i < n; i++) {
      const cx = x + dx * (i + 0.5) * d, cz = z + dz * (i + 0.5) * d;
      this.box(cx, cz, dx ? d : w, dz ? d : w, (i + 1) * 0.5, k, y0);
    }
    return [x + dx * n * d, z + dz * n * d] as const;
  }

  /** A house: four walls with doorways, a flat roof you can stand on, stairs up the outside, a chest inside. */
  house(x: number, z: number, w: number, d: number, h = 3.2, doors = 'ns', roofStairs = true, k: Kind = 'wall', c?: string) {
    const t = 0.4, door = 1.8, dh = 2.3;
    const side = (s: 'n' | 's' | 'e' | 'w') => {
      const alongX = s === 'n' || s === 's';
      const len = alongX ? w : d;
      const cx = s === 'e' ? x + w / 2 : s === 'w' ? x - w / 2 : x, cz = s === 's' ? z + d / 2 : s === 'n' ? z - d / 2 : z;
      if (!doors.includes(s)) { this.box(cx, cz, alongX ? len + t : t, alongX ? t : len + t, h, k, 0, c); return; }
      const part = (len - door) / 2;
      for (const sgn of [-1, 1]) {
        const off = sgn * (door / 2 + part / 2);
        this.box(alongX ? cx + off : cx, alongX ? cz : cz + off, alongX ? part + t : t, alongX ? t : part + t, h, k, 0, c);
      }
      this.box(cx, cz, alongX ? door : t, alongX ? t : door, h - dh, k, dh, c);
    };
    side('n'); side('s'); side('e'); side('w');
    this.box(x, z, w + t, d + t, 0.3, 'slab', h);
    this.chest(x, z);
    if (roofStairs) {
      // up the outside of the south wall, ending beside the roof and clear of the south door
      const steps = Math.round(h / 0.5);
      this.stairs(x + w / 2 - 1.6 + steps * 0.75, z + d / 2 + 0.9, 'w', steps, 1.4);
      this.spot(x - w / 4, z - d / 4, h + 0.3);
    }
  }

  /** A lookout: a platform on four posts with stairs up one side and loot on top. */
  tower(x: number, z: number, h = 4, s = 4, k: Kind = 'wall') {
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(x + px * (s / 2 - 0.25), z + pz * (s / 2 - 0.25), 0.5, 0.5, h, k);
    this.box(x, z, s, s, 0.3, 'slab', h);
    const n = Math.round(h / 0.5);
    this.stairs(x + s / 2 + 0.75, z + s / 2 - 1 + n * 0.75, 'n', n, 1.3);
    this.spot(x, z, h + 0.3);
  }

  /** Is (x, z) clear of every box (with a margin) and every zone? */
  clear(x: number, z: number, m = 1.2) {
    if (Math.abs(x) > this.half - 2 || Math.abs(z) > this.half - 2) return false;
    for (const b of this.boxes) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m && b.y0 < 2) return false;
    for (const zn of this.zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + m) return false;
    return true;
  }

  /** A random clear spot on the ground. */
  free(m = 1.2, minR = 0, maxR = this.half - 3): [number, number] | null {
    for (let i = 0; i < 80; i++) {
      const a = this.rnd() * Math.PI * 2, r = minR + Math.sqrt(this.rnd()) * (maxR - minR);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.clear(x, z, m)) return [x, z];
    }
    return null;
  }

  /** n of something at random clear places. */
  scatter(n: number, f: (x: number, z: number) => void, m = 2, minR = 0) {
    for (let i = 0; i < n; i++) { const p = this.free(m, minR); if (p) f(p[0], p[1]); }
  }
}

// ---------- the 20 maps ----------

const T = (t: Partial<Theme> & Pick<Theme, 'ground' | 'ground2' | 'wall' | 'tree'>): Theme => ({
  accent: '#c9a227', rock: '#8a8780', skyTop: '#4a90d9', skyBottom: '#cfe8ff', fog: '#cfe8ff', fogDensity: 0.006,
  sun: '#fff4dc', sunI: 2.6, hemiSky: '#dceeff', hemiGround: '#6a5a40', hemiI: 1.6, ...t,
});

export const MAPS: MapDef[] = [
  {
    name: 'Meadow', icon: '🌼', about: 'Green fields, crates and trees.', half: 34,
    theme: T({ ground: '#6fae4f', ground2: '#5c9842', wall: '#b9a07a', tree: 'round' }),
    build(b, r) {
      b.house(-14, -12, 8, 6, 3.2, 'ns'); b.house(15, 12, 7, 7, 3.2, 'ew');
      b.tower(14, -16, 4.5); b.tower(-16, 15, 4);
      b.scatter(22, (x, z) => b.tree(x, z, 2.8 + r()), 2.5);
      b.scatter(12, (x, z) => b.crate(x, z, 1.3, r() < 0.3 ? 2 : 1));
      b.scatter(5, (x, z) => b.hay(x, z));
      b.water(0, 0, 4);
    },
  },
  {
    name: 'Desert Ruins', icon: '🏜️', about: 'Broken sandstone walls and cactus.', half: 36,
    theme: T({ ground: '#e3c27a', ground2: '#d4ad62', wall: '#c9a066', rock: '#b88a56', tree: 'cactus', skyTop: '#5aa8e8', skyBottom: '#ffe9c0', fog: '#f4ddb0', sun: '#fff0c8', sunI: 3 }),
    build(b, r) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, rad = 10 + r() * 18;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad, len = 3 + r() * 6, h = 1.2 + r() * 2.5;
        if (r() < 0.5) b.wall(x - len / 2, z, x + len / 2, z, h); else b.wall(x, z - len / 2, x, z + len / 2, h);
      }
      b.house(0, 0, 7, 7, 3.5, 'nsew');
      b.tower(-20, -20, 5); b.tower(20, 20, 5);
      b.scatter(14, (x, z) => b.tree(x, z, 2 + r() * 1.2), 2);
      b.scatter(8, (x, z) => b.rock(x, z, 0.8 + r() * 1.2));
      b.scatter(6, (x, z) => b.crate(x, z));
    },
  },
  {
    name: 'Snowy Peaks', icon: '🏔️', about: 'Snow, pine trees and big boulders.', half: 34,
    theme: T({ ground: '#eef3f8', ground2: '#dbe6f0', wall: '#7a6a5a', rock: '#8e98a4', tree: 'pine', skyTop: '#8ab0d8', skyBottom: '#eef4fa', fog: '#e8eef5', fogDensity: 0.012, sun: '#ffffff', sunI: 2.2 }),
    build(b, r) {
      b.house(-12, 10, 7, 6, 3.2, 'ew'); b.house(12, -10, 6, 6, 3, 'ns');
      b.tower(0, -20, 5);
      b.scatter(10, (x, z) => b.rock(x, z, 1.2 + r() * 2.2, 1.5 + r() * 3));
      b.scatter(26, (x, z) => b.tree(x, z, 3.5 + r() * 1.5), 2.5);
      b.scatter(6, (x, z) => b.crate(x, z));
      b.box(18, 18, 2.4, 2.4, 1.2, 'ice'); b.box(-18, -18, 2.4, 2.4, 1.2, 'ice');
    },
  },
  {
    name: 'Lava Lands', icon: '🌋', about: 'Black rock and glowing lava pools. Don’t step in the lava!', half: 34,
    theme: T({ ground: '#3a3230', ground2: '#2a2422', wall: '#4a3c38', rock: '#3c3434', tree: 'dead', skyTop: '#3a1a14', skyBottom: '#d0603a', fog: '#7a3a28', fogDensity: 0.014, sun: '#ffb080', sunI: 2, hemiSky: '#ff9a70', hemiGround: '#401010', hemiI: 1.4 }),
    build(b, r) {
      b.lava(0, 0, 5); b.lava(-16, 12, 3.5); b.lava(17, -10, 4); b.lava(10, 20, 3);
      b.tower(-14, -16, 5, 4, 'stone'); b.tower(16, 14, 4.5, 4, 'stone');
      b.scatter(16, (x, z) => b.rock(x, z, 1 + r() * 2, 1 + r() * 3.5));
      b.scatter(8, (x, z) => b.tree(x, z, 2.5 + r()), 2);
      b.scatter(8, (x, z) => b.crate(x, z));
    },
  },
  {
    name: 'City Block', icon: '🏙️', about: 'Streets, cars and rooftops to climb.', half: 36,
    theme: T({ ground: '#5a5e64', ground2: '#4a4e54', wall: '#b8aca0', accent: '#f0c43a', tree: 'round' }),
    build(b, r) {
      const cols = ['#c87a5a', '#a8b4c4', '#d8c8a0', '#8aa08a', '#c4a0b8'];
      for (const [x, z] of [[-18, -18], [0, -18], [18, -18], [-18, 18], [0, 18], [18, 18], [-18, 0], [18, 0]] as const) {
        b.house(x, z, 9, 8, 4 + Math.floor(r() * 3) * 0.5, x === 0 ? 'ns' : 'ew', true, 'wall', cols[Math.floor(r() * cols.length)]);
      }
      for (let i = 0; i < 7; i++) { const p = b.free(2); if (p) b.car(p[0], p[1], r() < 0.5); }
      b.scatter(8, (x, z) => b.crate(x, z, 1.1));
      b.scatter(6, (x, z) => b.tree(x, z, 3), 2.5);
    },
  },
  {
    name: 'Castle Courtyard', icon: '🏰', about: 'Stone walls, towers at the corners and a keep in the middle.', half: 34,
    theme: T({ ground: '#7aa05a', ground2: '#a09a88', wall: '#9a948a', tree: 'round', accent: '#7a2a2a' }),
    build(b, r) {
      const W = 22;
      for (const s of [-1, 1]) {
        b.box(0 + s * 8, -W, 12, 1, 4, 'stone'); b.box(0 + s * 8, W, 12, 1, 4, 'stone');
        b.box(-W, s * 8, 1, 12, 4, 'stone'); b.box(W, s * 8, 1, 12, 4, 'stone');
      }
      for (const [x, z] of [[-W, -W], [W, -W], [-W, W], [W, W]]) b.tower(x * 0.9, z * 0.9, 5, 4.5, 'stone');
      b.house(0, 0, 8, 8, 4.5, 'nsew', true, 'stone');
      b.scatter(10, (x, z) => b.crate(x, z), 2, 6);
      b.scatter(5, (x, z) => b.hay(x, z), 2, 6);
      b.scatter(12, (x, z) => b.tree(x, z, 3 + r()), 2.5, 25);
      b.water(-10, 10, 3);
    },
  },
  {
    name: 'Jungle', icon: '🌴', about: 'Thick trees, vines and old temple stones.', half: 32,
    theme: T({ ground: '#3e7a32', ground2: '#2f6428', wall: '#7a8a6a', rock: '#6a7a5a', tree: 'jungle', skyTop: '#5ab0a0', skyBottom: '#d8f0c8', fog: '#a8d098', fogDensity: 0.02, hemiGround: '#2a4020' }),
    build(b, r) {
      b.house(0, 0, 7, 7, 3.5, 'nsew', true, 'stone');
      b.tower(-14, 12, 5, 4, 'stone');
      b.water(14, -12, 5); b.water(-12, -14, 3);
      b.scatter(40, (x, z) => b.tree(x, z, 4 + r() * 2), 2);
      b.scatter(10, (x, z) => b.rock(x, z, 0.8 + r()));
      b.scatter(6, (x, z) => b.crate(x, z));
    },
  },
  {
    name: 'Beach', icon: '🏖️', about: 'Sand, palm trees, huts and the sea.', half: 34,
    theme: T({ ground: '#f0dca0', ground2: '#e4cc88', wall: '#c8a070', tree: 'palm', skyTop: '#3aa0f0', skyBottom: '#d8f4ff', fog: '#d8f0ff' }),
    build(b, r) {
      b.water(-24, 0, 12); b.water(-20, 20, 8); b.water(-20, -20, 8);
      b.house(10, -12, 5, 5, 3, 'ws', false); b.house(12, 10, 5, 5, 3, 'wn', false); b.house(22, 0, 5, 5, 3, 'w', true);
      b.tower(-4, 0, 4, 3.5);
      b.scatter(16, (x, z) => b.tree(x, z, 4 + r()), 2.5);
      b.scatter(8, (x, z) => b.crate(x, z, 1.1));
      b.scatter(6, (x, z) => b.rock(x, z, 0.7 + r()));
    },
  },
  {
    name: 'Moon Base', icon: '🌙', about: 'Low gravity! Big floaty jumps between craters and domes.', half: 34, gravity: 0.4,
    theme: T({ ground: '#a4a4a8', ground2: '#8a8a90', wall: '#d8dce4', accent: '#4ab0ff', rock: '#7a7a80', tree: 'dead', skyTop: '#05050c', skyBottom: '#1a1a2a', fog: '#10101c', fogDensity: 0.006, sun: '#ffffff', sunI: 3, hemiSky: '#8890b0', hemiGround: '#202028', hemiI: 1.2, night: true }),
    build(b, r) {
      b.house(-12, -10, 8, 8, 3.5, 'nsew'); b.house(12, 12, 8, 6, 3.5, 'ew');
      b.tower(14, -14, 6); b.tower(-14, 14, 6);
      for (let i = 0; i < 6; i++) b.box(-4 + i * 1.6, 4, 1.4, 1.4, 1 + i * 0.9, 'glow', 0, '#4ab0ff');
      b.scatter(16, (x, z) => b.rock(x, z, 1 + r() * 1.6, 0.6 + r() * 1.6));
      b.scatter(8, (x, z) => b.crate(x, z));
    },
  },
  {
    name: 'Candy Land', icon: '🍭', about: 'Gumdrops, candy blocks and lollipop trees.', half: 32,
    theme: T({ ground: '#ffc4e0', ground2: '#ffb0d4', wall: '#ff7eb6', accent: '#7ed0ff', rock: '#b48aff', tree: 'candy', skyTop: '#ff9ad0', skyBottom: '#fff0f8', fog: '#ffe0f0', hemiGround: '#a05080' }),
    build(b, r) {
      const cols = ['#ff7eb6', '#7ed0ff', '#ffe066', '#9aff9a', '#c89aff'];
      b.house(0, 0, 8, 8, 3.5, 'nsew', true, 'candy');
      b.tower(-14, -14, 4.5, 4, 'candy'); b.tower(14, 14, 4.5, 4, 'candy');
      b.scatter(20, (x, z) => { const s = 1 + r() * 1.4; b.box(x, z, s, s, s * (0.8 + r()), 'candy', 0, cols[Math.floor(r() * cols.length)]); });
      b.scatter(18, (x, z) => b.tree(x, z, 3 + r() * 1.5), 2.5);
    },
  },
  {
    name: 'Pirate Cove', icon: '🏴‍☠️', about: 'Docks, barrels and a beached pirate ship.', half: 34,
    theme: T({ ground: '#d8c088', ground2: '#c8ac70', wall: '#7a5534', tree: 'palm', skyTop: '#4a90d9', skyBottom: '#f0f8ff' }),
    build(b, r) {
      b.water(0, -24, 13); b.water(-22, -14, 7);
      // the ship: a long hull with a deck you can climb onto
      b.box(10, -6, 4, 14, 2.2, 'wall', 0); b.box(10, -6, 4.2, 14.2, 0.3, 'slab', 2.2);
      b.stairs(7.2, 0, 'n', 5, 1.4);
      b.box(10, -10, 0.4, 0.4, 7, 'trunk'); b.box(10, -3, 0.4, 0.4, 6, 'trunk');
      b.chest(10, -7, 2.5); b.spot(10, -12, 2.5);
      // the dock
      b.box(-6, -10, 3, 12, 0.5, 'slab');
      b.house(-14, 12, 7, 6, 3.2, 'ns'); b.house(14, 16, 6, 6, 3, 'ew');
      b.scatter(10, (x, z) => b.crate(x, z, 1.1, r() < 0.3 ? 2 : 1));
      b.scatter(12, (x, z) => b.tree(x, z, 4), 2.5, 8);
    },
  },
  {
    name: 'Farm', icon: '🚜', about: 'Barns, hay bales and fences.', half: 36,
    theme: T({ ground: '#8ab050', ground2: '#a8884a', wall: '#b03a2a', tree: 'round' }),
    build(b, r) {
      b.house(-12, -10, 10, 8, 4.5, 'ns'); b.house(14, 10, 6, 6, 3, 'ew');
      b.tower(16, -16, 6, 3.5); // the silo lookout
      for (let i = -3; i <= 3; i++) { b.box(i * 4, 22, 3, 0.2, 1, 'crate'); b.box(-24, i * 4, 0.2, 3, 1, 'crate'); }
      b.scatter(18, (x, z) => b.hay(x, z));
      b.scatter(8, (x, z) => b.tree(x, z, 3.5), 2.5);
      b.car(4, -4, true);
      b.water(0, 10, 3);
    },
  },
  {
    name: 'Frozen Lake', icon: '⛸️', about: 'A frozen lake with ice blocks, snowmen and a cabin.', half: 32,
    theme: T({ ground: '#bfe0f0', ground2: '#a8d4ea', wall: '#8a6a4a', rock: '#c8dcea', tree: 'pine', skyTop: '#6a90c0', skyBottom: '#e0f0ff', fog: '#d8e8f8', fogDensity: 0.012 }),
    build(b, r) {
      b.house(0, -16, 7, 6, 3.2, 'ns');
      b.scatter(22, (x, z) => { const s = 1 + r() * 1.5; b.box(x, z, s, s, 1 + r() * 1.8, 'ice'); });
      b.scatter(16, (x, z) => b.tree(x, z, 3.5 + r()), 2.5, 18);
      b.tower(16, 12, 4); b.tower(-16, 12, 4);
    },
  },
  {
    name: 'Neon Arena', icon: '💡', about: 'A glowing arena at night with ramps of steps and cover blocks.', half: 30,
    theme: T({ ground: '#202034', ground2: '#2a2a44', wall: '#3a3a5a', accent: '#ff3cf0', rock: '#3a3a5a', tree: 'dead', skyTop: '#05051a', skyBottom: '#2a0a4a', fog: '#1a0a30', fogDensity: 0.01, sun: '#a0a0ff', sunI: 1.4, hemiSky: '#8a6aff', hemiGround: '#200a30', hemiI: 1.6, night: true }),
    build(b) {
      const cols = ['#ff3cf0', '#3cf0ff', '#f0ff3c', '#3cff7a'];
      // a symmetric arena: four corner forts, four cover blocks, a raised middle
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        b.tower(sx * 18, sz * 18, 4, 5, 'wall');
        b.box(sx * 9, sz * 9, 2.5, 2.5, 1.6, 'glow', 0, cols[(sx + 1) / 2 + (sz + 1)]);
        b.box(sx * 20, 0, 1, 6, 2, 'glow', 0, cols[1]); b.box(0, sz * 20, 6, 1, 2, 'glow', 0, cols[0]);
        b.chest(sx * 9 + sx * 2, sz * 9 - sz * 2);
      }
      b.box(0, 0, 8, 8, 1.5, 'slab');
      b.stairs(0, 6, 'n', 3, 2); b.stairs(0, -6, 's', 3, 2);
      b.chest(0, 0, 1.5);
    },
  },
  {
    name: 'Pyramid', icon: '🔺', about: 'Climb the giant stepped pyramid in the middle of the desert.', half: 36,
    theme: T({ ground: '#e8c880', ground2: '#d8b468', wall: '#d8b070', rock: '#c09858', tree: 'cactus', skyTop: '#4a9ae0', skyBottom: '#fff0d0', fog: '#f8e4c0', sunI: 3 }),
    build(b, r) {
      for (let i = 0; i < 7; i++) { const s = 18 - i * 2.4; b.box(0, 0, s, s, 0.5, 'stone', i * 0.5, '#d8b070'); }
      b.chest(0, 0, 3.5); b.spot(4, 4, 2); b.spot(-4, -4, 2);
      for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) { b.box(x, z, 1.4, 1.4, 5, 'stone'); b.chest(x + 2, z); }
      b.scatter(12, (x, z) => b.tree(x, z, 2 + r()), 2, 12);
      b.scatter(10, (x, z) => b.rock(x, z, 0.7 + r()), 2, 12);
      b.scatter(6, (x, z) => b.crate(x, z), 2, 12);
    },
  },
  {
    name: 'Swamp', icon: '🐸', about: 'Muddy water slows you down. Hide behind the old trees.', half: 32,
    theme: T({ ground: '#5a6a3a', ground2: '#4a5a30', wall: '#5a4a34', rock: '#5a5a48', tree: 'dead', skyTop: '#6a7a6a', skyBottom: '#c8d0b0', fog: '#9aa888', fogDensity: 0.024, hemiGround: '#303820' }),
    build(b, r) {
      for (let i = 0; i < 9; i++) { const p = b.free(1); if (p) b.water(p[0], p[1], 3 + r() * 4); }
      b.house(-12, 12, 6, 6, 3, 'ns'); b.tower(12, -12, 4);
      b.scatter(26, (x, z) => b.tree(x, z, 3.5 + r() * 1.5), 2);
      b.scatter(8, (x, z) => b.rock(x, z, 0.8 + r()));
      b.scatter(6, (x, z) => b.crate(x, z));
    },
  },
  {
    name: 'Junkyard', icon: '🚗', about: 'Piles of old cars and crates to climb.', half: 34,
    theme: T({ ground: '#7a6a54', ground2: '#6a5a46', wall: '#6a6e74', rock: '#5a5048', tree: 'dead', skyTop: '#7a9ab8', skyBottom: '#e8dcc8', fog: '#d8ccb8', fogDensity: 0.01 }),
    build(b, r) {
      for (let i = 0; i < 18; i++) {
        const p = b.free(2.2); if (!p) continue;
        const along = r() < 0.5;
        b.car(p[0], p[1], along);
        if (r() < 0.4) b.box(p[0], p[1], along ? 3.6 : 1.7, along ? 1.7 : 3.6, 1.3, 'car', 1.5);
      }
      b.tower(0, 0, 5, 5);
      b.scatter(14, (x, z) => b.crate(x, z, 1.3, 1 + Math.floor(r() * 3)));
      b.house(-18, 16, 7, 5, 3, 'ns');
    },
  },
  {
    name: 'Sky Islands', icon: '☁️', about: 'Floating islands joined by bridges. Fall off and you’re out!', half: 36, void: true,
    theme: T({ ground: '#7ac05a', ground2: '#6aa84a', wall: '#a08a6a', rock: '#9a8a7a', tree: 'round', skyTop: '#5aa0f0', skyBottom: '#ffffff', fog: '#e8f4ff', fogDensity: 0.006 }),
    build(b, r) {
      const isl: [number, number, number][] = [[0, 0, 9], [-22, -12, 6.5], [22, -12, 6.5], [-14, 20, 6.5], [16, 20, 6.5], [0, -26, 5.5]];
      for (const [x, z, s] of isl) {
        b.box(x, z, s * 2, s * 2, 3, 'slab', -3, '#7ac05a');
        b.box(x, z, s * 1.5, s * 1.5, 3, 'rock', -6);
        b.chest(x + s * 0.4, z - s * 0.3);
        b.spot(x - s * 0.4, z + s * 0.4); b.spot(x + s * 0.5, z + s * 0.5); b.spot(x - s * 0.5, z - s * 0.5);
        if (s < 9) { b.tree(x - s * 0.5, z, 3); b.crate(x, z + s * 0.5); }
      }
      const bridge = (ax: number, az: number, bx: number, bz: number) => {
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
        for (let i = 0; i <= n; i++) b.box(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 2.2, 2.2, 0.3, 'crate', -0.3);
      };
      bridge(-7, -3, -17, -9); bridge(7, -3, 17, -9); bridge(-5, 7, -11, 15); bridge(5, 7, 12, 15); bridge(0, -9, 0, -21);
      b.tower(0, 0, 4, 4);
      for (const [x, z] of [[-10, -8], [10, -8]]) b.crate(x, z);
      void r;
    },
  },
  {
    name: 'Maze', icon: '🧩', about: 'Hedge walls everywhere. Who’s around the corner?', half: 30,
    theme: T({ ground: '#8ab86a', ground2: '#9a8a6a', wall: '#3a7a3a', tree: 'round' }),
    build(b, r) {
      // a maze carved out of a 9x9 grid of 6 m cells
      const N = 9, C = 6, o = -((N * C) / 2);
      const seen = new Set<number>(), open = new Set<string>();
      const stack: [number, number][] = [[4, 4]];
      seen.add(4 * N + 4);
      while (stack.length) {
        const [cx, cz] = stack[stack.length - 1];
        const nb = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => [cx + dx, cz + dz] as const).filter(([x, z]) => x >= 0 && z >= 0 && x < N && z < N && !seen.has(x * N + z));
        if (!nb.length) { stack.pop(); continue; }
        const [nx, nz] = nb[Math.floor(r() * nb.length)];
        open.add(`${Math.min(cx, nx)},${Math.min(cz, nz)},${nx !== cx ? 'x' : 'z'}`);
        seen.add(nx * N + nz);
        stack.push([nx, nz]);
      }
      // knock out extra walls so there are loops
      for (let i = 0; i < 22; i++) open.add(`${Math.floor(r() * (N - 1))},${Math.floor(r() * (N - 1))},${r() < 0.5 ? 'x' : 'z'}`);
      for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
        if (x < N - 1 && !open.has(`${x},${z},x`)) b.box(o + (x + 1) * C, o + z * C + C / 2, 0.8, C + 0.8, 2.6, 'wall');
        if (z < N - 1 && !open.has(`${x},${z},z`)) b.box(o + x * C + C / 2, o + (z + 1) * C, C + 0.8, 0.8, 2.6, 'wall');
        if ((x * 7 + z * 3) % 4 === 0) b.chest(o + x * C + C / 2, o + z * C + C / 2);
        else if ((x + z) % 2 === 0) b.spot(o + x * C + C / 2 + 1, o + z * C + C / 2 - 1);
      }
    },
  },
  {
    name: 'Mushroom Forest', icon: '🍄', about: 'Giant mushrooms you can jump on, in a misty forest.', half: 32,
    theme: T({ ground: '#5a8a4a', ground2: '#6a5a8a', wall: '#8a6a9a', rock: '#7a6a8a', tree: 'mush', skyTop: '#6a5aa0', skyBottom: '#f0d8ff', fog: '#c8b0e0', fogDensity: 0.018, hemiSky: '#f0d0ff' }),
    build(b, r) {
      // big mushrooms: a stem and a wide cap you can stand on, low ones as steps up to tall ones
      for (let i = 0; i < 9; i++) {
        const p = b.free(4); if (!p) continue;
        const h = 1.4 + (i % 3) * 1.2;
        b.box(p[0], p[1], 0.9, 0.9, h, 'trunk', 0, '#f0e8d8');
        b.box(p[0], p[1], 3.4, 3.4, 0.5, 'slab', h, i % 2 ? '#e0443c' : '#9a5ae0');
        b.spot(p[0], p[1], h + 0.5);
        if (h > 2) b.box(p[0] + 2.4, p[1], 1.4, 1.4, h - 1.1, 'rock');
      }
      b.house(0, 0, 6, 6, 3.2, 'nsew', true, 'wall');
      b.scatter(22, (x, z) => b.tree(x, z, 2.5 + r() * 2), 2);
      b.scatter(6, (x, z) => b.crate(x, z));
    },
  },
];

// ---------- a built map, and moving around in it ----------

const CELL = 4;

export class World {
  def: MapDef;
  half: number;
  boxes: Box[];
  zones: Zone[];
  chests: [number, number, number][];
  spots: [number, number, number][];
  spawns: [number, number, number][];
  trees: [number, number, number][];
  gravity: number;
  private grid = new Map<number, number[]>();

  constructor(public index: number) {
    this.def = MAPS[((index % MAPS.length) + MAPS.length) % MAPS.length];
    const r = rng(1000 + index * 7919);
    const b = new Builder(this.def.half, !!this.def.void, r);
    this.def.build(b, r);
    // chests and loot spread around wherever there's room
    if (!this.def.void) {
      const wantChests = Math.max(0, 12 - b.chests.length);
      for (let i = 0; i < wantChests; i++) { const p = b.free(1.4, 3); if (p) b.chest(p[0], p[1]); }
      for (let i = 0; i < 30; i++) { const p = b.free(1); if (p) b.spot(p[0], p[1]); }
    }
    this.half = this.def.half;
    this.boxes = b.boxes;
    this.zones = b.zones;
    this.chests = b.chests;
    this.spots = b.spots;
    this.trees = b.trees;
    this.gravity = this.def.gravity ?? 1;
    // spawn points: a ring around the middle, on clear ground (or on the islands)
    this.spawns = [];
    if (this.def.void) this.spawns = b.spots.map(([x, y, z]) => [x, y, z]);
    else {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        for (let k = 0; k < 20; k++) {
          const rr = this.half * (0.7 - k * 0.025);
          const x = Math.cos(a + k * 0.07) * rr, z = Math.sin(a + k * 0.07) * rr;
          if (b.clear(x, z, 1)) { this.spawns.push([x, 0, z]); break; }
        }
      }
    }
    for (let i = 0; i < this.boxes.length; i++) {
      const bx = this.boxes[i];
      for (let cx = Math.floor((bx.x0 - 1) / CELL); cx <= Math.floor((bx.x1 + 1) / CELL); cx++)
        for (let cz = Math.floor((bx.z0 - 1) / CELL); cz <= Math.floor((bx.z1 + 1) / CELL); cz++) {
          const key = cx * 1000 + cz;
          const list = this.grid.get(key);
          if (list) list.push(i); else this.grid.set(key, [i]);
        }
    }
  }

  private near(x: number, z: number) { return this.grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? []; }

  /** The ground under (x, z) for something whose feet are at y: the highest top it could be standing on. */
  floorAt(x: number, z: number, y: number, r = 0.15): number {
    let f = this.def.void ? -1000 : 0;
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 <= y + STEP_UP && b.y1 > f) f = b.y1;
    }
    return f;
  }

  /** Would a person with feet at y bump into a box at (x, z)? */
  blocked(x: number, z: number, y: number, r = PLAYER_R) {
    if (Math.abs(x) > this.half - r || Math.abs(z) > this.half - r) return true;
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 > y + STEP_UP && b.y0 < y + PLAYER_H) return true;
    }
    return false;
  }

  /** A ceiling just above a jumping head? */
  ceiling(x: number, z: number, y: number) {
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && b.y0 >= y + 0.5 && b.y0 < y + PLAYER_H) return true;
    }
    return false;
  }

  /** Is the point inside any box? */
  solid(x: number, y: number, z: number) {
    if (!this.def.void && y < 0) return true;
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return true;
    }
    return false;
  }

  /** How far along a ray (unit direction) until it hits a box or the ground, up to max. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best = max;
    if (!this.def.void && dy < -1e-6) { const t = -oy / dy; if (t >= 0 && t < best) best = t; }
    // slab test per box, written out without arrays: this runs every frame for the camera and a lot for bots
    const ix = Math.abs(dx) < 1e-9 ? 0 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 0 : 1 / dy, iz = Math.abs(dz) < 1e-9 ? 0 : 1 / dz;
    for (const b of this.boxes) {
      let t0 = 0, t1 = best, hit = true;
      if (ix === 0) { if (ox < b.x0 || ox > b.x1) continue; }
      else { let a = (b.x0 - ox) * ix, c = (b.x1 - ox) * ix; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (iy === 0) { if (oy < b.y0 || oy > b.y1) continue; }
      else { let a = (b.y0 - oy) * iy, c = (b.y1 - oy) * iy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (iz === 0) { if (oz < b.z0 || oz > b.z1) hit = false; }
      else { let a = (b.z0 - oz) * iz, c = (b.z1 - oz) * iz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) hit = false; }
      if (hit && t0 < best) best = t0;
    }
    return best;
  }

  zoneAt(x: number, z: number, y: number): Zone | null {
    if (y > 0.4) return null;
    for (const zn of this.zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.r) return zn;
    return null;
  }
}

export const GRAV = 22, JUMP = 7.6;
export interface Body { x: number; y: number; z: number; vy: number; ground: boolean }

/** Moves a person: walk (mx, mz is a direction up to length 1), jump, fall, and slide along walls. */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, moon = false) {
  const zn = w.zoneAt(b.x, b.z, b.y);
  if (zn?.kind === 'water') speed *= 0.55;
  const dx = mx * speed * dt, dz = mz * speed * dt;
  if (dx || dz) {
    if (!w.blocked(b.x + dx, b.z + dz, b.y)) { b.x += dx; b.z += dz; }
    else if (dx && !w.blocked(b.x + dx, b.z, b.y)) b.x += dx;
    else if (dz && !w.blocked(b.x, b.z + dz, b.y)) b.z += dz;
  }
  const f = w.floorAt(b.x, b.z, b.y);
  if (jump && b.ground) { b.vy = JUMP * (w.gravity < 1 ? 0.85 : 1) * (moon ? 1.6 : 1); b.ground = false; }
  if (b.ground && b.y - f < STEP_UP && b.y - f > -0.01 && b.vy <= 0) { b.y = f; b.vy = 0; return; }
  b.vy -= GRAV * w.gravity * (moon ? 0.45 : 1) * dt;
  if (b.vy > 0 && w.ceiling(b.x, b.z, b.y)) b.vy = 0;
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
}
