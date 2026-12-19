// Eight Crowns' world, shared by the host's rules (sim.ts) and the drawing (render.ts). No DOM here.
//
// The kingdom of Aldermere from Tim's chosen idea: the walled town in the middle (the Crown Altar where the crown
// shattered, and eight districts, one for each heir), Thornwood forests and hills all around (trees, stone and gold
// to gather, Thornling camps guarding the eight crown shards), the Greyvale to the north where the Hollow King's
// army marches from, and the Throne of Thorns at the far north end.
import type { Character } from '../../hub/character';

export const MAX_PLAYERS = 8;
export const WORLD_R = 175;

// ---------- the eight heirs ----------
export type Role = 'knight' | 'mage' | 'ranger' | 'healer' | 'rogue' | 'bard' | 'builder' | 'tamer';
export type AtkKind = 'melee' | 'bolt' | 'arrow' | 'note';
export interface Heir {
  name: string; house: string; sigil: string; color: string; glow: string; role: Role; roleName: string;
  hp: number; speed: number;
  atk: { kind: AtkKind; dmg: number; cd: number; reach: number; arc?: number; speed?: number };
  special: { name: string; icon: string; cd: number; about: string };
  about: string;
  look: Character;
  scale: number;
}

const look = (c: Partial<Character>): Character => ({
  skin: '#f2c9a0', hair: 'short', hairColor: '#5a3618', shirt: 'jacket', shirtColor: '#888', pants: 'pants', pantsColor: '#2a2a2a',
  shoes: '#2a1a10', hat: 'none', hatColor: '#000', necklace: 'none', cape: 'long', capeColor: '#888', glasses: 'none', bg: '#26323f', ...c,
});

export const HEIRS: Heir[] = [
  {
    name: 'Aric', house: 'House of the Lion', sigil: '🦁', color: '#c0392b', glow: '#ff5040', role: 'knight', roleName: 'Knight',
    hp: 190, speed: 5.4, atk: { kind: 'melee', dmg: 30, cd: 0.5, reach: 3.0, arc: 1.4 },
    special: { name: 'Lion Charge', icon: '🦁', cd: 7, about: 'Charge forward, knocking enemies flying.' },
    about: 'The brave one. Always first through the gate, always last to leave a friend behind.',
    look: look({ hair: 'spiky', hairColor: '#5a3618', shirtColor: '#b3262a', pantsColor: '#3a2a20', capeColor: '#9e1f24', necklace: 'medal' }), scale: 1.05,
  },
  {
    name: 'Lyra', house: 'House of the Fleur', sigil: '⚜️', color: '#2f5fd0', glow: '#6aa8ff', role: 'mage', roleName: 'Frost Mage',
    hp: 120, speed: 5.2, atk: { kind: 'bolt', dmg: 26, cd: 0.55, reach: 40, speed: 34 },
    special: { name: 'Frost Nova', icon: '❄️', cd: 9, about: 'Freeze and hurt every enemy around you.' },
    about: 'Reads every book in the castle. Her ice magic came the night the crown broke.',
    look: look({ skin: '#c68a5a', hair: 'long', hairColor: '#1a1010', shirt: 'hoodie', shirtColor: '#2f4fb0', pants: 'skirt', pantsColor: '#2a3a80', capeColor: '#3c5fd0', necklace: 'pearls' }), scale: 1,
  },
  {
    name: 'Finn', house: 'House of the Stag', sigil: '🦌', color: '#2e8b3e', glow: '#6aff7a', role: 'ranger', roleName: 'Ranger',
    hp: 135, speed: 5.9, atk: { kind: 'arrow', dmg: 22, cd: 0.4, reach: 55, speed: 55 },
    special: { name: 'Arrow Rain', icon: '🏹', cd: 8, about: 'A storm of arrows where you aim.' },
    about: 'Grew up in Thornwood with the deer. Can hit an apple from across the valley.',
    look: look({ skin: '#f6d7b8', hairColor: '#e8c66a', shirtColor: '#2e7a3a', pantsColor: '#4a3a22', cape: 'cape', capeColor: '#3a8a3e' }), scale: 1,
  },
  {
    name: 'Pip', house: 'House of the Dove', sigil: '🕊️', color: '#d8d2c4', glow: '#fff6d0', role: 'healer', roleName: 'Healer',
    hp: 125, speed: 5.6, atk: { kind: 'bolt', dmg: 18, cd: 0.5, reach: 36, speed: 30 },
    special: { name: 'Healing Light', icon: '✨', cd: 9, about: 'Heal yourself, friends nearby and the Crown Altar.' },
    about: 'The youngest heir. Still keeps the little wooden sword their oldest brother carved for them.',
    look: look({ hair: 'curly', hairColor: '#a86b2d', shirt: 'tee', shirtColor: '#f4f0e6', pants: 'shorts', pantsColor: '#c8b890', cape: 'cape', capeColor: '#ffffff', necklace: 'scarf' }), scale: 0.86,
  },
  {
    name: 'Tobin', house: 'House of the Raven', sigil: '🐦‍⬛', color: '#7a3db8', glow: '#c080ff', role: 'rogue', roleName: 'Shadow Rogue',
    hp: 140, speed: 6.3, atk: { kind: 'melee', dmg: 21, cd: 0.28, reach: 2.6, arc: 1.1 },
    special: { name: 'Shadow Step', icon: '🌑', cd: 6, about: 'Vanish and strike everything in a line.' },
    about: 'Jokes when he is scared. Knows every secret tunnel under Aldermere.',
    look: look({ skin: '#6b4428', hairColor: '#1a1a1a', shirt: 'hoodie', shirtColor: '#5a2a8a', pantsColor: '#2a1a3a', cape: 'cape', capeColor: '#6a3aa0' }), scale: 1,
  },
  {
    name: 'Seren', house: 'House of the Sun', sigil: '☀️', color: '#e0a020', glow: '#ffd860', role: 'bard', roleName: 'Bard',
    hp: 130, speed: 5.6, atk: { kind: 'note', dmg: 20, cd: 0.42, reach: 30, speed: 28 },
    special: { name: 'Battle Hymn', icon: '🎵', cd: 12, about: 'Everyone near you hits twice as hard for 8 seconds.' },
    about: 'Sings the old songs of Aldermere. Her music makes soldiers brave and golems slow.',
    look: look({ skin: '#f6d7b8', hair: 'wavy', hairColor: '#d0442c', shirt: 'tee', shirtColor: '#e0b030', pants: 'skirt', pantsColor: '#c89020', capeColor: '#f0c43a', necklace: 'gold' }), scale: 1,
  },
  {
    name: 'Bram', house: 'House of the Wave', sigil: '🌊', color: '#1f8a8a', glow: '#50fff0', role: 'builder', roleName: 'Builder',
    hp: 170, speed: 5.2, atk: { kind: 'melee', dmg: 34, cd: 0.62, reach: 2.9, arc: 1.2 },
    special: { name: 'Ballista', icon: '🎯', cd: 14, about: 'Build a ballista that shoots by itself for 20 seconds.' },
    about: 'Can build anything out of anything. Gathers wood and stone twice as fast.',
    look: look({ skin: '#9a6440', hair: 'afro', hairColor: '#1a1a1a', shirtColor: '#1f7a7a', pants: 'overalls', pantsColor: '#2c3e66', capeColor: '#2fbfb0' }), scale: 1.05,
  },
  {
    name: 'Mira', house: 'House of the Wolf', sigil: '🐺', color: '#6a7488', glow: '#b8d0ff', role: 'tamer', roleName: 'Wolf Tamer',
    hp: 150, speed: 5.8, atk: { kind: 'melee', dmg: 25, cd: 0.42, reach: 3.3, arc: 0.9 },
    special: { name: 'Wolf Pack', icon: '🐺', cd: 15, about: 'Call two wolves that fight with you for 18 seconds.' },
    about: 'Quiet and fierce. The wolves of the north mountains follow her anywhere.',
    look: look({ hair: 'long', hairColor: '#d8d8d8', shirtColor: '#2a2d36', pantsColor: '#1a1a1a', capeColor: '#3a3f4a' }), scale: 1,
  },
];

// ---------- the ground ----------
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const TOWN_R = 52; // the town wall
export const ALTAR = { x: 0, z: 0 };
/** Old Maren, the royal steward who raised the heirs, waits by the altar. */
export const MAREN = { x: 4.5, z: 7.5 };
/** The war bell: ring it (E) to start a war or the next wave. No clocks. */
export const BELL = { x: -4.5, z: 7.5 };
export const KEEP = { x: 0, z: -138 };
export const KEEP_Y = 5;
export const KEEP_WALL = 28;
/** Where the Hollow King's armies come from in a war. */
export const WAR_SPAWNS: [number, number][] = [[-20, -100], [0, -104], [20, -100]];

export function heightAt(x: number, z: number): number {
  let h = 2.6 * Math.sin(x * 0.031 + 1) * Math.cos(z * 0.027) + 1.4 * Math.sin(x * 0.071 + z * 0.05) + 0.6 * Math.sin(z * 0.13 - x * 0.09) + 1.5;
  const r = Math.hypot(x, z);
  h *= smooth(TOWN_R - 4, TOWN_R + 14, r); // the town is flat
  // the Greyvale: a wide valley road north to the keep
  if (z < -40) h = h * (0.35 + 0.65 * smooth(14, 34, Math.abs(x)));
  // mountains at the edge of the world
  h += Math.max(0, r - (WORLD_R - 25)) ** 1.6 * 0.5;
  // the keep's plateau
  const dk = Math.hypot(x - KEEP.x, z - KEEP.z);
  h += (KEEP_Y - h) * (1 - smooth(KEEP_WALL + 1, KEEP_WALL + 14, dk));
  return h;
}

// ---------- seeded placement ----------
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export const GATE_ANGLES = [-Math.PI / 2, 0, Math.PI / 2, Math.PI]; // north (-z), east, south, west
export const GATE_HALF = 0.11; // radians either side of a gate's middle
const angleOf = (x: number, z: number) => Math.atan2(z, x);
export function inGate(x: number, z: number) {
  const a = angleOf(x, z);
  return GATE_ANGLES.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < GATE_HALF);
}
export function gatePoint(i: number, r: number): [number, number] { return [Math.cos(GATE_ANGLES[i]) * r, Math.sin(GATE_ANGLES[i]) * r]; }

// ---------- building plots (3 per heir) ----------
export interface Plot { id: number; heir: number; x: number; z: number; rot: number }
export const PLOTS: Plot[] = [];
// the districts sit between the four gate roads
for (let h = 0; h < 8; h++) {
  const base = (h + 0.5) * (Math.PI / 4) - Math.PI / 2;
  const spots: [number, number][] = [[-0.16, 26], [0.16, 26], [0, 38]];
  for (const [da, r] of spots) {
    const a = base + da;
    PLOTS.push({ id: PLOTS.length, heir: h, x: Math.cos(a) * r, z: Math.sin(a) * r, rot: -a - Math.PI / 2 });
  }
}
export const PLOT_R = 3.4;
export function districtAngle(h: number) { return (h + 0.5) * (Math.PI / 4) - Math.PI / 2; }

// ---------- buildings ----------
export type Res = { wood: number; stone: number; gold: number };
export interface BuildingKind { key: string; name: string; icon: string; cost: Res; about: string }
export const BUILDINGS: BuildingKind[] = [
  { key: 'house', name: 'Cottage', icon: '🏠', cost: { wood: 25, stone: 0, gold: 0 }, about: '3 villagers move in and pay 1 gold every few seconds each.' },
  { key: 'bakery', name: 'Bakery', icon: '🥖', cost: { wood: 30, stone: 15, gold: 0 }, about: 'Fresh bread: heroes heal fast inside the walls.' },
  { key: 'windmill', name: 'Windmill', icon: '🌾', cost: { wood: 40, stone: 15, gold: 0 }, about: 'Grinds grain for gold: +4 gold every few seconds.' },
  { key: 'market', name: 'Market', icon: '🛒', cost: { wood: 30, stone: 30, gold: 0 }, about: 'Traders come: +6 gold every few seconds.' },
  { key: 'barracks', name: 'Barracks', icon: '🛡️', cost: { wood: 20, stone: 40, gold: 30 }, about: '3 soldiers march out and fight in every war.' },
  { key: 'tower', name: 'Watchtower', icon: '🗼', cost: { wood: 25, stone: 35, gold: 15 }, about: 'An archer tower that shoots enemies near it in wars.' },
  { key: 'forge', name: 'Forge', icon: '⚒️', cost: { wood: 20, stone: 50, gold: 40 }, about: 'Better swords and bows: every hero hits 12% harder.' },
  { key: 'roost', name: 'Griffin Roost', icon: '🦅', cost: { wood: 50, stone: 40, gold: 40 }, about: 'The griffins come back! Press G to fly anywhere.' },
];
export const BK = Object.fromEntries(BUILDINGS.map((b, i) => [b.key, i])) as Record<string, number>;

// ---------- the eight crown shards and their camps ----------
export interface Shard { heir: number; x: number; z: number; name: string }
export const SHARDS: Shard[] = [
  { heir: 0, x: 78, z: 52, name: 'Shard of the Lion' },
  { heir: 1, x: -86, z: 40, name: 'Shard of the Fleur' },
  { heir: 2, x: 104, z: -38, name: 'Shard of the Stag' },
  { heir: 3, x: -36, z: 96, name: 'Shard of the Dove' },
  { heir: 4, x: -112, z: -52, name: 'Shard of the Raven' },
  { heir: 5, x: 44, z: 118, name: 'Shard of the Sun' },
  { heir: 6, x: 70, z: -92, name: 'Shard of the Wave' },
  { heir: 7, x: -70, z: -104, name: 'Shard of the Wolf' },
];
export const CAMP_R = 11;

// ---------- trees, rocks and gold to gather ----------
export const NODE = { tree: 0, rock: 1, gold: 2 } as const;
export interface Node { id: number; kind: number; x: number; z: number; s: number }
export const NODES: Node[] = [];
export const SCENERY: { kind: 'pine' | 'oak' | 'bush' | 'boulder'; x: number; z: number; s: number }[] = [];
{
  const r = rng(424242);
  const clear = (x: number, z: number, pad: number) => {
    const d = Math.hypot(x, z);
    if (d < TOWN_R + 7 + pad || d > WORLD_R - 22) return false;
    if (z < -40 && Math.abs(x) < 30 + pad) return false; // the Greyvale road stays open for the armies
    if (Math.hypot(x - KEEP.x, z - KEEP.z) < 46) return false;
    for (const s of SHARDS) if (Math.hypot(x - s.x, z - s.z) < CAMP_R + 3 + pad) return false;
    for (let g = 0; g < 4; g++) { // the gate roads
      const [gx, gz] = gatePoint(g, 1);
      const along = x * gx + z * gz, across = Math.abs(-x * gz + z * gx);
      if (along > 0 && across < 6) return false;
    }
    return true;
  };
  // forests: clumps of trees (east and west Thornwood), a rocky south, gold in the hills
  const forests: [number, number, number, number][] = [[95, 10, 30, 70], [-100, 0, 34, 80], [-60, 70, 24, 40], [60, 80, 26, 40], [-30, -70, 20, 30], [120, -80, 22, 30], [-120, -100, 20, 26], [10, 140, 20, 30]];
  for (const [cx, cz, rad, n] of forests) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!clear(x, z, 0)) continue;
      if (r() < 0.45) NODES.push({ id: NODES.length, kind: NODE.tree, x, z, s: 0.85 + r() * 0.5 });
      else SCENERY.push({ kind: r() < 0.55 ? 'pine' : 'oak', x, z, s: 0.8 + r() * 0.7 });
    }
  }
  const quarries: [number, number, number, number, number][] = [[-20, 80, 18, 16, NODE.rock], [30, 70, 14, 10, NODE.rock], [-75, -40, 16, 12, NODE.rock], [85, -60, 14, 10, NODE.rock], [120, 40, 12, 6, NODE.gold], [-120, 50, 12, 6, NODE.gold], [-40, 125, 12, 6, NODE.gold], [95, 100, 10, 5, NODE.gold], [-95, -80, 10, 5, NODE.gold]];
  for (const [cx, cz, rad, n, kind] of quarries) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (clear(x, z, 0)) NODES.push({ id: NODES.length, kind, x, z, s: 0.8 + r() * 0.5 });
    }
  }
  // a few near the town so the first buildings are quick
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = TOWN_R + 10 + r() * 22;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (clear(x, z, 0)) NODES.push({ id: NODES.length, kind: i % 3 === 2 ? NODE.rock : NODE.tree, x, z, s: 0.8 + r() * 0.4 });
  }
  // plain scenery everywhere else
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, d = TOWN_R + 8 + Math.sqrt(r()) * (WORLD_R - TOWN_R - 10);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!clear(x, z, 1)) continue;
    const k = r();
    SCENERY.push({ kind: k < 0.38 ? 'pine' : k < 0.62 ? 'oak' : k < 0.88 ? 'bush' : 'boulder', x, z, s: 0.7 + r() * 0.8 });
  }
}
export const NODE_INFO = [
  { name: 'Wood', icon: '🪵', res: 'wood' as const, hits: 5, give: 5, respawn: 45, r: 0.7 },
  { name: 'Stone', icon: '🪨', res: 'stone' as const, hits: 6, give: 5, respawn: 50, r: 1.3 },
  { name: 'Gold', icon: '🪙', res: 'gold' as const, hits: 7, give: 6, respawn: 70, r: 1.1 },
];

// ---------- things you can't walk through ----------
export interface Circle { x: number; z: number; r: number }
const CELL = 10;
const grid = new Map<number, Circle[]>();
const cellKey = (cx: number, cz: number) => (cx + 100) * 1000 + (cz + 100);
function addStatic(c: Circle) {
  const cx0 = Math.floor((c.x - c.r) / CELL), cx1 = Math.floor((c.x + c.r) / CELL);
  const cz0 = Math.floor((c.z - c.r) / CELL), cz1 = Math.floor((c.z + c.r) / CELL);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const k = cellKey(cx, cz);
    let l = grid.get(k);
    if (!l) grid.set(k, (l = []));
    l.push(c);
  }
}
for (const s of SCENERY) if (s.kind !== 'bush') addStatic({ x: s.x, z: s.z, r: s.kind === 'boulder' ? 1.3 * s.s : 0.55 * s.s });
for (const n of NODES) addStatic({ x: n.x, z: n.z, r: NODE_INFO[n.kind].r * n.s });
addStatic({ x: ALTAR.x, z: ALTAR.z, r: 2.6 });

/** Is (x, z) inside something solid? builtPlots: which plots have a building. r: the mover's radius. */
export function blocked(x: number, z: number, r: number, builtPlots?: ArrayLike<number>) {
  const d = Math.hypot(x, z);
  if (d > WORLD_R - 6) return true;
  // the town wall, except at the four gates
  if (Math.abs(d - TOWN_R) < 1.2 + r && !inGate(x, z)) return true;
  const l = grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (l) for (const c of l) if ((c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2) return true;
  if (builtPlots && d > 20 && d < 44) for (const p of PLOTS) if (builtPlots[p.id] >= 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < (PLOT_R + r) ** 2) return true;
  // the keep's walls: one way in, from the south
  const dk = Math.hypot(x - KEEP.x, z - KEEP.z);
  if (Math.abs(dk - KEEP_WALL) < 1.2 + r && !(z > KEEP.z && Math.abs(x - KEEP.x) < 7)) return true;
  return false;
}

// ---------- moving ----------
export const GRAV = 24, JUMP = 8.5;
export interface Body { x: number; y: number; z: number; vy: number; ground: boolean }

/** Walk (or fly) a body. Returns nothing; the body is changed in place. */
export function step(b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, built?: ArrayLike<number>, fly = 0, r = 0.4) {
  const dx = mx * speed * dt, dz = mz * speed * dt;
  const ok = (nx: number, nz: number) => fly ? Math.hypot(nx, nz) < WORLD_R - 8 : !blocked(nx, nz, r, built);
  if (dx || dz) {
    if (ok(b.x + dx, b.z + dz)) { b.x += dx; b.z += dz; }
    else if (dx && ok(b.x + dx, b.z)) b.x += dx;
    else if (dz && ok(b.x, b.z + dz)) b.z += dz;
  }
  const f = heightAt(b.x, b.z);
  if (fly) {
    b.y += fly * dt; // fly is the climb speed (+ up, - down), set by the caller every frame
    b.y = Math.max(f + 1.2, Math.min(70, b.y));
    b.vy = 0; b.ground = false;
    return;
  }
  if (jump && b.ground) { b.vy = JUMP; b.ground = false; }
  if (b.ground && b.y - f < 0.8 && b.vy <= 0) { b.y = f; b.vy = 0; return; }
  b.vy -= GRAV * dt;
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
}

/** For enemies and soldiers: the next point to walk to on the way from (x, z) to (tx, tz), going through a gate. */
export function nextPoint(x: number, z: number, tx: number, tz: number): [number, number] {
  const a = Math.hypot(x, z) < TOWN_R, b = Math.hypot(tx, tz) < TOWN_R;
  if (a === b) return [tx, tz];
  // the gate nearest the straight line
  let best = 0, bd = Infinity;
  for (let g = 0; g < 4; g++) {
    const [gx, gz] = gatePoint(g, TOWN_R);
    const d = Math.hypot(gx - x, gz - z) + Math.hypot(gx - tx, gz - tz);
    if (d < bd) { bd = d; best = g; }
  }
  const [ox, oz] = gatePoint(best, a ? TOWN_R - 6 : TOWN_R + 6);
  const [ix, iz] = gatePoint(best, a ? TOWN_R + 6 : TOWN_R - 6);
  const [gx, gz] = gatePoint(best, TOWN_R);
  // walk to the near side of the gate, then straight through
  const along = Math.hypot(x - gx, z - gz);
  if (along < 5.5 && inGate(x, z)) return [ix, iz];
  if (Math.hypot(x - ox, z - oz) < 2) return [ix, iz];
  return [ox, oz];
}
