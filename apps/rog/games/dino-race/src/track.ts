// The jungle track: the same seed builds the same track on every device, so everyone races the same course.

import type { Stage } from '../../../shared/levels';

export interface DinoLevel extends Stage {
  /** Where the finish line is, in world units. 10 world units = 1 metre. */
  finish: number;
  /** How hard it is at the start, 0 to 1. */
  hard: number;
  ground: 'grass' | 'dirt' | 'sand' | 'snow' | 'lava';
  trees: 'broad' | 'palm' | 'pine' | 'snowpine';
  /** What runs in the gaps. */
  river: 'water' | 'lava' | 'ice';
  /** How often flying reptiles, falling meteors and double rivers turn up, 0 to 1. */
  flyers?: number;
  meteors?: number;
  rivers?: number;
  /** A giant rex hunts you: how fast it runs next to you (1 is your running speed). */
  chase?: number;
}

export const LEVELS: DinoLevel[] = [
  { name: 'Jungle run', note: 'Jump over logs, rocks and rivers.', finish: 12000, hard: 0, ground: 'grass', trees: 'broad', river: 'water' },
  { name: 'Rainy delta', note: 'Rain has filled the rivers. Lots of them!', mood: 'rain', finish: 13500, hard: 0.15, ground: 'grass', trees: 'palm', river: 'water', rivers: 0.18 },
  { name: 'Wings at dawn', note: 'Pterosaurs fly low. Stay on the ground under them.', mood: 'dawn', finish: 14500, hard: 0.2, ground: 'grass', trees: 'pine', river: 'water', flyers: 0.2 },
  { name: 'The big hunter', note: 'A giant rex is after you. ROAR when it gets close!', mood: 'dusk', finish: 15000, hard: 0.2, ground: 'dirt', trees: 'broad', river: 'water', chase: 0.95 },
  { name: 'Desert bones', note: 'A sandstorm, big boulders and more wings.', mood: 'sand', finish: 16000, hard: 0.35, ground: 'sand', trees: 'palm', river: 'water', flyers: 0.14 },
  { name: 'Volcano road', note: 'Rivers of lava, and rocks falling from the sky.', mood: 'embers', finish: 16500, hard: 0.35, ground: 'lava', trees: 'pine', river: 'lava', meteors: 0.2 },
  { name: 'Ice age', note: 'A blizzard and freezing water.', mood: 'blizzard', finish: 17500, hard: 0.5, ground: 'snow', trees: 'snowpine', river: 'ice', rivers: 0.12, flyers: 0.1 },
  { name: 'Night stampede', note: 'The hunter is back, and it is dark.', mood: 'night', finish: 18000, hard: 0.5, ground: 'grass', trees: 'broad', river: 'water', chase: 0.98, flyers: 0.1 },
  { name: 'Meteor storm', note: 'The sky is falling. Keep jumping!', mood: 'storm', finish: 19000, hard: 0.6, ground: 'dirt', trees: 'pine', river: 'water', meteors: 0.3, flyers: 0.08 },
  { name: 'King Rex', note: 'Outrun the king through fire, wings and falling rocks.', mood: 'embers', finish: 21000, hard: 0.65, ground: 'lava', trees: 'pine', river: 'lava', meteors: 0.14, flyers: 0.1, rivers: 0.05, chase: 1 },
];

/** The level being raced. */
export let LEVEL = LEVELS[0];
/** Where the finish line is on this level. */
export let FINISH = LEVEL.finish;

/** Switches to a level (a number from another device is made safe first) and says which one it is. */
export function setLevel(i: number): number {
  const n = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
  LEVEL = LEVELS[n];
  FINISH = LEVEL.finish;
  return n;
}

/** Where the first obstacle can be, so the start is clear. */
const FIRST = 800;

/**
 * log: jump it. rock: jump it (taller). mud: slows you down unless you jump it. boost: speed arrows.
 * flyer: a pterosaur at head height, so don't jump. meteor: drops in as you get near, then it's a rock to jump.
 */
export type ThingKind = 'log' | 'rock' | 'mud' | 'boost' | 'flyer' | 'meteor';

export interface Thing {
  kind: ThingKind;
  /** Left edge. */
  x: number;
  w: number;
  /** Height (0 for flat things). */
  h: number;
}

/** A river you have to jump over. */
export interface Gap {
  x: number;
  w: number;
}

export interface Fruit {
  x: number;
  y: number;
  taken: boolean;
}

export interface Track {
  things: Thing[];
  gaps: Gap[];
  fruit: Fruit[];
}

export const SIZE: Record<ThingKind, [number, number]> = {
  log: [46, 26],
  rock: [44, 44],
  mud: [130, 0],
  boost: [70, 0],
  flyer: [54, 130],
  meteor: [44, 36],
};
/** How low a pterosaur's belly is. A dino on the ground fits under it. */
export const FLYER_LOW = 58;
/** A meteor starts falling when you're this close, and has landed by the time you're METEOR_LAND away. */
export const METEOR_SEEN = 560;
export const METEOR_LAND = 230;
/** How high above the ground a meteor is when you're `dist` away. */
export const meteorHeight = (dist: number) => Math.max(0, Math.min(1, (dist - METEOR_LAND) / (METEOR_SEEN - METEOR_LAND))) * 430;

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The river under x, if any. */
export function gapAt(track: Track, x: number): Gap | null {
  for (const g of track.gaps) if (x > g.x && x < g.x + g.w) return g;
  return null;
}

export function buildTrack(seed: number): Track {
  const r = rng(seed);
  const things: Thing[] = [];
  const gaps: Gap[] = [];
  const fruit: Fruit[] = [];
  const arc = (x0: number, n: number, high: number) => {
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      fruit.push({ x: x0 + i * 34, y: 30 + Math.sin(f * Math.PI) * high, taken: false });
    }
  };
  // a row of fruit on the straight before the first obstacle
  arc(420, 4, 0);
  let x = FIRST;
  while (x < FINISH - 500) {
    // 0 at the start of the first level, 1 at the finish of the last: things get closer and harder
    const d = LEVEL.hard + (x / FINISH) * (1 - LEVEL.hard);
    const { flyers = 0, meteors = 0, rivers = 0 } = LEVEL;
    const special = x < 1600 ? 1 : r();
    const roll = r();
    let kind: ThingKind | 'gap' | 'fruit';
    if (special < flyers) kind = 'flyer';
    else if (special < flyers + meteors) kind = 'meteor';
    else if (special < flyers + meteors + rivers) kind = 'gap';
    else if (x < 1600) kind = roll < 0.6 ? 'log' : roll < 0.85 ? 'mud' : 'fruit';
    else if (roll < 0.26) kind = 'log';
    else if (roll < 0.26 + 0.16 + d * 0.08) kind = 'rock';
    else if (roll < 0.64 + d * 0.06) kind = 'gap';
    else if (roll < 0.78) kind = 'mud';
    else if (roll < 0.88) kind = 'boost';
    else kind = 'fruit';

    let w = 0;
    if (kind === 'gap') {
      w = Math.round(70 + r() * (40 + d * 40)); // 70 to 150 wide: a held jump clears 230
      gaps.push({ x, w });
      if (r() < 0.5) arc(x + w / 2 - 34, 3, 90);
    } else if (kind === 'fruit') {
      w = 4 * 34;
      arc(x, 4, r() < 0.5 ? 0 : 70);
    } else {
      w = SIZE[kind][0];
      things.push({ kind, x, w, h: SIZE[kind][1] });
      // fruit up high over some logs and rocks: a reward for a big jump
      if ((kind === 'log' || kind === 'rock') && r() < 0.45) arc(x + w / 2, 1, kind === 'rock' ? 125 : 105);
      // something good to run through under the wings
      if (kind === 'flyer') arc(x - 20, 3, 0);
      // a second log right after the first, later on
      if (kind === 'log' && d > 0.35 && r() < 0.3) {
        const x2 = x + w + 150 + r() * 60;
        things.push({ kind: 'log', x: x2, w: SIZE.log[0], h: SIZE.log[1] });
        w = x2 + SIZE.log[0] - x;
      }
    }
    // room to land and get going before the next thing
    const space = 340 + r() * 240 - d * 120;
    x += w + space;
  }
  return { things, gaps, fruit };
}
