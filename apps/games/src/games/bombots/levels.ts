// Bombots levels. Every level is built with a little builder so pieces sit exactly on each other.
// Units are metres: the ground is y = 0, the cannon is near x = 3, towers sit around x = 16..38.
// Pieces give their BOTTOM y (before any rotation).

export type Material = 'wood' | 'ice' | 'stone';
export type BotKind = 'bonk' | 'trio' | 'zoom' | 'kaboom' | 'chonk';

export const MATERIALS: Record<Material, { density: number; friction: number; hp: number }> = {
  wood: { density: 0.8, friction: 0.6, hp: 7 },
  ice: { density: 0.6, friction: 0.12, hp: 3.4 },
  stone: { density: 2.4, friction: 0.85, hp: 17 },
};

export type Piece =
  | { t: 'block'; x: number; y: number; w: number; h: number; m: Material; a?: number }
  | { t: 'ball'; x: number; y: number; r: number; m: Material }
  | { t: 'rock'; x: number; y: number; w: number; h: number; a?: number }
  | { t: 'goo'; x: number; y: number; big?: boolean }
  | { t: 'tnt'; x: number; y: number };

export interface Level {
  name: string;
  world: number; // index into WORLDS
  bots: BotKind[];
  par: number; // bots used or fewer for 3 stars
  width: number;
  gravity?: number;
  pieces: Piece[];
  tip?: string;
}

export interface WorldTheme {
  name: string;
  sky: [string, string];
  far: string;
  near: string;
  ground: string;
  groundTop: string;
  stars?: boolean;
  snow?: boolean;
  embers?: boolean;
  gravity?: number;
}

export const WORLDS: WorldTheme[] = [
  { name: 'Sunny Hills', sky: ['#5ec8ff', '#d8f3ff'], far: '#9fd99a', near: '#6fbf5c', ground: '#7a5230', groundTop: '#58b048' },
  { name: 'Frosty Peaks', sky: ['#7aa7e8', '#e9f4ff'], far: '#c7dbef', near: '#9fbedd', ground: '#5e7894', groundTop: '#f2f8ff', snow: true },
  { name: 'Lava Fortress', sky: ['#2a0c18', '#a8341c'], far: '#4a1a1e', near: '#2e1014', ground: '#2a1a16', groundTop: '#5a2a1a', embers: true },
  { name: 'Moon Base', sky: ['#04040e', '#1a1a3a'], far: '#2a2a40', near: '#4a4a5e', ground: '#5a5a66', groundTop: '#9a9aa6', stars: true, gravity: -4 },
];

export const BOT_INFO: Record<BotKind, { name: string; color: string; power: string }> = {
  bonk: { name: 'Bonk', color: '#ff4d4d', power: 'Heavy and tough. Just bonks things.' },
  trio: { name: 'Trio', color: '#4da6ff', power: 'Tap in the air to split into 3!' },
  zoom: { name: 'Zoom', color: '#ffd23a', power: 'Tap in the air to rocket forward!' },
  kaboom: { name: 'Kaboom', color: '#3a3a48', power: 'Tap to explode! (It also blows up after it lands.)' },
  chonk: { name: 'Chonk', color: '#b05cff', power: 'Tap to grow HUGE and heavy!' },
};

const E = 0.002; // tiny gap so nothing starts overlapping
const T = 0.3; // plank / column thickness

class B {
  p: Piece[] = [];
  block(x: number, y: number, w: number, h: number, m: Material, a?: number) {
    this.p.push({ t: 'block', x, y: y + E, w, h, m, a });
    return y + h + E;
  }
  col(x: number, y: number, h: number, m: Material) {
    return this.block(x, y, T, h, m);
  }
  plank(x: number, y: number, w: number, m: Material) {
    return this.block(x, y, w, T, m);
  }
  box(x: number, y: number, s: number, m: Material) {
    return this.block(x, y, s, s, m);
  }
  /** Two columns with a plank on top. Returns the top. */
  frame(x: number, y: number, w: number, h: number, m: Material, top: Material = m) {
    this.col(x - w / 2 + T / 2, y, h, m);
    this.col(x + w / 2 - T / 2, y, h, m);
    return this.plank(x, y + h + E, w, top);
  }
  goo(x: number, y: number, big = false) {
    this.p.push({ t: 'goo', x, y: y + E * 2, big });
  }
  tnt(x: number, y: number) {
    this.p.push({ t: 'tnt', x, y: y + E });
    return y + 0.8 + E;
  }
  ball(x: number, y: number, r: number, m: Material) {
    this.p.push({ t: 'ball', x, y: y + E, r, m });
  }
  rock(x: number, y: number, w: number, h: number) {
    this.p.push({ t: 'rock', x, y, w, h });
    return y + h;
  }
  /** Floors of frames stacked up, with a goo in each floor if `goos`. Returns the top. */
  tower(x: number, y: number, w: number, h: number, floors: number, m: Material | Material[], goos: boolean | number[] = true) {
    for (let i = 0; i < floors; i++) {
      const mat = Array.isArray(m) ? m[i % m.length] : m;
      const hasGoo = Array.isArray(goos) ? goos.includes(i) : goos;
      if (hasGoo) this.goo(x, y);
      y = this.frame(x, y, w, h, mat);
    }
    return y;
  }
  /** A pyramid of square blocks. */
  pyramid(x: number, y: number, rows: number, s: number, m: Material) {
    for (let r = 0; r < rows; r++) {
      const n = rows - r;
      for (let i = 0; i < n; i++) this.box(x + (i - (n - 1) / 2) * (s + 0.01), y, s, m);
      y += s + E;
    }
    return y;
  }
  /** A wall of bricks. */
  wall(x: number, y: number, rows: number, w: number, h: number, m: Material) {
    for (let r = 0; r < rows; r++) y = this.block(x, y, w, h, m);
    return y;
  }
}

type Def = Omit<Level, 'pieces' | 'width' | 'par'> & { width?: number; par?: number; build: (b: B) => void };

const DEFS: Def[] = [
  // ---------------- World 1: Sunny Hills ----------------
  {
    name: 'Hello, Grumblins',
    world: 0,
    bots: ['bonk', 'bonk', 'bonk'],
    par: 1,
    tip: 'Drag back from the cannon to aim, let go to fire!',
    build(b) {
      b.tower(22, 0, 2.2, 1.4, 2, 'wood');
    },
  },
  {
    name: 'Twin Huts',
    world: 0,
    bots: ['bonk', 'bonk', 'bonk'],
    par: 2,
    build(b) {
      b.tower(19, 0, 2, 1.3, 2, 'wood', [0]);
      b.tower(27, 0, 2, 1.3, 3, 'wood', [0, 2]);
    },
  },
  {
    name: 'Split Decision',
    world: 0,
    bots: ['trio', 'trio', 'bonk'],
    par: 2,
    tip: 'Trio: tap the screen while it flies to split into 3!',
    build(b) {
      b.frame(18, 0, 2, 1.3, 'wood');
      b.goo(18, 0);
      b.frame(22, 0, 2, 1.3, 'wood');
      b.goo(22, 0);
      b.frame(26, 0, 2, 1.3, 'wood');
      b.goo(26, 0);
    },
  },
  {
    name: 'Up the Hill',
    world: 0,
    bots: ['bonk', 'trio', 'trio', 'bonk'],
    par: 2,
    build(b) {
      const top = b.rock(24, 0, 6, 3);
      b.tower(24, top, 2.4, 1.3, 3, 'wood');
      b.frame(17, 0, 2, 1.2, 'wood');
      b.goo(17, 0);
    },
  },
  {
    name: 'Block Party',
    world: 0,
    bots: ['bonk', 'trio', 'bonk', 'trio'],
    par: 2,
    build(b) {
      const t = b.pyramid(24, 0, 5, 0.8, 'wood');
      b.goo(24, t);
      b.goo(19, 0);
      b.goo(29, 0);
      b.wall(20.2, 0, 3, 0.3, 0.8, 'wood');
      b.wall(27.8, 0, 3, 0.3, 0.8, 'wood');
    },
  },
  {
    name: 'Zoom Zoom',
    world: 0,
    bots: ['zoom', 'zoom', 'bonk'],
    par: 2,
    tip: 'Zoom: tap while it flies to rocket forward!',
    width: 46,
    build(b) {
      b.wall(18, 0, 6, 0.6, 0.6, 'wood');
      b.tower(32, 0, 2.2, 1.3, 2, 'wood');
      b.tower(37, 0, 2.2, 1.3, 3, 'wood', [0, 2]);
    },
  },
  {
    name: 'The Tall One',
    world: 0,
    bots: ['bonk', 'zoom', 'trio', 'zoom'],
    par: 2,
    build(b) {
      b.tower(26, 0, 2.4, 1.3, 6, 'wood', [0, 2, 4, 5]);
      b.box(22.5, 0, 1, 'wood');
      b.box(29.5, 0, 1, 'wood');
    },
  },
  {
    name: 'Grumblin Village',
    world: 0,
    bots: ['bonk', 'trio', 'zoom', 'trio', 'bonk'],
    par: 3,
    width: 44,
    build(b) {
      b.tower(18, 0, 2.2, 1.3, 2, 'wood', [1]);
      const t = b.rock(25, 0, 4, 1.6);
      b.tower(25, t, 2.6, 1.3, 3, 'wood', [0, 2]);
      b.tower(32, 0, 2.2, 1.3, 2, 'wood', [0]);
      b.tower(37, 0, 2.6, 1.4, 4, 'wood', [0, 3]);
    },
  },

  // ---------------- World 2: Frosty Peaks ----------------
  {
    name: 'Thin Ice',
    world: 1,
    bots: ['bonk', 'bonk', 'trio'],
    par: 2,
    tip: 'Ice smashes easily... and it is slippery!',
    build(b) {
      b.tower(22, 0, 2.4, 1.4, 3, 'ice', [0, 2]);
    },
  },
  {
    name: 'Kaboom Time',
    world: 1,
    bots: ['kaboom', 'kaboom', 'bonk'],
    par: 1,
    tip: 'Kaboom: tap to explode! Or just let it blow up after it lands.',
    build(b) {
      b.tower(24, 0, 3, 1.3, 2, ['wood', 'ice']);
      b.tower(27.2, 0, 2, 1.3, 2, 'ice');
    },
  },
  {
    name: 'Igloo Row',
    world: 1,
    bots: ['trio', 'kaboom', 'trio', 'bonk'],
    par: 2,
    build(b) {
      for (const x of [18, 22, 26, 30]) {
        b.goo(x, 0);
        const t = b.frame(x, 0, 2, 1.2, 'ice');
        b.box(x, t, 0.9, 'ice');
      }
    },
  },
  {
    name: 'Snowy Summit',
    world: 1,
    bots: ['bonk', 'zoom', 'kaboom', 'trio', 'kaboom'],
    par: 4,
    build(b) {
      const t1 = b.rock(22, 0, 10, 2);
      const t2 = b.rock(23, t1, 4, 2);
      b.tower(23, t2, 2.4, 1.3, 2, ['ice', 'wood']);
      b.tower(19.5, t1, 1.8, 1.2, 1, 'ice');
      b.tower(26, t1, 1.8, 1.2, 1, 'ice');
    },
  },
  {
    name: 'Ice Bridge',
    world: 1,
    bots: ['zoom', 'kaboom', 'trio', 'bonk', 'kaboom'],
    par: 3,
    width: 44,
    build(b) {
      const t = b.rock(20, 0, 2, 3);
      b.rock(32, 0, 2, 3);
      b.plank(26, t + 0.001, 14, 'ice');
      b.goo(24, t + 0.32);
      b.goo(28, t + 0.32);
      b.tower(26, 0, 2.4, 1.2, 2, 'ice', [0]);
      b.tower(36, 0, 2.2, 1.3, 2, 'wood');
    },
  },
  {
    name: 'Frozen Castle',
    world: 1,
    bots: ['kaboom', 'trio', 'zoom', 'bonk'],
    par: 2,
    build(b) {
      b.tower(20, 0, 1.6, 1.4, 4, ['ice', 'wood'], [3]);
      b.tower(30, 0, 1.6, 1.4, 4, ['ice', 'wood'], [3]);
      b.tower(25, 0, 5, 1.6, 2, ['wood', 'ice'], false);
      b.goo(24, 0);
      b.goo(26, 0);
      b.goo(25, 3.82, true);
    },
  },
  {
    name: 'Avalanche',
    world: 1,
    bots: ['bonk', 'trio', 'zoom', 'kaboom'],
    par: 3,
    tip: 'Knock the big snowballs down the hill!',
    build(b) {
      const t = b.rock(17, 0, 3, 5);
      b.ball(16.3, t, 0.8, 'ice');
      b.p.push({ t: 'rock', x: 21.5, y: 2.2, w: 7, h: 0.4, a: -0.42 });
      b.ball(17.8, t, 0.55, 'ice');
      b.tower(27, 0, 2.2, 1.2, 1, 'ice');
      b.tower(30, 0, 2.2, 1.2, 2, 'ice');
      b.goo(33, 0);
    },
  },
  {
    name: 'Blizzard Base',
    world: 1,
    bots: ['kaboom', 'zoom', 'trio', 'kaboom', 'trio'],
    par: 3,
    width: 46,
    build(b) {
      b.tower(19, 0, 2.2, 1.3, 3, 'ice', [0, 2]);
      const t = b.rock(28, 0, 6, 2.5);
      b.tower(26.5, t, 2.2, 1.3, 2, ['wood', 'ice']);
      b.tower(29.5, t, 2.2, 1.3, 2, ['ice', 'wood'], [1]);
      b.tower(38, 0, 3, 1.4, 4, ['wood', 'ice'], [0, 3]);
    },
  },

  // ---------------- World 3: Lava Fortress ----------------
  {
    name: 'Rock Solid',
    world: 2,
    bots: ['bonk', 'kaboom', 'bonk'],
    par: 2,
    tip: 'Stone is tough. Find a weak spot!',
    build(b) {
      b.tower(23, 0, 2.6, 1.4, 2, 'stone');
      b.tower(27, 0, 2, 1.3, 1, 'wood');
    },
  },
  {
    name: 'Danger Crates',
    world: 2,
    bots: ['bonk', 'bonk', 'trio'],
    par: 1,
    tip: 'TNT crates go BOOM when you hit them!',
    build(b) {
      b.tnt(21, 0);
      b.tower(23.5, 0, 2.6, 1.4, 3, 'stone', [0, 1]);
      b.tnt(26.5, 0);
      b.goo(28.4, 0);
    },
  },
  {
    name: 'Chonky Boy',
    world: 2,
    bots: ['chonk', 'chonk', 'bonk'],
    par: 1,
    tip: 'Chonk: tap while it flies to grow HUGE!',
    build(b) {
      b.tower(24, 0, 2.6, 1.4, 4, 'stone', [0, 2, 3]);
      b.tower(28, 0, 2, 1.3, 2, 'wood', [1]);
    },
  },
  {
    name: 'Chain Reaction',
    world: 2,
    bots: ['bonk', 'zoom'],
    par: 1,
    tip: 'One crate sets off the next...',
    width: 44,
    build(b) {
      for (let i = 0; i < 6; i++) {
        const x = 19 + i * 3;
        b.tnt(x, 0);
        b.goo(x + 1.4, 0);
      }
      b.tower(38, 0, 2.2, 1.3, 2, 'stone');
      b.tnt(36.2, 0);
    },
  },
  {
    name: 'Volcano Keep',
    world: 2,
    bots: ['kaboom', 'chonk', 'trio', 'bonk'],
    par: 2,
    build(b) {
      const t = b.rock(25, 0, 7, 2.5);
      b.tower(25, t, 3, 1.4, 3, ['stone', 'wood', 'stone'], [0, 2]);
      b.tnt(22.3, t);
      b.tnt(27.7, t);
      b.goo(20, 0);
      b.goo(30, 0);
    },
  },
  {
    name: 'Stone Henge',
    world: 2,
    bots: ['chonk', 'kaboom', 'zoom', 'chonk'],
    par: 2,
    build(b) {
      for (const x of [19, 23, 27, 31]) {
        b.goo(x, 0);
        b.block(x - 0.75, 0, 0.5, 2.2, 'stone');
        b.block(x + 0.75, 0, 0.5, 2.2, 'stone');
        b.block(x, 2.2, 2.4, 0.5, 'stone');
      }
    },
  },
  {
    name: 'Dungeon Stack',
    world: 2,
    bots: ['kaboom', 'chonk', 'trio', 'zoom'],
    par: 2,
    build(b) {
      let y = 0;
      y = b.tower(25, y, 4, 1.4, 1, 'stone', [0]);
      b.tnt(24.4, y);
      b.tnt(25.6, y);
      y = b.tower(25, y, 3.4, 1.4, 1, 'wood', false);
      y = b.tower(25, y, 2.8, 1.4, 1, 'stone', [0]);
      b.goo(25, y, true);
    },
  },
  {
    name: 'Lord Grumblor',
    world: 2,
    bots: ['kaboom', 'chonk', 'trio', 'zoom', 'kaboom', 'bonk'],
    par: 3,
    width: 46,
    tip: 'The Grumblin boss lives here. He is TOUGH.',
    build(b) {
      b.tower(19, 0, 2, 1.3, 2, 'stone', [0]);
      const t = b.rock(30, 0, 9, 1.5);
      b.tower(30, t, 4.2, 2, 2, 'stone', false);
      b.goo(30, t, true);
      b.goo(30, t + 2.3 + 0.002);
      b.tnt(28.4, t + 4.6 + 0.01);
      b.tnt(31.6, t + 4.6 + 0.01);
      b.tower(26.4, t, 1.8, 1.3, 1, 'wood');
      b.tower(33.6, t, 1.8, 1.3, 1, 'wood');
      b.tower(40, 0, 2.2, 1.3, 3, ['stone', 'wood'], [2]);
    },
  },

  // ---------------- World 4: Moon Base ----------------
  {
    name: 'One Small Step',
    world: 3,
    bots: ['bonk', 'bonk', 'trio'],
    par: 2,
    tip: 'Low gravity! Bots fly much further up here.',
    width: 50,
    build(b) {
      b.tower(34, 0, 2.4, 1.4, 3, 'stone', [0, 2]);
    },
  },
  {
    name: 'Crater Camp',
    world: 3,
    bots: ['trio', 'kaboom', 'zoom', 'bonk', 'trio'],
    par: 3,
    width: 50,
    build(b) {
      b.rock(26, 0, 3, 1.2);
      b.rock(36, 0, 3, 1.2);
      b.tower(31, 0, 2.2, 1.3, 2, ['ice', 'wood']);
      b.tower(26, 1.2, 1.8, 1.2, 1, 'ice');
      b.tower(36, 1.2, 1.8, 1.2, 1, 'ice');
    },
  },
  {
    name: 'Rocket Pad',
    world: 3,
    bots: ['zoom', 'chonk', 'kaboom', 'trio'],
    par: 2,
    width: 50,
    build(b) {
      let y = b.tower(33, 0, 3, 1.3, 2, 'stone', false);
      y = b.tower(33, y, 2.2, 1.3, 3, ['wood', 'ice', 'wood'], [0, 1, 2]);
      b.tnt(31, 0);
      b.tnt(35, 0);
      b.goo(33, 0);
      b.goo(33, 1.6 + 0.004);
      void y;
    },
  },
  {
    name: 'Floating Rocks',
    world: 3,
    bots: ['bonk', 'trio', 'zoom', 'kaboom', 'kaboom'],
    par: 3,
    width: 50,
    build(b) {
      for (const [x, y] of [
        [24, 3],
        [31, 6],
        [38, 2],
      ]) {
        const t = b.rock(x, y, 3.4, 0.6);
        b.tower(x, t, 2, 1.2, 1, 'ice');
      }
      b.goo(42, 0);
    },
  },
  {
    name: 'Moon Bounce',
    world: 3,
    bots: ['chonk', 'trio', 'kaboom', 'bonk'],
    par: 2,
    width: 50,
    build(b) {
      b.pyramid(32, 0, 6, 0.9, 'ice');
      b.goo(32, 5.5);
      b.goo(26, 0);
      b.goo(38, 0);
      b.ball(28, 0, 0.6, 'stone');
      b.ball(36, 0, 0.6, 'stone');
    },
  },
  {
    name: 'Space Station',
    world: 3,
    bots: ['zoom', 'trio', 'chonk', 'kaboom'],
    par: 2,
    width: 52,
    build(b) {
      const t = b.rock(36, 0, 12, 1);
      b.tower(31.5, t, 2.4, 1.4, 3, ['stone', 'ice'], [0, 2]);
      const top = b.tower(40.5, t, 2.4, 1.4, 3, ['stone', 'ice'], [0, 2]);
      const deck = b.plank(36, top, 11.4, 'wood');
      b.goo(36, deck, true);
      b.tnt(34, deck);
      b.tnt(38, deck);
      b.goo(36, t);
    },
  },
  {
    name: 'Alien Towers',
    world: 3,
    bots: ['bonk', 'trio', 'zoom', 'kaboom', 'chonk', 'kaboom'],
    par: 4,
    width: 52,
    build(b) {
      b.tower(26, 0, 1.8, 1.3, 5, ['ice', 'stone'], [0, 4]);
      b.tower(34, 0, 1.8, 1.3, 7, ['wood', 'ice', 'stone'], [1, 3, 6]);
      b.tower(42, 0, 1.8, 1.3, 5, ['stone', 'ice'], [2, 4]);
    },
  },
  {
    name: 'Grumblor Returns',
    world: 3,
    bots: ['kaboom', 'chonk', 'zoom', 'trio', 'kaboom', 'chonk'],
    par: 3,
    width: 54,
    tip: 'The final battle! Smash the Grumblin moon fortress!',
    build(b) {
      const t = b.rock(38, 0, 14, 1.4);
      b.tower(32.5, t, 2.2, 1.4, 4, ['stone', 'ice'], [1, 3]);
      b.tower(43.5, t, 2.2, 1.4, 4, ['stone', 'ice'], [1, 3]);
      let y = b.tower(38, t, 5, 2, 1, 'stone', false);
      b.goo(38, t, true);
      b.tnt(36.95, y);
      b.tnt(39.05, y);
      b.goo(38, y);
      y = b.tower(38, y, 4.2, 1.6, 1, 'stone', false);
      b.goo(38, y, true);
      b.tower(24, 0, 2, 1.3, 2, 'wood', [0]);
    },
  },
];

export const LEVELS: Level[] = DEFS.map((d) => {
  const b = new B();
  d.build(b);
  return {
    name: d.name,
    world: d.world,
    bots: d.bots,
    par: d.par ?? Math.ceil(d.bots.length / 2),
    width: d.width ?? 40,
    gravity: WORLDS[d.world].gravity,
    tip: d.tip,
    pieces: b.p,
  };
});
