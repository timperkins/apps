// Castle Wars (first called Stack & Siege): the numbers. Pieces you can build with, the rival kingdoms, land upgrades and rewards.
// No DOM here, so the check script can use it headless.

export type PieceKind = 'wood' | 'stone' | 'iron' | 'king' | 'cannon' | 'catapult' | 'mortar' | 'flag';
export type WeaponKind = 'cannon' | 'catapult' | 'mortar';

export interface PieceInfo {
  name: string;
  icon: string;
  cost: number;
  hp: number;
  density: number;
  /** Kingdoms you need to have beaten before you can build it. */
  unlock: number;
  help: string;
}

export const PIECES: Record<PieceKind, PieceInfo> = {
  wood: { name: 'Wood', icon: '🪵', cost: 4, hp: 50, density: 0.6, unlock: 0, help: 'Cheap and light. Breaks fast.' },
  stone: { name: 'Stone', icon: '🧱', cost: 10, hp: 150, density: 2.2, unlock: 0, help: 'Strong and heavy. The best walls.' },
  iron: { name: 'Iron', icon: '🔩', cost: 24, hp: 360, density: 4, unlock: 3, help: 'Super tough. Hard to knock over.' },
  king: { name: 'King', icon: '👑', cost: 0, hp: 120, density: 1, unlock: 0, help: 'Your king! If he falls, you lose. Keep him safe.' },
  cannon: { name: 'Cannon', icon: '💥', cost: 40, hp: 90, density: 2.5, unlock: 0, help: 'Fast, flat shots. Smashes walls.' },
  catapult: { name: 'Catapult', icon: '🪨', cost: 55, hp: 80, density: 1.2, unlock: 1, help: 'Lobs a big boulder high over walls.' },
  mortar: { name: 'Fire Mortar', icon: '🔥', cost: 80, hp: 110, density: 3, unlock: 5, help: 'Lobs a bomb that blows up everything near it.' },
  flag: { name: 'Flag', icon: '🚩', cost: 2, hp: 20, density: 0.3, unlock: 0, help: 'Just for looks. Very fancy.' },
};

export const PIECE_ORDER: PieceKind[] = ['wood', 'stone', 'iron', 'cannon', 'catapult', 'mortar', 'king', 'flag'];
export const isWeapon = (k: PieceKind): k is WeaponKind => k === 'cannon' || k === 'catapult' || k === 'mortar';
export const isBlock = (k: PieceKind) => k === 'wood' || k === 'stone' || k === 'iron';

export interface WeaponInfo {
  reload: number; // seconds
  speed: number; // m/s at full power
  radius: number; // projectile radius (m)
  density: number;
  hit: number; // damage per unit of impulse
  /** Bombs blow up on the first thing they touch. */
  blast?: { r: number; dmg: number; push: number };
  lob: boolean; // bots aim high
}

export const WEAPONS: Record<WeaponKind, WeaponInfo> = {
  cannon: { reload: 3, speed: 27, radius: 0.26, density: 9, hit: 2.2, lob: false },
  catapult: { reload: 5, speed: 21, radius: 0.5, density: 5, hit: 1.4, lob: true },
  mortar: { reload: 7, speed: 22, radius: 0.32, density: 4, hit: 1, blast: { r: 2.8, dmg: 190, push: 34 }, lob: true },
};

export interface Cell {
  x: number; // column, 0 = the back of the castle, counting toward the enemy
  y: number; // row, 0 = on the ground
  k: PieceKind;
}
export type Design = Cell[];

export interface Kingdom {
  name: string;
  ruler: string;
  color: string; // banner colour
  dark: string;
  w: number;
  h: number;
  budget: number;
  aim: number; // aim error in radians
  reload: number; // reload time multiplier (bigger = slower)
  weapons: WeaponKind[];
  taunt: string;
}

export const KINGDOMS: Kingdom[] = [
  { name: 'Mudwick', ruler: 'Baron Bumble', color: '#a8743a', dark: '#5a3a1a', w: 8, h: 5, budget: 140, aim: 0.16, reload: 1.9, weapons: ['cannon'], taunt: 'My castle is made of mud and dreams!' },
  { name: 'Pebbleton', ruler: 'Duchess Dot', color: '#e86aa8', dark: '#7a2a58', w: 9, h: 6, budget: 200, aim: 0.13, reload: 1.7, weapons: ['cannon', 'cannon'], taunt: 'Pebbles are just tiny boulders!' },
  { name: 'Thistlemoor', ruler: 'Lord Prickle', color: '#7ac84a', dark: '#2a5a1a', w: 10, h: 7, budget: 270, aim: 0.11, reload: 1.55, weapons: ['catapult', 'cannon'], taunt: 'Ouch. I mean, prepare yourself!' },
  { name: 'Frostfang', ruler: 'Queen Shiver', color: '#7ad8ff', dark: '#1a4a7a', w: 11, h: 8, budget: 340, aim: 0.1, reload: 1.45, weapons: ['cannon', 'catapult', 'cannon'], taunt: 'Brrr. Your castle will be ice cold rubble.' },
  { name: 'Goldcrest', ruler: 'King Moneybags', color: '#ffd23a', dark: '#7a5a00', w: 12, h: 9, budget: 440, aim: 0.09, reload: 1.35, weapons: ['cannon', 'catapult', 'cannon'], taunt: 'I paid extra for this castle.' },
  { name: 'Ironhold', ruler: 'General Clank', color: '#9aa4b4', dark: '#3a4250', w: 13, h: 10, budget: 540, aim: 0.08, reload: 1.25, weapons: ['cannon', 'catapult', 'cannon', 'catapult'], taunt: 'Iron walls. Iron king. Iron lunch.' },
  { name: 'Emberpeak', ruler: 'Countess Cinder', color: '#ff6a3a', dark: '#7a1a0a', w: 14, h: 11, budget: 660, aim: 0.075, reload: 1.2, weapons: ['mortar', 'cannon', 'catapult', 'cannon'], taunt: 'Hope your castle likes it hot.' },
  { name: 'Mirewood', ruler: 'Old Croak', color: '#4aa88a', dark: '#1a4a3a', w: 15, h: 12, budget: 780, aim: 0.07, reload: 1.15, weapons: ['catapult', 'cannon', 'mortar', 'cannon'], taunt: 'Ribbit. That means "charge".' },
  { name: 'Skyreach', ruler: 'Prince Lofty', color: '#b08aff', dark: '#3a2a7a', w: 16, h: 13, budget: 920, aim: 0.065, reload: 1.1, weapons: ['catapult', 'cannon', 'mortar', 'cannon', 'catapult'], taunt: 'My towers touch the clouds!' },
  { name: 'Stormgard', ruler: 'Jarl Thunderbeard', color: '#4a7ad8', dark: '#1a2a6a', w: 17, h: 14, budget: 1080, aim: 0.06, reload: 1.05, weapons: ['mortar', 'cannon', 'catapult', 'cannon', 'mortar'], taunt: 'THUNDER! Sorry, I always say that.' },
  { name: 'Duskfall', ruler: 'The Shadow Duke', color: '#6a4a8a', dark: '#1a0a2a', w: 18, h: 15, budget: 1260, aim: 0.055, reload: 1, weapons: ['catapult', 'mortar', 'cannon', 'cannon', 'mortar', 'catapult'], taunt: 'You cannot hit what you cannot see. Wait, you can see me.' },
  { name: 'Obsidian Throne', ruler: 'Emperor Grimlock', color: '#e8344a', dark: '#3a0a12', w: 20, h: 16, budget: 1500, aim: 0.05, reload: 0.95, weapons: ['mortar', 'cannon', 'catapult', 'mortar', 'cannon', 'catapult', 'cannon'], taunt: 'Every castle bows to the Obsidian Throne.' },
];

export const PLAYER_COLOR = '#3a8ae8';
export const PLAYER_DARK = '#123a7a';

/** Land sizes you can buy, in order. The first one is what you start with. */
export const LAND = [
  { w: 9, h: 7, cost: 0 },
  { w: 11, h: 9, cost: 90 },
  { w: 13, h: 10, cost: 160 },
  { w: 15, h: 12, cost: 240 },
  { w: 17, h: 13, cost: 330 },
  { w: 19, h: 15, cost: 440 },
  { w: 21, h: 16, cost: 560 },
  { w: 24, h: 18, cost: 700 },
];

export const START_GOLD = 260;
export const GAP = 16; // metres of open field between the two castles

export function winReward(level: number, broken: number) {
  return 110 + level * 35 + broken * 3;
}
export function loseReward(level: number, broken: number) {
  return 40 + level * 5 + broken * 2;
}

/** The little castle you start with: a king behind a stone wall and one cannon. */
export const STARTER: Design = [
  { x: 2, y: 0, k: 'king' },
  { x: 1, y: 0, k: 'stone' },
  { x: 1, y: 1, k: 'stone' },
  { x: 3, y: 0, k: 'stone' },
  { x: 3, y: 1, k: 'stone' },
  { x: 5, y: 0, k: 'stone' },
  { x: 5, y: 1, k: 'stone' },
  { x: 5, y: 2, k: 'stone' },
  { x: 6, y: 0, k: 'stone' },
  { x: 6, y: 1, k: 'stone' },
  { x: 6, y: 2, k: 'stone' },
  { x: 4, y: 0, k: 'wood' },
  { x: 4, y: 1, k: 'cannon' },
  { x: 1, y: 2, k: 'flag' },
];

export const designCost = (d: Design) => d.reduce((s, c) => s + PIECES[c.k].cost, 0);

// ---------- building rules (shared by the editor and the bot builder) ----------

export const cellAt = (d: Design, x: number, y: number) => d.find((c) => c.x === x && c.y === y);

/** What a piece can stand on: the ground, or a block. */
export function supported(d: Design, x: number, y: number) {
  if (y === 0) return true;
  const below = cellAt(d, x, y - 1);
  return !!below && isBlock(below.k);
}

export function canPlace(d: Design, x: number, y: number, k: PieceKind, w: number, h: number): string | null {
  if (x < 0 || x >= w || y < 0 || y >= h) return 'Outside your land';
  if (cellAt(d, x, y)) return 'Something is already there';
  if (!supported(d, x, y)) return 'Needs a block under it';
  if (k === 'king' && d.some((c) => c.k === 'king')) return 'You only have one king';
  return null;
}

/** Remove a cell and everything that was resting on it. Returns the cells taken away. */
export function removeAt(d: Design, x: number, y: number): Cell[] {
  const gone: Cell[] = [];
  for (let yy = y; ; yy++) {
    const i = d.findIndex((c) => c.x === x && c.y === yy);
    if (i < 0) break;
    gone.push(d[i]);
    d.splice(i, 1);
  }
  return gone;
}

/** Keep only cells that fit the land and are properly stacked (old saves, bigger land, etc.). */
export function cleanDesign(d: Design, w: number, h: number): Design {
  const out: Design = [];
  const sorted = [...d].filter((c) => c && PIECES[c.k] && Number.isInteger(c.x) && Number.isInteger(c.y)).sort((a, b) => a.y - b.y);
  for (const c of sorted) if (!canPlace(out, c.x, c.y, c.k, w, h)) out.push({ x: c.x, y: c.y, k: c.k });
  return out;
}

// ---------- the bot builder ----------

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Builds a rival castle: a thick front wall, a tall back tower, the king tucked in between short walls,
 * weapons on the tops of the columns and flags here and there.
 */
export function buildBotCastle(level: number, seed: number): Design {
  const K = KINGDOMS[Math.min(level, KINGDOMS.length - 1)];
  const r = rng(seed * 7919 + level * 104729 + 1);
  const { w, h } = K;
  let budget = K.budget;
  const d: Design = [];
  const heights = new Array<number>(w).fill(0);
  const mats: ('wood' | 'stone' | 'iron')[] = new Array(w).fill('stone');
  const ironOk = level >= 4;

  const kingX = Math.max(1, Math.min(w - 4, Math.floor(w * (0.25 + r() * 0.2))));
  const front = w - 1;
  // pick columns that will carry weapons
  const weaponCols: number[] = [];
  const candidates = [front - 1, 0, kingX + 2, Math.max(0, kingX - 2), front - 3, Math.floor((kingX + front) / 2), front];
  for (const c of candidates) if (c >= 0 && c < w && c !== kingX && !weaponCols.includes(c)) weaponCols.push(c);
  const weapons = K.weapons.slice(0, weaponCols.length);
  for (const wk of weapons) budget -= PIECES[wk].cost;

  // material for each column
  for (let x = 0; x < w; x++) {
    const nearFront = x >= front - 1;
    mats[x] = ironOk && nearFront && r() < 0.5 ? 'iron' : r() < (nearFront ? 0.1 : 0.35) ? 'wood' : 'stone';
  }

  // goals for each column's height
  const goal = new Array<number>(w).fill(0);
  for (let x = 0; x < w; x++) {
    if (x === kingX) continue;
    if (x >= front - 1) goal[x] = Math.round(h * (0.6 + r() * 0.25));
    else if (x === 0) goal[x] = Math.round(h * (0.7 + r() * 0.25));
    else if (Math.abs(x - kingX) === 1) goal[x] = Math.max(2, Math.round(h * (0.25 + r() * 0.2)));
    else goal[x] = Math.round(h * (0.2 + r() * 0.45));
  }
  for (let x = 0; x < w; x++) goal[x] = Math.min(goal[x], h - (weaponCols.includes(x) ? 2 : 1));

  // grow the columns a layer at a time, front first, until the money runs out
  const order = [...Array(w).keys()].filter((x) => x !== kingX).sort((a, b) => b - a);
  let grew = true;
  while (grew) {
    grew = false;
    for (const x of order) {
      if (heights[x] >= goal[x]) continue;
      const cost = PIECES[mats[x]].cost;
      if (cost > budget) continue;
      budget -= cost;
      d.push({ x, y: heights[x], k: mats[x] });
      heights[x]++;
      grew = true;
    }
  }
  d.push({ x: kingX, y: 0, k: 'king' });
  weapons.forEach((wk, i) => {
    const x = weaponCols[i];
    d.push({ x, y: heights[x], k: wk });
    heights[x]++;
  });
  // flags on a couple of bare tops
  for (let x = 0; x < w && budget >= 2; x++) {
    if (x === kingX || weaponCols.includes(x) || heights[x] === 0 || heights[x] >= h) continue;
    if (r() < 0.3) {
      d.push({ x, y: heights[x], k: 'flag' });
      heights[x]++;
      budget -= 2;
    }
  }
  return cleanDesign(d, w, h);
}
