// Owen's page: fly a space platform (with thrusters) to four new planets and land on them.
// Each planet is a whole world of its own: ground, buildings, bugs and pollution. The planet you
// stand on is the Game's own world; the others wait in g.surfaces and their factories keep running
// in the background (their bugs sleep while you're away).
import { ENTITIES, ITEMS, type ItemId } from './data';
import { spawnLoot } from './fun';
import { PLANET_TRAITS, newCombatState, spawnNests, packPollution, unpackPollution } from './combat';
import { packExplored, unpackExplored } from './minimap';
import { PLANETS } from './planetlook';
import type { Entity, Game } from './sim';
import { b64, unb64, World, WORLD } from './world';

export { PLANETS };

/** Game fields that belong to the planet you are on. */
const GAME_KEYS = [
  'world', 'ents', 'grid', 'netsDirty', 'netCount', 'netSat', 'netDemand', 'netSupply', 'fnets', 'ghosts', 'bots',
  'explored', 'exploredAt', 'spawnX', 'spawnY',
] as const;
/** Combat fields that belong to a planet (the rest, like your health and gun, go with you). */
const CS_KEYS = ['bugs', 'nests', 'fx', 'pollution', 'apol', 'absorb', 'raidAt', 'raidNest', 'evolution', 'nextBug', 'lastWave', 'grenades', 'spits'] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Surface = Record<string, any> & { cs: Record<string, any> };

/** Swaps a planet's things with the Game's. Swapping the same surface again puts everything back. */
export function swap(g: Game, s: Surface) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const G = g as any, C = g.cs as any;
  for (const k of GAME_KEYS) [G[k], s[k]] = [s[k], G[k]];
  for (const k of CS_KEYS) [C[k], s.cs[k]] = [s.cs[k], C[k]];
}

/** A brand new planet, never visited. */
function freshSurface(g: Game, planet: number): Surface {
  const cs = newCombatState();
  return {
    world: new World(g.world.seed, g.advanced, planet),
    ents: new Map(), grid: new Int32Array(WORLD * WORLD), netsDirty: true, netCount: 0, netSat: [], netDemand: [], netSupply: [],
    fnets: [], ghosts: [], bots: [], explored: new Uint8Array(WORLD * WORLD), exploredAt: -1, spawnX: WORLD / 2 + 0.5, spawnY: WORLD / 2 + 0.5,
    cs: Object.fromEntries(CS_KEYS.map((k) => [k, cs[k]])),
  };
}

export const planetOf = (g: Game) => g.world.planet;
export const planetName = (p: number) => PLANETS[p]?.name ?? 'Space';
const VISIT = ['planet-sulvise', 'planet-lava', 'planet-ice', 'planet-plant', 'planet-thunder'];
export const visited = (g: Game, p: number) => p === 0 || g.researched.has(VISIT[p]);

/** What you find in the landing crate the first time you land on each planet. */
const GIFTS: [ItemId, number][][] = [
  [],
  [['foundry', 1], ['offshore-pump', 1], ['pipe', 10], ['generator', 1], ['pole', 6]],
  [['crafter', 1], ['offshore-pump', 1], ['pipe', 10], ['generator', 1], ['pole', 6]],
  [['jelly', 5], ['wooden-chest', 4]],
  [['recycler', 2], ['stone-furnace', 2]],
];

/** Ride down to another planet (a space platform has to be orbiting it). */
export function travel(g: Game, planet: number): string {
  const from = planetOf(g);
  if (planet === from) return '';
  if (planet < 0 || planet >= PLANETS.length) return 'No such planet';
  let target = g.surfaces.get(planet);
  const fresh = !target;
  if (!target) target = freshSurface(g, planet);
  g.surfaces.delete(planet);
  swap(g, target);
  g.surfaces.set(from, target);
  g.netsDirty = true;
  if (fresh && g.enemies) spawnNests(g);
  landHere(g);
  g.fun.meteors.length = 0;
  g.fun.bolts.length = 0;
  g.fun.storm = 0;
  g.fun.nextStorm = g.tick + 60 * 30;
  if (fresh) spawnLoot(g);
  g.events.push('travel');
  if (!visited(g, planet)) {
    g.researched.add(VISIT[planet]);
    let lost = false;
    for (const [it, n] of GIFTS[planet]) if (g.inv.add(it, n) < n) lost = true;
    g.toast(`Welcome to ${planetName(planet)}! ${PLANETS[planet].blurb}`, 8);
    if (PLANET_TRAITS[planet]?.about) g.toast(PLANET_TRAITS[planet].about, 8);
    if (GIFTS[planet].length) g.toast(`You found a landing crate: ${GIFTS[planet].map(([it, n]) => `${n} ${ITEMS[it].name.toLowerCase()}`).join(', ')}${lost ? ' (your inventory was full)' : ''}`, 8);
  } else g.toast(`You landed on ${planetName(planet)}`, 4);
  g.onTravel?.();
  return '';
}

/** Puts you on the ground: next to a landing pad if there is one, otherwise at the middle of the map. */
export function landHere(g: Game) {
  g.aboard = null;
  const pad = findPad(g);
  g.px = pad ? pad.x + pad.w + 0.6 : g.spawnX;
  g.py = pad ? pad.y + 1 : g.spawnY;
  if (pad && !g.free(g.px, g.py)) {
    g.px = g.spawnX;
    g.py = g.spawnY;
  }
  g.aim = null;
}

/** Runs the factories on the planets you aren't on. */
export function stepAway(g: Game) {
  if (!g.surfaces.size || g.remote) return;
  const ev = g.events.length;
  for (const [p, s] of g.surfaces) {
    swap(g, s);
    g.away = planetName(p);
    try {
      g.stepFactory();
    } finally {
      g.away = '';
      swap(g, s);
    }
  }
  // sounds are only for the planet you're on
  g.events.length = ev;
}

/** Runs `fn` with planet `p`'s things swapped in (or on the current planet). */
export function onPlanet<T>(g: Game, p: number, fn: () => T): T {
  if (p === planetOf(g)) return fn();
  const s = g.surfaces.get(p);
  if (!s) return undefined as T;
  swap(g, s);
  try {
    return fn();
  } finally {
    swap(g, s);
  }
}

export function findPad(g: Game): Entity | null {
  for (const e of g.ents.values()) if (e.type === 'landing-pad') return e;
  return null;
}

/** Puts items on planet p's landing pad. Returns how many went in. */
export function padDrop(g: Game, p: number, item: ItemId, n: number): number {
  return onPlanet(g, p, () => {
    let left = n;
    for (const e of g.ents.values()) {
      if (e.type !== 'landing-pad' || left <= 0) continue;
      left -= e.inv!.add(item, left);
    }
    return n - left;
  }) ?? 0;
}

export const hasPad = (g: Game, p: number) => !!onPlanet(g, p, () => findPad(g));

// ---------- the recycler ----------

/** Seconds to recycle one debris, and what it gives back (chance, item). */
const RECYCLE_SECONDS = 1.5;
const RECYCLE: [number, ItemId][] = [
  [0.5, 'ice'], [0.35, 'em-ore'], [0.7, 'owen-ore'], [0.5, 'stone'], [0.6, 'copper-ore'], [0.4, 'carbon'], [0.5, 'coal'],
];

export function updateRecycler(g: Game, e: Entity) {
  const have = e.input.debris ?? 0;
  if (!e.inv) return;
  if (!e.crafting) {
    if (have < 1) {
      e.working = false;
      e.status = 'Needs thunder debris';
      return;
    }
    if (e.inv.slots.every((s) => s)) {
      e.working = false;
      e.status = 'Output full';
      return;
    }
    e.input.debris = have - 1;
    if (!e.input.debris) delete e.input.debris;
    e.crafting = 'recycle';
    e.progress = 0;
  }
  const fast = g.researched.has('better-recyclers') ? 2 : 1;
  e.working = true;
  e.status = 'Recycling debris';
  e.anim++;
  e.progress += fast / 60 / RECYCLE_SECONDS;
  if (e.progress >= 1) {
    e.crafting = null;
    e.progress = 0;
    if (g.remote) return;
    const more = fast > 1 ? 1.5 : 1;
    for (const [p, it] of RECYCLE) {
      let n = Math.random() < p ? 1 : 0;
      if (more > 1 && Math.random() < 0.5) n += n;
      if (n) {
        e.inv.add(it, n);
        g.produced[it] = (g.produced[it] ?? 0) + n;
      }
    }
  }
}

// ---------- jelly ----------

export const JELLY_TICKS = 60 * 20;

export function eatJelly(g: Game): boolean {
  if (g.playerDead || g.inv.remove('jelly', 1) < 1) return false;
  g.cs.playerHp = Math.min(g.maxHp(), g.cs.playerHp + g.maxHp() * 0.05);
  g.jellyT = JELLY_TICKS;
  g.toast('Yum! Jelly: +5% health and 65% faster for 20 seconds', 3);
  g.events.push('jelly');
  return true;
}

// ---------- saving the other planets ----------

export function awayToJSON(g: Game) {
  const out: unknown[] = [];
  for (const [p, s] of g.surfaces) {
    swap(g, s);
    try {
      out.push({
        p, world: g.world.serialize(), ents: g.serializeEnts(), bugs: g.cs.bugs, nests: g.cs.nests, evo: g.cs.evolution,
        exp: b64(packExplored(g.explored)), ghosts: g.ghosts, apol: packPollution(g.cs.apol), sx: g.spawnX, sy: g.spawnY,
      });
    } finally {
      swap(g, s);
    }
  }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function awayFromJSON(g: Game, list: any[]) {
  if (!Array.isArray(list)) return;
  for (const d of list) {
    if (typeof d?.p !== 'number' || d.p === planetOf(g) || d.p < 0 || d.p >= PLANETS.length) continue;
    const s = freshSurface(g, d.p);
    s.world = World.load({ ...d.world, adv: g.advanced, pl: d.p });
    swap(g, s);
    try {
      g.loadEnts(d.ents ?? []);
      g.cs.bugs = d.bugs ?? [];
      g.cs.nests = d.nests ?? [];
      g.cs.nextBug = g.cs.bugs.reduce((m: number, b: { id: number }) => Math.max(m, b.id + 1), 1);
      g.cs.evolution = d.evo ?? 0;
      if (d.exp) unpackExplored(unb64(d.exp), g.explored);
      g.ghosts = Array.isArray(d.ghosts) ? d.ghosts.filter((x: { type: string }) => x.type in ENTITIES) : [];
      if (d.apol) unpackPollution(d.apol, g.cs.apol);
      if (typeof d.sx === 'number') {
        g.spawnX = d.sx;
        g.spawnY = d.sy;
      }
    } finally {
      swap(g, s);
    }
    g.surfaces.set(d.p, s);
  }
}
