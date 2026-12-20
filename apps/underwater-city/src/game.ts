// Underwater City rules. Pure data and functions: the same City runs solo and on the device that
// hosts a friends game; joined devices only draw the snapshots it sends.

export const W = 9;
export const H = 12;
export const START_PEARLS = 60;
export const ROCK_COST = 5;
export const TREASURE = 30;
export const SHARK_REWARD = 8;
export const STARS = [10, 25, 50, 100, 150];

export type Kind = 'house' | 'kelp' | 'pump' | 'shop' | 'garden' | 'school' | 'palace';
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
  | { k: 'shark' };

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

export function newCity(seed = Math.floor(Math.random() * 1e9), now = Date.now()): City {
  const r = mulberry(seed);
  const tiles: Tile[] = [];
  for (let i = 0; i < W * H; i++) tiles.push({ g: 'sand', b: null, by: 0 });
  const spots = [...tiles.keys()].sort(() => r() - 0.5);
  // Keep the middle open so the first buildings have room.
  const free = (i: number) => Math.abs((i % W) - 4) > 1 || Math.abs(Math.floor(i / W) - 6) > 1;
  let rocks = 14;
  let chests = 4;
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
  return { tiles, pearls: START_PEARLS, pop: 0, stars: 0, time: 0, econ: 0, nextShark: 70, shark: null, seed, savedAt: now };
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
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const b = c.tiles[y * W + x].b;
      if (b === 'house') {
        if (hasAir(c, x, y)) homes += 4 + (near(c, x, y, 'garden') > 0 ? 2 : 0);
        else noAir++;
      } else if (b === 'palace') {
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
  const income = Math.round((c.pop * 0.2 + shopPearls + tourists) * 10) / 10;
  return { homes, food, jobs, workers, income, noAir, max: Math.min(homes, food) };
}

export function canBuild(c: City, x: number, y: number, b: Kind): string | null {
  const t = at(c, x, y);
  const info = INFO[b];
  if (!t) return 'Off the map';
  if (t.g === 'rock') return 'Tap the rock to clear it first';
  if (t.g === 'chest') return 'Open the treasure chest first';
  if (t.b) return 'Something is already here';
  if (c.pop < info.unlock) return `Needs ${info.unlock} fish people`;
  if (c.pearls < info.cost) return `Needs ${info.cost} pearls`;
  return null;
}

/** Apply a player's action. Returns events to show, or a reason it didn't happen. */
export function apply(c: City, a: Action, by: number): { events: CityEvent[]; error?: string } {
  if (a.k === 'shark') {
    if (!c.shark) return { events: [] };
    c.shark = null;
    c.nextShark = 50 + Math.floor(mulberry(c.seed + c.time)() * 40);
    c.pearls += SHARK_REWARD;
    return { events: [{ kind: 'scared', text: `Shark scared away! +${SHARK_REWARD} pearls`, by }] };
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
    while (c.stars < STARS.length && c.pop >= STARS[c.stars]) {
      c.stars++;
      events.push({ kind: 'star', text: c.stars === STARS.length ? `${c.pop} fish people! Your city is a Mega City!` : `${STARS[c.stars - 1]} fish people live here! ⭐` });
    }
  }
  // Sharks only come once there's a city worth visiting.
  if (c.shark) {
    c.shark.age += dt;
    if (c.shark.age >= c.shark.dur) {
      const lost = Math.min(Math.floor(c.pearls * 0.2), 200);
      c.pearls -= lost;
      c.shark = null;
      c.nextShark = 60 + Math.floor(mulberry(c.seed + c.time)() * 40);
      events.push({ kind: 'bite', text: lost > 0 ? `The shark gobbled ${lost} pearls! Tap it next time.` : 'The shark swam off.' });
    }
  } else if (c.pop >= 4) {
    c.nextShark -= dt;
    if (c.nextShark <= 0) {
      const r = mulberry(c.seed + Math.floor(c.time * 10));
      const left = r() < 0.5;
      const y0 = 1 + r() * (H - 2);
      const y1 = 1 + r() * (H - 2);
      c.shark = { x0: left ? -1 : W, y0, x1: left ? W : -1, y1, age: 0, dur: 10 };
      events.push({ kind: 'shark', text: '🦈 Shark! Tap it to scare it away!' });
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
  const s = o.shark as Shark | null | undefined;
  return {
    tiles,
    pearls: num(o.pearls, START_PEARLS),
    pop: Math.max(0, num(o.pop)),
    stars: Math.max(0, Math.min(STARS.length, num(o.stars))),
    time: num(o.time),
    econ: num(o.econ),
    nextShark: num(o.nextShark, 60),
    shark: s && typeof s === 'object' ? { x0: num(s.x0), y0: num(s.y0), x1: num(s.x1), y1: num(s.y1), age: num(s.age), dur: num(s.dur, 10) } : null,
    seed: num(o.seed, 1),
    savedAt: num(o.savedAt, Date.now()),
  };
}

export function cleanAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : -1);
  if (a.k === 'shark') return { k: 'shark' };
  if (a.k === 'tap') return { k: 'tap', x: n(a.x), y: n(a.y) };
  if (a.k === 'build' && typeof a.b === 'string' && a.b in INFO) return { k: 'build', x: n(a.x), y: n(a.y), b: a.b as Kind };
  return null;
}
