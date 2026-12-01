// The land: a long winding valley from Pebble Village to the Dark Wizard's Tower.
// World coordinates: p = progress along the valley (tiles), x = sideways. Everything is worked out from p and x,
// so nothing has to be stored and the trip costs no memory.
import { ARENA_OFF, BOSSES, PLACES, SECRETS, WORLD_END, placeIndexAt, type Biome } from './data';

export type Deco =
  | 'tree' | 'pine' | 'snowpine' | 'deadtree' | 'mushroom' | 'cactus' | 'rock' | 'icerock' | 'lavarock'
  | 'crystal' | 'lava' | 'flower' | 'grass' | 'bones' | 'snowman' | 'house' | 'well' | 'campfire' | 'tower' | 'sign';

export interface Tile {
  wall: boolean;
  road: boolean;
  biome: Biome;
  deco: Deco | null;
  solid: boolean; // wall or blocking deco
  alt: boolean; // checker shade
}

function hash(x: number, y: number, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}
/** 1D value noise, 0..1. */
function noise1(v: number, s: number) {
  const i = Math.floor(v);
  const f = v - i;
  return hash(i, s, 7) * (1 - smooth(f)) + hash(i + 1, s, 7) * smooth(f);
}

export const roadX = (p: number) => Math.sin(p / 23) * 3 + Math.sin(p / 57 + 1) * 2.5;
export const halfWidth = (p: number) => 8.5 + noise1(p / 18, 3) * 4 + Math.sin(p / 31) * 1.5;

/** Boss arena centers (one per boss), at their place's start + ARENA_OFF. */
export const ARENA_R = 7.5;
export const arenas = PLACES.filter((pl) => pl.boss !== undefined).map((pl) => ({
  boss: pl.boss!,
  p: pl.at + ARENA_OFF,
  x: roadX(pl.at + ARENA_OFF),
  start: pl.at,
}));
export const arenaFor = (boss: number) => arenas.find((a) => a.boss === boss)!;
export const secretSpot = (i: number) => {
  const s = SECRETS[i];
  return { x: roadX(s.p) + s.side * (halfWidth(s.p) + 1.6), p: s.p, gear: s.gear };
};
const secretSpots = SECRETS.map((_, i) => secretSpot(i));

export function biomeAt(p: number): Biome {
  return PLACES[placeIndexAt(Math.max(0, p))].biome;
}

const DECOS: Record<Biome, { d: Deco; w: number }[]> = {
  meadow: [{ d: 'tree', w: 5 }, { d: 'rock', w: 1.5 }, { d: 'flower', w: 6 }, { d: 'grass', w: 6 }],
  shroom: [{ d: 'mushroom', w: 5 }, { d: 'tree', w: 1.5 }, { d: 'flower', w: 3 }, { d: 'grass', w: 5 }],
  woods: [{ d: 'pine', w: 8 }, { d: 'tree', w: 3 }, { d: 'rock', w: 1 }, { d: 'grass', w: 5 }],
  dunes: [{ d: 'cactus', w: 4 }, { d: 'rock', w: 2 }, { d: 'bones', w: 2 }],
  frost: [{ d: 'snowpine', w: 6 }, { d: 'icerock', w: 2 }, { d: 'snowman', w: 0.4 }],
  lava: [{ d: 'lava', w: 4 }, { d: 'lavarock', w: 3 }, { d: 'deadtree', w: 1.5 }],
  shadow: [{ d: 'crystal', w: 3 }, { d: 'deadtree', w: 4 }, { d: 'rock', w: 1.5 }],
};
const DENSITY: Record<Biome, number> = { meadow: 0.1, shroom: 0.12, woods: 0.17, dunes: 0.07, frost: 0.11, lava: 0.1, shadow: 0.1 };
const SOFT: Partial<Record<Deco, true>> = { flower: true, grass: true, bones: true };

const cache = new Map<number, Tile>();
const key = (tx: number, tp: number) => (tp + 100) * 4096 + (tx + 2048);

export function tileAt(tx: number, tp: number): Tile {
  const k = key(tx, tp);
  let t = cache.get(k);
  if (!t) {
    t = makeTile(tx, tp);
    if (cache.size > 60000) cache.clear();
    cache.set(k, t);
  }
  return t;
}

function makeTile(tx: number, tp: number): Tile {
  const cx = tx + 0.5;
  const cp = tp + 0.5;
  const biome = biomeAt(cp);
  const alt = ((tx + tp) & 1) === 0;
  const rx = roadX(cp);
  const off = Math.abs(cx - rx);
  let open = off < halfWidth(cp) && cp > -7 && cp < WORLD_END;
  // Pebble Village and the arenas are wide open circles.
  if (!open && cp > -7 && cp < 12 && Math.hypot(cx - roadX(2), (cp - 2) * 0.9) < 13) open = true;
  for (const a of arenas) if (Math.hypot(cx - a.x, cp - a.p) < ARENA_R + 2.5) open = true;
  let secret = false;
  for (const s of secretSpots) {
    const d = Math.hypot(cx - s.x, cp - s.p);
    if (d < 2.2) open = secret = true;
  }
  if (!open) return { wall: true, road: false, biome, deco: null, solid: true, alt };
  const road = off < 1.25 && cp < WORLD_END - 8;
  let deco: Deco | null = null;
  // Village houses and things you'd find at named places.
  const village = cp > -6 && cp < 12;
  if (village) {
    const vx = tx - Math.floor(roadX(2));
    const vp = tp;
    if ((vp === 4 || vp === -2) && (vx === -6 || vx === 6)) deco = 'house';
    else if (vp === 7 && vx === 4) deco = 'well';
  }
  for (const pl of PLACES) {
    if (tp === Math.floor(pl.at + 2) && tx === Math.floor(roadX(pl.at + 2) + 2.6)) if (pl.at > 0) deco = 'campfire';
    if (tp === Math.floor(pl.at + 1) && tx === Math.floor(roadX(pl.at + 1) - 2.4) && pl.at > 0) deco = 'sign';
  }
  if (tp === WORLD_END - 4 && tx === Math.floor(roadX(WORLD_END - 4))) deco = 'tower';
  const nearPlace = PLACES.some((pl) => cp > pl.at - 2 && cp < pl.at + 6);
  const inArena = arenas.some((a) => Math.hypot(cx - a.x, cp - a.p) < ARENA_R + 2.5);
  if (!deco && !road && off > 2 && !village && !nearPlace && !inArena && !secret && cp < WORLD_END - 10) {
    const h = hash(tx, tp, 1);
    // Clumps: some stretches are thick with trees, some are open.
    const clump = noise1(cp / 6 + tx * 0.37, 11);
    if (h < DENSITY[biome] * (0.6 + clump)) {
      const list = DECOS[biome];
      const total = list.reduce((s, d) => s + d.w, 0);
      let r = hash(tx, tp, 2) * total;
      for (const d of list) {
        r -= d.w;
        if (r <= 0) {
          deco = d.d;
          break;
        }
      }
    }
    // Trees hug the edges more, which also hides the secret pockets a bit.
    if (!deco && off > halfWidth(cp) - 1.3 && hash(tx, tp, 3) < 0.45) deco = biome === 'frost' ? 'snowpine' : biome === 'dunes' ? 'rock' : biome === 'lava' ? 'lavarock' : biome === 'shadow' ? 'deadtree' : biome === 'woods' ? 'pine' : 'tree';
  }
  const solid = !!deco && !SOFT[deco];
  return { wall: false, road, biome, deco, solid, alt };
}

export function solidAt(x: number, p: number): boolean {
  return tileAt(Math.floor(x), Math.floor(p)).solid;
}

/** Can a circle of radius r stand here? */
export function blocked(x: number, p: number, r: number): boolean {
  return solidAt(x - r, p - r) || solidAt(x + r, p - r) || solidAt(x - r, p + r) || solidAt(x + r, p + r) || solidAt(x, p);
}

export const bossAt = (i: number) => BOSSES[i];
export { hash };
