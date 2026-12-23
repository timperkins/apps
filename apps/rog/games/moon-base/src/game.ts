// Moon Base rules: buildings, space food, levels and the save. No DOM here.

export const MAX = 8; // the grid is MAX x MAX; only the middle `size` x `size` is open

export type CropId =
  | 'potato' | 'lettuce' | 'berry' | 'corn' | 'pumpkin' | 'melon' | 'mushroom'
  | 'carrot' | 'pineapple' | 'grape' | 'pepper' | 'peach' | 'cherry';
export type BuildingId = 'hq' | 'greenhouse' | 'solar' | 'drill' | 'habitat' | 'robot' | 'rocket' | 'lab' | 'reactor' | 'tower' | 'palace';

export interface Crop {
  id: CropId;
  name: string;
  emoji: string;
  secs: number; // time to grow
  water: number; // water to plant
  coins: number; // coins at harvest
  food: number; // counts toward your level and the team mission
  level: number; // base level that unlocks it
}

export const CROPS: Crop[] = [
  { id: 'potato', name: 'Space Potato', emoji: '🥔', secs: 8, water: 1, coins: 3, food: 1, level: 1 },
  { id: 'lettuce', name: 'Moon Lettuce', emoji: '🥬', secs: 20, water: 1, coins: 8, food: 2, level: 2 },
  { id: 'berry', name: 'Star Berries', emoji: '🍓', secs: 45, water: 2, coins: 20, food: 4, level: 3 },
  { id: 'corn', name: 'Comet Corn', emoji: '🌽', secs: 90, water: 2, coins: 45, food: 8, level: 4 },
  { id: 'pumpkin', name: 'Crater Pumpkin', emoji: '🎃', secs: 180, water: 3, coins: 100, food: 15, level: 5 },
  { id: 'melon', name: 'Galaxy Melon', emoji: '🍉', secs: 360, water: 4, coins: 250, food: 30, level: 6 },
  { id: 'mushroom', name: 'Glow Mushroom', emoji: '🍄', secs: 600, water: 5, coins: 600, food: 60, level: 7 },
  { id: 'carrot', name: 'Rocket Carrot', emoji: '🥕', secs: 720, water: 5, coins: 900, food: 95, level: 8 },
  { id: 'pineapple', name: 'Pulsar Pineapple', emoji: '🍍', secs: 900, water: 6, coins: 1500, food: 160, level: 10 },
  { id: 'grape', name: 'Nebula Grapes', emoji: '🍇', secs: 1080, water: 6, coins: 2600, food: 280, level: 12 },
  { id: 'pepper', name: 'Solar Pepper', emoji: '🌶️', secs: 1320, water: 7, coins: 4500, food: 480, level: 14 },
  { id: 'peach', name: 'Saturn Peach', emoji: '🍑', secs: 1500, water: 8, coins: 8000, food: 800, level: 16 },
  { id: 'cherry', name: 'Twin Star Cherries', emoji: '🍒', secs: 1800, water: 9, coins: 15000, food: 1400, level: 18 },
];
export const cropById = (id: CropId) => CROPS.find((c) => c.id === id)!;

export interface Building {
  id: BuildingId;
  name: string;
  emoji: string;
  cost: number; // first one; each extra costs 30% more
  power: number; // + makes power, - uses it
  what: string;
  level: number;
}

export const BUILDINGS: Building[] = [
  { id: 'hq', name: 'Lander', emoji: '🛸', cost: 0, power: 2, what: 'Your home base. Makes 2 power.', level: 99 },
  { id: 'greenhouse', name: 'Greenhouse', emoji: '🌱', cost: 15, power: -1, what: 'Grow space food inside. Uses 1 power.', level: 1 },
  { id: 'solar', name: 'Solar Panel', emoji: '☀️', cost: 10, power: 3, what: 'Makes 3 power.', level: 1 },
  { id: 'drill', name: 'Ice Drill', emoji: '🧊', cost: 25, power: -1, what: 'Digs moon ice for water, and holds 20 more. Uses 1 power.', level: 1 },
  { id: 'habitat', name: 'Habitat', emoji: '🏠', cost: 60, power: -1, what: 'Astronauts live here and make food grow 10% faster. Uses 1 power.', level: 2 },
  { id: 'robot', name: 'Farm Robot', emoji: '🤖', cost: 120, power: -2, what: 'Harvests and replants the greenhouses right next to it. Uses 2 power.', level: 3 },
  { id: 'rocket', name: 'Rocket Pad', emoji: '🚀', cost: 250, power: -2, what: 'Ships food to Earth: +25% coins for every harvest. Uses 2 power.', level: 4 },
  { id: 'reactor', name: 'Star Reactor', emoji: '⚡', cost: 3000, power: 12, what: 'Makes 12 power in one spot. Room for more greenhouses!', level: 8 },
  { id: 'lab', name: 'Food Lab', emoji: '💻', cost: 5000, power: -3, what: 'Every harvest gives 10% more food, up to 5 labs. Uses 3 power.', level: 9 },
  { id: 'tower', name: 'Radio Tower', emoji: '🗼', cost: 12000, power: -3, what: 'Earth orders pay 25% more, up to 4 towers. Uses 3 power.', level: 11 },
  { id: 'palace', name: 'Moon Palace', emoji: '🏰', cost: 400000, power: -6, what: 'The grandest house in space. Doubles all your coins! Uses 6 power.', level: 15 },
];
export const buildingById = (id: BuildingId) => BUILDINGS.find((b) => b.id === id)!;

export interface Tile {
  b?: BuildingId;
  rock?: boolean;
  gem?: boolean; // a meteor crystal, tap to collect
  crop?: CropId; // greenhouse only
  planted?: number; // ms timestamp, greenhouse only
}

export interface Base {
  v: 1;
  coins: number;
  water: number;
  food: number; // total food grown, sets the level
  tiles: Tile[]; // MAX*MAX, row by row
  seed: CropId;
  waterAt: number; // last time water was added
  gemsFound: number;
  order?: EarthOrder; // what Earth is asking for now
  orders?: number; // orders sent so far
}

export interface EarthOrder {
  crop: CropId;
  need: number;
  have: number;
  pay: number;
}

// Food you need for each level (index = level - 1).
export const LEVELS = [0, 10, 40, 120, 300, 700, 1500, 3000, 6000, 12000, 24000, 42000, 72000, 120000, 200000, 330000, 530000, 850000, 1350000, 2100000];
export function levelOf(food: number): number {
  let l = 1;
  for (let i = 0; i < LEVELS.length; i++) if (food >= LEVELS[i]) l = i + 1;
  return l;
}
export function nextLevelAt(food: number): number | null {
  const l = levelOf(food);
  return l < LEVELS.length ? LEVELS[l] : null;
}
/** Open land grows with your level: 5x5, then 6x6 at level 3, 7x7 at 5, 8x8 at 7. */
export function sizeFor(level: number): number {
  return Math.min(MAX, 5 + Math.floor((level - 1) / 2));
}
export function isOpen(i: number, size: number): boolean {
  const lo = Math.floor((MAX - size) / 2);
  const x = i % MAX;
  const y = Math.floor(i / MAX);
  return x >= lo && x < lo + size && y >= lo && y < lo + size;
}

export const count = (base: Base, id: BuildingId) => base.tiles.filter((t) => t.b === id).length;
export function buildCost(base: Base, id: BuildingId): number {
  return Math.round(buildingById(id).cost * Math.pow(1.3, count(base, id)));
}
export function power(base: Base): { made: number; used: number } {
  let made = 0;
  let used = 0;
  for (const t of base.tiles) {
    if (!t.b) continue;
    const p = buildingById(t.b).power;
    if (p > 0) made += p;
    else used -= p;
  }
  return { made, used };
}
export const waterCap = (base: Base) => 20 + 20 * count(base, 'drill');
/** Seconds per drop of water: the lander trickles, each drill adds more. */
export const waterEvery = (base: Base) => 6 / (1 + count(base, 'drill'));
export const growSpeed = (base: Base) => 1 + Math.min(0.5, 0.1 * count(base, 'habitat'));
export const coinBoost = (base: Base) => (1 + 0.25 * count(base, 'rocket')) * (count(base, 'palace') ? 2 : 1);
export const foodBoost = (base: Base) => 1 + 0.1 * Math.min(5, count(base, 'lab'));

export function growMs(base: Base, crop: CropId): number {
  return (cropById(crop).secs * 1000) / growSpeed(base);
}
/** 0..1 for a planted greenhouse. */
export function progress(base: Base, t: Tile, now: number): number {
  if (!t.crop || t.planted == null) return 0;
  return Math.min(1, (now - t.planted) / growMs(base, t.crop));
}
export const isRipe = (base: Base, t: Tile, now: number) => !!t.crop && progress(base, t, now) >= 1;

export type Result = { ok: true; msg?: string } | { ok: false; msg: string };

export function canBuild(base: Base, id: BuildingId, i: number): Result {
  const b = buildingById(id);
  const t = base.tiles[i];
  if (!isOpen(i, sizeFor(levelOf(base.food)))) return { ok: false, msg: 'Grow more food to open this land.' };
  if (t.b || t.rock) return { ok: false, msg: 'Something is already here.' };
  if (levelOf(base.food) < b.level) return { ok: false, msg: `${b.name} opens at level ${b.level}.` };
  const cost = buildCost(base, id);
  if (id === 'palace' && count(base, 'palace')) return { ok: false, msg: 'One palace is plenty!' };
  if (base.coins < cost) return { ok: false, msg: `You need ${fmt(cost)} 🪙.` };
  if (b.power < 0) {
    const p = power(base);
    if (p.used - b.power > p.made) return { ok: false, msg: 'Not enough power! Build a Solar Panel ☀️ first.' };
  }
  return { ok: true };
}

export function build(base: Base, id: BuildingId, i: number): Result {
  const r = canBuild(base, id, i);
  if (!r.ok) return r;
  base.coins -= buildCost(base, id);
  const gem = base.tiles[i].gem;
  base.tiles[i] = { b: id };
  if (gem) collectGemValue(base);
  return { ok: true };
}

/** Taking a building down gives half its price back. The lander stays. */
export function demolish(base: Base, i: number): Result {
  const t = base.tiles[i];
  if (!t.b || t.b === 'hq') return { ok: false, msg: "The lander can't be moved." };
  const id = t.b;
  // Without its power, would other buildings run out?
  if (buildingById(id).power > 0) {
    const p = power(base);
    if (p.used > p.made - buildingById(id).power) return { ok: false, msg: 'Other buildings need this power.' };
  }
  base.tiles[i] = {};
  base.coins += Math.floor(buildCost(base, id) / 1.3 / 2);
  return { ok: true };
}

export function plant(base: Base, i: number, crop: CropId, now: number): Result {
  const t = base.tiles[i];
  const c = cropById(crop);
  if (t.b !== 'greenhouse') return { ok: false, msg: 'Plant in a greenhouse.' };
  if (t.crop) return { ok: false, msg: 'Already growing.' };
  if (levelOf(base.food) < c.level) return { ok: false, msg: `${c.name} opens at level ${c.level}.` };
  if (base.water < c.water) return { ok: false, msg: `Not enough water 💧. Build an Ice Drill 🧊.` };
  base.water -= c.water;
  t.crop = crop;
  t.planted = now;
  return { ok: true };
}

export interface Harvest {
  crop: CropId;
  coins: number;
  food: number;
}
export function harvest(base: Base, i: number, now: number): Harvest | null {
  const t = base.tiles[i];
  if (!t.crop || !isRipe(base, t, now)) return null;
  const c = cropById(t.crop);
  const h = { crop: c.id, coins: Math.round(c.coins * coinBoost(base)), food: Math.round(c.food * foodBoost(base)) };
  if (base.order?.crop === c.id) base.order.have++;
  base.coins += h.coins;
  base.food += h.food;
  delete t.crop;
  delete t.planted;
  return h;
}

/** Earth asks for something you can grow. Every fifth order is a big feast. */
export function newOrder(base: Base, rand = Math.random): EarthOrder {
  const known = CROPS.filter((c) => c.level <= levelOf(base.food) && c.id !== base.order?.crop);
  const pool = known.length ? known.slice(-5) : CROPS.slice(0, 1);
  const c = pool[Math.floor(rand() * pool.length)];
  const feast = isFeast(base);
  const houses = Math.max(1, count(base, 'greenhouse'));
  const need = Math.max(3, Math.min(60, Math.round(houses * (1 + rand()) * (feast ? 2 : 1))));
  return (base.order = { crop: c.id, need, have: 0, pay: Math.round(c.coins * need * (feast ? 1.5 : 0.75)) + 10 });
}
export const isFeast = (base: Base) => (base.orders ?? 0) % 5 === 4;
export const orderPay = (base: Base) => Math.round((base.order?.pay ?? 0) * (1 + 0.25 * Math.min(4, count(base, 'tower'))));
/** Pays out a filled order and asks for the next one. */
export function sendOrder(base: Base, rand = Math.random): number {
  const o = base.order;
  if (!o || o.have < o.need) return 0;
  const pay = orderPay(base);
  base.coins += pay;
  base.orders = (base.orders ?? 0) + 1;
  newOrder(base, rand);
  return pay;
}

export function breakRock(base: Base, i: number): number {
  const t = base.tiles[i];
  if (!t.rock) return 0;
  delete t.rock;
  base.coins += 2;
  return 2;
}

export const gemValue = (base: Base) => 10 * levelOf(base.food);
function collectGemValue(base: Base): number {
  const v = gemValue(base);
  base.coins += v;
  base.gemsFound++;
  return v;
}
export function collectGem(base: Base, i: number): number {
  const t = base.tiles[i];
  if (!t.gem) return 0;
  delete t.gem;
  return collectGemValue(base);
}

/** A meteor shower drops crystals on empty open land. Returns where they landed. */
export function meteorShower(base: Base, n: number, rand = Math.random): number[] {
  const size = sizeFor(levelOf(base.food));
  const empty = base.tiles.map((t, i) => i).filter((i) => isOpen(i, size) && !base.tiles[i].b && !base.tiles[i].rock && !base.tiles[i].gem);
  const hit: number[] = [];
  for (let k = 0; k < n && empty.length; k++) {
    const i = empty.splice(Math.floor(rand() * empty.length), 1)[0];
    base.tiles[i].gem = true;
    hit.push(i);
  }
  return hit;
}

const neighbors = (i: number) => {
  const x = i % MAX;
  const y = Math.floor(i / MAX);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < MAX && ny < MAX) out.push(ny * MAX + nx);
    }
  return out;
};

export interface TickResult {
  harvests: { i: number; h: Harvest }[];
}
/** Water drips in and robots work. Safe to call with a big gap (offline time). */
export function tick(base: Base, now: number): TickResult {
  const every = waterEvery(base) * 1000;
  const cap = waterCap(base);
  if (base.water >= cap) base.waterAt = now;
  else if (now - base.waterAt >= every) {
    const drops = Math.floor((now - base.waterAt) / every);
    base.water = Math.min(cap, base.water + drops);
    base.waterAt += drops * every;
  }
  const harvests: { i: number; h: Harvest }[] = [];
  base.tiles.forEach((t, i) => {
    if (t.b !== 'robot') return;
    for (const n of neighbors(i)) {
      const g = base.tiles[n];
      if (g.b !== 'greenhouse' || !g.crop) continue;
      const crop = g.crop;
      const h = harvest(base, n, now);
      if (!h) continue;
      harvests.push({ i: n, h });
      plant(base, n, crop, now);
    }
  });
  return { harvests };
}

export function newBase(now: number, rand = Math.random): Base {
  const tiles: Tile[] = Array.from({ length: MAX * MAX }, () => ({}));
  const c = 3 * MAX + 3; // the middle of the starting 5x5 (it spans 1..5)
  tiles[c] = { b: 'hq' };
  tiles[c + 1] = { b: 'greenhouse' };
  tiles[c + MAX] = { b: 'solar' };
  // Moon rocks scattered around; tap to clear them.
  for (let i = 0; i < tiles.length; i++) if (!tiles[i].b && rand() < 0.18) tiles[i].rock = true;
  return { v: 1, coins: 20, water: 10, food: 0, tiles, seed: 'potato', waterAt: now, gemsFound: 0 };
}

const KEY = 'moon-base:save';
export function load(now = Date.now()): Base {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const b = JSON.parse(raw) as Base;
      if (b.v === 1 && Array.isArray(b.tiles) && b.tiles.length === MAX * MAX) return b;
    }
  } catch {
    // start fresh
  }
  return newBase(now);
}
export function save(base: Base) {
  try {
    localStorage.setItem(KEY, JSON.stringify(base));
  } catch {
    // private mode: no save
  }
}
export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // fine
  }
}

/** One character per tile so friends can peek at your base cheaply. */
export function snapshot(base: Base, now: number): string {
  const size = sizeFor(levelOf(base.food));
  return base.tiles
    .map((t, i) => {
      if (!isOpen(i, size)) return '#';
      if (t.gem) return '*';
      if (t.rock) return 'r';
      if (t.b === 'greenhouse') {
        if (!t.crop) return 'g';
        const k = CROPS.findIndex((c) => c.id === t.crop);
        return isRipe(base, t, now) ? String.fromCharCode(65 + k) : String(Math.min(9, k)); // A.. ripe, 0.. growing
      }
      return t.b ? { hq: 'h', solar: 's', drill: 'd', habitat: 'a', robot: 'b', rocket: 'k', lab: 'l', reactor: 'e', tower: 't', palace: 'p', greenhouse: 'g' }[t.b] : '.';
    })
    .join('');
}
export function snapshotEmoji(ch: string): string {
  if (ch === '#' || ch === '.') return '';
  if (ch === '*') return '💎';
  if (ch === 'r') return '🪨';
  if (ch === 'g') return '🌱';
  if (ch >= 'A' && ch <= 'Z') return CROPS[ch.charCodeAt(0) - 65]?.emoji ?? '';
  if (ch >= '0' && ch <= '9') return '🌱';
  const ids: Record<string, BuildingId> = { h: 'hq', s: 'solar', d: 'drill', a: 'habitat', b: 'robot', k: 'rocket', l: 'lab', e: 'reactor', t: 'tower', p: 'palace' };
  return ids[ch] ? buildingById(ids[ch]).emoji : '';
}

export function fmt(n: number): string {
  if (n < 10000) return String(Math.floor(n));
  if (n < 1e6) return `${(n / 1000).toFixed(n < 1e5 ? 1 : 0)}K`;
  return `${(n / 1e6).toFixed(1)}M`;
}
