// Underwater City rules. Pure data and functions: the same City runs solo and on the device that
// hosts a friends game; joined devices only draw the snapshots it sends.

export const W = 9;
export const H = 12;
export const START_PEARLS = 60;
export const ROCK_COST = 5;
export const TREASURE = 30;
export const SHARK_REWARD = 8;

/** Finish a sea (all five stars) and you can start a city in the next one. */
export interface Sea {
  name: string;
  note: string;
  stars: number[]; // fish people for each star
  rocks: number;
  chests: number;
  bites: number; // taps it takes to scare a shark
  swim: number; // seconds a shark needs to cross
  every: number; // seconds between sharks, at least
  water: [top: string, bottom: string];
}
export const SEAS: Sea[] = [
  { name: 'Sunny Reef', note: 'Warm, bright water.', stars: [10, 25, 50, 100, 150], rocks: 14, chests: 4, bites: 1, swim: 10, every: 50, water: ['rgba(40,140,165,0.28)', 'rgba(8,56,92,0.6)'] },
  { name: 'Kelp Forest', note: 'Green water, and more hungry fish people.', stars: [20, 50, 100, 160, 220], rocks: 18, chests: 5, bites: 1, swim: 9, every: 45, water: ['rgba(50,140,90,0.34)', 'rgba(8,66,50,0.64)'] },
  { name: 'Shipwreck Bay', note: 'Lots of treasure. The sharks are tougher: tap them twice!', stars: [30, 80, 150, 220, 300], rocks: 24, chests: 10, bites: 2, swim: 10, every: 45, water: ['rgba(60,110,130,0.4)', 'rgba(16,40,62,0.68)'] },
  { name: 'Volcano Deep', note: 'Warm vents make the water red. Watch out for sharks.', stars: [40, 100, 180, 270, 360], rocks: 34, chests: 6, bites: 2, swim: 9, every: 36, water: ['rgba(150,60,40,0.36)', 'rgba(60,14,24,0.7)'] },
  { name: 'Ice Sea', note: 'Clear, cold water under the ice.', stars: [50, 120, 220, 320, 420], rocks: 30, chests: 6, bites: 2, swim: 8, every: 36, water: ['rgba(170,215,235,0.4)', 'rgba(40,90,140,0.6)'] },
  { name: 'Midnight Trench', note: 'The deepest place there is. The sharks here need three taps!', stars: [60, 150, 260, 380, 500], rocks: 30, chests: 8, bites: 3, swim: 9, every: 32, water: ['rgba(20,24,70,0.6)', 'rgba(4,4,22,0.8)'] },
];
export const seaOf = (c: Pick<City, 'sea'>): Sea => SEAS[c.sea] ?? SEAS[0];

export type Kind = 'house' | 'kelp' | 'pump' | 'shop' | 'garden' | 'school' | 'palace' | 'tower' | 'kitchen' | 'theater' | 'statue';
export type Ground = 'sand' | 'rock' | 'chest';

export interface BuildingInfo {
  kind: Kind;
  name: string;
  emoji: string;
  cost: number;
  unlock: number; // fish people needed before you can build it
  what: string;
  color: string;
}

export const BUILDINGS: BuildingInfo[] = [
  { kind: 'house', name: 'Shell House', emoji: '🐚', cost: 10, unlock: 0, what: 'Home for 4 fish people. Needs a Bubble Pump close by.', color: '#f4a3c0' },
  { kind: 'kelp', name: 'Kelp Farm', emoji: '🌿', cost: 15, unlock: 0, what: 'Feeds 8 fish people.', color: '#3fae6a' },
  { kind: 'pump', name: 'Bubble Pump', emoji: '🫧', cost: 20, unlock: 0, what: 'Air for homes up to 2 squares away.', color: '#7fd6f5' },
  { kind: 'shop', name: 'Pearl Shop', emoji: '🦪', cost: 30, unlock: 4, what: '3 fish people work here and make 2 pearls a second.', color: '#f0d27a' },
  { kind: 'garden', name: 'Coral Garden', emoji: '🪸', cost: 25, unlock: 8, what: 'Homes up to 2 squares away fit 2 more fish people.', color: '#ff7f6e' },
  { kind: 'school', name: 'Fish School', emoji: '🏫', cost: 60, unlock: 25, what: 'Smart fish: every Pearl Shop up to 2 squares away makes double.', color: '#b48cff' },
  { kind: 'palace', name: 'Sea Palace', emoji: '🏰', cost: 300, unlock: 50, what: 'Home for 20 and tourists bring 5 pearls a second.', color: '#ffd34d' },
  { kind: 'kitchen', name: 'Sea Kitchen', emoji: '🥘', cost: 120, unlock: 70, what: 'Cooks for 30 fish people on one square.', color: '#e8a25a' },
  { kind: 'tower', name: 'Shell Tower', emoji: '🗼', cost: 150, unlock: 100, what: 'Home for 16 fish people. Needs a Bubble Pump close by.', color: '#e88aa8' },
  { kind: 'theater', name: 'Dolphin Theater', emoji: '🏟️', cost: 400, unlock: 140, what: 'Shows for everyone: 1 pearl a second for every 10 fish people, up to 3 theaters.', color: '#8ad0c0' },
  { kind: 'statue', name: 'Golden Statue', emoji: '🗿', cost: 1200, unlock: 200, what: 'Sharks are scared of it: they stay away twice as long. Tourists bring 15 pearls a second.', color: '#f0c050' },
];
export const INFO: Record<Kind, BuildingInfo> = Object.fromEntries(BUILDINGS.map((b) => [b.kind, b])) as Record<Kind, BuildingInfo>;

export interface Tile {
  g: Ground;
  b: Kind | null;
  by: number; // player who built it (0 for none)
}

export interface Shark {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number; // seconds
  hp?: number; // taps left before it swims off
  dur: number; // seconds to cross; at the end it bites
}

export interface City {
  tiles: Tile[]; // W*H, row by row
  pearls: number;
  pop: number;
  stars: number;
  time: number; // seconds played
  econ: number; // seconds since the last economy step
  nextShark: number; // seconds until the next shark
  shark: Shark | null;
  seed: number;
  sea: number; // which of SEAS
  best: number; // most fish people ever: buildings stay unlocked in the next sea
  savedAt: number; // ms, for catching up while the game was closed
}

export interface Stats {
  homes: number;
  food: number;
  jobs: number;
  workers: number;
  income: number; // pearls per second
  noAir: number; // houses without a pump nearby
  max: number; // how many fish people can live here now
}

export interface CityEvent {
  kind: 'star' | 'bite' | 'scared' | 'chest' | 'built' | 'cleared' | 'shark';
  text: string;
  by?: number;
}

export type Action =
  | { k: 'build'; x: number; y: number; b: Kind }
  | { k: 'tap'; x: number; y: number } // clear a rock, open a chest or remove a building
  | { k: 'shark' }
  | { k: 'next' }; // move on to the next sea

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newCity(seed = Math.floor(Math.random() * 1e9), now = Date.now(), sea = 0, best = 0): City {
  const r = mulberry(seed);
  const tiles: Tile[] = [];
  for (let i = 0; i < W * H; i++) tiles.push({ g: 'sand', b: null, by: 0 });
  const spots = [...tiles.keys()].sort(() => r() - 0.5);
  // Keep the middle open so the first buildings have room.
  const free = (i: number) => Math.abs((i % W) - 4) > 1 || Math.abs(Math.floor(i / W) - 6) > 1;
  let { rocks, chests } = SEAS[sea];
  for (const i of spots) {
    if (!free(i)) continue;
    if (chests > 0) {
      tiles[i].g = 'chest';
      chests--;
    } else if (rocks > 0) {
      tiles[i].g = 'rock';
      rocks--;
    }
  }
  return { tiles, pearls: START_PEARLS + sea * 120, pop: 0, stars: 0, time: 0, econ: 0, nextShark: 70, shark: null, seed, sea, best, savedAt: now };
}

export const at = (c: City, x: number, y: number): Tile | null => (x >= 0 && y >= 0 && x < W && y < H ? c.tiles[y * W + x] : null);

function near(c: City, x: number, y: number, kind: Kind, r = 2): number {
  let n = 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (at(c, x + dx, y + dy)?.b === kind) n++;
  return n;
}

export const hasAir = (c: City, x: number, y: number) => near(c, x, y, 'pump') > 0;

export function stats(c: City): Stats {
  let homes = 0;
  let food = 0;
  let jobs = 0;
  let noAir = 0;
  let shopPearls = 0;
  let tourists = 0;
  let theaters = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const b = c.tiles[y * W + x].b;
      if (b === 'house') {
        if (hasAir(c, x, y)) homes += 4 + (near(c, x, y, 'garden') > 0 ? 2 : 0);
        else noAir++;
      } else if (b === 'tower') {
        if (hasAir(c, x, y)) homes += 16 + (near(c, x, y, 'garden') > 0 ? 2 : 0);
        else noAir++;
      } else if (b === 'statue') tourists += 15;
      else if (b === 'theater') theaters++;
      else if (b === 'kitchen') food += 30;
      else if (b === 'palace') {
        homes += 20;
        tourists += 5;
      } else if (b === 'kelp') food += 8;
      else if (b === 'shop') {
        jobs += 3;
      }
    }
  // Shops are staffed in reading order; each staffed one makes 2 (or 4 next to a school).
  const workers = Math.min(c.pop, jobs);
  let staffed = Math.floor(workers / 3);
  for (let y = 0; y < H && staffed > 0; y++)
    for (let x = 0; x < W && staffed > 0; x++)
      if (c.tiles[y * W + x].b === 'shop') {
        shopPearls += near(c, x, y, 'school') > 0 ? 4 : 2;
        staffed--;
      }
  const income = Math.round((c.pop * 0.2 + shopPearls + tourists + Math.min(3, theaters) * c.pop * 0.1) * 10) / 10;
  return { homes, food, jobs, workers, income, noAir, max: Math.min(homes, food) };
}

export const unlocked = (c: City, b: Kind) => Math.max(c.pop, c.best) >= INFO[b].unlock;
export const canMove = (c: City) => c.stars >= seaOf(c).stars.length && c.sea < SEAS.length - 1;

export function canBuild(c: City, x: number, y: number, b: Kind): string | null {
  const t = at(c, x, y);
  const info = INFO[b];
  if (!t) return 'Off the map';
  if (t.g === 'rock') return 'Tap the rock to clear it first';
  if (t.g === 'chest') return 'Open the treasure chest first';
  if (t.b) return 'Something is already here';
  if (!unlocked(c, b)) return `Needs ${info.unlock} fish people`;
  if (c.pearls < info.cost) return `Needs ${info.cost} pearls`;
  return null;
}

/** Seconds until the next shark. A golden statue keeps them away for longer. */
const sharkGap = (c: City) => (seaOf(c).every + Math.floor(mulberry(c.seed + c.time)() * 40)) * (c.tiles.some((t) => t.b === 'statue') ? 2 : 1);

/** Apply a player's action. Returns events to show, or a reason it didn't happen. */
export function apply(c: City, a: Action, by: number): { events: CityEvent[]; error?: string } {
  if (a.k === 'shark') {
    if (!c.shark) return { events: [] };
    const hp = (c.shark.hp ?? 1) - 1;
    if (hp > 0) {
      c.shark.hp = hp;
      return { events: [{ kind: 'scared', text: hp === 1 ? 'One more tap!' : `${hp} more taps!`, by }] };
    }
    c.shark = null;
    c.nextShark = sharkGap(c);
    c.pearls += SHARK_REWARD;
    return { events: [{ kind: 'scared', text: `Shark scared away! +${SHARK_REWARD} pearls`, by }] };
  }
  if (a.k === 'next') {
    if (!canMove(c)) return { events: [], error: 'Get all five stars first' };
    Object.assign(c, newCity(undefined, undefined, c.sea + 1, Math.max(c.best, c.pop)));
    return { events: [{ kind: 'star', text: `Welcome to ${seaOf(c).name}! ${seaOf(c).note}`, by }] };
  }
  const x = Math.floor(a.x);
  const y = Math.floor(a.y);
  const t = at(c, x, y);
  if (!t) return { events: [], error: 'Off the map' };
  if (a.k === 'build') {
    if (!INFO[a.b]) return { events: [], error: 'Unknown building' };
    const why = canBuild(c, x, y, a.b);
    if (why) return { events: [], error: why };
    c.pearls -= INFO[a.b].cost;
    t.b = a.b;
    t.by = by;
    return { events: [{ kind: 'built', text: `${INFO[a.b].name} built`, by }] };
  }
  // tap
  if (t.g === 'chest') {
    t.g = 'sand';
    c.pearls += TREASURE;
    return { events: [{ kind: 'chest', text: `Treasure! +${TREASURE} pearls`, by }] };
  }
  if (t.g === 'rock') {
    if (c.pearls < ROCK_COST) return { events: [], error: `Clearing a rock costs ${ROCK_COST} pearls` };
    c.pearls -= ROCK_COST;
    t.g = 'sand';
    return { events: [{ kind: 'cleared', text: 'Rock cleared', by }] };
  }
  if (t.b) {
    const back = Math.floor(INFO[t.b].cost / 2);
    c.pearls += back;
    const name = INFO[t.b].name;
    t.b = null;
    t.by = 0;
    return { events: [{ kind: 'cleared', text: `${name} removed, +${back} pearls back`, by }] };
  }
  return { events: [] };
}

export function sharkPos(s: Shark, age = s.age): { x: number; y: number } {
  const f = Math.min(1, age / s.dur);
  return { x: s.x0 + (s.x1 - s.x0) * f, y: s.y0 + (s.y1 - s.y0) * f };
}

/** Advance the city by dt seconds. */
export function tick(c: City, dt: number): CityEvent[] {
  const events: CityEvent[] = [];
  c.time += dt;
  c.econ += dt;
  while (c.econ >= 1) {
    c.econ -= 1;
    const s = stats(c);
    // Fish people move in one at a time (faster in a big city) and leave if there's no room.
    const step = Math.max(1, Math.floor(s.max / 25));
    if (c.pop < s.max) c.pop = Math.min(s.max, c.pop + step);
    else if (c.pop > s.max) c.pop = Math.max(s.max, c.pop - step);
    c.pearls = Math.round((c.pearls + stats(c).income) * 10) / 10;
    c.best = Math.max(c.best, c.pop);
    const goals = seaOf(c).stars;
    while (c.stars < goals.length && c.pop >= goals[c.stars]) {
      c.stars++;
      const last = c.stars === goals.length;
      events.push({ kind: 'star', text: !last ? `${goals[c.stars - 1]} fish people live here! ⭐` : c.sea === SEAS.length - 1 ? `${c.pop} fish people! You are the ruler of all the seas!` : `${c.pop} fish people! Your city is a Mega City! A new sea is waiting.` });
    }
  }
  // Sharks only come once there's a city worth visiting.
  if (c.shark) {
    c.shark.age += dt;
    if (c.shark.age >= c.shark.dur) {
      const lost = Math.min(Math.floor(c.pearls * 0.2), 200 + c.sea * 150);
      c.pearls -= lost;
      c.shark = null;
      c.nextShark = 10 + sharkGap(c);
      events.push({ kind: 'bite', text: lost > 0 ? `The shark gobbled ${lost} pearls! Tap it next time.` : 'The shark swam off.' });
    }
  } else if (c.pop >= 4) {
    c.nextShark -= dt;
    if (c.nextShark <= 0) {
      const r = mulberry(c.seed + Math.floor(c.time * 10));
      const left = r() < 0.5;
      const y0 = 1 + r() * (H - 2);
      const y1 = 1 + r() * (H - 2);
      c.shark = { x0: left ? -1 : W, y0, x1: left ? W : -1, y1, age: 0, dur: seaOf(c).swim, hp: seaOf(c).bites };
      events.push({ kind: 'shark', text: seaOf(c).bites > 1 ? `🦈 Big shark! Tap it ${seaOf(c).bites} times!` : '🦈 Shark! Tap it to scare it away!' });
    }
  }
  return events;
}

/** Catch up on time the game was closed (up to an hour), without sharks. */
export function catchUp(c: City, now = Date.now()): number {
  const secs = Math.min(3600, Math.max(0, Math.floor((now - c.savedAt) / 1000)));
  const pearls = c.pearls;
  c.shark = null;
  for (let i = 0; i < secs; i++) {
    c.nextShark = Math.max(c.nextShark, 30);
    tick(c, 1);
  }
  c.savedAt = now;
  return Math.floor(c.pearls - pearls);
}

/** Check a city from a save or a network message, so a bad one can't break the game. */
export function cleanCity(raw: unknown): City | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<City>;
  if (!Array.isArray(o.tiles) || o.tiles.length !== W * H) return null;
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const tiles: Tile[] = o.tiles.map((t) => {
    const tt = (t ?? {}) as Partial<Tile>;
    return {
      g: tt.g === 'rock' || tt.g === 'chest' ? tt.g : 'sand',
      b: tt.b && tt.b in INFO ? tt.b : null,
      by: num(tt.by),
    };
  });
  const sea = Math.max(0, Math.min(SEAS.length - 1, Math.floor(num(o.sea))));
  const s = o.shark as Shark | null | undefined;
  return {
    tiles,
    pearls: num(o.pearls, START_PEARLS),
    pop: Math.max(0, num(o.pop)),
    stars: Math.max(0, Math.min(SEAS[sea].stars.length, num(o.stars))),
    time: num(o.time),
    econ: num(o.econ),
    nextShark: num(o.nextShark, 60),
    shark: s && typeof s === 'object' ? { x0: num(s.x0), y0: num(s.y0), x1: num(s.x1), y1: num(s.y1), age: num(s.age), dur: num(s.dur, 10), hp: num(s.hp, 1) } : null,
    seed: num(o.seed, 1),
    sea,
    best: Math.max(num(o.best), num(o.pop)),
    savedAt: num(o.savedAt, Date.now()),
  };
}

export function cleanAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : -1);
  if (a.k === 'shark') return { k: 'shark' };
  if (a.k === 'next') return { k: 'next' };
  if (a.k === 'tap') return { k: 'tap', x: n(a.x), y: n(a.y) };
  if (a.k === 'build' && typeof a.b === 'string' && a.b in INFO) return { k: 'build', x: n(a.x), y: n(a.y), b: a.b as Kind };
  return null;
}
